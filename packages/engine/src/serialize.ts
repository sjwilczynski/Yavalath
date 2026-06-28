import type { Axial } from "./coords";
import type { GameState, Player, Ruleset, Status } from "./types";

export interface SerializedState {
  readonly ruleset: Ruleset;
  readonly board: ReadonlyArray<readonly [string, Player]>;
  readonly toMove: Player;
  readonly status: Status;
  readonly history: readonly Axial[];
}

export function serialize(state: GameState): SerializedState {
  return {
    ruleset: state.ruleset,
    board: [...state.board.entries()],
    toMove: state.toMove,
    status: state.status,
    history: state.history,
  };
}

export function deserialize(data: SerializedState): GameState {
  return {
    ruleset: data.ruleset,
    board: new Map(data.board),
    toMove: data.toMove,
    status: data.status,
    history: data.history,
  };
}
