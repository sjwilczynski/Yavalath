import { describe, expect, it } from "vitest";
import { applyMove, createGame, getLegalMoves, getStatus } from "./game";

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
});
