import { serialize, deserialize } from "@yavalath/engine";
import type { GameState, SerializedState } from "@yavalath/engine";

const STORAGE_KEY = "yavalath:localgame:v1";

const VALID_STATUS_KINDS = new Set(["in_progress", "win", "loss", "draw"]);

export function isValidSerialized(data: unknown): data is SerializedState {
  if (typeof data !== "object" || data === null) return false;
  const d = data as Record<string, unknown>;

  if (typeof d.ruleset !== "object" || d.ruleset === null) return false;
  const ruleset = d.ruleset as Record<string, unknown>;
  if (!Number.isInteger(ruleset.boardRadius) || (ruleset.boardRadius as number) < 1) return false;
  if (typeof ruleset.swapRule !== "boolean") return false;

  if (d.toMove !== 0 && d.toMove !== 1) return false;

  if (typeof d.status !== "object" || d.status === null) return false;
  const status = d.status as Record<string, unknown>;
  if (!VALID_STATUS_KINDS.has(status.kind as string)) return false;

  if (!Array.isArray(d.history)) return false;

  if (!Array.isArray(d.board)) return false;
  for (const entry of d.board) {
    if (!Array.isArray(entry) || entry.length !== 2) return false;
    if (typeof entry[0] !== "string") return false;
    if (entry[1] !== 0 && entry[1] !== 1) return false;
  }

  return true;
}

export function saveGame(state: GameState): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(serialize(state)));
  } catch {
    // Ignore write errors (e.g. private browsing quota)
  }
}

export function loadGame(): GameState | null {
  const raw = localStorage.getItem(STORAGE_KEY);
  if (!raw) return null;
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!isValidSerialized(parsed)) {
      clearGame();
      return null;
    }
    return deserialize(parsed);
  } catch {
    clearGame();
    return null;
  }
}

export function clearGame(): void {
  localStorage.removeItem(STORAGE_KEY);
}
