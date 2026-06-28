import { useState } from "react";
import Board from "./board/Board";
import { useLocalGame } from "./game/useLocalGame";
import { useVsAiGame } from "./game/useVsAiGame";
import Button from "./ui/Button";
import ResultsDialog from "./ui/ResultsDialog";
import TurnIndicator from "./ui/TurnIndicator";
import OpponentPicker from "./ui/OpponentPicker";
import DifficultyPicker from "./ui/DifficultyPicker";
import AiInsightPanel from "./ui/AiInsightPanel";
import type { Difficulty } from "@yavalath/ai";

function HumanGame() {
  const { state, lastMove, play, undo, restart, canUndo } = useLocalGame();
  const isOver = state.status.kind !== "in_progress";

  return (
    <>
      <TurnIndicator state={state} />
      <ResultsDialog status={state.status} onRestart={restart} />
      <div className="w-full aspect-square bg-table rounded-xl flex items-center justify-center">
        <Board
          state={state}
          lastMove={lastMove}
          onSelect={isOver ? undefined : play}
        />
      </div>
      <div className="flex gap-4">
        <Button onClick={restart}>New Game</Button>
        <Button onClick={undo} disabled={!canUndo}>
          Undo
        </Button>
      </div>
    </>
  );
}

function AiGame({ difficulty }: { difficulty: Difficulty }) {
  const { state, lastMove, play, restart, thinking, lastStats, lastReason } =
    useVsAiGame(difficulty);
  const isOver = state.status.kind !== "in_progress";
  const isHumanTurn = state.toMove === 0;

  return (
    <>
      <TurnIndicator state={state} />
      {thinking && (
        <p
          role="status"
          aria-live="polite"
          className="text-sm text-cell-edge animate-pulse"
        >
          AI is thinking…
        </p>
      )}
      <ResultsDialog status={state.status} onRestart={restart} />
      <div className="w-full aspect-square bg-table rounded-xl flex items-center justify-center">
        <Board
          state={state}
          lastMove={lastMove}
          onSelect={isOver || !isHumanTurn ? undefined : play}
        />
      </div>
      <div className="flex gap-4">
        <Button onClick={restart}>New Game</Button>
      </div>
      {import.meta.env.DEV && (
        <AiInsightPanel stats={lastStats} reason={lastReason} />
      )}
    </>
  );
}

export default function App() {
  const [opponent, setOpponent] = useState<"human" | "ai">("human");
  const [difficulty, setDifficulty] = useState<Difficulty>("skilled");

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

        <div className="flex flex-col items-center gap-4 w-full">
          <OpponentPicker value={opponent} onChange={setOpponent} />
          {opponent === "ai" && (
            <DifficultyPicker value={difficulty} onChange={setDifficulty} />
          )}
        </div>

        {opponent === "human" ? (
          <HumanGame />
        ) : (
          <AiGame difficulty={difficulty} />
        )}
      </div>
    </div>
  );
}

