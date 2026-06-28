# PR2 Implementation Plan — Web app, SVG board, pass-and-play, animations

Stacked on PR1 (`@yavalath/engine`). Branch: `sjwilczynski-yavalath-pr2-web-board`
(base = PR1 branch). Covers spec milestones **PR2a** (app shell + static board) and
**PR2b** (local pass-and-play + animations + persistence + undo).

## Conventions (read first)

- **Bun**: installed at `$HOME/.bun/bin`. Every shell command using `bun`/`bunx`
  MUST be prefixed: `export PATH="$HOME/.bun/bin:$PATH"`. Node is v18, no npm.
- **vitest is pinned to v3** for Node-18 compat — do not upgrade it.
- Commit after each task with the message given. Co-author trailer on every commit:
  `Co-authored-by: Copilot <223556219+Copilot@users.noreply.github.com>`
- `bun run ci` (root) = `typecheck && lint && test`. It must be green after every task.
- TDD: write the test/story first, watch it fail, implement until green.
- The engine is the **only** source of game rules. The web app must never
  re-implement win/loss/draw — it calls `@yavalath/engine`.

## Engineering decisions (deviations from a literal reading of the spec, with reasons)

1. **shadcn CLI is not used.** Instead: Tailwind v4 + a few small, fully-owned
   accessible components, using `@radix-ui/react-dialog` for the modal (focus trap,
   escape, ARIA done right). Rationale: the shadcn CLI adds `components.json`, path-
   alias, and registry friction inside a Bun monorepo for little gain; we still get
   "shadcn-style" owned components on Radix + Tailwind.
2. **CI-gating component tests run in jsdom** via Vitest + `@testing-library/react`
   (fast, reliable on Node 18). **Storybook 8** is set up for stories (visual review
   + a couple of play functions), but the browser-based Storybook Vitest addon is
   NOT placed on the `bun run ci` critical path (Playwright/Chromium is heavy and
   flaky in headless CI on Node 18). Stories must still typecheck and build. If
   wiring the Storybook browser test runner proves cheap, add it; otherwise it is a
   documented follow-up. This satisfies the spec's intent (component isolation +
   tested board) without a flaky browser dependency gating every commit.
3. **Cloudflare Pages deploy is prepared, not executed.** The build output + a
   `wrangler`/Pages config + documented deploy steps are delivered; the actual
   deploy needs the user's Cloudflare account and is a documented manual step (like
   PR4's Convex/Clerk credentials).

## Target file structure (added by this PR)

```
apps/web/
├── package.json              # @yavalath/web (private)
├── index.html
├── vite.config.ts            # react + tailwind v4 plugin
├── tsconfig.json             # extends root base; jsx: react-jsx, DOM libs
├── tailwind.css              # @import "tailwindcss"; @theme tokens; keyframes
├── src/
│   ├── main.tsx              # React 19 createRoot
│   ├── App.tsx               # page shell + layout
│   ├── board/
│   │   ├── hex.ts            # pixel geometry (axial -> svg points)  [pure]
│   │   ├── hex.test.ts
│   │   ├── Board.tsx         # SVG board: cells + pieces + highlights
│   │   ├── Board.test.tsx
│   │   ├── HexTile.tsx       # one beveled hex cell (+ optional piece)
│   │   └── Board.stories.tsx
│   ├── game/
│   │   ├── useLocalGame.ts   # engine wrapper: play/undo/restart/persist
│   │   ├── useLocalGame.test.ts
│   │   └── persistence.ts    # localStorage load/save of SerializedState
│   ├── ui/
│   │   ├── Button.tsx
│   │   ├── Dialog.tsx        # radix-based accessible dialog
│   │   ├── TurnIndicator.tsx
│   │   └── ResultsDialog.tsx
│   └── styles/animations.css # @keyframes (pop, bob, ring pulse, win glow)
├── .storybook/               # storybook 8 config (main.ts, preview.ts)
└── (deploy) public/_redirects, wrangler.toml or pages config
```

## Visual tokens (Warm Tabletop) — use exactly these as the baseline

Tailwind v4 `@theme` (in `tailwind.css`). Players: 0 = green, 1 = orange.

```css
@import "tailwindcss";

@theme {
  /* surface: wood/felt table */
  --color-table: #2b211a;          /* deep wood frame */
  --color-felt:  #355e4a;          /* felt playing surface (muted green) */
  --color-cell:  #e8d8be;          /* empty hex tile (warm bone) */
  --color-cell-edge: #cdb892;      /* tile bevel edge */

  /* players */
  --color-p0: #3f8a63;             /* green stone */
  --color-p0-hi: #69b98c;          /* green bevel highlight */
  --color-p0-lo: #2c6347;          /* green bevel shadow */
  --color-p1: #d36f2f;             /* orange stone */
  --color-p1-hi: #ef9a5f;
  --color-p1-lo: #a8521d;

  /* feedback */
  --color-legal: #f4ead2;          /* hover affordance on empty legal cell */
  --color-last:  #f0c419;          /* last-move ring */
  --color-win:   #ffe066;          /* winning-line glow */
  --color-loss:  #c0392b;          /* losing-line glow */
}
```

Pieces are **beveled hex tiles**, not circles: each piece is a hexagon filled with a
radial/linear gradient from `--color-pX-hi` (top-left) to `--color-pX-lo` (bottom-
right) with a subtle inner stroke, so it reads as seated and tactile.

## Animations (pure CSS, in `styles/animations.css`) — gate ALL behind reduced-motion

```css
@keyframes stone-pop {
  0%   { transform: scale(0.2); opacity: 0; }
  70%  { transform: scale(1.08); opacity: 1; }
  100% { transform: scale(1); }
}
@keyframes last-bob {
  0%,100% { transform: translateY(0); }
  50%     { transform: translateY(-1.5%); }
}
@keyframes ring-pulse {
  0%,100% { opacity: 0.45; }
  50%     { opacity: 1; }
}
@keyframes win-glow {
  0%,100% { filter: drop-shadow(0 0 0 var(--color-win)); }
  50%     { filter: drop-shadow(0 0 6px var(--color-win)); }
}
.stone        { animation: stone-pop 220ms ease-out both; transform-origin: center; }
.last-move    { animation: last-bob 1.8s ease-in-out infinite; }
.last-ring    { animation: ring-pulse 1.8s ease-in-out infinite; }
.win-cell     { animation: win-glow 1.2s ease-in-out infinite; }
.legal:hover  { fill: var(--color-legal); cursor: pointer; }

@media (prefers-reduced-motion: reduce) {
  .stone, .last-move, .last-ring, .win-cell { animation: none !important; }
}
```

---

## Task 1 — Scaffold `apps/web` (Vite + React 19 + TS), green CI

**Goal:** an empty-but-real React 19 app in the Bun workspace; root `bun run ci` green.

Steps:
1. Add `apps/web` to the Bun workspace. Root `package.json` `workspaces` already
   includes `packages/*`; add `"apps/*"`.
2. Create `apps/web/package.json` (private, name `@yavalath/web`) with:
   - deps: `react@^19`, `react-dom@^19`, `@yavalath/engine@workspace:*`,
     `@radix-ui/react-dialog`.
   - devDeps: `vite@^6`, `@vitejs/plugin-react@^4`, `tailwindcss@^4`,
     `@tailwindcss/vite@^4`, `@types/react@^19`, `@types/react-dom@^19`,
     `@testing-library/react`, `@testing-library/jest-dom`,
     `@testing-library/user-event`, `jsdom`.
   - scripts: `dev: vite`, `build: vite build`, `preview: vite preview`.
3. `index.html`, `src/main.tsx` (React 19 `createRoot`), `src/App.tsx` (a placeholder
   `<h1>Yavalath</h1>` shell), `vite.config.ts` (`@vitejs/plugin-react` +
   `@tailwindcss/vite`), `apps/web/tsconfig.json` extending `tsconfig.base.json`
   with `jsx: "react-jsx"`, `lib: ["ES2022","DOM","DOM.Iterable"]`, `types` cleared
   of Node for app code as appropriate.
4. Add `apps/web` to the root `tsconfig.json` references/`include` so `tsc --noEmit`
   typechecks it. Ensure ESLint covers `apps/web` (add React-aware config: install
   `eslint-plugin-react-hooks` and `eslint-plugin-react-refresh`; add a flat-config
   block for `apps/web/**` with the hooks rules). Keep the engine's purity override
   intact.
5. Configure Vitest to use **jsdom** for `apps/web` tests only. Prefer
   `test.environmentMatchGlobs: [["apps/web/**", "jsdom"]]` in the root
   `vitest.config.ts`; if that fights vitest v3, fall back to a top-of-file
   `// @vitest-environment jsdom` docblock in each web test. Add
   `@testing-library/jest-dom` matchers via a `vitest.setup.ts` (setupFiles).
6. Add one trivial smoke test `apps/web/src/App.test.tsx` that renders `<App/>` and
   asserts the heading is in the document (proves jsdom + RTL wired).
7. `bun install`, then `export PATH="$HOME/.bun/bin:$PATH" && bun run ci` → green.
   Also verify `bun run --filter @yavalath/web build` produces `dist/`.

Commit: `feat(web): scaffold React 19 + Vite + Tailwind v4 app in the workspace`

Acceptance: app builds; `<App/>` smoke test green; root CI green; engine untouched.

---

## Task 2 — Tailwind v4 Warm Tabletop theme

**Goal:** theme tokens + base page styling; the shell looks like a warm tabletop.

Steps:
1. Create `apps/web/tailwind.css` with the `@import "tailwindcss"` + `@theme` block
   from "Visual tokens" above, and import it in `main.tsx`.
2. Create `src/styles/animations.css` with the keyframes block above; import it too.
3. Style `App.tsx` shell: full-height felt surface inside a wood frame, centered
   layout, a header with the title and a short tagline, a slot for the board, and a
   controls row placeholder. Use the theme color tokens (`bg-table`, `bg-felt`,
   etc. — confirm Tailwind v4 exposes the `--color-*` tokens as utilities; if a
   token isn't auto-mapped, use arbitrary values `bg-[var(--color-felt)]`).
4. Respect `prefers-reduced-motion` globally (the media query in animations.css).
5. No new tests required; keep the App smoke test green. Manually verify
   `bun run --filter @yavalath/web build` succeeds.

Commit: `feat(web): Warm Tabletop theme tokens, base layout, animation keyframes`

Acceptance: build green; CI green; shell renders with themed colors (verify by
reading the built CSS contains the token values).

---

## Task 3 — Hex pixel geometry module (`hex.ts`) [TDD, pure]

**Goal:** convert engine axial coords to SVG geometry. Pure, no React/DOM.

Contract (`apps/web/src/board/hex.ts`):
```ts
import type { Axial } from "@yavalath/engine";
export const HEX_SIZE: number;                 // circumradius in svg units
export type Point = { x: number; y: number };
// pointy-top axial -> pixel center
export function axialToPixel(cell: Axial, size?: number): Point;
// the 6 corner points of the hex at a given center, as an SVG points string
export function hexCorners(center: Point, size?: number): Point[];
export function hexPointsAttr(center: Point, size?: number): string; // "x1,y1 x2,y2 ..."
// bounding box of a whole board (radius) so the <svg> viewBox can be computed
export function boardViewBox(radius: number, size?: number):
  { minX:number; minY:number; width:number; height:number };
```
Use the standard pointy-top axial→pixel formulas:
`x = size * sqrt(3) * (q + r/2)`, `y = size * 3/2 * r`.

Tests (`hex.test.ts`, jsdom not required but fine):
- `axialToPixel({q:0,r:0})` is the origin `{x:0,y:0}`.
- Neighboring cells are exactly one hex apart (distance ≈ `size*sqrt(3)`).
- `hexCorners` returns 6 distinct points roughly `size` from the center.
- `boardViewBox(4)` is symmetric about the origin and large enough to contain the
  corner cells (e.g. width/height > 8*size). Use `@yavalath/engine`'s `allCells(4)`
  to assert every cell center + its corners fall inside the computed viewBox.

Commit: `feat(web): axial->pixel hex geometry module with tests`

Acceptance: hex tests green; CI green.

---

## Task 4 — Static SVG board + beveled hex tiles (PR2a exit)

**Goal:** render the real 61-cell board with seated beveled tiles and (optional)
pieces. No interaction yet beyond rendering props.

Components:
- `HexTile.tsx` — props `{ cell: Axial; center: Point; piece?: Player; isLast?: boolean;
  isWinLine?: boolean; isLossLine?: boolean; isLegal?: boolean; onSelect?(cell): void }`.
  Renders the empty tile `<polygon>` (fill `--color-cell`, stroke `--color-cell-edge`
  for bevel). If `piece` is set, renders a second beveled hex `<polygon>` with the
  player gradient + the `.stone` class. Renders the last-move ring and win/loss glow
  classes when those flags are set. Adds `.legal` class + `role="button"` +
  `aria-label` when selectable and empty.
- `Board.tsx` — props `{ state: GameState; lastMove?: Axial; onSelect?(cell): void }`.
  Computes viewBox via `boardViewBox`, maps `allCells(radius)` to `HexTile`s,
  derives `piece` from `state.board`, derives win/loss line membership from
  `state.status.line`, marks legal cells from `getLegalMoves(state)`. Provide SVG
  `<defs>` gradients/filters for the two player bevels.
  Accessibility: the `<svg>` has `role="group"` and `aria-label="Yavalath board"`;
  each selectable cell is keyboard-focusable (`tabIndex=0`) and activatable by
  Enter/Space.

Tests (`Board.test.tsx`, jsdom + RTL):
- Renders exactly **61** cell polygons for a fresh radius-4 game.
- Given a state with two placed stones, renders 2 pieces with the correct
  player-colored class/fill.
- Given a terminal `loss` state, the cells on `status.line` carry the loss-glow class.
- Clicking an empty legal cell calls `onSelect` with that cell's coords; clicking an
  occupied cell does not.
- A radius-1 board (`createGame({ swapRule:false, boardRadius:1 })`) renders 7 cells
  (keeps the test cheap and proves radius-driven rendering).

Story (`Board.stories.tsx`): a default empty board, a mid-game board, and a
terminal losing-line board. Stories must typecheck and build.

Commit: `feat(web): SVG board with beveled hex tiles, highlights, and stories`

Acceptance (PR2a exit): board renders 61 cells; component tests green; CI green;
`bun run --filter @yavalath/web build` green.

---

## Task 5 — `useLocalGame` hook: play / undo / restart / persist [TDD]

**Goal:** the stateful glue between the board and the engine for hot-seat play.

Contract (`apps/web/src/game/useLocalGame.ts`):
```ts
export interface LocalGame {
  state: GameState;
  lastMove?: Axial;
  play(cell: Axial): void;       // ignores illegal cells / game-over
  undo(): void;                  // revert last move (no-op at start)
  restart(): void;               // fresh game, clears persistence
  canUndo: boolean;
}
export function useLocalGame(): LocalGame;
```
- `play` calls `applyMove`; on an illegal/occupied cell or finished game it is a
  no-op (never throws to the UI — guard with `getLegalMoves`/status first).
- `undo` pops the last move by rebuilding from history (replay `createGame` +
  `applyMove` over `history.slice(0,-1)`), since the engine is immutable and has no
  `unapply`. Update `lastMove` accordingly.
- Persistence (`persistence.ts`): on every state change, save
  `serialize(state)` to `localStorage` under a versioned key
  (`yavalath:localgame:v1`). On mount, attempt to `deserialize` and resume; on parse
  failure, start fresh. `restart` clears the key.

Tests (`useLocalGame.test.ts`, jsdom, `@testing-library/react` `renderHook` + `act`):
- Playing a legal cell advances `toMove` and sets `lastMove`.
- Playing an occupied cell is a no-op.
- Playing after the game is over is a no-op.
- `undo` after one move returns to the initial empty state; `canUndo` is false at
  start, true after a move.
- A losing 3-in-a-row sequence drives `state.status.kind === "loss"`.
- Persistence: after moves, a fresh `renderHook` (same jsdom localStorage) resumes
  the same board/history; `restart` clears it and a subsequent mount starts empty.
  (Ensure `localStorage` is available in jsdom; clear it between tests.)

Commit: `feat(web): useLocalGame hook with undo and localStorage persistence`

Acceptance: hook tests green; CI green.

---

## Task 6 — Wire interaction into the board

**Goal:** clicking the board actually plays moves; the last move and end-state are
reflected visually.

Steps:
1. In `App.tsx`, use `useLocalGame`, render `<Board state lastMove onSelect={play} />`.
2. Pass `lastMove` so the last placed stone gets the bob + ring.
3. When `state.status.kind` is terminal, stop accepting input (Board already only
   marks legal cells; ensure `onSelect` is gated) and surface the result (Task 7).
4. Add a `TurnIndicator` showing whose turn it is (green/orange), or the result.
5. Extend `Board.test.tsx` (or an `App.test.tsx`) with an interaction test: clicking
   a sequence of cells updates the rendered pieces and the turn indicator.

Commit: `feat(web): interactive pass-and-play wired to the board`

Acceptance: interaction test green; CI green; manual build green.

---

## Task 7 — App chrome: controls + accessible results dialog

**Goal:** the surrounding UI — new game, undo, restart, and an end-of-game dialog.

Components (`src/ui/`):
- `Button.tsx` — themed, accessible `<button>` (focus ring, disabled state).
- `Dialog.tsx` — thin wrapper over `@radix-ui/react-dialog` (overlay + content +
  title + description + close), themed.
- `ResultsDialog.tsx` — opens when `status` is terminal; shows
  win/loss/draw message (name the winner/loser by color), a "Play again" button
  (calls `restart`) and a "Close" to inspect the final board.
- A controls row: New Game (restart), Undo (disabled when `!canUndo`).

Tests:
- ResultsDialog: when given a `win` status it shows the winner and "Play again"
  triggers the callback; it is not in the DOM for an `in_progress` status.
- Undo button is disabled at game start, enabled after a move (RTL).
- Dialog is accessible: has a role `dialog`, a title, and is closable by Escape
  (Radix provides this — assert `role="dialog"` and that the title text renders).

Commit: `feat(web): controls and accessible results dialog`

Acceptance: UI tests green; CI green.

---

## Task 8 — Animations + reduced-motion polish

**Goal:** the "fun CSS" — make placement and end-states feel alive.

Steps:
1. Ensure the `.stone` pop plays on newly placed pieces (key the piece element by
   cell so React mounts a fresh node → animation runs). The last move gets
   `.last-move` (bob) and an overlaid `.last-ring` ring element.
2. Winning line cells get `.win-cell` glow; losing line cells get a loss glow
   (reuse `win-glow` keyframe with `--color-loss`).
3. Legal empty cells get the `.legal` hover affordance; add a brief press/active
   transform on pointer-down.
4. Verify reduced-motion: add a test (jsdom can't truly test CSS animation, so
   assert the *classes* are applied on the right cells: last-move cell has
   `last-move`, win-line cells have `win-cell`). The reduced-motion media query is
   verified by reading the built CSS for the `@media (prefers-reduced-motion: reduce)`
   block.
5. Add Storybook stories demonstrating: a freshly placed stone, a last-move ring, a
   winning line, a losing line.

Commit: `feat(web): stone pop, last-move bob+ring, win/loss glow, reduced-motion`

Acceptance: class-application tests green; CI green; stories build.

---

## Task 9 — Interaction & accessibility tests (consolidation)

**Goal:** lock behavior with a few higher-level tests.

Tests (RTL + `user-event`):
- Play a full short game to a **loss** by clicking cells; assert the ResultsDialog
  shows the correct loser, then "Play again" resets to an empty 61-cell board.
- **Undo** mid-game removes the last stone and restores the turn.
- **Keyboard**: focus a legal cell and press Enter to place a stone (proves
  keyboard play + ARIA wiring).
- **Persistence**: after a couple of moves, unmount and remount `<App/>`; the board
  resumes (same pieces). `restart` clears it.

Commit: `test(web): interaction, keyboard, and persistence coverage`

Acceptance: all green; CI green.

---

## Task 10 — Cloudflare Pages deploy prep + README

**Goal:** make the app deployable to Cloudflare Pages and document the steps.
Do NOT attempt the live deploy (needs the user's Cloudflare account).

Steps:
1. Add SPA fallback for Pages: `apps/web/public/_redirects` with `/*  /index.html  200`.
2. Add a `wrangler.toml` (or document the Pages dashboard settings) with build
   command `bun run --filter @yavalath/web build` and output dir `apps/web/dist`.
   Note Pages' Bun support / or fall back to `bunx vite build`.
3. Update root `README.md`: a "Play locally" section (`bun install`,
   `bun run --filter @yavalath/web dev`) and a "Deploy (Cloudflare Pages)" section
   with the exact dashboard/wrangler steps and the env var placeholder for PR4
   (`VITE_CONVEX_URL`, not used yet).
4. Verify a production build: `bun run --filter @yavalath/web build` →
   `apps/web/dist/index.html` exists and references hashed assets.

Commit: `docs(web): Cloudflare Pages deploy config and run/deploy instructions`

Acceptance: build produces a deployable `dist/`; README documents local run + deploy;
CI green.

---

## Definition of Done (PR2 exit criteria)

- [ ] React 19 + Vite + Tailwind v4 app in the Bun workspace; `bun run ci` green
      (typecheck + lint + jsdom tests) locally and in GitHub Actions.
- [ ] SVG board renders the real 61-cell hexagon with seated **beveled hex tiles**
      and the Warm Tabletop palette; radius-driven (radius-1 renders 7).
- [ ] Full local **pass-and-play**: click or keyboard to place, turn indicator,
      legal-move affordances, last-move bob + ring, win/loss line highlight, draw.
- [ ] **Undo** and **localStorage** resume work and are tested.
- [ ] All motion gated behind `prefers-reduced-motion: reduce`.
- [ ] Accessible results dialog (Radix), controls (new game / undo).
- [ ] Storybook stories for the board + states build and typecheck.
- [ ] App produces a deployable Cloudflare Pages `dist/`; deploy steps documented.

## Out of scope (later PRs)

- AI opponent, Web Worker, difficulty picker — **PR3**.
- Convex online play, Clerk auth, persisted online stats — **PR4**.
- Wiring the Storybook browser Vitest addon into CI (documented follow-up if heavy).
- The actual Cloudflare deploy (needs the user's account).
