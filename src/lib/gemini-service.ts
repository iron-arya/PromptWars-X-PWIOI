import { request as httpsRequest } from "node:https";
import { AIModelEvaluationSchema } from "@/lib/schemas";
import {
  buildEvaluationUserPrompt,
  buildTutorSystemPrompt,
} from "@/lib/system-prompt";
import type { AIModelEvaluation, TutorRunState } from "@/types/tutor";

export const DEFAULT_GEMINI_MODEL = "gemini-3.8-flash";
// Verified against the configured project key on 2026-12-05.
export const DEFAULT_GEMINI_FALLBACK_MODEL = "gemini-3.5-flash-lite";
export const DEFAULT_GEMINI_TOTAL_TIMEOUT_MS = 30_000;
export const DEFAULT_GEMINI_ATTEMPT_TIMEOUT_MS = 12_000;
export const DEFAULT_RETRY_DELAY_MS = 450;
const MAX_RETRY_DELAY_MS = 1_000;
const MAX_PROVIDER_CALLS = 3;
const MIN_ATTEMPT_BUDGET_MS = 250;

function readPositiveIntegerEnv(name: string, defaultValue: number): number {
  const value = Number(process.env[name]);
  return Number.isSafeInteger(value) && value > 0 ? value : defaultValue;
}

export const GEMINI_TOTAL_TIMEOUT_MS = readPositiveIntegerEnv(
  "GEMINI_TOTAL_TIMEOUT_MS",
  DEFAULT_GEMINI_TOTAL_TIMEOUT_MS
);
export const GEMINI_ATTEMPT_TIMEOUT_MS = readPositiveIntegerEnv(
  "GEMINI_ATTEMPT_TIMEOUT_MS",
  DEFAULT_GEMINI_ATTEMPT_TIMEOUT_MS
);
// Kept as an alias for existing route tests and callers that set a per-attempt timeout.
export const GEMINI_TIMEOUT_MS = GEMINI_ATTEMPT_TIMEOUT_MS;

export type GeminiFailureKind =
  | "missing_api_key"
  | "invalid_api_key"
  | "model_unavailable"
  | "rate_limited"
  | "service_unavailable"
  | "timeout"
  | "network_error"
  | "invalid_json"
  | "provider_error";

export class GeminiProviderError extends Error {
  readonly kind: GeminiFailureKind;
  readonly statusCode?: number;
  readonly diagnosticMessage: string;

  constructor(
    kind: GeminiFailureKind,
    message: string,
    options?: { statusCode?: number; diagnosticMessage?: string }
  ) {
    super(message);
    this.name = "GeminiProviderError";
    this.kind = kind;
    this.statusCode = options?.statusCode;
    this.diagnosticMessage = sanitizeProviderErrorMessage(
      options?.diagnosticMessage ?? message
    );
  }
}

/**
 * Redacts any credential-like substrings before server logging.
 */
export function sanitizeProviderErrorMessage(raw: string): string {
  return raw
    .replace(/AIza[0-9A-Za-z_-]{10,}/g, "[REDACTED_KEY]")
    .replace(/([?&]key=)[^&\s]+/gi, "$1[REDACTED]")
    .replace(/(Bearer\s+)[A-Za-z0-9._-]+/gi, "$1[REDACTED]")
    .replace(/(x-goog-api-key["':=\s]+)[A-Za-z0-9_-]+/gi, "$1[REDACTED]")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 280);
}

function extractErrorStatusCode(err: unknown): number | undefined {
  if (typeof err === "object" && err !== null && "status" in err) {
    const status = (err as { status?: unknown }).status;
    if (typeof status === "number" && Number.isInteger(status) && status >= 100) {
      return status;
    }
  }
  const msg = err instanceof Error ? err.message : String(err);
  const match = msg.match(/\b(400|401|403|404|408|429|500|502|503|504)\b/);
  return match ? Number(match[1]) : undefined;
}

export function getConfiguredGeminiModel(): string {
  const configured = process.env.GEMINI_MODEL?.trim();
  return configured && configured.length > 0
    ? configured
    : DEFAULT_GEMINI_MODEL;
}

export function getFallbackGeminiModel(): string {
  const configured = process.env.GEMINI_FALLBACK_MODEL?.trim();
  return configured && configured.length > 0
    ? configured
    : DEFAULT_GEMINI_FALLBACK_MODEL;
}

export function isGeminiConfigured(): boolean {
  const key = process.env.GEMINI_API_KEY?.trim();
  return Boolean(key && key.length > 0 && key !== "your_gemini_api_key_here");
}

type GeminiSchema = {
  type: "OBJECT" | "STRING" | "BOOLEAN" | "ARRAY";
  properties?: Record<string, GeminiSchema>;
  required?: readonly string[];
  enum?: readonly string[];
  items?: GeminiSchema;
  nullable?: boolean;
};

const RESPONSE_SCHEMA: GeminiSchema = {
  type: "OBJECT",
  properties: {
    classification: {
      type: "STRING",
      enum: [
        "correct",
        "partially_correct",
        "incorrect",
        "needs_clarification",
        "off_topic",
        "empty",
        "prompt_injection",
        "unsupported",
      ],
    },
    is_correct: { type: "BOOLEAN" },
    evidence: {
      type: "OBJECT",
      properties: {
        initial_bounds: { type: "BOOLEAN" },
        mid_calculation: { type: "BOOLEAN" },
        mid_elements: { type: "BOOLEAN" },
        boundary_updates: { type: "BOOLEAN" },
        final_index: { type: "BOOLEAN" },
        inspection_count: { type: "BOOLEAN" },
        sorted_input_reasoning: { type: "BOOLEAN" },
        half_elimination_reasoning: { type: "BOOLEAN" },
        termination_reasoning: { type: "BOOLEAN" },
      },
      required: [
        "initial_bounds",
        "mid_calculation",
        "mid_elements",
        "boundary_updates",
        "final_index",
        "inspection_count",
        "sorted_input_reasoning",
        "half_elimination_reasoning",
        "termination_reasoning",
      ],
    },
    misconception: { type: "STRING", nullable: true },
    missing_requirements: {
      type: "ARRAY",
      items: { type: "STRING" },
    },
    hint_strategy: {
      type: "STRING",
      enum: ["none", "hint_1", "hint_2", "clarification", "redirect", "solution"],
    },
    hint_text: { type: "STRING" },
    clarifying_question: { type: "STRING" },
    summary_reason: { type: "STRING" },
    next_step: { type: "STRING" },
  },
  required: [
    "classification",
    "is_correct",
    "evidence",
    "misconception",
    "missing_requirements",
    "hint_strategy",
    "hint_text",
    "clarifying_question",
    "summary_reason",
    "next_step",
  ],
};

function stripCodeFences(raw: string): string {
  const trimmed = raw.trim();
  const fenced = trimmed.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i);
  return fenced ? fenced[1].trim() : trimmed;
}

export function parseAndValidateModelJson(rawText: string): AIModelEvaluation {
  const cleaned = stripCodeFences(rawText);
  let parsed: unknown;
  try {
    parsed = JSON.parse(cleaned);
  } catch (err) {
    const parseReason = err instanceof Error ? err.message : "JSON parse error";
    throw new GeminiProviderError(
      "invalid_json",
      "Model returned malformed JSON.",
      { diagnosticMessage: `Malformed JSON: ${parseReason}` }
    );
  }

  const validated = AIModelEvaluationSchema.safeParse(parsed);
  if (!validated.success) {
    const issues = validated.error.issues
      .slice(0, 4)
      .map((i) => `${i.path.join(".") || "root"}: ${i.message}`)
      .join("; ");
    throw new GeminiProviderError(
      "invalid_json",
      "Model JSON failed strict schema validation.",
      { diagnosticMessage: `Zod validation failed (${issues})` }
    );
  }

  return validated.data;
}

export function classifyProviderError(err: unknown): GeminiProviderError {
  if (err instanceof GeminiProviderError) {
    return err;
  }

  const rawMessage = err instanceof Error ? err.message : String(err);
  const statusCode = extractErrorStatusCode(err);
  const diagnosticMessage = sanitizeProviderErrorMessage(rawMessage);
  const lower = rawMessage.toLowerCase();

  if (
    statusCode === 401 ||
    statusCode === 403 ||
    lower.includes("api_key_invalid") ||
    lower.includes("api key not valid") ||
    lower.includes("unauthorized")
  ) {
    return new GeminiProviderError(
      "invalid_api_key",
      "Gemini API key was rejected by the provider.",
      { statusCode, diagnosticMessage }
    );
  }

  if (
    statusCode === 429 ||
    lower.includes("quota") ||
    lower.includes("resource_exhausted")
  ) {
    return new GeminiProviderError(
      "rate_limited",
      "Gemini API rate limit or quota exceeded.",
      { statusCode: statusCode ?? 429, diagnosticMessage }
    );
  }

  if (
    statusCode === 404 ||
    (lower.includes("model") && lower.includes("not found")) ||
    lower.includes("is not supported")
  ) {
    return new GeminiProviderError(
      "model_unavailable",
      "Configured Gemini model is unavailable.",
      { statusCode: statusCode ?? 404, diagnosticMessage }
    );
  }

  if (
    statusCode === 503 ||
    statusCode === 502 ||
    statusCode === 504 ||
    statusCode === 500 ||
    lower.includes("unavailable") ||
    lower.includes("high demand") ||
    lower.includes("overloaded")
  ) {
    return new GeminiProviderError(
      "service_unavailable",
      "Gemini model is temporarily experiencing high demand.",
      { statusCode: statusCode ?? 503, diagnosticMessage }
    );
  }

  if (
    statusCode === 408 ||
    lower.includes("abort") ||
    lower.includes("timeout") ||
    lower.includes("timed out")
  ) {
    return new GeminiProviderError(
      "timeout",
      "Gemini API request timed out.",
      { statusCode, diagnosticMessage }
    );
  }

  if (
    lower.includes("enotfound") ||
    lower.includes("eai_again") ||
    lower.includes("econnreset") ||
    lower.includes("etimedout") ||
    lower.includes("econnrefused") ||
    lower.includes("socket hang up") ||
    lower.includes("network") ||
    lower.includes("fetch failed")
  ) {
    return new GeminiProviderError(
      "network_error",
      "Network error reaching Gemini API.",
      { statusCode, diagnosticMessage }
    );
  }

  return new GeminiProviderError(
    "provider_error",
    "Gemini API request failed unexpectedly.",
    { statusCode, diagnosticMessage }
  );
}

export type GenerateRawFn = (params: {
  model: string;
  systemInstruction: string;
  userPrompt: string;
  signal: AbortSignal;
}) => Promise<string | undefined>;

export interface GeminiHttpRequest {
  model: string;
  apiKey: string;
  body: string;
  signal: AbortSignal;
}

export interface GeminiHttpResponse {
  status: number;
  body: string;
}

/** Injectable HTTP boundary for deterministic retry and transport tests. */
export type GeminiHttpTransport = (
  request: GeminiHttpRequest
) => Promise<GeminiHttpResponse>;

const MAX_GEMINI_RESPONSE_BYTES = 1_000_000;

const defaultGeminiHttpTransport: GeminiHttpTransport = (params) =>
  new Promise((resolve, reject) => {
    const requestBody = params.body;
    const request = httpsRequest(
      `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(params.model)}:generateContent`,
      {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "content-length": Buffer.byteLength(requestBody),
          "x-goog-api-key": params.apiKey,
        },
        signal: params.signal,
      },
      (response) => {
        let body = "";
        let responseBytes = 0;
        response.setEncoding("utf8");
        response.on("data", (chunk: string) => {
          responseBytes += Buffer.byteLength(chunk);
          if (responseBytes > MAX_GEMINI_RESPONSE_BYTES) {
            request.destroy(new Error("Gemini response exceeded 1 MB."));
            return;
          }
          body += chunk;
        });
        response.on("end", () => {
          resolve({ status: response.statusCode ?? 500, body });
        });
      }
    );
    request.on("error", reject);
    request.end(requestBody);
  });

async function defaultGenerateRaw(params: {
  model: string;
  systemInstruction: string;
  userPrompt: string;
  signal: AbortSignal;
}, transport: GeminiHttpTransport = defaultGeminiHttpTransport): Promise<string | undefined> {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey && transport === defaultGeminiHttpTransport) {
    throw new GeminiProviderError(
      "missing_api_key",
      "GEMINI_API_KEY is not configured."
    );
  }

  const requestBody = JSON.stringify({
    systemInstruction: { parts: [{ text: params.systemInstruction }] },
    contents: [{ role: "user", parts: [{ text: params.userPrompt }] }],
    generationConfig: {
      temperature: 0.2,
      responseMimeType: "application/json",
      responseSchema: RESPONSE_SCHEMA,
    },
  });

  const result = await transport({
    model: params.model,
    apiKey: apiKey ?? "",
    body: requestBody,
    signal: params.signal,
  });

  let data: unknown;
  try {
    data = JSON.parse(result.body);
  } catch {
    throw Object.assign(new Error("Gemini API returned invalid JSON."), {
      status: result.status,
    });
  }
  const responseData = data as {
    error?: { message?: unknown };
    candidates?: Array<{
      content?: { parts?: Array<{ text?: unknown }> };
    }>;
  };
  if (result.status < 200 || result.status >= 300) {
    const providerMessage =
      typeof responseData.error?.message === "string"
        ? responseData.error.message
        : `Gemini API returned HTTP ${result.status}.`;
    throw Object.assign(new Error(providerMessage), { status: result.status });
  }

  const text = responseData.candidates?.[0]?.content?.parts
    ?.map((part: { text?: unknown }) =>
      typeof part.text === "string" ? part.text : ""
    )
    .join("");
  return typeof text === "string" ? text : undefined;
}

async function runWithTimeout<T>(
  timeoutMs: number,
  fn: (signal: AbortSignal) => Promise<T>
): Promise<T> {
  const controller = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;

  const timeoutPromise = new Promise<never>((_, reject) => {
    timer = setTimeout(() => {
      controller.abort();
      reject(new GeminiProviderError("timeout", "Gemini API request timed out."));
    }, timeoutMs);
  });

  try {
    return await Promise.race([fn(controller.signal), timeoutPromise]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

function waitMs(ms: number): Promise<void> {
  if (ms <= 0) return Promise.resolve();
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export interface GeminiEvaluationResult {
  evaluation: AIModelEvaluation;
  model: string;
  providerCalls: number;
  retries: number;
  failovers: number;
}

function isRetryablePrimaryError(error: GeminiProviderError): boolean {
  if (error.kind === "network_error") {
    return !/enotfound|eai_noname|certificate|hostname mismatch/i.test(
      error.diagnosticMessage
    );
  }
  return error.kind === "service_unavailable";
}

function mayUseAlternative(error: GeminiProviderError): boolean {
  if (error.kind === "rate_limited") {
    // Quota exhaustion is generally project-wide; switching models won't help.
    return !/quota|resource_exhausted|generate_content_free_tier_requests limit:\s*0/i.test(
      error.diagnosticMessage
    );
  }
  return [
    "service_unavailable",
    "model_unavailable",
    "rate_limited",
    "timeout",
    "network_error",
    "invalid_json",
  ].includes(error.kind);
}

function retryDelay(baseMs: number, retry: number, random: () => number): number {
  const exponential = Math.min(MAX_RETRY_DELAY_MS, baseMs * 2 ** retry);
  return Math.round(exponential * (0.5 + random()));
}

/**
 * Evaluates a learner response using Gemini structured JSON output.
 * Retries transient overloads with exponential backoff, then uses a verified
 * Flash-Lite model. Every candidate response goes through strict Zod validation.
 */
export async function evaluateAttemptWithGemini(params: {
  state: TutorRunState;
  learnerMessage: string;
  generateRaw?: GenerateRawFn;
  transport?: GeminiHttpTransport;
  timeoutMs?: number;
  totalTimeoutMs?: number;
  retryDelayMs?: number;
  now?: () => number;
  sleep?: (ms: number) => Promise<void>;
  random?: () => number;
}): Promise<GeminiEvaluationResult> {
  const model = getConfiguredGeminiModel();
  const fallbackModel = getFallbackGeminiModel();

  if (!params.generateRaw && !params.transport && !isGeminiConfigured()) {
    throw new GeminiProviderError(
      "missing_api_key",
      "GEMINI_API_KEY is not configured on the server."
    );
  }

  const systemInstruction = buildTutorSystemPrompt();
  const baseUserPrompt = buildEvaluationUserPrompt({
    state: params.state,
    learnerMessage: params.learnerMessage,
  });
  const generate = params.generateRaw ?? ((request) => defaultGenerateRaw(request, params.transport));
  const attemptTimeoutMs = params.timeoutMs ?? GEMINI_ATTEMPT_TIMEOUT_MS;
  const totalTimeoutMs = params.totalTimeoutMs ?? GEMINI_TOTAL_TIMEOUT_MS;
  const retryDelayMs = params.retryDelayMs ?? DEFAULT_RETRY_DELAY_MS;
  const now = params.now ?? (() => performance.now());
  const sleep = params.sleep ?? waitMs;
  const random = params.random ?? Math.random;
  const deadline = now() + totalTimeoutMs;
  const models = model === fallbackModel ? [model] : [model, fallbackModel];
  let lastError: GeminiProviderError | undefined;
  let providerCalls = 0;
  let retries = 0;
  let failovers = 0;
  let retryPrimary = false;
  let modelIndex = 0;
  let repairPrompt = false;

  while (providerCalls < MAX_PROVIDER_CALLS && modelIndex < models.length) {
    const remaining = deadline - now();
    if (remaining < MIN_ATTEMPT_BUDGET_MS) {
      throw new GeminiProviderError("timeout", "Gemini provider deadline exhausted.");
    }

    const candidateModel = models[modelIndex];
    const prompt = repairPrompt
      ? `${baseUserPrompt}\n\nReturn only a strictly valid JSON object matching the required schema.`
      : baseUserPrompt;
    providerCalls += 1;
    try {
      const rawText = await runWithTimeout(
        Math.min(attemptTimeoutMs, remaining),
        (signal) => generate({ model: candidateModel, systemInstruction, userPrompt: prompt, signal })
      );
      if (!rawText?.trim()) {
        throw new GeminiProviderError("invalid_json", "Model returned an empty response.");
      }
      const evaluation = parseAndValidateModelJson(rawText);
      return { evaluation, model: candidateModel, providerCalls, retries, failovers };
    } catch (err) {
      lastError = classifyProviderError(err);
      const isPrimary = modelIndex === 0;
      const mayRetry = isPrimary && !retryPrimary && isRetryablePrimaryError(lastError);
      if (mayRetry) {
        const delay = retryDelay(retryDelayMs, retries, random);
        const budget = deadline - now();
        if (budget >= delay + MIN_ATTEMPT_BUDGET_MS && providerCalls < MAX_PROVIDER_CALLS) {
          retries += 1;
          await sleep(delay);
          if (deadline - now() >= MIN_ATTEMPT_BUDGET_MS) {
            retryPrimary = true;
            continue;
          }
        }
      }

      if (isPrimary && models.length > 1 && mayUseAlternative(lastError) && providerCalls < MAX_PROVIDER_CALLS) {
        if (deadline - now() >= MIN_ATTEMPT_BUDGET_MS) {
          modelIndex = 1;
          failovers += 1;
          repairPrompt = lastError.kind === "invalid_json";
          continue;
        }
      }

      if (deadline - now() < MIN_ATTEMPT_BUDGET_MS) {
        throw new GeminiProviderError("timeout", "Gemini provider deadline exhausted.");
      }
      throw lastError;
    }
  }

  throw lastError ?? new GeminiProviderError("provider_error", "Gemini request failed.");
}
