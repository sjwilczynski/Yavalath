// @vitest-environment jsdom
import { renderHook, act, waitFor } from "@testing-library/react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { applyMove, createGame, getLegalMoves } from "@yavalath/engine";
import { useVsAiGame } from "./useVsAiGame";
import type { AiClient } from "../ai/aiClient";
import type { ThinkResult } from "../ai/protocol";
import type { Difficulty } from "@yavalath/ai";

beforeEach(() => {
  localStorage.clear();
});

function makeResult(
  move: { q: number; r: number },
  overrides?: Partial<Pick<ThinkResult, "gameId" | "ply" | "requestId">>,
): ThinkResult {
  return {
    type: "result",
    requestId: overrides?.requestId ?? 1,
    gameId: overrides?.gameId ?? 0,
    ply: overrides?.ply ?? 0,
    move,
    stats: { depthReached: 1, nodes: 1, elapsedMs: 1 },
    reason: "search",
  };
}

function createStubClient(
  thinkImpl: (req: Parameters<AiClient["think"]>[0]) => Promise<ThinkResult>,
  echoRequest = true,
): AiClient {
  return {
    think: vi.fn().mockImplementation(
      async (req: Parameters<AiClient["think"]>[0]) => {
        const result = await thinkImpl(req);
        return echoRequest
          ? { ...result, gameId: req.gameId, ply: req.ply }
          : result;
      },
    ),
    cancel: vi.fn(),
    terminate: vi.fn(),
  };
}

function createNoopClient(): AiClient {
  return {
    think: vi.fn().mockReturnValue(new Promise(() => {})), // never resolves
    cancel: vi.fn(),
    terminate: vi.fn(),
  };
}

/** First legal move for player 1 after player 0 plays at (0,0). */
function firstAiMove() {
  const g = applyMove(createGame(), { q: 0, r: 0 });
  return getLegalMoves(g)[0]!;
}

describe("useVsAiGame", () => {
  it("AI move is applied on AI turn and turn returns to human", async () => {
    const aiMove = firstAiMove();
    const client = createStubClient(() => Promise.resolve(makeResult(aiMove)));

    const { result } = renderHook(() =>
      useVsAiGame("casual", { createClient: () => client }),
    );

    // Human's turn initially
    expect(result.current.state.toMove).toBe(0);
    expect(result.current.thinking).toBe(false);

    // Human plays
    act(() => {
      result.current.play({ q: 0, r: 0 });
    });

    // Wait for AI to resolve and apply its move → back to human's turn
    await waitFor(() => {
      expect(result.current.state.toMove).toBe(0);
    });

    expect(result.current.thinking).toBe(false);
    expect(result.current.lastMove).toEqual(aiMove);
    expect(result.current.state.history).toHaveLength(2);
  });

  it("thinking is true while AI is deciding and false after", async () => {
    let resolveThink!: (result: ThinkResult) => void;
    const pendingPromise = new Promise<ThinkResult>((resolve) => {
      resolveThink = resolve;
    });

    const client = createStubClient(() => pendingPromise);

    const { result } = renderHook(() =>
      useVsAiGame("casual", { createClient: () => client }),
    );

    act(() => {
      result.current.play({ q: 0, r: 0 });
    });

    // thinking should be true while the promise is pending
    await waitFor(() => {
      expect(result.current.thinking).toBe(true);
    });

    // Resolve the AI think
    await act(async () => {
      resolveThink(makeResult(firstAiMove()));
    });

    expect(result.current.thinking).toBe(false);
  });

  it("changing difficulty mid-think cancels and stale result is ignored", async () => {
    let resolveStale!: (result: ThinkResult) => void;
    const stalePromise = new Promise<ThinkResult>((resolve) => {
      resolveStale = resolve;
    });

    const staleMove = { q: 0, r: 2 };
    const freshMove = { q: 1, r: -1 };

    const client: AiClient = {
      think: vi
        .fn()
        .mockReturnValueOnce(stalePromise) // first think (casual)
        .mockImplementation((req: Parameters<AiClient["think"]>[0]) =>
          Promise.resolve(
            makeResult(freshMove, { gameId: req.gameId, ply: req.ply }),
          ),
        ), // second think (expert)
      cancel: vi.fn(),
      terminate: vi.fn(),
    };

    const { result, rerender } = renderHook(
      ({ difficulty }: { difficulty: Difficulty }) =>
        useVsAiGame(difficulty, { createClient: () => client }),
      { initialProps: { difficulty: "casual" as Difficulty } },
    );

    // Human plays → AI's turn
    act(() => {
      result.current.play({ q: 0, r: 0 });
    });

    // AI is thinking with casual
    await waitFor(() => {
      expect(result.current.thinking).toBe(true);
    });

    // Change difficulty while AI is thinking
    rerender({ difficulty: "expert" });

    // cancel() must have been called
    expect((client.cancel as ReturnType<typeof vi.fn>).mock.calls.length).toBeGreaterThan(0);

    // Wait for the new think (expert) to resolve
    await waitFor(() => {
      expect(result.current.thinking).toBe(false);
    });

    // Now resolve the stale promise — should be ignored
    await act(async () => {
      resolveStale(makeResult(staleMove));
    });

    // The applied move should NOT be staleMove
    expect(result.current.lastMove).toEqual(freshMove);
  });

  it("ignores an AI result from the previous game after restart", async () => {
    const resolvers: Array<(result: ThinkResult) => void> = [];
    const client = createStubClient(
      () =>
        new Promise<ThinkResult>((resolve) => {
          resolvers.push(resolve);
        }),
      false,
    );

    const { result } = renderHook(() =>
      useVsAiGame("casual", { aiPlayer: 0, createClient: () => client }),
    );

    await waitFor(() => {
      expect(client.think).toHaveBeenCalledTimes(1);
    });

    act(() => {
      result.current.restart();
    });

    await waitFor(() => {
      expect(client.think).toHaveBeenCalledTimes(2);
    });

    const staleMove = getLegalMoves(createGame())[0]!;
    await act(async () => {
      resolvers[1]!(
        makeResult(staleMove, { gameId: 0, ply: 0, requestId: 2 }),
      );
    });

    await waitFor(() => {
      expect(result.current.thinking).toBe(false);
    });
    expect(result.current.state.history).toHaveLength(0);
    expect(result.current.lastMove).toBeUndefined();
  });

  it("stats increment on human win (AI 3-in-a-row)", async () => {
    // AI plays (0,1), (1,1), (2,1) → AI makes 3-in-a-row → AI loses → human wins
    const aiSequence = [
      { q: 0, r: 1 },
      { q: 1, r: 1 },
      { q: 2, r: 1 },
    ];
    let plyCount = 0;
    const client = createStubClient(() =>
      Promise.resolve(makeResult(aiSequence[plyCount++ % aiSequence.length]!)),
    );

    const { result } = renderHook(() =>
      useVsAiGame("casual", { createClient: () => client }),
    );

    // Human plays at far cells: (4,0), (-4,4), (4,-4)
    // Turn order: P0 (human), P1 (AI), P0, P1, P0, P1 → AI's 3rd move makes 3-in-a-row
    act(() => {
      result.current.play({ q: 4, r: 0 }); // human turn 1
    });
    await waitFor(() => expect(result.current.state.toMove).toBe(0));

    act(() => {
      result.current.play({ q: -4, r: 4 }); // human turn 2
    });
    await waitFor(() => expect(result.current.state.toMove).toBe(0));

    act(() => {
      result.current.play({ q: 4, r: -4 }); // human turn 3
    });

    // AI's 3rd move (2,1) completes its 3-in-a-row → AI loses → human wins
    await waitFor(() => {
      expect(result.current.state.status.kind).not.toBe("in_progress");
    });

    await waitFor(() => {
      expect(result.current.aiStats.wins).toBe(1);
      expect(result.current.aiStats.losses).toBe(0);
    });
  });

  it("stats increment on human loss (human 3-in-a-row)", async () => {
    // Human plays (0,0), (1,0), (2,0) → human makes 3-in-a-row → human loses
    // AI plays at far cells that don't interfere
    const aiSequence = [
      { q: 4, r: -4 },
      { q: -4, r: 4 },
    ];
    let plyCount = 0;
    const client = createStubClient(() =>
      Promise.resolve(makeResult(aiSequence[plyCount++ % aiSequence.length]!)),
    );

    const { result } = renderHook(() =>
      useVsAiGame("casual", { createClient: () => client }),
    );

    act(() => {
      result.current.play({ q: 0, r: 0 }); // human P0 ply 1
    });
    await waitFor(() => expect(result.current.state.toMove).toBe(0));

    act(() => {
      result.current.play({ q: 1, r: 0 }); // human P0 ply 2
    });
    await waitFor(() => expect(result.current.state.toMove).toBe(0));

    act(() => {
      result.current.play({ q: 2, r: 0 }); // human P0 ply 3 → 3-in-a-row → loss
    });

    await waitFor(() => {
      expect(result.current.state.status.kind).not.toBe("in_progress");
    });

    await waitFor(() => {
      expect(result.current.aiStats.losses).toBe(1);
      expect(result.current.aiStats.wins).toBe(0);
    });
  });

  it("corrupt stats in localStorage reset to zero on mount", () => {
    localStorage.setItem("yavalath:aistats:v1", "{bad json!!}");
    const client = createNoopClient();
    const { result } = renderHook(() =>
      useVsAiGame("casual", { createClient: () => client }),
    );
    expect(result.current.aiStats).toEqual({ wins: 0, losses: 0, draws: 0 });
  });

  it("corrupt stats reset and increment correctly after a game ends", async () => {
    localStorage.setItem("yavalath:aistats:v1", '{"wins":"bad","losses":0,"draws":0}');

    const aiSequence = [
      { q: 4, r: -4 },
      { q: -4, r: 4 },
    ];
    let plyCount = 0;
    const client = createStubClient(() =>
      Promise.resolve(makeResult(aiSequence[plyCount++ % aiSequence.length]!)),
    );

    const { result } = renderHook(() =>
      useVsAiGame("casual", { createClient: () => client }),
    );

    // Corrupt stats → reset to zero
    expect(result.current.aiStats).toEqual({ wins: 0, losses: 0, draws: 0 });

    // Drive human to lose
    act(() => {
      result.current.play({ q: 0, r: 0 });
    });
    await waitFor(() => expect(result.current.state.toMove).toBe(0));

    act(() => {
      result.current.play({ q: 1, r: 0 });
    });
    await waitFor(() => expect(result.current.state.toMove).toBe(0));

    act(() => {
      result.current.play({ q: 2, r: 0 });
    });

    await waitFor(() => {
      expect(result.current.aiStats.losses).toBe(1);
    });
  });
});
