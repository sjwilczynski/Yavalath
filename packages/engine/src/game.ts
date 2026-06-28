import { allCells, cellKey, isOnBoard, LINE_DIRECTIONS } from "./coords";
import type { Axial } from "./coords";
import { DEFAULT_RULESET } from "./types";
import type { GameState, Player, Ruleset, Status } from "./types";

export function createGame(ruleset: Ruleset = DEFAULT_RULESET): GameState {
  if (!Number.isInteger(ruleset.boardRadius) || ruleset.boardRadius < 1) {
    throw new Error(
      `boardRadius must be a positive integer, got ${ruleset.boardRadius}`,
    );
  }
  return {
    ruleset,
    board: new Map(),
    toMove: 0,
    status: { kind: "in_progress" },
    history: [],
  };
}

export function getStatus(state: GameState): Status {
  return state.status;
}

export function getLegalMoves(state: GameState): Axial[] {
  if (state.status.kind !== "in_progress") return [];
  return allCells(state.ruleset.boardRadius).filter(
    (cell) => !state.board.has(cellKey(cell)),
  );
}

function nextPlayer(player: Player): Player {
  return player === 0 ? 1 : 0;
}

/** The maximal contiguous run of `player` through `origin` along ±`dir`. */
function runThrough(
  board: ReadonlyMap<string, Player>,
  origin: Axial,
  dir: Axial,
  player: Player,
): Axial[] {
  const run: Axial[] = [origin];
  for (let step = 1; ; step++) {
    const cell = { q: origin.q + dir.q * step, r: origin.r + dir.r * step };
    if (board.get(cellKey(cell)) === player) run.push(cell);
    else break;
  }
  for (let step = 1; ; step++) {
    const cell = { q: origin.q - dir.q * step, r: origin.r - dir.r * step };
    if (board.get(cellKey(cell)) === player) run.unshift(cell);
    else break;
  }
  return run;
}

/** Status after `player` places at `cell` on the already-updated `board`. */
function evaluate(
  board: ReadonlyMap<string, Player>,
  cell: Axial,
  player: Player,
  radius: number,
): Status {
  let threeLine: readonly Axial[] | null = null;
  for (const dir of LINE_DIRECTIONS) {
    const run = runThrough(board, cell, dir, player);
    if (run.length >= 4) {
      return { kind: "win", winner: player, line: run };
    }
    if (run.length === 3 && threeLine === null) {
      threeLine = run;
    }
  }
  if (threeLine !== null) {
    return { kind: "loss", loser: player, line: threeLine };
  }
  if (board.size === allCells(radius).length) {
    return { kind: "draw" };
  }
  return { kind: "in_progress" };
}

export function applyMove(state: GameState, cell: Axial): GameState {
  if (state.status.kind !== "in_progress") {
    throw new Error("Cannot move: the game is already over");
  }
  if (!Number.isInteger(cell.q) || !Number.isInteger(cell.r)) {
    throw new Error(
      `Cell (${cell.q},${cell.r}) has non-integer coordinates`,
    );
  }
  if (!isOnBoard(cell, state.ruleset.boardRadius)) {
    throw new Error(`Cell (${cell.q},${cell.r}) is not on the board`);
  }
  const placed = { q: cell.q, r: cell.r };
  const key = cellKey(placed);
  if (state.board.has(key)) {
    throw new Error(`Cell (${placed.q},${placed.r}) is already occupied`);
  }

  const player = state.toMove;
  const board = new Map(state.board);
  board.set(key, player);

  const status = evaluate(board, placed, player, state.ruleset.boardRadius);

  return {
    ruleset: state.ruleset,
    board,
    toMove: nextPlayer(player),
    status,
    history: [...state.history, placed],
  };
}
