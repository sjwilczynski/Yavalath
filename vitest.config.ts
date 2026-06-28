import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    include: [
      "packages/**/src/**/*.test.ts",
      "apps/**/src/**/*.test.{ts,tsx}",
    ],
    setupFiles: ["./apps/web/src/test-setup.ts"],
    environmentMatchGlobs: [["apps/web/**", "jsdom"]],
  },
});
