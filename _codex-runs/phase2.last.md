Implemented Phase 2 recorder.

**Files**
Changed/created:
`src/recorder/session-state.ts`, `src/recorder/snapshot.ts`, `src/recorder/watcher.ts`, `src/cli/cmd-record.ts`, `src/__tests__/recorder.test.ts`, `src/core/git.ts`, `src/core/steps.ts`, `src/cli/index.ts`.

**Invariant Audit**
Mutating git calls emitted:
- `src/recorder/snapshot.ts`: `git read-tree <baseSha>` writes only to temp index via `GIT_INDEX_FILE=<gitDir>/replay/index-<sessionId>`.
- `src/recorder/snapshot.ts`: `git add -A .` writes only to the same temp index.
- `src/recorder/snapshot.ts`: `git write-tree` creates a tree object from the temp index.
- `src/recorder/snapshot.ts`: `git commit-tree ...` creates commit objects only; no HEAD/index/worktree mutation.
- `src/recorder/snapshot.ts`: `git update-ref refs/replay/<sessionId> <commitSha>` moves only `refs/replay/*`.
- `src/cli/cmd-record.ts`: `git update-ref -d refs/replay/<sessionId>` deletes only replay refs during `sessions clean`.

No `checkout`, `reset`, `stash`, `merge`, `restore`, or default-index `add` was added outside test fixture setup.

**Verification**
- `npm.cmd run lint`: exit 0.
- `node --test --test-isolation=none src/__tests__/*.test.ts`: exit 1, 19 total, 12 pass, 7 fail.
  All 7 failures are `git init -b main: spawn EPERM` from Node `child_process`, including 2 pre-existing engine tests and 5 new git-backed recorder tests. I confirmed `git --version` works in shell, while `node -e child_process.execFile('git', ...)` fails with `spawn EPERM`.
- `npm.cmd run build`: exit 0. Vite still emits the existing large chunk warning.

**Deviations**
Test execution is partially blocked by sandbox `spawn EPERM`; no fake pass reported. The pure debouncer test passes.

**Human Follow-Ups**
Run the full test command on a host where Node can spawn `git` to validate the git-backed recorder cases end-to-end.