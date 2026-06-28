import { useState } from "react";
import { createGame, applyMove, getLegalMoves, cellKey } from "@yavalath/engine";
import type { Axial, GameState } from "@yavalath/engine";
import { saveGame, loadGame, clearGame } from "./persistence";

export interface LocalGame {
  state: GameState;
  lastMove?: Axial;
  play(cell: Axial): void;
  undo(): void;
  restart(): void;
  canUndo: boolean;
}

interface GameSlice {
  state: GameState;
  lastMove?: Axial;
}

function getInitialSlice(): GameSlice {
  const loaded = loadGame();
  if (!loaded) return { state: createGame() };
  const h = loaded.history;
  return {
    state: loaded,
    lastMove: h.length > 0 ? h[h.length - 1] : undefined,
  };
}

export function useLocalGame(): LocalGame {
  const [{ state, lastMove }, setSlice] = useState<GameSlice>(getInitialSlice);

  const play = (cell: Axial) => {
    if (state.status.kind !== "in_progress") return;
    const legalKeys = new Set(getLegalMoves(state).map((c) => cellKey(c)));
    if (!legalKeys.has(cellKey(cell))) return;
    const next = applyMove(state, cell);
    saveGame(next);
    setSlice({ state: next, lastMove: cell });
  };

  const undo = () => {
    if (state.history.length === 0) return;
    const prevHistory = state.history.slice(0, -1);
    let next = createGame(state.ruleset);
    for (const move of prevHistory) {
      next = applyMove(next, move);
    }
    const newLastMove =
      prevHistory.length > 0 ? prevHistory[prevHistory.length - 1] : undefined;
    saveGame(next);
    setSlice({ state: next, lastMove: newLastMove });
  };

  const restart = () => {
    clearGame();
    setSlice({ state: createGame(), lastMove: undefined });
  };

  return {
    state,
    lastMove,
    play,
    undo,
    restart,
    canUndo: state.history.length > 0,
  };
}
