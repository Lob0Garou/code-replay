Implemented Phase 5 polish/docs in the working tree.

**Files created/changed**
- `README.md`
- `AGENTS.md`
- `docs/decisoes.md`
- `docs/schema-session.md` new
- `src/cli/index.ts`
- `src/cli/cmd-annotate.ts`
- `src/cli/cmd-record.ts`
- `src/__tests__/cli-friendly-errors.test.ts` new
- `vite.config.ts`

Confirmed unchanged/kept:
- `CLAUDE.md` remains a one-line pointer.
- `bin/replay.js` already has `Compile primeiro: npm run build`.

**Verification**
- `npm.cmd run lint`: exit 0.
- `node --test --test-isolation=none src/__tests__/*.test.ts`: 28 tests, 20 pass, 8 fail.
  Failing tests are all `spawn EPERM` on git temp repo creation: 2 in `engine.test.ts`, 1 in `integration.test.ts`, 5 in `recorder.test.ts`.
- `npm.cmd run build`: exit 0. Vite chunk-size warning is gone.
- `node bin/replay.js --help`: exit 0, grouped PT-BR help shown.
- `node bin/replay.js annotate arquivo-que-nao-existe.json`: `LASTEXITCODE=2`, friendly message, no stack trace.
- `node bin/replay.js .` from `test/.tmp/non-git-cli-check`: `LASTEXITCODE=2`, friendly `spawn EPERM` guard due sandbox git-spawn block.

**Error guards added**
- `annotate` missing file: before `arquivo de sessão inválido... ENOENT...` → after `arquivo de sessão não encontrado` + export hint.
- Main replay non-git error: before raw git/core message → after clear PT-BR error + `replay --fixture` hint.
- Repo with no commits: before raw git message → after clear “repositório ainda não tem nenhum commit” + fixture hint.
- Sandbox/git spawn EPERM: before raw `Falha ao executar git ... spawn EPERM` → after clear PT-BR EPERM message.
- `record note` without active session: before no next-step hint → after message points to `replay record start [caminho]`.

**Deviation**
- The specific non-git message could not be exercised in this sandbox because Node child_process cannot spawn `git` here; the command hit the new friendly EPERM guard instead. Code path for the core “não é repo git” message is mapped, but runtime proof needs an environment where Node can spawn git.

**Human follow-ups**
- Run the full test command once outside the sandbox/git-spawn restriction to confirm the 8 EPERM-blocked tests.