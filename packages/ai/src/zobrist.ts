import type { Player } from "@yavalath/engine";
import { mulberry32 } from "./rng";
import type { SearchBoard } from "./searchBoard";

// Fixed seed for reproducible keys across all searches
const SEED = 0x9e3779b9;

// Maximum board size for a radius-4 board: (3*4*(4+1)+1) = 61 cells
// Allocate generously for any radius ≤ 8
const MAX_CELLS = 256;

// Precomputed Zobrist keys: KEYS[cellIndex][player]
const KEYS: ReadonlyArray<readonly [number, number]> = (() => {
  const rng = mulberry32(SEED);
  const out: [number, number][] = [];
  for (let i = 0; i < MAX_CELLS; i++) {
    const k0 = (rng() * 0x1_0000_0000) >>> 0;
    const k1 = (rng() * 0x1_0000_0000) >>> 0;
    out.push([k0, k1]);
  }
  return out;
})();

// XOR'd into hash when player 1 is to move (side-to-move key)
export const SIDE_TO_MOVE_KEY: number = (() => {
  const rng = mulberry32(SEED + 1);
  return (rng() * 0x1_0000_0000) >>> 0;
})();

/** Returns the Zobrist key for a stone of `player` at board `index`. */
export function zobristKey(index: number, player: Player): number {
  const entry = KEYS[index];
  if (entry === undefined) return 0;
  return entry[player];
}

/**
 * Compute the full Zobrist hash of `board` with `toMove` to move.
 * O(cellCount) — intended for use at the search root only.
 */
export function hash(board: SearchBoard, toMove?: Player): number {
  const n = board.cellCount;
  let h = toMove === 1 ? SIDE_TO_MOVE_KEY : 0;
  for (let i = 0; i < n; i++) {
    const p = board.getPlayerAt(i);
    if (p !== -1) {
      h = (h ^ zobristKey(i, p)) >>> 0;
    }
  }
  return h;
}

export interface TTEntry {
  key: number;
  depth: number;
  score: number;
  flag: "exact" | "lower" | "upper";
  bestMoveIndex: number;
}

/** Simple hash-map transposition table. */
export class TranspositionTable {
  private readonly table = new Map<number, TTEntry>();

  get(key: number): TTEntry | undefined {
    const e = this.table.get(key);
    // Validate key to guard against 32-bit hash collisions
    return e !== undefined && e.key === key ? e : undefined;
  }

  set(key: number, entry: TTEntry): void {
    // Prefer deeper entries (replace-by-depth strategy)
    const existing = this.table.get(key);
    if (existing === undefined || entry.depth >= existing.depth) {
      this.table.set(key, entry);
    }
  }
}
