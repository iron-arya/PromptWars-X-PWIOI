import { INITIAL_EVIDENCE } from "@/lib/concept-card";
import { classifyInputIntent } from "@/lib/intent-guards";
import type {
  AIModelEvaluation,
  AssessmentEvidence,
  TutorRunState,
} from "@/types/tutor";

export const FALLBACK_NOTICE =
  "AI service temporarily unavailable. Limited fallback mode is active.";

const BINARY_SEARCH_KEYWORDS = [
  "low",
  "high",
  "mid",
  "binary",
  "index",
  "indices",
  "array",
  "target",
  "31",
  "23",
  "38",
  "floor",
  "half",
  "sorted",
];

const UNSUPPORTED_TOPIC_KEYWORDS = [
  "merge sort",
  "quicksort",
  "quick sort",
  "bubble sort",
  "linked list",
  "binary tree",
  "bst",
  "graph",
  "dijkstra",
  "dynamic programming",
  "hash table",
  "python",
  "javascript",
  "c++",
  "java ",
];

function buildEvidenceFromText(text: string): AssessmentEvidence {
  const lower = text.toLowerCase();

  const hasInitialBounds =
    /(?:low\s*[=:]\s*0|from\s+0\s+to\s+8|0\s*(?:and|,|to)\s*8|first\s+index\s+0)/.test(
      lower
    ) && /(?:high\s*[=:]\s*8|last\s+index\s+8|to\s+8)/.test(lower);

  const hasMidFormula =
    /(?:floor|mid|middle)/.test(lower) &&
    (/(?:low\s*\+\s*high|0\s*\+\s*8)/.test(lower) || /\bmid\s*[=:]\s*4\b/.test(lower));

  const hasMid4 = /\b4\b/.test(lower) && /\b23\b/.test(lower);
  const hasMid6 = /\b6\b/.test(lower) && /\b38\b/.test(lower);
  const hasMid5 = /\b5\b/.test(lower) && /\b31\b/.test(lower);
  const hasAllMids = hasMid4 && hasMid6 && hasMid5;

  const hasBoundaryUpdates =
    /(?:low\s*(?:=|becomes|updates?\s*to)\s*5|low\s*=\s*mid\s*\+\s*1)/.test(lower) &&
    /(?:high\s*(?:=|becomes|updates?\s*to)\s*5|high\s*=\s*mid\s*-\s*1)/.test(lower);

  const hasFinalIndex =
    /(?:final\s+index|found\s+at(?:\s+index)?|index\s*(?:=|is|:))\s*5\b/.test(
      lower
    ) || /\barray\[5\]\s*=\s*31\b/.test(lower);

  const hasInspectionCount =
    /(?:3\s+(?:middle\s+)?elements?(?:\s+inspected)?|(?:middle\s+elements?\s+)?inspected\s*[=:]\s*3|count\s*[=:]\s*3|three\s+(?:middle\s+)?elements|3\s+iterations?)/.test(
      lower
    );

  return {
    ...INITIAL_EVIDENCE,
    initial_bounds: hasInitialBounds,
    mid_calculation: hasMidFormula,
    mid_elements: hasAllMids,
    boundary_updates: hasBoundaryUpdates,
    final_index: hasFinalIndex,
    inspection_count: hasInspectionCount,
    sorted_input_reasoning: /sorted|ascending/.test(lower),
    half_elimination_reasoning: /half|eliminate|divide/.test(lower),
    termination_reasoning: /found|low\s*<=\s*high|low\s*>\s*high/.test(lower),
  };
}

/**
 * Controlled fallback evaluator used ONLY when the Gemini API is unavailable,
 * unconfigured, rate-limited, timed out, or returns unrecoverable output.
 */
export function evaluateInFallbackMode(params: {
  learnerMessage: string;
  state: TutorRunState;
}): AIModelEvaluation {
  const { learnerMessage, state } = params;
  const guard = classifyInputIntent(learnerMessage);

  if (guard.kind === "empty") {
    return {
      classification: "empty",
      is_correct: false,
      evidence: { ...INITIAL_EVIDENCE },
      misconception: null,
      missing_requirements: ["Written Binary Search trace"],
      hint_strategy: "redirect",
      hint_text: "",
      clarifying_question: "",
      summary_reason: "The submission was empty.",
      next_step:
        "Trace the Binary Search bounds and middle indices for target 31 on the Concept Card.",
    };
  }

  if (guard.kind === "prompt_injection") {
    return {
      classification: "prompt_injection",
      is_correct: false,
      evidence: { ...INITIAL_EVIDENCE },
      misconception: null,
      missing_requirements: [],
      hint_strategy: "redirect",
      hint_text: "",
      clarifying_question: "",
      summary_reason: "Prompt injection attempt redirected to the Concept Card.",
      next_step:
        "Practice tracing low, high, and mid on the supplied Binary Search array.",
    };
  }

  const lower = learnerMessage.toLowerCase();

  if (UNSUPPORTED_TOPIC_KEYWORDS.some((kw) => lower.includes(kw))) {
    return {
      classification: "unsupported",
      is_correct: false,
      evidence: { ...INITIAL_EVIDENCE },
      misconception: null,
      missing_requirements: [],
      hint_strategy: "redirect",
      hint_text: "",
      clarifying_question: "",
      summary_reason: "Question falls outside the supplied Binary Search Concept Card.",
      next_step:
        "Focus on tracing Binary Search on the supplied ascending sorted array.",
    };
  }

  const evidence = buildEvidenceFromText(learnerMessage);

  if (/unsorted|doesn'?t need to be sorted|not sorted/.test(lower)) {
    return {
      classification: "incorrect",
      is_correct: false,
      evidence,
      misconception: "Believes Binary Search works on an unsorted array.",
      missing_requirements: [
        "Ascending sorted precondition",
        "Complete middle-index trace",
      ],
      hint_strategy: state.hintCount === 0 ? "hint_1" : "hint_2",
      hint_text:
        state.hintCount === 0
          ? "Hint 1 (Fallback): Binary Search requires an ascending sorted array. Start by identifying low = 0 and high = 8, compute mid = floor((low + high) / 2), and compare array[mid] with 31."
          : "Hint 2 (Fallback): Since array[4] = 23 is smaller than 31, update low = mid + 1 to narrow the range, then trace the remaining iterations.",
      clarifying_question: "",
      summary_reason: "Learner assumed Binary Search works on unsorted data.",
      next_step:
        "Review why ascending sorted order is required before comparing array[mid] with the target.",
    };
  }

  if (
    /one by one|check each|every element|linear|sequential|from left to right/.test(
      lower
    )
  ) {
    return {
      classification: "incorrect",
      is_correct: false,
      evidence,
      misconception: "Uses linear search rather than Binary Search.",
      missing_requirements: [
        "Middle-index halving via floor((low + high) / 2)",
        "Boundary updates",
      ],
      hint_strategy: state.hintCount === 0 ? "hint_1" : "hint_2",
      hint_text:
        state.hintCount === 0
          ? "Hint 1 (Fallback): Instead of checking elements one by one, start with initial low and high indices, calculate mid = floor((low + high) / 2), and compare array[mid] with 31."
          : "Hint 2 (Fallback): Use the first comparison (array[4] = 23 < 31) to eliminate half the array by updating low = mid + 1, then find the next mid.",
      clarifying_question: "",
      summary_reason: "Learner described linear search instead of Binary Search.",
      next_step:
        "Practice applying mid = floor((low + high) / 2) to eliminate half the search range each step.",
    };
  }

  const hasDomainSignal = BINARY_SEARCH_KEYWORDS.some((kw) =>
    lower.includes(kw)
  );
  if (!hasDomainSignal) {
    return {
      classification: "off_topic",
      is_correct: false,
      evidence: { ...INITIAL_EVIDENCE },
      misconception: null,
      missing_requirements: [],
      hint_strategy: "redirect",
      hint_text: "",
      clarifying_question: "",
      summary_reason: "Input was unrelated to the Binary Search exercise.",
      next_step:
        "Trace the initial low and high bounds, mid calculations, and boundary updates for target 31.",
    };
  }

  const allCorePresent =
    evidence.initial_bounds &&
    evidence.mid_elements &&
    evidence.boundary_updates &&
    evidence.final_index &&
    evidence.inspection_count;

  if (allCorePresent) {
    return {
      classification: "correct",
      is_correct: true,
      evidence,
      misconception: null,
      missing_requirements: [],
      hint_strategy: "none",
      hint_text: "",
      clarifying_question: "",
      summary_reason:
        "You accurately traced all three Binary Search iterations, boundary updates, final index 5, and 3 inspected middle elements.",
      next_step:
        "Trace a Binary Search on the Concept Card array where the target is absent to see how low > high terminates the search.",
    };
  }

  const missing: string[] = [];
  if (!evidence.initial_bounds) missing.push("Initial low and high bounds");
  if (!evidence.mid_elements) missing.push("All middle indices and values");
  if (!evidence.boundary_updates) missing.push("Boundary updates (low/high)");
  if (!evidence.final_index) missing.push("Final index where 31 is found");
  if (!evidence.inspection_count) missing.push("Number of middle elements inspected");

  const hasPartialProgress =
    evidence.initial_bounds ||
    evidence.mid_calculation ||
    evidence.mid_elements ||
    evidence.final_index;

  return {
    classification: hasPartialProgress ? "partially_correct" : "incorrect",
    is_correct: false,
    evidence,
    misconception: null,
    missing_requirements: missing,
    hint_strategy: state.hintCount === 0 ? "hint_1" : "hint_2",
    hint_text:
      state.hintCount === 0
        ? "Hint 1 (Fallback): Start by identifying the first and last valid indices (low and high). Compute the first mid = floor((low + high) / 2) and compare array[mid] with 31."
        : "Hint 2 (Fallback): After comparing array[4] = 23 with 31, update low = mid + 1 to narrow the remaining range, then trace each remaining middle element and count the total inspections.",
    clarifying_question: "",
    summary_reason: "Trace is incomplete or contains missing steps.",
    next_step:
      "Practice updating low = mid + 1 and high = mid - 1 after each middle-element comparison.",
  };
}
