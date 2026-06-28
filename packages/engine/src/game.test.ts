import { describe, expect, it } from "vitest";
import { applyMove, createGame, getLegalMoves, getStatus } from "./game";
import { DEFAULT_RULESET } from "./types";
import type { GameState, Player } from "./types";

describe("createGame / getLegalMoves / getStatus", () => {
  it("starts in progress with player 0 to move and an empty board", () => {
    const game = createGame();
    expect(game.toMove).toBe(0);
    expect(game.board.size).toBe(0);
    expect(game.history).toHaveLength(0);
    expect(getStatus(game).kind).toBe("in_progress");
    expect(game.ruleset).toEqual({ swapRule: false, boardRadius: 4 });
  });

  it("offers all 61 empty cells as legal moves at the start", () => {
    expect(getLegalMoves(createGame())).toHaveLength(61);
  });

  it("respects a custom board radius from the ruleset", () => {
    const small = createGame({ swapRule: false, boardRadius: 1 });
    expect(getLegalMoves(small)).toHaveLength(7);
  });
});

describe("applyMove — placement and validation", () => {
  it("places a stone, flips the turn, and records history without mutating the input", () => {
    const game = createGame();
    const next = applyMove(game, { q: 0, r: 0 });

    expect(next.board.get("0,0")).toBe(0);
    expect(next.board.size).toBe(1);
    expect(next.toMove).toBe(1);
    expect(next.history).toEqual([{ q: 0, r: 0 }]);
    expect(next.status.kind).toBe("in_progress");

    // input is untouched (immutability)
    expect(game.board.size).toBe(0);
    expect(game.toMove).toBe(0);
    expect(game.history).toHaveLength(0);
  });

  it("throws when the target cell is already occupied", () => {
    const game = applyMove(createGame(), { q: 0, r: 0 });
    expect(() => applyMove(game, { q: 0, r: 0 })).toThrow(/occupied/i);
  });

  it("throws when the target cell is off the board", () => {
    expect(() => applyMove(createGame(), { q: 4, r: 1 })).toThrow(/not on the board/i);
  });

  it("throws on non-integer coordinates", () => {
    expect(() => applyMove(createGame(), { q: 0.5, r: 0 })).toThrow(/non-integer/i);
  });

  it("stores a canonical copy so caller mutation doesn't affect history", () => {
    const move = { q: 1, r: 2 };
    const next = applyMove(createGame(), move);
    (move as { q: number; r: number }).q = 99;
    (move as { q: number; r: number }).r = 99;
    expect(next.history[0]).toEqual({ q: 1, r: 2 });
  });
});

describe("createGame — ruleset validation", () => {
  it("throws when boardRadius is zero", () => {
    expect(() => createGame({ swapRule: false, boardRadius: 0 })).toThrow(/boardRadius/i);
  });

  it("throws when boardRadius is fractional", () => {
    expect(() => createGame({ swapRule: false, boardRadius: 1.5 })).toThrow(/boardRadius/i);
  });
});

function stateWith(cells: Array<[string, Player]>, toMove: Player): GameState {
  return {
    ruleset: DEFAULT_RULESET,
    board: new Map(cells),
    toMove,
    status: { kind: "in_progress" },
    history: [],
  };
}

describe("applyMove — win (4+ in a row)", () => {
  it("wins by filling a gap to make four (never passing through a losing three)", () => {
    // Player 0 holds (0,0),(1,0) and (3,0); playing (2,0) completes four.
    const state = stateWith([["0,0", 0], ["1,0", 0], ["3,0", 0]], 0);
    const next = applyMove(state, { q: 2, r: 0 });

    expect(next.status.kind).toBe("win");
    if (next.status.kind === "win") {
      expect(next.status.winner).toBe(0);
      expect(next.status.line).toHaveLength(4);
    }
  });

  it("treats a five-in-a-row as a win", () => {
    const state = stateWith(
      [["-2,0", 0], ["-1,0", 0], ["1,0", 0], ["2,0", 0]],
      0,
    );
    const next = applyMove(state, { q: 0, r: 0 });
    expect(next.status.kind).toBe("win");
    if (next.status.kind === "win") {
      expect(next.status.line).toHaveLength(5);
    }
  });

  it("a four wins even when the same move also completes a three on another axis", () => {
    // (2,0) completes four along (1,0): (0,0),(1,0),(2,0),(3,0)
    // and would complete three along (0,1): (2,0),(2,1),(2,2).
    const state = stateWith(
      [["0,0", 0], ["1,0", 0], ["3,0", 0], ["2,1", 0], ["2,2", 0]],
      0,
    );
    const next = applyMove(state, { q: 2, r: 0 });
    expect(next.status.kind).toBe("win");
  });

  it("offers no legal moves once the game is won", () => {
    const state = stateWith([["0,0", 0], ["1,0", 0], ["3,0", 0]], 0);
    const next = applyMove(state, { q: 2, r: 0 });
    expect(getLegalMoves(next)).toEqual([]);
    expect(() => applyMove(next, { q: 0, r: 1 })).toThrow(/already over/i);
  });
});

describe("applyMove — loss (exactly 3 in a row)", () => {
  it("loses by making exactly three in a row", () => {
    // Player 0 holds (0,0),(1,0); playing (2,0) makes exactly three.
    const state = stateWith([["0,0", 0], ["1,0", 0]], 0);
    const next = applyMove(state, { q: 2, r: 0 });

    expect(next.status.kind).toBe("loss");
    if (next.status.kind === "loss") {
      expect(next.status.loser).toBe(0);
      expect(next.status.line).toHaveLength(3);
    }
  });

  it("detects a three made by filling a gap (1 + gap + 1 -> 3)", () => {
    // Player 1 holds (0,0),(2,0); playing (1,0) makes (0,0),(1,0),(2,0).
    const state = stateWith([["0,0", 1], ["2,0", 1]], 1);
    const next = applyMove(state, { q: 1, r: 0 });
    expect(next.status.kind).toBe("loss");
    if (next.status.kind === "loss") {
      expect(next.status.loser).toBe(1);
    }
  });

  it("does not lose when a third stone is non-collinear", () => {
    const state = stateWith([["0,0", 0], ["1,0", 0]], 0);
    const next = applyMove(state, { q: 0, r: 1 });
    expect(next.status.kind).toBe("in_progress");
  });
});

describe("applyMove — draw (full board, no winner)", () => {
  it("draws when a radius-1 board fills with no three-in-a-row", () => {
    let game = createGame({ swapRule: false, boardRadius: 1 });
    const moves: Array<{ q: number; r: number }> = [
      { q: 0, r: 0 },   // P0
      { q: 1, r: 0 },   // P1
      { q: -1, r: 0 },  // P0
      { q: 0, r: 1 },   // P1
      { q: 0, r: -1 },  // P0
      { q: 1, r: -1 },  // P1
      { q: -1, r: 1 },  // P0
    ];
    for (const move of moves.slice(0, 6)) {
      game = applyMove(game, move);
      expect(game.status.kind).toBe("in_progress");
    }
    game = applyMove(game, moves[6]!);
    expect(game.status.kind).toBe("draw");
    expect(getLegalMoves(game)).toEqual([]);
  });
});
