import { describe, expect, it } from "vitest";
import { generateRoomCode, isValidRoomCode } from "./roomCode";

function seeded(seed: number): () => number {
  let state = seed;
  return () => {
    state |= 0;
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

describe("room codes", () => {
  it("generates the requested length using an unambiguous alphabet", () => {
    const code = generateRoomCode(seeded(1), 12);

    expect(code).toHaveLength(12);
    expect(code).toMatch(/^[23456789ABCDEFGHJKLMNPQRSTUVWXYZ]+$/);
    expect(code).not.toMatch(/[0O1I]/);
  });

  it("validates generated codes and rejects bad codes", () => {
    const code = generateRoomCode(seeded(2));

    expect(isValidRoomCode(code)).toBe(true);
    expect(isValidRoomCode("")).toBe(false);
    expect(isValidRoomCode("ABCD")).toBe(false);
    expect(isValidRoomCode("ABCDE0")).toBe(false);
    expect(isValidRoomCode("ABC-I")).toBe(false);
    expect(isValidRoomCode("abcde")).toBe(false);
  });

  it("is deterministic when given a seeded RNG", () => {
    const first = generateRoomCode(seeded(12345), 8);
    const second = generateRoomCode(seeded(12345), 8);
    const different = generateRoomCode(seeded(54321), 8);

    expect(first).toBe(second);
    expect(first).not.toBe(different);
  });
});
