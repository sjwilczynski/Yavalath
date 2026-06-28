import { applyMove, createGame } from "@yavalath/engine";
import type { Axial } from "@yavalath/engine";
import { describe, expect, it } from "vitest";
import {
  applyMoveCommand,
  createMatch,
  deriveResult,
  isAbandoned,
  rematch,
} from "./match";
import type { Match, MoveError, Result, Seat } from "./types";

function newMatch(): Match {
  return createMatch({
    id: "match-1",
    roomCode: "ABCDE",
    seatA: "alice",
    seatB: "bob",
    now: 1000,
  });
}

function expectOk<T, E>(result: Result<T, E>): T {
  expect(result.ok).toBe(true);
  if (!result.ok) throw new Error(`Expected ok, got ${String(result.error)}`);
  return result.value;
}

function expectErr<T>(result: Result<T, MoveError>, error: MoveError): void {
  expect(result).toEqual({ ok: false, error });
}

function play(match: Match, seat: Seat, move: Axial, expectedPly = match.ply): Match {
  return expectOk(applyMoveCommand(match, { seat, move, expectedPly }, 2000 + match.ply));
}

describe("match reducer", () => {
  it("creates a fresh in-progress match with seat A moving first", () => {
    const match = newMatch();

    expect(match.id).toBe("match-1");
    expect(match.roomCode).toBe("ABCDE");
    expect(match.seats.a).toEqual({ seat: "a", player: 0, userId: "alice" });
    expect(match.seats.b).toEqual({ seat: "b", player: 1, userId: "bob" });
    expect(match.ply).toBe(0);
    expect(match.status.kind).toBe("in_progress");
    expect(match.game).toEqual(createGame());
    expect(match.createdAt).toBe(1000);
    expect(match.lastMoveAt).toBe(1000);
  });

  it("rejects out-of-turn moves", () => {
    const result = applyMoveCommand(
      newMatch(),
      { seat: "b", move: { q: 0, r: 0 }, expectedPly: 0 },
      1100,
    );

    expectErr(result, "out_of_turn");
  });

  it("rejects occupied and off-board moves", () => {
    const afterFirst = play(newMatch(), "a", { q: 0, r: 0 });

    expectErr(
      applyMoveCommand(afterFirst, { seat: "b", move: { q: 0, r: 0 }, expectedPly: 1 }, 1200),
      "illegal_move",
    );
    expectErr(
      applyMoveCommand(afterFirst, { seat: "b", move: { q: 5, r: 0 }, expectedPly: 1 }, 1200),
      "illegal_move",
    );
  });

  it("treats an exact double-submit at the old expected ply as idempotent", () => {
    const firstCommand = { seat: "a" as const, move: { q: 0, r: 0 }, expectedPly: 0 };
    const afterFirst = expectOk(applyMoveCommand(newMatch(), firstCommand, 1100));

    const replay = applyMoveCommand(afterFirst, firstCommand, 1200);

    expect(replay).toEqual({ ok: true, value: afterFirst });
    if (replay.ok) {
      expect(replay.value).toBe(afterFirst);
      expect(replay.value.ply).toBe(1);
      expect(replay.value.moves).toHaveLength(1);
    }
  });

  it("rejects a different command at an old expected ply as stale", () => {
    const afterFirst = play(newMatch(), "a", { q: 0, r: 0 });

    const result = applyMoveCommand(
      afterFirst,
      { seat: "a", move: { q: 1, r: 0 }, expectedPly: 0 },
      1200,
    );

    expectErr(result, "stale_ply");
  });

  it("maps a four-in-a-row engine win to the winning seat", () => {
    let match = newMatch();
    match = play(match, "a", { q: 0, r: 0 });
    match = play(match, "b", { q: 0, r: 1 });
    match = play(match, "a", { q: 2, r: 0 });
    match = play(match, "b", { q: -1, r: -1 });
    match = play(match, "a", { q: 3, r: 0 });
    match = play(match, "b", { q: 1, r: -2 });
    match = play(match, "a", { q: 1, r: 0 });

    expect(match.status.kind).toBe("win");
    expect(match.result).toEqual({ kind: "win", winnerSeat: "a" });
    expect(deriveResult(match)).toEqual({ kind: "win", winnerSeat: "a" });
    expectErr(
      applyMoveCommand(match, { seat: "b", move: { q: -2, r: 0 }, expectedPly: match.ply }, 3000),
      "game_finished",
    );
  });

  it("treats an exact replay of the game-ending move as idempotent", () => {
    let match = newMatch();
    match = play(match, "a", { q: 0, r: 0 });
    match = play(match, "b", { q: 0, r: 1 });
    match = play(match, "a", { q: 2, r: 0 });
    match = play(match, "b", { q: -1, r: -1 });
    match = play(match, "a", { q: 3, r: 0 });
    match = play(match, "b", { q: 1, r: -2 });
    const winningCommand = { seat: "a" as const, move: { q: 1, r: 0 }, expectedPly: match.ply };
    const finished = expectOk(applyMoveCommand(match, winningCommand, 3000));

    const replay = applyMoveCommand(finished, winningCommand, 3100);

    expect(replay).toEqual({ ok: true, value: finished });
    if (replay.ok) {
      expect(replay.value).toBe(finished);
      expect(replay.value.ply).toBe(7);
      expect(replay.value.status.kind).toBe("win");
    }
  });

  it("maps an exactly-three engine loss to loser and winner seats", () => {
    let match = newMatch();
    match = play(match, "a", { q: 0, r: 0 });
    match = play(match, "b", { q: 0, r: 1 });
    match = play(match, "a", { q: 1, r: 0 });
    match = play(match, "b", { q: -1, r: -1 });
    match = play(match, "a", { q: 2, r: 0 });

    expect(match.status.kind).toBe("loss");
    expect(match.result).toEqual({ kind: "loss", loserSeat: "a", winnerSeat: "b" });
    expect(deriveResult(match)).toEqual({ kind: "loss", loserSeat: "a", winnerSeat: "b" });
  });

  it("matches the engine state after a sequence of legal commands", () => {
    const moves: readonly Axial[] = [
      { q: 0, r: 0 },
      { q: 1, r: -1 },
      { q: -1, r: 1 },
      { q: 2, r: -1 },
      { q: -2, r: 1 },
      { q: 3, r: -1 },
    ];
    let match = newMatch();
    let engine = createGame();

    for (const move of moves) {
      const seat = match.game.toMove === 0 ? "a" : "b";
      match = play(match, seat, move);
      engine = applyMove(engine, move);
    }

    expect(match.game).toEqual(engine);
    expect(match.status).toEqual(engine.status);
    expect(match.ply).toBe(moves.length);
  });

  it("creates a rematch in the same room with colours swapped", () => {
    let finished = newMatch();
    finished = play(finished, "a", { q: 0, r: 0 });
    finished = play(finished, "b", { q: 0, r: 1 });
    finished = play(finished, "a", { q: 1, r: 0 });
    finished = play(finished, "b", { q: -1, r: -1 });
    finished = play(finished, "a", { q: 2, r: 0 });

    const next = expectOk(rematch(finished, { id: "match-2", now: 5000 }));

    expect(next.id).toBe("match-2");
    expect(next.roomCode).toBe(finished.roomCode);
    expect(next.seats.a).toEqual({ seat: "a", player: 1, userId: "alice" });
    expect(next.seats.b).toEqual({ seat: "b", player: 0, userId: "bob" });
    expect(next.ply).toBe(0);
    expect(next.moves).toEqual([]);
    expect(next.status.kind).toBe("in_progress");
    expect(next.createdAt).toBe(5000);
    expect(next.lastMoveAt).toBe(5000);
    expectErr(
      applyMoveCommand(next, { seat: "a", move: { q: 0, r: 0 }, expectedPly: 0 }, 5100),
      "out_of_turn",
    );
    expectOk(applyMoveCommand(next, { seat: "b", move: { q: 0, r: 0 }, expectedPly: 0 }, 5100));
  });

  it("rejects rematch from an in-progress match", () => {
    expect(rematch(newMatch(), { id: "match-2", now: 5000 })).toEqual({
      ok: false,
      error: "not_finished",
    });
  });

  it("detects abandonment only after the TTL for in-progress matches", () => {
    const match = play(newMatch(), "a", { q: 0, r: 0 });

    expect(isAbandoned(match, match.lastMoveAt + 999, 1000)).toBe(false);
    expect(isAbandoned(match, match.lastMoveAt + 1000, 1000)).toBe(false);
    expect(isAbandoned(match, match.lastMoveAt + 1001, 1000)).toBe(true);

    let finished = match;
    finished = play(finished, "b", { q: 0, r: 1 });
    finished = play(finished, "a", { q: 1, r: 0 });
    finished = play(finished, "b", { q: -1, r: -1 });
    finished = play(finished, "a", { q: 2, r: 0 });
    expect(finished.status.kind).toBe("loss");
    expect(isAbandoned(finished, finished.lastMoveAt + 1001, 1000)).toBe(false);
  });
});
