import { build } from "esbuild";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { describe, expect, it } from "vitest";

const here = dirname(fileURLToPath(import.meta.url));

describe("Convex-runtime compatibility", () => {
  it("bundles the engine for a Node-free ESM target and runs it", async () => {
    const result = await build({
      entryPoints: [join(here, "index.ts")],
      bundle: true,
      format: "esm",
      platform: "neutral", // no Node built-ins available, like Convex's runtime
      write: false,
      logLevel: "silent",
    });

    expect(result.errors).toHaveLength(0);

    const [output] = result.outputFiles;
    expect(output).toBeDefined();
    if (!output) throw new Error("esbuild produced no output");

    const dir = await mkdtemp(join(tmpdir(), "yavalath-engine-"));
    try {
      const outfile = join(dir, "engine.mjs");
      await writeFile(outfile, output.text);
      const mod = await import(pathToFileURL(outfile).href);

      const game = mod.createGame();
      const next = mod.applyMove(game, { q: 0, r: 0 });
      expect(next.board.size).toBe(1);
      expect(next.toMove).toBe(1);
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });
});
