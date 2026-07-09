# Codex Specialist Spec — Phase 1B: Replay UI (painel duplo animado)

You are a senior React + UI-motion engineer working on **Code Replay**, a local web app that
replays a git repository's change history as an animated, AI-narrated walkthrough. Stack:
Vite 8 + React 19 + TypeScript 5.9 + Tailwind 3.4, zustand 5, shiki 4, lucide-react. ALL
user-facing strings are Portuguese (BR).

You are running INSIDE a git worktree of the project at the current working directory (branch
`phase/1b-ui`; the Phase 0 scaffold — server, fixture, frozen schema — is already committed on
`main` and present here). All paths below are relative to that root. `node_modules` is
pre-installed — do NOT run `npm install`.

## Mission
Replace the Phase 0 placeholder UI with the COMPLETE replay experience, working entirely against
the frozen HTTP contract (`GET /api/session`, `GET /api/blob?step=<id>&path=<...>`,
`GET /api/events` SSE) and the demo fixture. You may ONLY create/modify files under `ui/`.
The experience (Yuri's vision, verbatim requirements):
- Left pane: the code of the current step's file(s), with the changed region MARKED.
- Right pane: explanatory messages appearing in order, chat-like, building the history of each
  operation.
- Auto-play replays each alteration in the order it was made, highlighting the code region and
  narrating the explanation.
- When finished, the right pane holds the full clickable timeline: clicking an item selects that
  alteration in the code pane (scroll + flash).
- A restart button replays everything from step 0.

## Data model (frozen — import types from `../../src/shared/session-schema.ts`)
`Sessao.passos[]`: each `Passo` has `indice`, `tipo`, `autor`, `quando`, `mensagem`, `stats`,
`arquivos[]` (`caminho`, `status M|A|D|R`, `binario`, `linguagem`, `hunks`, `linhasDestaque`
= 1-based `[inicio, fim]` ranges in the NEW file, `marcadoresRemocao` = `{ apos }`), and
`anotacao` (nullable: `resumo`, `o_que_mudou`, `por_que`, `risco baixo|medio|alto`,
`risco_motivo`, `impacto`, `categoria`). File contents come from `/api/blob` (never embedded).
SSE `/api/events` will later push `annotation-ready` events (`event:` name `annotation-ready`,
`data:` = JSON `{ passoId, anotacao }`) — subscribe and merge into state; with the fixture no such
event fires (all annotations pre-filled), which is fine.

## Task 1 — Player state (`ui/src/state/replayStore.ts`)
zustand store: `sessao`, `status: 'idle'|'playing'|'paused'|'finished'`, `passoAtual: number`,
`arquivoAtivo: number`, `velocidade: 0.5|1|2`, actions (`play`, `pause`, `next`, `prev`,
`irPara(indice)`, `reiniciar`, `setVelocidade`, `aplicarAnotacao(passoId, anotacao)`).
Auto-play: display time per step = 4000 ms + 25 ms per character of (`resumo` + `o_que_mudou`),
capped at 15000 ms, divided by `velocidade`. If the current step's `anotacao` is still null, HOLD
(don't advance; show typing indicator) until it arrives via SSE. Timer lives in the store (setTimeout,
cleared on pause/jump/restart). `irPara` pauses. `reiniciar` → passo 0 + `playing`.

## Task 2 — Shiki setup (`ui/src/lib/shiki.ts`)
Singleton highlighter via shiki 4 (`createHighlighter` or the fine-grained bundle API), theme
`github-dark-default`, languages loaded lazily per `linguagem` field (fallback plain text).
Expose `tokenizarLinhas(codigo, linguagem): Promise<TokenLinha[][]>` returning per-line tokens
(`codeToTokensBase` / `codeToTokens`) so the code pane renders each line as React elements.

## Task 3 — Code pane (`ui/src/components/CodePane/`)
- `CodeViewer.tsx`: fetches `/api/blob` for the active file of the current step (cache fetched
  blobs in a Map keyed `passoId:caminho`), tokenizes with shiki, renders one `<div>` per line
  with: line-number gutter, syntax tokens, and — for lines inside `linhasDestaque` — a highlight
  treatment (soft green background + 2px left border). Render thin red ribbons between lines for
  each `marcadoresRemocao.apos`. States (PT-BR): loading skeleton, binary file (card "arquivo
  binário — X bytes" style), deleted file (previous content dimmed + banner "arquivo removido
  neste passo"), blob 404 (friendly card).
- `FileTabs.tsx`: when a step touches multiple files, tabs with file name + status color dot +
  ±line badge; switching sets `arquivoAtivo`.
- `useScrollToHighlight.ts`: on step/file change, smooth-scroll the first highlight range into
  view (centered) and apply a flash animation (CSS keyframe outline pulse ~1.2 s) to the range.
- Long files: render fully (no virtualization in this phase).

## Task 4 — Narrative pane (`ui/src/components/NarrativePane/`)
- `StepCard.tsx`: chat-style card — header (`#indice+1`, hora de `quando`, `tipo` commit/snapshot),
  `mensagem` (muted, if present), `anotacao.resumo` as title, collapsible body (`o_que_mudou`,
  `por_que`, `impacto`, `risco_motivo`), badges: `risco` (verde/âmbar/vermelho) + `categoria`,
  clickable file chips (select that step AND that file in the code pane). If `anotacao` is null →
  typing indicator (three animated dots) + "escrevendo…".
- `Timeline.tsx`: the scrollable column of StepCards. During playback, cards appear sequentially
  (fade-in + slide-up, ~300 ms) as each step becomes current; auto-scroll to the newest. When
  `finished`, ALL cards remain as the complete timeline; clicking any card = `irPara` + code pane
  sync. Current step visually accented (ring).
- `SessionStats.tsx`: shown when `finished`, above the timeline: total de passos, arquivos únicos,
  +adições/−remoções, duração (primeiro→último `quando`), distribuição de risco e categoria
  (small colored bars — Tailwind only, no chart lib).

## Task 5 — Controls + shell (`ui/src/components/PlaybackControls.tsx`, `ui/src/App.tsx`)
- Controls bar: ⏮ anterior, ▶/⏸, ⏭ próximo, velocidade (0.5x/1x/2x segmented), botão
  **Reiniciar** (RotateCcw icon), progresso "passo 3 de 10" + thin progress bar. lucide-react icons.
- Keyboard: `Espaço` play/pause, `←/→` prev/next, `R` reiniciar, `1/2/3` velocidade. Single
  `keydown` listener; ignore when typing in inputs.
- `App.tsx`: two-pane layout (left flex-1 code, right 420–480 px narrative, controls bar bottom or
  top), header with "Code Replay" + repo name + branch + fonte badge. Dark theme, refined spacing,
  PT-BR everywhere. Subscribe to `/api/events` (EventSource) and route `annotation-ready` to the
  store. Loading/error states for `/api/session`.
- Start behavior: session loads → `status: 'playing'` automatically (the point is the replay).

## Design bar (this is a product Yuri shows to clients)
Dark editorial look: near-black background (not pure #000), one accent color used sparingly,
Tailwind default font stack, generous line-height in narrative, monospace only in the code pane.
No emoji in UI chrome. Subtle transitions (150–300 ms). It must feel like a polished dev tool,
not a prototype.

## Hard guardrails (do not violate)
- ONLY create/modify files under `ui/`. Do NOT touch `src/`, `fixtures/`, `scripts/`,
  `package.json`, `package-lock.json`, configs at the root (`vite.config.ts`,
  `tailwind.config.js`, `eslint.config.js`, `tsconfig*`), `_codex-specs/`, `_codex-runs/`.
- Do NOT add npm dependencies (everything you need is installed). Do NOT run `npm install`.
- Do NOT start long-running processes: NO `vite` dev/preview, NO servers. Verification uses ONLY
  terminating commands. (You cannot see the app in a browser — the human orchestrator smoke-tests
  it after your run. Compensate with careful state logic and types.)
- No TS `enum`/`namespace`. `import type` for type-only imports.
- Do NOT commit. Leave changes in the working tree for human review.

## Self-verification (MUST run before you finish — report ACTUAL results)
1. `npm.cmd run lint` — exit 0.
2. `npx.cmd tsc -p ui/tsconfig.json --noEmit` — exit 0 (Vite build does not typecheck; this does).
3. `npm.cmd run build` — exit 0; confirm `dist/ui/index.html` and hashed assets exist.
4. `node --test --test-isolation=none src/__tests__/` — Phase 0 tests still green (you changed
   nothing under `src/`, so this proves isolation).

## Final message (your output)
- Files created/changed (paths).
- One-paragraph description of the playback state machine (states + what advances them).
- Lint/tsc/build/test — ACTUAL results.
- Any deviation from this spec and why (or "none").
- Explicit human follow-ups, especially anything that needs visual verification (or "none").
