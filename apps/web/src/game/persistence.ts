import { serialize, deserialize } from "@yavalath/engine";
import type { GameState } from "@yavalath/engine";

const STORAGE_KEY = "yavalath:localgame:v1";

export function saveGame(state: GameState): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(serialize(state)));
  } catch {
    // Ignore write errors (e.g. private browsing quota)
  }
}

export function loadGame(): GameState | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    return deserialize(JSON.parse(raw) as Parameters<typeof deserialize>[0]);
  } catch {
    return null;
  }
}

export function clearGame(): void {
  localStorage.removeItem(STORAGE_KEY);
}
