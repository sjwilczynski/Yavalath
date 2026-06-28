// @vitest-environment jsdom
import { renderHook, act } from "@testing-library/react";
import { describe, it, expect, beforeEach } from "vitest";
import { useLocalGame } from "./useLocalGame";

beforeEach(() => {
  localStorage.clear();
});

describe("useLocalGame", () => {
  it("playing a legal cell advances toMove and sets lastMove", () => {
    const { result } = renderHook(() => useLocalGame());
    expect(result.current.state.toMove).toBe(0);
    expect(result.current.lastMove).toBeUndefined();

    act(() => {
      result.current.play({ q: 0, r: 0 });
    });

    expect(result.current.state.toMove).toBe(1);
    expect(result.current.lastMove).toEqual({ q: 0, r: 0 });
    expect(result.current.state.history).toHaveLength(1);
  });

  it("playing an occupied cell is a no-op", () => {
    const { result } = renderHook(() => useLocalGame());
    act(() => {
      result.current.play({ q: 0, r: 0 }); // P0 places
    });
    expect(result.current.state.history).toHaveLength(1);
    expect(result.current.state.toMove).toBe(1);

    act(() => {
      result.current.play({ q: 0, r: 0 }); // same cell — occupied, no-op
    });
    expect(result.current.state.history).toHaveLength(1); // unchanged
    expect(result.current.state.toMove).toBe(1); // still P1's turn
  });

  it("playing after the game is over is a no-op", () => {
    const { result } = renderHook(() => useLocalGame());
    // P0 gets 3-in-a-row → loss
    act(() => { result.current.play({ q: 0, r: 0 }); }); // P0
    act(() => { result.current.play({ q: 0, r: 2 }); }); // P1
    act(() => { result.current.play({ q: 1, r: 0 }); }); // P0
    act(() => { result.current.play({ q: 1, r: 2 }); }); // P1
    act(() => { result.current.play({ q: 2, r: 0 }); }); // P0 → 3-in-a-row → loss
    expect(result.current.state.status.kind).toBe("loss");
    const historyLen = result.current.state.history.length;

    act(() => {
      result.current.play({ q: 3, r: 0 }); // game already over — no-op
    });
    expect(result.current.state.history).toHaveLength(historyLen);
    expect(result.current.state.status.kind).toBe("loss");
  });

  it("undo after one move returns to initial state; canUndo flips", () => {
    const { result } = renderHook(() => useLocalGame());
    expect(result.current.canUndo).toBe(false);

    act(() => {
      result.current.play({ q: 0, r: 0 });
    });
    expect(result.current.canUndo).toBe(true);
    expect(result.current.state.history).toHaveLength(1);

    act(() => {
      result.current.undo();
    });
    expect(result.current.state.history).toHaveLength(0);
    expect(result.current.state.toMove).toBe(0);
    expect(result.current.lastMove).toBeUndefined();
    expect(result.current.canUndo).toBe(false);
  });

  it("undo at start (no moves) is a no-op", () => {
    const { result } = renderHook(() => useLocalGame());
    act(() => {
      result.current.undo();
    });
    expect(result.current.state.history).toHaveLength(0);
  });

  it("a losing 3-in-a-row sequence drives state.status.kind === 'loss'", () => {
    const { result } = renderHook(() => useLocalGame());
    act(() => { result.current.play({ q: 0, r: 0 }); }); // P0
    act(() => { result.current.play({ q: 0, r: 2 }); }); // P1
    act(() => { result.current.play({ q: 1, r: 0 }); }); // P0
    act(() => { result.current.play({ q: 1, r: 2 }); }); // P1
    act(() => { result.current.play({ q: 2, r: 0 }); }); // P0 → 3 in a row
    expect(result.current.state.status.kind).toBe("loss");
  });

  it("persistence: fresh renderHook resumes board; restart clears for next mount", () => {
    // Mount 1: play two moves
    const { result: r1 } = renderHook(() => useLocalGame());
    act(() => { r1.current.play({ q: 0, r: 0 }); }); // P0
    act(() => { r1.current.play({ q: 1, r: 1 }); }); // P1
    expect(r1.current.state.history).toHaveLength(2);

    // Mount 2: should resume from localStorage
    const { result: r2 } = renderHook(() => useLocalGame());
    expect(r2.current.state.history).toHaveLength(2);
    expect(r2.current.lastMove).toEqual({ q: 1, r: 1 });

    // Restart — clears persistence
    act(() => { r2.current.restart(); });

    // Mount 3: should start empty
    const { result: r3 } = renderHook(() => useLocalGame());
    expect(r3.current.state.history).toHaveLength(0);
    expect(r3.current.lastMove).toBeUndefined();
  });
});
