import { describe, it, expect } from "vitest";
import { selectProviderMode } from "./providerMode";

describe("selectProviderMode", () => {
  it("uses guest mode when no online environment exists", () => {
    expect(selectProviderMode({})).toBe("guest");
  });

  it("uses plain Convex when only the Convex URL exists", () => {
    expect(selectProviderMode({ VITE_CONVEX_URL: "https://example.convex.cloud" })).toBe(
      "convex",
    );
  });

  it("uses Clerk plus Convex only when both env vars exist", () => {
    expect(
      selectProviderMode({
        VITE_CONVEX_URL: "https://example.convex.cloud",
        VITE_CLERK_PUBLISHABLE_KEY: "pk_test_123",
      }),
    ).toBe("clerk");
  });

  it("falls back to guest mode instead of throwing when Clerk is configured without Convex", () => {
    expect(selectProviderMode({ VITE_CLERK_PUBLISHABLE_KEY: "pk_test_123" })).toBe(
      "guest",
    );
  });
});
