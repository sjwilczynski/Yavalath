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
});
