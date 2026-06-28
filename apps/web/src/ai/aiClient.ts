import type { SerializedState } from "@yavalath/engine";
import type { Difficulty } from "@yavalath/ai";
import type { ThinkRequest, ThinkResult, CancelRequest } from "./protocol";

export interface WorkerLike {
  postMessage(msg: unknown): void;
  onmessage: ((event: MessageEvent) => void) | null;
  terminate(): void;
}

export interface AiClient {
  think(req: {
    gameId: number;
    ply: number;
    state: SerializedState;
    difficulty: Difficulty;
  }): Promise<ThinkResult>;
  cancel(): void;
  terminate(): void;
}

export function createAiClient(workerFactory?: () => WorkerLike): AiClient {
  const worker: WorkerLike = workerFactory
    ? workerFactory()
    : (new Worker(new URL("./worker.ts", import.meta.url), {
        type: "module",
      }) as WorkerLike);

  let latestRequestId = 0;
  let pendingResolve: ((result: ThinkResult) => void) | null = null;
  let pendingReject: ((reason: unknown) => void) | null = null;

  worker.onmessage = (event: MessageEvent) => {
    const msg = event.data as ThinkResult;
    if (msg.type === "result" && msg.requestId === latestRequestId) {
      if (pendingResolve) {
        const resolve = pendingResolve;
        pendingResolve = null;
        pendingReject = null;
        resolve(msg);
      }
    }
    // Stale results (requestId mismatch) are silently dropped
  };

  return {
    think(req) {
      // Supersede any in-flight think
      if (pendingReject) {
        const reject = pendingReject;
        pendingResolve = null;
        pendingReject = null;
        reject(new Error("superseded"));
      }

      const requestId = ++latestRequestId;
      const message: ThinkRequest = {
        type: "think",
        requestId,
        gameId: req.gameId,
        ply: req.ply,
        state: req.state,
        difficulty: req.difficulty,
      };
      worker.postMessage(message);

      return new Promise<ThinkResult>((resolve, reject) => {
        pendingResolve = resolve;
        pendingReject = reject;
      });
    },

    cancel() {
      const cancelMsg: CancelRequest = {
        type: "cancel",
        requestId: latestRequestId,
      };
      worker.postMessage(cancelMsg);
      if (pendingReject) {
        const reject = pendingReject;
        pendingResolve = null;
        pendingReject = null;
        reject(new Error("cancelled"));
      }
    },

    terminate() {
      worker.terminate();
    },
  };
}
