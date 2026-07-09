# Codex Specialist Spec — Phase 5: Polish + Documentação PT-BR

You are a senior developer-experience engineer working on **Code Replay**, a finished local web
app that replays a git repository's change history as an animated, AI-narrated walkthrough
(left pane: code with highlighted changes; right pane: step-by-step PT-BR narrative; clickable
timeline; restart). Stack: Node 24 ESM, TypeScript 5.9, Express 5, Vite 8 + React 19 + Tailwind,
zod 4, shiki 4, chokidar 5, `node --test`.

You are running INSIDE the project checkout at the current working directory (branch `main`,
phases 0–4 all merged and verified: 27/27 tests, lint 0, build 0). All paths below are relative
to that root. `node_modules` is pre-installed — do NOT run `npm install`.

## Mission
Make the tool feel finished for its owner (Yuri, a Brazilian dev who will demo this to clients):
a complete PT-BR README, polished `--help`, friendly errors on the most common mistakes, and an
honest decision log. NO new features; NO behavior changes beyond error messages and help text.

## The real CLI surface (document EXACTLY this — verify against `src/cli/index.ts` before writing)
- `replay <caminho>` — serve o replay de um repo (commits; `--sessao <id|ultima>` p/ gravações),
  anotação IA em segundo plano (`--provider codex|claude|none`, `--sem-ia`), `--port`,
  `--no-open`, `--commits N`, `--desde <ref>`.
- `replay --fixture` / `replay demo` — sessão de demonstração embutida.
- `replay <caminho> --export <arquivo.json>` — exporta a sessão sem servir.
- `replay record start|note "..."|stop [caminho]` — gravador de sessão (shadow-commits em
  `refs/replay/*`, nunca toca index/HEAD/worktree do usuário).
- `replay sessions list|clean [caminho] [--id <sessionId>]`.
- `replay annotate <arquivo.json> [--provider ...] [--limit N] [--cache-dir <dir>]`.
- UI: Espaço play/pausa, ←/→ passos, R reinicia, 1/2/3 velocidade; timeline clicável ao final.

## Task 1 — `README.md` (rewrite, PT-BR)
Sections: o que é (2 parágrafos, foco em auditoria + aprendizado); requisitos (Node 24+, git);
instalação (`npm.cmd install`, `npm.cmd run build`, `npm.cmd link` → comando global `replay`);
uso rápido (os 3 fluxos: replay de commits, gravador p/ trabalho sem commits, demo); referência
completa de comandos (tabela); como a anotação IA funciona (providers, cache por hash em
`.git/replay/cache/`, fallback mecânico, custo ~centavos por sessão); arquitetura em 10 linhas
(CLI → motor git → session.json v1 → servidor Express → UI React; gravador via GIT_INDEX_FILE
isolado); garantias de segurança do gravador (o invariante + como é testado); solução de
problemas (porta ocupada, repo sem commits, codex ausente); limitações conhecidas e roadmap
curto (export HTML, mapa de arquivos, diff lado a lado, modo quiz). Tom direto, sem hype.

## Task 2 — Help + erros amigáveis
1. Reorganize `USO` in `src/cli/index.ts`: group by fluxo (Replay / Gravador / Utilitários) with
   one-line PT-BR descriptions — keep ALL existing flags/commands, change presentation only.
2. Friendly PT-BR errors (verify current behavior first; only touch messages/guards, not logic):
   - `replay` num diretório que não é repo git → mensagem clara + dica do `--fixture`.
   - Repo sem nenhum commit → mensagem clara (hoje provavelmente erro cru do git).
   - `replay annotate` com arquivo inexistente → mensagem clara (sem stack trace).
   - `replay record note` sem sessão ativa → já existe; confirme que a mensagem orienta
     `record start`.
3. `bin/replay.js` when `dist/` is missing already says "Compile primeiro: npm run build" —
   confirm and keep.

## Task 3 — Housekeeping
1. `docs/decisoes.md` — append short ADRs: shadow-commits via GIT_INDEX_FILE (por que não
   shadow.git separado), cache não guarda fallback, spawn .cmd/shell no Windows, subdirs
   exclusivos em test/.tmp, listener local em serve.ts.
2. `AGENTS.md` — update to final state: frozen-contract file list, invariante do recorder, regras
   (npm.cmd, .ts imports, no enums, no long-running in sandbox), test layout.
3. `CLAUDE.md` — keep as one-line pointer.
4. `vite.config.ts` — silence the chunk-size warning HONESTLY: add
   `build: { chunkSizeWarningLimit: 1200 }` with a PT-BR comment explaining shiki is the bulk and
   is loaded lazily per language at runtime. Do not attempt code-splitting.
5. `docs/schema-session.md` — NEW: document schema v1 field by field (PT-BR), marking it as the
   frozen contract, with a minimal valid example.

## Hard guardrails (do not violate)
- NO behavior changes except the error-message guards described in Task 2.2 and the vite warning
  limit. Do NOT touch: `src/shared/` (schema stays frozen), `fixtures/`, `scripts/`, `ui/src`
  components/state, `src/core/`, `src/recorder/`, `src/annotator/`, `src/server/`,
  `package.json`, `package-lock.json`, `.gitignore`, `_codex-specs/`, `_codex-runs/`, tests
  (except ADDING a test only if you add an error guard worth pinning).
- Allowed to modify: `README.md`, `AGENTS.md`, `CLAUDE.md`, `docs/*`, `src/cli/*` (messages/help/
  guards only), `vite.config.ts` (warning limit only), `bin/replay.js` (message only).
- No new npm dependencies; no `npm install`; no long-running processes; no TS enums.
- Do NOT commit. Leave changes in the working tree for human review.

## Self-verification (MUST run before you finish — report ACTUAL results)
1. `npm.cmd run lint` — exit 0.
2. `node --test --test-isolation=none src/__tests__/*.test.ts` — report counts (sandbox EPERM on
   git-spawn tests is expected; name them).
3. `npm.cmd run build` — exit 0 AND the chunk warning is gone.
4. `node bin/replay.js --help` — exit 0, new grouped PT-BR usage.
5. `node bin/replay.js annotate arquivo-que-nao-existe.json` — exits non-zero with the friendly
   message, no stack trace.
6. `node bin/replay.js .` in a NON-git temp dir under `test/.tmp/` — friendly message, exit 2.

## Final message (your output)
- Files created/changed (paths).
- Test/lint/build ACTUAL results + confirmation the vite warning is gone.
- Every error-message guard you added (before → after, one line each).
- Any deviation from this spec and why (or "none").
- Explicit human follow-ups (or "none").
