import { deserialize, serialize } from "@yavalath/engine";
import type { SerializedState } from "@yavalath/engine";
import type { Match, MatchResult, Seat } from "@yavalath/match";

export type RoomStatus = "in_progress" | "finished";
export type PlayerHistoryResult = "win" | "loss" | "draw";

export type SerializedMatch = Omit<Match, "game"> & {
  readonly game: SerializedState;
};

export function serializeMatch(match: Match): SerializedMatch {
  return { ...match, game: serialize(match.game) };
}

export function deserializeMatch(match: SerializedMatch): Match {
  return { ...match, game: deserialize(match.game) };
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
