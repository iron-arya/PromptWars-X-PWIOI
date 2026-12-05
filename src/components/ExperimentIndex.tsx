"use client";

import type { TutorRunState } from "@/types/tutor";

interface ExperimentIndexProps {
  runState: TutorRunState;
}

const INDEX_ITEMS = [
  { id: "section-objective", code: "01", label: "OBJECTIVE" },
  { id: "section-array", code: "02", label: "ARRAY" },
  { id: "section-trace", code: "03", label: "TRACE" },
  { id: "section-report", code: "04", label: "LEARNING REPORT" },
] as const;

export function ExperimentIndex({ runState }: ExperimentIndexProps) {
  const activeCode =
    runState.runStatus === "completed"
      ? "04"
      : runState.turnCount > 0
        ? "03"
        : "02";

  const scrollToSection = (sectionId: string) => {
    const el = document.getElementById(sectionId);
    el?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  return (
    <>
      {/* Desktop Vertical Rail */}
      <aside
        aria-label="Experiment Index"
        className="hidden shrink-0 border-r border-[#303830] bg-[#111512] lg:flex lg:w-48 xl:w-52 lg:flex-col lg:justify-between"
      >
        <div className="sticky top-14 p-4">
          <div className="mb-4 border-b border-[#303830] pb-2 font-mono text-[10px] font-semibold uppercase tracking-[0.16em] text-[#929A91]">
            EXPERIMENT INDEX
          </div>

          <nav className="flex flex-col divide-y divide-[#303830]/70">
            {INDEX_ITEMS.map((item) => {
              const isActive = item.code === activeCode;
              const isReportReady =
                item.code === "04" && runState.runStatus === "completed";

              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => scrollToSection(item.id)}
                  className={`group flex items-center justify-between py-3 text-left font-mono text-[11px] tracking-wider transition-colors ${
                    isActive
                      ? "text-[#D8FF45]"
                      : "text-[#929A91] hover:text-[#F0F0E8]"
                  }`}
                >
                  <span>
                    {item.code} — {item.label}
                  </span>
                  <span
                    className={`h-1.5 w-1.5 transition-colors ${
                      isReportReady || isActive
                        ? "bg-[#D8FF45]"
                        : "bg-[#303830] group-hover:bg-[#929A91]"
                    }`}
                  />
                </button>
              );
            })}
          </nav>

          <div className="mt-6 border-t border-[#303830] pt-4 font-mono text-[10px] leading-relaxed text-[#929A91]">
            <div>PROTOCOL: SOCRATIC</div>
            <div>ARRAY LEN: 09</div>
            <div>TARGET VAL: 31</div>
            <div>COMPLEXITY: O(log n)</div>
          </div>
        </div>
      </aside>

      {/* Mobile / Tablet Compact Index Bar */}
      <nav
        aria-label="Experiment Index Mobile"
        className="grid grid-cols-4 border-b border-[#303830] bg-[#111512] lg:hidden"
      >
        {INDEX_ITEMS.map((item) => {
          const isActive = item.code === activeCode;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => scrollToSection(item.id)}
              className={`border-r border-[#303830] last:border-r-0 px-2 py-2 font-mono text-[10px] tracking-wider transition-colors ${
                isActive
                  ? "bg-[#171C18] text-[#D8FF45]"
                  : "text-[#929A91] hover:text-[#F0F0E8]"
              }`}
            >
              {item.code} {item.label.split(" ")[0]}
            </button>
          );
        })}
      </nav>
    </>
  );
}
