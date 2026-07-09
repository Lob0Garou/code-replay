# Codex Specialist Spec — Phase 2: Session Recorder (shadow-commits)

You are a senior Node.js + git-plumbing engineer working on **Code Replay**, a local web app that
replays a git repository's change history as an animated, AI-narrated walkthrough. Stack: Node 24
ESM (native type-stripping), TypeScript 5.9, chokidar 5, `node --test`. User-facing strings are
Portuguese (BR).

You are running INSIDE a git worktree of the project at the current working directory (branch
`phase/2-recorder`; phases 0/1A/1B are already on `main` and present here). All paths below are
relative to that root. `node_modules` is pre-installed — do NOT run `npm install`.

## Mission
Implement the session recorder: while Yuri works in ANY target repo without committing, a watcher
takes automatic snapshots of every meaningful save as **shadow-commits** on `refs/replay/<id>` —
so the replay later shows the REAL order of his changes. THE INVIOLABLE INVARIANT: the recorder
NEVER touches the target repo's index, HEAD, worktree files, or `refs/heads/*`. It only creates
objects and moves refs under `refs/replay/`. The central test asserts `git status --porcelain`
is byte-identical before/after every snapshot.

## Verified state (real exports you will reuse)
- `runGit(repoRoot, args, opts)` / `runGitBuffer` — [src/core/git.ts:66,92]; `resolverGitRoot` at
  line 117. `GitOptions` currently has only `maxBuffer` — you MAY extend it additively with an
  optional `env?: Record<string, string>` merged over `process.env` (needed for `GIT_INDEX_FILE`).
- `extrairPassosDeCommits(repoRoot, opcoes)` [src/core/steps.ts:124] and
  `montarSessao(repoRoot, passos, fonte)` [src/core/steps.ts:140] — reuse their internals by
  ADDING new exported functions; do not change existing signatures.
- Frozen schema: `passoSchema` allows `tipo: 'snapshot'` and `fonte.tipo: 'shadow'` already.
- CLI router: `src/cli/index.ts` (single `main(args)` with `parseArgs`). Phase 3 is being built in
  PARALLEL and will also touch this file — so put ALL your logic in a NEW module
  `src/cli/cmd-record.ts` and add only a minimal, clearly-delimited dispatch block in
  `src/cli/index.ts` (a few lines routing the `record` and `sessions` commands before the
  existing flag handling).

## Task 1 — Snapshot engine (`src/recorder/snapshot.ts`, `src/recorder/session-state.ts`)
State lives under the target repo's GIT DIR (resolve it once via
`git rev-parse --absolute-git-dir` — never assume `.git` is a directory; worktrees have a file):
`<gitDir>/replay/` → `state.json`, `index-<sessionId>` (temp index),
`sessions/<sessionId>/meta.json`, `sessions/<sessionId>/notes.jsonl`.

Snapshot routine (`criarSnapshot(repoRoot, sessao)`):
1. Env for EVERY git call in this routine: `GIT_INDEX_FILE=<gitDir>/replay/index-<id>`, plus
   deterministic identity: `GIT_AUTHOR_NAME=code-replay`, `GIT_AUTHOR_EMAIL=replay@local`,
   `GIT_COMMITTER_NAME/EMAIL` idem (do not depend on the target repo's config).
2. First call of a session: `git read-tree <baseSha>` (baseSha = `rev-parse HEAD` captured at
   session start and stored in meta.json).
3. `git add -A .` (cwd = repoRoot) — writes ONLY to the temp index; honours `.gitignore` for free.
4. `git write-tree` → tree sha. If equal to the previous snapshot's tree (stored in state), skip
   (return `null` — a save with no real change is NOT a step).
5. `git commit-tree <tree> -p <prevCommit|baseSha> -m "snapshot HH:mm:ss — N arquivo(s)"` where N
   comes from `git diff-tree -r --name-only <prevTree> <tree>` (first snapshot: vs base tree).
6. `git update-ref refs/replay/<sessionId> <commitSha>`.
Session ids: `s-<yyyyMMdd-HHmmss>`. `meta.json`: `{ sessionId, baseSha, iniciadaEm,
encerradaEm|null }`.

## Task 2 — Watcher (`src/recorder/watcher.ts`)
- chokidar 5 over repoRoot, `ignoreInitial: true`, `ignored` as a FUNCTION (chokidar ≥4 has no
  glob support): ignore any path whose segments contain `.git`, `node_modules`, `dist`, `build`,
  `.replay`, or that resolves inside `<gitDir>`.
- Debounce as a PURE, injectable helper (`criarDebouncer({ silencioMs = 2000, minIntervaloMs =
  5000, agora = Date.now, agendar = setTimeout, cancelar = clearTimeout })`) so tests can drive it
  with `node:test` mock timers: fire after 2 s of silence, never more often than every 5 s; bursts
  of saves coalesce into ONE snapshot.
- Optional env `REPLAY_POLL=1` → chokidar `usePolling: true` (Windows flakiness escape hatch).

## Task 3 — CLI (`src/cli/cmd-record.ts` + minimal dispatch in `src/cli/index.ts`)
PT-BR output throughout:
- `replay record start [caminho]` — resolve git root; refuse (exit 2) if a `state.json` already
  marks an active session; create session, write `state.json` (`{ sessionId, ref, baseSha,
  iniciadaEm, pid }`), start watcher, print session id + dica ("Ctrl+C encerra; use `replay
  record note \"...\"` para anotar intenção"). FOREGROUND process; on SIGINT: final snapshot,
  stamp `encerradaEm` in meta.json, delete `state.json`, exit 0.
- `replay record note "<texto>"` [caminho] — requires active session (PT-BR error otherwise);
  append `{ ts, texto }` JSONL to `sessions/<id>/notes.jsonl`.
- `replay record stop [caminho]` — for orphaned state: if `state.json` exists but its pid is dead,
  clean it up; if alive, instruct to Ctrl+C (do NOT kill).
- `replay sessions list [caminho]` — `git for-each-ref refs/replay` + meta: id, snapshots count
  (`rev-list --count <ref> ^<baseSha>`), started/ended, active flag.
- `replay sessions clean [caminho] [--id <sessionId>]` — delete ref (`update-ref -d`), temp index,
  session dir; without `--id`, clean ALL ended sessions (never the active one).

## Task 4 — Shadow extraction (`src/core/steps.ts` additive + CLI export)
- Add `extrairPassosDeShadow(repoRoot, sessionId)`: `git log --reverse` over
  `refs/replay/<sessionId>` down to (excluding) `baseSha`, producing `Passo[]` with
  `tipo: 'snapshot'`, `autor: 'gravador'`, `mensagem` = the text of the LAST note whose `ts` is ≤
  the snapshot's commit time and > the previous snapshot's time (else `null`). Diff base of the
  first snapshot = `baseSha`. Reuse the existing per-commit diff machinery.
- `replay <caminho> --export <arquivo> --sessao <id|ultima>` exports the shadow session
  (`fonte: { tipo: 'shadow', ref: 'refs/replay/<id>', base: baseSha }`), validating against the
  frozen schema. `ultima` = highest session id with at least 1 snapshot.

## Task 5 — Tests (`src/__tests__/recorder.test.ts`)
Fixture repos under `test/.tmp/` (NOT os.tmpdir()); `git init -b main` + commits with
`-c user.email=t@t -c user.name=t`. Cover, in order of importance:
1. **THE central invariant**: repo with staged + unstaged + untracked changes → run
   `criarSnapshot` twice (with a file edit between) → `git status --porcelain` output
   byte-identical before/after; `rev-parse HEAD` unchanged; the REAL index file
   (`<gitDir>/index`) byte-identical (hash it before/after).
2. Dedup: snapshot with no changes since last → returns null, ref unmoved.
3. Chain: 3 edits → 3 snapshots → `rev-list --count` = 3; parents chain to baseSha.
4. Notes: note between snapshot 1 and 2 → attaches as `mensagem` of snapshot 2 only.
5. Extraction: `extrairPassosDeShadow` output round-trips `sessionSchema.safeParse`; hunks and
   `linhasDestaque` present for a modified file.
6. Debouncer with mock timers: burst of 5 events → exactly 1 fire after 2 s silence; events
   spread over 20 s → fires respect the 5 s floor.
Do NOT test the chokidar watcher end-to-end (flaky in sandbox) and do NOT invoke
`replay record start` as a child process in tests — test the pieces.

## Hard guardrails (do not violate)
- NEVER run mutating git commands against the DEFAULT index/HEAD of any repo: no `checkout`,
  `reset`, `stash`, `commit`, `add` (without the temp `GIT_INDEX_FILE`), `merge`, `restore`.
  Allowed writes: `update-ref` under `refs/replay/` only, `read-tree`/`add`/`write-tree` with the
  temp index env, `commit-tree` (pure object creation).
- Do NOT modify: `src/shared/`, `fixtures/`, `scripts/validate-session.mjs`, `ui/`,
  `src/server/`, `src/annotator/` (parallel phase), `src/core/` EXCEPT the additive changes named
  in Tasks (git.ts `env` option; steps.ts new exported functions), `package.json`,
  `package-lock.json`, `.gitignore`, configs, `_codex-specs/`, `_codex-runs/`, existing tests.
- In `src/cli/index.ts`, keep your edit to the MINIMAL dispatch block described in Task 3.
- No new npm dependencies; no `npm install`. No TS `enum`/`namespace`; `.ts` import extensions.
- Do NOT start long-running processes in your sandbox (no real `record start` runs — the watcher
  blocks forever). Tests and verification use ONLY terminating commands.
- Do NOT commit. Leave changes in the working tree for human review.

## Self-verification (MUST run before you finish — report ACTUAL results)
1. `npm.cmd run lint` — exit 0.
2. `node --test --test-isolation=none src/__tests__/*.test.ts` — ALL pass (13 existing + yours);
   report counts. (If git spawns hit EPERM in your sandbox, run what you can, report exactly what
   was blocked, and rely on the host gate — do not fake results.)
3. `npm.cmd run build` — exit 0.
4. Static check of the invariant: re-read your snapshot code and confirm in the final message that
   every git write path uses the temp `GIT_INDEX_FILE` or `refs/replay/` — list each mutating git
   call you emit and where it writes.

## Final message (your output)
- Files created/changed (paths).
- The list of mutating git calls + write target (invariant audit from step 4).
- Test/lint/build ACTUAL results (and anything sandbox-blocked).
- Any deviation from this spec and why (or "none").
- Explicit human follow-ups (or "none").
