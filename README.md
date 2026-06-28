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
- `apps/web` — `@yavalath/web`: React 19 + Vite + Tailwind v4 app. SVG board with
  beveled hex tiles, the Warm Tabletop theme, CSS animations, and local
  pass-and-play (undo + `localStorage` resume).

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

Environment variables: none yet. `VITE_CONVEX_URL` will be introduced in PR4 when the
online backend lands; it is unused today.
