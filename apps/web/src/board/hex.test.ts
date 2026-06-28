import { describe, it, expect } from "vitest";
import { allCells } from "@yavalath/engine";
import {
  HEX_SIZE,
  axialToPixel,
  hexCorners,
  hexPointsAttr,
  boardViewBox,
} from "./hex";

describe("axialToPixel", () => {
  it("maps the origin to (0, 0)", () => {
    const pt = axialToPixel({ q: 0, r: 0 });
    expect(pt.x).toBeCloseTo(0);
    expect(pt.y).toBeCloseTo(0);
  });

  it("neighbors are exactly one hex apart (size * sqrt(3))", () => {
    const origin = axialToPixel({ q: 0, r: 0 });
    const expectedDist = HEX_SIZE * Math.sqrt(3);
    const neighbors = [
      { q: 1, r: 0 },
      { q: 0, r: 1 },
      { q: -1, r: 1 },
      { q: -1, r: 0 },
      { q: 0, r: -1 },
      { q: 1, r: -1 },
    ];
    for (const n of neighbors) {
      const pt = axialToPixel(n);
      const dx = pt.x - origin.x;
      const dy = pt.y - origin.y;
      const dist = Math.sqrt(dx * dx + dy * dy);
      expect(dist).toBeCloseTo(expectedDist, 4);
    }
  });

  it("uses custom size when provided", () => {
    const pt = axialToPixel({ q: 1, r: 0 }, 10);
    expect(pt.x).toBeCloseTo(10 * Math.sqrt(3));
    expect(pt.y).toBeCloseTo(0);
  });
});

describe("hexCorners", () => {
  it("returns exactly 6 corners", () => {
    const corners = hexCorners({ x: 0, y: 0 });
    expect(corners).toHaveLength(6);
  });

  it("each corner is circumradius (size) away from center", () => {
    const center = { x: 50, y: 80 };
    const corners = hexCorners(center);
    for (const c of corners) {
      const dx = c.x - center.x;
      const dy = c.y - center.y;
      expect(Math.sqrt(dx * dx + dy * dy)).toBeCloseTo(HEX_SIZE, 4);
    }
  });

  it("all 6 corners are distinct", () => {
    const corners = hexCorners({ x: 0, y: 0 });
    const keys = corners.map((c) => `${c.x.toFixed(4)},${c.y.toFixed(4)}`);
    const unique = new Set(keys);
    expect(unique.size).toBe(6);
  });

  it("respects custom size", () => {
    const s = 20;
    const corners = hexCorners({ x: 0, y: 0 }, s);
    for (const c of corners) {
      const dist = Math.sqrt(c.x * c.x + c.y * c.y);
      expect(dist).toBeCloseTo(s, 4);
    }
  });
});

describe("hexPointsAttr", () => {
  it("returns a string with 6 coordinate pairs", () => {
    const attr = hexPointsAttr({ x: 0, y: 0 });
    const pairs = attr.trim().split(" ");
    expect(pairs).toHaveLength(6);
    for (const pair of pairs) {
      const [xs, ys] = pair.split(",");
      expect(Number(xs)).not.toBeNaN();
      expect(Number(ys)).not.toBeNaN();
    }
  });
});

describe("boardViewBox", () => {
  it("is symmetric about the origin for radius 4", () => {
    const vb = boardViewBox(4);
    const centerX = vb.minX + vb.width / 2;
    const centerY = vb.minY + vb.height / 2;
    expect(centerX).toBeCloseTo(0, 2);
    expect(centerY).toBeCloseTo(0, 2);
  });

  it("width and height are > 8 * HEX_SIZE for radius 4", () => {
    const vb = boardViewBox(4);
    expect(vb.width).toBeGreaterThan(8 * HEX_SIZE);
    expect(vb.height).toBeGreaterThan(8 * HEX_SIZE);
  });

  it("every cell center and all its corners fall inside the viewBox for radius 4", () => {
    const vb = boardViewBox(4);
    const cells = allCells(4);
    for (const cell of cells) {
      const center = axialToPixel(cell);
      expect(center.x).toBeGreaterThanOrEqual(vb.minX);
      expect(center.x).toBeLessThanOrEqual(vb.minX + vb.width);
      expect(center.y).toBeGreaterThanOrEqual(vb.minY);
      expect(center.y).toBeLessThanOrEqual(vb.minY + vb.height);

      const corners = hexCorners(center);
      for (const c of corners) {
        expect(c.x).toBeGreaterThanOrEqual(vb.minX);
        expect(c.x).toBeLessThanOrEqual(vb.minX + vb.width);
        expect(c.y).toBeGreaterThanOrEqual(vb.minY);
        expect(c.y).toBeLessThanOrEqual(vb.minY + vb.height);
      }
    }
  });
});
