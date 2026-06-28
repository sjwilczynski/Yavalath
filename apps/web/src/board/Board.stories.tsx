/**
 * Storybook stories for the Board component.
 * Uses a minimal story format; install @storybook/react for the full dev server.
 */
import type { ReactNode } from "react";
import { createGame, applyMove } from "@yavalath/engine";
import Board from "./Board";

type Story = { render: () => ReactNode };

const meta = {
  title: "Board/Board",
  component: Board,
} as const;

export default meta;

// ── Empty board ──────────────────────────────────────────────────────────────

export const Empty: Story = {
  render: () => <Board state={createGame()} />,
};

// ── Mid-game board ───────────────────────────────────────────────────────────

const midGameState = (() => {
  let s = createGame();
  s = applyMove(s, { q: 0, r: 0 }); // P0
  s = applyMove(s, { q: 2, r: -1 }); // P1
  s = applyMove(s, { q: -1, r: 0 }); // P0
  s = applyMove(s, { q: -2, r: 1 }); // P1
  s = applyMove(s, { q: 0, r: -1 }); // P0
  s = applyMove(s, { q: 1, r: 1 }); // P1
  return s;
})();

export const MidGame: Story = {
  render: () => (
    <Board
      state={midGameState}
      lastMove={{ q: 1, r: 1 }}
      onSelect={(cell) => console.log("select", cell)}
    />
  ),
};

// ── Loss-line board ──────────────────────────────────────────────────────────

const lossLineState = (() => {
  let s = createGame();
  s = applyMove(s, { q: 0, r: 0 }); // P0
  s = applyMove(s, { q: 0, r: 2 }); // P1
  s = applyMove(s, { q: 1, r: 0 }); // P0
  s = applyMove(s, { q: 1, r: 2 }); // P1
  s = applyMove(s, { q: 2, r: 0 }); // P0 → 3 in a row → loss
  return s;
})();

export const LossLine: Story = {
  render: () => <Board state={lossLineState} />,
};
