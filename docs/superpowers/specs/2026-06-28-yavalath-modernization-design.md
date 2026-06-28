# Yavalath Modernization — Design Spec

**Date:** 2026-06-28
**Status:** Approved design, pre-implementation
**Repo:** sjwilczynski/Yavalath

## 1. Background & Motivation

Yavalath is a two-player abstract strategy game played on a hexagonal board of 61
cells (hex-hex board, radius 4). It is notable for being one of the first games
designed by a computer (Cameron Browne's evolutionary algorithm, via the Ludii
project). Rules:

- Players alternate placing a stone of their colour on any empty cell.
- A player who makes **4 (or more) of their colour in a row wins**.
- A player who makes **exactly 3 in a row** (without simultaneously making 4)
  **loses** immediately.
- If the board fills with no winner, the game is a **draw**.

The existing implementation (circa 2016–2019) is a single ~480-line `app.js`
Express + socket.io server with EJS views, hand-rolled hex math, plaintext
passwords in Postgres, fixed in-memory rooms, no tests, no AI, and a dead Heroku
deployment. The stack (Node 7, socket.io 1.x) is fully end-of-life.

The goal is a **clean rewrite in the same repo** that turns this into a polished
**portfolio piece**: visually modern, genuinely fun to play instantly against a
strong AI, with secure accounts and online multiplayer following shortly after.

## 2. Goals & Non-Goals

### Goals
- A visitor can open the link and **immediately play vs a smart AI** or
  pass-and-play locally — no signup, no waiting for an opponent.
- Modern, warm "tabletop" aesthetic with **beveled hex-tile** pieces and
  tasteful, pure-CSS animations.
- A small, **heavily-tested, backend-agnostic** game-rules engine reused by both
  the client AI and (later) the server.
- A custom **minimax + alpha-beta AI** with a Yavalath-specific heuristic and
  selectable difficulty — the interview-worthy centerpiece.
- Secure **accounts + persistent stats + online realtime multiplayer** as a fast
  follow, with **no rewrite** required of the core.
- Strong engineering signals: TypeScript strict, CI, Storybook, accessibility.

### Non-Goals
- Not a general game platform; Yavalath only.
- No mobile native apps (responsive web only).
- No ranking/ELO/tournaments in the initial scope (possible future work).
- No spectator mode in the initial scope (possible future work).

## 3. Decisions Made (and why)

| Decision | Choice | Rationale |
|---|---|---|
| Approach | Clean rewrite, same repo | Stack is fully EOL; code is small. Archive old code to `v1-legacy` branch. |
| Frontend | **React 19 + TypeScript** | Largest ecosystem, best portfolio value, first-class everything. |
| Build/dev | **Vite** | Fast, standard, pairs with Vitest + Storybook. |
| Package manager / runtime | **Bun** (incl. workspaces, script runner) | Fast, modern, single tool. Convex CLI runs via `bunx`. |
| Test runner | **Vitest** (not `bun test`) | Vite-native and integrates with Storybook's component-test addon. This is the deliberate Bun exception. |
| UI styling | **Tailwind CSS v4** + **shadcn/ui** (as needed) | Tailwind for layout/chrome and warm theme tokens; shadcn for dialogs/dropdowns/toasts. Board stays bespoke SVG + CSS keyframes. |
| Component workshop & UI tests | **Storybook** + Storybook **Vitest addon** | Stories double as interaction + a11y tests in a real browser. |
| Play modes | Local-first (vs-AI + pass-and-play), then online | Portfolio link must "just work"; local needs no backend. |
| AI | Custom **minimax + alpha-beta + Yavalath heuristic**, in a **Web Worker** | Strong play, great to explain; Worker keeps UI responsive. |
| Game rules library | **Write our own** pure-TS `@yavalath/engine` | Game is simple (~200–300 lines). boardgame.io is effectively abandoned (TS 3.x, last feature work ~2022). Owning it is a stronger signal and less code. |
| Hex math | Own ~50-line module (Red Blob Games axial coords) | Fixed 61-cell board; avoids the stale `honeycomb-grid` dependency. |
| Backend (Phase 2) | **Convex + Clerk** | Free tier never sleeps (portfolio always live); reactive mutation/query model is ideal for turn-based (a move = a mutation, both clients re-render automatically — no socket code). Clerk for production-grade auth (Convex Auth still beta). |
| Auth | **Clerk** (no plaintext passwords) | Secure from day one; free 10k MAU. |
| Deployment | Static host (Vercel/Netlify/Pages) for the app; Convex managed cloud for backend | $0 at portfolio scale, always-on. |

### Engines/libraries considered and rejected
- **boardgame.io** (core or server): abandoned; for a phase-less 2-player game it
  adds more wiring than writing the rules. Server is serverless-incompatible.
- **Colyseus / PartyKit / Durable Objects**: viable realtime servers, but Convex
  subsumes DB + auth-integration + realtime in one managed, always-on, free
  service — simpler for a solo dev.
- **Supabase**: free tier **pauses after ~7 days idle** (≈30s cold start) — a real
  liability for a portfolio link — or $25/mo to avoid it.
- **Ludii**: same lineage as Yavalath and a great correctness/AI reference, but
  Java/JVM and not embeddable in a browser app. Reference only, not a dependency.

## 4. Architecture

A Bun-workspaces monorepo isolating the backend-agnostic core from the app.

```
yavalath/
├── packages/
│   ├── engine/        # @yavalath/engine — pure rules + hex math, no I/O
│   └── ai/            # @yavalath/ai — minimax + heuristic, depends on engine
├── apps/
│   └── web/           # React 19 + Vite + Tailwind + Storybook
│       └── convex/    # (Phase 2) Convex functions: mutations = moves
└── (root tooling: Bun, Vitest, ESLint, Prettier, CI)
```

```mermaid
graph TD
    E["@yavalath/engine<br/>state, legal moves, win/lose/draw<br/>pure functions, fully tested"]
    AI["@yavalath/ai<br/>minimax + alpha-beta + heuristic"]
    W["apps/web (React 19)<br/>SVG board, animations,<br/>local play, AI in Web Worker"]
    C["convex/ (Phase 2)<br/>move mutations, reactive sync,<br/>match history"]
    K["Clerk (Phase 2)<br/>accounts/auth"]

    E --> AI
    E --> W
    AI --> W
    E --> C
    AI -. optional bot .-> C
    K --> C
    C --> W
```

### Module responsibilities

- **`@yavalath/engine`** — The single source of truth for rules.
  - Board representation, coordinate system (axial), neighbour/line helpers.
  - `createGame()`, `getLegalMoves(state)`, `applyMove(state, cell)`,
    `getStatus(state)` → `in_progress | win | loss | draw` with the winning line.
  - Pure, deterministic, serializable, zero dependencies, zero I/O.
  - **Used identically client-side (AI) and server-side (Convex).**
- **`@yavalath/ai`** — Opponent logic. Depends only on `@yavalath/engine`.
  - Minimax with alpha-beta pruning; Yavalath heuristic (threats: own near-4s,
    forced-3 traps, blocking opponent 4s, avoiding self-3).
  - Difficulty = search depth / heuristic richness (e.g. Easy/Medium/Hard).
  - Exposes a simple `chooseMove(state, difficulty)`; runs in a Web Worker.
- **`apps/web`** — Presentation + interaction.
  - SVG board rendering, Warm Tabletop theme, beveled hex-tile pieces.
  - Pure-CSS animations; `prefers-reduced-motion` aware.
  - Local game orchestration (vs-AI, pass-and-play), local stats.
  - Phase 2: Clerk sign-in, Convex-backed online rooms + persisted stats.
- **`convex/`** (Phase 2) — Authoritative online play + persistence.
  - `games` table (board state, turn, players, status); `matchHistory` table.
  - Move = a Convex mutation that calls `@yavalath/engine` to validate and
    advance; subscribers (both players) re-render via reactive `useQuery`.
  - Room codes for invites; Clerk identity gates mutations.

## 5. Visual & Animation Design

- **Direction:** Warm Tabletop — wood/felt surface, green (#3f8a63 family) vs
  orange (#d36f2f family) players, echoing the original palette.
- **Pieces:** **Beveled hex tiles** that seat into each cell (no floating
  circles), giving a satisfying, tactile drop. (Chosen over plain circles,
  carved stones, faceted gems, and a flat "modern" look during visual review.)
- **Rendering:** SVG board (crisp at any scale, per-cell animation friendly),
  driven by a ~50-line axial-coordinate module.
- **Animations (pure CSS `@keyframes`/transitions):**
  - Stones **pop** in on placement.
  - The **last move bobs** gently and **pulses a ring**.
  - The **winning line** gets a celebratory highlight.
  - Hover/press feedback on legal cells.
  - All motion gated behind `prefers-reduced-motion: reduce`.
- **Chrome:** Tailwind + shadcn for header, controls, turn indicator, dialogs
  (new game, difficulty, results), toasts.

## 6. Delivery Plan (one PR per phase)

### PR1 — Foundation + engine
- Archive existing code to a `v1-legacy` branch; reset `master`/working branch to
  the new structure.
- Monorepo scaffolding: Bun workspaces, TypeScript (strict), Vitest, ESLint,
  Prettier, GitHub Actions CI (typecheck + lint + test).
- Implement and **fully unit-test `@yavalath/engine`**: board, legal moves, the
  subtle "exactly-3 loses but 4 wins (even if a 4 also contains a 3)" rule,
  draw on full board, winning-line reporting.
- No UI yet. Exit criteria: `bun run ci` green; engine coverage high.

### PR2 — Local game, polished (the live portfolio link)
- React 19 + Vite app; Tailwind v4 theme (Warm Tabletop tokens); shadcn baseline.
- SVG board + axial hex module; beveled hex-tile pieces; all CSS animations;
  responsive; reduced-motion support.
- **Pass-and-play** hot-seat mode; turn indicator; new-game/restart; results.
- Storybook for board + key components, with Vitest-addon interaction + a11y
  tests.
- Deploy as a **static site**. Exit criteria: playable, animated, deployed,
  CI green, Storybook tests pass.

### PR3 — AI opponent
- `@yavalath/ai`: minimax + alpha-beta + heuristic; difficulty levels; unit tests
  (never plays into a forced loss; blocks opponent 4s; takes winning 4s).
- Run AI in a **Web Worker**; difficulty picker UI; vs-AI mode.
- Local stats (win/loss vs AI) in `localStorage`.
- Exit criteria: smooth vs-AI play, UI never blocks, AI tests green.

### PR4 — Backend: accounts + online
- Convex project + schema (`games`, `matchHistory`); move mutation reuses
  `@yavalath/engine`.
- Clerk auth; gate mutations by identity; play instantly as guest, sign in to
  persist.
- Online realtime rooms via reactive queries; shareable **room codes**;
  reconnection handling; persisted match history + stats.
- Deploy. Exit criteria: two browsers can play online; stats persist; auth secure.

## 7. Testing Strategy

- **Engine & AI** (pure): the bulk of automated tests live here.
  - Engine: legal moves, win (≥4), loss (exactly 3), the 3-vs-4 edge case, draw,
    winning-line correctness, immutability/serializability.
  - AI: forced-win takes, forced-loss avoidance, opponent-4 blocking, determinism
    given a seed/depth.
- **UI**: Storybook stories as the source of truth; interaction + accessibility
  tests via the Storybook **Vitest addon** (runs in a real browser).
- **CI**: GitHub Actions runs typecheck + lint + Vitest (unit + Storybook) on
  every PR. Phase 2 adds basic Convex function tests where practical.

## 8. Quality, Security & Accessibility

- TypeScript **strict** across all packages.
- **No plaintext passwords** — auth via Clerk (the original stored passwords in
  plaintext; this is explicitly fixed).
- Authoritative server validation in Phase 2 (moves validated by the engine
  inside Convex mutations; clients cannot forge state).
- Accessibility: full keyboard play, ARIA roles/labels on the board and controls,
  visible focus, `prefers-reduced-motion` support, sufficient colour contrast.
- A real README with animated GIFs and a short architecture note.

## 9. Risks & Mitigations

| Risk | Mitigation |
|---|---|
| AI too slow / blocks UI | Web Worker; alpha-beta pruning; cap depth per difficulty; iterative deepening if needed. |
| Bun + Storybook/Convex rough edges | Keep Vitest for tests; use `bunx` for Convex; validate toolchain in PR1. |
| Convex vendor lock-in | Game logic stays portable pure TS in `@yavalath/engine`; only the thin transport layer is Convex-specific; self-host escape exists. |
| Tailwind v4 / shadcn / React 19 compat | Pin known-good versions in PR1; shadcn supports React 19 + Tailwind v4. |
| Rules subtlety (3-loses/4-wins) | Encoded as explicit, well-named tests before implementation. |

## 10. Future Work (out of scope now)
- ELO/rankings and matchmaking.
- Spectator mode and shareable replays (the engine's move log enables this).
- Additional AI strategies (e.g. MCTS) as an alternate "personality".
- Convex Auth migration if/when it leaves beta (drop Clerk dependency).
