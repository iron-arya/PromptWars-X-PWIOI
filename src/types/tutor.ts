export const MAX_LEARNER_TURNS = 3;
export const MAX_HINTS = 2;
export const MAX_CLARIFICATIONS = 1;

export type TutorClassification =
  | "correct"
  | "partially_correct"
  | "incorrect"
  | "needs_clarification"
  | "off_topic"
  | "empty"
  | "prompt_injection"
  | "unsupported";

export type UnderstandingLabel =
  | "Demonstrated Understanding"
  | "Developing"
  | "Getting Started";

export type RunStatus = "active" | "completed";

export type HintStrategy =
  | "none"
  | "hint_1"
  | "hint_2"
  | "clarification"
  | "redirect"
  | "solution";

export interface AssessmentEvidence {
  initial_bounds: boolean;
  mid_calculation: boolean;
  mid_elements: boolean;
  boundary_updates: boolean;
  final_index: boolean;
  inspection_count: boolean;
  sorted_input_reasoning: boolean;
  half_elimination_reasoning: boolean;
  termination_reasoning: boolean;
}

export interface AIModelEvaluation {
  classification: TutorClassification;
  is_correct: boolean;
  evidence: AssessmentEvidence;
  misconception: string | null;
  missing_requirements: string[];
  hint_strategy: HintStrategy;
  hint_text: string;
  clarifying_question: string;
  summary_reason: string;
  next_step: string;
}

export type MessageKind =
  | "welcome"
  | "learner_attempt"
  | "hint"
  | "clarification"
  | "redirect"
  | "solution"
  | "summary";

export interface ConversationMessage {
  id: string;
  role: "learner" | "tutor";
  content: string;
  kind: MessageKind;
  timestamp: string;
  turnNumber?: number;
  hintNumber?: 1 | 2;
  isFallback?: boolean;
}

export interface LearnerAssessmentState {
  evidence: AssessmentEvidence;
  summaryReason: string;
  nextStep: string;
}

export interface RunSummary {
  understandingLabel: UnderstandingLabel;
  explanation: string;
  understoodEvidence: string[];
  identifiedGaps: string[];
  misconceptions: string[];
  nextStep: string;
}

export interface TutorRunState {
  turnCount: number;
  hintCount: number;
  clarificationUsed: boolean;
  solutionRevealed: boolean;
  runStatus: RunStatus;
  understandingLabel: UnderstandingLabel | null;
  conversationHistory: ConversationMessage[];
  learnerAssessment: LearnerAssessmentState;
  detectedMisconceptions: string[];
  previousHints: string[];
  summary: RunSummary | null;
  isFallbackMode: boolean;
  aiProviderNotice: string | null;
}

export type ArrayElementVisualRole =
  | "active"
  | "boundary_low"
  | "boundary_high"
  | "boundary_both"
  | "mid"
  | "eliminated"
  | "found";

export interface ArrayVisualizationStep {
  label: string;
  low: number;
  high: number;
  mid: number | null;
  foundIndex: number | null;
  caption: string;
}

export interface TutorApiRequest {
  action: "submit_attempt" | "show_solution";
  message?: string;
  state: TutorRunState;
}

export interface TutorApiResponse {
  state: TutorRunState;
  aiStatus: {
    connected: boolean;
    configured: boolean;
    fallbackActive: boolean;
    notice: string | null;
    model: string;
  };
}

export interface HealthApiResponse {
  aiConnected: boolean;
  configured: boolean;
  model: string;
  message: string;
}
