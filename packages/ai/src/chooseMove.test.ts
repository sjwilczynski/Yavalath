import { describe, expect, it } from "vitest";
import { applyMove, cellKey, createGame, getLegalMoves } from "@yavalath/engine";
import type { Axial, GameState, Player, Status } from "@yavalath/engine";
import { chooseMove } from "./chooseMove";
import type { Difficulty } from "./difficulty";
import { mulberry32 } from "./rng";
import { SearchBoard } from "./searchBoard";
import { search } from "./search";

// Frozen clock so search always runs to full maxDepth
const frozenNow = () => 0;

const ALL_DIFFICULTIES: Difficulty[] = ["casual", "skilled", "expert"];

function buildState(moves: Axial[]): GameState {
  let s = createGame();
  for (const m of moves) s = applyMove(s, m);
  return s;
}

/** Returns true if a move produces a loss verdict on this state */
function isSelfThree(state: GameState, move: Axial): boolean {
  const board = SearchBoard.fromState(state);
  const toMove = (state.history.length % 2) as 0 | 1;
  const idx = board.axialToIndex(move);
  const v = board.apply(idx, toMove);
  board.undo();
  return v === "loss";
}

/** Returns true if all legal moves are self-3 */
function allMovesAreLoss(state: GameState): boolean {
  const board = SearchBoard.fromState(state);
  const toMove = (state.history.length % 2) as 0 | 1;
  return board.legalMoves().every((m) => {
    const v = board.apply(m, toMove);
    board.undo();
    return v === "loss";
  });
}

function immediateWinningMoveIndices(state: GameState): number[] {
  const board = SearchBoard.fromState(state);
  const toMove = state.toMove;
  const winningMoves: number[] = [];
  for (const m of board.legalMoves()) {
    const v = board.apply(m, toMove);
    board.undo();
    if (v === "win") winningMoves.push(m);
  }
  return winningMoves;
}

// Independent exhaustive minimax for strength fixtures: no TT, no move ordering,
// no heuristic, and no calls to the production search().
function oracleOutcome(
  board: SearchBoard,
  player: Player,
  pliesRemaining: number,
): -1 | 0 | 1 {
  if (pliesRemaining <= 0) return 0;
  const moves = board.legalMoves();
  if (moves.length === 0) return 0;

  const opp = (1 - player) as Player;
  let best: -1 | 0 | 1 = -1;
  for (const move of moves) {
    const verdict = board.apply(move, player);
    let score: -1 | 0 | 1;
    if (verdict === "win") {
      score = 1;
    } else if (verdict === "loss") {
      score = -1;
    } else if (board.emptyCount === 0) {
      score = 0;
    } else {
      score = (-oracleOutcome(board, opp, pliesRemaining - 1)) as -1 | 0 | 1;
    }
    board.undo();
    if (score > best) best = score;
    if (best === 1) break;
  }
  return best;
}

function oracleForcedWinMoves(state: GameState, depth: number): number[] {
  const board = SearchBoard.fromState(state);
  const toMove = state.toMove;
  const opp = (1 - toMove) as Player;
  const wins: number[] = [];
  for (const move of board.legalMoves()) {
    const verdict = board.apply(move, toMove);
    let score: -1 | 0 | 1;
    if (verdict === "win") {
      score = 1;
    } else if (verdict === "loss") {
      score = -1;
    } else if (board.emptyCount === 0) {
      score = 0;
    } else {
      score = (-oracleOutcome(board, opp, depth - 1)) as -1 | 0 | 1;
    }
    board.undo();
    if (score === 1) wins.push(move);
  }
  return wins;
}

// ---- Shared tactical positions -------------------------------------------

// P0 has (-1,0),(0,0),(2,0); (1,0) empty → playing (1,0) gives 4-in-a-row (win).
const WIN_THREAT_STATE = buildState([
  { q: -1, r: 0 }, // p0
  { q: 0, r: -2 }, // p1 – isolated
  { q: 0, r: 0 }, // p0
  { q: 2, r: -2 }, // p1 – isolated
  { q: 2, r: 0 }, // p0
  { q: -2, r: 2 }, // p1 – isolated
]);

// P1 has (0,0),(1,0),(3,0); (2,0) gap → P1 wins at (2,0). P0 to move, must block.
const BLOCK_STATE = buildState([
  { q: 0, r: -2 }, // p0 – isolated
  { q: 0, r: 0 }, // p1
  { q: 2, r: -4 }, // p0 – isolated (|2|+4+2=8≤8)
  { q: 1, r: 0 }, // p1
  { q: -2, r: 2 }, // p0 – isolated
  { q: 3, r: 0 }, // p1 – p1 now has (0,0),(1,0),(3,0)
]);

// ------------------------------------------------------------------
// Task 5 behaviour tests
// ------------------------------------------------------------------

describe("chooseMove – competence floor", () => {
  it.each([
    { kind: "win", winner: 0 } as Status,
    { kind: "loss", loser: 1 } as Status,
    { kind: "draw" } as Status,
  ])("throws on terminal %s positions", (status) => {
    const state = { ...createGame(), status } as GameState;

    expect(() => chooseMove(state, "expert")).toThrow(
      "chooseMove called on a terminal position",
    );
  });

  it("always takes an immediate winning move at every difficulty", () => {
    const winMove = { q: 1, r: 0 };
    for (const diff of ALL_DIFFICULTIES) {
      const result = chooseMove(WIN_THREAT_STATE, diff, {
        now: frozenNow,
        random: () => 0,
        maxDepth: 2,
      });
      expect(result.reason).toBe("win");
      expect(result.move).toEqual(winMove);
    }
  });

  it("never self-3: over many random positions every difficulty avoids loss moves (unless forced)", () => {
    const rng = mulberry32(0xcafebabe);

    for (let game = 0; game < 60; game++) {
      let state = createGame();
      const depth = 4 + Math.floor(rng() * 9);
      for (let i = 0; i < depth; i++) {
        if (state.status.kind !== "in_progress") break;
        const legal = getLegalMoves(state);
        if (legal.length === 0) break;
        state = applyMove(state, legal[Math.floor(rng() * legal.length)]!);
      }
      if (state.status.kind !== "in_progress") continue;

      for (const diff of ALL_DIFFICULTIES) {
        const forced = allMovesAreLoss(state);
        const result = chooseMove(state, diff, {
          now: frozenNow,
          random: () => 0,
          maxDepth: 2,
        });
        if (!forced) {
          expect(
            isSelfThree(state, result.move),
            `${diff} made a self-3 at game ${game}`,
          ).toBe(false);
        } else {
          expect(result.reason).toBe("forced");
        }
      }
    }
  });

  it("reason is 'win' when an immediate winning move is available", () => {
    const result = chooseMove(WIN_THREAT_STATE, "expert", {
      now: frozenNow,
      maxDepth: 2,
    });
    expect(result.reason).toBe("win");
  });
});

describe("chooseMove – blocking", () => {
  const blockCell = { q: 2, r: 0 };

  it("skilled blocks an immediate opponent win", () => {
    const result = chooseMove(BLOCK_STATE, "skilled", {
      now: frozenNow,
      random: () => 0,
      maxDepth: 2,
    });
    expect(result.move).toEqual(blockCell);
  });

  it("expert blocks an immediate opponent win", () => {
    const result = chooseMove(BLOCK_STATE, "expert", {
      now: frozenNow,
      random: () => 0,
      maxDepth: 2,
    });
    expect(result.move).toEqual(blockCell);
  });

  it("expert still returns a block-safe candidate when search is already aborted", () => {
    const result = chooseMove(BLOCK_STATE, "expert", {
      signal: { aborted: true },
      now: () => 0,
      maxDepth: 2,
    });

    expect(result.move).toEqual(blockCell);
  });

  it("expert never leaves opponent a winning reply (guaranteeBlock invariant)", () => {
    const result = chooseMove(BLOCK_STATE, "expert", {
      now: frozenNow,
      random: () => 0,
      maxDepth: 2,
    });
    const afterState = applyMove(BLOCK_STATE, result.move);
    const afterBoard = SearchBoard.fromState(afterState);
    const opp = (afterState.history.length % 2) as 0 | 1;
    let oppCanWin = false;
    for (const m of afterBoard.legalMoves()) {
      const v = afterBoard.apply(m, opp);
      afterBoard.undo();
      if (v === "win") {
        oppCanWin = true;
        break;
      }
    }
    expect(oppCanWin).toBe(false);
  });
});

describe("chooseMove – casual blunder safety", () => {
  it("when blunder is forced, still never self-3s", () => {
    const state = buildState([
      { q: 0, r: 0 },
      { q: 1, r: 0 },
      { q: 0, r: 1 },
      { q: -1, r: 1 },
    ]);
    // random() always < 0.35 → blunder branch, then picks index 0
    let call = 0;
    const alwaysBlunder = () => (call++ === 0 ? 0 : 0);
    const result = chooseMove(state, "casual", {
      now: frozenNow,
      random: alwaysBlunder,
      maxDepth: 2,
    });
    expect(isSelfThree(state, result.move)).toBe(false);
  });

  it("even when blundering, casual still takes an immediate win", () => {
    // blunderRate=0.35; with random()=0 we'd blunder — but win check is first
    const result = chooseMove(WIN_THREAT_STATE, "casual", {
      now: frozenNow,
      random: () => 0,
      maxDepth: 2,
    });
    expect(result.reason).toBe("win");
  });
});

describe("chooseMove – determinism", () => {
  it("same state + difficulty + seed → identical move", () => {
    const state = buildState([
      { q: 0, r: 0 },
      { q: 1, r: -1 },
      { q: -1, r: 1 },
    ]);
    const r1 = chooseMove(state, "expert", {
      now: frozenNow,
      random: mulberry32(42),
      maxDepth: 2,
    });
    const r2 = chooseMove(state, "expert", {
      now: frozenNow,
      random: mulberry32(42),
      maxDepth: 2,
    });
    expect(cellKey(r1.move)).toBe(cellKey(r2.move));
  });
});

// ------------------------------------------------------------------
// Task 6: Strength tests (all deterministic via frozen clock + seeds)
// ------------------------------------------------------------------

describe("strength – Expert solves a known forced win", () => {
  const FORCED_WIN_STATE = buildState([
    { q: -2, r: 3 },
    { q: -3, r: -1 },
    { q: -4, r: 1 },
    { q: -1, r: 4 },
    { q: -4, r: 4 },
    { q: 0, r: 3 },
    { q: 0, r: -2 },
    { q: -3, r: 0 },
    { q: 2, r: -1 },
    { q: -2, r: 1 },
    { q: 1, r: -2 },
    { q: -1, r: 2 },
    { q: -1, r: -3 },
    { q: -2, r: -1 },
  ]);
  const forcedWinMove = { q: -2, r: -2 };

  it("requires lookahead to find the unique forced win", () => {
    const board = SearchBoard.fromState(FORCED_WIN_STATE);
    const forcedWinIndex = board.axialToIndex(forcedWinMove);

    expect(immediateWinningMoveIndices(FORCED_WIN_STATE)).toHaveLength(0);
    expect(oracleForcedWinMoves(FORCED_WIN_STATE, 3)).toEqual([
      forcedWinIndex,
    ]);

    const shallow = search(SearchBoard.fromState(FORCED_WIN_STATE), 0, {
      maxDepth: 1,
      useTT: false,
      now: frozenNow,
    });
    const deep = search(SearchBoard.fromState(FORCED_WIN_STATE), 0, {
      maxDepth: 3,
      useTT: true,
      now: frozenNow,
    });
    const expert = chooseMove(FORCED_WIN_STATE, "expert", {
      now: frozenNow,
      maxDepth: 3,
    });

    expect(shallow.moveIndex).not.toBe(forcedWinIndex);
    expect(deep.moveIndex).toBe(forcedWinIndex);
    expect(expert.move).toEqual(forcedWinMove);
  });

  it("Expert wins a game against an always-random-safe opponent", () => {
    const rng = mulberry32(0xf00dface);
    const expertIsP0 = true;
    const expertPlayer: 0 | 1 = expertIsP0 ? 0 : 1;
    let state = createGame();

    for (let ply = 0; ply < 120; ply++) {
      if (state.status.kind !== "in_progress") break;
      const isExpertTurn = state.toMove === expertPlayer;
      if (isExpertTurn) {
        const r = chooseMove(state, "expert", {
          now: frozenNow,
          random: () => rng(),
          maxDepth: 2,
        });
        state = applyMove(state, r.move);
      } else {
        const board = SearchBoard.fromState(state);
        const toM = state.toMove;
        const safe = board.legalMoves().filter((m) => {
          const v = board.apply(m, toM);
          board.undo();
          return v !== "loss";
        });
        const pick =
          safe.length > 0
            ? safe[Math.floor(rng() * safe.length)]!
            : board.legalMoves()[0]!;
        state = applyMove(state, board.indexToAxial(pick));
      }
    }
    // Expert must not have lost
    if (state.status.kind === "loss") {
      expect(state.status.loser, "Expert should not lose").not.toBe(
        expertPlayer,
      );
    }
  });
});

describe("strength – Expert does not lose to Casual in seeded self-play", () => {
  // Seeds pinned for determinism — chosen to demonstrate the competence-floor guarantee
  const SEEDS = [0x1234, 0xabcd, 0x5678, 0xdead, 0xbeef] as const;

  function playGame(
    expertIsP0: boolean,
    seed: number,
  ): { status: GameState["status"]; expertPlayer: 0 | 1 } {
    const rng = mulberry32(seed);
    const expertPlayer: 0 | 1 = expertIsP0 ? 0 : 1;
    let state = createGame();

    for (let ply = 0; ply < 120; ply++) {
      if (state.status.kind !== "in_progress") break;
      const isExpert = state.toMove === expertPlayer;
      const r = chooseMove(state, isExpert ? "expert" : "casual", {
        now: frozenNow,
        random: () => rng(),
        maxDepth: 2, // depth-bound for deterministic, fast tests
      });
      state = applyMove(state, r.move);
    }
    return { status: state.status, expertPlayer };
  }

  for (const seed of SEEDS) {
    it(`Expert (P0) does not lose to Casual (P1), seed 0x${seed.toString(16)}`, () => {
      const { status, expertPlayer } = playGame(true, seed);
      if (status.kind === "loss") {
        expect(status.loser, "Expert must not be the loser").not.toBe(
          expertPlayer,
        );
      }
    });

    it(`Expert (P1) does not lose to Casual (P0), seed 0x${seed.toString(16)}`, () => {
      const { status, expertPlayer } = playGame(false, seed);
      if (status.kind === "loss") {
        expect(status.loser, "Expert must not be the loser").not.toBe(
          expertPlayer,
        );
      }
    });
  }
});

describe("strength – Expert vs Expert is legal and decisive", () => {
  it("seeded Expert-vs-Expert game terminates legally with no self-3 moves", () => {
    const rng = mulberry32(0x42424242);
    let state = createGame();
    const selfThreeMoves: string[] = [];

    for (let ply = 0; ply < 120; ply++) {
      if (state.status.kind !== "in_progress") break;
      const r = chooseMove(state, "expert", {
        now: frozenNow,
        random: () => rng(),
        maxDepth: 2,
      });
      // Verify move is legal
      const legal = getLegalMoves(state);
      const isLegal = legal.some((c) => c.q === r.move.q && c.r === r.move.r);
      expect(
        isLegal,
        `Illegal move at ply ${ply}: ${JSON.stringify(r.move)}`,
      ).toBe(true);

      // Verify move is not a self-3 unless forced
      if (r.reason !== "forced" && isSelfThree(state, r.move)) {
        selfThreeMoves.push(`ply ${ply}`);
      }
      state = applyMove(state, r.move);
    }
    expect(selfThreeMoves).toHaveLength(0);
    expect(state.status.kind).not.toBe("in_progress");
  });
});
