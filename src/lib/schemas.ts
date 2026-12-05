import { z } from "zod";

export const TutorClassificationSchema = z.enum([
  "correct",
  "partially_correct",
  "incorrect",
  "needs_clarification",
  "off_topic",
  "empty",
  "prompt_injection",
  "unsupported",
]);

export const HintStrategySchema = z.enum([
  "none",
  "hint_1",
  "hint_2",
  "clarification",
  "redirect",
  "solution",
]);

export const AssessmentEvidenceSchema = z.object({
  initial_bounds: z.boolean(),
  mid_calculation: z.boolean(),
  mid_elements: z.boolean(),
  boundary_updates: z.boolean(),
  final_index: z.boolean(),
  inspection_count: z.boolean(),
  sorted_input_reasoning: z.boolean(),
  half_elimination_reasoning: z.boolean(),
  termination_reasoning: z.boolean(),
});

export const AIModelEvaluationSchema = z.object({
  classification: TutorClassificationSchema,
  is_correct: z.boolean(),
  evidence: AssessmentEvidenceSchema,
  misconception: z.string().nullable(),
  missing_requirements: z.array(z.string()),
  hint_strategy: HintStrategySchema,
  hint_text: z.string(),
  clarifying_question: z.string(),
  summary_reason: z.string(),
  next_step: z.string(),
});

export const ConversationMessageSchema = z.object({
  id: z.string().min(1).max(120),
  role: z.enum(["learner", "tutor"]),
  content: z.string().max(12000),
  kind: z.enum([
    "welcome",
    "learner_attempt",
    "hint",
    "clarification",
    "redirect",
    "solution",
    "summary",
  ]),
  timestamp: z.string(),
  turnNumber: z.number().int().min(0).max(3).optional(),
  hintNumber: z.union([z.literal(1), z.literal(2)]).optional(),
  isFallback: z.boolean().optional(),
});

export const RunSummarySchema = z.object({
  understandingLabel: z.enum([
    "Demonstrated Understanding",
    "Developing",
    "Getting Started",
  ]),
  explanation: z.string(),
  understoodEvidence: z.array(z.string()),
  identifiedGaps: z.array(z.string()),
  misconceptions: z.array(z.string()),
  nextStep: z.string(),
});

export const TutorRunStateSchema = z.object({
  turnCount: z.number().int().min(0).max(3),
  hintCount: z.number().int().min(0).max(2),
  clarificationUsed: z.boolean(),
  solutionRevealed: z.boolean(),
  runStatus: z.enum(["active", "completed"]),
  understandingLabel: z
    .enum(["Demonstrated Understanding", "Developing", "Getting Started"])
    .nullable(),
  conversationHistory: z.array(ConversationMessageSchema).max(30),
  learnerAssessment: z.object({
    evidence: AssessmentEvidenceSchema,
    summaryReason: z.string().max(2000),
    nextStep: z.string().max(1000),
  }),
  detectedMisconceptions: z.array(z.string().max(500)).max(20),
  previousHints: z.array(z.string().max(2000)).max(5),
  summary: RunSummarySchema.nullable(),
  isFallbackMode: z.boolean(),
  aiProviderNotice: z.string().nullable(),
});

export const MAX_LEARNER_MESSAGE_LENGTH = 4000;

export const TutorApiRequestSchema = z
  .object({
    action: z.enum(["submit_attempt", "show_solution"]),
    message: z.string().max(MAX_LEARNER_MESSAGE_LENGTH).optional(),
    state: TutorRunStateSchema,
  })
  .superRefine((data, ctx) => {
    if (data.action === "submit_attempt" && typeof data.message !== "string") {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "A learner message string is required when submitting an attempt.",
        path: ["message"],
      });
    }
  });
