import type { Axial } from "./coords";

export type Player = 0 | 1;

export interface Ruleset {
  readonly swapRule: boolean;
  readonly boardRadius: number;
}

export const DEFAULT_RULESET: Ruleset = { swapRule: false, boardRadius: 4 };

export type Status =
  | { readonly kind: "in_progress" }
  | { readonly kind: "win"; readonly winner: Player; readonly line: readonly Axial[] }
  | { readonly kind: "loss"; readonly loser: Player; readonly line: readonly Axial[] }
  | { readonly kind: "draw" };

export interface GameState {
  readonly ruleset: Ruleset;
  readonly board: ReadonlyMap<string, Player>;
  readonly toMove: Player;
  readonly status: Status;
  readonly history: readonly Axial[];
}
