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

  it("reuses an in-memory guest id when localStorage is unavailable", () => {
    const getItem = vi
      .spyOn(Storage.prototype, "getItem")
      .mockImplementation(() => {
        throw new Error("storage unavailable");
      });
    const setItem = vi
      .spyOn(Storage.prototype, "setItem")
      .mockImplementation(() => {
        throw new Error("storage unavailable");
      });

    const first = getGuestId();
    const second = getGuestId();

    expect(first).toBe(second);
    getItem.mockRestore();
    setItem.mockRestore();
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
