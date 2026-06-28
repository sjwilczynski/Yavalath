import { useState, useEffect } from "react";
import type { Status } from "@yavalath/engine";
import { Dialog, DialogClose } from "./Dialog";
import Button from "./Button";

interface ResultsDialogProps {
  status: Status;
  onRestart: () => void;
}

function getResultMessage(status: Status): string {
  if (status.kind === "win") {
    return `${status.winner === 0 ? "Green" : "Orange"} wins!`;
  }
  if (status.kind === "loss") {
    return `${status.loser === 0 ? "Green" : "Orange"} loses!`;
  }
  if (status.kind === "draw") {
    return "It's a draw!";
  }
  return "";
}

export default function ResultsDialog({
  status,
  onRestart,
}: ResultsDialogProps) {
  const isTerminal = status.kind !== "in_progress";
  const [open, setOpen] = useState(isTerminal);

  useEffect(() => {
    if (isTerminal) setOpen(true);
  }, [isTerminal]);

  if (!isTerminal) return null;

  const message = getResultMessage(status);

  return (
    <Dialog
      open={open}
      onOpenChange={setOpen}
      title="Game Over"
      description={message}
    >
      <div className="flex gap-3 justify-end mt-2">
        <DialogClose asChild>
          <Button variant="ghost">View board</Button>
        </DialogClose>
        <Button onClick={onRestart}>Play again</Button>
      </div>
    </Dialog>
  );
}
