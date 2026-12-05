import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ControlRoomApp } from "@/components/ControlRoomApp";
import { OFFICIAL_REFERENCE_SOLUTION_TEXT } from "@/lib/concept-card";
import {
  applyEvaluationToState,
  applyShowSolution,
  createInitialRunState,
} from "@/lib/tutor-state-machine";

describe("ControlRoomApp UI (The Algorithm Control Room)", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    Element.prototype.scrollIntoView = vi.fn();
  });

  it("renders Command Strip, Experiment Index, Search Chamber with 9 tiles, locked Trace, and Live Session Instruments 00/03, 00/02, 00/01", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          aiConnected: true,
          configured: true,
          model: "gemini-3.8-flash",
          message: "AI connected (gemini-3.8-flash)",
        }),
        { status: 200 }
      )
    );

    render(<ControlRoomApp />);

    // Command strip
    expect(screen.getByText("MINDTRACE / AI")).toBeInTheDocument();
    expect(screen.getByText("RESEARCH MODULE 001")).toBeInTheDocument();
    expect(
      screen.getByText("BINARY SEARCH INVESTIGATION")
    ).toBeInTheDocument();

    // Experiment Index
    expect(screen.getByText("01 — OBJECTIVE")).toBeInTheDocument();
    expect(screen.getByText("02 — ARRAY")).toBeInTheDocument();
    expect(screen.getByText("03 — TRACE")).toBeInTheDocument();
    expect(screen.getByText("04 — LEARNING REPORT")).toBeInTheDocument();

    // Central Search Chamber
    expect(screen.getByText("Find the signal.")).toBeInTheDocument();
    expect(screen.getByText("TARGET /")).toBeInTheDocument();
    for (const val of [3, 8, 12, 17, 23, 31, 38, 42, 56]) {
      expect(screen.getAllByText(String(val)).length).toBeGreaterThanOrEqual(1);
    }

    // Horizontal Search Trace stays locked initially without spoiling index 5
    expect(screen.getByText("ITERATION 01")).toBeInTheDocument();
    expect(
      screen.getByText("Awaiting initial learner trace.")
    ).toBeInTheDocument();
    expect(screen.queryByText("FOUND")).not.toBeInTheDocument();

    // Intelligence Panel & Live Session Instruments
    expect(screen.getByText("MINDTRACE INTELLIGENCE")).toBeInTheDocument();
    expect(screen.getByText("AI LEARNING MENTOR / GEMINI")).toBeInTheDocument();
    expect(screen.getByText("TURN COUNT: 00/03")).toBeInTheDocument();
    expect(screen.getByText("HINT COUNT: 00/02")).toBeInTheDocument();
    expect(screen.getByText("QUERY COUNT: 00/01")).toBeInTheDocument();

    await waitFor(() => {
      expect(screen.getByText("CONNECTED")).toBeInTheDocument();
    });
  });

  it("handles Guided Hint transmission, Show Solution transformation into Experiment Report, and RESTART EXPERIMENT reset", async () => {
    const initial = createInitialRunState();
    const afterHint1 = applyEvaluationToState({
      state: initial,
      learnerMessage: "Check each element one by one",
      evaluation: {
        classification: "incorrect",
        is_correct: false,
        evidence: {
          initial_bounds: false,
          mid_calculation: false,
          mid_elements: false,
          boundary_updates: false,
          final_index: false,
          inspection_count: false,
          sorted_input_reasoning: false,
          half_elimination_reasoning: false,
          termination_reasoning: false,
        },
        misconception: "Uses linear search rather than Binary Search.",
        missing_requirements: ["Mid calculation"],
        hint_strategy: "hint_1",
        hint_text:
          "Start by identifying low = 0 and high = 8, then calculate mid = floor((low + high) / 2).",
        clarifying_question: "",
        summary_reason: "",
        next_step: "",
      },
    });
    const completedState = applyShowSolution(afterHint1);

    const fetchMock = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            aiConnected: true,
            configured: true,
            model: "gemini-3.8-flash",
            message: "AI connected",
          }),
          { status: 200 }
        )
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            state: afterHint1,
            aiStatus: {
              connected: true,
              configured: true,
              fallbackActive: false,
              notice: null,
              model: "gemini-3.8-flash",
            },
          }),
          { status: 200 }
        )
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            state: completedState,
            aiStatus: {
              connected: true,
              configured: true,
              fallbackActive: false,
              notice: null,
              model: "gemini-3.8-flash",
            },
          }),
          { status: 200 }
        )
      );

    render(<ControlRoomApp />);

    const input = screen.getByLabelText("SUBMIT YOUR REASONING");
    fireEvent.change(input, {
      target: { value: "Check each element one by one" },
    });
    fireEvent.click(screen.getByRole("button", { name: /submit reasoning/i }));

    await waitFor(() => {
      expect(screen.getByText("TURN COUNT: 01/03")).toBeInTheDocument();
    });
    expect(screen.getByText("HINT COUNT: 01/02")).toBeInTheDocument();
    expect(screen.getByText("GUIDED HINT // 01")).toBeInTheDocument();
    expect(screen.queryByText("FOUND")).not.toBeInTheDocument();

    // Show Solution completes experiment and transforms central area with Experiment Report
    fireEvent.click(screen.getByRole("button", { name: /show solution/i }));

    await waitFor(() => {
      expect(screen.getByText("EXPERIMENT COMPLETE")).toBeInTheDocument();
    });

    expect(screen.getByText("Getting Started")).toBeInTheDocument();
    expect(screen.getByText("TURN COUNT: 02/03")).toBeInTheDocument();
    expect(screen.getByText("FOUND")).toBeInTheDocument();
    expect(screen.getByText("SOLUTION")).toBeInTheDocument();
    expect(
      screen.getByText((content) =>
        content.includes(OFFICIAL_REFERENCE_SOLUTION_TEXT.split("\n")[0])
      )
    ).toBeInTheDocument();
    expect(input).toBeDisabled();

    // Restart Experiment resets all state
    fireEvent.click(
      screen.getByRole("button", { name: /restart experiment/i })
    );

    expect(screen.getByText("TURN COUNT: 00/03")).toBeInTheDocument();
    expect(screen.getByText("HINT COUNT: 00/02")).toBeInTheDocument();
    expect(screen.getByText("QUERY COUNT: 00/01")).toBeInTheDocument();
    expect(screen.queryByText("EXPERIMENT COMPLETE")).not.toBeInTheDocument();
    expect(screen.queryByText("FOUND")).not.toBeInTheDocument();
    expect(input).not.toBeDisabled();
    expect(fetchMock).toHaveBeenCalledTimes(3);
  });
});
