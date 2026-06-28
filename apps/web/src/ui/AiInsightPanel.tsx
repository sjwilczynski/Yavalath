import { useState } from "react";
import type { SearchStats } from "@yavalath/ai";
import type { MoveChoice } from "@yavalath/ai";

interface AiInsightPanelProps {
  stats?: SearchStats;
  reason?: MoveChoice["reason"];
}

const REASON_LABELS: Record<MoveChoice["reason"], string> = {
  win: "Winning move",
  block: "Blocking opponent",
  search: "Best search result",
  blunder: "Intentional blunder",
  forced: "Forced (all moves lose)",
};

export default function AiInsightPanel({ stats, reason }: AiInsightPanelProps) {
  const [visible, setVisible] = useState(true);

  return (
    <section aria-label="AI insights" className="w-full text-sm text-cell-edge">
      <button
        onClick={() => setVisible((v) => !v)}
        aria-expanded={visible}
        className="flex items-center gap-1 font-medium hover:text-cell transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-last)]"
      >
        <span>{visible ? "▾" : "▸"}</span>
        <span>AI insights</span>
      </button>

      {visible && (
        <dl
          aria-label="AI search statistics"
          className="mt-2 grid grid-cols-2 gap-x-4 gap-y-1"
        >
          <dt className="font-medium">Decision</dt>
          <dd>{reason ? REASON_LABELS[reason] : "—"}</dd>

          <dt className="font-medium">Depth reached</dt>
          <dd>{stats ? stats.depthReached : "—"}</dd>

          <dt className="font-medium">Nodes searched</dt>
          <dd>{stats ? stats.nodes.toLocaleString() : "—"}</dd>

          <dt className="font-medium">Elapsed</dt>
          <dd>{stats ? `${stats.elapsedMs} ms` : "—"}</dd>
        </dl>
      )}
    </section>
  );
}
