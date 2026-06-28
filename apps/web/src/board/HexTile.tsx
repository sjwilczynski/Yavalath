import type { Axial, Player } from "@yavalath/engine";
import { cellKey } from "@yavalath/engine";
import { HEX_SIZE, hexPointsAttr } from "./hex";
import type { Point } from "./hex";

interface HexTileProps {
  cell: Axial;
  center: Point;
  piece?: Player;
  isLast?: boolean;
  isWinLine?: boolean;
  isLossLine?: boolean;
  isLegal?: boolean;
  onSelect?: (cell: Axial) => void;
}

const PIECE_SIZE = HEX_SIZE * 0.84;
const RING_SIZE = HEX_SIZE * 0.92;

export default function HexTile({
  cell,
  center,
  piece,
  isLast,
  isWinLine,
  isLossLine,
  isLegal,
  onSelect,
}: HexTileProps) {
  const key = cellKey(cell);
  const canSelect = isLegal === true && piece === undefined && onSelect !== undefined;

  const tileClasses = [
    isWinLine && "win-cell",
    isLossLine && "loss-cell",
    canSelect && "legal",
  ]
    .filter(Boolean)
    .join(" ");

  const handleClick = canSelect ? () => onSelect!(cell) : undefined;
  const handleKeyDown = canSelect
    ? (e: React.KeyboardEvent) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          onSelect!(cell);
        }
      }
    : undefined;

  const pieceClasses = ["stone", isLast && "last-move"].filter(Boolean).join(" ");

  return (
    <g
      data-cell={key}
      {...(canSelect && {
        role: "button" as const,
        tabIndex: 0,
        "aria-label": `Place stone at ${cell.q},${cell.r}`,
        onClick: handleClick,
        onKeyDown: handleKeyDown,
      })}
    >
      {/* Tile background */}
      <polygon
        data-testid="hex-cell"
        points={hexPointsAttr(center)}
        fill="var(--color-cell)"
        stroke="var(--color-cell-edge)"
        strokeWidth={0.8}
        className={tileClasses || undefined}
      />

      {/* Player stone */}
      {piece !== undefined && (
        <polygon
          data-testid="hex-piece"
          data-player={piece}
          points={hexPointsAttr(center, PIECE_SIZE)}
          fill={`url(#grad-p${piece})`}
          stroke={
            piece === 0 ? "var(--color-p0)" : "var(--color-p1)"
          }
          strokeWidth={1}
          className={pieceClasses || undefined}
        />
      )}

      {/* Last-move ring */}
      {isLast && piece !== undefined && (
        <polygon
          points={hexPointsAttr(center, RING_SIZE)}
          fill="none"
          stroke="var(--color-last)"
          strokeWidth={2}
          className="last-ring"
        />
      )}
    </g>
  );
}
