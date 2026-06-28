import type { Axial, GameState, Player, Status } from "@yavalath/engine";

export type Seat = "a" | "b";

export interface SeatAssignment {
  readonly seat: Seat;
  readonly player: Player;
  readonly userId: string;
}

export interface MoveLogEntry {
  readonly seat: Seat;
  readonly move: Axial;
  readonly ply: number;
}

export type MatchResult =
  | { readonly kind: "win"; readonly winnerSeat: Seat }
  | { readonly kind: "loss"; readonly loserSeat: Seat; readonly winnerSeat: Seat }
  | { readonly kind: "draw" };

export interface Match {
  readonly id: string;
  readonly roomCode: string;
  readonly seats: {
    readonly a: SeatAssignment;
    readonly b: SeatAssignment;
  };
  readonly game: GameState;
  readonly ply: number;
  readonly moves: readonly MoveLogEntry[];
  readonly status: Status;
  readonly createdAt: number;
  readonly lastMoveAt: number;
  readonly result?: MatchResult;
}

export interface MoveCommand {
  readonly seat: Seat;
  readonly move: Axial;
  readonly expectedPly: number;
}

export type MoveError =
  | "out_of_turn"
  | "illegal_move"
  | "game_finished"
  | "stale_ply";

export type Result<T, E> =
  | { readonly ok: true; readonly value: T }
  | { readonly ok: false; readonly error: E };
