import type { SerializedState, Axial } from "@yavalath/engine";
import type { Difficulty, SearchStats } from "@yavalath/ai";

export interface ThinkRequest {
  type: "think";
  requestId: number;
  gameId: number;
  ply: number;
  state: SerializedState;
  difficulty: Difficulty;
}

export interface ThinkResult {
  type: "result";
  requestId: number;
  gameId: number;
  ply: number;
  move: Axial;
  stats: SearchStats;
  reason: "win" | "block" | "search" | "blunder" | "forced";
}

export interface CancelRequest {
  type: "cancel";
  requestId: number;
}
