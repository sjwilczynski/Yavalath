import { cronJobs } from "convex/server";
import { v } from "convex/values";
import { isAbandoned } from "@yavalath/match";
import { internal } from "./_generated/api";
import { internalMutation } from "./_generated/server";
import { deserializeMatch } from "./matchSerialization";
import type { SerializedMatch } from "./matchSerialization";

const ABANDONED_ROOM_TTL_MS = 1000 * 60 * 60 * 24;

export const cleanupAbandonedRooms = internalMutation({
  args: { now: v.optional(v.number()) },
  handler: async (ctx, args): Promise<{ deleted: number }> => {
    const now = args.now ?? Date.now();
    const rooms = await ctx.db
      .query("rooms")
      .filter((query) => query.eq(query.field("status"), "in_progress"))
      .collect();

    let deleted = 0;
    for (const room of rooms) {
      const match = deserializeMatch(room.matchJson as SerializedMatch);
      if (isAbandoned(match, now, ABANDONED_ROOM_TTL_MS)) {
        await ctx.db.delete(room._id);
        deleted += 1;
      }
    }

    return { deleted };
  },
});

const crons = cronJobs();
crons.interval(
  "cleanup abandoned Yavalath rooms",
  { minutes: 15 },
  internal.crons.cleanupAbandonedRooms,
  {},
);

export default crons;
