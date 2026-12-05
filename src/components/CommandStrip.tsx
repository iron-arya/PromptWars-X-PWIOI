"use client";

import { RotateCcw } from "lucide-react";

export interface CommandAiStatus {
  connected: boolean;
  configured: boolean;
  fallbackActive: boolean;
  model: string;
  loading: boolean;
}

interface CommandStripProps {
  aiStatus: CommandAiStatus;
  runStatus: "active" | "completed";
  turnCount: number;
  onRestart: () => void;
}

export function CommandStrip({
  aiStatus,
  runStatus,
  turnCount,
  onRestart,
}: CommandStripProps) {
  let geminiStatusText = "CHECKING";
  let geminiDotClass = "bg-[#929A91] animate-pulse";
  let geminiTextClass = "text-[#929A91]";

  if (!aiStatus.loading) {
    if (aiStatus.fallbackActive) {
      geminiStatusText = "FALLBACK ACTIVE";
      geminiDotClass = "bg-[#FF7048]";
      geminiTextClass = "text-[#FF7048]";
    } else if (!aiStatus.configured) {
      geminiStatusText = "KEY MISSING";
      geminiDotClass = "bg-[#FF7048]";
      geminiTextClass = "text-[#FF7048]";
    } else if (aiStatus.connected) {
      geminiStatusText = "CONNECTED";
      geminiDotClass = "bg-[#D8FF45]";
      geminiTextClass = "text-[#D8FF45]";
    } else {
      geminiStatusText = "OFFLINE";
      geminiDotClass = "bg-[#929A91]";
      geminiTextClass = "text-[#929A91]";
    }
  }

  return (
    <header className="sticky top-0 z-30 border-b border-[#303830] bg-[#111512]/95 backdrop-blur-xs">
      <div className="mx-auto flex max-w-[1600px] flex-wrap items-center justify-between gap-3 px-4 py-2.5 sm:px-6">
        {/* Left: Wordmark */}
        <div className="flex items-center gap-3">
          <span
            className="inline-block h-2.5 w-2.5 bg-[#D8FF45]"
            aria-hidden="true"
          />
          <span className="font-mono text-sm font-bold tracking-[0.14em] text-[#F0F0E8]">
            MINDTRACE / AI
          </span>
        </div>

        {/* Centre: Research Module Identifier */}
        <div className="hidden items-center gap-3 font-mono text-[11px] tracking-[0.12em] text-[#929A91] md:flex">
          <span className="text-[#F0F0E8]">RESEARCH MODULE 001</span>
          <span className="text-[#303830]">|</span>
          <span>BINARY SEARCH INVESTIGATION</span>
        </div>

        {/* Right: Gemini Status & Live Session Indicator */}
        <div className="flex flex-wrap items-center gap-3 font-mono text-[11px]">
          <div className="flex items-center gap-2 border border-[#303830] bg-[#171C18] px-2.5 py-1">
            <span className="text-[#929A91]">GEMINI STATUS:</span>
            <span className={`h-1.5 w-1.5 ${geminiDotClass}`} />
            <span className={`font-semibold ${geminiTextClass}`}>
              {geminiStatusText}
            </span>
          </div>

          <div className="hidden items-center gap-2 border border-[#303830] bg-[#090B0A] px-2.5 py-1 sm:flex">
            <span
              className={`h-1.5 w-1.5 ${
                runStatus === "active" ? "bg-[#D8FF45]" : "bg-[#FF7048]"
              }`}
            />
            <span className="text-[#929A91]">SESSION:</span>
            <span className="font-semibold text-[#F0F0E8]">
              {runStatus === "active" ? "LIVE" : "COMPLETE"}
            </span>
          </div>

          {(turnCount > 0 || runStatus === "completed") && (
            <button
              type="button"
              onClick={onRestart}
              className="inline-flex items-center gap-1.5 border border-[#303830] bg-[#171C18] px-2.5 py-1 font-mono text-[11px] font-semibold uppercase tracking-wider text-[#F0F0E8] transition-colors hover:border-[#D8FF45] hover:text-[#D8FF45] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#D8FF45]"
            >
              <RotateCcw className="h-3 w-3" aria-hidden="true" />
              RESTART
            </button>
          )}
        </div>
      </div>
    </header>
  );
}
