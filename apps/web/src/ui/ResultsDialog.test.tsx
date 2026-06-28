import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, it, expect, vi } from "vitest";
import type { Status } from "@yavalath/engine";
import ResultsDialog from "./ResultsDialog";

const winStatus: Status = {
  kind: "win",
  winner: 0,
  line: [
    { q: 0, r: 0 },
    { q: 1, r: 0 },
    { q: 2, r: 0 },
    { q: 3, r: 0 },
  ],
};

const lossStatus: Status = {
  kind: "loss",
  loser: 1,
  line: [
    { q: 0, r: 0 },
    { q: 1, r: 0 },
    { q: 2, r: 0 },
  ],
};

const inProgressStatus: Status = { kind: "in_progress" };

describe("ResultsDialog", () => {
  it("is not in the DOM for an in_progress status", () => {
    render(<ResultsDialog status={inProgressStatus} onRestart={() => {}} />);
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("shows the dialog with role='dialog' and title for a win status", () => {
    render(<ResultsDialog status={winStatus} onRestart={() => {}} />);
    expect(screen.getByRole("dialog")).toBeInTheDocument();
    expect(screen.getByText(/game over/i)).toBeInTheDocument();
  });

  it("shows the winner by color for a win status", () => {
    render(<ResultsDialog status={winStatus} onRestart={() => {}} />);
    expect(screen.getByText(/green wins/i)).toBeInTheDocument();
  });

  it("shows the loser by color for a loss status", () => {
    render(<ResultsDialog status={lossStatus} onRestart={() => {}} />);
    expect(screen.getByText(/orange loses/i)).toBeInTheDocument();
  });

  it('"Play again" triggers the onRestart callback', async () => {
    const onRestart = vi.fn();
    const user = userEvent.setup();
    render(<ResultsDialog status={winStatus} onRestart={onRestart} />);
    await user.click(screen.getByRole("button", { name: /play again/i }));
    expect(onRestart).toHaveBeenCalledOnce();
  });

  it("is closable via the View board button", async () => {
    const user = userEvent.setup();
    render(<ResultsDialog status={winStatus} onRestart={() => {}} />);
    expect(screen.getByRole("dialog")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: /view board/i }));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("is closable by Escape key", async () => {
    const user = userEvent.setup();
    render(<ResultsDialog status={winStatus} onRestart={() => {}} />);
    expect(screen.getByRole("dialog")).toBeInTheDocument();
    await user.keyboard("{Escape}");
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("shows a draw message for a draw status", () => {
    const drawStatus: Status = { kind: "draw" };
    render(<ResultsDialog status={drawStatus} onRestart={() => {}} />);
    expect(screen.getByRole("dialog")).toBeInTheDocument();
    expect(screen.getByText(/draw/i)).toBeInTheDocument();
  });
});
