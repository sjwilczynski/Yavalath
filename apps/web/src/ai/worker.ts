import { deserialize } from "@yavalath/engine";
import { chooseMove } from "@yavalath/ai";
import type { ThinkRequest, ThinkResult, CancelRequest } from "./protocol";

let pendingSignal: { aborted: boolean } | null = null;

self.onmessage = (event: MessageEvent<ThinkRequest | CancelRequest>) => {
  const msg = event.data;

  if (msg.type === "cancel") {
    if (pendingSignal) pendingSignal.aborted = true;
    return;
  }

  if (msg.type === "think") {
    const signal = { aborted: false };
    pendingSignal = signal;
    try {
      const state = deserialize(msg.state);
      const choice = chooseMove(state, msg.difficulty, { signal });
      if (!signal.aborted) {
        const result: ThinkResult = {
          type: "result",
          requestId: msg.requestId,
          gameId: msg.gameId,
          ply: msg.ply,
          move: choice.move,
          stats: choice.stats,
          reason: choice.reason,
        };
        self.postMessage(result);
      }
    } finally {
      pendingSignal = null;
    }
  }
};
