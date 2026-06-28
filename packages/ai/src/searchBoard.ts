import {
  allCells,
  cellKey,
  LINE_DIRECTIONS,
} from "@yavalath/engine";
import type { Axial, GameState, Player } from "@yavalath/engine";

export type Verdict = "win" | "loss" | "continue";

// ---------------------------------------------------------------------------
// Module-level cache: geometry is precomputed once per radius
// ---------------------------------------------------------------------------

interface BoardGeometry {
  readonly cells: readonly Axial[];
  readonly cellCount: number;
  /** cellKey(cell) → flat index */
  readonly keyToIndex: ReadonlyMap<string, number>;
  /**
   * neighbours[cellIndex][axisIndex][direction 0=pos / 1=neg]
   * = ordered list of board indices along that ray (closest first).
   */
  readonly neighbours: ReadonlyArray<ReadonlyArray<readonly [readonly number[], readonly number[]]>>;
}

const geometryCache = new Map<number, BoardGeometry>();

function buildGeometry(radius: number): BoardGeometry {
  const cells = allCells(radius);
  const cellCount = cells.length;
  const keyToIndex = new Map<string, number>();
  for (let i = 0; i < cellCount; i++) {
    const c = cells[i];
    if (c !== undefined) keyToIndex.set(cellKey(c), i);
  }

  // For each cell × axis: two ordered ray arrays (+ direction, - direction)
  const neighbours: Array<Array<[number[], number[]]>> = [];
  for (let i = 0; i < cellCount; i++) {
    const cell = cells[i];
    if (cell === undefined) continue;
    const axesForCell: Array<[number[], number[]]> = [];
    for (const dir of LINE_DIRECTIONS) {
      const pos: number[] = [];
      for (let step = 1; ; step++) {
        const nb = { q: cell.q + dir.q * step, r: cell.r + dir.r * step };
        const idx = keyToIndex.get(cellKey(nb));
        if (idx === undefined) break;
        pos.push(idx);
      }
      const neg: number[] = [];
      for (let step = 1; ; step++) {
        const nb = { q: cell.q - dir.q * step, r: cell.r - dir.r * step };
        const idx = keyToIndex.get(cellKey(nb));
        if (idx === undefined) break;
        neg.push(idx);
      }
      axesForCell.push([pos, neg]);
    }
    neighbours.push(axesForCell);
  }

  return { cells, cellCount, keyToIndex, neighbours };
}

function getGeometry(radius: number): BoardGeometry {
  const cached = geometryCache.get(radius);
  if (cached !== undefined) return cached;
  const geo = buildGeometry(radius);
  geometryCache.set(radius, geo);
  return geo;
}

// ---------------------------------------------------------------------------
// SearchBoard
// ---------------------------------------------------------------------------

export class SearchBoard {
  readonly radius: number;
  private readonly geo: BoardGeometry;

  /** -1 = empty, 0 = player 0, 1 = player 1 */
  private readonly board: Int8Array;

  private _emptyCount: number;
  /** Stack of applied move indices for undo */
  private readonly moveStack: number[];

  toMoveCount: number;

  private constructor(radius: number) {
    this.radius = radius;
    this.geo = getGeometry(radius);
    this.board = new Int8Array(this.geo.cellCount).fill(-1);
    this._emptyCount = this.geo.cellCount;
    this.moveStack = [];
    this.toMoveCount = 0;
  }

  get emptyCount(): number {
    return this._emptyCount;
  }

  static fromState(state: GameState): SearchBoard {
    const sb = new SearchBoard(state.ruleset.boardRadius);
    // Replay history in order so the board fills correctly
    for (const cell of state.history) {
      const idx = sb.geo.keyToIndex.get(cellKey(cell));
      if (idx === undefined) throw new Error(`Cell ${cellKey(cell)} not on board`);
      // Determine player from parity of move index (player 0 moves first)
      const player: Player = (sb.toMoveCount % 2) as Player;
      sb.board[idx] = player;
      sb._emptyCount--;
      sb.toMoveCount++;
    }
    return sb;
  }

  legalMoves(): number[] {
    const moves: number[] = [];
    for (let i = 0; i < this.geo.cellCount; i++) {
      if (this.board[i] === -1) moves.push(i);
    }
    return moves;
  }

  /**
   * Place `player`'s stone at `index`. Returns the verdict for the mover:
   *   "win"      — a maximal run of ≥4 was created through this cell
   *   "loss"     — a maximal run of exactly 3 was created (no ≥4)
   *   "continue" — neither (caller checks emptyCount===0 for draw)
   */
  apply(index: number, player: Player): Verdict {
    this.board[index] = player;
    this._emptyCount--;
    this.moveStack.push(index);
    this.toMoveCount++;

    return this._verdict(index, player);
  }

  private _verdict(index: number, player: Player): Verdict {
    const axesForCell = this.geo.neighbours[index];
    if (axesForCell === undefined) return "continue";

    let hasThree = false;

    for (const [pos, neg] of axesForCell) {
      let run = 1;
      for (const nb of pos) {
        if (this.board[nb] === player) run++;
        else break;
      }
      for (const nb of neg) {
        if (this.board[nb] === player) run++;
        else break;
      }
      if (run >= 4) return "win";
      if (run === 3) hasThree = true;
    }

    return hasThree ? "loss" : "continue";
  }

  /** Undo the last apply. */
  undo(): void {
    const index = this.moveStack.pop();
    if (index === undefined) throw new Error("undo: move stack is empty");
    this.board[index] = -1;
    this._emptyCount++;
    this.toMoveCount--;
  }

  /** Total number of cells on the board (constant after construction). */
  get cellCount(): number {
    return this._emptyCount + this.toMoveCount;
  }

  /** Returns the owner of a cell: -1 = empty, 0 = player 0, 1 = player 1. */
  getPlayerAt(index: number): -1 | 0 | 1 {
    return (this.board[index] ?? -1) as -1 | 0 | 1;
  }

  /**
   * Calls `callback` once for every maximal line on the board.
   * Each line is an array of cell indices in order along the axis.
   * Only yields lines that start at a board edge (no predecessor in the axis direction).
   */
  forEachLine(callback: (line: readonly number[]) => void): void {
    for (let i = 0; i < this.geo.cellCount; i++) {
      const axesForCell = this.geo.neighbours[i];
      if (axesForCell === undefined) continue;
      for (const [pos, neg] of axesForCell) {
        if (neg.length === 0) {
          // Cell i has no predecessor in this direction → it's the start of the line
          callback([i, ...pos]);
        }
      }
    }
  }

  indexToAxial(index: number): Axial {
    const cell = this.geo.cells[index];
    if (cell === undefined) throw new Error(`Invalid index ${index}`);
    return cell;
  }

  axialToIndex(cell: Axial): number {
    const idx = this.geo.keyToIndex.get(cellKey(cell));
    if (idx === undefined) throw new Error(`Cell ${cellKey(cell)} not on board`);
    return idx;
  }
}
