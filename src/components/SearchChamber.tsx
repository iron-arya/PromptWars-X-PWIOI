"use client";

import { useState } from "react";
import { ChevronDown, ChevronUp } from "lucide-react";
import { ExperimentReport } from "@/components/ExperimentReport";
import { SearchTrace } from "@/components/SearchTrace";
import { CONCEPT_CARD, VISUALIZATION_STEPS } from "@/lib/concept-card";
import type { TutorRunState } from "@/types/tutor";

interface SearchChamberProps {
  runState: TutorRunState;
  onRestart: () => void;
}

export function SearchChamber({ runState, onRestart }: SearchChamberProps) {
  const [notesOpen, setNotesOpen] = useState(false);
  const [selectedStepIdx, setSelectedStepIdx] = useState<number>(
    VISUALIZATION_STEPS.length - 1
  );

  const array = CONCEPT_CARD.practiceExercise.array;
  const target = CONCEPT_CARD.practiceExercise.target;
  const isCompleted = runState.runStatus === "completed";
  const evidence = runState.learnerAssessment.evidence;

  // Derive active array boundaries strictly from legitimate run state (never spoil final answer)
  let low = 0;
  let high = array.length - 1;
  let mid: number | null = null;
  let foundIndex: number | null = null;
  let telemetryCaption =
    "INITIAL WINDOW [0..8] ESTABLISHED · AWAITING LEARNER TRACE";

  if (isCompleted) {
    const step = VISUALIZATION_STEPS[selectedStepIdx] ?? VISUALIZATION_STEPS[2];
    low = step.low;
    high = step.high;
    mid = step.mid;
    foundIndex = step.foundIndex;
    telemetryCaption = step.caption.toUpperCase();
  } else if (runState.hintCount >= 2 || evidence.mid_elements) {
    // Only after Iteration 1 is established via Hint 2 or learner's demonstrated trace
    low = 5;
    high = 8;
    mid = 4;
    telemetryCaption =
      "ITERATION 01 ESTABLISHED: ARRAY[4]=23 < 31 -> WINDOW NARROWED TO [5..8]";
  } else if (runState.hintCount === 1) {
    telemetryCaption =
      "HINT 01 ACTIVE: COMPUTE MID = FLOOR((LOW + HIGH) / 2) AND COMPARE WITH 31";
  }

  // Bracket positioning across the 9-column instrument grid
  const bracketLeftPct = (low / array.length) * 100;
  const bracketWidthPct = ((high - low + 1) / array.length) * 100;

  return (
    <main className="flex-1 min-w-0 bg-[#090B0A] p-4 sm:p-6 lg:p-8">
      <div className="mx-auto flex max-w-5xl flex-col gap-7">
        {/* Top Protocol Header & Dramatic Numerical Target */}
        <section className="flex flex-col justify-between gap-5 border-b border-[#303830] pb-6 sm:flex-row sm:items-end">
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-2.5 font-mono text-[11px] font-semibold tracking-[0.16em] text-[#929A91]">
              <span className="text-[#D8FF45]">EXPERIMENT 001</span>
              <span className="text-[#303830]">/</span>
              <span>SEARCH PROTOCOL</span>
            </div>
            <h1 className="text-3xl font-extrabold tracking-tight text-[#F0F0E8] sm:text-5xl">
              Find the signal.
            </h1>
          </div>

          {/* Dramatic Target Display */}
          <div className="flex items-baseline gap-3 self-start border border-[#303830] bg-[#111512] px-4 py-3 sm:self-auto">
            <span className="font-mono text-xs font-semibold tracking-[0.15em] text-[#929A91]">
              TARGET /
            </span>
            <span className="font-mono text-3xl font-bold leading-none text-[#D8FF45] sm:text-4xl">
              {target}
            </span>
          </div>
        </section>

        {/* 04 — End-of-Experiment Report (Transforms central chamber on completion while keeping array visible below) */}
        {isCompleted && runState.summary && (
          <div id="section-report">
            <ExperimentReport
              summary={runState.summary}
              evidence={runState.learnerAssessment.evidence}
              onRestart={onRestart}
            />
          </div>
        )}

        {/* 01 — OBJECTIVE & CONCEPT PROTOCOL */}
        <section
          id="section-objective"
          aria-label="Experiment Objective"
          className="border border-[#303830] bg-[#111512]"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#303830] px-4 py-2.5">
            <span className="font-mono text-[11px] font-semibold tracking-[0.14em] text-[#929A91]">
              01 — OBJECTIVE &amp; SPECIFICATION
            </span>
            <button
              type="button"
              onClick={() => setNotesOpen((prev) => !prev)}
              aria-expanded={notesOpen}
              className="inline-flex items-center gap-1.5 font-mono text-[11px] font-semibold text-[#F0F0E8] transition-colors hover:text-[#D8FF45]"
            >
              <span>{notesOpen ? "HIDE PROTOCOL NOTES" : "SHOW PROTOCOL NOTES"}</span>
              {notesOpen ? (
                <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" />
              ) : (
                <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
              )}
            </button>
          </div>

          <div className="p-4">
            <p className="text-sm leading-relaxed text-[#F0F0E8]/90">
              {CONCEPT_CARD.learningObjective}
            </p>

            {/* Five required trace checkpoints */}
            <div className="mt-4 grid grid-cols-1 gap-1.5 border-t border-[#303830] pt-3 sm:grid-cols-2">
              {CONCEPT_CARD.practiceExercise.requiredComponents.map(
                (req, idx) => (
                  <div
                    key={req}
                    className="flex items-start gap-2 font-mono text-[11px] text-[#929A91]"
                  >
                    <span className="text-[#D8FF45]">0{idx + 1}.</span>
                    <span>{req}</span>
                  </div>
                )
              )}
            </div>

            {notesOpen && (
              <div className="mt-4 space-y-3 border-t border-[#303830] pt-4 text-xs leading-relaxed text-[#929A91]">
                <p className="text-[#F0F0E8]/85">{CONCEPT_CARD.overview}</p>
                <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                  <div>
                    <div className="mb-1.5 font-mono text-[10px] font-bold uppercase tracking-widest text-[#D8FF45]">
                      Algorithm Procedure
                    </div>
                    <ol className="list-decimal space-y-1 pl-4">
                      {CONCEPT_CARD.algorithmSteps.map((s) => (
                        <li key={s}>{s}</li>
                      ))}
                    </ol>
                  </div>
                  <div>
                    <div className="mb-1.5 font-mono text-[10px] font-bold uppercase tracking-widest text-[#FF7048]">
                      Constraints &amp; Properties
                    </div>
                    <ul className="list-disc space-y-1 pl-4">
                      {CONCEPT_CARD.importantPoints.map((pt) => (
                        <li key={pt}>{pt}</li>
                      ))}
                    </ul>
                  </div>
                </div>
              </div>
            )}
          </div>
        </section>

        {/* 02 — INSTRUMENT ARRAY */}
        <section
          id="section-array"
          aria-label="Binary Search Instrument Array"
          className="border border-[#303830] bg-[#111512] p-4 sm:p-5"
        >
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2 border-b border-[#303830] pb-3">
            <span className="font-mono text-[11px] font-semibold tracking-[0.14em] text-[#929A91]">
              02 — ARRAY INSTRUMENT [N={array.length}]
            </span>
            <span className="font-mono text-[11px] text-[#F0F0E8]">
              ACTIVE RANGE:{" "}
              <span className="text-[#D8FF45]">
                [{low}..{high}]
              </span>
            </span>
          </div>

          {/* Connected Active Search Range Bracket */}
          <div className="relative mb-2 h-6 w-full" aria-hidden="true">
            <div
              className="absolute top-2 h-3 border-t-[1.5px] border-l-[1.5px] border-r-[1.5px] border-[#D8FF45] transition-all duration-300 ease-out"
              style={{
                left: `${bracketLeftPct}%`,
                width: `${bracketWidthPct}%`,
              }}
            >
              <span className="absolute -top-3 left-0 bg-[#111512] px-1 font-mono text-[9px] font-bold text-[#D8FF45]">
                LOW={low}
              </span>
              {high !== low && (
                <span className="absolute -top-3 right-0 bg-[#111512] px-1 font-mono text-[9px] font-bold text-[#D8FF45]">
                  HIGH={high}
                </span>
              )}
            </div>
          </div>

          {/* 9 Sharply Defined Numerical Instrument Tiles */}
          <div
            className="grid grid-cols-9 gap-1 sm:gap-2"
            role="group"
            aria-label="Sorted binary search array"
          >
            {array.map((value, index) => {
              const isEliminated = index < low || index > high;
              const isFound = foundIndex === index;
              const isMid = mid === index && !isFound;
              const isBoundary =
                !isEliminated && (index === low || index === high);

              let tileClasses =
                "border-[#303830] bg-[#171C18] text-[#F0F0E8]";
              let indexTextClass = "text-[#929A91]";
              let markerLabel: string | null = null;
              let markerClass = "";

              if (isFound) {
                tileClasses =
                  "border-[#D8FF45] bg-[#D8FF45] text-[#090B0A] shadow-[0_0_24px_rgba(216,255,69,0.22)]";
                indexTextClass = "text-[#090B0A]";
                markerLabel = "FOUND";
                markerClass = "bg-[#090B0A] text-[#D8FF45]";
              } else if (isMid) {
                tileClasses =
                  "border-[#FF7048] bg-[#1F1714] text-[#F0F0E8] shadow-[0_0_16px_rgba(255,112,72,0.18)]";
                indexTextClass = "text-[#FF7048]";
                markerLabel = isEliminated ? "PREV MID" : "MID";
                markerClass = "bg-[#FF7048] text-[#090B0A]";
              } else if (isEliminated) {
                tileClasses =
                  "cr-eliminated-hatch border-[#303830]/60 bg-[#090B0A] text-[#929A91] opacity-40";
                indexTextClass = "text-[#929A91]/70";
              } else if (isBoundary) {
                tileClasses =
                  "border-[#D8FF45]/75 bg-[#171C18] text-[#F0F0E8]";
                indexTextClass = "text-[#D8FF45]";
              }

              return (
                <div
                  key={index}
                  className="flex min-w-0 flex-col items-stretch transition-all duration-300 ease-out"
                >
                  <div
                    className={`flex h-16 flex-col items-center justify-between border p-1 sm:h-24 sm:p-2 transition-all duration-300 ease-out ${tileClasses}`}
                  >
                    <span
                      className={`self-start font-mono text-[9px] font-semibold sm:text-[10px] ${indexTextClass}`}
                    >
                      [{index}]
                    </span>
                    <span className="font-mono text-sm font-bold tracking-tight sm:text-2xl">
                      {value}
                    </span>
                    <span className="h-3" />
                  </div>

                  {/* Marker Slot Below Tile */}
                  <div className="mt-1 flex min-h-4 items-center justify-center">
                    {markerLabel && (
                      <span
                        className={`px-1 py-0.5 font-mono text-[8px] font-bold tracking-wider sm:text-[9px] ${markerClass}`}
                      >
                        {markerLabel}
                      </span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          {/* Instrument Legend & Telemetry Line */}
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-[#303830] pt-3">
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 font-mono text-[10px] text-[#929A91]">
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 border border-[#D8FF45] bg-[#171C18]" />
                ACTIVE WINDOW
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 border border-[#FF7048] bg-[#1F1714]" />
                MIDDLE MARKER
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 border border-[#303830] bg-[#090B0A] opacity-50" />
                ELIMINATED
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 bg-[#D8FF45]" />
                TARGET SIGNAL
              </span>
            </div>

            <span className="font-mono text-[10px] tracking-wider text-[#F0F0E8]/80">
              {telemetryCaption}
            </span>
          </div>
        </section>

        {/* 03 — HORIZONTAL COMPUTATIONAL SEARCH TRACE */}
        <section id="section-trace" aria-label="Search Trace">
          <SearchTrace
            runState={runState}
            selectedStepIdx={selectedStepIdx}
            onSelectStep={setSelectedStepIdx}
          />
        </section>
      </div>
    </main>
  );
}
