"use client";

import { useEffect, useState } from "react";
import { CommandStrip, type CommandAiStatus } from "@/components/CommandStrip";
import { ExperimentIndex } from "@/components/ExperimentIndex";
import { IntelligencePanel } from "@/components/IntelligencePanel";
import { SearchChamber } from "@/components/SearchChamber";
import { createInitialRunState } from "@/lib/tutor-state-machine";
import type {
  HealthApiResponse,
  TutorApiResponse,
  TutorRunState,
} from "@/types/tutor";

export function ControlRoomApp() {
  const [runState, setRunState] = useState<TutorRunState>(() =>
    createInitialRunState()
  );
  const [draft, setDraft] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [aiStatus, setAiStatus] = useState<CommandAiStatus>({
    connected: false,
    configured: false,
    fallbackActive: false,
    model: "gemini-3.8-flash",
    loading: true,
  });
  const [healthWarning, setHealthWarning] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;

    async function loadHealth() {
      try {
        const res = await fetch("/api/health", { cache: "no-store" });
        if (!res.ok) throw new Error("Health check failed");
        const data = (await res.json()) as HealthApiResponse;
        if (cancelled) return;

        setAiStatus({
          connected: data.aiConnected,
          configured: data.configured,
          fallbackActive: false,
          model: data.model,
          loading: false,
        });
        setHealthWarning(data.configured ? null : data.message);
      } catch {
        if (cancelled) return;
        setAiStatus((prev) => ({
          ...prev,
          connected: false,
          loading: false,
        }));
      }
    }

    void loadHealth();
    return () => {
      cancelled = true;
    };
  }, []);

  const submitToApi = async (
    action: "submit_attempt" | "show_solution",
    messageText?: string
  ) => {
    if (isSubmitting || runState.runStatus === "completed") return;

    setIsSubmitting(true);
    setErrorMessage(null);

    try {
      const response = await fetch("/api/tutor", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action,
          message: action === "submit_attempt" ? messageText ?? "" : undefined,
          state: runState,
        }),
      });

      const payload = (await response.json()) as
        | TutorApiResponse
        | { error?: string };

      if (!response.ok || !("state" in payload)) {
        const msg =
          "error" in payload && payload.error
            ? payload.error
            : "Control Room error while contacting MindTrace Intelligence.";
        setErrorMessage(msg);
        return;
      }

      setRunState(payload.state);
      if (action === "submit_attempt") {
        setDraft("");
      }

      setAiStatus({
        connected: payload.aiStatus.connected,
        configured: payload.aiStatus.configured,
        fallbackActive: payload.aiStatus.fallbackActive,
        model: payload.aiStatus.model,
        loading: false,
      });
    } catch {
      setErrorMessage(
        "Unable to reach the MindTrace server. Check connection and retry."
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleRestart = () => {
    setRunState(createInitialRunState());
    setDraft("");
    setErrorMessage(null);
    setAiStatus((prev) => ({
      ...prev,
      fallbackActive: false,
      connected: prev.configured,
    }));
  };

  const activeNotice = runState.aiProviderNotice ?? healthWarning;

  return (
    <div className="flex min-h-screen flex-col">
      <CommandStrip
        aiStatus={aiStatus}
        runStatus={runState.runStatus}
        turnCount={runState.turnCount}
        onRestart={handleRestart}
      />

      {/* Asymmetric Three-Region Computational Workspace */}
      <div className="mx-auto flex w-full max-w-[1600px] flex-1 flex-col lg:flex-row">
        <ExperimentIndex runState={runState} />

        <SearchChamber runState={runState} onRestart={handleRestart} />

        <IntelligencePanel
          runState={runState}
          draft={draft}
          onDraftChange={setDraft}
          onSubmitAttempt={() => void submitToApi("submit_attempt", draft)}
          onShowSolution={() => void submitToApi("show_solution")}
          isSubmitting={isSubmitting}
          errorMessage={errorMessage}
          aiNotice={activeNotice}
        />
      </div>
    </div>
  );
}
