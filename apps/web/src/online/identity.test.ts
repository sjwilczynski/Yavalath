// @vitest-environment jsdom
import { describe, it, expect, beforeEach, vi } from "vitest";
import { associateGuestOnSignIn, getGuestId } from "./identity";

describe("online identity", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it("persists and reuses a guest id", () => {
    const first = getGuestId();
    const second = getGuestId();

    expect(first).toBe(second);
    expect(localStorage.getItem("yavalath:guestId:v1")).toBe(first);
  });

  it("associates the current guest with a signed-in user through an injected mutation", async () => {
    const associate = vi.fn().mockResolvedValue(undefined);
    const guestId = getGuestId();

    await associateGuestOnSignIn({
      userId: "user_123",
      associate,
    });

    expect(associate).toHaveBeenCalledWith({ guestId, userId: "user_123" });
  });
});
