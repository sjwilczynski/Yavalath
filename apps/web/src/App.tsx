import Board from "./board/Board";
import { useLocalGame } from "./game/useLocalGame";
import Button from "./ui/Button";
import ResultsDialog from "./ui/ResultsDialog";
import TurnIndicator from "./ui/TurnIndicator";

export default function App() {
  const { state, lastMove, play, undo, restart, canUndo } = useLocalGame();
  const isOver = state.status.kind !== "in_progress";

  return (
    <div className="min-h-screen bg-table flex items-center justify-center p-6">
      <div className="w-full max-w-2xl bg-felt rounded-2xl shadow-2xl flex flex-col items-center gap-8 p-8">
        <header className="text-center">
          <h1 className="text-5xl font-bold text-cell tracking-wide">
            Yavalath
          </h1>
          <p className="text-cell-edge mt-2 text-lg">
            A two-player abstract strategy game
          </p>
        </header>

        <TurnIndicator state={state} />

        <ResultsDialog status={state.status} onRestart={restart} />

        {/* Board */}
        <div className="w-full aspect-square bg-table rounded-xl flex items-center justify-center">
          <Board
            state={state}
            lastMove={lastMove}
            onSelect={isOver ? undefined : play}
          />
        </div>

        {/* Controls */}
        <div className="flex gap-4">
          <Button onClick={restart}>New Game</Button>
          <Button onClick={undo} disabled={!canUndo}>
            Undo
          </Button>
        </div>
      </div>
    </div>
  );
}
