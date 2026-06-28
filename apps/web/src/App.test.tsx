import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, it, expect, beforeEach } from "vitest";
import App from "./App";

beforeEach(() => {
  localStorage.clear();
});

describe("App", () => {
  it("renders the Yavalath heading", () => {
    render(<App />);
    expect(
      screen.getByRole("heading", { name: /yavalath/i }),
    ).toBeInTheDocument();
  });

  it("clicking a sequence of cells updates rendered pieces and the turn indicator", async () => {
    const user = userEvent.setup();
    const { container } = render(<App />);

    // Initially P0's (Green's) turn, no pieces
    expect(screen.getByText(/green'?s turn/i)).toBeInTheDocument();
    expect(
      container.querySelectorAll('[data-testid="hex-piece"]'),
    ).toHaveLength(0);

    // P0 plays at (0,0)
    await user.click(screen.getByRole("button", { name: "Place stone at 0,0" }));

    // Now P1's (Orange's) turn, one piece on the board
    expect(screen.getByText(/orange'?s turn/i)).toBeInTheDocument();
    expect(
      container.querySelectorAll('[data-testid="hex-piece"]'),
    ).toHaveLength(1);

    // P1 plays at (1,1)
    await user.click(screen.getByRole("button", { name: "Place stone at 1,1" }));

    // Back to Green's turn, two pieces
    expect(screen.getByText(/green'?s turn/i)).toBeInTheDocument();
    expect(
      container.querySelectorAll('[data-testid="hex-piece"]'),
    ).toHaveLength(2);
  });

  it("Undo button is disabled at game start and enabled after a move", async () => {
    const user = userEvent.setup();
    render(<App />);

    const undoBtn = screen.getByRole("button", { name: /undo/i });
    expect(undoBtn).toBeDisabled();

    await user.click(screen.getByRole("button", { name: "Place stone at 0,0" }));
    expect(undoBtn).not.toBeDisabled();
  });

  // ── Task 9: integration tests ──────────────────────────────────────────────

  it("plays a short game to a loss and ResultsDialog shows the loser; Play again resets the board", async () => {
    const user = userEvent.setup();
    const { container } = render(<App />);

    // Drive P0 (Green) into a 3-in-a-row loss
    await user.click(screen.getByRole("button", { name: "Place stone at 0,0" })); // P0
    await user.click(screen.getByRole("button", { name: "Place stone at 0,2" })); // P1
    await user.click(screen.getByRole("button", { name: "Place stone at 1,0" })); // P0
    await user.click(screen.getByRole("button", { name: "Place stone at 1,2" })); // P1
    await user.click(screen.getByRole("button", { name: "Place stone at 2,0" })); // P0 → loss

    // Dialog shows the loser
    const dialog = screen.getByRole("dialog");
    expect(dialog).toBeInTheDocument();
    expect(within(dialog).getByText(/green loses/i)).toBeInTheDocument();

    // Click "Play again" → dialog closes, board resets
    await user.click(within(dialog).getByRole("button", { name: /play again/i }));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(container.querySelectorAll('[data-testid="hex-piece"]')).toHaveLength(0);
    expect(container.querySelectorAll('[data-testid="hex-cell"]')).toHaveLength(61);
  });

  it("undo mid-game removes the last stone and restores the turn", async () => {
    const user = userEvent.setup();
    const { container } = render(<App />);

    // P0 plays
    await user.click(screen.getByRole("button", { name: "Place stone at 0,0" }));
    expect(screen.getByText(/orange'?s turn/i)).toBeInTheDocument();
    expect(container.querySelectorAll('[data-testid="hex-piece"]')).toHaveLength(1);

    // Undo
    await user.click(screen.getByRole("button", { name: /undo/i }));

    // Board reverts
    expect(screen.getByText(/green'?s turn/i)).toBeInTheDocument();
    expect(container.querySelectorAll('[data-testid="hex-piece"]')).toHaveLength(0);
  });

  it("keyboard: pressing Enter on a focused legal cell places a stone", async () => {
    const user = userEvent.setup();
    const { container } = render(<App />);

    const cell = screen.getByRole("button", { name: "Place stone at 0,0" });
    cell.focus();
    await user.keyboard("{Enter}");

    expect(container.querySelectorAll('[data-testid="hex-piece"]')).toHaveLength(1);
    expect(screen.getByText(/orange'?s turn/i)).toBeInTheDocument();
  });

  it("persistence: unmount and remount resumes the board; restart clears it", async () => {
    const user = userEvent.setup();
    const { unmount, container } = render(<App />);

    // Play 2 moves
    await user.click(screen.getByRole("button", { name: "Place stone at 0,0" }));
    await user.click(screen.getByRole("button", { name: "Place stone at 1,1" }));
    expect(container.querySelectorAll('[data-testid="hex-piece"]')).toHaveLength(2);

    unmount();

    // Remount — localStorage should resume the game
    const { container: container2 } = render(<App />);
    expect(container2.querySelectorAll('[data-testid="hex-piece"]')).toHaveLength(2);

    // Restart clears the board
    await user.click(screen.getByRole("button", { name: /new game/i }));
    expect(container2.querySelectorAll('[data-testid="hex-piece"]')).toHaveLength(0);
  });

  it("corrupt localStorage value renders a fresh empty board without crashing", () => {
    localStorage.setItem("yavalath:localgame:v1", "{}");
    const { container } = render(<App />);
    expect(container.querySelectorAll('[data-testid="hex-cell"]')).toHaveLength(61);
    expect(container.querySelectorAll('[data-testid="hex-piece"]')).toHaveLength(0);
  });

  it("undo after terminal loss reopens play", async () => {
    const user = userEvent.setup();
    render(<App />);

    // Drive P0 (Green) into a 3-in-a-row loss
    await user.click(screen.getByRole("button", { name: "Place stone at 0,0" })); // P0
    await user.click(screen.getByRole("button", { name: "Place stone at 0,2" })); // P1
    await user.click(screen.getByRole("button", { name: "Place stone at 1,0" })); // P0
    await user.click(screen.getByRole("button", { name: "Place stone at 1,2" })); // P1
    await user.click(screen.getByRole("button", { name: "Place stone at 2,0" })); // P0 → loss

    expect(screen.getByRole("dialog")).toBeInTheDocument();

    // Dismiss dialog via Escape
    await user.keyboard("{Escape}");
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();

    // Undo the losing move
    await user.click(screen.getByRole("button", { name: /undo/i }));

    // Game is back in_progress — legal cells are available again
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(
      screen.getAllByRole("button", { name: /place stone at/i }),
    ).not.toHaveLength(0);
  });

  it("terminal game persists across remount", async () => {
    const user = userEvent.setup();
    const { container, unmount } = render(<App />);

    // Drive to a terminal (loss) state
    await user.click(screen.getByRole("button", { name: "Place stone at 0,0" })); // P0
    await user.click(screen.getByRole("button", { name: "Place stone at 0,2" })); // P1
    await user.click(screen.getByRole("button", { name: "Place stone at 1,0" })); // P0
    await user.click(screen.getByRole("button", { name: "Place stone at 1,2" })); // P1
    await user.click(screen.getByRole("button", { name: "Place stone at 2,0" })); // P0 → loss

    expect(screen.getByRole("dialog")).toBeInTheDocument();
    expect(container.querySelectorAll('[data-testid="hex-piece"]')).toHaveLength(5);

    unmount();

    // Remount — should restore the terminal state
    const { container: container2 } = render(<App />);
    expect(container2.querySelectorAll('[data-testid="hex-piece"]')).toHaveLength(5);
    expect(screen.getByRole("dialog")).toBeInTheDocument();
  });
});

