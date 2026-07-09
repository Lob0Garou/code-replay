# Codex Specialist Spec — Phase 0: Scaffold + Frozen Contract

You are a senior Node.js/TypeScript + React engineer building **Code Replay**, a local web app
that replays a git repository's change history as an animated, AI-narrated walkthrough (left pane:
code with changed regions highlighted; right pane: step-by-step narrative in Brazilian Portuguese).
Stack: Node 24 ESM (native TypeScript type-stripping), Express 5, Vite 8 + React 19 + Tailwind 3.4,
zod 4, shiki 4 (later phase), zustand (later phase), ESLint 10 flat + typescript-eslint,
`node --test`. ALL user-facing strings are Portuguese (BR).

You are running INSIDE the project checkout at the current working directory
(`c:\Users\Yuri\Desktop\yuri\06-Projetos-e-Labs\code-replay`, branch `main`). All paths below are
relative to that root. `node_modules` is ALREADY installed on the host (338 packages) — do NOT run
`npm install`. `package.json` is final (bin `replay` → `bin/replay.js`; scripts `dev:ui`,
`dev:server`, `build`, `test`, `lint`).

## Mission
Scaffold the entire project skeleton AND the FROZEN CONTRACT (session schema + demo fixture +
validator + HTTP routes) so that four later phases (git engine, replay UI, session recorder, AI
annotator) can be built in parallel against it without ever touching it. Everything must lint,
build, and pass tests. The UI in this phase is a deliberately minimal placeholder that proves the
pipeline end-to-end (fetch `/api/session`, render the step list).

## Critical platform constraints (read first — they shape every file)
- Node 24 runs `.ts` files natively via type-stripping. Therefore: NO TypeScript `enum`, NO
  `namespace`, NO parameter properties, and use `import type` for type-only imports.
- ALL relative imports under `src/` MUST use explicit `.ts` extensions (e.g.
  `import { sessionSchema } from '../shared/session-schema.ts'`). To make `tsc` emit valid JS from
  that, `tsconfig.node.json` MUST set `"allowImportingTsExtensions": true` and
  `"rewriteRelativeImportExtensions": true` (TS 5.9 supports both). This is non-negotiable — it is
  what lets `node --test` run the sources directly while `npm run build` still emits `dist/`.
- Windows host. In your sandbox use `npm.cmd` (never `npm` — PowerShell ExecutionPolicy blocks
  `npm.ps1`), and run tests as `node --test --test-isolation=none src/__tests__/` (the isolation
  flag is needed ONLY inside your sandbox due to spawn EPERM; do NOT add it to package.json).

## Task 1 — Build/lint configs
Create:
1. `tsconfig.json` — base: `strict`, `target` ES2023, `module` NodeNext, `moduleResolution`
   NodeNext, `skipLibCheck`, `forceConsistentCasingInFileNames`, `noEmit` true. No `include`.
2. `tsconfig.node.json` — extends base; `noEmit` false, `outDir` `dist`, `rootDir` `src`,
   `include` `["src"]`, plus `allowImportingTsExtensions` + `rewriteRelativeImportExtensions`
   (see constraints above), `declaration` false, `sourceMap` false.
3. `ui/tsconfig.json` — for Vite: `jsx` react-jsx, `module` ESNext, `moduleResolution` bundler,
   `noEmit` true, `include` `["src", "../src/shared"]`, `strict`.
4. `vite.config.ts` (root) — `root: 'ui'`, `build.outDir: '../dist/ui'`, `build.emptyOutDir: true`,
   plugin `@vitejs/plugin-react`, `server.proxy: { '/api': 'http://127.0.0.1:4517' }`.
5. `tailwind.config.js` + `postcss.config.js` — Tailwind 3.4 classic setup; content:
   `['./ui/index.html', './ui/src/**/*.{ts,tsx}']`.
6. `eslint.config.js` — ESLint 10 flat config using `typescript-eslint` (`tseslint.config(...)`),
   `@eslint/js` recommended, `eslint-plugin-react-hooks` + `eslint-plugin-react-refresh` for
   `ui/**`, `globals` for node/browser. Global ignores: `dist/`, `node_modules/`, `test/.tmp/`,
   `fixtures/`, `_codex-runs/`. `bin/replay.js` is plain JS — must lint clean too.

## Task 2 — FROZEN CONTRACT: shared schema (`src/shared/`)
Create `src/shared/session-schema.ts` — zod v4 schemas + inferred types. This file is the single
source of truth consumed by CLI, server, UI and all later phases. Use these EXACT field names
(Portuguese) and shapes:

```ts
export const SCHEMA_VERSION = 1;

// linha de diff
{ tipo: 'ctx' | 'add' | 'del', texto: string }

// hunk (unified diff)
{ velhoInicio: number, velhoLinhas: number, novoInicio: number, novoLinhas: number,
  linhas: LinhaDiff[] }

// arquivo tocado em um passo
{ caminho: string,
  caminhoAnterior: string | null,          // preenchido quando status === 'R'
  status: 'M' | 'A' | 'D' | 'R',
  binario: boolean,
  linguagem: string,                        // ex.: 'typescript', 'json', 'markdown', 'text'
  hunks: Hunk[],
  linhasDestaque: [number, number][],       // ranges [inicio, fim] no arquivo NOVO (1-based)
  marcadoresRemocao: { apos: number }[] }   // hunks só-deleção: fita após a linha N (0 = topo)

// anotação de IA (nullable no passo)
{ resumo: string,                           // <= 140 chars, título do card
  o_que_mudou: string,
  por_que: string,
  risco: 'baixo' | 'medio' | 'alto',
  risco_motivo: string,
  impacto: string,
  categoria: 'feature' | 'fix' | 'refactor' | 'config' | 'test' | 'docs' | 'style' | 'chore',
  provider: string,                         // ex.: 'codex' | 'claude' | 'none' | 'fixture'
  model: string,
  geradaEm: string }                        // ISO 8601

// passo
{ id: string,                               // sha do commit/snapshot (ou id sintético no fixture)
  indice: number,                           // 0-based, ordem do replay
  tipo: 'commit' | 'snapshot',
  autor: string,
  quando: string,                           // ISO 8601
  mensagem: string | null,                  // mensagem de commit ou nota de sessão
  stats: { arquivos: number, adicoes: number, remocoes: number },
  arquivos: Arquivo[],
  anotacao: Anotacao | null }

// sessão (raiz do session.json)
{ schemaVersion: 1,                         // z.literal(SCHEMA_VERSION)
  gerador: string,                          // ex.: 'code-replay@0.1.0'
  criadoEm: string,                         // ISO 8601
  repo: { nome: string, raiz: string, branch: string },
  fonte: { tipo: 'commits' | 'shadow' | 'misto' | 'fixture', ref: string, base: string },
  passos: Passo[] }
```

Export: `SCHEMA_VERSION`, every sub-schema, `sessionSchema`, and inferred types (`Sessao`,
`Passo`, `Arquivo`, `Hunk`, `LinhaDiff`, `Anotacao`). Use union-of-literals (never TS enums).

Also create:
- `src/shared/constants.ts` — `DEFAULT_PORT = 4517`, `GERADOR = 'code-replay@0.1.0'`.
- `src/shared/blob-provider.ts` — frozen seam for file contents:
  ```ts
  export interface BlobResult { conteudo: string; binario: boolean }
  export interface BlobProvider {
    getBlob(stepId: string, caminho: string): Promise<BlobResult | null>;
  }
  ```

## Task 3 — FROZEN CONTRACT: demo fixture (`fixtures/demo-session/`)
1. `fixtures/demo-session/session.json` — a VALID instance of the schema with `fonte.tipo:
   'fixture'` and **5 passos** telling a coherent story of a small fictional TypeScript project
   (a PT-BR date-parsing utility): passo 0 = feature (cria `src/parse-data.ts`, status `A`),
   passo 1 = fix (corrige regex, status `M`, multi-hunk), passo 2 = refactor multi-arquivo
   (2 arquivos `M`), passo 3 = test (`A` de `src/parse-data.test.ts`), passo 4 = docs (`M` em
   `README.md`). Every passo has realistic hunks (real-looking TS/markdown lines, consistent
   `velhoInicio`/`novoInicio` line math), `linhasDestaque` consistent with the `add` lines of its
   hunks, filled `stats`, and a COMPLETE PT-BR `anotacao` (`provider: 'fixture'`, varied `risco`
   and `categoria`). Timestamps: sequential ISO strings ~10 min apart on 2026-07-08.
2. `fixtures/demo-session/blobs/<id-do-passo>/<caminho>` — the FULL post-step content of every
   file touched by each passo (30–80 lines each, must contain the hunk lines at the right line
   numbers so highlights land correctly). Nested dirs mirror the file paths.

## Task 4 — Validator (`scripts/validate-session.mjs`)
Plain `.mjs` that imports `sessionSchema` from `../src/shared/session-schema.ts` (works under
Node 24 type-stripping), reads the path from `process.argv[2]`, validates, prints PT-BR result
(`OK: sessão válida — N passos` or the zod issues) and exits 0/1. No dependencies beyond zod.

## Task 5 — Server (`src/server/`)
1. `src/server/app.ts` — `export function createApp(opts: { sessao: Sessao; blobs: BlobProvider })`
   returning an Express app with the FROZEN routes:
   - `GET /api/health` → `{ ok: true }`
   - `GET /api/session` → the session JSON
   - `GET /api/blob?step=<id>&path=<urlencoded>` → `{ conteudo, binario }` or 404
     `{ erro: 'blob não encontrado' }`
   - `GET /api/events` → SSE: sets headers, sends `event: hello` once, keeps the socket open;
     export a `broadcast(evento: string, dados: unknown)` hook (module-level registry of open
     responses) that phase 3 will call with `annotation-ready`.
   - Static serving of `dist/ui` with SPA fallback when the dir exists.
2. `src/server/fixture-blobs.ts` — `BlobProvider` that reads `fixtures/demo-session/blobs/`.
3. `src/server/start.ts` — `startServer(app, portPreferida)` binding ONLY `127.0.0.1`, trying
   `portPreferida` then incrementing (max +20) on `EADDRINUSE`; resolves the actual port.
4. `src/server/open-browser.ts` — `spawn('cmd', ['/c', 'start', '', url], { detached: true })`.

## Task 6 — CLI skeleton (`bin/` + `src/cli/`)
1. `bin/replay.js` — plain-JS shim with `#!/usr/bin/env node`; dynamic-imports
   `../dist/cli/index.js`; on failure prints PT-BR: `Compile primeiro: npm run build` and exits 1.
2. `src/cli/index.ts` — `node:util` `parseArgs` (`allowPositionals: true`). Commands/flags for
   this phase:
   - `replay --fixture` (or `replay demo`) → load fixture session + fixture blobs → `createApp` →
     `startServer` → print PT-BR URL → open browser unless `--no-open`.
   - `--port <n>`, `--no-open`, `--sem-ia` (accepted, stored, unused for now), `--provider <nome>`
     (idem), `--commits <n>` (idem).
   - `--export <arquivo>` with `--fixture` → write the fixture session JSON to the path and exit 0
     WITHOUT starting the server (create parent dirs).
   - `replay <caminho>` (real repo) → print PT-BR `O motor git chega na fase 1A. Use --fixture
     para a demonstração.` and exit 2.
   - `--help` → PT-BR usage, exit 0. Unknown flag → PT-BR error + usage, exit 2.

## Task 7 — UI placeholder (`ui/`)
`ui/index.html` (lang pt-BR, title "Code Replay"), `ui/src/main.tsx`, `ui/src/index.css`
(@tailwind directives), `ui/src/App.tsx`: fetches `/api/session`, renders a dark-theme page
(Tailwind only): header "Code Replay" + repo name, a vertical list of the passos (indice + 1,
`anotacao.resumo` or `mensagem`, colored badges for `risco` and `categoria`, file count), and a
footer note "Fase 0 — o replay animado chega na fase 1B". Type it with `import type { Sessao }`
from `../../src/shared/session-schema.ts`. Loading/error states in PT-BR. No shiki/zustand yet.

## Task 8 — Tests + project docs
1. `src/__tests__/schema.test.ts` — fixture file parses via `sessionSchema` (5 passos); a copy
   with `schemaVersion: 2` is rejected; a passo missing `arquivos` is rejected.
2. `src/__tests__/server.test.ts` — `createApp` with the fixture + fixture blobs; `app.listen(0)`
   in-process; `fetch` `/api/health` (ok true), `/api/session` (5 passos, validates against
   schema), `/api/blob` for one known fixture file (200, non-empty `conteudo`) and one unknown
   (404). Close the server in `after()` — the test process MUST exit cleanly.
3. `README.md` (PT-BR: o que é, status "fase 0", como rodar demo/testes), `AGENTS.md` (conventions
   for agents in this repo: frozen-contract file list, no enums, `.ts` import extensions, npm.cmd,
   no long-running processes, PT-BR strings), `CLAUDE.md` (one line pointing to AGENTS.md),
   `docs/decisoes.md` (short ADR list: schema v1 frozen, blob-provider seam, port 4517).

## Hard guardrails (do not violate)
- Do NOT modify: `package.json`, `package-lock.json`, `.gitignore`, anything under
  `_codex-specs/` or `_codex-runs/`. If you believe a new npm dependency is essential, STOP and
  flag it in your final message instead of adding it — do NOT run `npm install`.
- Do NOT start any long-running/blocking process: NO `vite` dev/preview, NO standalone server
  runs, NO `npm run dev:*`. Your server test must open on port 0 and close itself. Verification
  uses ONLY terminating commands.
- No TS `enum`/`namespace`; `.ts` extensions on all relative imports under `src/`; `import type`
  for type-only imports.
- Do NOT commit. Leave all changes in the working tree for human review.

## Self-verification (MUST run before you finish — report ACTUAL results)
1. `npm.cmd run lint` — exit 0.
2. `node --test --test-isolation=none src/__tests__/` — all pass; report pass/fail counts.
3. `npm.cmd run build` — exit 0; confirm `dist/cli/index.js` and `dist/ui/index.html` exist.
4. `node scripts/validate-session.mjs fixtures/demo-session/session.json` — exit 0.
5. `node bin/replay.js --help` — exit 0, PT-BR usage.
6. `node bin/replay.js --fixture --export test/.tmp/export-smoke.json --no-open` — exit 0, then
   `node scripts/validate-session.mjs test/.tmp/export-smoke.json` — exit 0.

## Final message (your output)
- Files created (paths, grouped by task).
- Test result (pass/fail counts), lint result, build result, validator results — ACTUAL numbers.
- Any deviation from this spec and why (or "none").
- Any new dependency you believe is needed (flagged, not installed) (or "none").
- Explicit human follow-ups (or "none").
