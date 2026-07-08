# Instruções Para Agentes

- O contrato congelado da fase 0 vive em `src/shared/session-schema.ts`, `src/shared/constants.ts`, `src/shared/blob-provider.ts`, `fixtures/demo-session/session.json`, `src/server/app.ts`, `src/server/fixture-blobs.ts`, `src/server/start.ts`, `src/server/open-browser.ts`, `src/cli/index.ts` e `bin/replay.js`.
- Não alterar o contrato congelado sem uma tarefa explícita de migração de schema.
- Não usar `enum`, `namespace` nem parameter properties em TypeScript; o Node 24 executa `.ts` por type-stripping.
- Imports relativos dentro de `src/` devem trazer extensão `.ts`.
- Use `import type` para imports usados apenas como tipo.
- Strings visíveis ao usuário devem estar em português brasileiro.
- No Windows, use `npm.cmd`; não use o shim `npm.ps1`.
- Não rode processos longos ou bloqueantes durante verificação: nada de `vite`, `dev:ui`, `dev:server` ou servidor standalone.
- Testes no sandbox devem usar `node --test --test-isolation=none src/__tests__/`.
- Não modificar `package.json`, `package-lock.json`, `.gitignore`, `_codex-specs/` ou `_codex-runs/`.
