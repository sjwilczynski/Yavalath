import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, it, expect, beforeEach } from "vitest";
import App from "./App";

beforeEach(() => {
  localStorage.clear();
});

describe("App", () => {
  it("renders the Yavalath heading", () => {
    render(<App />);
    expect(
      screen.getByRole("heading", { name: /yavalath/i }),
    ).toBeInTheDocument();
  });

  it("clicking a sequence of cells updates rendered pieces and the turn indicator", async () => {
    const user = userEvent.setup();
    const { container } = render(<App />);

    // Initially P0's (Green's) turn, no pieces
    expect(screen.getByText(/green'?s turn/i)).toBeInTheDocument();
    expect(
      container.querySelectorAll('[data-testid="hex-piece"]'),
    ).toHaveLength(0);

    // P0 plays at (0,0)
    await user.click(screen.getByRole("button", { name: "Place stone at 0,0" }));

    // Now P1's (Orange's) turn, one piece on the board
    expect(screen.getByText(/orange'?s turn/i)).toBeInTheDocument();
    expect(
      container.querySelectorAll('[data-testid="hex-piece"]'),
    ).toHaveLength(1);

    // P1 plays at (1,1)
    await user.click(screen.getByRole("button", { name: "Place stone at 1,1" }));

    // Back to Green's turn, two pieces
    expect(screen.getByText(/green'?s turn/i)).toBeInTheDocument();
    expect(
      container.querySelectorAll('[data-testid="hex-piece"]'),
    ).toHaveLength(2);
  });
});
