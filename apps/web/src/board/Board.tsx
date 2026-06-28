import { allCells, cellKey, getLegalMoves } from "@yavalath/engine";
import type { Axial, GameState } from "@yavalath/engine";
import { boardViewBox, axialToPixel } from "./hex";
import HexTile from "./HexTile";

interface BoardProps {
  state: GameState;
  lastMove?: Axial;
  onSelect?: (cell: Axial) => void;
}

export default function Board({ state, lastMove, onSelect }: BoardProps) {
  const radius = state.ruleset.boardRadius;
  const vb = boardViewBox(radius);
  const viewBoxAttr = `${vb.minX} ${vb.minY} ${vb.width} ${vb.height}`;

  const cells = allCells(radius);
  const legalKeys = new Set(getLegalMoves(state).map((c) => cellKey(c)));

  // Derive win/loss line membership from status
  const winLineKeys = new Set<string>();
  const lossLineKeys = new Set<string>();
  const { status } = state;
  if (status.kind === "win") {
    status.line.forEach((c) => winLineKeys.add(cellKey(c)));
  } else if (status.kind === "loss") {
    status.line.forEach((c) => lossLineKeys.add(cellKey(c)));
  }

  const lastMoveKey = lastMove != null ? cellKey(lastMove) : undefined;

  return (
    <svg
      role="group"
      aria-label="Yavalath board"
      viewBox={viewBoxAttr}
      style={{ width: "100%", height: "100%" }}
    >
      <defs>
        {/* Player 0 (green) bevel gradient — references p0 color tokens */}
        <linearGradient id="grad-p0" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="var(--color-p0-hi)" />
          <stop offset="100%" stopColor="var(--color-p0-lo)" />
        </linearGradient>
        {/* Player 1 (orange) bevel gradient — references p1 color tokens */}
        <linearGradient id="grad-p1" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="var(--color-p1-hi)" />
          <stop offset="100%" stopColor="var(--color-p1-lo)" />
        </linearGradient>
      </defs>

      {/* Board background felt */}
      <rect
        x={vb.minX}
        y={vb.minY}
        width={vb.width}
        height={vb.height}
        fill="var(--color-felt)"
      />

      {cells.map((cell) => {
        const key = cellKey(cell);
        const center = axialToPixel(cell);
        const piece = state.board.get(key);
        return (
          <HexTile
            key={key}
            cell={cell}
            center={center}
            piece={piece}
            isLast={key === lastMoveKey}
            isWinLine={winLineKeys.has(key)}
            isLossLine={lossLineKeys.has(key)}
            isLegal={legalKeys.has(key)}
            onSelect={onSelect}
          />
        );
      })}
    </svg>
  );
}
