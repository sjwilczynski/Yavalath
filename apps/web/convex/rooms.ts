import { ConvexError, v } from "convex/values";
import {
  deserializeMatch,
  historyResultForSeat,
  roomStatus,
  serializeMatch,
  toRoomDto,
} from "./matchSerialization";
import type { RoomStateDto, SerializedMatch } from "./matchSerialization";
import { mutation, query } from "./_generated/server";
import type { Doc } from "./_generated/dataModel";
import type { MutationCtx, QueryCtx } from "./_generated/server";
import { applyMoveCommand, createMatch, generateRoomCode, isValidRoomCode, rematch as createRematch } from "@yavalath/match";
import type { Match, Seat } from "@yavalath/match";

const OPEN_SEAT_USER_ID = "__open__";
const ROOM_CODE_ATTEMPTS = 12;

function normalizeRoomCode(roomCode: string): string {
  return roomCode.trim().toUpperCase();
}

function cryptoRandom(): number {
  const values = new Uint32Array(1);
  globalThis.crypto.getRandomValues(values);
  const value = values[0];
  if (value === undefined) {
    throw new Error("Failed to read crypto random value");
  }
  return value / 0x100000000;
}

function convexError(kind: string, message: string): ConvexError<{ kind: string; message: string }> {
  return new ConvexError({ kind, message });
}

async function userIdFromIdentity(
  ctx: Pick<QueryCtx, "auth"> | Pick<MutationCtx, "auth">,
  guestId: string | undefined,
): Promise<string> {
  const identity = await ctx.auth.getUserIdentity();
  if (identity !== null) return identity.tokenIdentifier;

  const normalizedGuestId = guestId?.trim();
  if (normalizedGuestId !== undefined && normalizedGuestId.length > 0) {
    return `guest:${normalizedGuestId}`;
  }

  throw convexError(
    "missing_identity",
    "Pass guestId when the Convex client is not authenticated.",
  );
}

async function userIdFromOptionalIdentity(
  ctx: Pick<QueryCtx, "auth">,
  guestId: string | undefined,
): Promise<string | null> {
  const identity = await ctx.auth.getUserIdentity();
  if (identity !== null) return identity.tokenIdentifier;

  const normalizedGuestId = guestId?.trim();
  if (normalizedGuestId !== undefined && normalizedGuestId.length > 0) {
    return `guest:${normalizedGuestId}`;
  }

  return null;
}

async function roomByCode(
  ctx: Pick<QueryCtx, "db"> | Pick<MutationCtx, "db">,
  roomCode: string,
): Promise<Doc<"rooms"> | null> {
  return await ctx.db
    .query("rooms")
    .withIndex("by_code", (index) => index.eq("roomCode", roomCode))
    .unique();
}

function decodeRoom(room: Doc<"rooms">): Match {
  return deserializeMatch(room.matchJson as SerializedMatch);
}

function seatForUser(match: Match, userId: string): Seat | null {
  if (match.seats.a.userId === userId) return "a";
  if (match.seats.b.userId === userId) return "b";
  return null;
}

function checkedSeat(match: Match, userId: string, requestedSeat: Seat | undefined): Seat {
  const assignedSeat = seatForUser(match, userId);
  if (assignedSeat === null) {
    throw convexError("not_seated", "Only players seated in this room can move.");
  }
  if (requestedSeat !== undefined && requestedSeat !== assignedSeat) {
    throw convexError("wrong_seat", "Players can only move for their assigned seat.");
  }
  return assignedSeat;
}

function roomStateForUser(match: Match, userId: string | null): RoomStateDto {
  return {
    roomDto: toRoomDto(match, OPEN_SEAT_USER_ID),
    mySeat: userId === null ? null : seatForUser(match, userId),
  };
}

async function writeHistory(ctx: MutationCtx, match: Match): Promise<void> {
  if (match.result === undefined) return;

  await ctx.db.insert("matchHistory", {
    userId: match.seats.a.userId,
    roomCode: match.roomCode,
    result: historyResultForSeat(match.result, "a"),
    opponentId: match.seats.b.userId,
    finishedAt: match.lastMoveAt,
  });
  await ctx.db.insert("matchHistory", {
    userId: match.seats.b.userId,
    roomCode: match.roomCode,
    result: historyResultForSeat(match.result, "b"),
    opponentId: match.seats.a.userId,
    finishedAt: match.lastMoveAt,
  });
}

export const createRoom = mutation({
  args: { guestId: v.optional(v.string()) },
  handler: async (ctx, args): Promise<{ roomCode: string; seat: Seat }> => {
    const userId = await userIdFromIdentity(ctx, args.guestId);
    const now = Date.now();

    for (let attempt = 0; attempt < ROOM_CODE_ATTEMPTS; attempt += 1) {
      const roomCode = generateRoomCode(cryptoRandom);
      const existing = await roomByCode(ctx, roomCode);
      if (existing !== null) continue;

      const match = createMatch({
        id: `${roomCode}:${now}`,
        roomCode,
        seatA: userId,
        seatB: OPEN_SEAT_USER_ID,
        now,
      });
      await ctx.db.insert("rooms", {
        roomCode,
        matchJson: serializeMatch(match),
        status: roomStatus(match),
        createdAt: match.createdAt,
        lastMoveAt: match.lastMoveAt,
      });
      return { roomCode, seat: "a" };
    }

    throw convexError("room_code_collision", "Could not allocate a unique room code.");
  },
});

export const joinRoom = mutation({
  args: { roomCode: v.string(), guestId: v.optional(v.string()) },
  handler: async (ctx, args): Promise<{ roomCode: string; seat: Seat }> => {
    const userId = await userIdFromIdentity(ctx, args.guestId);
    const roomCode = normalizeRoomCode(args.roomCode);
    const room = await roomByCode(ctx, roomCode);
    if (room === null) throw convexError("room_not_found", "Room code not found.");

    const match = decodeRoom(room);
    const existingSeat = seatForUser(match, userId);
    if (existingSeat !== null) return { roomCode, seat: existingSeat };
    if (match.seats.b.userId !== OPEN_SEAT_USER_ID) {
      throw convexError("room_full", "Room already has two players.");
    }

    const now = Date.now();
    const joined: Match = {
      ...match,
      seats: {
        ...match.seats,
        b: { ...match.seats.b, userId },
      },
      lastMoveAt: now,
    };
    await ctx.db.patch(room._id, {
      matchJson: serializeMatch(joined),
      lastMoveAt: joined.lastMoveAt,
    });
    return { roomCode, seat: "b" };
  },
});

export const makeMove = mutation({
  args: {
    roomCode: v.string(),
    guestId: v.optional(v.string()),
    seat: v.optional(v.union(v.literal("a"), v.literal("b"))),
    move: v.object({ q: v.number(), r: v.number() }),
    expectedPly: v.number(),
  },
  handler: async (ctx, args): Promise<RoomStateDto> => {
    const userId = await userIdFromIdentity(ctx, args.guestId);
    const roomCode = normalizeRoomCode(args.roomCode);
    const room = await roomByCode(ctx, roomCode);
    if (room === null) throw convexError("room_not_found", "Room code not found.");

    const match = decodeRoom(room);
    if (match.seats.b.userId === OPEN_SEAT_USER_ID) {
      throw convexError("room_not_ready", "Wait for a second player before moving.");
    }

    const seat = checkedSeat(match, userId, args.seat);
    const applied = applyMoveCommand(
      match,
      { seat, move: args.move, expectedPly: args.expectedPly },
      Date.now(),
    );
    if (!applied.ok) {
      throw new ConvexError({ kind: "move_error", error: applied.error });
    }

    const updated = applied.value;
    const serialized = serializeMatch(updated);
    await ctx.db.patch(room._id, {
      matchJson: serialized,
      status: roomStatus(updated),
      lastMoveAt: updated.lastMoveAt,
    });

    if (match.result === undefined && updated.result !== undefined) {
      await writeHistory(ctx, updated);
    }

    return roomStateForUser(updated, userId);
  },
});

export const rematch = mutation({
  args: { roomCode: v.string(), guestId: v.optional(v.string()) },
  handler: async (ctx, args): Promise<RoomStateDto> => {
    const userId = await userIdFromIdentity(ctx, args.guestId);
    const roomCode = normalizeRoomCode(args.roomCode);
    const room = await roomByCode(ctx, roomCode);
    if (room === null) throw convexError("room_not_found", "Room code not found.");

    const match = decodeRoom(room);
    if (seatForUser(match, userId) === null) {
      throw convexError("not_seated", "Only players seated in this room can rematch.");
    }

    const now = Date.now();
    const next = createRematch(match, { id: `${match.id}:rematch:${now}`, now });
    if (!next.ok) {
      throw convexError("not_finished", "A rematch can only start after the current game finishes.");
    }

    const serialized = serializeMatch(next.value);
    await ctx.db.patch(room._id, {
      matchJson: serialized,
      status: roomStatus(next.value),
      lastMoveAt: next.value.lastMoveAt,
    });
    return roomStateForUser(next.value, userId);
  },
});

export const roomState = query({
  args: { roomCode: v.string(), guestId: v.optional(v.string()) },
  handler: async (ctx, args): Promise<RoomStateDto | null> => {
    const roomCode = normalizeRoomCode(args.roomCode);
    if (!isValidRoomCode(roomCode)) return null;

    const room = await roomByCode(ctx, roomCode);
    if (room === null) return null;
    const match = decodeRoom(room);
    const userId = await userIdFromOptionalIdentity(ctx, args.guestId);
    return roomStateForUser(match, userId);
  },
});

export const myHistory = query({
  args: { guestId: v.optional(v.string()), limit: v.optional(v.number()) },
  handler: async (ctx, args) => {
    const userId = await userIdFromIdentity(ctx, args.guestId);
    const limit = Math.min(Math.max(args.limit ?? 20, 1), 100);
    const rows = await ctx.db
      .query("matchHistory")
      .withIndex("by_user", (index) => index.eq("userId", userId))
      .order("desc")
      .take(limit);
    return rows.map((row) => ({
      roomCode: row.roomCode,
      result: row.result,
      finishedAt: row.finishedAt,
    }));
  },
});

export const associateGuest = mutation({
  args: { guestId: v.string() },
  handler: async (ctx, args): Promise<{ associated: number }> => {
    const identity = await ctx.auth.getUserIdentity();
    if (identity === null) return { associated: 0 };

    // Guest ids are bearer credentials; this migration only proves control of that local secret.
    const guestUserId = `guest:${args.guestId.trim()}`;
    const rows = await ctx.db
      .query("matchHistory")
      .withIndex("by_user", (index) => index.eq("userId", guestUserId))
      .take(100);

    for (const row of rows) {
      await ctx.db.patch(row._id, { userId: identity.tokenIdentifier });
    }

    return { associated: rows.length };
  },
});
