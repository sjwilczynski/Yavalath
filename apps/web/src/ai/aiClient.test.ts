import { describe, it, expect, vi } from "vitest";
import { createAiClient } from "./aiClient";
import type { WorkerLike } from "./aiClient";
import type { ThinkResult } from "./protocol";

function makeResult(requestId: number): ThinkResult {
  return {
    type: "result",
    requestId,
    gameId: 1,
    ply: 0,
    move: { q: 0, r: 0 },
    stats: { depthReached: 1, nodes: 1, elapsedMs: 1 },
    reason: "search",
  };
}

function createFakeWorker(): WorkerLike & {
  simulateMessage(msg: ThinkResult): void;
} {
  const worker = {
    onmessage: null as ((event: MessageEvent) => void) | null,
    postMessage: vi.fn(),
    terminate: vi.fn(),
    simulateMessage(msg: ThinkResult) {
      worker.onmessage?.(new MessageEvent("message", { data: msg }));
    },
  };
  return worker;
}

describe("aiClient", () => {
  it("resolves think() when the worker returns a result with the latest requestId", async () => {
    const fake = createFakeWorker();
    const client = createAiClient(() => fake);

    const thinkPromise = client.think({
      gameId: 1,
      ply: 0,
      state: {} as never,
      difficulty: "casual",
    });

    // Worker replies with requestId=1
    fake.simulateMessage(makeResult(1));

    const result = await thinkPromise;
    expect(result.requestId).toBe(1);
    expect(result.move).toEqual({ q: 0, r: 0 });
  });

  it("drops a late result for a superseded requestId", async () => {
    const fake = createFakeWorker();
    const client = createAiClient(() => fake);

    // First think — requestId=1
    const first = client.think({
      gameId: 1,
      ply: 0,
      state: {} as never,
      difficulty: "casual",
    });

    let firstRejected = false;
    first.catch(() => {
      firstRejected = true;
    });

    // Second think — requestId=2, supersedes first
    const second = client.think({
      gameId: 1,
      ply: 1,
      state: {} as never,
      difficulty: "casual",
    });

    // Late result for requestId=1 — must be dropped
    fake.simulateMessage(makeResult(1));

    // Result for requestId=2 arrives
    fake.simulateMessage(makeResult(2));

    const result = await second;
    expect(result.requestId).toBe(2);

    // First promise was rejected (superseded), not resolved with stale data
    await Promise.resolve(); // flush microtasks
    expect(firstRejected).toBe(true);
  });

  it("cancel() posts a cancel message and the pending think does not resolve", async () => {
    const fake = createFakeWorker();
    const client = createAiClient(() => fake);

    const thinkPromise = client.think({
      gameId: 1,
      ply: 0,
      state: {} as never,
      difficulty: "casual",
    });

    let settled = false;
    let rejectedWith: unknown = null;
    thinkPromise
      .then(() => {
        settled = true;
      })
      .catch((err: unknown) => {
        settled = true;
        rejectedWith = err;
      });

    client.cancel();

    // Let microtasks flush
    await Promise.resolve();
    await Promise.resolve();

    // The promise should have been rejected (not resolved with data)
    expect(settled).toBe(true);
    expect(rejectedWith).toBeInstanceOf(Error);
    expect((rejectedWith as Error).message).toBe("cancelled");

    // A cancel message was posted
    expect(fake.postMessage).toHaveBeenCalledWith(
      expect.objectContaining({ type: "cancel" }),
    );

    // Any late result from the worker is now ignored
    fake.simulateMessage(makeResult(1));
    // No additional resolution — already rejected
  });
});
