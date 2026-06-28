import { describe, expect, it } from "vitest";
import { applyMove, createGame } from "@yavalath/engine";
import { SearchBoard } from "./searchBoard";
import {
  hashPair,
  SIDE_TO_MOVE_KEY,
  SIDE_TO_MOVE_LOCK,
  TranspositionTable,
  zobristKey,
  zobristLock,
} from "./zobrist";

describe("zobrist", () => {
  it("rejects transposition-table entries with the same primary key but a different lock", () => {
    const tt = new TranspositionTable();
    tt.set(0x1234, {
      key: 0x1234,
      lock: 0xabcd,
      depth: 2,
      score: 42,
      flag: "exact",
      bestMoveIndex: 5,
    });

    expect(tt.get(0x1234, 0xabcd)?.score).toBe(42);
    expect(tt.get(0x1234, 0x9999)).toBeUndefined();
  });

  it("has nonzero primary and lock keys for every actual board cell", () => {
    const board = SearchBoard.fromState(createGame());

    expect(SIDE_TO_MOVE_KEY).not.toBe(0);
    expect(SIDE_TO_MOVE_LOCK).not.toBe(0);
    expect(SIDE_TO_MOVE_LOCK).not.toBe(SIDE_TO_MOVE_KEY);

    for (let index = 0; index < board.cellCount; index++) {
      for (const player of [0, 1] as const) {
        expect(zobristKey(index, player)).not.toBe(0);
        expect(zobristLock(index, player)).not.toBe(0);
      }
    }
  });

  it("updates the independent lock when the position changes", () => {
    const before = SearchBoard.fromState(createGame());
    const after = SearchBoard.fromState(
      applyMove(createGame(), { q: 0, r: 0 }),
    );

    const beforeHash = hashPair(before, 0);
    const afterHash = hashPair(after, 1);

    expect(afterHash.key).not.toBe(beforeHash.key);
    expect(afterHash.lock).not.toBe(beforeHash.lock);
  });
});
