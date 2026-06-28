import { describe, expect, it } from "vitest";
import { applyMove, createGame } from "./game";
import { deserialize, serialize } from "./serialize";

describe("serialize / deserialize", () => {
  it("round-trips a game state through JSON", () => {
    let game = createGame();
    game = applyMove(game, { q: 0, r: 0 });
    game = applyMove(game, { q: 1, r: 1 });

    const json = JSON.stringify(serialize(game));
    const restored = deserialize(JSON.parse(json));

    expect(restored.toMove).toBe(game.toMove);
    expect(restored.status).toEqual(game.status);
    expect([...restored.board.entries()].sort()).toEqual(
      [...game.board.entries()].sort(),
    );
    expect(restored.history).toEqual(game.history);
    expect(restored.ruleset).toEqual(game.ruleset);
  });

  it("produces a value with no Map instances (pure JSON)", () => {
    const data = serialize(applyMove(createGame(), { q: 0, r: 0 }));
    expect(Array.isArray(data.board)).toBe(true);
    expect(JSON.parse(JSON.stringify(data))).toEqual(data);
  });

  it("round-trips a terminal (loss) state through JSON, preserving status.line and history", () => {
    // Build a losing game: P0 gets (0,0),(1,0),(2,0) — exactly three in a row.
    // Interleave two non-interfering P1 moves at (0,3) and (0,4).
    let game = createGame();
    game = applyMove(game, { q: 0, r: 0 });  // P0
    game = applyMove(game, { q: 0, r: 3 });  // P1
    game = applyMove(game, { q: 1, r: 0 });  // P0
    game = applyMove(game, { q: 0, r: 4 });  // P1
    game = applyMove(game, { q: 2, r: 0 });  // P0 → loss

    expect(game.status.kind).toBe("loss");

    const restored = deserialize(JSON.parse(JSON.stringify(serialize(game))));

    expect(restored.status).toEqual(game.status);
    expect(restored.history).toEqual(game.history);
    if (restored.status.kind === "loss") {
      expect(restored.status.line).toHaveLength(3);
      expect(restored.status.loser).toBe(0);
    }
  });
});
