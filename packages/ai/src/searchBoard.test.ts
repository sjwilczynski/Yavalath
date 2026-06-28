import { describe, it, expect } from "vitest";
import {
  createGame,
  applyMove,
  getLegalMoves,
  cellKey,
} from "@yavalath/engine";
import type { GameState, Player } from "@yavalath/engine";
import { SearchBoard } from "./searchBoard";
import { mulberry32 } from "./rng";

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function playRandomGame(
  rng: () => number,
  collectPositions?: Array<{ state: GameState; sb: SearchBoard }>,
): void {
  let state = createGame();
  const sb = SearchBoard.fromState(state);

  for (;;) {
    const legal = getLegalMoves(state);
    if (legal.length === 0) break;

    // Pick a random legal move
    const idx = Math.floor(rng() * legal.length);
    const cell = legal[idx];
    if (cell === undefined) break;

    const player: Player = state.toMove;

    // Apply to both engine and SearchBoard
    const nextState = applyMove(state, cell);
    const sbIndex = sb.axialToIndex(cell);
    const verdict = sb.apply(sbIndex, player);

    // --- Equivalence assertion ---
    const engineKind = nextState.status.kind;
    if (verdict === "win") {
      expect(engineKind, `win mismatch at ply ${sb.toMoveCount}, cell ${cellKey(cell)}`).toBe("win");
    } else if (verdict === "loss") {
      expect(engineKind, `loss mismatch at ply ${sb.toMoveCount}, cell ${cellKey(cell)}`).toBe("loss");
    } else {
      // "continue" — engine must be in_progress or draw (board full)
      if (sb.emptyCount === 0) {
        expect(
          engineKind,
          `continue+full should be draw at ply ${sb.toMoveCount}`,
        ).toBe("draw");
      } else {
        expect(
          engineKind,
          `continue+nonempty should be in_progress at ply ${sb.toMoveCount}`,
        ).toBe("in_progress");
      }
    }

    if (collectPositions) {
      collectPositions.push({ state: nextState, sb });
    }

    state = nextState;
    if (state.status.kind !== "in_progress") break;
  }
}

// ---------------------------------------------------------------------------
// Tests
// ---------------------------------------------------------------------------

describe("SearchBoard", () => {
  // -------------------------------------------------------------------------
  // Task 2 anchor: equivalence property test
  // -------------------------------------------------------------------------
  it("verdict matches engine status across 300 random games", () => {
    const rng = mulberry32(0xdeadbeef);
    let gamesPlayed = 0;
    for (let i = 0; i < 300; i++) {
      playRandomGame(rng);
      gamesPlayed++;
    }
    expect(gamesPlayed).toBe(300);
  });

  // -------------------------------------------------------------------------
  // apply / undo round-trip
  // -------------------------------------------------------------------------
  it("undo restores the board to its previous state", () => {
    let state = createGame();
    const rng = mulberry32(12345);

    // Play 10 moves
    for (let i = 0; i < 10; i++) {
      const legal = getLegalMoves(state);
      const cell = legal[Math.floor(rng() * legal.length)];
      if (cell === undefined) break;
      state = applyMove(state, cell);
      if (state.status.kind !== "in_progress") break;
    }

    const sb = SearchBoard.fromState(state);
    const legalAfterSetup = sb.legalMoves();
    expect(legalAfterSetup.length).toBeGreaterThan(0);

    const moveIdx = legalAfterSetup[0];
    if (moveIdx === undefined) return;

    // Snapshot emptyCount before
    const emptyBefore = sb.emptyCount;
    const movesCountBefore = sb.toMoveCount;

    // Apply
    sb.apply(moveIdx, 0);
    expect(sb.emptyCount).toBe(emptyBefore - 1);
    expect(sb.toMoveCount).toBe(movesCountBefore + 1);

    // Undo
    sb.undo();
    expect(sb.emptyCount).toBe(emptyBefore);
    expect(sb.toMoveCount).toBe(movesCountBefore);

    // After undo the legal moves should match a fresh fromState
    const sbFresh = SearchBoard.fromState(state);
    const freshLegal = new Set(sbFresh.legalMoves());
    const undoLegal = new Set(sb.legalMoves());
    expect(undoLegal).toEqual(freshLegal);

    // The undone cell must be legal again
    expect(undoLegal.has(moveIdx)).toBe(true);
  });

  // -------------------------------------------------------------------------
  // Hand-built "fill the gap to make 4" case → "win"
  // -------------------------------------------------------------------------
  it("completing a 1+gap+2 run of 4 returns win not loss", () => {
    // Build a position: player 0 has stones at q=0,r=0 and q=2,r=0 and q=3,r=0
    // (a run of 1, then a gap at q=1,r=0, then a run of 2)
    // Playing at q=1,r=0 connects them to a run of 4 → win.
    let state = createGame();

    // We'll manually build the board by alternating moves.
    // Player 0 plays: (0,0), (2,0), (3,0)
    // Player 1 plays filler cells far from the action
    const p0moves = [
      { q: 0, r: 0 },
      { q: 2, r: 0 },
      { q: 3, r: 0 },
    ];
    // Filler cells: three isolated, non-collinear cells for player 1
    const p1moves = [
      { q: -4, r: 0 },
      { q: 0, r: -4 },
      { q: 4, r: -4 },
    ];

    for (let i = 0; i < p0moves.length; i++) {
      const p0m = p0moves[i];
      const p1m = p1moves[i];
      if (p0m === undefined || p1m === undefined) break;
      state = applyMove(state, p0m); // player 0
      if (state.status.kind !== "in_progress") break;
      state = applyMove(state, p1m); // player 1
      if (state.status.kind !== "in_progress") break;
    }

    // Now it's player 0's turn; playing at (1,0) should complete a run of 4
    expect(state.toMove).toBe(0);
    expect(state.status.kind).toBe("in_progress");

    const sb = SearchBoard.fromState(state);
    const gapIndex = sb.axialToIndex({ q: 1, r: 0 });
    const verdict = sb.apply(gapIndex, 0);

    // Cross-check with engine
    const nextState = applyMove(state, { q: 1, r: 0 });
    expect(nextState.status.kind).toBe("win");

    expect(verdict).toBe("win");
  });

  // -------------------------------------------------------------------------
  // Additional: exactly-3 in-line returns "loss"
  // -------------------------------------------------------------------------
  it("a run of exactly 3 returns loss", () => {
    // Player 0 places at (-1,0), (0,0), (1,0) — three in a row along q-axis
    // Player 1 places filler
    let state = createGame();
    const p0moves = [{ q: -1, r: 0 }, { q: 0, r: 0 }];
    const p1moves = [{ q: 0, r: -4 }, { q: 1, r: -4 }];
    for (let i = 0; i < p0moves.length; i++) {
      const m0 = p0moves[i];
      const m1 = p1moves[i];
      if (m0 === undefined || m1 === undefined) break;
      state = applyMove(state, m0);
      if (state.status.kind !== "in_progress") break;
      state = applyMove(state, m1);
      if (state.status.kind !== "in_progress") break;
    }
    expect(state.toMove).toBe(0);

    const sb = SearchBoard.fromState(state);
    const idx = sb.axialToIndex({ q: 1, r: 0 });
    const verdict = sb.apply(idx, 0);

    // Cross-check with engine
    const nextState = applyMove(state, { q: 1, r: 0 });
    expect(nextState.status.kind).toBe("loss");
    expect(verdict).toBe("loss");
  });

  // -------------------------------------------------------------------------
  // legalMoves decrements correctly
  // -------------------------------------------------------------------------
  it("legalMoves shrinks by 1 on each apply and grows on undo", () => {
    const sb = SearchBoard.fromState(createGame());
    const initial = sb.legalMoves().length;
    expect(initial).toBe(61); // radius-4 board has 61 cells

    const idx = sb.legalMoves()[0];
    if (idx === undefined) return;
    sb.apply(idx, 0);
    expect(sb.legalMoves().length).toBe(60);
    expect(sb.emptyCount).toBe(60);

    sb.undo();
    expect(sb.legalMoves().length).toBe(61);
    expect(sb.emptyCount).toBe(61);
  });
});
