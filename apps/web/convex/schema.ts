import { defineSchema, defineTable } from "convex/server";
import { v } from "convex/values";

export default defineSchema({
  rooms: defineTable({
    roomCode: v.string(),
    matchJson: v.any(),
    status: v.union(v.literal("in_progress"), v.literal("finished")),
    createdAt: v.number(),
    lastMoveAt: v.number(),
  }).index("by_code", ["roomCode"]),
  matchHistory: defineTable({
    userId: v.string(),
    roomCode: v.string(),
    result: v.union(v.literal("win"), v.literal("loss"), v.literal("draw")),
    opponentId: v.string(),
    finishedAt: v.number(),
  }).index("by_user", ["userId"]),
});
