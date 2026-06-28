import { allCells, cellKey } from "./coords";
import type { Axial } from "./coords";
import { DEFAULT_RULESET } from "./types";
import type { GameState, Ruleset, Status } from "./types";

export function createGame(ruleset: Ruleset = DEFAULT_RULESET): GameState {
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
