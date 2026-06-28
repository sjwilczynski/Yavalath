import { describe, expect, it } from "vitest";
import { applyMove, createGame } from "@yavalath/engine";
import type { GameState } from "@yavalath/engine";
import { chooseMove } from "./chooseMove";
import { search } from "./search";
import { SearchBoard } from "./searchBoard";

function buildState(
  moves: Array<{ q: number; r: number }>,
): GameState {
  let s = createGame();
  for (const m of moves) s = applyMove(s, m);
  return s;
}

// 12-stone mid-game position (6 per player, all isolated — no 3-in-a-row)
// P0 stones: (0,0),(2,-3),(-2,3),(0,3),(3,0),(-3,0)
// P1 stones: (4,-1),(-1,4),(4,-4),(-4,1),(-4,4),(1,-4)
// Verified: no cell is adjacent to another same-player cell along any line.
const MID_GAME_STATE = buildState([
  { q: 0, r: 0 },   // p0
  { q: 4, r: -1 },  // p1 – off to edge, isolated
  { q: 2, r: -3 },  // p0
  { q: -1, r: 4 },  // p1
  { q: -2, r: 3 },  // p0
  { q: 4, r: -4 },  // p1
  { q: 0, r: 3 },   // p0
  { q: -4, r: 1 },  // p1
  { q: 3, r: 0 },   // p0
  { q: -4, r: 4 },  // p1 – on board: |-4|+4+|-4+4|=4+4+0=8≤8 ✓
  { q: -3, r: 0 },  // p0
  { q: 1, r: -4 },  // p1
]);

describe("Task 7: performance guard", () => {
  it("expert chooseMove on a mid-game position finishes within generous time limit", async () => {
    // Real-clock test: expert has timeBudgetMs=1200ms; allow 3x generous margin
    const start = Date.now();
    const result = chooseMove(MID_GAME_STATE, "expert");
    const elapsed = Date.now() - start;

    expect(elapsed).toBeLessThan(3_000);
    expect(result.stats.depthReached).toBeGreaterThanOrEqual(2);
    expect(result.stats.nodes).toBeGreaterThan(0);

    console.log(
      `[perf] elapsed=${elapsed}ms depth=${result.stats.depthReached} nodes=${result.stats.nodes}`,
    );
  });

  it("with a tiny time budget, returns a root candidate after mid-search expiry", () => {
    const board = SearchBoard.fromState(MID_GAME_STATE);
    const rootCandidate = board.legalMoves().find((move) => {
      const verdict = board.apply(move, MID_GAME_STATE.toMove);
      board.undo();
      return verdict === "continue";
    })!;
    let reads = 0;
    const expiringClock = () => (reads++ < 7 ? 0 : 2);

    const result = search(board, MID_GAME_STATE.toMove, {
      now: expiringClock,
      timeBudgetMs: 1,
      maxDepth: 3,
      useTT: true,
      rootMoves: [rootCandidate],
    });

    expect(result.moveIndex).toBe(rootCandidate);
    expect(result.stats.depthReached).toBeLessThan(3);
    expect(reads).toBeGreaterThan(7);
  });
});
