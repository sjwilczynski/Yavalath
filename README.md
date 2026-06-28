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
