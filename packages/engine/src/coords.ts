export const BOARD_RADIUS = 4;

export interface Axial {
  readonly q: number;
  readonly r: number;
}

/**
 * The three line axes of a hex grid. The opposite three directions are the
 * negatives of these, so a run is found by extending along +dir and -dir.
 */
export const LINE_DIRECTIONS: readonly Axial[] = [
  { q: 1, r: 0 },
  { q: 0, r: 1 },
  { q: 1, r: -1 },
];

export function cellKey(cell: Axial): string {
  return `${cell.q},${cell.r}`;
}

/** A cell is on the board iff its cube distance from the centre is <= radius. */
export function isOnBoard(cell: Axial, radius: number = BOARD_RADIUS): boolean {
  const s = -cell.q - cell.r;
  return (
    Math.abs(cell.q) <= radius &&
    Math.abs(cell.r) <= radius &&
    Math.abs(s) <= radius
  );
}

const cellsCache = new Map<number, readonly Axial[]>();

/** All cells of a radius-`radius` board, memoised, in a stable scan order. */
export function allCells(radius: number = BOARD_RADIUS): readonly Axial[] {
  const cached = cellsCache.get(radius);
  if (cached !== undefined) return cached;
  const cells: Axial[] = [];
  for (let q = -radius; q <= radius; q++) {
    for (let r = -radius; r <= radius; r++) {
      const cell = { q, r };
      if (isOnBoard(cell, radius)) cells.push(Object.freeze(cell));
    }
  }
  const frozen = Object.freeze(cells);
  cellsCache.set(radius, frozen);
  return frozen;
}
