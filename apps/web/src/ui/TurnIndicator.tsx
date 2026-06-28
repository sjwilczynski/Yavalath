import type { GameState } from "@yavalath/engine";

interface TurnIndicatorProps {
  state: GameState;
}

export default function TurnIndicator({ state }: TurnIndicatorProps) {
  const { status } = state;

  if (status.kind === "win") {
    const winner = status.winner === 0 ? "Green" : "Orange";
    return (
      <p className="text-lg font-semibold text-cell">{winner} wins!</p>
    );
  }
  if (status.kind === "loss") {
    const loser = status.loser === 0 ? "Green" : "Orange";
    return (
      <p className="text-lg font-semibold text-cell">{loser} loses!</p>
    );
  }
  if (status.kind === "draw") {
    return <p className="text-lg font-semibold text-cell">It's a draw!</p>;
  }

  const player = state.toMove === 0 ? "Green" : "Orange";
  return (
    <p className="text-lg font-semibold text-cell">{player}'s turn</p>
  );
}
