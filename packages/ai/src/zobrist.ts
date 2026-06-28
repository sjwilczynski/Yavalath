import type { Player } from "@yavalath/engine";
import { mulberry32 } from "./rng";
import type { SearchBoard } from "./searchBoard";

// Fixed seed for reproducible keys across all searches
const SEED = 0x9e3779b9;

// Precomputed on demand for the actual board size being searched.
const KEYS: Array<[number, number]> = [];
const LOCKS: Array<[number, number]> = [];
const keyRng = mulberry32(SEED);
const lockRng = mulberry32(SEED ^ 0xa5a5_a5a5);

function nextNonzero(rng: () => number): number {
  const n = (rng() * 0x1_0000_0000) >>> 0;
  return n === 0 ? 0x8000_0000 : n;
}

function ensureKeys(count: number): void {
  if (KEYS.length >= count) return;

  while (KEYS.length < count) {
    KEYS.push([nextNonzero(keyRng), nextNonzero(keyRng)]);
    LOCKS.push([nextNonzero(lockRng), nextNonzero(lockRng)]);
  }
}

// XOR'd into hash when player 1 is to move (side-to-move key)
export const SIDE_TO_MOVE_KEY: number = (() => {
  const rng = mulberry32(SEED + 1);
  return nextNonzero(rng);
})();

export const SIDE_TO_MOVE_LOCK: number = (() => {
  const rng = mulberry32((SEED + 1) ^ 0xa5a5_a5a5);
  return nextNonzero(rng);
})();

/** Returns the Zobrist key for a stone of `player` at board `index`. */
export function zobristKey(index: number, player: Player): number {
  ensureKeys(index + 1);
  const entry = KEYS[index]!;
  return entry[player];
}

/** Returns the independent Zobrist lock for a stone of `player` at board `index`. */
export function zobristLock(index: number, player: Player): number {
  ensureKeys(index + 1);
  const entry = LOCKS[index]!;
  return entry[player];
}

export interface HashPair {
  key: number;
  lock: number;
}

/**
 * Compute the full Zobrist primary key and independent lock of `board`.
 * O(cellCount) — intended for use at the search root only.
 */
export function hashPair(board: SearchBoard, toMove?: Player): HashPair {
  const n = board.cellCount;
  ensureKeys(n);
  let key = toMove === 1 ? SIDE_TO_MOVE_KEY : 0;
  let lock = toMove === 1 ? SIDE_TO_MOVE_LOCK : 0;
  for (let i = 0; i < n; i++) {
    const p = board.getPlayerAt(i);
    if (p !== -1) {
      key = (key ^ zobristKey(i, p)) >>> 0;
      lock = (lock ^ zobristLock(i, p)) >>> 0;
    }
  }
  return { key, lock };
}

export function hash(board: SearchBoard, toMove?: Player): number {
  return hashPair(board, toMove).key;
}

export interface TTEntry {
  key: number;
  lock: number;
  depth: number;
  score: number;
  flag: "exact" | "lower" | "upper";
  bestMoveIndex: number;
}

/** Simple hash-map transposition table. */
export class TranspositionTable {
  private readonly table = new Map<number, TTEntry>();

  get(key: number, lock: number): TTEntry | undefined {
    const e = this.table.get(key);
    return e !== undefined && e.key === key && e.lock === lock ? e : undefined;
  }

  set(key: number, entry: TTEntry): void {
    // Prefer deeper entries (replace-by-depth strategy)
    const existing = this.table.get(key);
    if (existing === undefined || entry.depth >= existing.depth) {
      this.table.set(key, entry);
    }
  }
}
