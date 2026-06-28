import { describe, expect, it } from "vitest";
import { createGame, getLegalMoves, getStatus } from "./game";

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
