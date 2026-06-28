# Yavalath PR1 — Foundation + Engine Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Stand up the Bun-workspaces monorepo and a fully unit-tested, backend-agnostic `@yavalath/engine` package that encodes Yavalath's rules (4+ in a row wins, exactly-3 loses, full board draws), plus an automated test proving the engine bundles cleanly for Convex's Node-free runtime.

**Architecture:** A Bun monorepo with TypeScript-strict packages. `packages/engine` is the single source of truth for game rules: pure functions over an immutable `GameState`, using axial hex coordinates, zero runtime dependencies, no Node/`Date`/random APIs so the same code runs in the browser (AI), in Vite, and inside Convex (esbuild). All rules are driven by measuring the *maximal* same-colour run through the just-placed cell along the three hex axes — which cleanly expresses "a 4-run wins even though it contains a 3-subsequence."

**Tech Stack:** Bun (package manager + workspaces + script runner), TypeScript 5 (strict), Vitest 3 (test runner), ESLint 9 (flat config) + typescript-eslint, Prettier 3, esbuild (Convex-compat bundling test), GitHub Actions (CI).

---

## File Structure (created by this PR)

```
yavalath/
├── package.json                      # root: private, workspaces, scripts (typecheck/lint/test/ci)
├── tsconfig.base.json                # shared strict compiler options
├── tsconfig.json                     # root project: includes packages, noEmit
├── eslint.config.js                  # flat ESLint config
├── .prettierrc                       # formatting rules
├── vitest.config.ts                  # test include globs
├── .gitignore                        # (updated) node_modules, dist, coverage, etc.
├── .github/workflows/ci.yml          # Bun install + bun run ci
└── packages/
    └── engine/
        ├── package.json              # @yavalath/engine, ESM, exports
        └── src/
            ├── coords.ts             # axial coords, board geometry, line axes
            ├── coords.test.ts
            ├── types.ts              # Player, Ruleset, Status, GameState
            ├── game.ts               # createGame, getLegalMoves, getStatus, applyMove
            ├── game.test.ts
            ├── serialize.ts          # serialize/deserialize (JSON round-trip)
            ├── serialize.test.ts
            ├── convex-compat.test.ts # esbuild Node-free bundle smoke test
            └── index.ts              # public surface
```

**Note on the Convex smoke test:** The design spec calls for proving the engine imports in Convex "early." Rather than require a Convex login/deploy in CI, this PR realises that as an **esbuild bundling test** (`platform: "neutral"`, `format: "esm"`) that fails if the engine pulls in any Node built-in, then executes the bundle to confirm it runs. This is the same constraint Convex's esbuild-based runtime enforces, runs on every CI with no credentials, and is strictly stronger than a one-time manual deploy. The real `convex dev` import is exercised later in PR4 when the Convex project is created.

---

## Task 1: Install Bun in the environment

**Files:** none (environment setup).

- [ ] **Step 1: Check whether Bun is already installed**

Run: `bun --version`
Expected: either a version like `1.x.x` (skip to Task 2) or `command not found` (continue).

- [ ] **Step 2: Install Bun**

Run:
```bash
curl -fsSL https://bun.sh/install | bash
```
Expected: installer downloads Bun to `~/.bun` and prints "bun was installed successfully".

- [ ] **Step 3: Make Bun available on PATH for this and future shells**

Run:
```bash
export BUN_INSTALL="$HOME/.bun"
export PATH="$BUN_INSTALL/bin:$PATH"
echo 'export BUN_INSTALL="$HOME/.bun"' >> ~/.bashrc
echo 'export PATH="$BUN_INSTALL/bin:$PATH"' >> ~/.bashrc
```
Expected: no output.

- [ ] **Step 4: Verify Bun works**

Run: `bun --version`
Expected: prints a version (e.g. `1.1.x`). If it still says "command not found", re-run Step 3's two `export` lines in the current shell.

> **For subsequent tasks:** every shell that runs a `bun` command must first have `export PATH="$HOME/.bun/bin:$PATH"` in effect (it's in `~/.bashrc`, but fresh non-login shells may need it re-exported).

---

## Task 2: Archive the legacy app and clean the working tree

**Files:**
- Delete: `app.js`, `static/` (dir), `views/` (dir), `script.sql`, `TODO.md`, `README.md`, `package.json`
- Keep: `docs/`, `.gitignore`
- Branch: create `v1-legacy`

- [ ] **Step 1: Preserve the legacy code on a branch**

Run:
```bash
git branch v1-legacy master
git branch --list v1-legacy
```
Expected: `v1-legacy` is listed. (It points at `master`, which still contains the full 2016-era app, so nothing is lost.)

- [ ] **Step 2: Remove legacy files from the working branch**

Run:
```bash
git rm -r app.js static views script.sql TODO.md README.md package.json
```
Expected: git reports the files/dirs as removed. `docs/` and `.gitignore` remain.

- [ ] **Step 3: Confirm only intended files remain**

Run: `git status --short && ls -A`
Expected: deletions are staged; the tree still contains `docs/`, `.gitignore`, and `.superpowers/` (gitignored).

- [ ] **Step 4: Commit**

```bash
git add -A
git commit -m "chore: archive legacy app to v1-legacy branch; clear working tree

The 2016-era Express/socket.io app is preserved on the v1-legacy branch.
This clears the way for the monorepo rewrite (see docs/superpowers/specs).

Co-authored-by: Copilot <223556219+Copilot@users.noreply.github.com>"
```

---

## Task 3: Scaffold the monorepo and engine package (green CI baseline)

**Files:**
- Create: `package.json`, `tsconfig.base.json`, `tsconfig.json`, `eslint.config.js`, `.prettierrc`, `vitest.config.ts`, `.github/workflows/ci.yml`, `packages/engine/package.json`, `packages/engine/src/index.ts`
- Modify: `.gitignore`

- [ ] **Step 1: Create the root `package.json`**

Create `package.json`:
```json
{
  "name": "yavalath",
  "private": true,
  "type": "module",
  "workspaces": ["packages/*", "apps/*"],
  "scripts": {
    "typecheck": "tsc --noEmit",
    "lint": "eslint .",
    "test": "vitest run",
    "ci": "bun run typecheck && bun run lint && bun run test"
  }
}
```

- [ ] **Step 2: Create `tsconfig.base.json`**

Create `tsconfig.base.json`:
```json
{
  "compilerOptions": {
    "target": "ES2022",
    "module": "ESNext",
    "moduleResolution": "bundler",
    "lib": ["ES2022"],
    "types": ["node"],
    "strict": true,
    "noUncheckedIndexedAccess": true,
    "noImplicitOverride": true,
    "verbatimModuleSyntax": true,
    "isolatedModules": true,
    "skipLibCheck": true,
    "forceConsistentCasingInFileNames": true
  }
}
```

- [ ] **Step 3: Create the root `tsconfig.json`**

Create `tsconfig.json`:
```json
{
  "extends": "./tsconfig.base.json",
  "compilerOptions": { "noEmit": true },
  "include": ["packages/*/src", "vitest.config.ts"]
}
```

- [ ] **Step 4: Create the ESLint flat config**

Create `eslint.config.js`:
```js
import js from "@eslint/js";
import tseslint from "typescript-eslint";

export default tseslint.config(
  { ignores: ["**/node_modules/**", "**/dist/**", "**/coverage/**", ".superpowers/**"] },
  js.configs.recommended,
  ...tseslint.configs.recommended,
);
```

- [ ] **Step 5: Create Prettier config**

Create `.prettierrc`:
```json
{
  "semi": true,
  "singleQuote": false,
  "trailingComma": "all"
}
```

- [ ] **Step 6: Create the Vitest config**

Create `vitest.config.ts`:
```ts
import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    include: ["packages/**/src/**/*.test.ts"],
    passWithNoTests: true,
  },
});
```

- [ ] **Step 7: Create the engine package manifest**

Create `packages/engine/package.json`:
```json
{
  "name": "@yavalath/engine",
  "version": "0.0.0",
  "private": true,
  "type": "module",
  "sideEffects": false,
  "exports": {
    ".": "./src/index.ts"
  }
}
```

- [ ] **Step 8: Create a temporary engine entry point**

Create `packages/engine/src/index.ts`:
```ts
// Temporary placeholder so the toolchain has a file to compile.
// Replaced by real exports in Task 4.
export const ENGINE_PACKAGE = "@yavalath/engine";
```

- [ ] **Step 9: Update `.gitignore`**

The file currently contains `.superpowers/`. Replace its full contents with:
```
.superpowers/
node_modules/
dist/
coverage/
*.tsbuildinfo
.DS_Store
```

> Do **not** ignore the Bun lockfile (`bun.lock` / `bun.lockb`) — it must be
> committed so CI's `bun install --frozen-lockfile` is reproducible.

- [ ] **Step 10: Create the CI workflow**

Create `.github/workflows/ci.yml`:
```yaml
name: CI

on:
  push:
    branches: [master]
  pull_request:

jobs:
  ci:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: oven-sh/setup-bun@v2
        with:
          bun-version: latest
      - run: bun install --frozen-lockfile
      - run: bun run ci
```

- [ ] **Step 11: Install dev dependencies**

Run:
```bash
export PATH="$HOME/.bun/bin:$PATH"
bun add -d typescript vitest eslint @eslint/js typescript-eslint prettier esbuild @types/node
```
Expected: Bun resolves and installs the packages, creating `node_modules/` and a lockfile.

- [ ] **Step 12: Verify the whole toolchain is green**

Run:
```bash
export PATH="$HOME/.bun/bin:$PATH"
bun run ci
```
Expected: `typecheck` passes (compiles `index.ts`), `lint` passes (no errors), `test` passes (`No test files found, exiting with code 0` is allowed via `passWithNoTests`).

- [ ] **Step 13: Commit**

```bash
git add -A
git commit -m "chore: scaffold Bun monorepo + engine package + CI

Bun workspaces, TS strict, Vitest, ESLint flat config, Prettier, CI.
'bun run ci' is green.

Co-authored-by: Copilot <223556219+Copilot@users.noreply.github.com>"
```

---

## Task 4: Hex coordinates and board geometry (`coords.ts`)

**Files:**
- Create: `packages/engine/src/coords.ts`, `packages/engine/src/coords.test.ts`
- Modify: `packages/engine/src/index.ts`

Axial coordinates `(q, r)` with implicit third cube axis `s = -q - r`. A cell is on a radius-`N` board iff `max(|q|, |r|, |s|) <= N`. The three line axes of a hex grid are `(1,0)`, `(0,1)`, `(1,-1)` (their negatives give the opposite directions). Radius 4 → `3·4² + 3·4 + 1 = 61` cells.

- [ ] **Step 1: Write the failing test**

Create `packages/engine/src/coords.test.ts`:
```ts
import { describe, expect, it } from "vitest";
import { allCells, BOARD_RADIUS, cellKey, isOnBoard } from "./coords";

describe("coords", () => {
  it("uses a radius-4 board by default", () => {
    expect(BOARD_RADIUS).toBe(4);
  });

  it("keys a cell as 'q,r'", () => {
    expect(cellKey({ q: 1, r: -2 })).toBe("1,-2");
  });

  it("accepts the centre and rejects an off-board cell", () => {
    expect(isOnBoard({ q: 0, r: 0 })).toBe(true);
    // s = -(4) - 1 = -5, |s| = 5 > 4 -> off board
    expect(isOnBoard({ q: 4, r: 1 })).toBe(false);
  });

  it("has exactly 61 cells on a radius-4 board", () => {
    expect(allCells()).toHaveLength(61);
  });

  it("has 7 cells on a radius-1 board (centre + 6 neighbours)", () => {
    expect(allCells(1)).toHaveLength(7);
  });

  it("returns every cell as on-board", () => {
    expect(allCells().every((c) => isOnBoard(c))).toBe(true);
  });
});
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `export PATH="$HOME/.bun/bin:$PATH" && bunx vitest run packages/engine/src/coords.test.ts`
Expected: FAIL — `Failed to resolve import "./coords"` / module has no exports.

- [ ] **Step 3: Implement `coords.ts`**

Create `packages/engine/src/coords.ts`:
```ts
export const BOARD_RADIUS = 4;

export interface Axial {
  readonly q: number;
  readonly r: number;
}

/**
 * The three line axes of a hex grid. The opposite three directions are the
 * negatives of these, so a run is found by extending along +dir and -dir.
 */
export const LINE_DIRECTIONS: readonly Axial[] = [
  { q: 1, r: 0 },
  { q: 0, r: 1 },
  { q: 1, r: -1 },
];

export function cellKey(cell: Axial): string {
  return `${cell.q},${cell.r}`;
}

/** A cell is on the board iff its cube distance from the centre is <= radius. */
export function isOnBoard(cell: Axial, radius: number = BOARD_RADIUS): boolean {
  const s = -cell.q - cell.r;
  return (
    Math.abs(cell.q) <= radius &&
    Math.abs(cell.r) <= radius &&
    Math.abs(s) <= radius
  );
}

const cellsCache = new Map<number, readonly Axial[]>();

/** All cells of a radius-`radius` board, memoised, in a stable scan order. */
export function allCells(radius: number = BOARD_RADIUS): readonly Axial[] {
  const cached = cellsCache.get(radius);
  if (cached !== undefined) return cached;
  const cells: Axial[] = [];
  for (let q = -radius; q <= radius; q++) {
    for (let r = -radius; r <= radius; r++) {
      const cell = { q, r };
      if (isOnBoard(cell, radius)) cells.push(cell);
    }
  }
  cellsCache.set(radius, cells);
  return cells;
}
```

- [ ] **Step 4: Re-export from the package entry**

Replace the entire contents of `packages/engine/src/index.ts` with:
```ts
export { BOARD_RADIUS, LINE_DIRECTIONS, cellKey, isOnBoard, allCells } from "./coords";
export type { Axial } from "./coords";
```

- [ ] **Step 5: Run the test to verify it passes**

Run: `export PATH="$HOME/.bun/bin:$PATH" && bunx vitest run packages/engine/src/coords.test.ts`
Expected: PASS — 6 tests green.

- [ ] **Step 6: Commit**

```bash
git add packages/engine/src/coords.ts packages/engine/src/coords.test.ts packages/engine/src/index.ts
git commit -m "feat(engine): axial hex coordinates and radius-4 board geometry

Co-authored-by: Copilot <223556219+Copilot@users.noreply.github.com>"
```

---

## Task 5: Game state, `createGame`, `getLegalMoves`, `getStatus` (`types.ts` + `game.ts`)

**Files:**
- Create: `packages/engine/src/types.ts`, `packages/engine/src/game.ts`, `packages/engine/src/game.test.ts`
- Modify: `packages/engine/src/index.ts`

- [ ] **Step 1: Write the failing test**

Create `packages/engine/src/game.test.ts`:
```ts
import { describe, expect, it } from "vitest";
import { createGame, getLegalMoves, getStatus } from "./game";

describe("createGame / getLegalMoves / getStatus", () => {
  it("starts in progress with player 0 to move and an empty board", () => {
    const game = createGame();
    expect(game.toMove).toBe(0);
    expect(game.board.size).toBe(0);
    expect(game.history).toHaveLength(0);
    expect(getStatus(game).kind).toBe("in_progress");
    expect(game.ruleset).toEqual({ swapRule: false, boardRadius: 4 });
  });

  it("offers all 61 empty cells as legal moves at the start", () => {
    expect(getLegalMoves(createGame())).toHaveLength(61);
  });

  it("respects a custom board radius from the ruleset", () => {
    const small = createGame({ swapRule: false, boardRadius: 1 });
    expect(getLegalMoves(small)).toHaveLength(7);
  });
});
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `export PATH="$HOME/.bun/bin:$PATH" && bunx vitest run packages/engine/src/game.test.ts`
Expected: FAIL — `Failed to resolve import "./game"`.

- [ ] **Step 3: Implement `types.ts`**

Create `packages/engine/src/types.ts`:
```ts
import type { Axial } from "./coords";

export type Player = 0 | 1;

export interface Ruleset {
  readonly swapRule: boolean;
  readonly boardRadius: number;
}

export const DEFAULT_RULESET: Ruleset = { swapRule: false, boardRadius: 4 };

export type Status =
  | { readonly kind: "in_progress" }
  | { readonly kind: "win"; readonly winner: Player; readonly line: readonly Axial[] }
  | { readonly kind: "loss"; readonly loser: Player; readonly line: readonly Axial[] }
  | { readonly kind: "draw" };

export interface GameState {
  readonly ruleset: Ruleset;
  readonly board: ReadonlyMap<string, Player>;
  readonly toMove: Player;
  readonly status: Status;
  readonly history: readonly Axial[];
}
```

- [ ] **Step 4: Implement `game.ts` (state lifecycle only for now)**

Create `packages/engine/src/game.ts`:
```ts
import { allCells, cellKey } from "./coords";
import type { Axial } from "./coords";
import { DEFAULT_RULESET } from "./types";
import type { GameState, Ruleset, Status } from "./types";

export function createGame(ruleset: Ruleset = DEFAULT_RULESET): GameState {
  return {
    ruleset,
    board: new Map(),
    toMove: 0,
    status: { kind: "in_progress" },
    history: [],
  };
}

export function getStatus(state: GameState): Status {
  return state.status;
}

export function getLegalMoves(state: GameState): Axial[] {
  if (state.status.kind !== "in_progress") return [];
  return allCells(state.ruleset.boardRadius).filter(
    (cell) => !state.board.has(cellKey(cell)),
  );
}
```

- [ ] **Step 5: Re-export from the package entry**

Replace the entire contents of `packages/engine/src/index.ts` with:
```ts
export { BOARD_RADIUS, LINE_DIRECTIONS, cellKey, isOnBoard, allCells } from "./coords";
export type { Axial } from "./coords";
export { DEFAULT_RULESET } from "./types";
export type { GameState, Player, Ruleset, Status } from "./types";
export { createGame, getLegalMoves, getStatus } from "./game";
```

- [ ] **Step 6: Run the test to verify it passes**

Run: `export PATH="$HOME/.bun/bin:$PATH" && bunx vitest run packages/engine/src/game.test.ts`
Expected: PASS — 3 tests green.

- [ ] **Step 7: Commit**

```bash
git add packages/engine/src/types.ts packages/engine/src/game.ts packages/engine/src/game.test.ts packages/engine/src/index.ts
git commit -m "feat(engine): game state, createGame, getLegalMoves, getStatus

Co-authored-by: Copilot <223556219+Copilot@users.noreply.github.com>"
```

---

## Task 6: `applyMove` placement and validation

**Files:**
- Modify: `packages/engine/src/game.ts`, `packages/engine/src/game.test.ts`, `packages/engine/src/index.ts`

This task adds `applyMove` for the non-terminal case (placing a stone, flipping the turn, recording history) plus input validation. Win/loss/draw detection arrives in Tasks 7–9.

- [ ] **Step 1: Add failing tests for placement + validation**

Append to `packages/engine/src/game.test.ts`:
```ts
import { applyMove } from "./game";

describe("applyMove — placement and validation", () => {
  it("places a stone, flips the turn, and records history without mutating the input", () => {
    const game = createGame();
    const next = applyMove(game, { q: 0, r: 0 });

    expect(next.board.get("0,0")).toBe(0);
    expect(next.board.size).toBe(1);
    expect(next.toMove).toBe(1);
    expect(next.history).toEqual([{ q: 0, r: 0 }]);
    expect(next.status.kind).toBe("in_progress");

    // input is untouched (immutability)
    expect(game.board.size).toBe(0);
    expect(game.toMove).toBe(0);
    expect(game.history).toHaveLength(0);
  });

  it("throws when the target cell is already occupied", () => {
    const game = applyMove(createGame(), { q: 0, r: 0 });
    expect(() => applyMove(game, { q: 0, r: 0 })).toThrow(/occupied/i);
  });

  it("throws when the target cell is off the board", () => {
    expect(() => applyMove(createGame(), { q: 4, r: 1 })).toThrow(/not on the board/i);
  });
});
```

- [ ] **Step 2: Run the new tests to verify they fail**

Run: `export PATH="$HOME/.bun/bin:$PATH" && bunx vitest run packages/engine/src/game.test.ts`
Expected: FAIL — `applyMove` is not exported.

- [ ] **Step 3: Implement `applyMove` (non-terminal + validation)**

Add to `packages/engine/src/game.ts` — extend the imports and append the function:
```ts
// update the coords import to add isOnBoard:
import { allCells, cellKey, isOnBoard } from "./coords";
// update the types import to add Player:
import type { GameState, Player, Ruleset, Status } from "./types";
```
Append:
```ts
function nextPlayer(player: Player): Player {
  return player === 0 ? 1 : 0;
}

export function applyMove(state: GameState, cell: Axial): GameState {
  if (state.status.kind !== "in_progress") {
    throw new Error("Cannot move: the game is already over");
  }
  if (!isOnBoard(cell, state.ruleset.boardRadius)) {
    throw new Error(`Cell (${cell.q},${cell.r}) is not on the board`);
  }
  const key = cellKey(cell);
  if (state.board.has(key)) {
    throw new Error(`Cell (${cell.q},${cell.r}) is already occupied`);
  }

  const player = state.toMove;
  const board = new Map(state.board);
  board.set(key, player);

  return {
    ruleset: state.ruleset,
    board,
    toMove: nextPlayer(player),
    status: { kind: "in_progress" },
    history: [...state.history, cell],
  };
}
```

- [ ] **Step 4: Export `applyMove`**

In `packages/engine/src/index.ts`, change the `game` export line to:
```ts
export { applyMove, createGame, getLegalMoves, getStatus } from "./game";
```

- [ ] **Step 5: Run the tests to verify they pass**

Run: `export PATH="$HOME/.bun/bin:$PATH" && bunx vitest run packages/engine/src/game.test.ts`
Expected: PASS — all `applyMove` placement/validation tests green.

- [ ] **Step 6: Commit**

```bash
git add packages/engine/src/game.ts packages/engine/src/game.test.ts packages/engine/src/index.ts
git commit -m "feat(engine): applyMove placement, turn flip, history, validation

Co-authored-by: Copilot <223556219+Copilot@users.noreply.github.com>"
```

---

## Task 7: Win detection (4 or more in a row)

**Files:**
- Modify: `packages/engine/src/game.ts`, `packages/engine/src/game.test.ts`

The key Yavalath mechanic: you reach 4 by *filling a gap* (e.g. you hold `(0,0),(1,0),(3,0)`, then play `(2,0)`) so the run jumps from 2 to 4 without ever being exactly 3. Detection measures the maximal same-colour run through the placed cell along each axis; `>= 4` wins, and **win takes precedence** over a simultaneous 3 elsewhere.

- [ ] **Step 1: Write failing win tests**

Append to `packages/engine/src/game.test.ts`:
```ts
import { DEFAULT_RULESET } from "./types";
import type { GameState, Player } from "./types";

function stateWith(cells: Array<[string, Player]>, toMove: Player): GameState {
  return {
    ruleset: DEFAULT_RULESET,
    board: new Map(cells),
    toMove,
    status: { kind: "in_progress" },
    history: [],
  };
}

describe("applyMove — win (4+ in a row)", () => {
  it("wins by filling a gap to make four (never passing through a losing three)", () => {
    // Player 0 holds (0,0),(1,0) and (3,0); playing (2,0) completes four.
    const state = stateWith([["0,0", 0], ["1,0", 0], ["3,0", 0]], 0);
    const next = applyMove(state, { q: 2, r: 0 });

    expect(next.status.kind).toBe("win");
    if (next.status.kind === "win") {
      expect(next.status.winner).toBe(0);
      expect(next.status.line).toHaveLength(4);
    }
  });

  it("treats a five-in-a-row as a win", () => {
    const state = stateWith(
      [["-2,0", 0], ["-1,0", 0], ["1,0", 0], ["2,0", 0]],
      0,
    );
    const next = applyMove(state, { q: 0, r: 0 });
    expect(next.status.kind).toBe("win");
    if (next.status.kind === "win") {
      expect(next.status.line).toHaveLength(5);
    }
  });

  it("a four wins even when the same move also completes a three on another axis", () => {
    // (2,0) completes four along (1,0): (0,0),(1,0),(2,0),(3,0)
    // and would complete three along (0,1): (2,0),(2,1),(2,2).
    const state = stateWith(
      [["0,0", 0], ["1,0", 0], ["3,0", 0], ["2,1", 0], ["2,2", 0]],
      0,
    );
    const next = applyMove(state, { q: 2, r: 0 });
    expect(next.status.kind).toBe("win");
  });

  it("offers no legal moves once the game is won", () => {
    const state = stateWith([["0,0", 0], ["1,0", 0], ["3,0", 0]], 0);
    const next = applyMove(state, { q: 2, r: 0 });
    expect(getLegalMoves(next)).toEqual([]);
    expect(() => applyMove(next, { q: 0, r: 1 })).toThrow(/already over/i);
  });
});
```

- [ ] **Step 2: Run to verify the win tests fail**

Run: `export PATH="$HOME/.bun/bin:$PATH" && bunx vitest run packages/engine/src/game.test.ts`
Expected: FAIL — status is `in_progress`, not `win` (detection not implemented yet).

- [ ] **Step 3: Implement run measurement + win detection**

In `packages/engine/src/game.ts`, add the `LINE_DIRECTIONS` import:
```ts
import { allCells, cellKey, isOnBoard, LINE_DIRECTIONS } from "./coords";
```
Add these helpers above `applyMove`:
```ts
/** The maximal contiguous run of `player` through `origin` along ±`dir`. */
function runThrough(
  board: ReadonlyMap<string, Player>,
  origin: Axial,
  dir: Axial,
  player: Player,
): Axial[] {
  const run: Axial[] = [origin];
  for (let step = 1; ; step++) {
    const cell = { q: origin.q + dir.q * step, r: origin.r + dir.r * step };
    if (board.get(cellKey(cell)) === player) run.push(cell);
    else break;
  }
  for (let step = 1; ; step++) {
    const cell = { q: origin.q - dir.q * step, r: origin.r - dir.r * step };
    if (board.get(cellKey(cell)) === player) run.unshift(cell);
    else break;
  }
  return run;
}

/** Status after `player` places at `cell` on the already-updated `board`. */
function evaluate(
  board: ReadonlyMap<string, Player>,
  cell: Axial,
  player: Player,
): Status {
  for (const dir of LINE_DIRECTIONS) {
    const run = runThrough(board, cell, dir, player);
    if (run.length >= 4) {
      return { kind: "win", winner: player, line: run };
    }
  }
  return { kind: "in_progress" };
}
```
Then change the return of `applyMove` to compute the status (replace the hard-coded `status: { kind: "in_progress" }`):
```ts
  const status = evaluate(board, cell, player);

  return {
    ruleset: state.ruleset,
    board,
    toMove: nextPlayer(player),
    status,
    history: [...state.history, cell],
  };
```

> Draw detection (Task 9) will add a `radius` parameter to `evaluate`; for now it
> needs only the board, cell, and player.

- [ ] **Step 4: Run to verify the win tests pass**

Run: `export PATH="$HOME/.bun/bin:$PATH" && bunx vitest run packages/engine/src/game.test.ts`
Expected: PASS — all win tests green; placement tests still green.

- [ ] **Step 5: Commit**

```bash
git add packages/engine/src/game.ts packages/engine/src/game.test.ts
git commit -m "feat(engine): win detection (4+ in a row, with precedence over 3)

Co-authored-by: Copilot <223556219+Copilot@users.noreply.github.com>"
```

---

## Task 8: Loss detection (exactly 3 in a row)

**Files:**
- Modify: `packages/engine/src/game.ts`, `packages/engine/src/game.test.ts`

- [ ] **Step 1: Write failing loss tests**

Append to `packages/engine/src/game.test.ts`:
```ts
describe("applyMove — loss (exactly 3 in a row)", () => {
  it("loses by making exactly three in a row", () => {
    // Player 0 holds (0,0),(1,0); playing (2,0) makes exactly three.
    const state = stateWith([["0,0", 0], ["1,0", 0]], 0);
    const next = applyMove(state, { q: 2, r: 0 });

    expect(next.status.kind).toBe("loss");
    if (next.status.kind === "loss") {
      expect(next.status.loser).toBe(0);
      expect(next.status.line).toHaveLength(3);
    }
  });

  it("detects a three made by filling a gap (1 + gap + 1 -> 3)", () => {
    // Player 1 holds (0,0),(2,0); playing (1,0) makes (0,0),(1,0),(2,0).
    const state = stateWith([["0,0", 1], ["2,0", 1]], 1);
    const next = applyMove(state, { q: 1, r: 0 });
    expect(next.status.kind).toBe("loss");
    if (next.status.kind === "loss") {
      expect(next.status.loser).toBe(1);
    }
  });

  it("does not lose when a third stone is non-collinear", () => {
    const state = stateWith([["0,0", 0], ["1,0", 0]], 0);
    const next = applyMove(state, { q: 0, r: 1 });
    expect(next.status.kind).toBe("in_progress");
  });
});
```

- [ ] **Step 2: Run to verify the loss tests fail**

Run: `export PATH="$HOME/.bun/bin:$PATH" && bunx vitest run packages/engine/src/game.test.ts`
Expected: FAIL — the exactly-3 cases currently return `in_progress`.

- [ ] **Step 3: Add loss detection to `evaluate`**

In `packages/engine/src/game.ts`, replace the body of `evaluate` (keep the signature) with:
```ts
  let threeLine: readonly Axial[] | null = null;
  for (const dir of LINE_DIRECTIONS) {
    const run = runThrough(board, cell, dir, player);
    if (run.length >= 4) {
      return { kind: "win", winner: player, line: run };
    }
    if (run.length === 3 && threeLine === null) {
      threeLine = run;
    }
  }
  if (threeLine !== null) {
    return { kind: "loss", loser: player, line: threeLine };
  }
  return { kind: "in_progress" };
```

- [ ] **Step 4: Run to verify all tests pass**

Run: `export PATH="$HOME/.bun/bin:$PATH" && bunx vitest run packages/engine/src/game.test.ts`
Expected: PASS — win tests still green (the `>= 4` branch returns before the three check), loss tests now green.

- [ ] **Step 5: Commit**

```bash
git add packages/engine/src/game.ts packages/engine/src/game.test.ts
git commit -m "feat(engine): loss detection (exactly 3 in a row)

Co-authored-by: Copilot <223556219+Copilot@users.noreply.github.com>"
```

---

## Task 9: Draw detection (full board, no winner)

**Files:**
- Modify: `packages/engine/src/game.ts`, `packages/engine/src/game.test.ts`

Constructing a 61-cell draw by hand is impractical, so this is verified on a radius-1 board (7 cells). The sequence below fills all 7 cells such that no move ever makes a monochrome three, ending in a draw.

- [ ] **Step 1: Write the failing draw test**

Append to `packages/engine/src/game.test.ts`:
```ts
describe("applyMove — draw (full board, no winner)", () => {
  it("draws when a radius-1 board fills with no three-in-a-row", () => {
    let game = createGame({ swapRule: false, boardRadius: 1 });
    const moves: Array<{ q: number; r: number }> = [
      { q: 0, r: 0 },   // P0
      { q: 1, r: 0 },   // P1
      { q: -1, r: 0 },  // P0
      { q: 0, r: 1 },   // P1
      { q: 0, r: -1 },  // P0
      { q: 1, r: -1 },  // P1
      { q: -1, r: 1 },  // P0
    ];
    for (const move of moves.slice(0, 6)) {
      game = applyMove(game, move);
      expect(game.status.kind).toBe("in_progress");
    }
    game = applyMove(game, moves[6]!);
    expect(game.status.kind).toBe("draw");
    expect(getLegalMoves(game)).toEqual([]);
  });
});
```

- [ ] **Step 2: Run to verify the draw test fails**

Run: `export PATH="$HOME/.bun/bin:$PATH" && bunx vitest run packages/engine/src/game.test.ts`
Expected: FAIL — the final state is `in_progress`, not `draw`.

- [ ] **Step 3: Add the draw branch to `evaluate`**

Draw needs the board's total cell count, so `evaluate` now takes the radius.

1. Change the `evaluate` signature to add a `radius` parameter:
```ts
function evaluate(
  board: ReadonlyMap<string, Player>,
  cell: Axial,
  player: Player,
  radius: number,
): Status {
```
2. Replace the final `return { kind: "in_progress" };` of `evaluate` with:
```ts
  if (board.size === allCells(radius).length) {
    return { kind: "draw" };
  }
  return { kind: "in_progress" };
```
3. Update the call in `applyMove` to pass the radius:
```ts
  const status = evaluate(board, cell, player, state.ruleset.boardRadius);
```

- [ ] **Step 4: Run to verify all tests pass**

Run: `export PATH="$HOME/.bun/bin:$PATH" && bunx vitest run packages/engine/src/game.test.ts`
Expected: PASS — draw test green, all earlier tests still green.

- [ ] **Step 5: Commit**

```bash
git add packages/engine/src/game.ts packages/engine/src/game.test.ts
git commit -m "feat(engine): draw detection on a full board

Co-authored-by: Copilot <223556219+Copilot@users.noreply.github.com>"
```

---

## Task 10: Serialization (`serialize.ts`)

**Files:**
- Create: `packages/engine/src/serialize.ts`, `packages/engine/src/serialize.test.ts`
- Modify: `packages/engine/src/index.ts`

`GameState.board` is a `Map`, which is not JSON-serializable. Convex stores state as JSON, so the engine provides an explicit JSON round-trip.

- [ ] **Step 1: Write the failing test**

Create `packages/engine/src/serialize.test.ts`:
```ts
import { describe, expect, it } from "vitest";
import { applyMove, createGame } from "./game";
import { deserialize, serialize } from "./serialize";

describe("serialize / deserialize", () => {
  it("round-trips a game state through JSON", () => {
    let game = createGame();
    game = applyMove(game, { q: 0, r: 0 });
    game = applyMove(game, { q: 1, r: 1 });

    const json = JSON.stringify(serialize(game));
    const restored = deserialize(JSON.parse(json));

    expect(restored.toMove).toBe(game.toMove);
    expect(restored.status).toEqual(game.status);
    expect([...restored.board.entries()].sort()).toEqual(
      [...game.board.entries()].sort(),
    );
    expect(restored.history).toEqual(game.history);
    expect(restored.ruleset).toEqual(game.ruleset);
  });

  it("produces a value with no Map instances (pure JSON)", () => {
    const data = serialize(applyMove(createGame(), { q: 0, r: 0 }));
    expect(Array.isArray(data.board)).toBe(true);
    expect(JSON.parse(JSON.stringify(data))).toEqual(data);
  });
});
```

- [ ] **Step 2: Run to verify it fails**

Run: `export PATH="$HOME/.bun/bin:$PATH" && bunx vitest run packages/engine/src/serialize.test.ts`
Expected: FAIL — `Failed to resolve import "./serialize"`.

- [ ] **Step 3: Implement `serialize.ts`**

Create `packages/engine/src/serialize.ts`:
```ts
import type { Axial } from "./coords";
import type { GameState, Player, Ruleset, Status } from "./types";

export interface SerializedState {
  readonly ruleset: Ruleset;
  readonly board: ReadonlyArray<readonly [string, Player]>;
  readonly toMove: Player;
  readonly status: Status;
  readonly history: readonly Axial[];
}

export function serialize(state: GameState): SerializedState {
  return {
    ruleset: state.ruleset,
    board: [...state.board.entries()],
    toMove: state.toMove,
    status: state.status,
    history: state.history,
  };
}

export function deserialize(data: SerializedState): GameState {
  return {
    ruleset: data.ruleset,
    board: new Map(data.board),
    toMove: data.toMove,
    status: data.status,
    history: data.history,
  };
}
```

- [ ] **Step 4: Re-export from the package entry**

Append to `packages/engine/src/index.ts`:
```ts
export { deserialize, serialize } from "./serialize";
export type { SerializedState } from "./serialize";
```

- [ ] **Step 5: Run to verify it passes**

Run: `export PATH="$HOME/.bun/bin:$PATH" && bunx vitest run packages/engine/src/serialize.test.ts`
Expected: PASS — 2 tests green.

- [ ] **Step 6: Commit**

```bash
git add packages/engine/src/serialize.ts packages/engine/src/serialize.test.ts packages/engine/src/index.ts
git commit -m "feat(engine): JSON serialize/deserialize for game state

Co-authored-by: Copilot <223556219+Copilot@users.noreply.github.com>"
```

---

## Task 11: Convex-runtime compatibility smoke test (`convex-compat.test.ts`)

**Files:**
- Create: `packages/engine/src/convex-compat.test.ts`

Proves the engine bundles for a Node-free ESM target (the same constraint Convex's esbuild runtime enforces) and then executes the bundle. If any engine module ever imports a Node built-in (`fs`, `crypto`, …) or uses a non-portable global, the `platform: "neutral"` build fails and this test goes red.

- [ ] **Step 1: Write the test**

Create `packages/engine/src/convex-compat.test.ts`:
```ts
import { build } from "esbuild";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { describe, expect, it } from "vitest";

const here = dirname(fileURLToPath(import.meta.url));

describe("Convex-runtime compatibility", () => {
  it("bundles the engine for a Node-free ESM target and runs it", async () => {
    const result = await build({
      entryPoints: [join(here, "index.ts")],
      bundle: true,
      format: "esm",
      platform: "neutral", // no Node built-ins available, like Convex's runtime
      write: false,
      logLevel: "silent",
    });

    expect(result.errors).toHaveLength(0);

    const [output] = result.outputFiles;
    expect(output).toBeDefined();
    if (!output) throw new Error("esbuild produced no output");

    const dir = await mkdtemp(join(tmpdir(), "yavalath-engine-"));
    try {
      const outfile = join(dir, "engine.mjs");
      await writeFile(outfile, output.text);
      const mod = await import(pathToFileURL(outfile).href);

      const game = mod.createGame();
      const next = mod.applyMove(game, { q: 0, r: 0 });
      expect(next.board.size).toBe(1);
      expect(next.toMove).toBe(1);
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });
});
```

- [ ] **Step 2: Run the test**

Run: `export PATH="$HOME/.bun/bin:$PATH" && bunx vitest run packages/engine/src/convex-compat.test.ts`
Expected: PASS — the engine bundles with zero errors and the bundled `createGame`/`applyMove` execute.

- [ ] **Step 3: Sanity-check that the guard actually catches Node usage (manual, do not commit)**

Temporarily add `import "node:crypto";` to the top of `packages/engine/src/coords.ts`, then run the test again:
Run: `export PATH="$HOME/.bun/bin:$PATH" && bunx vitest run packages/engine/src/convex-compat.test.ts`
Expected: FAIL — esbuild reports it could not resolve `node:crypto` for `platform: "neutral"`. **Remove the temporary import** and re-run to confirm green again.

- [ ] **Step 4: Commit**

```bash
git add packages/engine/src/convex-compat.test.ts
git commit -m "test(engine): Convex-runtime (Node-free ESM) bundling smoke test

Co-authored-by: Copilot <223556219+Copilot@users.noreply.github.com>"
```

---

## Task 12: README, full CI pass, and pull request

**Files:**
- Create: `README.md`

- [ ] **Step 1: Write a project README**

Create `README.md`:
```markdown
# Yavalath

A modern, browser-based implementation of **Yavalath** — a two-player abstract
strategy game on a 61-cell hexagonal board.

> Place a stone each turn. Make **four or more in a row to win**, but making
> **exactly three in a row loses**. Fill the board with no line and it's a draw.

## Status

Rewrite in progress. See the design spec and implementation plans in
[`docs/superpowers/`](docs/superpowers/). The legacy 2016 implementation is
preserved on the `v1-legacy` branch.

## Monorepo layout

- `packages/engine` — `@yavalath/engine`: pure, dependency-free rules engine
  (board geometry, legal moves, win/loss/draw detection). Reused by the client
  AI and the (future) Convex backend.

## Development

This repo uses [Bun](https://bun.sh).

```bash
bun install      # install dependencies
bun run ci       # typecheck + lint + test (what CI runs)
bun run test     # run the test suite once
```
```

- [ ] **Step 2: Run the full CI locally**

Run: `export PATH="$HOME/.bun/bin:$PATH" && bun run ci`
Expected: PASS — `typecheck`, `lint`, and all Vitest tests (coords, game, serialize, convex-compat) green.

- [ ] **Step 3: Verify the engine's public surface is complete**

Run: `export PATH="$HOME/.bun/bin:$PATH" && bunx vitest run` and confirm the count includes every engine test file.
Expected: PASS — coords (6), game (placement/win/loss/draw), serialize (2), convex-compat (1) all green.

- [ ] **Step 4: Commit the README**

```bash
git add README.md
git commit -m "docs: project README for the Yavalath rewrite

Co-authored-by: Copilot <223556219+Copilot@users.noreply.github.com>"
```

- [ ] **Step 5: Push the branch and open the pull request**

Push the working branch and open a PR titled **"PR1: Monorepo foundation + tested rules engine"** describing: the legacy archive to `v1-legacy`, the Bun/TS/Vitest/ESLint toolchain + CI, the fully-tested `@yavalath/engine`, and the Convex-compat smoke test. Confirm CI is green on the PR.

---

## Definition of Done (PR1 exit criteria)

- [ ] Legacy app preserved on `v1-legacy`; working tree cleared of legacy files.
- [ ] `bun run ci` is green (typecheck + lint + test) locally and in GitHub Actions.
- [ ] `@yavalath/engine` implements and tests: board geometry (61 cells), legal
      moves, win (>= 4), loss (exactly 3), the 3-vs-4 precedence edge case, draw
      on a full board, winning/losing line reporting, immutability, and JSON
      serialization round-trip.
- [ ] The Convex-compat test proves the engine bundles for a Node-free ESM target
      and runs.
- [ ] The engine has zero runtime dependencies and uses no `Date`/random/Node APIs.

## Out of scope (deferred to later PRs)

- The compact mutable board representation with cheap `apply`/`unapply` for AI
  search — added in **PR3** when the AI needs it (the immutable `applyMove` here
  is the correctness reference it will be tested against). YAGNI until then.
- Neighbour helpers and rendering geometry — added in **PR2** with the SVG board.
- A real `convex dev` import against a live deployment — added in **PR4** when the
  Convex project is created; the esbuild test de-risks it now.
- Any UI, AI, Tailwind, Storybook, or backend code.
```
