Implemented Phase 1A engine surface and CLI export wiring.

Files created/changed:
- `src/core/git.ts`
- `src/core/steps.ts`
- `src/core/diff-parser.ts`
- `src/core/highlight-ranges.ts`
- `src/core/linguagem.ts`
- `src/core/blob.ts`
- `src/__tests__/diff-parser.test.ts`
- `src/__tests__/engine.test.ts`
- `src/cli/index.ts`

Parser edge cases verified:
- Multi-hunk modify with exact hunks and merged highlight ranges.
- Deletion-only hunk markers plus deleted-file marker `{ apos: 0 }`.
- Rename `R###`, copy `C### -> A`, new file, deleted file, binary marker.
- No-newline marker skipped, accented path preserved, CRLF diff normalized.

Verification results:
- `npm.cmd run lint`: exit 0.
- `npm.cmd run build`: exit 0.
- Literal required test command `node --test --test-isolation=none src/__tests__/`: exit 1, 0 pass / 1 fail, blocked by `ERR_UNSUPPORTED_DIR_IMPORT`.
- Test glob `node --test --test-isolation=none src\__tests__\*.test.ts`: exit 1, 11 pass / 2 fail. Both failures are `spawn EPERM` when Node tries `execFile('git', ...)`.
- E2E export: created 2-commit repo, but `node bin/replay.js ... --export ...` exits 1 at `git rev-parse --show-toplevel: spawn EPERM`; no step count printed.
- E2E validator: exit 1 because `test/.tmp/e2e-session.json` was not generated.

Deviations from spec: verification is blocked by this sandbox preventing Node `child_process` spawn. No new dependencies. Human follow-up: rerun the test/e2e sequence in an environment where Node can spawn `git`; also confirm whether the test command should use a glob instead of the unsupported directory path.