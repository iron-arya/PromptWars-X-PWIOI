"use client";

import { useEffect, useRef, type KeyboardEvent } from "react";
import { AlertTriangle, ArrowRight, Eye, Loader2 } from "lucide-react";
import {
  MAX_CLARIFICATIONS,
  MAX_HINTS,
  MAX_LEARNER_TURNS,
  type ConversationMessage,
  type TutorRunState,
} from "@/types/tutor";

interface IntelligencePanelProps {
  runState: TutorRunState;
  draft: string;
  onDraftChange: (value: string) => void;
  onSubmitAttempt: () => void;
  onShowSolution: () => void;
  isSubmitting: boolean;
  errorMessage: string | null;
  aiNotice: string | null;
}

function pad2(n: number): string {
  return String(n).padStart(2, "0");
}

function getTransmissionCategory(msg: ConversationMessage): {
  category: string;
  accentBorder: string;
  labelColor: string;
  bgClass: string;
} {
  switch (msg.kind) {
    case "hint":
      return {
        category: msg.hintNumber
          ? `GUIDED HINT // 0${msg.hintNumber}`
          : "GUIDED HINT",
        accentBorder: "border-l-2 border-l-[#FF7048]",
        labelColor: "text-[#FF7048]",
        bgClass: "bg-[#171C18]",
      };
    case "clarification":
      return {
        category: "CLARIFICATION",
        accentBorder: "border-l-2 border-l-[#D8FF45]",
        labelColor: "text-[#D8FF45]",
        bgClass: "bg-[#171C18]",
      };
    case "redirect":
      return {
        category: "FEEDBACK",
        accentBorder: "border-l-2 border-l-[#929A91]",
        labelColor: "text-[#929A91]",
        bgClass: "bg-[#111512]",
      };
    case "solution":
      return {
        category: "SOLUTION",
        accentBorder: "border-l-2 border-l-[#D8FF45]",
        labelColor: "text-[#D8FF45]",
        bgClass: "bg-[#171C18]",
      };
    case "summary":
    case "welcome":
    default:
      return {
        category: "OBSERVATION",
        accentBorder: "border-l-2 border-l-[#F0F0E8]",
        labelColor: "text-[#F0F0E8]",
        bgClass: "bg-[#171C18]/70",
      };
  }
}

function MiniProgressBar({
  value,
  max,
  fillClass,
}: {
  value: number;
  max: number;
  fillClass: string;
}) {
  return (
    <div className="mt-1.5 flex gap-1" aria-hidden="true">
      {Array.from({ length: max }).map((_, idx) => (
        <span
          key={idx}
          className={`h-1 flex-1 transition-colors duration-300 ${
            idx < value ? fillClass : "bg-[#303830]"
          }`}
        />
      ))}
    </div>
  );
}

export function IntelligencePanel({
  runState,
  draft,
  onDraftChange,
  onSubmitAttempt,
  onShowSolution,
  isSubmitting,
  errorMessage,
  aiNotice,
}: IntelligencePanelProps) {
  const logEndRef = useRef<HTMLDivElement | null>(null);
  const isCompleted = runState.runStatus === "completed";
  const queryCount = runState.clarificationUsed ? 1 : 0;

  useEffect(() => {
    logEndRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }, [runState.conversationHistory.length, isSubmitting, isCompleted]);

  const handleKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      if (!isSubmitting && !isCompleted) {
        onSubmitAttempt();
      }
    }
  };

  return (
    <aside
      aria-label="MindTrace Intelligence Mentor"
      className="flex w-full shrink-0 flex-col border-t border-[#303830] bg-[#111512] lg:w-[410px] lg:border-t-0 lg:border-l xl:w-[450px]"
    >
      {/* Panel Title Header */}
      <div className="border-b border-[#303830] px-4 py-3.5 sm:px-5">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h2 className="font-mono text-xs font-bold tracking-[0.16em] text-[#F0F0E8]">
              MINDTRACE INTELLIGENCE
            </h2>
            <p className="mt-0.5 font-mono text-[10px] tracking-[0.12em] text-[#929A91]">
              AI LEARNING MENTOR / GEMINI
            </p>
          </div>
          <span
            className={`h-2 w-2 ${
              isSubmitting
                ? "bg-[#FF7048] animate-pulse"
                : isCompleted
                  ? "bg-[#929A91]"
                  : "bg-[#D8FF45]"
            }`}
            aria-hidden="true"
          />
        </div>
      </div>

      {/* Live Session Instruments Strip */}
      <div
        aria-label="Live Session Instruments"
        className="grid grid-cols-3 border-b border-[#303830] bg-[#090B0A]"
      >
        <div className="border-r border-[#303830] px-3 py-2.5">
          <div className="font-mono text-[10px] font-semibold tracking-wider text-[#F0F0E8]">
            TURN COUNT: {pad2(runState.turnCount)}/{pad2(MAX_LEARNER_TURNS)}
          </div>
          <MiniProgressBar
            value={runState.turnCount}
            max={MAX_LEARNER_TURNS}
            fillClass="bg-[#F0F0E8]"
          />
        </div>

        <div className="border-r border-[#303830] px-3 py-2.5">
          <div className="font-mono text-[10px] font-semibold tracking-wider text-[#FF7048]">
            HINT COUNT: {pad2(runState.hintCount)}/{pad2(MAX_HINTS)}
          </div>
          <MiniProgressBar
            value={runState.hintCount}
            max={MAX_HINTS}
            fillClass="bg-[#FF7048]"
          />
        </div>

        <div className="px-3 py-2.5">
          <div className="font-mono text-[10px] font-semibold tracking-wider text-[#D8FF45]">
            QUERY COUNT: {pad2(queryCount)}/{pad2(MAX_CLARIFICATIONS)}
          </div>
          <MiniProgressBar
            value={queryCount}
            max={MAX_CLARIFICATIONS}
            fillClass="bg-[#D8FF45]"
          />
        </div>
      </div>

      {/* Provider / Fallback Telemetry Notice */}
      {aiNotice && (
        <div
          role="status"
          className="flex items-start gap-2 border-b border-[#303830] bg-[#1F1714] px-4 py-2.5 font-mono text-[11px] text-[#FF7048]"
        >
          <AlertTriangle
            className="mt-0.5 h-3.5 w-3.5 shrink-0"
            aria-hidden="true"
          />
          <span>{aiNotice}</span>
        </div>
      )}

      {/* Transmission Panels Feed */}
      <div
        className="flex-1 space-y-3 overflow-y-auto p-4 lg:max-h-[calc(100vh-320px)] lg:min-h-[300px]"
        aria-live="polite"
      >
        {runState.conversationHistory.map((msg) => {
          if (msg.role === "learner") {
            return (
              <article
                key={msg.id}
                className="animate-transmission border border-[#303830] bg-[#090B0A] p-3.5"
              >
                <div className="mb-1.5 flex items-center justify-between font-mono text-[10px] tracking-widest text-[#929A91]">
                  <span>LEARNER INPUT</span>
                  {msg.turnNumber && <span>TURN 0{msg.turnNumber}</span>}
                </div>
                <p className="whitespace-pre-wrap text-xs leading-relaxed text-[#F0F0E8] sm:text-sm">
                  {msg.content}
                </p>
              </article>
            );
          }

          const meta = getTransmissionCategory(msg);
          return (
            <article
              key={msg.id}
              className={`animate-transmission border border-[#303830] p-3.5 ${meta.accentBorder} ${meta.bgClass}`}
            >
              <div className="mb-2 flex flex-wrap items-center justify-between gap-2 border-b border-[#303830]/70 pb-1.5">
                <span
                  className={`font-mono text-[10px] font-bold tracking-[0.14em] ${meta.labelColor}`}
                >
                  {meta.category}
                </span>
                {msg.isFallback && (
                  <span className="border border-[#FF7048]/60 bg-[#090B0A] px-1.5 py-0.5 font-mono text-[9px] font-semibold tracking-wider text-[#FF7048]">
                    LIMITED FALLBACK
                  </span>
                )}
              </div>

              <div
                className={`whitespace-pre-wrap text-xs leading-relaxed text-[#F0F0E8]/95 sm:text-sm ${
                  msg.kind === "solution"
                    ? "border border-[#303830] bg-[#090B0A] p-3 font-mono text-[11px] sm:text-xs"
                    : ""
                }`}
              >
                {msg.content}
              </div>
            </article>
          );
        })}

        {isSubmitting && (
          <div className="animate-transmission flex items-center gap-2 border border-[#303830] border-l-2 border-l-[#D8FF45] bg-[#171C18] px-3.5 py-3 font-mono text-[11px] text-[#D8FF45]">
            <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
            <span>ANALYSING REASONING SIGNAL...</span>
          </div>
        )}

        <div ref={logEndRef} />
      </div>

      {/* Request Error Alert */}
      {errorMessage && (
        <div
          role="alert"
          className="border-t border-[#303830] bg-[#1F1714] px-4 py-2.5 font-mono text-[11px] text-[#FF7048]"
        >
          {errorMessage}
        </div>
      )}

      {/* Command-Console Learner Input (Pinned at Bottom) */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (!isSubmitting && !isCompleted) {
            onSubmitAttempt();
          }
        }}
        className="border-t border-[#303830] bg-[#090B0A] p-4"
      >
        <div className="mb-2 flex items-center justify-between gap-2">
          <label
            htmlFor="learner-reasoning-input"
            className="font-mono text-[10px] font-bold tracking-[0.16em] text-[#D8FF45]"
          >
            SUBMIT YOUR REASONING
          </label>
          <span className="font-mono text-[9px] text-[#929A91]">
            ENTER TO SEND · SHIFT+ENTER NEWLINE
          </span>
        </div>

        <div className="relative flex items-stretch border border-[#303830] bg-[#111512] focus-within:border-[#D8FF45]">
          <textarea
            id="learner-reasoning-input"
            rows={3}
            value={draft}
            onChange={(e) => onDraftChange(e.target.value)}
            onKeyDown={handleKeyDown}
            disabled={isCompleted || isSubmitting}
            placeholder={
              isCompleted
                ? "Experiment concluded. Restart experiment to begin a new session."
                : "Describe what you think happens next..."
            }
            className="min-w-0 flex-1 resize-none bg-transparent px-3 py-2.5 text-sm text-[#F0F0E8] placeholder:text-[#929A91]/70 focus:outline-none disabled:cursor-not-allowed disabled:opacity-50"
          />

          <button
            type="submit"
            disabled={isCompleted || isSubmitting}
            aria-label="Submit reasoning"
            title="Submit reasoning"
            className="flex w-12 shrink-0 items-center justify-center border-l border-[#303830] bg-[#171C18] text-[#D8FF45] transition-colors hover:bg-[#D8FF45] hover:text-[#090B0A] focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[#D8FF45] disabled:cursor-not-allowed disabled:opacity-40"
          >
            {isSubmitting ? (
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
            ) : (
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            )}
          </button>
        </div>

        <div className="mt-2.5 flex items-center justify-between gap-2">
          <span className="font-mono text-[10px] text-[#929A91]">
            {isCompleted
              ? "SESSION LOCKED"
              : `ATTEMPT ${runState.turnCount + 1} OF ${MAX_LEARNER_TURNS}`}
          </span>

          <button
            type="button"
            onClick={onShowSolution}
            disabled={isCompleted || isSubmitting}
            className="inline-flex items-center gap-1.5 border border-[#303830] bg-[#171C18] px-3 py-1.5 font-mono text-[11px] font-semibold uppercase tracking-wider text-[#F0F0E8] transition-colors hover:border-[#FF7048] hover:text-[#FF7048] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#FF7048] disabled:cursor-not-allowed disabled:opacity-40"
          >
            <Eye className="h-3 w-3" aria-hidden="true" />
            Show Solution
          </button>
        </div>
      </form>
    </aside>
  );
}
