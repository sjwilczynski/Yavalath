import { describe, expect, it } from "vitest";
import { applyMove, createGame, getLegalMoves } from "@yavalath/engine";
import type { Axial } from "@yavalath/engine";
import { evaluate } from "./evaluate";
import { mulberry32 } from "./rng";
import { SearchBoard } from "./searchBoard";

function buildState(moves: Axial[]) {
  let state = createGame();
  for (const m of moves) state = applyMove(state, m);
  return state;
}

describe("evaluate", () => {
  it("position with an immediate winning 4 evaluates higher than a quiet start", () => {
    // P0 has (-1,0),(0,0),(2,0); (1,0) empty → playing (1,0) gives 4-in-a-row (win).
    // P1 stones at isolated far-away cells that cannot form 3-in-a-row with each other.
    const threatState = buildState([
      { q: -1, r: 0 }, // p0
      { q: 0, r: -2 }, // p1 – isolated corner
      { q: 0, r: 0 }, // p0
      { q: 2, r: -2 }, // p1 – isolated
      { q: 2, r: 0 }, // p0 – p0 now has (-1,0),(0,0),(2,0); (1,0) is the winning gap
      { q: -2, r: 2 }, // p1 – isolated
    ]);
    const quietState = createGame();

    const threatBoard = SearchBoard.fromState(threatState);
    const quietBoard = SearchBoard.fromState(quietState);

    // 6 moves played → p0 to move; threat position must score strictly higher
    expect(evaluate(threatBoard, 0)).toBeGreaterThan(evaluate(quietBoard, 0));
  });

  it("position where opponent threatens an immediate win evaluates negative for toMove", () => {
    // P1 has (0,0),(1,0),(3,0); (2,0) empty → P1 playing (2,0) completes 4-in-a-row.
    // P0 has isolated stones that contribute little heuristic value.
    const state = buildState([
      { q: 0, r: -2 }, // p0 – isolated
      { q: 0, r: 0 }, // p1
      { q: 2, r: -4 }, // p0 – isolated (on board: |2|+4+2=8≤8)
      { q: 1, r: 0 }, // p1
      { q: -2, r: 2 }, // p0 – isolated
      { q: 3, r: 0 }, // p1 – p1 now has (0,0),(1,0),(3,0) with (2,0) gap
    ]);
    const board = SearchBoard.fromState(state);
    // p0 is to move; p1 has a heavy near-win threat → score for p0 must be negative
    expect(evaluate(board, 0)).toBeLessThan(0);
  });

  it("satisfies sign-symmetry: evaluate(board,0) === -evaluate(board,1)", () => {
    const rng = mulberry32(0xdeadbeef);
    for (let game = 0; game < 50; game++) {
      let state = createGame();
      const depth = 5 + Math.floor(rng() * 11);
      for (let i = 0; i < depth; i++) {
        if (state.status.kind !== "in_progress") break;
        const legal = getLegalMoves(state);
        if (legal.length === 0) break;
        state = applyMove(state, legal[Math.floor(rng() * legal.length)]!);
      }
      if (state.status.kind !== "in_progress") continue;
      const board = SearchBoard.fromState(state);
      const s0 = evaluate(board, 0);
      const s1 = evaluate(board, 1);
      expect(s0).toBeCloseTo(-s1, 5);
    }
  });
});
