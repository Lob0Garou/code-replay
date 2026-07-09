# Instruções Para Agentes

## Contrato congelado

O contrato v1 da sessão está congelado. Não altere sem uma tarefa explícita de migração de schema:

- `src/shared/session-schema.ts`
- `src/shared/constants.ts`
- `src/shared/blob-provider.ts`
- `fixtures/demo-session/session.json`
- `src/server/app.ts`
- `src/server/fixture-blobs.ts`
- `src/server/start.ts`
- `src/server/open-browser.ts`
- `src/cli/index.ts`
- `bin/replay.js`

Documentação do contrato: `docs/schema-session.md`.

## Invariante do gravador

`replay record` nunca deve alterar `HEAD`, o index real nem a worktree do usuário. Snapshots usam `GIT_INDEX_FILE` isolado em `.git/replay/` e movem apenas refs sob `refs/replay/*`.

Esse invariante é testado em `src/__tests__/recorder.test.ts` comparando status, `HEAD` e hash do index real antes/depois dos snapshots.

## Regras de código

- Não usar `enum`, `namespace` nem parameter properties em TypeScript; o Node 24 executa `.ts` por type-stripping.
- Imports relativos dentro de `src/` devem trazer extensão `.ts`.
- Use `import type` para imports usados apenas como tipo.
- Strings visíveis ao usuário devem estar em português brasileiro.
- No Windows, use `npm.cmd`; não use o shim `npm.ps1`.
- Não rode processos longos ou bloqueantes durante verificação: nada de `vite`, `dev:ui`, `dev:server` ou servidor standalone.
- Não modificar `package.json`, `package-lock.json`, `.gitignore`, `_codex-specs/` ou `_codex-runs/` sem instrução explícita.

## Testes

- Testes ficam em `src/__tests__/`.
- Testes que escrevem arquivos usam subdiretórios exclusivos sob `test/.tmp/`.
- No sandbox, rode `node --test --test-isolation=none src/__tests__/`.
- Para validação completa, rode também `npm.cmd run lint` e `npm.cmd run build`.
