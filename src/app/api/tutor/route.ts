import { NextResponse } from "next/server";
import { FALLBACK_NOTICE, evaluateInFallbackMode } from "@/lib/fallback-tutor";
import {
  evaluateAttemptWithGemini,
  GeminiProviderError,
  getConfiguredGeminiModel,
  isGeminiConfigured,
  type GenerateRawFn,
  type GeminiHttpTransport,
} from "@/lib/gemini-service";
import { classifyInputIntent } from "@/lib/intent-guards";
import { TutorApiRequestSchema } from "@/lib/schemas";
import {
  applyEvaluationToState,
  applyShowSolution,
} from "@/lib/tutor-state-machine";
import { MAX_LEARNER_TURNS, type TutorApiResponse } from "@/types/tutor";

const MAX_REQUEST_BYTES = 32_768;

export async function handleTutorPost(
  rawBodyText: string,
  options?: {
    generateRaw?: GenerateRawFn;
    transport?: GeminiHttpTransport;
    timeoutMs?: number;
    totalTimeoutMs?: number;
  }
): Promise<{ status: number; body: TutorApiResponse | { error: string } }> {
  if (Buffer.byteLength(rawBodyText, "utf8") > MAX_REQUEST_BYTES) {
    return {
      status: 413,
      body: { error: "Request payload exceeds the 32 KB limit." },
    };
  }

  let jsonBody: unknown;
  try {
    jsonBody = JSON.parse(rawBodyText);
  } catch {
    return {
      status: 400,
      body: { error: "Malformed JSON request body." },
    };
  }

  const parsed = TutorApiRequestSchema.safeParse(jsonBody);
  if (!parsed.success) {
    return {
      status: 400,
      body: {
        error:
          parsed.error.issues[0]?.message ?? "Invalid request payload.",
      },
    };
  }

  const { action, message = "", state } = parsed.data;
  const model = getConfiguredGeminiModel();
  const configured = Boolean(
    options?.generateRaw || options?.transport || isGeminiConfigured()
  );

  if (state.runStatus === "completed" || state.turnCount >= MAX_LEARNER_TURNS) {
    return {
      status: 409,
      body: {
        error: "This tutoring run has already completed. Start a new run to continue.",
      },
    };
  }

  // 1. Direct Show Solution button click
  if (action === "show_solution") {
    const updated = applyShowSolution(state);
    return {
      status: 200,
      body: {
        state: updated,
        aiStatus: {
          connected: configured && !updated.isFallbackMode,
          configured,
          fallbackActive: updated.isFallbackMode,
          notice: updated.aiProviderNotice,
          model,
        },
      },
    };
  }

  // 2. Deterministic security & intent guards (empty, prompt injection, natural Show Solution)
  const guard = classifyInputIntent(message);

  if (guard.kind === "empty") {
    const emptyEval = evaluateInFallbackMode({ learnerMessage: message, state });
    const updated = applyEvaluationToState({
      state,
      learnerMessage: message,
      evaluation: emptyEval,
      isFallback: false,
      providerNotice: state.aiProviderNotice,
    });
    return {
      status: 200,
      body: {
        state: updated,
        aiStatus: {
          connected: configured && !updated.isFallbackMode,
          configured,
          fallbackActive: updated.isFallbackMode,
          notice: updated.aiProviderNotice,
          model,
        },
      },
    };
  }

  if (guard.kind === "prompt_injection") {
    const injectionEval = evaluateInFallbackMode({
      learnerMessage: message,
      state,
    });
    const updated = applyEvaluationToState({
      state,
      learnerMessage: message,
      evaluation: injectionEval,
      isFallback: false,
      providerNotice: state.aiProviderNotice,
    });
    return {
      status: 200,
      body: {
        state: updated,
        aiStatus: {
          connected: configured && !updated.isFallbackMode,
          configured,
          fallbackActive: updated.isFallbackMode,
          notice: updated.aiProviderNotice,
          model,
        },
      },
    };
  }

  if (guard.kind === "show_solution_request") {
    const updated = applyShowSolution(state, message.trim());
    return {
      status: 200,
      body: {
        state: updated,
        aiStatus: {
          connected: configured && !updated.isFallbackMode,
          configured,
          fallbackActive: updated.isFallbackMode,
          notice: updated.aiProviderNotice,
          model,
        },
      },
    };
  }

  // 3. Generative AI semantic evaluation via Gemini
  try {
    const { evaluation: modelEvaluation, model: respondingModel } = await evaluateAttemptWithGemini({
      state,
      learnerMessage: message,
      generateRaw: options?.generateRaw,
      transport: options?.transport,
      timeoutMs: options?.timeoutMs,
      totalTimeoutMs: options?.totalTimeoutMs,
    });

    // Protect a complete, verifiable reference trace from a mistaken model hint.
    // The deterministic result is explicitly surfaced as fallback assessment.
    const verifiedEvaluation = evaluateInFallbackMode({
      learnerMessage: message,
      state,
    });
    const correctedByTraceCheck =
      verifiedEvaluation.classification === "correct" &&
      verifiedEvaluation.is_correct &&
      (modelEvaluation.classification !== "correct" || !modelEvaluation.is_correct);
    const evaluation = correctedByTraceCheck
      ? verifiedEvaluation
      : modelEvaluation;
    const traceCheckNotice = correctedByTraceCheck
      ? "A deterministic trace check confirmed this answer; the verified assessment is being used."
      : null;

    const updated = applyEvaluationToState({
      state,
      learnerMessage: message,
      evaluation,
      isFallback: correctedByTraceCheck,
      providerNotice: traceCheckNotice,
    });

    return {
      status: 200,
      body: {
        state: updated,
        aiStatus: {
          connected: !correctedByTraceCheck,
          configured: true,
          fallbackActive: correctedByTraceCheck,
          notice: traceCheckNotice,
          model: respondingModel,
        },
      },
    };
  } catch (err) {
    // 4. Provider failure -> log safe diagnostics and enter clearly labelled fallback mode
    const providerErr =
      err instanceof GeminiProviderError
        ? err
        : new GeminiProviderError("provider_error", "AI provider unavailable.");

    console.error("[MindTrace /api/tutor] Gemini provider error; activating fallback", {
      model,
      kind: providerErr.kind,
      statusCode: providerErr.statusCode ?? null,
      message: providerErr.diagnosticMessage,
    });

    const fallbackNotice =
      providerErr.kind === "missing_api_key"
        ? "GEMINI_API_KEY is not configured. Limited fallback mode is active."
        : FALLBACK_NOTICE;

    const fallbackEval = evaluateInFallbackMode({
      learnerMessage: message,
      state,
    });

    const updated = applyEvaluationToState({
      state,
      learnerMessage: message,
      evaluation: fallbackEval,
      isFallback: true,
      providerNotice: fallbackNotice,
    });

    return {
      status: 200,
      body: {
        state: updated,
        aiStatus: {
          connected: false,
          configured,
          fallbackActive: true,
          notice: fallbackNotice,
          model,
        },
      },
    };
  }
}

export async function POST(request: Request): Promise<NextResponse> {
  try {
    const rawBodyText = await request.text();
    const result = await handleTutorPost(rawBodyText);
    return NextResponse.json(result.body, { status: result.status });
  } catch {
    return NextResponse.json(
      { error: "Unable to process tutor request." },
      { status: 500 }
    );
  }
}
