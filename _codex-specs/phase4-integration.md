# Codex Specialist Spec — Phase 4: Integração `replay .` ponta a ponta

You are a senior Node.js + product-integration engineer working on **Code Replay**, a local web
app that replays a git repository's change history as an animated, AI-narrated walkthrough.
Stack: Node 24 ESM (native type-stripping), TypeScript 5.9, Express 5, zod 4, `node --test`.
User-facing strings are Portuguese (BR).

You are running INSIDE the project checkout at the current working directory (branch `main`,
phases 0–3 all merged). All paths below are relative to that root. `node_modules` is
pre-installed — do NOT run `npm install`.

## Mission
Wire everything into the flagship command: `replay <caminho>` (no flags) builds the session from
the target repo, starts the local server with real git blobs, opens the browser, and annotates
the steps IN THE BACKGROUND while the replay already plays — each finished annotation reaching
the UI live via SSE. Also fix the fixture-path bug so `replay demo` works from any directory.

## Verified state (real code you will wire together)
- `src/cli/index.ts` — router; `replay <caminho>` without `--export` currently exits 2 with
  "A visualização de repositórios reais chega na fase 4..." (~line 236). `exportarRepositorio`
  (~line 112) already builds sessions from commits (`extrairPassosDeCommits`/`montarSessao`) and
  from shadow (`montarSessaoShadowParaExport` from `./cmd-record.ts`).
- `carregarFixture` (~line 56) resolves `fixtures/demo-session/...` from `process.cwd()` — BUG:
  breaks when the CLI runs from another directory (e.g. after `npm link`). Fix: resolve from the
  package root derived from `import.meta.url` (`dist/cli/index.js` at runtime → package root is
  two levels up; write a small helper that works both when running from `dist/` and from `src/`).
- `src/server/app.ts` — `createApp({ sessao, blobs })` (line 28) and `broadcast(evento, dados)`
  (line 22, already wired to `/api/events` SSE). NOTE: `createApp` captures the `sessao` object;
  check whether `/api/session` serves the SAME object reference (mutations visible) — if it
  serializes at call time, mutating the passed object is enough; confirm and, if needed, make the
  route read from a getter so background annotations appear on later fetches.
- `src/core/blob.ts` — `GitBlobProvider` (real blobs by commit/snapshot sha).
- `src/annotator/pipeline.ts` — `anotarSessao(sessao, { anotador, cacheDir?, limite?, onAnotacao?,
  log? })` returns `{ sessao, contadores }`; it deep-clones the input, so to keep the SERVED
  session fresh you must apply each annotation to the served object inside `onAnotacao` (find the
  passo by id and set `.anotacao`).
- `src/cli/cmd-annotate.ts` — `criarAnotador(provider, sessao)` pattern + `resolverCacheDir`
  usage; UI (`ui/src/App.tsx`) already listens to SSE `annotation-ready` with payload
  `{ passoId, anotacao }` — match that event name and shape exactly (verify in `ui/src` before
  finalizing; do not modify the UI).

## Task 1 — Serve pipeline (`src/cli/serve.ts`)
Export `async function servirRepositorio(opts: { caminho: string; porta: number; abrirNavegador:
boolean; provider: 'codex' | 'claude' | 'none'; sessaoId?: string; commits?: number; desde?:
string; log?: (m: string) => void }): Promise<{ porta: number; url: string; encerrar: () =>
Promise<void> }>`:
1. Resolve git root (friendly PT-BR error, exit path for CLI).
2. Build the session: `sessaoId` given → shadow; else commits (respect `commits`/`desde`,
   default 10).
3. `createApp` with `GitBlobProvider`; `startServer`; print `Code Replay rodando em <url> — N
   passos (anotação em segundo plano: <provider>)`; open browser unless disabled.
4. Fire-and-forget the annotation pipeline (do NOT await before returning): provider from opts
   (`--sem-ia` → none), cacheDir via the existing resolver, `onAnotacao` = (a) apply the
   annotation onto the SERVED session object, (b) `broadcast('annotation-ready', { passoId,
   anotacao })`. Log progress lines through `opts.log`. Pipeline errors must be caught and logged
   (PT-BR), never crash the server.
5. `encerrar()` closes the HTTP server (for tests).

## Task 2 — CLI wiring (`src/cli/index.ts`)
- `replay <caminho>` (no `--export`) → `servirRepositorio` with flags: `--port`, `--no-open`,
  `--sem-ia`, `--provider <nome>`, `--sessao <id|ultima>`, `--commits N`, `--desde <ref>`.
  Process stays alive serving (this is the ONE intentionally long-running path — fine at runtime,
  but NEVER run it to completion in your sandbox; see guardrails).
- Update `USO` accordingly (PT-BR).
- Fix `carregarFixture` per the bug note above (fixture mode must work from any cwd).

## Task 3 — Integration test (`src/__tests__/integration.test.ts`)
IN-PROCESS (no child processes): create a 3-commit fixture repo under `test/.tmp/integration/`,
call `servirRepositorio({ caminho, porta: 0, abrirNavegador: false, provider: 'none' })`, then:
1. `fetch('/api/session')` → 3 passos, validates against `sessionSchema`.
2. `fetch('/api/blob?step=<sha do passo 2>&path=<arquivo>')` → 200 with real content (proves
   GitBlobProvider wiring).
3. Poll `/api/session` (max ~5 s) until every passo has `anotacao` non-null (provider none is
   instant) — proves background annotation mutates the served session.
4. `encerrar()` in `after()`; the test process MUST exit cleanly (no dangling timers/sockets —
   unref or clear anything you schedule).
Also a small test that `carregarFixture` resolves from the package root when `process.cwd()` is
a temp dir (chdir in the test and restore in `finally`).

## Hard guardrails (do not violate)
- Do NOT modify: `src/shared/`, `fixtures/` content (path-resolution code is in the CLI, not the
  fixture), `scripts/validate-session.mjs`, `ui/` (READ it to confirm the SSE contract, change
  nothing), `src/recorder/`, `src/annotator/` (consume their exports as-is; if a signature is
  genuinely insufficient, flag it in the final message instead of changing it), `src/core/`
  except consuming exports, `package.json`, `package-lock.json`, `.gitignore`, configs,
  `_codex-specs/`, `_codex-runs/`, existing tests.
- Allowed to create/modify ONLY: `src/cli/serve.ts` (new), `src/cli/index.ts`,
  `src/server/app.ts` ONLY if the served-session freshness requires the getter change described
  above (keep it minimal and additive), `src/__tests__/integration.test.ts` (new).
- No new npm dependencies; no `npm install`. No TS `enum`/`namespace`; `.ts` import extensions.
- Do NOT run the serving CLI to completion in your sandbox (it blocks forever). Your integration
  test must use `servirRepositorio` in-process with `encerrar()`. No `vite` dev/preview.
- Do NOT spawn `codex`/`claude` anywhere in tests (provider `none` only).
- Do NOT commit. Leave changes in the working tree for human review.

## Self-verification (MUST run before you finish — report ACTUAL results)
1. `npm.cmd run lint` — exit 0.
2. `node --test --test-isolation=none src/__tests__/*.test.ts` — report counts; if git-spawn
   tests hit sandbox EPERM, say exactly which (the host re-runs everything).
3. `npm.cmd run build` — exit 0.
4. `node bin/replay.js --help` — exit 0, PT-BR, shows the new serve usage.

## Final message (your output)
- Files created/changed (paths).
- How served-session freshness works (2-3 sentences: object identity vs getter).
- Test/lint/build ACTUAL results.
- Any deviation from this spec and why (or "none").
- Explicit human follow-ups (or "none").
