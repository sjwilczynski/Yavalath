import { describe, expect, it } from "vitest";
import { applyMove, createGame } from "@yavalath/engine";
import type { Axial } from "@yavalath/engine";
import { MATE, search } from "./search";
import { SearchBoard } from "./searchBoard";

function buildState(moves: Axial[]) {
  let state = createGame();
  for (const m of moves) state = applyMove(state, m);
  return state;
}

// Frozen clock: time never advances → search always runs to full maxDepth
const frozenNow = () => 0;

// Shared valid positions ---------------------------------------------------

// P0 has (-1,0),(0,0),(2,0); (1,0) empty → playing (1,0) wins.
// P1 has isolated stones that cannot form 3-in-a-row.
const WIN_THREAT_STATE = buildState([
  { q: -1, r: 0 }, // p0
  { q: 0, r: -2 }, // p1 – isolated
  { q: 0, r: 0 }, // p0
  { q: 2, r: -2 }, // p1 – isolated
  { q: 2, r: 0 }, // p0 – p0 now has (-1,0),(0,0),(2,0)
  { q: -2, r: 2 }, // p1 – isolated
]);

// P1 has (0,0),(1,0),(3,0); (2,0) empty → P1 can win at (2,0). P0 to move.
// P0 has isolated stones; must block at (2,0).
const BLOCK_STATE = buildState([
  { q: 0, r: -2 }, // p0 – isolated
  { q: 0, r: 0 }, // p1
  { q: 2, r: -4 }, // p0 – isolated (|2|+4+2=8≤8)
  { q: 1, r: 0 }, // p1
  { q: -2, r: 2 }, // p0 – isolated
  { q: 3, r: 0 }, // p1 – p1 now has (0,0),(1,0),(3,0)
]);

describe("search", () => {
  it("finds an immediate winning move at depth 1 (mate score)", () => {
    const board = SearchBoard.fromState(WIN_THREAT_STATE);
    const winIdx = board.axialToIndex({ q: 1, r: 0 });

    const result = search(board, 0, {
      maxDepth: 1,
      useTT: false,
      now: frozenNow,
    });
    expect(result.moveIndex).toBe(winIdx);
    expect(result.score).toBeGreaterThanOrEqual(MATE / 2);
  });

  it("at depth >= 2 finds the blocking move when opponent has mate-in-1", () => {
    const board = SearchBoard.fromState(BLOCK_STATE);
    const blockIdx = board.axialToIndex({ q: 2, r: 0 });

    const result = search(board, 0, {
      maxDepth: 2,
      useTT: true,
      now: frozenNow,
    });
    expect(result.moveIndex).toBe(blockIdx);
  });

  it("TT and no-TT return the same chosen move on a fixed position", () => {
    const board = SearchBoard.fromState(WIN_THREAT_STATE);
    const legalMoves = board.legalMoves();

    const withTT = search(board, 0, {
      maxDepth: 3,
      useTT: true,
      now: frozenNow,
    });
    const noTT = search(board, 0, {
      maxDepth: 3,
      useTT: false,
      now: frozenNow,
    });

    expect(legalMoves).toContain(withTT.moveIndex);
    expect(legalMoves).toContain(noTT.moveIndex);
    // Both should find the same winning move
    expect(withTT.moveIndex).toBe(noTT.moveIndex);
    // TT should visit ≤ nodes
    expect(withTT.stats.nodes).toBeLessThanOrEqual(noTT.stats.nodes);
  });

  it("is deterministic: same board + opts → identical result", () => {
    const state = buildState([
      { q: 0, r: 0 },
      { q: 1, r: -1 },
      { q: -1, r: 1 },
    ]);
    const board1 = SearchBoard.fromState(state);
    const board2 = SearchBoard.fromState(state);
    const opts = { maxDepth: 3, useTT: true, now: frozenNow } as const;

    const r1 = search(board1, 0, opts);
    const r2 = search(board2, 0, opts);

    expect(r1.moveIndex).toBe(r2.moveIndex);
    expect(r1.score).toBe(r2.score);
    expect(r1.stats.nodes).toBe(r2.stats.nodes);
  });

  it("respects timeBudgetMs and still returns a legal move (depth-1 fallback)", () => {
    const state = buildState([
      { q: 0, r: 0 },
      { q: 1, r: 0 },
    ]);
    const board = SearchBoard.fromState(state);
    const legalSet = new Set(board.legalMoves());

    // Clock that reports 9999ms after the first call → budget immediately exceeded
    let tick = 0;
    const expiredNow = () => (tick++ === 0 ? 0 : 9999);

    const result = search(board, 0, {
      maxDepth: 10,
      timeBudgetMs: 1,
      useTT: true,
      now: expiredNow,
    });

    expect(legalSet.has(result.moveIndex)).toBe(true);
  });

  it("uses rootMoves for the fallback when aborted before searching", () => {
    const state = buildState([
      { q: 0, r: 0 },
      { q: 1, r: 0 },
    ]);
    const board = SearchBoard.fromState(state);
    const legalMoves = board.legalMoves();
    const rootMove = legalMoves[legalMoves.length - 1]!;

    const result = search(board, 0, {
      maxDepth: 4,
      useTT: true,
      now: frozenNow,
      signal: { aborted: true },
      rootMoves: [rootMove],
    });

    expect(result.moveIndex).toBe(rootMove);
    expect(result.stats.depthReached).toBe(0);
  });

  it("does not commit a depth that expires inside negamax", () => {
    const state = buildState([
      { q: -2, r: 3 },
      { q: -3, r: -1 },
      { q: -4, r: 1 },
      { q: -1, r: 4 },
      { q: -4, r: 4 },
      { q: 0, r: 3 },
      { q: 0, r: -2 },
      { q: -3, r: 0 },
      { q: 2, r: -1 },
      { q: -2, r: 1 },
      { q: 1, r: -2 },
      { q: -1, r: 2 },
      { q: -1, r: -3 },
      { q: -2, r: -1 },
    ]);
    const board = SearchBoard.fromState(state);
    const rootMove = board.legalMoves().find((m) => {
      const verdict = board.apply(m, state.toMove);
      board.undo();
      return verdict === "continue";
    })!;

    let reads = 0;
    const expiringDuringDepth3 = () => (reads++ < 7 ? 0 : 2);

    const result = search(board, state.toMove, {
      maxDepth: 3,
      timeBudgetMs: 1,
      useTT: false,
      now: expiringDuringDepth3,
      rootMoves: [rootMove],
    });

    expect(result.moveIndex).toBe(rootMove);
    expect(result.stats.depthReached).toBeLessThan(3);
    expect(reads).toBeGreaterThan(7);
  });

  it("returns a mate score and depthReached >= 1 on an immediate-win position", () => {
    const board = SearchBoard.fromState(WIN_THREAT_STATE);
    const result = search(board, 0, {
      maxDepth: 4,
      useTT: true,
      now: frozenNow,
    });
    expect(result.score).toBeGreaterThanOrEqual(MATE / 2);
    expect(result.stats.depthReached).toBeGreaterThanOrEqual(1);
    expect(result.stats.nodes).toBeGreaterThan(0);
  });
});
