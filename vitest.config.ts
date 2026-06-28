import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    include: [
      "packages/**/src/**/*.test.ts",
      "apps/**/src/**/*.test.{ts,tsx}",
      "apps/**/convex/**/*.test.ts",
    ],
    setupFiles: ["./apps/web/src/test-setup.ts"],
    environmentMatchGlobs: [["apps/web/src/**", "jsdom"]],
  },
});
