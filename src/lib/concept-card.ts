import type { ArrayVisualizationStep, AssessmentEvidence } from "@/types/tutor";

export const CONCEPT_CARD = {
  title: "Binary Search on a Sorted Array",
  learningObjective:
    "By the end of the interaction, the learner should be able to explain how Binary Search works on a sorted array, trace the changes to search boundaries, and identify the position of a target element.",
  overview:
    "Binary Search is an efficient searching algorithm used to find an element in a sorted collection. Instead of checking every element individually, it repeatedly divides the search range into two halves.",
  algorithmSteps: [
    "Initialise low to the first index and high to the last index.",
    "Calculate: mid = floor((low + high) / 2)",
    "Compare array[mid] with the target: if equal, the target is found; if array[mid] < target, update low = mid + 1; if array[mid] > target, update high = mid - 1.",
    "Repeat while low <= high.",
    "If low > high, the target is not present.",
  ],
  importantPoints: [
    "The input must be sorted in ascending order.",
    "Array indexing starts from zero.",
    "Each iteration eliminates approximately half of the remaining search range.",
    "Time complexity: O(log n).",
    "Auxiliary space for the iterative approach: O(1).",
    "Assume all array elements are distinct.",
  ],
  practiceExercise: {
    array: [3, 8, 12, 17, 23, 31, 38, 42, 56] as const,
    target: 31,
    requiredComponents: [
      "Initial low and high.",
      "Mid index and corresponding array element in every iteration.",
      "How low or high changes after each comparison.",
      "Final index where the target is found.",
      "Number of middle elements inspected.",
    ],
  },
} as const;

export interface ReferenceIteration {
  iteration: number;
  low: number;
  high: number;
  mid: number;
  valueAtMid: number;
  comparison: string;
  nextAction: string;
}

export const REFERENCE_ITERATIONS: readonly ReferenceIteration[] = [
  {
    iteration: 1,
    low: 0,
    high: 8,
    mid: 4,
    valueAtMid: 23,
    comparison: "31 is greater than 23.",
    nextAction: "Update low = 5.",
  },
  {
    iteration: 2,
    low: 5,
    high: 8,
    mid: 6,
    valueAtMid: 38,
    comparison: "31 is smaller than 38.",
    nextAction: "Update high = 5.",
  },
  {
    iteration: 3,
    low: 5,
    high: 5,
    mid: 5,
    valueAtMid: 31,
    comparison: "31 equals array[5] = 31.",
    nextAction: "Target found.",
  },
] as const;

export const REFERENCE_FINAL_RESULT = {
  target: 31,
  index: 5,
  middleElementsInspected: 3,
  midSequence: [4, 6, 5] as const,
  searchSuccessful: true,
} as const;

export const OFFICIAL_REFERENCE_SOLUTION_TEXT = [
  "Iteration 1:",
  "- Low = 0",
  "- High = 8",
  "- Mid = 4",
  "- Array[4] = 23",
  "- 31 is greater than 23.",
  "- Update low = 5.",
  "",
  "Iteration 2:",
  "- Low = 5",
  "- High = 8",
  "- Mid = 6",
  "- Array[6] = 38",
  "- 31 is smaller than 38.",
  "- Update high = 5.",
  "",
  "Iteration 3:",
  "- Low = 5",
  "- High = 5",
  "- Mid = 5",
  "- Array[5] = 31",
  "- Target found.",
  "",
  "Final result:",
  "- Target = 31",
  "- Index = 5",
  "- Middle elements inspected = 3",
  "- Search successful = Yes.",
].join("\n");

export const VISUALIZATION_STEPS: readonly ArrayVisualizationStep[] = [
  {
    label: "Iteration 1",
    low: 0,
    high: 8,
    mid: 4,
    foundIndex: null,
    caption: "Low = 0, High = 8 -> Mid = floor((0 + 8) / 2) = 4 (Array[4] = 23 < 31, so update low = 5).",
  },
  {
    label: "Iteration 2",
    low: 5,
    high: 8,
    mid: 6,
    foundIndex: null,
    caption: "Low = 5, High = 8 -> Mid = floor((5 + 8) / 2) = 6 (Array[6] = 38 > 31, so update high = 5).",
  },
  {
    label: "Iteration 3",
    low: 5,
    high: 5,
    mid: 5,
    foundIndex: 5,
    caption: "Low = 5, High = 5 -> Mid = floor((5 + 5) / 2) = 5 (Array[5] = 31 == 31, target found!).",
  },
] as const;

export const INITIAL_EVIDENCE: AssessmentEvidence = {
  initial_bounds: false,
  mid_calculation: false,
  mid_elements: false,
  boundary_updates: false,
  final_index: false,
  inspection_count: false,
  sorted_input_reasoning: false,
  half_elimination_reasoning: false,
  termination_reasoning: false,
};

export const EVIDENCE_DESCRIPTIONS: Record<keyof AssessmentEvidence, string> = {
  initial_bounds: "Identified initial search boundaries (low = 0, high = 8)",
  mid_calculation: "Applied the middle-index formula mid = floor((low + high) / 2)",
  mid_elements: "Traced the middle indices and their array values (4->23, 6->38, 5->31)",
  boundary_updates: "Updated low = mid + 1 and high = mid - 1 accurately after comparisons",
  final_index: "Identified the target's zero-based final index (index 5)",
  inspection_count: "Counted the middle elements inspected (3 inspections)",
  sorted_input_reasoning: "Recognised that Binary Search requires an ascending sorted array",
  half_elimination_reasoning: "Understood how each comparison eliminates half of the search range",
  termination_reasoning: "Recognised termination when the target is found or low > high",
};

export const CORE_TRACE_CHECKPOINTS: readonly (keyof AssessmentEvidence)[] = [
  "initial_bounds",
  "mid_calculation",
  "mid_elements",
  "boundary_updates",
  "final_index",
  "inspection_count",
] as const;

export const WELCOME_MESSAGE =
  "Welcome to MindTrace AI! Examine the Binary Search exercise on the left: array [3, 8, 12, 17, 23, 31, 38, 42, 56] with target 31. In your own words or as a step-by-step trace, explain the initial bounds, every middle index and value checked, how low or high updates, the final index, and how many middle elements are inspected.";
