import { convexTest } from "convex-test";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { api } from "./_generated/api";
import type { RoomStateDto } from "./matchSerialization";
import schema from "./schema";

const modules = {
  "./_generated/api.js": () => import("./_generated/api"),
  "./_generated/server.js": () => import("./_generated/server"),
  "./rooms.ts": () => import("./rooms"),
  "./crons.ts": () => import("./crons"),
};

beforeEach(() => {
  let next = 1;
  vi.stubGlobal("crypto", {
    getRandomValues: (array: Uint32Array) => {
      for (let index = 0; index < array.length; index += 1) {
        array[index] = next;
        next += 1;
      }
      return array;
    },
  });
});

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
    })) as RoomStateDto;
    expect(first.mySeat).toBe("a");
    expect(first.roomDto.ply).toBe(1);
    expect(JSON.stringify(first)).not.toContain("guest:");
    expect(JSON.stringify(first)).not.toContain("userId");

    const replay = (await t.mutation(api.rooms.makeMove, {
      ...roomArgs(roomCode, "alice"),
      move: { q: 0, r: 0 },
      expectedPly: 0,
    })) as RoomStateDto;
    expect(replay.roomDto.ply).toBe(1);
    expect(replay.roomDto.moves).toHaveLength(1);

    const state = (await t.query(api.rooms.roomState, { roomCode })) as RoomStateDto | null;
    expect(state?.roomDto.ply).toBe(1);
    expect(state?.roomDto.moves).toHaveLength(1);
  });

  it("redacts roomState seat user ids while deriving mySeat for the caller", async () => {
    const { t, roomCode } = await createJoinedRoom();

    const aliceState = (await t.query(
      api.rooms.roomState,
      roomArgs(roomCode, "alice"),
    )) as RoomStateDto | null;
    const observerState = (await t.query(api.rooms.roomState, {
      roomCode,
      guestId: "mallory",
    })) as RoomStateDto | null;

    expect(aliceState?.mySeat).toBe("a");
    expect(observerState?.mySeat).toBeNull();
    expect(aliceState?.roomDto.seats).toEqual({
      a: { seat: "a", player: 0, occupied: true },
      b: { seat: "b", player: 1, occupied: true },
    });
    expect(aliceState?.roomDto.ply).toBe(0);
    expect(JSON.stringify(aliceState)).not.toContain("guest:alice");
    expect(JSON.stringify(aliceState)).not.toContain("guest:bob");
    expect(JSON.stringify(aliceState)).not.toContain("userId");
  });

  it("does not let a non-participant move with a guessed or blank guest id", async () => {
    const { t, roomCode } = await createJoinedRoom();

    await expect(
      t.mutation(api.rooms.makeMove, {
        ...roomArgs(roomCode, "mallory"),
        seat: "a",
        move: { q: 0, r: 0 },
        expectedPly: 0,
      }),
    ).rejects.toMatchObject({ data: { kind: "not_seated" } });

    await expect(
      t.mutation(api.rooms.makeMove, {
        roomCode,
        guestId: "",
        seat: "b",
        move: { q: 0, r: 0 },
        expectedPly: 0,
      }),
    ).rejects.toMatchObject({ data: { kind: "missing_identity" } });
  });

  it("writes terminal match history and rematches with colours swapped", async () => {
    const { t, roomCode } = await createJoinedRoom();

    const finished = (await playTerminalLoss(roomCode, t)) as RoomStateDto;
    expect(finished.roomDto.result).toEqual({ kind: "loss", loserSeat: "a", winnerSeat: "b" });
    expect(JSON.stringify(finished)).not.toContain("guest:");
    expect(JSON.stringify(finished)).not.toContain("userId");

    const aliceHistory = await t.query(api.rooms.myHistory, { guestId: "alice" });
    const bobHistory = await t.query(api.rooms.myHistory, { guestId: "bob" });
    expect(aliceHistory).toEqual([{ roomCode, result: "loss", finishedAt: expect.any(Number) }]);
    expect(bobHistory).toEqual([{ roomCode, result: "win", finishedAt: expect.any(Number) }]);
    expect(JSON.stringify(aliceHistory)).not.toContain("guest:");
    expect(JSON.stringify(bobHistory)).not.toContain("guest:");

    const next = (await t.mutation(api.rooms.rematch, roomArgs(roomCode, "bob"))) as RoomStateDto;
    expect(next.mySeat).toBe("b");
    expect(next.roomDto.ply).toBe(0);
    expect(next.roomDto.seats.a).toEqual({ seat: "a", player: 1, occupied: true });
    expect(next.roomDto.seats.b).toEqual({ seat: "b", player: 0, occupied: true });
    expect(next.roomDto.game.toMove).toBe(0);
    expect(JSON.stringify(next)).not.toContain("guest:");
    expect(JSON.stringify(next)).not.toContain("userId");
  });
});
