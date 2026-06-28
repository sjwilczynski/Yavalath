import type { Player } from "@yavalath/engine";
import type { SearchBoard } from "./searchBoard";

// Weights for windows of 4 by how many of a player's stones are in it (unblocked by opp)
const WINDOW_WEIGHTS = [0, 1, 8, 40] as const;

/**
 * Heuristic evaluation of a non-terminal position.
 * Returns a score from `toMove`'s perspective: positive = good for toMove.
 * Satisfies sign-symmetry: evaluate(board, 0) === -evaluate(board, 1).
 */
export function evaluate(board: SearchBoard, toMove: Player): number {
  const opp = (1 - toMove) as Player;

  let toMoveScore = 0;
  let oppScore = 0;

  board.forEachLine((line) => {
    // Extract all windows of length 4 from this line
    const len = line.length;
    for (let start = 0; start + 3 < len; start++) {
      let toMoveCount = 0;
      let oppCount = 0;
      for (let k = 0; k < 4; k++) {
        const idx = line[start + k];
        if (idx === undefined) continue;
        const p = board.getPlayerAt(idx);
        if (p === toMove) toMoveCount++;
        else if (p === opp) oppCount++;
      }
      // Only score unblocked windows
      if (oppCount === 0 && toMoveCount > 0) {
        toMoveScore += WINDOW_WEIGHTS[toMoveCount] ?? 0;
      }
      if (toMoveCount === 0 && oppCount > 0) {
        oppScore += WINDOW_WEIGHTS[oppCount] ?? 0;
      }
    }
  });

  return toMoveScore - oppScore;
}
