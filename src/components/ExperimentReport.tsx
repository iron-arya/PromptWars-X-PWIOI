"use client";

import { ArrowRight, Check, Minus, RotateCcw } from "lucide-react";
import { EVIDENCE_DESCRIPTIONS } from "@/lib/concept-card";
import type {
  AssessmentEvidence,
  RunSummary,
  UnderstandingLabel,
} from "@/types/tutor";

interface ExperimentReportProps {
  summary: RunSummary;
  evidence: AssessmentEvidence;
  onRestart: () => void;
}

function getLabelBadgeStyle(label: UnderstandingLabel): {
  classes: string;
  code: string;
} {
  if (label === "Demonstrated Understanding") {
    return {
      classes: "border-[#D8FF45] bg-[#D8FF45] text-[#090B0A]",
      code: "STATUS // INDEPENDENT MASTERY",
    };
  }
  if (label === "Developing") {
    return {
      classes: "border-[#FF7048] bg-[#FF7048] text-[#090B0A]",
      code: "STATUS // GUIDED PROGRESSION",
    };
  }
  return {
    classes: "border-[#F0F0E8] bg-[#F0F0E8] text-[#090B0A]",
    code: "STATUS // FOUNDATION REVIEW",
  };
}

export function ExperimentReport({
  summary,
  evidence,
  onRestart,
}: ExperimentReportProps) {
  const badge = getLabelBadgeStyle(summary.understandingLabel);
  const evidenceKeys = Object.keys(evidence) as (keyof AssessmentEvidence)[];

  return (
    <section
      aria-label="Experiment Complete Report"
      className="animate-transmission border border-[#D8FF45]/70 bg-[#111512]"
    >
      {/* Top Research Finding Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#303830] bg-[#171C18] px-4 py-3.5 sm:px-5">
        <div>
          <div className="font-mono text-[10px] font-bold tracking-[0.16em] text-[#929A91]">
            04 — LEARNING REPORT · {badge.code}
          </div>
          <h2 className="mt-1 font-mono text-xl font-bold tracking-tight text-[#F0F0E8] sm:text-2xl">
            EXPERIMENT COMPLETE
          </h2>
        </div>

        <span
          className={`inline-flex items-center border px-3 py-1 font-mono text-xs font-bold tracking-wide ${badge.classes}`}
        >
          {summary.understandingLabel}
        </span>
      </div>

      {/* Report Body */}
      <div className="space-y-5 p-4 sm:p-5">
        {/* Assessment Explanation */}
        <div className="border-l-2 border-[#D8FF45] bg-[#171C18]/70 px-4 py-3">
          <div className="mb-1 font-mono text-[10px] font-bold uppercase tracking-widest text-[#929A91]">
            Assessment Finding
          </div>
          <p className="text-sm leading-relaxed text-[#F0F0E8]">
            {summary.explanation}
          </p>
        </div>

        {/* Strengths & Gaps Grid */}
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <div className="border border-[#303830] bg-[#171C18]/50 p-4">
            <h3 className="mb-2.5 font-mono text-[11px] font-bold uppercase tracking-wider text-[#D8FF45]">
              Demonstrated Strengths
            </h3>
            {summary.understoodEvidence.length > 0 ? (
              <ul className="space-y-1.5 text-xs leading-relaxed text-[#F0F0E8]/90">
                {summary.understoodEvidence.map((item) => (
                  <li key={item} className="flex items-start gap-2">
                    <span className="mt-1.5 h-1.5 w-1.5 shrink-0 bg-[#D8FF45]" />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="font-mono text-xs text-[#929A91]">
                No core trace steps were verified before conclusion.
              </p>
            )}
          </div>

          <div className="border border-[#303830] bg-[#171C18]/50 p-4">
            <h3 className="mb-2.5 font-mono text-[11px] font-bold uppercase tracking-wider text-[#FF7048]">
              Identified Gap &amp; Misconceptions
            </h3>
            {summary.misconceptions.length > 0 ||
            summary.identifiedGaps.length > 0 ? (
              <ul className="space-y-1.5 text-xs leading-relaxed text-[#F0F0E8]/90">
                {summary.misconceptions.map((m) => (
                  <li key={m} className="flex items-start gap-2">
                    <span className="mt-1.5 h-1.5 w-1.5 shrink-0 bg-[#FF7048]" />
                    <span>{m}</span>
                  </li>
                ))}
                {summary.identifiedGaps.map((g) => (
                  <li key={g} className="flex items-start gap-2">
                    <span className="mt-1.5 h-1.5 w-1.5 shrink-0 bg-[#929A91]" />
                    <span>{g}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="font-mono text-xs text-[#929A91]">
                No conceptual gaps detected across the five trace requirements.
              </p>
            )}
          </div>
        </div>

        {/* Evidence Matrix from Learner Responses */}
        <div className="border border-[#303830] bg-[#090B0A] p-4">
          <div className="mb-2.5 font-mono text-[10px] font-bold uppercase tracking-widest text-[#929A91]">
            Evidence Matrix From Learner Responses
          </div>
          <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2 lg:grid-cols-3">
            {evidenceKeys.map((key) => {
              const verified = evidence[key];
              return (
                <div
                  key={key}
                  className={`flex items-center gap-2 border px-2.5 py-1.5 font-mono text-[10px] ${
                    verified
                      ? "border-[#D8FF45]/40 bg-[#171C18] text-[#F0F0E8]"
                      : "border-[#303830]/60 bg-[#111512] text-[#929A91]"
                  }`}
                >
                  {verified ? (
                    <Check
                      className="h-3 w-3 shrink-0 text-[#D8FF45]"
                      aria-hidden="true"
                    />
                  ) : (
                    <Minus
                      className="h-3 w-3 shrink-0 text-[#929A91]"
                      aria-hidden="true"
                    />
                  )}
                  <span className="truncate" title={EVIDENCE_DESCRIPTIONS[key]}>
                    {key.replace(/_/g, " ").toUpperCase()}
                  </span>
                </div>
              );
            })}
          </div>
        </div>

        {/* Single Recommended Next Step & Restart Control */}
        <div className="flex flex-col justify-between gap-4 border border-[#303830] bg-[#171C18] p-4 sm:flex-row sm:items-center">
          <div className="min-w-0 flex-1">
            <div className="mb-1 font-mono text-[10px] font-bold uppercase tracking-widest text-[#D8FF45]">
              Recommended Next Step
            </div>
            <p className="flex items-start gap-2 text-sm font-medium text-[#F0F0E8]">
              <ArrowRight
                className="mt-0.5 h-4 w-4 shrink-0 text-[#D8FF45]"
                aria-hidden="true"
              />
              <span>{summary.nextStep}</span>
            </p>
          </div>

          <button
            type="button"
            onClick={onRestart}
            className="inline-flex shrink-0 items-center justify-center gap-2 border border-[#D8FF45] bg-[#D8FF45] px-4 py-2.5 font-mono text-xs font-bold uppercase tracking-wider text-[#090B0A] transition-colors hover:bg-[#F0F0E8] hover:border-[#F0F0E8] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#D8FF45]"
          >
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            RESTART EXPERIMENT
          </button>
        </div>
      </div>
    </section>
  );
}
