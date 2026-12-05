"use client";

import { REFERENCE_ITERATIONS } from "@/lib/concept-card";
import type { TutorRunState } from "@/types/tutor";

interface SearchTraceProps {
  runState: TutorRunState;
  selectedStepIdx: number;
  onSelectStep: (idx: number) => void;
}

interface TraceSlot {
  code: string;
  state: "established" | "active_hint" | "pending";
  lowHighMid?: string;
  arrayMid?: string;
  comparison?: string;
  boundaryUpdate?: string;
  pendingNote?: string;
}

export function SearchTrace({
  runState,
  selectedStepIdx,
  onSelectStep,
}: SearchTraceProps) {
  const isCompleted = runState.runStatus === "completed";
  const evidence = runState.learnerAssessment.evidence;

  const slots: TraceSlot[] = [];

  // ITERATION 01
  if (isCompleted || evidence.mid_elements || runState.hintCount >= 2) {
    const ref1 = REFERENCE_ITERATIONS[0];
    slots.push({
      code: "ITERATION 01",
      state: "established",
      lowHighMid: `${ref1.low} / ${ref1.high} / ${ref1.mid}`,
      arrayMid: `ARRAY[${ref1.mid}] = ${ref1.valueAtMid}`,
      comparison: ref1.comparison,
      boundaryUpdate: ref1.nextAction,
    });
  } else if (evidence.mid_calculation) {
    slots.push({
      code: "ITERATION 01",
      state: "active_hint",
      lowHighMid: `${evidence.initial_bounds ? "0 / 8" : "? / ?"} / ?`,
      pendingNote:
        "Middle-index formula recognised. Complete comparison & boundary update.",
    });
  } else if (runState.hintCount === 1) {
    slots.push({
      code: "ITERATION 01",
      state: "active_hint",
      lowHighMid: "0 / 8 / ?",
      pendingNote:
        "Hint 01 active: calculate floor((low + high) / 2) and compare with 31.",
    });
  } else {
    slots.push({
      code: "ITERATION 01",
      state: "pending",
      pendingNote: "Awaiting initial learner trace.",
    });
  }

  // ITERATION 02
  if (isCompleted) {
    const ref2 = REFERENCE_ITERATIONS[1];
    slots.push({
      code: "ITERATION 02",
      state: "established",
      lowHighMid: `${ref2.low} / ${ref2.high} / ${ref2.mid}`,
      arrayMid: `ARRAY[${ref2.mid}] = ${ref2.valueAtMid}`,
      comparison: ref2.comparison,
      boundaryUpdate: ref2.nextAction,
    });
  } else if (runState.hintCount >= 2 || evidence.mid_elements) {
    slots.push({
      code: "ITERATION 02",
      state: "active_hint",
      lowHighMid: "5 / 8 / ?",
      pendingNote: "Range narrowed to [5..8]. Trace next mid & boundary update.",
    });
  } else {
    slots.push({
      code: "ITERATION 02",
      state: "pending",
      pendingNote: "Undiscovered — awaits Iteration 01 resolution.",
    });
  }

  // ITERATION 03
  if (isCompleted) {
    const ref3 = REFERENCE_ITERATIONS[2];
    slots.push({
      code: "ITERATION 03",
      state: "established",
      lowHighMid: `${ref3.low} / ${ref3.high} / ${ref3.mid}`,
      arrayMid: `ARRAY[${ref3.mid}] = ${ref3.valueAtMid}`,
      comparison: ref3.comparison,
      boundaryUpdate: ref3.nextAction,
    });
  } else {
    slots.push({
      code: "ITERATION 03",
      state: "pending",
      pendingNote: "Undiscovered — final resolution pending.",
    });
  }

  return (
    <div className="border border-[#303830] bg-[#111512] p-4 sm:p-5">
      <div className="mb-3.5 flex flex-wrap items-center justify-between gap-2 border-b border-[#303830] pb-2.5">
        <span className="font-mono text-[11px] font-semibold tracking-[0.14em] text-[#929A91]">
          03 — SEARCH TRACE (HORIZONTAL EVENT LOG)
        </span>
        <span className="font-mono text-[10px] text-[#929A91]">
          {isCompleted
            ? "CLICK AN ITERATION TO INSPECT ARRAY STATE"
            : "EVENTS POPULATE FROM VERIFIED REASONING"}
        </span>
      </div>

      <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
        {slots.map((slot, idx) => {
          const isSelected = isCompleted && selectedStepIdx === idx;
          const borderClass = isSelected
            ? "border-[#D8FF45] bg-[#171C18]"
            : slot.state === "established"
              ? "border-[#303830] bg-[#171C18]"
              : slot.state === "active_hint"
                ? "border-[#FF7048]/60 bg-[#171C18]/80"
                : "border-dashed border-[#303830] bg-[#090B0A]/60";

          const content = (
            <div className="flex h-full flex-col justify-between gap-3">
              <div>
                <div className="mb-2.5 flex items-center justify-between gap-2 border-b border-[#303830] pb-2">
                  <span
                    className={`font-mono text-[11px] font-bold tracking-wider ${
                      slot.state === "established"
                        ? "text-[#D8FF45]"
                        : slot.state === "active_hint"
                          ? "text-[#FF7048]"
                          : "text-[#929A91]"
                    }`}
                  >
                    {slot.code}
                  </span>
                  <span className="font-mono text-[9px] uppercase tracking-widest text-[#929A91]">
                    {slot.state === "established"
                      ? "ESTABLISHED"
                      : slot.state === "active_hint"
                        ? "ACTIVE"
                        : "PENDING"}
                  </span>
                </div>

                {slot.state === "established" ? (
                  <dl className="space-y-1.5 font-mono text-[11px]">
                    <div className="flex justify-between gap-2">
                      <dt className="text-[#929A91]">LOW / HIGH / MID</dt>
                      <dd className="font-bold text-[#F0F0E8]">
                        {slot.lowHighMid}
                      </dd>
                    </div>
                    <div className="flex justify-between gap-2">
                      <dt className="text-[#929A91]">ARRAY[MID]</dt>
                      <dd className="font-bold text-[#FF7048]">
                        {slot.arrayMid}
                      </dd>
                    </div>
                    <div className="border-t border-[#303830]/70 pt-1.5">
                      <dt className="text-[9px] uppercase tracking-wider text-[#929A91]">
                        COMPARISON
                      </dt>
                      <dd className="text-[#F0F0E8]/90">{slot.comparison}</dd>
                    </div>
                    <div>
                      <dt className="text-[9px] uppercase tracking-wider text-[#929A91]">
                        BOUNDARY UPDATE
                      </dt>
                      <dd className="font-semibold text-[#D8FF45]">
                        {slot.boundaryUpdate}
                      </dd>
                    </div>
                  </dl>
                ) : (
                  <div className="space-y-2 font-mono text-[11px]">
                    {slot.lowHighMid && (
                      <div className="flex justify-between gap-2">
                        <span className="text-[#929A91]">LOW / HIGH / MID</span>
                        <span className="font-bold text-[#F0F0E8]">
                          {slot.lowHighMid}
                        </span>
                      </div>
                    )}
                    <p className="text-xs leading-relaxed text-[#929A91]">
                      {slot.pendingNote}
                    </p>
                  </div>
                )}
              </div>
            </div>
          );

          return isCompleted ? (
            <button
              key={slot.code}
              type="button"
              onClick={() => onSelectStep(idx)}
              className={`animate-transmission border p-3.5 text-left transition-colors hover:border-[#D8FF45] ${borderClass}`}
            >
              {content}
            </button>
          ) : (
            <div key={slot.code} className={`animate-transmission border p-3.5 ${borderClass}`}>
              {content}
            </div>
          );
        })}
      </div>
    </div>
  );
}
