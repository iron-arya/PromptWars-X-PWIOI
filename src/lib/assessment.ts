import {
  CORE_TRACE_CHECKPOINTS,
  EVIDENCE_DESCRIPTIONS,
  INITIAL_EVIDENCE,
} from "@/lib/concept-card";
import type {
  AssessmentEvidence,
  RunSummary,
  UnderstandingLabel,
} from "@/types/tutor";

/**
 * Merges newly observed assessment evidence into the cumulative run evidence.
 * Once a learner demonstrates a checkpoint in an active run, we preserve it unless
 * contradicted by a fresh misconception? Wait: preserving positive evidence while
 * recording latest misconceptions gives an accurate trace of progress across turns.
 */
export function mergeEvidence(
  current: AssessmentEvidence,
  incoming: AssessmentEvidence
): AssessmentEvidence {
  return {
    initial_bounds: current.initial_bounds || incoming.initial_bounds,
    mid_calculation: current.mid_calculation || incoming.mid_calculation,
    mid_elements: current.mid_elements || incoming.mid_elements,
    boundary_updates: current.boundary_updates || incoming.boundary_updates,
    final_index: current.final_index || incoming.final_index,
    inspection_count: current.inspection_count || incoming.inspection_count,
    sorted_input_reasoning:
      current.sorted_input_reasoning || incoming.sorted_input_reasoning,
    half_elimination_reasoning:
      current.half_elimination_reasoning || incoming.half_elimination_reasoning,
    termination_reasoning:
      current.termination_reasoning || incoming.termination_reasoning,
  };
}

/**
 * Computes the official understanding label strictly from application state:
 * - Demonstrated Understanding: correct before receiving any hint (hintCount === 0).
 *   (A neutral clarification does not lower the understanding level.)
 * - Developing: correct after receiving one or more hints (hintCount >= 1).
 * - Getting Started: worked solution was required to conclude the run.
 */
export function computeUnderstandingLabel(params: {
  solvedByLearner: boolean;
  hintCount: number;
  solutionRevealed: boolean;
}): UnderstandingLabel {
  if (params.solutionRevealed || !params.solvedByLearner) {
    return "Getting Started";
  }
  if (params.hintCount === 0) {
    return "Demonstrated Understanding";
  }
  return "Developing";
}

export function buildUnderstoodEvidenceList(
  evidence: AssessmentEvidence
): string[] {
  const keys = Object.keys(INITIAL_EVIDENCE) as (keyof AssessmentEvidence)[];
  return keys
    .filter((key) => evidence[key])
    .map((key) => EVIDENCE_DESCRIPTIONS[key]);
}

export function buildIdentifiedGapsList(
  evidence: AssessmentEvidence,
  aiMissingRequirements: string[]
): string[] {
  const gaps: string[] = [];

  for (const key of CORE_TRACE_CHECKPOINTS) {
    if (!evidence[key]) {
      gaps.push(EVIDENCE_DESCRIPTIONS[key]);
    }
  }

  for (const item of aiMissingRequirements) {
    const normalized = item.trim();
    if (
      normalized.length > 0 &&
      !gaps.some((g) => g.toLowerCase() === normalized.toLowerCase())
    ) {
      gaps.push(normalized);
    }
  }

  return gaps;
}

/**
 * Guarantees exactly ONE focused, Concept-Card-grounded next-step recommendation.
 * Strips unrelated topics or multi-step lists if the AI returns more than one sentence/item.
 */
export function selectPersonalizedNextStep(params: {
  understandingLabel: UnderstandingLabel;
  evidence: AssessmentEvidence;
  misconceptions: string[];
  aiNextStep?: string;
}): string {
  const joinedMisconceptions = params.misconceptions.join(" ").toLowerCase();

  if (
    joinedMisconceptions.includes("unsorted") ||
    joinedMisconceptions.includes("linear")
  ) {
    return "Practice verifying why Binary Search requires an ascending sorted array and eliminates half the remaining range instead of checking elements one by one.";
  }

  if (
    joinedMisconceptions.includes("value") &&
    joinedMisconceptions.includes("ind")
  ) {
    return "Write the zero-based index and its corresponding array value separately in each iteration so indices and values stay distinct.";
  }

  if (!params.evidence.mid_calculation || joinedMisconceptions.includes("mid")) {
    return "Trace the middle-index formula mid = floor((low + high) / 2) across several pairs of low and high boundaries.";
  }

  if (
    !params.evidence.boundary_updates ||
    joinedMisconceptions.includes("boundary") ||
    joinedMisconceptions.includes("low") ||
    joinedMisconceptions.includes("high")
  ) {
    return "Practice the transition from the current mid index to low = mid + 1 or high = mid - 1 after comparing array[mid] with the target.";
  }

  if (!params.evidence.inspection_count) {
    return "Count each mid element inspected during a trace and verify how the inspection count grows logarithmically with array size.";
  }

  if (params.understandingLabel === "Demonstrated Understanding") {
    return "Trace a Binary Search on the Concept Card array where the target is absent (for example, 30) to observe the low > high termination condition.";
  }

  const candidate = (params.aiNextStep ?? "").trim();
  if (candidate.length >= 12 && candidate.length <= 240) {
    const firstSentence = candidate.split(/(?<=[.!?])\s+/)[0]?.trim();
    if (firstSentence && firstSentence.length >= 12) {
      return firstSentence;
    }
  }

  return "Trace a Binary Search where the target is absent so you can confirm how low and high cross when low > high.";
}

export function buildSummaryExplanation(params: {
  label: UnderstandingLabel;
  hintCount: number;
  clarificationUsed: boolean;
  solutionRevealed: boolean;
  aiSummaryReason?: string;
}): string {
  if (params.label === "Demonstrated Understanding") {
    const clarificationNote = params.clarificationUsed
      ? " (after one neutral clarification)"
      : "";
    return `You accurately traced Binary Search from initial boundaries through the final target index without needing any hints${clarificationNote}.`;
  }

  if (params.label === "Developing") {
    const hintWord = params.hintCount === 1 ? "1 hint" : `${params.hintCount} hints`;
    return `You reached the correct Binary Search trace and final index with the support of ${hintWord}, showing growing command of boundary updates.`;
  }

  if (params.solutionRevealed) {
    return "The worked reference solution was revealed to conclude this run, giving you a complete step-by-step model to review before your next attempt.";
  }

  return (
    params.aiSummaryReason?.trim() ||
    "The session concluded with the worked solution so you can review each middle-index calculation and boundary update."
  );
}

export function buildRunSummary(params: {
  solvedByLearner: boolean;
  hintCount: number;
  clarificationUsed: boolean;
  solutionRevealed: boolean;
  evidence: AssessmentEvidence;
  misconceptions: string[];
  missingRequirements: string[];
  aiSummaryReason?: string;
  aiNextStep?: string;
}): RunSummary {
  const understandingLabel = computeUnderstandingLabel({
    solvedByLearner: params.solvedByLearner,
    hintCount: params.hintCount,
    solutionRevealed: params.solutionRevealed,
  });

  const understoodEvidence = buildUnderstoodEvidenceList(params.evidence);
  const identifiedGaps = params.solvedByLearner
    ? []
    : buildIdentifiedGapsList(params.evidence, params.missingRequirements);

  const nextStep = selectPersonalizedNextStep({
    understandingLabel,
    evidence: params.evidence,
    misconceptions: params.misconceptions,
    aiNextStep: params.aiNextStep,
  });

  const explanation = buildSummaryExplanation({
    label: understandingLabel,
    hintCount: params.hintCount,
    clarificationUsed: params.clarificationUsed,
    solutionRevealed: params.solutionRevealed,
    aiSummaryReason: params.aiSummaryReason,
  });

  return {
    understandingLabel,
    explanation,
    understoodEvidence,
    identifiedGaps,
    misconceptions: params.misconceptions,
    nextStep,
  };
}
