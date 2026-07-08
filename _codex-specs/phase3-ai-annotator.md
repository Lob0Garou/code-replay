# Codex Specialist Spec — Phase 3: AI Annotator (narrativa por diff, com cache)

You are a senior Node.js engineer specializing in LLM-CLI integration, working on **Code Replay**,
a local web app that replays a git repository's change history as an animated, AI-narrated
walkthrough. Stack: Node 24 ESM (native type-stripping), TypeScript 5.9, zod 4, `node --test`.
User-facing strings are Portuguese (BR).

You are running INSIDE a git worktree of the project at the current working directory (branch
`phase/3-annotator`; phases 0/1A/1B are already on `main` and present here). All paths below are
relative to that root. `node_modules` is pre-installed — do NOT run `npm install`.

## Mission
Implement the pluggable AI annotator: for each `Passo` without `anotacao`, build a PT-BR prompt
from the step's diff and metadata, call a provider (default: `codex exec`, alternatives: `claude`,
`none`), validate the JSON against the frozen schema, and CACHE by content hash so replaying a
session never pays twice. The pipeline is sequential (order of steps), resilient (timeout/parse
failure degrades to the mechanical provider, never crashes), and emits per-step events that
phase 4 will wire to the server's SSE.

## Verified state (real exports you will reuse)
- `anotacaoSchema` [src/shared/session-schema.ts:44] — includes `provider`, `model`, `geradaEm`
  which the PIPELINE fills; the model must output only the 7 content fields. Derive
  `anotacaoIaSchema = anotacaoSchema.omit({ provider: true, model: true, geradaEm: true })` in
  YOUR module (do NOT edit session-schema.ts).
- `sessionSchema`, types `Sessao`/`Passo`/`Anotacao` from the frozen schema.
- `runGit` exists but you do NOT need git: build the diff text for the prompt by RECONSTRUCTING a
  unified-diff-like view from `passo.arquivos[].hunks` (they carry `ctx/add/del` lines) — this
  makes the annotator work for commits, snapshots and fixtures alike, with zero git dependency.
- Server `broadcast(evento, dados)` [src/server/app.ts:22] exists — do NOT call it here; expose a
  callback and let phase 4 wire it.
- CLI router: `src/cli/index.ts`. Phase 2 is being built in PARALLEL and also touches this file —
  put ALL your logic in a NEW module `src/cli/cmd-annotate.ts` and add only a minimal,
  clearly-delimited dispatch block in `src/cli/index.ts` routing the `annotate` command.

## Task 1 — Contracts (`src/annotator/types.ts`)
```ts
export interface EntradaAnotacao {
  passo: Passo;            // sem anotacao
  repoNome: string; branch: string;
  indice: number; total: number;
}
export interface Anotador {
  nome: string;            // 'codex' | 'claude' | 'none'
  modelo: string;          // ex.: 'gpt-5.5' | 'desconhecido' | 'mecanico'
  anotar(entrada: EntradaAnotacao, prompt: string): Promise<AnotacaoIa>; // valida antes de retornar
}
```
Plus `anotacaoIaSchema` (the omit described above) and its inferred `AnotacaoIa` type.

## Task 2 — Prompt + truncation (`src/annotator/prompt.ts`)
`export const PROMPT_VERSION = 1`. `montarPrompt(entrada)` builds (all PT-BR):
1. Header: repo, branch, passo i/N, timestamp, `mensagem` (commit/nota) if any, file list with
   status and ±lines.
2. A stat overview of ALL files (always complete, never truncated).
3. The reconstructed diff, truncated by budget: ~1500 lines total, ~400 per file; lockfiles and
   generated artifacts (`package-lock.json`, `*.min.*`, `dist/`) contribute only their stat line;
   binary files → `arquivo binário (status X)`; a file over budget keeps its FIRST and LAST hunks
   with `[... N linhas omitidas ...]` between.
4. Instruction block: respond with ONLY valid JSON, no markdown fence, matching this exact shape —
   then list the 7 fields with one-line PT-BR guidance each (`resumo` ≤ 140 chars; `risco` one of
   baixo|medio|alto; `categoria` one of the 8 literals; write for a technical reviewer, objective
   and concrete, no filler).

## Task 3 — Cache (`src/annotator/cache.ts`)
Key = sha256 of `diffReconstruido + '\n' + provider + '\n' + modelo + '\n' + PROMPT_VERSION`
(node:crypto). Store as `<cacheDir>/<hash>.json` containing the full final `Anotacao`.
`resolverCacheDir(sessao, override?)`: explicit override wins; else if `sessao.repo.raiz` is a git
repo on disk → `<absolute-git-dir>/replay/cache/annotations/`; else a `.replay-cache/` directory
next to the session file. `lerCache`/`gravarCache` tolerate missing dir (mkdir recursive) and
corrupted entries (treat as miss).

## Task 4 — Providers (`src/annotator/providers/`)
1. `codex.ts` — spawn (`node:child_process.spawn`) `codex` with args
   `['exec', '--sandbox', 'read-only', '--output-last-message', <tmpFile>, '-']`, prompt written
   to stdin then end. `cwd` = session repo root when it exists, else `process.cwd()`. Wait for
   exit with a 120 s timeout (kill on expiry). Read `<tmpFile>` (under `os.tmpdir()`), extract the
   JSON (first `{` to last `}`), parse, validate with `anotacaoIaSchema`. On ANY failure: ONE
   corrective retry appending the validation/parse error to the prompt ("Sua resposta anterior
   não validou: ... Responda novamente APENAS com o JSON."). Second failure → throw (pipeline
   handles). Make the spawn injectable (constructor takes an optional `executar(prompt) =>
   Promise<string>` runner) so tests never spawn.
2. `claude.ts` — same contract via `claude -p` with prompt on stdin (`['--print']` args), best
   effort, same validation/retry. Mark experimental in a comment.
3. `none.ts` — mechanical, deterministic PT-BR summary from the step itself: `resumo` from
   `mensagem` or file list; `categoria` heuristic (paths with `test` → test; `README`/`docs` →
   docs; config files → config; status A majority → feature; else refactor); `risco` medio if
   >200 changed lines or any deleted file, else baixo; honest texts ("Resumo mecânico — IA
   indisponível" style for o_que_mudou etc. built from real stats).

## Task 5 — Pipeline (`src/annotator/pipeline.ts`)
`anotarSessao(sessao, opts: { anotador, cacheDir?, limite?, onAnotacao?, log? })`:
- Iterate `passos` IN ORDER; skip steps that already have `anotacao`; stop after `limite` if set.
- Per step: cache lookup (hit → use, log "cache hit"); miss → `montarPrompt` + `anotador.anotar`;
  fill `provider`/`model`/`geradaEm`; write cache; on provider throw → fall back to the `none`
  provider result for THAT step (mark provider 'none') and continue — never abort the run.
- Call `onAnotacao(passoId, anotacao)` after each step (phase 4 wires this to SSE + persistence).
- Return the updated `Sessao` (schema-valid) + counters `{ anotados, cacheHits, falhas }`.

## Task 6 — CLI (`src/cli/cmd-annotate.ts` + minimal dispatch)
`replay annotate <arquivo-session.json> [--provider codex|claude|none] [--limit N]
[--cache-dir <dir>]` — load + validate the file, run the pipeline with PT-BR progress lines
(`[3/5] anotado (codex, 41s)` / `[3/5] cache hit`), write the updated JSON back to the SAME file,
print totals, exit 0 (exit 2 on invalid file/flags). Default provider `codex`.

## Task 7 — Tests (`src/__tests__/annotator.test.ts`)
Never spawn real CLIs. Cover:
1. Pipeline with a fake `Anotador` (call counter): annotates only missing steps, in order,
   respects `limite`, result validates against `sessionSchema`.
2. Cache: second identical run → 0 provider calls, all cache hits (use a temp cacheDir under
   `test/.tmp/`).
3. Codex provider with injectable runner: returns bad JSON once then good → exactly 2 runner
   calls, valid result; returns bad twice → throws; pipeline converts the throw into a `none`
   fallback for that step (falhas = 1, run completes).
4. Truncation: synthetic step with a 3000-line hunk → prompt respects total/per-file budget, has
   the omission marker, and ALWAYS contains the full stat block; lockfile-only step contributes
   stat line only.
5. `none` provider output validates and its heuristics hit the expected categoria/risco on 3
   crafted steps.

## Hard guardrails (do not violate)
- Do NOT modify: `src/shared/`, `fixtures/`, `scripts/validate-session.mjs`, `ui/`, `src/server/`,
  `src/recorder/` (parallel phase), `src/core/`, `package.json`, `package-lock.json`,
  `.gitignore`, configs, `_codex-specs/`, `_codex-runs/`, existing tests.
- In `src/cli/index.ts`, keep your edit to the MINIMAL dispatch block for `annotate`.
- No new npm dependencies; no `npm install`. No TS `enum`/`namespace`; `.ts` import extensions;
  `import type` for types.
- Do NOT spawn `codex`/`claude` in your sandbox (spawn is blocked and it would recurse) — the
  orchestrator smoke-tests the real provider on the host. No long-running processes.
- Do NOT commit. Leave changes in the working tree for human review.

## Self-verification (MUST run before you finish — report ACTUAL results)
1. `npm.cmd run lint` — exit 0.
2. `node --test --test-isolation=none src/__tests__/*.test.ts` — ALL pass (13 existing + yours);
   report counts. (Your tests must not need git or spawn; if anything is sandbox-blocked, say so.)
3. `npm.cmd run build` — exit 0.
4. `node bin/replay.js annotate --help`-style sanity: run `node bin/replay.js --help` (exit 0) and
   confirm your dispatch does not break existing commands (`--fixture --export test/.tmp/p3.json
   --no-open` then validate → exit 0).

## Final message (your output)
- Files created/changed (paths).
- Prompt design summary (5 lines max) + how truncation decides what survives.
- Test/lint/build ACTUAL results.
- Any deviation from this spec and why (or "none").
- Explicit human follow-ups (or "none") — e.g. the real-codex smoke the orchestrator must run.
