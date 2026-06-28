# Yavalath Modernization — Design Spec

**Date:** 2026-06-28
**Status:** Approved design, pre-implementation (rubber-duck reviewed; deployment + AI-difficulty decisions folded in)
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
| AI | Custom **iterative-deepening minimax + alpha-beta + Zobrist transposition table + Yavalath heuristic**, in a **Web Worker** | Strong play under a time budget, great to explain. Plain depth-fixed minimax can't reach useful depth at Yavalath's ~61 branching factor, so AI is treated as a real **performance-engineering** task (move ordering, TT, compact board rep), not a toy. |
| AI difficulty | **3 levels — Casual / Skilled / Expert** — defined by a multi-axis config (time budget, depth cap, transposition table, blunder rate), all above a shared **competence floor** | Difficulty is depth + time + heuristic richness + controlled randomness, not depth alone. The floor (never self-3, always take an immediate winning 4) stops any level feeling *broken*. |
| Ruleset / swap rule | **No swap (pie) rule initially**, but modelled behind a `ruleset` constant in the engine | Keeps first-move-advantage handling explicit and simple; the constant leaves room for a swap variant later without an engine rewrite. |
| Game rules library | **Write our own** pure-TS `@yavalath/engine` | Game is simple (~200–300 lines). boardgame.io is effectively abandoned (TS 3.x, last feature work ~2022). Owning it is a stronger signal and less code. |
| Hex math | Own ~50-line module (Red Blob Games axial coords) | Fixed 61-cell board; avoids the stale `honeycomb-grid` dependency. |
| Backend (Phase 2) | **Convex + Clerk** | Free tier never sleeps (portfolio always live); reactive mutation/query model is ideal for turn-based (a move = a mutation, both clients re-render automatically — no socket code). Clerk for production-grade auth (Convex Auth still beta). |
| Auth | **Clerk** (no plaintext passwords) | Secure from day one; free 10k MAU. |
| Deployment | **Cloudflare Pages** (frontend static host) + **Convex** managed cloud (backend) | All free at portfolio scale, always-on, **unlimited bandwidth**, commercial-OK. Host is Convex-agnostic: integration is just a `VITE_CONVEX_URL` env var plus an optional `convex deploy` build step — no lock-in to a specific host. |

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
  - `createGame(ruleset?)`, `getLegalMoves(state)`, `applyMove(state, cell)`,
    `getStatus(state)` → `in_progress | win | loss | draw` with the winning line.
  - A `ruleset` constant carries variant flags (e.g. `swapRule: false`) so future
    variants don't require an engine rewrite.
  - Pure, deterministic, serializable, **zero dependencies**, zero I/O.
  - **Convex-runtime safe by construction:** ESM only, no `Date`/`Math.random`/
    Node built-ins/dynamic imports; an explicit package `exports` map. This lets
    the *same* package be bundled by Vite (client AI) and esbuild (Convex) — proven
    by an early smoke test (see PR1).
  - **Performance-aware shape:** static board data (cells, neighbours, all
    win-line segments) is precomputed once; provides a cheap `apply`/`unapply`
    (or fast clone) so the AI can explore thousands of nodes without per-move
    allocation churn. Public API stays immutable/serializable; the fast path is an
    internal detail.
- **`@yavalath/ai`** — Opponent logic. Depends only on `@yavalath/engine`.
  - **Iterative-deepening** minimax with alpha-beta pruning under a **time budget**
    (not a fixed depth): search depth 1, 2, 3… until the budget expires, returning
    the best move from the deepest completed iteration.
  - **Move ordering** (the biggest pruning win): immediate winning 4s → blocks of
    opponent 4s → self-3 avoidance → threat-creating moves → centre-ward bias.
  - **Zobrist transposition table** to reuse evaluations of repeated positions.
  - **Yavalath heuristic:** own near-4 threats, forced-3 traps, blocking opponent
    4s, never walking into a self-3, tempo/centre control.
  - **Difficulty model** — a config the search reads, with a shared *competence
    floor* (every level: never self-3 unless it makes 4; always take an immediate
    winning 4):
    - `Casual` — depth ≈ 2, ~150 ms, no TT, **blunderRate ≈ 0.35** (sometimes
      plays a legal non-best move on purpose; blocking not guaranteed). Beatable
      by a beginner.
    - `Skilled` — depth ≈ 4, ~500 ms, TT on, blunderRate ≈ 0.05; always blocks an
      immediate opponent win, sees short tactics.
    - `Expert` — depth ≈ 6–8 via iterative deepening, ~1200 ms, TT on,
      blunderRate = 0; finds forced-win traps within the horizon.
  - Exposes `chooseMove(state, difficulty) → { move, stats }` where `stats`
    (depth reached, nodes, elapsed) powers a dev-only "under the hood" panel.
  - Runs in a **Web Worker** behind a small protocol: each request carries a
    `{ requestId, gameId, ply }`; the worker is **terminable/cancellable** and the
    UI **ignores stale results** (wrong requestId/ply) when difficulty changes or a
    new game starts mid-think.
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

## 6. Delivery Plan (4 PRs, with internal milestones)

The project ships as **four PRs** (PR1–PR4). Larger PRs carry internal milestones
(e.g. PR2a/PR2b) as ordered, independently-verifiable checkpoints within that PR —
they keep each merge from being a big-bang, but they are stages of one PR, not extra
PRs.

### PR1 — Foundation + engine + toolchain de-risk
- Archive existing code to a `v1-legacy` branch; reset `master`/working branch to
  the new structure.
- Monorepo scaffolding: Bun workspaces, TypeScript (strict), Vitest, ESLint,
  Prettier, GitHub Actions CI (typecheck + lint + test) — proves **Bun + Vitest in
  CI** works end to end.
- Implement and **fully unit-test `@yavalath/engine`**: board, legal moves, the
  subtle "exactly-3 loses but 4 wins (even if a 4 also contains a 3)" rule,
  draw on full board, winning-line reporting, `ruleset` (`swapRule: false`).
- **Convex-imports-engine smoke test (early de-risk):** a throwaway Convex function
  that imports `@yavalath/engine` and runs `applyMove`, deployed once, to prove the
  zero-dep ESM package bundles cleanly in Convex's runtime *before* the UI exists.
- No app UI yet. Exit criteria: `bun run ci` green; engine coverage high; Convex
  smoke deploy succeeds.

### PR2a — App shell + board render (static)
- React 19 + Vite app; Tailwind v4 theme (Warm Tabletop tokens); shadcn baseline.
- SVG board + axial hex module; beveled hex-tile pieces (static, no animation yet);
  responsive layout.
- Storybook set up with the **Vitest addon**; first board story renders the real
  61-cell board. Exit criteria: board renders, Storybook test green in CI.

### PR2b — Local pass-and-play + polish
- Wire the engine to **pass-and-play** hot-seat mode: turn indicator, legal-move
  affordances, new-game/restart, results dialog.
- All CSS animations (stone pop, last-move bob + ring pulse, winning-line
  highlight); `prefers-reduced-motion` support.
- **`localStorage` persistence** (resume an in-progress local game) and **undo** of
  the last move — cheap to add locally, real UX value.
- Interaction + a11y tests via the Storybook Vitest addon.
- Deploy to **Cloudflare Pages** as the live portfolio link. Exit criteria:
  playable, animated, deployed, CI + Storybook tests green.

### PR3 — AI opponent
- `@yavalath/ai`: iterative-deepening minimax + alpha-beta + Zobrist TT + move
  ordering + heuristic; the 3 difficulty configs + shared competence floor.
- AI unit tests: never plays into a self-3, always takes a winning 4, Skilled/Expert
  block an opponent's immediate win, Expert solves known forced-win positions,
  Expert beats Casual in self-play, and a **performance benchmark** asserting Expert
  returns within its time budget.
- Run AI in a **Web Worker** with the requestId/gameId/ply cancellation protocol;
  difficulty picker UI; "AI thinking…" state; vs-AI mode.
- **AI explainability:** difficulty labels/descriptions in the UI, and a dev-only
  panel showing depth reached / nodes / elapsed (portfolio "look under the hood").
- Local stats (win/loss vs AI) in `localStorage`.
- Exit criteria: smooth vs-AI play, UI never blocks, AI + perf tests green.

### PR4a — Convex backend foundation (single-player-of-record)
- Convex project + schema (`games`, `matchHistory`); a **move mutation** that calls
  `@yavalath/engine` to validate and advance authoritative state; **double-submit /
  out-of-turn moves rejected**. One browser drives a game persisted in Convex.

### PR4b — Online rooms (two browsers play)
- Shareable **room codes**; join flow; both clients re-render via reactive
  `useQuery`. Two browsers complete a game online.

### PR4c — Auth + guest→signed-in
- **Clerk** auth; gate mutations by identity; play instantly as a guest, sign in to
  persist; defined guest→signed-in identity transition.

### PR4d — Resilience + persistence polish
- Turn timeouts, disconnect/reconnection handling, abandoned-game cleanup, rematch,
  persisted match history + stats (see §10 Online Play Semantics).
- Deploy. Exit criteria: two browsers can play online; stats persist; auth secure;
  resilience cases handled.

## 7. Testing Strategy

- **Engine & AI** (pure): the bulk of automated tests live here.
  - Engine: legal moves, win (≥4), loss (exactly 3), the 3-vs-4 edge case, draw,
    winning-line correctness, immutability/serializability, `apply`/`unapply`
    round-trips, `ruleset` flags.
  - AI: competence floor (no self-3, always take winning 4), opponent-4 blocking
    (Skilled/Expert), forced-win solving (Expert), Expert-beats-Casual self-play,
    determinism given a fixed seed + budget, and a **time-budget performance
    benchmark**.
- **Engine portability:** the PR1 Convex import smoke test guards against a Node-ism
  or bundler regression sneaking into the engine.
- **UI**: Storybook stories as the source of truth; interaction + accessibility
  tests via the Storybook **Vitest addon** (runs in a real browser).
- **CI**: GitHub Actions runs typecheck + lint + Vitest (unit + Storybook) on
  every PR — validated from PR1. Phase 2 adds basic Convex function tests where
  practical (move validation, out-of-turn rejection).

## 8. Quality, Security & Accessibility

- TypeScript **strict** across all packages.
- **No plaintext passwords** — auth via Clerk (the original stored passwords in
  plaintext; this is explicitly fixed).
- Authoritative server validation in Phase 2 (moves validated by the engine
  inside Convex mutations; clients cannot forge state or move out of turn).
- Accessibility: full keyboard play, ARIA roles/labels on the board and controls,
  visible focus, `prefers-reduced-motion` support, sufficient colour contrast.
- A real README with animated GIFs and a short architecture note.

## 9. Risks & Mitigations

| Risk | Mitigation |
|---|---|
| AI too weak/slow to be impressive | Treated as real perf work: iterative deepening + time budget, move ordering, Zobrist TT, compact `apply`/`unapply`; perf benchmark in CI; difficulty is multi-axis, not depth-only. |
| AI blocks UI / stale results on difficulty change | Web Worker with requestId/gameId/ply protocol; terminable worker; ignore stale results. |
| Engine won't bundle in Convex runtime | Zero-dep ESM, no Node/`Date`/random/dynamic imports, explicit `exports`; **proven by the PR1 Convex smoke test** before the UI exists. |
| Bun + Storybook/Convex rough edges | Keep Vitest for tests; use `bunx` for Convex; validate the full toolchain (incl. Bun+Vitest in CI) in PR1. |
| Convex vendor lock-in | Game logic stays portable pure TS in `@yavalath/engine`; only the thin transport layer is Convex-specific; self-host escape exists. |
| Online play edge cases (disconnect, double-submit, abandonment) | Explicit Online Play Semantics (§10); out-of-turn/double-submit rejected at the mutation; timeouts + cleanup defined. |
| Tailwind v4 / shadcn / React 19 compat | Pin known-good versions in PR1; shadcn supports React 19 + Tailwind v4. |
| Rules subtlety (3-loses/4-wins) | Encoded as explicit, well-named tests before implementation. |

## 10. Online Play Semantics (Phase 2)

Defined up front so PR4 milestones have clear targets:

- **Turn enforcement:** the move mutation rejects moves that are out of turn, on an
  occupied cell, or in a finished game. A **double-submit** of the same move is
  idempotent/rejected (guard on expected ply).
- **Turn timeout:** an optional per-move timer; on expiry the game is marked
  abandoned/forfeited (configurable, off by default for casual rooms).
- **Disconnect / reconnection:** state lives in Convex, so a returning client simply
  re-subscribes and resumes; presence is derived, not authoritative.
- **Guest → signed-in transition:** a guest gets a stable anonymous id; on sign-in
  with Clerk, in-progress/recent results are associated with the new identity.
- **Abandoned-game cleanup:** rooms with no activity past a TTL are cleaned up (cron)
  so the DB and room-code space don't fill with dead games.
- **Rematch:** a finished game can spawn a new game in the same room with colours
  swapped, without a new room code.

## 11. Future Work (out of scope now)
- ELO/rankings and matchmaking.
- Spectator mode and shareable replays (the engine's move log enables this).
- Additional AI strategies (e.g. MCTS) as an alternate "personality".
- Convex Auth migration if/when it leaves beta (drop Clerk dependency).
