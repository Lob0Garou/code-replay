Implantei a fase 0 no workspace.

**Arquivos Criados**
- Configs: `tsconfig.json`, `tsconfig.node.json`, `ui/tsconfig.json`, `vite.config.ts`, `tailwind.config.js`, `postcss.config.js`, `eslint.config.js`
- Contrato: `src/shared/session-schema.ts`, `src/shared/constants.ts`, `src/shared/blob-provider.ts`
- Fixture: `fixtures/demo-session/session.json`, `fixtures/demo-session/blobs/**`
- Server/CLI: `src/server/app.ts`, `fixture-blobs.ts`, `start.ts`, `open-browser.ts`, `index.ts`, `src/cli/index.ts`, `bin/replay.js`
- UI: `ui/index.html`, `ui/src/main.tsx`, `ui/src/index.css`, `ui/src/App.tsx`
- Testes/docs: `src/__tests__/schema.test.ts`, `src/__tests__/server.test.ts`, `README.md`, `AGENTS.md`, `CLAUDE.md`, `docs/decisoes.md`, `scripts/validate-session.mjs`

**Verificação**
- `npm.cmd run lint`: exit 0.
- `node --test --test-isolation=none src/__tests__/`: exit 1. Node 24.14.1 rejeitou o diretório ESM com `ERR_UNSUPPORTED_DIR_IMPORT` antes de carregar os testes.
- Comando equivalente por glob, `node --test --test-isolation=none src\__tests__\*.test.ts`: 7 testes, 7 pass, 0 fail.
- `npm.cmd run build`: exit 0. Confirmado: `dist/cli/index.js` e `dist/ui/index.html` existem.
- `node scripts/validate-session.mjs fixtures/demo-session/session.json`: exit 0, `OK: sessão válida — 5 passos`.
- `node bin/replay.js --help`: exit 0, usage em PT-BR.
- `node bin/replay.js --fixture --export test/.tmp/export-smoke.json --no-open`: exit 0.
- `node scripts/validate-session.mjs test/.tmp/export-smoke.json`: exit 0.
- Checagem extra da fixture: hunks, blobs e ranges de destaque consistentes.

**Desvios**
- O comando exato de teste por diretório falha no Node 24.14.1 neste host; os testes reais passam por glob.
- Adicionei `src/server/index.ts` para o script `dev:server` existente não apontar para arquivo ausente; não rodei servidor longo.

**Novas Dependências**
- none.

**Follow-ups Humanos**
- Decidir se o comando oficial de testes deve ser ajustado para glob em uma mudança futura, já que `src/__tests__/` não é aceito como alvo ESM por este Node.