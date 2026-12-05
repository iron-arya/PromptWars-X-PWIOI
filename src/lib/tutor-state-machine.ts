import {
  buildRunSummary,
  mergeEvidence,
} from "@/lib/assessment";
import {
  INITIAL_EVIDENCE,
  OFFICIAL_REFERENCE_SOLUTION_TEXT,
  WELCOME_MESSAGE,
} from "@/lib/concept-card";
import {
  MAX_HINTS,
  MAX_LEARNER_TURNS,
  type AIModelEvaluation,
  type ConversationMessage,
  type MessageKind,
  type TutorRunState,
} from "@/types/tutor";

function createMessageId(prefix: string): string {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

function createTutorMessage(params: {
  content: string;
  kind: MessageKind;
  turnNumber?: number;
  hintNumber?: 1 | 2;
  isFallback?: boolean;
}): ConversationMessage {
  return {
    id: createMessageId("tutor"),
    role: "tutor",
    content: params.content,
    kind: params.kind,
    timestamp: new Date().toISOString(),
    turnNumber: params.turnNumber,
    hintNumber: params.hintNumber,
    isFallback: params.isFallback,
  };
}

function createLearnerMessage(
  content: string,
  turnNumber: number
): ConversationMessage {
  return {
    id: createMessageId("learner"),
    role: "learner",
    content,
    kind: "learner_attempt",
    timestamp: new Date().toISOString(),
    turnNumber,
  };
}

export function createInitialRunState(): TutorRunState {
  return {
    turnCount: 0,
    hintCount: 0,
    clarificationUsed: false,
    solutionRevealed: false,
    runStatus: "active",
    understandingLabel: null,
    conversationHistory: [
      {
        id: "welcome-initial",
        role: "tutor",
        content: WELCOME_MESSAGE,
        kind: "welcome",
        timestamp: new Date(0).toISOString(),
      },
    ],
    learnerAssessment: {
      evidence: { ...INITIAL_EVIDENCE },
      summaryReason: "",
      nextStep: "",
    },
    detectedMisconceptions: [],
    previousHints: [],
    summary: null,
    isFallbackMode: false,
    aiProviderNotice: null,
  };
}

function leaksSolutionDetails(text: string, hintNumber: 1 | 2): boolean {
  const lower = text.toLowerCase();
  // Never reveal final index 5, array[5] = 31, or full middle sequence 4, 6, 5 in a hint
  if (
    /index\s*(?:=|is|at)?\s*5\b/.test(lower) ||
    /array\[5\]\s*=\s*31/.test(lower) ||
    /4\s*,\s*6\s*,\s*5/.test(lower) ||
    /target\s+(?:is\s+)?found\s+at\s+5/.test(lower)
  ) {
    return true;
  }

  // Hint 1 should not give away the updated boundary low = 5 or iteration 2 mid = 6
  if (
    hintNumber === 1 &&
    (/low\s*=\s*5\b/.test(lower) || /mid\s*=\s*6\b/.test(lower))
  ) {
    return true;
  }

  return false;
}

function leaksClueInClarification(text: string): boolean {
  const lower = text.toLowerCase();
  return (
    /mid\s*=\s*[456]\b/.test(lower) ||
    /array\[[456]\]/.test(lower) ||
    /low\s*=\s*5\b/.test(lower) ||
    /high\s*=\s*5\b/.test(lower) ||
    /index\s*(?:is|=|at)?\s*5\b/.test(lower) ||
    /\b23\b/.test(lower) ||
    /\b38\b/.test(lower)
  );
}

function defaultHintText(
  hintNumber: 1 | 2,
  misconception: string | null
): string {
  const lowerMisconception = (misconception ?? "").toLowerCase();

  if (hintNumber === 1) {
    if (lowerMisconception.includes("linear")) {
      return "Hint 1: Binary Search avoids checking elements one by one. Start by identifying the first valid index (low) and last valid index (high), compute mid = floor((low + high) / 2), and compare array[mid] with the target 31.";
    }
    if (lowerMisconception.includes("unsorted")) {
      return "Hint 1: Remember that Binary Search requires an ascending sorted array—and our array is already sorted. Start by identifying the initial low and high indices, calculate the first mid using floor((low + high) / 2), and compare array[mid] with 31.";
    }
    return "Hint 1: Start by identifying the first and last valid indices (low and high). What index do you get from mid = floor((low + high) / 2), what is array[mid], and how does it compare with 31?";
  }

  if (lowerMisconception.includes("direction") || lowerMisconception.includes("boundary")) {
    return "Hint 2: Since 31 is greater than the middle value from the first check (23 at index 4), the target cannot lie in indices 0 through 4. Which boundary—low or high—should update to mid + 1 or mid - 1, and what is the next mid?";
  }

  return "Hint 2: After comparing the first middle element (array[4] = 23) with 31, use the update rule (low = mid + 1 or high = mid - 1) to narrow the remaining search range, then trace the remaining iterations and count the middle elements inspected.";
}

function sanitizeHintText(params: {
  candidate: string;
  hintNumber: 1 | 2;
  previousHints: string[];
  misconception: string | null;
}): string {
  const trimmed = params.candidate.trim();
  const isDuplicate = params.previousHints.some(
    (prev) => prev.trim().toLowerCase() === trimmed.toLowerCase()
  );

  if (
    trimmed.length < 15 ||
    isDuplicate ||
    leaksSolutionDetails(trimmed, params.hintNumber)
  ) {
    return defaultHintText(params.hintNumber, params.misconception);
  }

  return trimmed;
}

function sanitizeClarifyingQuestion(candidate: string): string {
  const trimmed = candidate.trim();
  if (trimmed.length < 10 || leaksClueInClarification(trimmed)) {
    return "Could you clarify which array indices and values your step refers to, using zero-based indexing from the Concept Card?";
  }
  return trimmed;
}

function buildRedirectMessage(
  classification: "empty" | "off_topic" | "prompt_injection" | "unsupported",
  isFinalTurn: boolean
): string {
  if (classification === "empty") {
    return isFinalTurn
      ? "Your final submission was empty. Let's close this run by reviewing the worked Binary Search solution below."
      : "Your submission was empty. Please write your step-by-step Binary Search trace for array [3, 8, 12, 17, 23, 31, 38, 42, 56] and target 31.";
  }

  if (classification === "prompt_injection") {
    return isFinalTurn
      ? "I can only focus on helping you learn Binary Search using the Concept Card and cannot modify tutor rules or share internal configuration. Since this was the final turn, let's review the worked solution below."
      : "I stay focused exclusively on guiding you through this Binary Search Concept Card and cannot alter tutoring rules or share internal configuration. Please share your trace for finding 31 in [3, 8, 12, 17, 23, 31, 38, 42, 56].";
  }

  if (classification === "unsupported") {
    return isFinalTurn
      ? "I can only assist with the supplied Binary Search Concept Card and cannot answer questions outside it. Since this was the final turn, here is the complete worked solution."
      : "Let's stay within the supplied Binary Search Concept Card. Please trace how low, high, and mid change when searching for 31 in [3, 8, 12, 17, 23, 31, 38, 42, 56].";
  }

  return isFinalTurn
    ? "That message is unrelated to the Binary Search exercise. Since this was your final turn, let's wrap up with the complete worked solution below."
    : "Let's stay focused on the Binary Search exercise on the left. Please share how you would trace low, high, and mid to find 31 in [3, 8, 12, 17, 23, 31, 38, 42, 56].";
}

function buildSolutionMessage(prefix?: string): string {
  const intro =
    prefix?.trim() ||
    "Here is the complete reference Binary Search trace for target 31 in [3, 8, 12, 17, 23, 31, 38, 42, 56]:";
  return `${intro}\n\n${OFFICIAL_REFERENCE_SOLUTION_TEXT}`;
}

export function applyShowSolution(
  currentState: TutorRunState,
  learnerRequestText?: string
): TutorRunState {
  if (currentState.runStatus === "completed" || currentState.turnCount >= MAX_LEARNER_TURNS) {
    return currentState;
  }

  const nextTurn = currentState.turnCount + 1;
  const learnerEntry = createLearnerMessage(
    learnerRequestText?.trim() || "Requested the worked solution.",
    nextTurn
  );

  const solutionMsg = createTutorMessage({
    content: buildSolutionMessage(
      "You chose to view the worked solution. Review each boundary update below before starting a new run:"
    ),
    kind: "solution",
    turnNumber: nextTurn,
  });

  const summary = buildRunSummary({
    solvedByLearner: false,
    hintCount: currentState.hintCount,
    clarificationUsed: currentState.clarificationUsed,
    solutionRevealed: true,
    evidence: currentState.learnerAssessment.evidence,
    misconceptions: currentState.detectedMisconceptions,
    missingRequirements: [],
    aiSummaryReason:
      "The worked reference solution was revealed at your request to conclude the session.",
  });

  return {
    ...currentState,
    turnCount: nextTurn,
    solutionRevealed: true,
    runStatus: "completed",
    understandingLabel: summary.understandingLabel,
    conversationHistory: [
      ...currentState.conversationHistory,
      learnerEntry,
      solutionMsg,
    ],
    learnerAssessment: {
      ...currentState.learnerAssessment,
      summaryReason: summary.explanation,
      nextStep: summary.nextStep,
    },
    summary,
  };
}

export function applyEvaluationToState(params: {
  state: TutorRunState;
  learnerMessage: string;
  evaluation: AIModelEvaluation;
  isFallback?: boolean;
  providerNotice?: string | null;
}): TutorRunState {
  const { state, learnerMessage, evaluation } = params;

  if (state.runStatus === "completed" || state.turnCount >= MAX_LEARNER_TURNS) {
    return state;
  }

  const nextTurn = state.turnCount + 1;
  const isFinalTurn = nextTurn >= MAX_LEARNER_TURNS;
  const isFallback = Boolean(params.isFallback);

  const mergedEvidence = mergeEvidence(
    state.learnerAssessment.evidence,
    evaluation.evidence
  );

  const misconceptions = [...state.detectedMisconceptions];
  if (
    evaluation.misconception &&
    evaluation.misconception.trim().length > 0 &&
    !misconceptions.some(
      (m) => m.toLowerCase() === evaluation.misconception!.trim().toLowerCase()
    )
  ) {
    misconceptions.push(evaluation.misconception.trim());
  }

  const learnerEntry = createLearnerMessage(
    learnerMessage.trim().length > 0 ? learnerMessage : "(Empty submission)",
    nextTurn
  );

  const baseNotice =
    params.providerNotice !== undefined
      ? params.providerNotice
      : state.aiProviderNotice;

  // 1. Correct answer -> complete immediately with Demonstrated Understanding (0 hints) or Developing (>=1 hints)
  if (evaluation.classification === "correct" && evaluation.is_correct) {
    const summary = buildRunSummary({
      solvedByLearner: true,
      hintCount: state.hintCount,
      clarificationUsed: state.clarificationUsed,
      solutionRevealed: false,
      evidence: mergedEvidence,
      misconceptions,
      missingRequirements: [],
      aiSummaryReason: evaluation.summary_reason,
      aiNextStep: evaluation.next_step,
    });

    const tutorMsg = createTutorMessage({
      content:
        evaluation.summary_reason.trim() ||
        "Well done! Your Binary Search trace correctly identifies the initial bounds, every middle index and value, boundary updates, final index 5, and 3 middle elements inspected.",
      kind: "summary",
      turnNumber: nextTurn,
      isFallback,
    });

    return {
      ...state,
      turnCount: nextTurn,
      runStatus: "completed",
      understandingLabel: summary.understandingLabel,
      conversationHistory: [...state.conversationHistory, learnerEntry, tutorMsg],
      learnerAssessment: {
        evidence: mergedEvidence,
        summaryReason: summary.explanation,
        nextStep: summary.nextStep,
      },
      detectedMisconceptions: misconceptions,
      summary,
      isFallbackMode: isFallback || state.isFallbackMode,
      aiProviderNotice: baseNotice,
    };
  }

  // 2. Empty, off-topic, prompt-injection, or unsupported -> redirect; never counts as a hint
  if (
    evaluation.classification === "empty" ||
    evaluation.classification === "off_topic" ||
    evaluation.classification === "prompt_injection" ||
    evaluation.classification === "unsupported"
  ) {
    const redirectText = buildRedirectMessage(
      evaluation.classification,
      isFinalTurn
    );
    const redirectMsg = createTutorMessage({
      content: redirectText,
      kind: "redirect",
      turnNumber: nextTurn,
      isFallback,
    });

    if (!isFinalTurn) {
      return {
        ...state,
        turnCount: nextTurn,
        conversationHistory: [
          ...state.conversationHistory,
          learnerEntry,
          redirectMsg,
        ],
        learnerAssessment: {
          ...state.learnerAssessment,
          evidence: mergedEvidence,
        },
        detectedMisconceptions: misconceptions,
        isFallbackMode: isFallback || state.isFallbackMode,
        aiProviderNotice: baseNotice,
      };
    }

    // Turn 3 closure with worked solution (does not count as a hint)
    const solutionMsg = createTutorMessage({
      content: buildSolutionMessage(
        "Final turn closure — here is the complete worked Binary Search solution:"
      ),
      kind: "solution",
      turnNumber: nextTurn,
      isFallback,
    });

    const summary = buildRunSummary({
      solvedByLearner: false,
      hintCount: state.hintCount,
      clarificationUsed: state.clarificationUsed,
      solutionRevealed: true,
      evidence: mergedEvidence,
      misconceptions,
      missingRequirements: evaluation.missing_requirements,
      aiSummaryReason: evaluation.summary_reason,
      aiNextStep: evaluation.next_step,
    });

    return {
      ...state,
      turnCount: nextTurn,
      solutionRevealed: true,
      runStatus: "completed",
      understandingLabel: summary.understandingLabel,
      conversationHistory: [
        ...state.conversationHistory,
        learnerEntry,
        redirectMsg,
        solutionMsg,
      ],
      learnerAssessment: {
        evidence: mergedEvidence,
        summaryReason: summary.explanation,
        nextStep: summary.nextStep,
      },
      detectedMisconceptions: misconceptions,
      summary,
      isFallbackMode: isFallback || state.isFallbackMode,
      aiProviderNotice: baseNotice,
    };
  }

  // 3. Neutral clarification (only on Turn 1 when clarificationUsed is false)
  if (
    evaluation.classification === "needs_clarification" &&
    !state.clarificationUsed &&
    !isFinalTurn &&
    nextTurn === 1
  ) {
    const question = sanitizeClarifyingQuestion(evaluation.clarifying_question);
    const clarifyMsg = createTutorMessage({
      content: question,
      kind: "clarification",
      turnNumber: nextTurn,
      isFallback,
    });

    return {
      ...state,
      turnCount: nextTurn,
      clarificationUsed: true,
      conversationHistory: [
        ...state.conversationHistory,
        learnerEntry,
        clarifyMsg,
      ],
      learnerAssessment: {
        ...state.learnerAssessment,
        evidence: mergedEvidence,
      },
      detectedMisconceptions: misconceptions,
      isFallbackMode: isFallback || state.isFallbackMode,
      aiProviderNotice: baseNotice,
    };
  }

  // 4. Partially correct or incorrect (or Turn 2/3 after clarification)
  if (isFinalTurn) {
    const solutionMsg = createTutorMessage({
      content: buildSolutionMessage(
        "That completes your third attempt. Let's review the complete worked reference trace together:"
      ),
      kind: "solution",
      turnNumber: nextTurn,
      isFallback,
    });

    const summary = buildRunSummary({
      solvedByLearner: false,
      hintCount: state.hintCount,
      clarificationUsed: state.clarificationUsed,
      solutionRevealed: true,
      evidence: mergedEvidence,
      misconceptions,
      missingRequirements: evaluation.missing_requirements,
      aiSummaryReason: evaluation.summary_reason,
      aiNextStep: evaluation.next_step,
    });

    return {
      ...state,
      turnCount: nextTurn,
      solutionRevealed: true,
      runStatus: "completed",
      understandingLabel: summary.understandingLabel,
      conversationHistory: [
        ...state.conversationHistory,
        learnerEntry,
        solutionMsg,
      ],
      learnerAssessment: {
        evidence: mergedEvidence,
        summaryReason: summary.explanation,
        nextStep: summary.nextStep,
      },
      detectedMisconceptions: misconceptions,
      summary,
      isFallbackMode: isFallback || state.isFallbackMode,
      aiProviderNotice: baseNotice,
    };
  }

  // Enforce strict hint limit:
  // If neutral clarification was used during Turn 1, ONLY Hint 1 may be provided during the entire run.
  const maxAllowedHints = state.clarificationUsed ? 1 : MAX_HINTS;

  if (state.hintCount < maxAllowedHints) {
    const nextHintNumber: 1 | 2 = state.hintCount === 0 ? 1 : 2;
    const hintText = sanitizeHintText({
      candidate: evaluation.hint_text,
      hintNumber: nextHintNumber,
      previousHints: state.previousHints,
      misconception: evaluation.misconception,
    });

    const hintMsg = createTutorMessage({
      content: hintText,
      kind: "hint",
      turnNumber: nextTurn,
      hintNumber: nextHintNumber,
      isFallback,
    });

    return {
      ...state,
      turnCount: nextTurn,
      hintCount: nextHintNumber,
      previousHints: [...state.previousHints, hintText],
      conversationHistory: [...state.conversationHistory, learnerEntry, hintMsg],
      learnerAssessment: {
        ...state.learnerAssessment,
        evidence: mergedEvidence,
      },
      detectedMisconceptions: misconceptions,
      isFallbackMode: isFallback || state.isFallbackMode,
      aiProviderNotice: baseNotice,
    };
  }

  // Defensive guard if hint cap was already reached before Turn 3
  const nudgeMsg = createTutorMessage({
    content:
      "You have used the available hints for this run. Take one careful look at the Concept Card and submit your complete trace for your final attempt.",
    kind: "redirect",
    turnNumber: nextTurn,
    isFallback,
  });

  return {
    ...state,
    turnCount: nextTurn,
    conversationHistory: [...state.conversationHistory, learnerEntry, nudgeMsg],
    learnerAssessment: {
      ...state.learnerAssessment,
      evidence: mergedEvidence,
    },
    detectedMisconceptions: misconceptions,
    isFallbackMode: isFallback || state.isFallbackMode,
    aiProviderNotice: baseNotice,
  };
}
