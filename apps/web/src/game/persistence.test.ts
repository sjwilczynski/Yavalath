import { describe, it, expect, beforeEach } from "vitest";
import { loadGame, saveGame } from "./persistence";
import { createGame, applyMove } from "@yavalath/engine";

const STORAGE_KEY = "yavalath:localgame:v1";

beforeEach(() => {
  localStorage.clear();
});

describe("loadGame – corrupt / invalid inputs", () => {
  it("returns null and removes the key for '{}'", () => {
    localStorage.setItem(STORAGE_KEY, "{}");
    expect(loadGame()).toBeNull();
    expect(localStorage.getItem(STORAGE_KEY)).toBeNull();
  });

  it("returns null and removes the key for partial JSON (board only)", () => {
    localStorage.setItem(STORAGE_KEY, '{"board":[]}');
    expect(loadGame()).toBeNull();
    expect(localStorage.getItem(STORAGE_KEY)).toBeNull();
  });

  it("returns null and removes the key for invalid toMove / status.kind", () => {
    localStorage.setItem(
      STORAGE_KEY,
      '{"ruleset":{"swapRule":false,"boardRadius":4},"toMove":5,"status":{"kind":"nope"},"history":[],"board":[]}',
    );
    expect(loadGame()).toBeNull();
    expect(localStorage.getItem(STORAGE_KEY)).toBeNull();
  });

  it("returns null and removes the key for non-JSON input", () => {
    localStorage.setItem(STORAGE_KEY, "not json");
    expect(loadGame()).toBeNull();
    expect(localStorage.getItem(STORAGE_KEY)).toBeNull();
  });

  it("returns null and removes the key when boardRadius is 0", () => {
    localStorage.setItem(
      STORAGE_KEY,
      '{"ruleset":{"swapRule":true,"boardRadius":0},"toMove":0,"status":{"kind":"in_progress"},"history":[],"board":[]}',
    );
    expect(loadGame()).toBeNull();
    expect(localStorage.getItem(STORAGE_KEY)).toBeNull();
  });

  it("returns null and removes the key when a board entry has a wrong player value", () => {
    localStorage.setItem(
      STORAGE_KEY,
      '{"ruleset":{"swapRule":false,"boardRadius":4},"toMove":0,"status":{"kind":"in_progress"},"history":[],"board":[["0,0",2]]}',
    );
    expect(loadGame()).toBeNull();
    expect(localStorage.getItem(STORAGE_KEY)).toBeNull();
  });
});

describe("loadGame – valid round-trip", () => {
  it("returns an equivalent state after saveGame → loadGame", () => {
    let state = createGame();
    state = applyMove(state, { q: 0, r: 0 });
    state = applyMove(state, { q: 1, r: 1 });
    saveGame(state);

    const loaded = loadGame();
    expect(loaded).not.toBeNull();
    expect(loaded!.history).toHaveLength(2);
    expect(loaded!.toMove).toBe(state.toMove);
    expect(loaded!.status.kind).toBe("in_progress");
    expect(loaded!.board.get("0,0")).toBe(0);
    expect(loaded!.board.get("1,1")).toBe(1);
  });

  it("round-trips a terminal (loss) state correctly", () => {
    let state = createGame();
    state = applyMove(state, { q: 0, r: 0 });
    state = applyMove(state, { q: 0, r: 2 });
    state = applyMove(state, { q: 1, r: 0 });
    state = applyMove(state, { q: 1, r: 2 });
    state = applyMove(state, { q: 2, r: 0 }); // loss
    expect(state.status.kind).toBe("loss");

    saveGame(state);
    const loaded = loadGame();
    expect(loaded).not.toBeNull();
    expect(loaded!.status.kind).toBe("loss");
    expect(loaded!.history).toHaveLength(5);
  });
});
