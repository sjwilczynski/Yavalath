import { describe, expect, it } from "vitest";
import { allCells, BOARD_RADIUS, cellKey, isOnBoard } from "./coords";

describe("coords", () => {
  it("uses a radius-4 board by default", () => {
    expect(BOARD_RADIUS).toBe(4);
  });

  it("keys a cell as 'q,r'", () => {
    expect(cellKey({ q: 1, r: -2 })).toBe("1,-2");
  });

  it("accepts the centre and rejects an off-board cell", () => {
    expect(isOnBoard({ q: 0, r: 0 })).toBe(true);
    // s = -(4) - 1 = -5, |s| = 5 > 4 -> off board
    expect(isOnBoard({ q: 4, r: 1 })).toBe(false);
  });

  it("has exactly 61 cells on a radius-4 board", () => {
    expect(allCells()).toHaveLength(61);
  });

  it("has 7 cells on a radius-1 board (centre + 6 neighbours)", () => {
    expect(allCells(1)).toHaveLength(7);
  });

  it("returns every cell as on-board", () => {
    expect(allCells().every((c) => isOnBoard(c))).toBe(true);
  });

  it("returns a frozen array (Object.isFrozen)", () => {
    expect(Object.isFrozen(allCells(1))).toBe(true);
  });

  it("throws when attempting to push to the cached array", () => {
    const cells = allCells(1);
    expect(() => {
      (cells as unknown as number[]).push(0);
    }).toThrow();
  });
});
