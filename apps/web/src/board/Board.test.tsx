import { describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { createGame, applyMove, cellKey } from "@yavalath/engine";
import type { Status } from "@yavalath/engine";
import Board from "./Board";

describe("Board", () => {
  it("renders exactly 61 cell polygons for a default radius-4 game", () => {
    const state = createGame();
    const { container } = render(<Board state={state} />);
    const cells = container.querySelectorAll('[data-testid="hex-cell"]');
    expect(cells).toHaveLength(61);
  });

  it("renders 7 cell polygons for a radius-1 game", () => {
    const state = createGame({ swapRule: false, boardRadius: 1 });
    const { container } = render(<Board state={state} />);
    const cells = container.querySelectorAll('[data-testid="hex-cell"]');
    expect(cells).toHaveLength(7);
  });

  it("renders 2 piece polygons with correct player attributes after 2 moves", () => {
    let state = createGame();
    state = applyMove(state, { q: 0, r: 0 }); // P0
    state = applyMove(state, { q: 1, r: 1 }); // P1

    const { container } = render(<Board state={state} />);
    const p0Pieces = container.querySelectorAll(
      '[data-testid="hex-piece"][data-player="0"]',
    );
    const p1Pieces = container.querySelectorAll(
      '[data-testid="hex-piece"][data-player="1"]',
    );
    expect(p0Pieces).toHaveLength(1);
    expect(p1Pieces).toHaveLength(1);
  });

  it("applies loss-cell class to cells on the loss line", () => {
    // P0 forms 3 in a row along the q-axis → loss for P0
    let state = createGame();
    state = applyMove(state, { q: 0, r: 0 }); // P0
    state = applyMove(state, { q: 0, r: 2 }); // P1
    state = applyMove(state, { q: 1, r: 0 }); // P0
    state = applyMove(state, { q: 1, r: 2 }); // P1
    state = applyMove(state, { q: 2, r: 0 }); // P0 → 3 in a row → loss

    expect(state.status.kind).toBe("loss");
    const lossStatus = state.status as Extract<Status, { kind: "loss" }>;

    const { container } = render(<Board state={state} />);
    for (const cell of lossStatus.line) {
      const cellG = container.querySelector(`[data-cell="${cellKey(cell)}"]`);
      expect(cellG).not.toBeNull();
      const poly = cellG!.querySelector('[data-testid="hex-cell"]');
      expect(poly).toHaveClass("loss-cell");
    }
  });

  it("clicking an empty legal cell calls onSelect with its coordinates", () => {
    const onSelect = vi.fn();
    // P0 has played (0,0), so (1,0) is empty and legal
    let state = createGame();
    state = applyMove(state, { q: 0, r: 0 });
    state = applyMove(state, { q: 1, r: 1 }); // P1 somewhere else

    render(<Board state={state} onSelect={onSelect} />);

    const legalCell = screen.getByRole("button", {
      name: "Place stone at 1,0",
    });
    fireEvent.click(legalCell);
    expect(onSelect).toHaveBeenCalledOnce();
    expect(onSelect).toHaveBeenCalledWith({ q: 1, r: 0 });
  });

  it("clicking an occupied cell does not call onSelect", () => {
    const onSelect = vi.fn();
    let state = createGame();
    state = applyMove(state, { q: 0, r: 0 }); // P0 places at (0,0)
    state = applyMove(state, { q: 1, r: 1 }); // P1

    const { container } = render(<Board state={state} onSelect={onSelect} />);

    // (0,0) is occupied — its <g> has no role="button"
    const occupiedG = container.querySelector('[data-cell="0,0"]')!;
    expect(occupiedG).not.toBeNull();
    fireEvent.click(occupiedG);
    expect(onSelect).not.toHaveBeenCalled();
  });

  it("last-move piece has last-move class and ring has last-ring class", () => {
    let state = createGame();
    state = applyMove(state, { q: 0, r: 0 }); // P0
    state = applyMove(state, { q: 1, r: 1 }); // P1

    const { container } = render(
      <Board state={state} lastMove={{ q: 0, r: 0 }} />,
    );

    const lastCellG = container.querySelector('[data-cell="0,0"]')!;
    const piece = lastCellG.querySelector('[data-testid="hex-piece"]');
    expect(piece).toHaveClass("last-move");

    const ring = lastCellG.querySelector(".last-ring");
    expect(ring).toBeInTheDocument();
  });

  it("applies win-cell class to cells on the win line", () => {
    // P0 wins with 4 in a row (skips q:2, then fills it)
    let state = createGame();
    state = applyMove(state, { q: 0, r: 0 }); // P0
    state = applyMove(state, { q: 0, r: 2 }); // P1
    state = applyMove(state, { q: 1, r: 0 }); // P0
    state = applyMove(state, { q: 0, r: 3 }); // P1
    state = applyMove(state, { q: 3, r: 0 }); // P0
    state = applyMove(state, { q: 1, r: 3 }); // P1
    state = applyMove(state, { q: 2, r: 0 }); // P0 → 4 in a row → win

    expect(state.status.kind).toBe("win");
    const winStatus = state.status as Extract<Status, { kind: "win" }>;

    const { container } = render(<Board state={state} />);
    for (const cell of winStatus.line) {
      const cellG = container.querySelector(`[data-cell="${cellKey(cell)}"]`);
      expect(cellG).not.toBeNull();
      const poly = cellG!.querySelector('[data-testid="hex-cell"]');
      expect(poly).toHaveClass("win-cell");
    }
  });

  it("occupied cells expose distinguishable accessible labels (color-independent)", () => {
    let state = createGame();
    state = applyMove(state, { q: 0, r: 0 }); // P0 = Green
    state = applyMove(state, { q: 1, r: 1 }); // P1 = Orange

    render(<Board state={state} />);

    expect(screen.getByRole("img", { name: /green stone at 0,0/i })).toBeInTheDocument();
    expect(screen.getByRole("img", { name: /orange stone at 1,1/i })).toBeInTheDocument();
    // Labels are distinct — green ≠ orange
    expect(screen.queryByRole("img", { name: /green stone at 1,1/i })).not.toBeInTheDocument();
    expect(screen.queryByRole("img", { name: /orange stone at 0,0/i })).not.toBeInTheDocument();
  });
});
