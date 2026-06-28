import { applyMove, createGame, getLegalMoves, getStatus } from "@yavalath/engine";
import type { Axial, Player, Status } from "@yavalath/engine";
import type { Match, MatchResult, MoveCommand, MoveError, Result, Seat } from "./types";

export interface CreateMatchOptions {
  readonly id: string;
  readonly roomCode: string;
  readonly seatA: string;
  readonly seatB: string;
  readonly now: number;
}

export interface RematchDeps {
  readonly id: string;
  readonly now: number;
}

function otherPlayer(player: Player): Player {
  return player === 0 ? 1 : 0;
}

function sameMove(left: Axial, right: Axial): boolean {
  return left.q === right.q && left.r === right.r;
}

function ok<T, E>(value: T): Result<T, E> {
  return { ok: true, value };
}

function err<T, E>(error: E): Result<T, E> {
  return { ok: false, error };
}

function seatForPlayer(match: Match, player: Player): Seat {
  if (match.seats.a.player === player) return "a";
  if (match.seats.b.player === player) return "b";
  throw new Error(`No seat assigned to player ${player}`);
}

function playerForSeat(match: Match, seat: Seat): Player {
  return match.seats[seat].player;
}

function isLegalMove(match: Match, move: Axial): boolean {
  return getLegalMoves(match.game).some((legalMove) => sameMove(legalMove, move));
}

function resultFromStatus(match: Match, status: Status): MatchResult | undefined {
  if (status.kind === "in_progress") return undefined;
  if (status.kind === "draw") return { kind: "draw" };
  if (status.kind === "win") {
    return { kind: "win", winnerSeat: seatForPlayer(match, status.winner) };
  }
  const loserSeat = seatForPlayer(match, status.loser);
  const winnerSeat = seatForPlayer(match, otherPlayer(status.loser));
  return { kind: "loss", loserSeat, winnerSeat };
}

export function createMatch(opts: CreateMatchOptions): Match {
  const game = createGame();
  return {
    id: opts.id,
    roomCode: opts.roomCode,
    seats: {
      a: { seat: "a", player: 0, userId: opts.seatA },
      b: { seat: "b", player: 1, userId: opts.seatB },
    },
    game,
    ply: 0,
    moves: [],
    status: getStatus(game),
    createdAt: opts.now,
    lastMoveAt: opts.now,
  };
}

export function applyMoveCommand(
  match: Match,
  cmd: MoveCommand,
  now: number,
): Result<Match, MoveError> {
  const recorded = match.moves[cmd.expectedPly];
  const isExactReplay =
    cmd.expectedPly !== match.ply &&
    recorded !== undefined &&
    recorded.seat === cmd.seat &&
    sameMove(recorded.move, cmd.move);
  if (isExactReplay) {
    return ok(match);
  }

  if (match.status.kind !== "in_progress") {
    return err("game_finished");
  }

  if (cmd.expectedPly !== match.ply) {
    return err("stale_ply");
  }

  if (playerForSeat(match, cmd.seat) !== match.game.toMove) {
    return err("out_of_turn");
  }

  if (!isLegalMove(match, cmd.move)) {
    return err("illegal_move");
  }

  const game = applyMove(match.game, cmd.move);
  const status = getStatus(game);
  const updated: Match = {
    ...match,
    game,
    ply: match.ply + 1,
    moves: [...match.moves, { seat: cmd.seat, move: cmd.move, ply: match.ply }],
    status,
    lastMoveAt: now,
  };
  const result = resultFromStatus(updated, status);
  if (result === undefined) return ok(updated);
  return ok({ ...updated, result });
}

export function deriveResult(match: Match): MatchResult {
  const result = resultFromStatus(match, match.status);
  if (result === undefined) {
    throw new Error("Cannot derive a result for an in-progress match");
  }
  return result;
}

export function rematch(
  match: Match,
  deps: RematchDeps,
): Result<Match, "not_finished"> {
  if (match.status.kind === "in_progress") {
    return err("not_finished");
  }
  const game = createGame();
  return ok({
    id: deps.id,
    roomCode: match.roomCode,
    seats: {
      a: {
        seat: "a",
        player: otherPlayer(match.seats.a.player),
        userId: match.seats.a.userId,
      },
      b: {
        seat: "b",
        player: otherPlayer(match.seats.b.player),
        userId: match.seats.b.userId,
      },
    },
    game,
    ply: 0,
    moves: [],
    status: getStatus(game),
    createdAt: deps.now,
    lastMoveAt: deps.now,
  });
}

export function isAbandoned(match: Match, now: number, ttlMs: number): boolean {
  return match.status.kind === "in_progress" && now - match.lastMoveAt > ttlMs;
}
