import { allCells } from "@yavalath/engine";
import type { Axial } from "@yavalath/engine";

/** Circumradius of each hex tile in SVG user units. */
export const HEX_SIZE = 40;

export type Point = { x: number; y: number };

/**
 * Pointy-top axial → pixel center.
 * x = size * √3 * (q + r/2)
 * y = size * 3/2 * r
 */
export function axialToPixel(cell: Axial, size: number = HEX_SIZE): Point {
  return {
    x: size * Math.sqrt(3) * (cell.q + cell.r / 2),
    y: size * 1.5 * cell.r,
  };
}

/**
 * The 6 corner points of a pointy-top hex centered at `center`.
 * Corners start at 30° and step by 60°.
 */
export function hexCorners(center: Point, size: number = HEX_SIZE): Point[] {
  const corners: Point[] = [];
  for (let i = 0; i < 6; i++) {
    const angle = Math.PI / 6 + (Math.PI / 3) * i;
    corners.push({
      x: center.x + size * Math.cos(angle),
      y: center.y + size * Math.sin(angle),
    });
  }
  return corners;
}

/** SVG `points` attribute string: "x1,y1 x2,y2 …" */
export function hexPointsAttr(center: Point, size: number = HEX_SIZE): string {
  return hexCorners(center, size)
    .map((p) => `${p.x},${p.y}`)
    .join(" ");
}

/**
 * Bounding box (with padding) of the entire board so the SVG viewBox
 * contains every tile including its corners.
 */
export function boardViewBox(
  radius: number,
  size: number = HEX_SIZE,
): { minX: number; minY: number; width: number; height: number } {
  let minX = Infinity,
    minY = Infinity,
    maxX = -Infinity,
    maxY = -Infinity;

  for (const cell of allCells(radius)) {
    const center = axialToPixel(cell, size);
    for (const corner of hexCorners(center, size)) {
      if (corner.x < minX) minX = corner.x;
      if (corner.y < minY) minY = corner.y;
      if (corner.x > maxX) maxX = corner.x;
      if (corner.y > maxY) maxY = corner.y;
    }
  }

  const padding = size * 0.5;
  return {
    minX: minX - padding,
    minY: minY - padding,
    width: maxX - minX + 2 * padding,
    height: maxY - minY + 2 * padding,
  };
}
