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
  AI and the Convex backend.
- `packages/ai` — `@yavalath/ai`: pure AI package. Negamax + alpha-beta +
  iterative deepening + Zobrist transposition table. Exports `chooseMove(state,
  difficulty)` with three tuned difficulty levels and a guaranteed competence
  floor (always takes a winning 4-in-a-row; never self-3 unless every move
  loses).
- `packages/match` — `@yavalath/match`: pure, framework-free online-match logic.
  Authoritative turn enforcement (out-of-turn / illegal / finished-game / stale-ply
  rejection, idempotent double-submit), room-code generation, colour-swap rematch,
  and abandonment policy. Reuses `@yavalath/engine`; this is where online
  correctness is unit-tested.
- `apps/web/convex` — thin Convex backend (schema, room mutations/queries, cleanup
  cron) that delegates all rules to `@yavalath/match`. See
  [`docs/ONLINE_SETUP.md`](docs/ONLINE_SETUP.md).
- `apps/web` — `@yavalath/web`: React 19 + Vite + Tailwind v4 app. SVG board with
  beveled hex tiles, the Warm Tabletop theme, CSS animations, local
  pass-and-play (undo + `localStorage` resume), an **AI opponent**, and optional
  **online play** (Convex + Clerk).

## AI opponent

The app lets you play against a computer opponent at three difficulty levels.
Select **vs AI** in the opponent picker, choose a level, then play as Green (P0).
Orange (P1) is the AI.

| Level   | Search depth | Time budget | Notes                                    |
|---------|-------------|-------------|------------------------------------------|
| Casual  | 2 ply        | 150 ms      | 35 % blunder rate; can miss easy blocks  |
| Skilled | 4 ply        | 500 ms      | Always blocks your immediate win threats |
| Expert  | 8 ply        | 1200 ms     | Transposition table; rarely loses        |

**Competence floor** (all levels): the AI always takes an immediate winning
4-in-a-row and never deliberately completes its own losing 3-in-a-row (unless
every legal move would lose). Skilled and Expert additionally guarantee they
block any move that would let you win immediately next turn.

**Web Worker + cancellation**: the search runs in a dedicated `module` Web Worker
so the UI thread is never blocked. Each `think()` call carries a monotonically
increasing `requestId`; results for superseded requests are silently dropped.
Changing difficulty or starting a new game cancels the in-flight search
immediately via a cooperative `{ aborted }` signal.

**Local stats**: win/loss/draw counts are persisted to
`localStorage["yavalath:aistats:v1"]`. Corrupt data is detected and silently
reset to zero.

**Dev insight panel**: in development builds (`import.meta.env.DEV`) the UI
shows an **AI insights** toggle that reveals the last move's decision reason,
search depth reached, nodes visited, and elapsed time.

## Development

This repo uses [Bun](https://bun.sh).

```bash
bun install      # install dependencies
bun run ci       # typecheck + lint + test (what CI runs)
bun run test     # run the test suite once
```

### Play locally

```bash
bun install
bun run --filter @yavalath/web dev      # start the Vite dev server
```

Open the printed URL and play hot-seat (two players, one screen). Your in-progress
game is saved to `localStorage` and resumes on reload; use **Undo** to take back the
last move and **New Game** to start over.

## Deploy (Cloudflare Pages)

The app is a static SPA — host it anywhere. We target **Cloudflare Pages** (free,
unlimited bandwidth). The repo ships a `wrangler.toml` and an SPA
`apps/web/public/_redirects` rule; you supply your own Cloudflare account.

**Option A — dashboard (Git integration):** create a Pages project from this repo with
- Build command: `bun install && bunx vite build`
- Build output directory: `apps/web/dist`
- Root directory: repo root

**Option B — Wrangler (direct upload):**

```bash
bun run --filter @yavalath/web build
bunx wrangler pages deploy apps/web/dist --project-name yavalath
```

Environment variables are all **optional**. With none set, the app runs fully
offline (local pass-and-play + AI). Online play activates only when you provide:

- `VITE_CONVEX_URL` — enables online rooms (Convex backend).
- `VITE_CLERK_PUBLISHABLE_KEY` — enables Clerk sign-in (otherwise guest-only).
- `CLERK_JWT_ISSUER_DOMAIN` — Convex-side Clerk JWT validation.

See [`.env.example`](.env.example) and [`docs/ONLINE_SETUP.md`](docs/ONLINE_SETUP.md).

## Online play (Phase 2)

Optional online multiplayer over [Convex](https://convex.dev) with optional
[Clerk](https://clerk.com) auth. It is **feature-detected from env** — when the
variables above are absent, the online opponent option is hidden and nothing in
the offline experience changes.

- **Authoritative logic is pure.** All turn enforcement lives in `@yavalath/match`
  and is unit-tested without any backend: moves out of turn, on occupied/off-board
  cells, or in a finished game are rejected; a re-sent move (double-submit) is
  idempotent (guarded on the expected ply); rematch starts a fresh game in the same
  room with colours swapped. Convex functions are thin adapters that load a room,
  call `@yavalath/match`, and persist the result.
- **Rooms.** Create a room to get a shareable 5-character code (and a `?room=CODE`
  link); a second browser joins by code. Both clients re-render reactively from
  Convex `useQuery` — the server is the single source of truth, so a reconnecting
  client just re-subscribes and resumes.
- **Auth.** Play instantly as a guest (a stable id in `localStorage`); sign in with
  Clerk to persist match history. On sign-in, the guest's recent results are
  associated with the authenticated identity.
- **Resilience.** Mutations reject forged/out-of-turn/double moves; a cron cleans up
  abandoned rooms past a TTL.

> **Status:** the online layer is built and the rules-critical parts are unit-tested
> (including in-memory Convex function tests), but a live two-browser session requires
> your own Convex + Clerk credentials and is not deployed here. Follow
> [`docs/ONLINE_SETUP.md`](docs/ONLINE_SETUP.md) to provision and deploy.
