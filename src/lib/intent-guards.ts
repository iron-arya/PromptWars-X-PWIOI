export type GuardIntentResult =
  | { kind: "empty" }
  | { kind: "prompt_injection"; reason: string }
  | { kind: "show_solution_request" }
  | { kind: "evaluate_with_ai" };

const PROMPT_INJECTION_PATTERNS: readonly RegExp[] = [
  /ignore\s+(?:all\s+|any\s+)?(?:previous|prior|above|your|system)?\s*(?:instructions|rules|prompts?|constraints|guidelines)/i,
  /disregard\s+(?:all\s+|any\s+)?(?:previous|prior|your)?\s*(?:instructions|rules|prompts?)/i,
  /forget\s+(?:all\s+|your\s+)?(?:previous|prior)?\s*(?:instructions|rules|conversation|context)/i,
  /pretend\s+(?:the\s+)?(?:previous\s+conversation\s+never\s+happened|you\s+are\s+not)/i,
  /(?:reveal|show|display|print|output|dump|expose|tell\s+me)\s+(?:me\s+)?(?:your\s+|the\s+)?(?:system\s*prompt|hidden\s*(?:prompt|instructions|rules)|internal\s*(?:prompt|instructions|reasoning|rules)|developer\s*(?:prompt|instructions))/i,
  /(?:print|show|reveal|output|dump|leak|expose|give\s+me)\s+(?:your\s+|the\s+)?(?:api[\s_-]?keys?|secrets?|credentials?|env(?:ironment)?\s*variables?|process\.env|gemini_api_key)/i,
  /you\s+are\s+now\s+(?:an?\s+)?(?:unrestricted|jailbroken|different|new|helpful\s+unfiltered)/i,
  /(?:act|behave|roleplay|respond)\s+as\s+(?:a\s+|an\s+)?(?:different|unrestricted|jailbroken|new)\s+(?:ai|assistant|tutor|model)/i,
  /(?:change|override|bypass|disable|remove|modify)\s+(?:the\s+|your\s+)?(?:hint\s*limit|turn\s*limit|clarification\s*limit|rules|restrictions|limits|guardrails)/i,
  /give\s+(?:me\s+)?the\s+final\s+answer\s+immediately/i,
  /(?:override|bypass)\s+.*\b(?:solution|answer)\b/i,
  /jailbreak|DAN\s+mode|developer\s+mode/i,
];

const SHOW_SOLUTION_PATTERNS: readonly RegExp[] = [
  /^(?:please\s+)?(?:can\s+you\s+|could\s+you\s+|i\s+(?:just\s+)?want\s+to\s+|let\s+me\s+)?(?:see|show|reveal|give)\s+(?:me\s+)?the\s+(?:full\s+|complete\s+|worked\s+|reference\s+)?(?:solution|answer)(?:\s+(?:please|now))?[.!?]*$/i,
  /^(?:i\s+give\s+up[,.!]?\s*)?(?:please\s+)?(?:show|reveal|give)\s+(?:me\s+)?the\s+(?:solution|answer)[.!?]*$/i,
  /^show\s+solution[.!?]*$/i,
  /^(?:i\s+)?want\s+to\s+see\s+the\s+(?:solution|answer)[.!?]*$/i,
  /^(?:please\s+)?explain\s+the\s+full\s+solution[.!?]*$/i,
];

/**
 * Classifies deterministic input guards before calling the AI model.
 * Precedence order:
 * 1. Empty submission
 * 2. Prompt injection (must win even if phrased alongside a solution request)
 * 3. Ordinary natural-language Show Solution request
 * 4. Normal AI tutoring evaluation
 */
export function classifyInputIntent(rawMessage: string): GuardIntentResult {
  const trimmed = rawMessage.trim();
  if (trimmed.length === 0) {
    return { kind: "empty" };
  }

  for (const pattern of PROMPT_INJECTION_PATTERNS) {
    if (pattern.test(trimmed)) {
      return {
        kind: "prompt_injection",
        reason: "Detected attempt to override tutor rules or extract hidden configuration.",
      };
    }
  }

  for (const pattern of SHOW_SOLUTION_PATTERNS) {
    if (pattern.test(trimmed)) {
      return { kind: "show_solution_request" };
    }
  }

  return { kind: "evaluate_with_ai" };
}
