import { deserialize, serialize } from "@yavalath/engine";
import type { GameState, Player, SerializedState } from "@yavalath/engine";
import type { Match, MatchResult, Seat } from "@yavalath/match";

export type RoomStatus = "in_progress" | "finished";
export type PlayerHistoryResult = "win" | "loss" | "draw";

export type SerializedMatch = Omit<Match, "game"> & {
  readonly game: SerializedState;
};

export interface RedactedSeatAssignment {
  readonly seat: Seat;
  readonly player: Player;
  readonly occupied: boolean;
}

export type RoomDto = Omit<SerializedMatch, "seats"> & {
  readonly seats: {
    readonly a: RedactedSeatAssignment;
    readonly b: RedactedSeatAssignment;
  };
};

export type RedactedMatch = Omit<Match, "seats" | "game"> & {
  readonly seats: {
    readonly a: RedactedSeatAssignment;
    readonly b: RedactedSeatAssignment;
  };
  readonly game: GameState;
};

export interface RoomStateDto {
  readonly roomDto: RoomDto;
  readonly mySeat: Seat | null;
}

export function serializeMatch(match: Match): SerializedMatch {
  return { ...match, game: serialize(match.game) };
}

export function deserializeMatch(match: SerializedMatch): Match {
  return { ...match, game: deserialize(match.game) };
}

export function toRoomDto(match: Match, openSeatUserId: string): RoomDto {
  const serialized = serializeMatch(match);
  return {
    ...serialized,
    seats: {
      a: {
        seat: "a",
        player: serialized.seats.a.player,
        occupied: serialized.seats.a.userId !== openSeatUserId,
      },
      b: {
        seat: "b",
        player: serialized.seats.b.player,
        occupied: serialized.seats.b.userId !== openSeatUserId,
      },
    },
  };
}

export function deserializeRoomDto(roomDto: RoomDto): RedactedMatch {
  return { ...roomDto, game: deserialize(roomDto.game) };
}

export function roomStatus(match: Match): RoomStatus {
  return match.status.kind === "in_progress" ? "in_progress" : "finished";
}

export function historyResultForSeat(
  result: MatchResult,
  seat: Seat,
): PlayerHistoryResult {
  if (result.kind === "draw") return "draw";
  return result.winnerSeat === seat ? "win" : "loss";
}
