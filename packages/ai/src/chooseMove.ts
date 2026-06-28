import type { Axial, GameState, Player } from "@yavalath/engine";
import type { DifficultyConfig } from "./difficulty";
import { DIFFICULTIES } from "./difficulty";
import type { Difficulty } from "./difficulty";
import { search } from "./search";
import type { SearchStats } from "./search";
import { SearchBoard } from "./searchBoard";
import type { Verdict } from "./searchBoard";

export interface ChooseDeps {
  now?: () => number;
  random?: () => number;
  signal?: { aborted: boolean };
  /** Override the difficulty's timeBudgetMs (useful for tests). */
  timeBudgetMs?: number;
  /** Override the difficulty's maxDepth (useful for deterministic tests). */
  maxDepth?: number;
}

export interface MoveChoice {
  move: Axial;
  stats: SearchStats;
  reason: "win" | "block" | "search" | "blunder" | "forced";
}

/** Returns true if, after we play `move`, the opponent has an immediate winning reply. */
function opponentCanWinAfter(
  board: SearchBoard,
  move: number,
  player: Player,
): boolean {
  const opp = (1 - player) as Player;
  board.apply(move, player);
  const oppMoves = board.legalMoves();
  let oppCanWin = false;
  for (const om of oppMoves) {
    const v = board.apply(om, opp);
    board.undo();
    if (v === "win") {
      oppCanWin = true;
      break;
    }
  }
  board.undo();
  return oppCanWin;
}

export function chooseMove(
  state: GameState,
  difficulty: Difficulty,
  deps?: ChooseDeps,
): MoveChoice {
  if (state.status.kind !== "in_progress") {
    throw new Error("chooseMove called on a terminal position");
  }

  const config: DifficultyConfig = DIFFICULTIES[difficulty];
  const randomFn = deps?.random ?? Math.random;
  const nowFn = deps?.now ?? Date.now;
  const timeBudgetMs = deps?.timeBudgetMs ?? config.timeBudgetMs;
  const maxDepth = deps?.maxDepth ?? config.maxDepth;
  const signal = deps?.signal;

  const board = SearchBoard.fromState(state);
  const toMove = (state.history.length % 2) as Player;
  const legalMoves = board.legalMoves();

  const emptyStats: SearchStats = { depthReached: 0, nodes: 0, elapsedMs: 0 };

  if (legalMoves.length === 0) {
    throw new Error("chooseMove called on a terminal position");
  }

  // --- Step 1: classify all legal moves ---
  const verdicts = new Map<number, Verdict>();
  for (const m of legalMoves) {
    const v = board.apply(m, toMove);
    board.undo();
    verdicts.set(m, v);
  }

  // --- Step 2: take an immediate win ---
  for (const m of legalMoves) {
    if (verdicts.get(m) === "win") {
      return { move: board.indexToAxial(m), stats: emptyStats, reason: "win" };
    }
  }

  // --- Step 3: filter unsafe (self-3) moves ---
  const safeMoves = legalMoves.filter((m) => verdicts.get(m) !== "loss");

  if (safeMoves.length === 0) {
    // All legal moves are self-3 → forced
    const m = legalMoves[0]!;
    return { move: board.indexToAxial(m), stats: emptyStats, reason: "forced" };
  }

  // --- Step 4: guaranteeBlock filter ---
  let candidates = safeMoves;
  let blockWasDecisive = false;

  if (config.guaranteeBlock) {
    const blockSafe = safeMoves.filter(
      (m) => !opponentCanWinAfter(board, m, toMove),
    );
    if (blockSafe.length > 0) {
      if (blockSafe.length < safeMoves.length) {
        blockWasDecisive = true;
      }
      candidates = blockSafe;
    }
    // If blockSafe is empty (all safe moves still leave opp a win) → keep candidates = safeMoves
  }

  // --- Step 5: blunder ---
  if (randomFn() < config.blunderRate) {
    const idx = Math.floor(randomFn() * candidates.length);
    const m = candidates[idx] ?? candidates[0]!;
    const reason = blockWasDecisive ? "block" : "blunder";
    return { move: board.indexToAxial(m), stats: emptyStats, reason };
  }

  // --- Step 6: search ---
  const result = search(board, toMove, {
    maxDepth,
    timeBudgetMs,
    useTT: config.useTT,
    now: nowFn,
    signal,
    rootMoves: candidates,
  });

  const candidateSet = new Set(candidates);
  const chosenIndex = candidateSet.has(result.moveIndex)
    ? result.moveIndex
    : (candidates[0] ?? legalMoves[0]!);

  const reason = blockWasDecisive ? "block" : "search";
  return { move: board.indexToAxial(chosenIndex), stats: result.stats, reason };
}
