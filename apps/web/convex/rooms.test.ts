import { convexTest } from "convex-test";
import { describe, expect, it } from "vitest";
import { api } from "./_generated/api";
import type { SerializedMatch } from "./matchSerialization";
import schema from "./schema";

const modules = {
  "./_generated/api.js": () => import("./_generated/api"),
  "./_generated/server.js": () => import("./_generated/server"),
  "./rooms.ts": () => import("./rooms"),
  "./crons.ts": () => import("./crons"),
};

function roomArgs(roomCode: string, guestId: string) {
  return { roomCode, guestId };
}

async function createJoinedRoom() {
  const t = convexTest(schema, modules);
  const created = await t.mutation(api.rooms.createRoom, { guestId: "alice" });
  await t.mutation(api.rooms.joinRoom, roomArgs(created.roomCode, "bob"));
  return { t, roomCode: created.roomCode };
}

async function playTerminalLoss(roomCode: string, t: ReturnType<typeof convexTest>) {
  await t.mutation(api.rooms.makeMove, {
    ...roomArgs(roomCode, "alice"),
    move: { q: 0, r: 0 },
    expectedPly: 0,
  });
  await t.mutation(api.rooms.makeMove, {
    ...roomArgs(roomCode, "bob"),
    move: { q: 0, r: 1 },
    expectedPly: 1,
  });
  await t.mutation(api.rooms.makeMove, {
    ...roomArgs(roomCode, "alice"),
    move: { q: 1, r: 0 },
    expectedPly: 2,
  });
  await t.mutation(api.rooms.makeMove, {
    ...roomArgs(roomCode, "bob"),
    move: { q: -1, r: -1 },
    expectedPly: 3,
  });
  return await t.mutation(api.rooms.makeMove, {
    ...roomArgs(roomCode, "alice"),
    move: { q: 2, r: 0 },
    expectedPly: 4,
  });
}

describe("Convex rooms", () => {
  it("creates, joins, rejects out-of-turn moves, and treats double-submit as idempotent", async () => {
    const { t, roomCode } = await createJoinedRoom();

    await expect(
      t.mutation(api.rooms.makeMove, {
        ...roomArgs(roomCode, "bob"),
        move: { q: 0, r: 0 },
        expectedPly: 0,
      }),
    ).rejects.toMatchObject({ data: { error: "out_of_turn", kind: "move_error" } });

    const first = (await t.mutation(api.rooms.makeMove, {
      ...roomArgs(roomCode, "alice"),
      move: { q: 0, r: 0 },
      expectedPly: 0,
    })) as SerializedMatch;
    expect(first.ply).toBe(1);

    const replay = (await t.mutation(api.rooms.makeMove, {
      ...roomArgs(roomCode, "alice"),
      move: { q: 0, r: 0 },
      expectedPly: 0,
    })) as SerializedMatch;
    expect(replay.ply).toBe(1);
    expect(replay.moves).toHaveLength(1);

    const state = (await t.query(api.rooms.roomState, { roomCode })) as SerializedMatch | null;
    expect(state?.ply).toBe(1);
    expect(state?.moves).toHaveLength(1);
  });

  it("writes terminal match history and rematches with colours swapped", async () => {
    const { t, roomCode } = await createJoinedRoom();

    const finished = (await playTerminalLoss(roomCode, t)) as SerializedMatch;
    expect(finished.result).toEqual({ kind: "loss", loserSeat: "a", winnerSeat: "b" });

    const aliceHistory = await t.query(api.rooms.myHistory, { guestId: "alice" });
    const bobHistory = await t.query(api.rooms.myHistory, { guestId: "bob" });
    expect(aliceHistory).toMatchObject([{ roomCode, result: "loss", opponentId: "guest:bob" }]);
    expect(bobHistory).toMatchObject([{ roomCode, result: "win", opponentId: "guest:alice" }]);

    const next = (await t.mutation(api.rooms.rematch, roomArgs(roomCode, "bob"))) as SerializedMatch;
    expect(next.ply).toBe(0);
    expect(next.seats.a).toMatchObject({ player: 1, userId: "guest:alice" });
    expect(next.seats.b).toMatchObject({ player: 0, userId: "guest:bob" });
    expect(next.game.toMove).toBe(0);
  });
});
