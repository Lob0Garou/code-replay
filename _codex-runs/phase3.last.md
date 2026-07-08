Implemented Phase 3 annotator.

**Files created/changed**
- `src/annotator/types.ts`
- `src/annotator/prompt.ts`
- `src/annotator/cache.ts`
- `src/annotator/pipeline.ts`
- `src/annotator/providers/codex.ts`
- `src/annotator/providers/claude.ts`
- `src/annotator/providers/none.ts`
- `src/annotator/providers/validacao.ts`
- `src/cli/cmd-annotate.ts`
- `src/cli/index.ts`
- `src/__tests__/annotator.test.ts`

**Prompt/truncation**
- Prompt includes repo/branch/passo/timestamp/mensagem, file list, full per-file stat block, reconstructed diff, and strict 7-field JSON instructions.
- Cache hash uses the complete reconstructed diff, provider, model, and `PROMPT_VERSION`.
- Prompt diff skips generated/lock artifacts except for the complete stat block.
- Binary files are summarized as binary entries.
- Large diffs are capped around 1500 lines total and 400 per file, preserving beginning/end with omission markers.

**Verification**
- `npm.cmd run lint`: exit 0.
- `node --test --test-isolation=none src/__tests__/*.test.ts`: exit 1; 19 tests total, 17 passed, 2 failed. Both failures are existing `engine.test.ts` cases blocked by sandbox `spawn EPERM` on `git init -b main`.
- New annotator tests: 6/6 passed.
- `npm.cmd run build`: exit 0, with Vite’s existing large chunk warning.
- `node bin/replay.js --help`: exit 0.
- `node bin/replay.js annotate --help`: exit 0.
- `node bin/replay.js --fixture --export test/.tmp/p3.json --no-open` + `node scripts/validate-session.mjs test/.tmp/p3.json`: exit 0.

**Deviations**
- None in implementation scope.
- Full test suite could not be all green inside this sandbox because existing git-spawn tests hit `spawn EPERM`.

**Human follow-ups**
- Run the real `codex` provider smoke on the host, outside the sandbox, as requested by the spec.