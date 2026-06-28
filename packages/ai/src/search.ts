import type { Player } from "@yavalath/engine";
import { evaluate } from "./evaluate";
import type { SearchBoard } from "./searchBoard";
import {
  TranspositionTable,
  hashPair as computeHashPair,
  SIDE_TO_MOVE_LOCK,
  SIDE_TO_MOVE_KEY,
  zobristKey,
  zobristLock,
} from "./zobrist";

export const MATE = 1_000_000;

export interface SearchOpts {
  maxDepth: number;
  timeBudgetMs?: number;
  useTT: boolean;
  now?: () => number;
  signal?: { aborted: boolean };
  /** Restrict root-level candidates (used by chooseMove for competence floor). */
  rootMoves?: number[];
}

export interface SearchStats {
  depthReached: number;
  nodes: number;
  elapsedMs: number;
}

export interface SearchResult {
  moveIndex: number;
  score: number;
  stats: SearchStats;
}

const ABORT_SEARCH = Symbol("abort-search");
const ABORT_CHECK_INTERVAL = 128;

/** Order moves: TT-best > immediate wins > neutral > self-3 last */
function orderMoves(
  board: SearchBoard,
  player: Player,
  moves: number[],
  ttBest: number | undefined,
): number[] {
  const scores = new Map<number, number>();
  for (const m of moves) {
    if (m === ttBest) {
      scores.set(m, 30);
      continue;
    }
    const v = board.apply(m, player);
    board.undo();
    if (v === "win") {
      scores.set(m, 20);
    } else if (v === "loss") {
      scores.set(m, 0);
    } else {
      scores.set(m, 10);
    }
  }
  return [...moves].sort((a, b) => (scores.get(b) ?? 10) - (scores.get(a) ?? 10));
}


export function search(
  board: SearchBoard,
  toMove: Player,
  opts: SearchOpts,
): SearchResult {
  const nowFn = opts.now ?? Date.now;
  const start = nowFn();
  const timeBudget = opts.timeBudgetMs ?? Infinity;
  const deadline = start + timeBudget;
  const signal = opts.signal;
  const tt = opts.useTT ? new TranspositionTable() : null;

  let totalNodes = 0;
  let depthReached = 0;

  const allLegalMoves = board.legalMoves();
  if (allLegalMoves.length === 0) {
    return {
      moveIndex: -1,
      score: 0,
      stats: { depthReached: 0, nodes: 0, elapsedMs: nowFn() - start },
    };
  }

  const legalSet = new Set(allLegalMoves);
  const requestedRootMoves = opts.rootMoves?.filter((m) => legalSet.has(m));
  const rootMoves =
    requestedRootMoves !== undefined && requestedRootMoves.length > 0
      ? [...new Set(requestedRootMoves)]
      : allLegalMoves;
  const rootMoveSet = new Set(rootMoves);

  // Depth-1 fallback: pick a non-loss root candidate if possible
  const fallback = rootMoves.find((m) => {
    const v = board.apply(m, toMove);
    board.undo();
    return v !== "loss";
  }) ?? rootMoves[0]!;

  let bestMoveIndex = fallback;
  let bestScore = -(MATE * 2);

  if (signal?.aborted) {
    return {
      moveIndex: bestMoveIndex,
      score: bestScore,
      stats: { depthReached: 0, nodes: 0, elapsedMs: nowFn() - start },
    };
  }

  const rootHash = tt ? computeHashPair(board, toMove) : { key: 0, lock: 0 };

  function isExpired(): boolean {
    return signal?.aborted === true || nowFn() >= deadline;
  }

  function checkAbort(): void {
    if (isExpired()) throw ABORT_SEARCH;
  }

  // ---- inner negamax ----
  function negamax(
    player: Player,
    depth: number,
    alpha: number,
    beta: number,
    ply: number,
    h: number,
    lock: number,
  ): number {
    totalNodes++;
    if (totalNodes % ABORT_CHECK_INTERVAL === 0) checkAbort();

    // TT lookup
    if (tt) {
      const entry = tt.get(h, lock);
      if (entry !== undefined && entry.depth >= depth) {
        if (entry.flag === "exact") return entry.score;
        if (entry.flag === "lower") alpha = Math.max(alpha, entry.score);
        if (entry.flag === "upper") beta = Math.min(beta, entry.score);
        if (alpha >= beta) return entry.score;
      }
    }

    if (depth === 0) return evaluate(board, player);

    const moves = board.legalMoves();
    if (moves.length === 0) return 0; // full board = draw

    const ttBest = tt ? tt.get(h, lock)?.bestMoveIndex : undefined;
    const ordered = orderMoves(board, player, moves, ttBest);

    let best = -(MATE * 2);
    let bestMove = ordered[0]!;
    const origAlpha = alpha;
    const opp = (1 - player) as Player;

    for (const move of ordered) {
      const childH = tt
        ? ((h ^ zobristKey(move, player) ^ SIDE_TO_MOVE_KEY) >>> 0)
        : 0;
      const childLock = tt
        ? ((lock ^ zobristLock(move, player) ^ SIDE_TO_MOVE_LOCK) >>> 0)
        : 0;

      const verdict = board.apply(move, player);
      let score: number;
      try {
        if (verdict === "win") {
          score = MATE - ply;
        } else if (verdict === "loss") {
          score = -(MATE - ply);
        } else if (board.emptyCount === 0) {
          score = 0;
        } else {
          score = -negamax(
            opp,
            depth - 1,
            -beta,
            -alpha,
            ply + 1,
            childH,
            childLock,
          );
        }
      } finally {
        board.undo();
      }

      if (score > best) {
        best = score;
        bestMove = move;
      }
      if (score > alpha) alpha = score;
      if (alpha >= beta) break;
    }

    if (tt) {
      const flag: "exact" | "lower" | "upper" =
        best <= origAlpha ? "upper" : best >= beta ? "lower" : "exact";
      tt.set(h, {
        key: h,
        lock,
        depth,
        score: best,
        flag,
        bestMoveIndex: bestMove,
      });
    }

    return best;
  }

  for (let depth = 1; depth <= opts.maxDepth; depth++) {
    if (isExpired()) break;

    const ttBest = tt
      ? tt.get(rootHash.key, rootHash.lock)?.bestMoveIndex
      : undefined;
    const ordered = orderMoves(board, toMove, rootMoves, ttBest);

    let iterBest = -(MATE * 2);
    let iterBestMove: number = ordered[0] ?? bestMoveIndex;
    let iterAlpha = -(MATE * 2);
    const iterBeta = MATE * 2;
    let iterComplete = true;
    const opp = (1 - toMove) as Player;

    for (const move of ordered) {
      if (isExpired()) {
        iterComplete = false;
        break;
      }

      const childH = tt
        ? ((rootHash.key ^ zobristKey(move, toMove) ^ SIDE_TO_MOVE_KEY) >>> 0)
        : 0;
      const childLock = tt
        ? ((rootHash.lock ^ zobristLock(move, toMove) ^ SIDE_TO_MOVE_LOCK) >>>
          0)
        : 0;

      let score: number;
      try {
        const verdict = board.apply(move, toMove);
        try {
          if (verdict === "win") {
            score = MATE;
          } else if (verdict === "loss") {
            score = -MATE;
          } else if (board.emptyCount === 0) {
            score = 0;
          } else {
            score = -negamax(
              opp,
              depth - 1,
              -iterBeta,
              -iterAlpha,
              1,
              childH,
              childLock,
            );
          }
        } finally {
          board.undo();
        }
      } catch (err) {
        if (err === ABORT_SEARCH) {
          iterComplete = false;
          break;
        }
        throw err;
      }

      if (score > iterBest) {
        iterBest = score;
        iterBestMove = move;
      }
      if (score > iterAlpha) iterAlpha = score;
    }

    if (iterComplete) {
      bestMoveIndex = iterBestMove;
      bestScore = iterBest;
      depthReached = depth;
    }

    if (iterComplete && Math.abs(iterBest) >= MATE / 2) break; // found a forced outcome
  }

  // Ensure we always have a root candidate
  if (!rootMoveSet.has(bestMoveIndex)) {
    bestMoveIndex = fallback;
  }

  return {
    moveIndex: bestMoveIndex,
    score: bestScore,
    stats: {
      depthReached,
      nodes: totalNodes,
      elapsedMs: nowFn() - start,
    },
  };
}
