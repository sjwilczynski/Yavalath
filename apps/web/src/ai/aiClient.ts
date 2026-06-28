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
  let latestRequestId = 0;
  let pendingResolve: ((result: ThinkResult) => void) | null = null;
  let pendingReject: ((reason: unknown) => void) | null = null;

  function makeWorker(): WorkerLike {
    return workerFactory
      ? workerFactory()
      : (new Worker(new URL("./worker.ts", import.meta.url), {
          type: "module",
        }) as WorkerLike);
  }

  let worker: WorkerLike = makeWorker();

  function attachMessageHandler(target: WorkerLike): void {
    target.onmessage = (event: MessageEvent) => {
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
  }

  function resetWorker(): void {
    worker.onmessage = null;
    worker.terminate();
    worker = makeWorker();
    attachMessageHandler(worker);
  }

  function rejectPending(message: string): void {
    if (pendingReject) {
      const reject = pendingReject;
      pendingResolve = null;
      pendingReject = null;
      reject(new Error(message));
    }
  }

  attachMessageHandler(worker);

  return {
    think(req) {
      // Supersede any in-flight think
      if (pendingReject) {
        rejectPending("superseded");
        resetWorker();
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
      if (!pendingReject) return;
      const cancelMsg: CancelRequest = {
        type: "cancel",
        requestId: latestRequestId,
      };
      worker.postMessage(cancelMsg);
      rejectPending("cancelled");
      resetWorker();
    },

    terminate() {
      rejectPending("terminated");
      worker.onmessage = null;
      worker.terminate();
    },
  };
}
