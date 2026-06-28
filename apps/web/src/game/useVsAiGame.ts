import { useState, useEffect, useRef, useCallback } from "react";
import {
  createGame,
  applyMove,
  getLegalMoves,
  cellKey,
  serialize,
} from "@yavalath/engine";
import type { Axial, GameState, Player, Status } from "@yavalath/engine";
import type { Difficulty, SearchStats } from "@yavalath/ai";
import type { MoveChoice } from "@yavalath/ai";
import { createAiClient } from "../ai/aiClient";
import type { AiClient } from "../ai/aiClient";
import { recordResult, loadStats } from "./stats";
import type { AiStats } from "./stats";

export interface VsAiGame {
  state: GameState;
  lastMove?: Axial;
  play(cell: Axial): void;
  restart(): void;
  thinking: boolean;
  aiPlayer: Player;
  lastStats?: SearchStats;
  lastReason?: MoveChoice["reason"];
  aiStats: AiStats;
}

interface Slice {
  state: GameState;
  lastMove?: Axial;
  lastStats?: SearchStats;
  lastReason?: MoveChoice["reason"];
}

/** Determine human outcome from game status and which player is the AI. */
function humanOutcome(
  status: Status,
  aiPlayer: Player,
): "win" | "loss" | "draw" | null {
  const humanPlayer = (1 - aiPlayer) as Player;
  if (status.kind === "draw") return "draw";
  if (status.kind === "win")
    return status.winner === humanPlayer ? "win" : "loss";
  if (status.kind === "loss")
    return status.loser === humanPlayer ? "loss" : "win";
  return null;
}

export function useVsAiGame(
  difficulty: Difficulty,
  options?: {
    aiPlayer?: Player;
    createClient?: () => AiClient;
  },
): VsAiGame {
  const aiPlayer = (options?.aiPlayer ?? 1) as Player;
  const createClientFn = options?.createClient ?? createAiClient;

  // Stable client ref — created once per hook mount
  const clientRef = useRef<AiClient | null>(null);
  if (!clientRef.current) {
    clientRef.current = createClientFn();
  }

  // gameId increments on each restart to discard in-flight results from old games
  const gameIdRef = useRef(0);

  const [slice, setSlice] = useState<Slice>({ state: createGame() });
  const [thinking, setThinking] = useState(false);
  const [aiStats, setAiStats] = useState<AiStats>(() => loadStats());

  const { state } = slice;

  // Track whether a terminal result has already been recorded for the current game
  const recordedRef = useRef(false);

  // Record stats when the game ends
  useEffect(() => {
    if (state.status.kind === "in_progress") return;
    if (recordedRef.current) return;
    recordedRef.current = true;
    const outcome = humanOutcome(state.status, aiPlayer);
    if (outcome) {
      const updated = recordResult(outcome);
      setAiStats(updated);
    }
  }, [state.status, aiPlayer]);

  // Trigger AI thinking on its turn
  useEffect(() => {
    if (state.status.kind !== "in_progress" || state.toMove !== aiPlayer) {
      return;
    }

    const client = clientRef.current!;
    const currentGameId = gameIdRef.current;
    let cancelled = false;

    setThinking(true);

    const serialized = serialize(state);
    const ply = state.history.length;
    const historyKeys = serialized.history.map((cell) => cellKey(cell));

    client
      .think({
        gameId: currentGameId,
        ply,
        state: serialized,
        difficulty,
      })
      .then((result) => {
        if (cancelled) return;
        setThinking(false);
        if (result.gameId !== currentGameId || result.ply !== ply) return;
        setSlice((prev) => {
          if (
            gameIdRef.current !== currentGameId ||
            prev.state.status.kind !== "in_progress" ||
            prev.state.toMove !== aiPlayer ||
            prev.state.history.length !== historyKeys.length ||
            prev.state.history.some(
              (cell, index) => cellKey(cell) !== historyKeys[index],
            )
          )
            return prev;
          const next = applyMove(prev.state, result.move);
          return {
            state: next,
            lastMove: result.move,
            lastStats: result.stats,
            lastReason: result.reason,
          };
        });
      })
      .catch(() => {
        if (cancelled) return;
        setThinking(false);
      });

    return () => {
      cancelled = true;
      client.cancel();
    };
  }, [state, difficulty, aiPlayer]);

  const play = useCallback(
    (cell: Axial) => {
      if (state.status.kind !== "in_progress") return;
      if (state.toMove === aiPlayer) return;
      const legalKeys = new Set(getLegalMoves(state).map((c) => cellKey(c)));
      if (!legalKeys.has(cellKey(cell))) return;
      const next = applyMove(state, cell);
      setSlice({ state: next, lastMove: cell });
    },
    [state, aiPlayer],
  );

  const restart = useCallback(() => {
    clientRef.current?.cancel();
    gameIdRef.current++;
    recordedRef.current = false;
    setThinking(false);
    setSlice({ state: createGame() });
  }, []);

  return {
    state,
    lastMove: slice.lastMove,
    play,
    restart,
    thinking,
    aiPlayer,
    lastStats: slice.lastStats,
    lastReason: slice.lastReason,
    aiStats,
  };
}
