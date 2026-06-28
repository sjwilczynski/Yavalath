import { useEffect, useRef, useState } from "react";
import { isValidRoomCode } from "@yavalath/match";
import Button from "../ui/Button";
import type { OnlineGame } from "./useOnlineGame";

type RoomPanelGame = Pick<
  OnlineGame,
  | "roomCode"
  | "isMyTurn"
  | "waitingForOpponent"
  | "status"
  | "error"
  | "createRoom"
  | "joinRoom"
  | "rematch"
>;

interface RoomPanelProps {
  readonly game: RoomPanelGame;
  readonly initialRoomCode?: string | null;
}

function normalizeRoomCode(roomCode: string): string {
  return roomCode.trim().toUpperCase();
}

function shareUrl(roomCode: string): string {
  const url = new URL(window.location.href);
  url.searchParams.set("room", roomCode);
  return url.toString();
}

function liveStatus(game: RoomPanelGame): string {
  if (game.waitingForOpponent) return "Waiting for opponent";
  if (game.status !== "idle" && game.status.kind !== "in_progress") {
    if (game.status.kind === "draw") return "Game finished: draw";
    if (game.status.kind === "win") return "Game finished: winner decided";
    return "Game finished: loser decided";
  }
  if (game.roomCode === null) return "Create or join an online room";
  return game.isMyTurn ? "Your turn" : "Opponent's turn";
}

export default function RoomPanel({ game, initialRoomCode = null }: RoomPanelProps) {
  const [joinCode, setJoinCode] = useState(() =>
    initialRoomCode === null ? "" : normalizeRoomCode(initialRoomCode),
  );
  const [validationError, setValidationError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const autoJoinAttempted = useRef(false);
  const statusText = liveStatus(game);
  const isFinished = game.status !== "idle" && game.status.kind !== "in_progress";

  useEffect(() => {
    if (autoJoinAttempted.current) return;
    if (game.roomCode !== null || initialRoomCode === null) return;
    const normalized = normalizeRoomCode(initialRoomCode);
    if (!isValidRoomCode(normalized)) return;
    autoJoinAttempted.current = true;
    setJoinCode(normalized);
    void game.joinRoom(normalized);
  }, [game, initialRoomCode]);

  async function submitJoin(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const normalized = normalizeRoomCode(joinCode);
    if (!isValidRoomCode(normalized)) {
      setValidationError("Enter a valid room code.");
      return;
    }
    setValidationError(null);
    await game.joinRoom(normalized);
  }

  async function copyShareLink() {
    if (game.roomCode === null) return;
    try {
      await navigator.clipboard?.writeText(shareUrl(game.roomCode));
      setCopied(true);
    } catch {
      setCopied(false);
    }
  }

  return (
    <section className="w-full rounded-xl bg-table/40 border border-cell-edge/30 p-4 text-cell">
      <div className="flex flex-col gap-4">
        {game.roomCode === null ? (
          <>
            <Button type="button" onClick={game.createRoom}>
              Create room
            </Button>
            <form className="flex flex-col gap-2 sm:flex-row" onSubmit={submitJoin}>
              <label className="flex flex-col gap-1 text-sm font-semibold text-cell-edge sm:flex-1">
                Room code
                <input
                  value={joinCode}
                  onChange={(event) => setJoinCode(event.target.value.toUpperCase())}
                  className="rounded-lg border border-cell-edge/50 bg-felt px-3 py-2 text-cell uppercase focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-last)]"
                  maxLength={5}
                  autoComplete="off"
                />
              </label>
              <Button type="submit" className="self-end">
                Join room
              </Button>
            </form>
          </>
        ) : (
          <div className="flex flex-col gap-3">
            <div>
              <p className="text-sm uppercase tracking-wide text-cell-edge">Room code</p>
              <p className="font-mono text-2xl font-bold">{game.roomCode}</p>
            </div>
            <div className="flex flex-wrap gap-3">
              <Button type="button" variant="ghost" onClick={copyShareLink}>
                Copy share link
              </Button>
              {isFinished && (
                <Button type="button" onClick={game.rematch}>
                  Rematch
                </Button>
              )}
            </div>
            {copied && <p className="text-sm text-cell-edge">Share link copied.</p>}
          </div>
        )}

        <p role="status" aria-live="polite" className="text-sm font-semibold text-cell">
          {statusText}
        </p>
        {(validationError ?? game.error) && (
          <p role="alert" className="text-sm font-semibold text-red-200">
            {validationError ?? game.error}
          </p>
        )}
      </div>
    </section>
  );
}
