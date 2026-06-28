# PR3 Implementation Plan — `@yavalath/ai`, Web Worker, vs-AI play, difficulty

Stacked on PR2. Branch: `sjwilczynski-yavalath-pr3-ai` (base = PR2 branch).
Delivers spec milestone **PR3** (AI opponent): a pure search package, three
difficulty levels over a shared competence floor, a cancellable Web Worker, vs-AI
mode, AI explainability, and local stats.

## Conventions (read first)

- **Bun** at `$HOME/.bun/bin`. Prefix every `bun`/`bunx` command with
  `export PATH="$HOME/.bun/bin:$PATH"`. Node v18, no npm.
- **vitest pinned v3** — don't upgrade. Root `bun run ci` = typecheck + lint + test;
  must be green after every task.
- Commit after each task with the given message + the
  `Co-authored-by: Copilot <223556219+Copilot@users.noreply.github.com>` trailer.
- TDD throughout.
- **The engine is authoritative for rules.** The AI may use a faster internal board
  for search, but its win/loss/draw verdicts MUST be proven equivalent to
  `@yavalath/engine` by a cross-check test (Task 2). Never let the AI's rules drift.

## Architecture added by this PR

```
packages/ai/                      # @yavalath/ai — pure, depends on @yavalath/engine
├── package.json
├── src/
│   ├── index.ts                  # public API: chooseMove, difficulties, types
│   ├── searchBoard.ts            # fast mutable board: apply/undo + run length
│   ├── searchBoard.test.ts       # equivalence vs engine (property test)
│   ├── evaluate.ts               # heuristic for non-terminal positions
│   ├── evaluate.test.ts
│   ├── zobrist.ts                # seeded Zobrist keys + transposition table
│   ├── search.ts                 # negamax + alpha-beta + ID + TT + move ordering
│   ├── search.test.ts
│   ├── difficulty.ts             # Casual/Skilled/Expert configs + competence floor
│   ├── chooseMove.ts             # chooseMove(state, difficulty, deps?) -> {move, stats}
│   ├── chooseMove.test.ts        # behavior: floor, block, forced win, self-play
│   ├── rng.ts                    # small seeded PRNG (mulberry32) for determinism
│   └── perf.test.ts              # time-budget benchmark
apps/web/src/
├── ai/
│   ├── worker.ts                 # Web Worker entry: onmessage -> chooseMove -> post
│   ├── aiClient.ts               # typed client: requestId/gameId/ply, cancellable
│   ├── aiClient.test.ts          # stale-result + cancellation logic (fake worker)
│   └── protocol.ts               # shared message types
├── game/
│   ├── useVsAiGame.ts            # orchestrates human-vs-AI using the worker client
│   ├── useVsAiGame.test.ts
│   └── stats.ts                  # win/loss-vs-AI counters in localStorage
└── ui/
    ├── DifficultyPicker.tsx
    ├── OpponentPicker.tsx        # human (pass-and-play) vs AI
    └── AiInsightPanel.tsx        # dev-only: depth / nodes / elapsed
```

## Engine API the AI builds on (from `@yavalath/engine`)

`createGame(ruleset?)`, `applyMove(state, cell)`, `getLegalMoves(state)`,
`getStatus(state)`, `cellKey(cell)`, `allCells(radius?)`, `isOnBoard`,
`serialize`/`deserialize`, `LINE_DIRECTIONS` (the 3 axes `(1,0),(0,1),(1,-1)`),
types `Axial`,`Player`,`GameState`,`Status`. `Status.kind ∈
in_progress|win|loss|draw`; `win.winner`/`loss.loser` name the mover. Player 0 moves
first. Win = a maximal run ≥ 4 through the placed cell; loss = a maximal run of
exactly 3; draw = full board, no line.

---

## Task 1 — Scaffold `packages/ai`

**Goal:** a real `@yavalath/ai` workspace package depending on the engine; green CI.

Steps:
1. `packages/ai/package.json`: name `@yavalath/ai`, private, `exports: { ".":
   "./src/index.ts" }` (source-only, like the engine), dependency
   `@yavalath/engine@workspace:*`. No runtime deps.
2. Add to the root tsconfig `include`/references so it typechecks; ESLint already
   covers `packages/**`. The AI package **may** use `Math.random`/`Date.now` (it is
   NOT bundled into Convex), but ALL such use must be **injectable** (see Task 5) so
   tests are deterministic — do not add an engine-style purity lint here.
3. `src/index.ts` placeholder exporting a TODO type; `src/rng.ts` = a seeded
   `mulberry32(seed: number): () => number` PRNG with a tiny test (same seed →
   same sequence; different seeds differ).
4. `export PATH="$HOME/.bun/bin:$PATH" && bun run ci` green.

Commit: `feat(ai): scaffold @yavalath/ai package with seeded PRNG`

---

## Task 2 — Fast search board + **equivalence with the engine** [TDD, critical]

**Goal:** a mutable board the search can `apply`/`undo` cheaply, with rule verdicts
that exactly match the engine.

Contract (`src/searchBoard.ts`):
```ts
import type { GameState, Player, Axial } from "@yavalath/engine";
export type Verdict = "win" | "loss" | "continue"; // for the player who just moved
export class SearchBoard {
  static fromState(state: GameState): SearchBoard;   // copies occupied cells
  readonly radius: number;
  readonly emptyCount: number;
  legalMoves(): number[];           // cell indices of empty cells
  apply(index: number, player: Player): Verdict;     // mutate + return verdict
  undo(): void;                     // pop the last apply
  toMoveCount: number;              // plies played
  indexToAxial(index: number): Axial;
  axialToIndex(cell: Axial): number;
}
```
Implementation notes:
- Precompute (module-level, memoised by radius): the cell list (`allCells`), a
  `cellKey→index` map, and for each cell+axis the in-line neighbour indices in both
  directions (so run length is O(run), no Map lookups). Reuse `LINE_DIRECTIONS`.
- Board state = `Int8Array(cellCount)` with `-1` empty, `0`/`1` player. `apply`
  measures the maximal run through `index` along each axis; **≥4 → "win"
  (return immediately, precedence)**, else **exactly 3 → "loss"**, else if the board
  is now full → caller treats as draw (return "continue" and expose `emptyCount`).
- `undo` reverses the last `apply` (keep a move stack).

Tests (`searchBoard.test.ts`):
- **Equivalence property test (the anchor):** run many (e.g. 300) random games using
  a seeded PRNG. At every ply, pick a uniformly-random legal move, apply it to BOTH a
  `SearchBoard` and the engine via `applyMove`, and assert the `SearchBoard` verdict
  matches the engine `status.kind` mapping (`win↔win`, `loss↔loss`,
  `continue+full↔draw`, `continue↔in_progress`). Stop each game at terminal. This
  guarantees the AI never diverges from the authoritative rules.
- `apply`/`undo` round-trip restores the exact board (compare to a fresh
  `fromState`).
- A hand-built "fill the gap to make 4" case returns "win" (not "loss").

Commit: `feat(ai): fast search board with engine-equivalent verdicts`

---

## Task 3 — Heuristic evaluation [TDD]

**Goal:** score non-terminal positions from the side-to-move's perspective.

Contract (`src/evaluate.ts`): `evaluate(board: SearchBoard, toMove: Player): number`
(positive = good for `toMove`). Suggested features (tune freely; tests pin
*behavior*, not exact numbers):
- For each player, scan all maximal lines and count, per axis window of length 4,
  "live" potential: windows where the player could still reach 4 without being forced
  through a self-3, weighted by how filled they are.
- Heavily reward an immediate winning-4 threat for `toMove`; penalize giving the
  opponent one.
- Penalize positions where `toMove`'s only non-losing moves are shrinking (zugzwang
  pressure — Yavalath punishes being forced to make 3).
- Small centre-control bonus (cells nearer the middle have more lines).
- Symmetry: `evaluate` from P0's view = `-evaluate` from P1's view on the same board
  (assert this).

Tests (`evaluate.test.ts`):
- A position where `toMove` has an immediate winning 4 evaluates strictly higher than
  a quiet position.
- A position where the opponent threatens an unstoppable 4 evaluates negative for
  `toMove`.
- Sign-symmetry property over random boards.

Commit: `feat(ai): Yavalath position heuristic`

---

## Task 4 — Negamax search: alpha-beta + iterative deepening + Zobrist TT [TDD]

**Goal:** the search core. Deterministic given a fixed max depth.

`src/zobrist.ts`: a seeded table of keys for (cellIndex, player); a `hash(board)` (XOR
of occupied cells' keys — recomputed per node is fine, O(occupied)); a
`TranspositionTable` storing `{ key, depth, score, flag: "exact"|"lower"|"upper",
bestMoveIndex }` (a `Map<number, entry>` or fixed-size array). On a TT hit at
sufficient depth, use the bound; always validate the stored move is currently legal
before trusting it for ordering.

`src/search.ts`:
```ts
export interface SearchOpts {
  maxDepth: number;                 // hard depth cap per iteration
  timeBudgetMs?: number;            // iterative deepening stops when exceeded
  useTT: boolean;
  now?: () => number;               // injected clock (default Date.now)
  signal?: { aborted: boolean };    // cooperative cancellation
}
export interface SearchStats { depthReached: number; nodes: number; elapsedMs: number; }
export interface SearchResult { moveIndex: number; score: number; stats: SearchStats; }
export function search(board: SearchBoard, toMove: Player, opts: SearchOpts): SearchResult;
```
- **Negamax** with alpha-beta. For each candidate move: `v = board.apply(i, toMove)`;
  if `v==="win"` score `= MATE - ply` (prefer faster wins); if `v==="loss"` score
  `= -(MATE - ply)`; if board full score `0`; else
  `score = -negamax(board, opp, depth-1, -beta, -alpha)`; then `board.undo()`.
- **Iterative deepening:** search depth 1,2,…,maxDepth; keep the best move from the
  deepest **completed** iteration; stop early when `now()-start > timeBudgetMs` or
  `signal.aborted`. Always return a legal move (the depth-1 result is available even
  if deeper iterations are cut off).
- **Move ordering** (big pruning win): TT best move first, then immediate winning 4s,
  then moves that block an opponent's immediate winning 4, then heuristic/centre
  order; push self-3 (immediate-loss) moves last.
- Count `nodes`; record `depthReached`.

Tests (`search.test.ts`) — drive by `maxDepth` (deterministic, no real clock):
- From a position with a winning move available, `search` returns a winning
  moveIndex with a mate-level score at depth ≥ 1.
- Given a position where every non-blocking move loses to an opponent mate-in-1,
  `search` returns the blocking move at depth ≥ 3.
- TT on vs off return the same chosen move (and TT visits ≤ no-TT nodes) on a fixed
  position.
- Determinism: same board + same opts → identical result across runs.

Commit: `feat(ai): negamax with alpha-beta, iterative deepening, and transposition table`

---

## Task 5 — Competence floor, difficulty configs, `chooseMove` [TDD]

**Goal:** the public entry point and the three levels.

`src/difficulty.ts`:
```ts
export type Difficulty = "casual" | "skilled" | "expert";
export interface DifficultyConfig {
  maxDepth: number; timeBudgetMs: number; useTT: boolean; blunderRate: number;
  guaranteeBlock: boolean; // skilled/expert: never allow an avoidable opponent mate-in-1
}
export const DIFFICULTIES: Record<Difficulty, DifficultyConfig>;
// casual:  { maxDepth: 2, timeBudgetMs: 150,  useTT: false, blunderRate: 0.35, guaranteeBlock: false }
// skilled: { maxDepth: 4, timeBudgetMs: 500,  useTT: true,  blunderRate: 0.05, guaranteeBlock: true  }
// expert:  { maxDepth: 8, timeBudgetMs: 1200, useTT: true,  blunderRate: 0,    guaranteeBlock: true  }
```
`src/chooseMove.ts`:
```ts
export interface ChooseDeps { now?: () => number; random?: () => number; signal?: {aborted:boolean}; }
export interface MoveChoice { move: Axial; stats: SearchStats; reason: "win"|"block"|"search"|"blunder"|"forced"; }
export function chooseMove(state: GameState, difficulty: Difficulty, deps?: ChooseDeps): MoveChoice;
```
**Competence floor (ALL levels, applied before any blunder):**
1. **Take the win:** if any legal move yields engine status `win`, play it (reason
   `"win"`). (A move can't be both win and self-3 — 4 beats 3.)
2. **Never self-3:** classify every legal move; a move whose verdict is `loss` is
   "unsafe". Choose only among **safe** moves. If *all* legal moves are unsafe, the
   position is lost — play any legal move (reason `"forced"`).
3. **Blunder (Casual flavour):** with probability `blunderRate`, return a uniformly
   random **safe** move (reason `"blunder"`) using the injected `random` — never an
   unsafe one. Otherwise run `search` and play its move (reason `"search"`).
4. **guaranteeBlock (Skilled/Expert):** the chosen move (including a blunder) must not
   leave the opponent an immediate winning reply when a move avoiding all such
   immediate-mate replies exists. Filter the candidate set to "block-safe" moves
   first; pick the search/blunder move from within it (reason `"block"` when blocking
   was the deciding factor).
Build the `SearchBoard` from `state`, map the chosen index back to `Axial`.

Tests (`chooseMove.test.ts`) — inject deterministic `random`/`now`:
- **Never self-3:** over many random reachable positions, `chooseMove` (every level)
  never returns a move whose engine verdict is `loss`, unless *every* legal move is a
  loss.
- **Always take the winning 4:** in positions with an immediate win, every level
  returns it.
- **Block (Skilled & Expert):** in positions where the opponent threatens an
  immediate winning 4, Skilled and Expert return a move that removes the threat.
- **Casual is fallible but safe:** with a `random` that always triggers the blunder
  branch, Casual still never self-3s and still takes an immediate win.
- **Determinism:** fixed `random` seed + difficulty + state → identical move.

Commit: `feat(ai): competence floor, difficulty levels, and chooseMove`

---

## Task 6 — Strength & determinism tests

**Goal:** prove the levels are actually strong/ordered.

Tests (in `chooseMove.test.ts` or a new `strength.test.ts`) — all deterministic via
seeded PRNG and depth-bounded search:
- **Expert solves a known forced win:** construct/replay a position with a forced win
  within Expert's horizon; assert Expert finds the winning line (drive a few plies and
  assert it reaches `win`).
- **Expert does not lose to Casual:** play a set of seeded self-play games
  (Expert vs Casual, alternating who is P0); assert Expert never *loses* and wins the
  majority. Pin the seeds used.
- **Expert vs Expert is decisive/legal:** a seeded Expert-vs-Expert game runs to a
  terminal status without ever producing an illegal move or a self-3 (sanity).

Commit: `test(ai): strength ordering and forced-win solving`

---

## Task 7 — Performance benchmark

**Goal:** guard that the search respects its time budget and reaches useful depth.

Test (`perf.test.ts`):
- On a representative mid-game position (~10–15 stones), call `chooseMove(state,
  "expert")` with the **real** clock and assert it returns within a generous
  tolerance of the budget (e.g. `< 3000ms` for a 1200ms budget — wide enough to be CI
  stable on slow runners) AND `stats.depthReached >= 2` AND `stats.nodes > 0`.
- A second assertion: with a tiny injected `timeBudgetMs` (e.g. 1ms) the search still
  returns a legal move (depth-1 fallback) — proves graceful cutoff.
Keep tolerances wide; this is a guard against pathological slowness, not a microbench.

Commit: `test(ai): time-budget performance guard`

---

## Task 8 — Web Worker + cancellable client [TDD on the client]

**Goal:** run the AI off the main thread with stale-result rejection.

`apps/web/src/ai/protocol.ts`:
```ts
export interface ThinkRequest { type: "think"; requestId: number; gameId: number; ply: number;
  state: SerializedState; difficulty: Difficulty; }
export interface ThinkResult { type: "result"; requestId: number; gameId: number; ply: number;
  move: Axial; stats: SearchStats; }
export interface CancelRequest { type: "cancel"; requestId: number; }
```
`apps/web/src/ai/worker.ts`: a module worker — `self.onmessage` deserializes the
state, runs `chooseMove`, posts a `ThinkResult`. Honour `cancel` by setting an
`aborted` flag passed into `chooseMove` via `deps.signal` (best-effort; the search
checks `signal.aborted`). Keep it tiny.
`apps/web/src/ai/aiClient.ts`: wraps a `Worker` (created with Vite's
`new Worker(new URL("./worker.ts", import.meta.url), { type: "module" })`). API:
```ts
export interface AiClient {
  think(req: { gameId: number; ply: number; state: SerializedState; difficulty: Difficulty }):
    Promise<ThinkResult>;        // resolves only if still current; stale results dropped
  cancel(): void;                // cancels the in-flight think
  terminate(): void;
}
export function createAiClient(workerFactory?: () => WorkerLike): AiClient;
```
- Each `think` increments an internal `requestId`; results whose `requestId` ≠ the
  latest are **ignored**. `cancel()` posts a cancel and rejects/aborts the pending
  promise. Allow injecting a `workerFactory` returning a `WorkerLike`
  (`postMessage`, `onmessage`, `terminate`) so tests use a fake worker.

Tests (`aiClient.test.ts`, jsdom, fake worker):
- A result for the latest requestId resolves `think`.
- A late result for a superseded requestId is **dropped** (does not resolve the new
  promise with stale data).
- `cancel()` posts a cancel message and the superseded think does not resolve.

Commit: `feat(web): cancellable AI Web Worker client with stale-result rejection`

---

## Task 9 — vs-AI mode + difficulty/opponent UI + local stats

**Goal:** play against the AI in the app, switchable difficulty, non-blocking UI.

- `apps/web/src/game/useVsAiGame.ts`: orchestrates a game where one side is the AI.
  Reuses the engine for state (like `useLocalGame`) but, on the AI's turn, calls the
  `aiClient.think(...)` and applies the returned move; exposes `thinking: boolean`.
  Changing difficulty or starting a new game **cancels** any in-flight think (stale
  results ignored via the client). The human is never blocked; the board is
  non-interactive only while it's the AI's turn.
- `apps/web/src/game/stats.ts`: increment win/loss/draw-vs-AI counters in
  `localStorage["yavalath:aistats:v1"]`, with the same defensive validation pattern as
  the game persistence (corrupt → reset). Show the tally in the UI.
- `apps/web/src/ui/OpponentPicker.tsx` (Human vs AI) and `DifficultyPicker.tsx`
  (Casual/Skilled/Expert with short descriptions). Wire into `App.tsx`: pick opponent
  + difficulty; show an "AI is thinking…" indicator; the AI plays its colour.
- Tests (`useVsAiGame.test.ts`, jsdom, **inject a fake/stub AI client** that resolves
  synchronously with a chosen legal move — do NOT spin a real worker in jsdom):
  - On the AI's turn the stubbed move is applied and turn returns to the human.
  - `thinking` is true while the AI is deciding and false after.
  - Changing difficulty mid-think cancels and a stale result is ignored.
  - Stats increment correctly on a win/loss vs AI; corrupt stats reset.

Commit: `feat(web): vs-AI mode with difficulty picker and local stats`

---

## Task 10 — AI explainability panel + docs

**Goal:** the portfolio "look under the hood" + difficulty descriptions; README.

- `apps/web/src/ui/AiInsightPanel.tsx`: shows the last `SearchStats` (depth reached,
  nodes, elapsed ms) and the chosen move's `reason`. Dev-only: render it when
  `import.meta.env.DEV` (or behind a "Show AI insights" toggle) so it doesn't clutter
  the production UI; keep it accessible.
- Difficulty labels/descriptions surfaced in `DifficultyPicker`.
- Update root `README.md`: an "AI opponent" section (the three levels, the competence
  floor, the Web-Worker/cancellation design, and the stats) and note the dev insight
  panel. Add `packages/ai` to the monorepo layout.
- A small jsdom test that `AiInsightPanel` renders given stats and is absent/hidden
  when toggled off.

Commit: `feat(web): AI insight panel and difficulty docs`

---

## Definition of Done (PR3 exit criteria)

- [ ] `@yavalath/ai` builds on `@yavalath/engine`; search verdicts are **proven
      equivalent** to the engine (property test).
- [ ] `chooseMove` honours the competence floor (always take a winning 4; never self-3
      unless forced) at every level; Skilled/Expert always block an immediate
      opponent win.
- [ ] Three difficulty levels with distinct, tested behaviour; Expert solves a known
      forced win and does not lose to Casual in seeded self-play; results are
      deterministic given a fixed seed + depth.
- [ ] A time-budget performance guard passes in CI (wide tolerance).
- [ ] AI runs in a **Web Worker**; the client rejects stale results and supports
      cancellation; the UI never blocks.
- [ ] vs-AI mode with a difficulty picker, "thinking" state, and local win/loss stats.
- [ ] Dev-only AI insight panel (depth/nodes/elapsed); README updated.
- [ ] `bun run ci` green locally and in CI.

## Out of scope (PR4)

- Convex online play, Clerk auth, rooms, persisted online match history.
- A perfect/solved opening book; opponent modelling; WASM search.
