import { request as httpsRequest } from "node:https";
import { Type, type Schema } from "@google/genai";
import { AIModelEvaluationSchema } from "@/lib/schemas";
import {
  buildEvaluationUserPrompt,
  buildTutorSystemPrompt,
} from "@/lib/system-prompt";
import type { AIModelEvaluation, TutorRunState } from "@/types/tutor";

export const DEFAULT_GEMINI_MODEL = "gemini-3.8-flash";
// Verified against the configured project key on 2026-12-05.
export const DEFAULT_GEMINI_FALLBACK_MODEL = "gemini-3.5-flash-lite";
export const GEMINI_TIMEOUT_MS = 18000;
export const DEFAULT_RETRY_DELAY_MS = 450;
const MAX_TRANSIENT_ATTEMPTS = 3;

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

const RESPONSE_SCHEMA: Schema = {
  type: Type.OBJECT,
  properties: {
    classification: {
      type: Type.STRING,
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
    is_correct: { type: Type.BOOLEAN },
    evidence: {
      type: Type.OBJECT,
      properties: {
        initial_bounds: { type: Type.BOOLEAN },
        mid_calculation: { type: Type.BOOLEAN },
        mid_elements: { type: Type.BOOLEAN },
        boundary_updates: { type: Type.BOOLEAN },
        final_index: { type: Type.BOOLEAN },
        inspection_count: { type: Type.BOOLEAN },
        sorted_input_reasoning: { type: Type.BOOLEAN },
        half_elimination_reasoning: { type: Type.BOOLEAN },
        termination_reasoning: { type: Type.BOOLEAN },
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
    misconception: { type: Type.STRING, nullable: true },
    missing_requirements: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
    },
    hint_strategy: {
      type: Type.STRING,
      enum: ["none", "hint_1", "hint_2", "clarification", "redirect", "solution"],
    },
    hint_text: { type: Type.STRING },
    clarifying_question: { type: Type.STRING },
    summary_reason: { type: Type.STRING },
    next_step: { type: Type.STRING },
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
    lower.includes("econnrefused") ||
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

async function defaultGenerateRaw(params: {
  model: string;
  systemInstruction: string;
  userPrompt: string;
  signal: AbortSignal;
}): Promise<string | undefined> {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    throw new GeminiProviderError(
      "missing_api_key",
      "GEMINI_API_KEY is not configured."
    );
  }

  // Use Node HTTPS so this service controls timeouts, backoff, and failover.
  const requestBody = JSON.stringify({
    systemInstruction: { parts: [{ text: params.systemInstruction }] },
    contents: [{ role: "user", parts: [{ text: params.userPrompt }] }],
    generationConfig: {
      temperature: 0.2,
      responseMimeType: "application/json",
      responseSchema: RESPONSE_SCHEMA,
    },
  });

  const result = await new Promise<{ status: number; body: string }>(
    (resolve, reject) => {
      const request = httpsRequest(
        `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(params.model)}:generateContent`,
        {
          method: "POST",
          headers: {
            "content-type": "application/json",
            "content-length": Buffer.byteLength(requestBody),
            "x-goog-api-key": apiKey,
          },
          signal: params.signal,
        },
        (response) => {
          let body = "";
          response.setEncoding("utf8");
          response.on("data", (chunk: string) => {
            body += chunk;
            if (body.length > 1_000_000) {
              request.destroy(new Error("Gemini response exceeded 1 MB."));
            }
          });
          response.on("end", () => {
            resolve({ status: response.statusCode ?? 500, body });
          });
        }
      );
      request.on("error", reject);
      request.end(requestBody);
    }
  );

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
  timeoutMs?: number;
  retryDelayMs?: number;
}): Promise<GeminiEvaluationResult> {
  const model = getConfiguredGeminiModel();
  const fallbackModel = getFallbackGeminiModel();

  if (!params.generateRaw && !isGeminiConfigured()) {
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
  const generate = params.generateRaw ?? defaultGenerateRaw;
  const timeoutMs = params.timeoutMs ?? GEMINI_TIMEOUT_MS;
  const retryDelayMs = params.retryDelayMs ?? DEFAULT_RETRY_DELAY_MS;

  const models = [...new Set([model, fallbackModel])];
  let lastError: GeminiProviderError | undefined;

  for (const [modelIndex, candidateModel] of models.entries()) {
    let repairAttempted = false;
    const attempts = modelIndex === 0 ? MAX_TRANSIENT_ATTEMPTS : 2;

    for (let attempt = 0; attempt < attempts; attempt += 1) {
      const prompt = repairAttempted
        ? `${baseUserPrompt}\n\nIMPORTANT: Your previous response was not valid JSON matching the schema. Return ONLY a strictly valid JSON object with all required fields.`
        : baseUserPrompt;

      let rawText: string | undefined;
      try {
        rawText = await runWithTimeout(timeoutMs, (signal) =>
          generate({
            model: candidateModel,
            systemInstruction,
            userPrompt: prompt,
            signal,
          })
        );
      } catch (err) {
        const classified = classifyProviderError(err);
        lastError = classified;
        const canRetry =
          classified.kind === "service_unavailable" && attempt < attempts - 1;
        const canFailover =
          (classified.kind === "service_unavailable" ||
            classified.kind === "model_unavailable" ||
            classified.kind === "timeout") &&
          modelIndex < models.length - 1;

        if (canRetry) {
          const delay = retryDelayMs * 2 ** attempt;
          console.warn("[MindTrace Gemini] Transient provider failure; retrying", {
            model: candidateModel,
            attempt: attempt + 1,
            delayMs: delay,
            kind: classified.kind,
            statusCode: classified.statusCode ?? null,
            message: classified.diagnosticMessage,
          });
          await waitMs(delay);
          continue;
        }
        if (canFailover) {
          console.warn("[MindTrace Gemini] Switching to verified fallback model", {
            model: candidateModel,
            fallbackModel,
            kind: classified.kind,
            statusCode: classified.statusCode ?? null,
          });
          break;
        }
        throw classified;
      }

      if (!rawText || rawText.trim().length === 0) {
        lastError = new GeminiProviderError(
          "invalid_json",
          "Model returned an empty response."
        );
        if (!repairAttempted) {
          repairAttempted = true;
          continue;
        }
        break;
      }

      try {
        const evaluation = parseAndValidateModelJson(rawText);
        return { evaluation, model: candidateModel };
      } catch (err) {
        lastError = classifyProviderError(err);
        if (!repairAttempted) {
          repairAttempted = true;
          console.warn("[MindTrace Gemini] Invalid structured JSON; retrying", {
            model: candidateModel,
            kind: lastError.kind,
            message: lastError.diagnosticMessage,
          });
          continue;
        }
        break;
      }
    }

    if (
      modelIndex === models.length - 1 ||
      (lastError?.kind !== "service_unavailable" &&
        lastError?.kind !== "model_unavailable" &&
        lastError?.kind !== "invalid_json")
    ) {
      throw lastError ?? new GeminiProviderError("provider_error", "Gemini request failed.");
    }
  }

  throw lastError ?? new GeminiProviderError("provider_error", "Gemini request failed.");
}
