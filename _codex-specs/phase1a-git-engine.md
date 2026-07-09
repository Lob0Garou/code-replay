# Codex Specialist Spec — Phase 1A: Git Engine (commits → session.json)

You are a senior Node.js + git-internals engineer working on **Code Replay**, a local web app that
replays a git repository's change history as an animated, AI-narrated walkthrough. Stack: Node 24
ESM (native type-stripping), TypeScript 5.9, Express 5, zod 4, `node --test`. User-facing strings
are Portuguese (BR).

You are running INSIDE a git worktree of the project at the current working directory (branch
`phase/1a-engine`; Phase 0 scaffold is already committed on `main` and present here). All paths
below are relative to that root. `node_modules` is pre-installed — do NOT run `npm install`.

## Mission
Implement the git engine that turns a target repository's commit history into a valid
`session.json` (schemaVersion 1) and wire it to `replay <caminho> --export`. Additive only — the
FROZEN CONTRACT (`src/shared/session-schema.ts`, `src/shared/blob-provider.ts`,
`fixtures/demo-session/`, `scripts/validate-session.mjs`, server routes) and the UI (`ui/`) must
not change. Your output MUST validate against the frozen schema.

## Critical platform constraints
- `.ts` extensions on ALL relative imports under `src/`; no TS `enum`/`namespace`; `import type`
  for type-only imports (Node 24 type-stripping + `rewriteRelativeImportExtensions`).
- Shell out to git with `execFile` (`node:child_process`, promisified) — NEVER `exec`, NEVER a
  shell. Always pass `-c core.quotepath=false -c color.ui=false` and prefer NUL separators.
- All git commands against the TARGET repo are READ-ONLY (`log`, `diff`, `show`, `cat-file`,
  `rev-parse`, `mktree`). You never mutate the target repo in this phase.
- In your sandbox: `npm.cmd` (never `npm`); tests via
  `node --test --test-isolation=none src/__tests__/` (do NOT persist the flag anywhere).

## Task 1 — Git runner (`src/core/git.ts`)
`runGit(repoRoot: string, args: string[], opts?)` → `{ stdout, stderr }` via promisified
`execFile('git', ['-c','core.quotepath=false','-c','color.ui=false', ...args], { cwd: repoRoot,
maxBuffer: 64 * 1024 * 1024 })`. Also `runGitBuffer(...)` returning a `Buffer` for blob reads.
Clear PT-BR error when the directory is not a git repo (detect via `rev-parse --git-dir`).

## Task 2 — Step extraction (`src/core/steps.ts`)
`extrairPassosDeCommits(repoRoot, { commits?: number, desde?: string })` →
ordered commit list. Implementation:
1. `git log --reverse --format=%H%x1f%an%x1f%aI%x1f%s%x1f%b%x1e` over the range: if `desde` is
   given use `<desde>..HEAD`; else if `commits` is given, resolve the last N shas of HEAD
   (`git log -n N --format=%H` then reverse); default `commits = 10`.
2. Parse with `\x1f`/`\x1e` separators (subject+body → `mensagem`; body may be empty).
3. The diff base of each step is its first parent; for a root commit use the empty tree
   (compute once per repo: `git mktree` with EMPTY stdin → empty tree sha; works on sha1 and
   sha256 repos).
4. Build each `Passo` per the frozen schema: `id` = sha, `indice` = position, `tipo: 'commit'`,
   `autor`, `quando` = author date ISO, `mensagem`, `stats` from `--numstat`, `arquivos` from
   Task 3+4, `anotacao: null`.

`montarSessao(repoRoot, passos, fonte)` assembles the `Sessao`: `repo.nome` = basename of the
resolved root, `repo.raiz` = absolute path with forward slashes, `repo.branch` =
`git rev-parse --abbrev-ref HEAD`, `gerador`/`criadoEm`/`schemaVersion` from shared constants.

## Task 3 — Diff parser (`src/core/diff-parser.ts`)
Hand-rolled unified-diff parser (~150 lines; do NOT add a dependency). Input: output of
`git diff --find-renames --unified=3 <base> <sha>` (text) plus, separately,
`git diff --name-status --find-renames -z <base> <sha>` (statuses, NUL-separated) and
`git diff --numstat -z <base> <sha>` (stats; `-` = binary). Output per file: `caminho`,
`caminhoAnterior` (status R), `status` ('M'|'A'|'D'|'R' — map git's `R###` to 'R'), `binario`,
`hunks` with exact `velhoInicio/velhoLinhas/novoInicio/novoLinhas` and `linhas`
(`ctx`/`add`/`del` with raw `texto`, prefix stripped). Handle: multi-hunk files, `\ No newline
at end of file` (skip marker lines), `new file mode`/`deleted file mode`, `Binary files ... differ`
(→ `binario: true`, `hunks: []`), rename headers (`rename from`/`rename to`), quoted/accented
paths (quotepath is off), CRLF content. Copy statuses (`C###`) map to 'A'.

## Task 4 — Highlight ranges (`src/core/highlight-ranges.ts`)
From a file's hunks compute `linhasDestaque` (merged, sorted `[inicio, fim]` ranges — 1-based —
covering the `add` lines in the NEW file, coalescing adjacent/overlapping ranges) and
`marcadoresRemocao` (for hunks containing ONLY `del`+`ctx` lines: `{ apos: <line in the new file
after which the deletion happened> }`, 0 = top). A deleted file (`status D`) has
`linhasDestaque: []` and a single `marcadoresRemocao: [{ apos: 0 }]`.

## Task 5 — Language map + git blobs (`src/core/linguagem.ts`, `src/core/blob.ts`)
1. `linguagem.ts`: extension → shiki language id ('typescript','javascript','tsx','jsx','json',
   'markdown','css','html','yaml','python','csharp','sql','powershell','bash','toml', fallback
   'text'). Cover dotfiles like `.gitignore` → 'text'.
2. `blob.ts`: `class GitBlobProvider implements BlobProvider` (import the frozen interface):
   `getBlob(stepId, caminho)` → `git show <stepId>:<caminho>` via `runGitBuffer`; `binario` =
   NUL byte in the first 8 KB; binary → `conteudo: ''`; missing path → `null`. For a file DELETED
   in that step, fall back to `<stepId>~1:<caminho>` so the UI can show the previous content.

## Task 6 — Wire the CLI (`src/cli/`)
`replay <caminho> --export <arquivo> [--commits N] [--desde <ref>] [--sem-ia] [--no-open]` must:
resolve `<caminho>` to a git root (PT-BR error, exit 2 if not a repo), build the session via the
engine, write it (creating parent dirs), print PT-BR summary (`Sessão exportada: N passos → <arquivo>`),
exit 0 — WITHOUT starting the server. `replay <caminho>` without `--export` still exits 2 with
PT-BR `A visualização de repositórios reais chega na fase 4. Use --export ou --fixture.`
Keep every existing `--fixture`/`demo` behavior intact.

## Task 7 — Tests (`src/__tests__/engine.test.ts`, `src/__tests__/diff-parser.test.ts`)
- Fixture repos MUST be created under `test/.tmp/` INSIDE this workdir (the sandbox can write
  there; do NOT use os.tmpdir()). Create via `runGit` with
  `git -c user.email=t@t -c user.name=t commit ...` (init with `git init -b main`). Remove in
  `after()` (best-effort; ignore EBUSY on Windows).
- `diff-parser.test.ts` — pure-string fixtures (no git needed): multi-hunk modify, rename, new
  file, deleted file, binary marker, no-newline marker, accented path. Assert exact hunks and
  highlight ranges (including `marcadoresRemocao` for a deletion-only hunk).
- `engine.test.ts` — programmatic repo with 4 commits: (1) add `a.ts`; (2) multi-hunk modify
  `a.ts` + add `b.md`; (3) rename `a.ts` → `src/a.ts`; (4) delete `b.md` + add a small BINARY file
  (Buffer with NUL bytes). Assert: 4 passos in order, statuses A/M/R/D + binary flag, stats,
  `mensagem`, root-commit diff against empty tree works, and the full session round-trips through
  `sessionSchema.safeParse` successfully. Also test `GitBlobProvider` (content of `src/a.ts` at
  step 3; deleted-file fallback at step 4; binary → `binario: true`).

## Hard guardrails (do not violate)
- Do NOT modify: `src/shared/`, `fixtures/`, `scripts/validate-session.mjs`, `ui/`,
  `src/server/` (routes are frozen; the engine plugs in at phase 4), `package.json`,
  `package-lock.json`, `.gitignore`, `_codex-specs/`, `_codex-runs/`, existing tests, configs
  (`tsconfig*`, `eslint.config.js`, `vite.config.ts`, `tailwind.config.js`, `postcss.config.js`).
- Do NOT run `npm install`. New dependency needed → STOP and flag it in the final message.
- Do NOT start long-running processes (no dev servers). Only terminating commands.
- Additive only. Do NOT commit. Leave changes in the working tree for human review.

## Self-verification (MUST run before you finish — report ACTUAL results)
1. `npm.cmd run lint` — exit 0.
2. `node --test --test-isolation=none src/__tests__/` — ALL pass (existing Phase 0 tests must
   stay green); report pass/fail counts.
3. `npm.cmd run build` — exit 0.
4. End-to-end in your sandbox: create a throwaway 2-commit repo under `test/.tmp/e2e/`, run
   `node bin/replay.js test/.tmp/e2e --export test/.tmp/e2e-session.json --no-open`, then
   `node scripts/validate-session.mjs test/.tmp/e2e-session.json` — both exit 0; report the step
   count printed.

## Final message (your output)
- Files created/changed (paths).
- Parser edge cases you verified (1 line each).
- Test result (pass/fail counts), lint, build, e2e validator — ACTUAL numbers.
- Any deviation from this spec and why (or "none").
- New dependency flagged (or "none"). Explicit human follow-ups (or "none").
