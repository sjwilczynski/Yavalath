// @vitest-environment jsdom
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, it, expect, vi } from "vitest";
import RoomPanel from "./RoomPanel";

function baseGame() {
  return {
    roomCode: null,
    isMyTurn: false,
    waitingForOpponent: false,
    status: "idle" as const,
    error: null,
    createRoom: vi.fn(),
    joinRoom: vi.fn(),
    rematch: vi.fn(),
  };
}

describe("RoomPanel", () => {
  it("validates room codes before joining", async () => {
    const user = userEvent.setup();
    const game = baseGame();
    render(<RoomPanel game={game} />);

    await user.type(screen.getByLabelText(/room code/i), "bad!");
    await user.click(screen.getByRole("button", { name: /join room/i }));

    expect(game.joinRoom).not.toHaveBeenCalled();
    expect(screen.getByRole("alert")).toHaveTextContent(/enter a valid room code/i);
  });

  it("shows waiting status and a share button for an open room", () => {
    const game = {
      ...baseGame(),
      roomCode: "ABC23",
      waitingForOpponent: true,
    };
    render(<RoomPanel game={game} />);

    expect(screen.getByText("ABC23")).toBeInTheDocument();
    expect(screen.getByRole("status")).toHaveTextContent(/waiting for opponent/i);
    expect(screen.getByRole("button", { name: /copy share link/i })).toBeInTheDocument();
  });

  it("shows rematch when the online game is finished", () => {
    const game = {
      ...baseGame(),
      roomCode: "ABC23",
      status: { kind: "draw" } as const,
    };
    render(<RoomPanel game={game} />);

    expect(screen.getByRole("button", { name: /rematch/i })).toBeInTheDocument();
  });
});
