import { NextResponse } from "next/server";
import {
  getConfiguredGeminiModel,
  isGeminiConfigured,
} from "@/lib/gemini-service";
import type { HealthApiResponse } from "@/types/tutor";

export async function GET(): Promise<NextResponse<HealthApiResponse>> {
  const configured = isGeminiConfigured();
  const model = getConfiguredGeminiModel();

  return NextResponse.json({
    aiConnected: configured,
    configured,
    model,
    message: configured
      ? `AI connected (${model})`
      : "GEMINI_API_KEY is not configured. Limited fallback mode will be used.",
  });
}
