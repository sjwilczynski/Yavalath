import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, it, expect } from "vitest";
import AiInsightPanel from "./AiInsightPanel";
import type { SearchStats } from "@yavalath/ai";

const exampleStats: SearchStats = {
  depthReached: 4,
  nodes: 1234,
  elapsedMs: 500,
};

describe("AiInsightPanel", () => {
  it("renders given stats and reason", () => {
    render(<AiInsightPanel stats={exampleStats} reason="search" />);
    expect(screen.getByText("4")).toBeInTheDocument();
    expect(screen.getByText("500 ms")).toBeInTheDocument();
    expect(screen.getByText("Best search result")).toBeInTheDocument();
    // nodes formatted with locale separator
    expect(screen.getByText(/1[,.]?234/)).toBeInTheDocument();
  });

  it("shows placeholders when no stats are provided", () => {
    render(<AiInsightPanel />);
    const dashes = screen.getAllByText("—");
    expect(dashes.length).toBeGreaterThanOrEqual(3);
  });

  it("is hidden when the toggle button is clicked", async () => {
    const user = userEvent.setup();
    render(<AiInsightPanel stats={exampleStats} reason="search" />);

    // Initially visible
    expect(screen.getByText("4")).toBeInTheDocument();

    // Toggle off
    await user.click(screen.getByRole("button", { name: /ai insights/i }));

    // Stats are no longer rendered
    expect(screen.queryByText("4")).not.toBeInTheDocument();
    expect(screen.queryByText("500 ms")).not.toBeInTheDocument();
  });

  it("is visible again after toggling twice", async () => {
    const user = userEvent.setup();
    render(<AiInsightPanel stats={exampleStats} reason="win" />);

    const toggle = screen.getByRole("button", { name: /ai insights/i });

    await user.click(toggle); // hide
    expect(screen.queryByText("Winning move")).not.toBeInTheDocument();

    await user.click(toggle); // show again
    expect(screen.getByText("Winning move")).toBeInTheDocument();
  });
});
