const STATS_KEY = "yavalath:aistats:v1";

export interface AiStats {
  wins: number;
  losses: number;
  draws: number;
}

const ZERO_STATS: AiStats = { wins: 0, losses: 0, draws: 0 };

function isValidAiStats(data: unknown): data is AiStats {
  if (typeof data !== "object" || data === null) return false;
  const d = data as Record<string, unknown>;
  return (
    typeof d.wins === "number" &&
    Number.isFinite(d.wins) &&
    d.wins >= 0 &&
    typeof d.losses === "number" &&
    Number.isFinite(d.losses) &&
    d.losses >= 0 &&
    typeof d.draws === "number" &&
    Number.isFinite(d.draws) &&
    d.draws >= 0
  );
}

export function loadStats(): AiStats {
  const raw = localStorage.getItem(STATS_KEY);
  if (!raw) return { ...ZERO_STATS };
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!isValidAiStats(parsed)) {
      localStorage.removeItem(STATS_KEY);
      return { ...ZERO_STATS };
    }
    return parsed;
  } catch {
    localStorage.removeItem(STATS_KEY);
    return { ...ZERO_STATS };
  }
}

export function saveStats(stats: AiStats): void {
  try {
    localStorage.setItem(STATS_KEY, JSON.stringify(stats));
  } catch {
    // Ignore write errors
  }
}

export function recordResult(outcome: "win" | "loss" | "draw"): AiStats {
  const stats = loadStats();
  if (outcome === "win") stats.wins++;
  else if (outcome === "loss") stats.losses++;
  else stats.draws++;
  saveStats(stats);
  return stats;
}
