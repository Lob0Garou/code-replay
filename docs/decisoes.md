# Decisões da Fase 0

## ADR 001 — Schema v1 congelado

O arquivo `src/shared/session-schema.ts` é a fonte única de verdade para CLI, servidor, UI e fases futuras. A versão inicial é `schemaVersion: 1` e mudanças incompatíveis exigem migração explícita.

## ADR 002 — BlobProvider como fronteira

O contrato `BlobProvider` separa metadados do replay do conteúdo completo dos arquivos. A fase 0 usa fixture local; fases futuras podem buscar blobs em commits, snapshots ou cache sem alterar rotas.

## ADR 003 — Porta padrão 4517

O servidor local usa `127.0.0.1:4517` por padrão e tenta até vinte portas seguintes quando a porta preferida está ocupada.

## ADR 004 — Shadow-commits com GIT_INDEX_FILE

O gravador usa `GIT_INDEX_FILE` isolado dentro de `.git/replay/` em vez de manter um `shadow.git` separado. Isso preserva `HEAD`, index real e worktree, mas reaproveita o banco de objetos e as regras do próprio repositório.

## ADR 005 — Fallback mecânico não entra no cache

O cache de anotação só grava respostas do provider titular. Quando Codex ou Claude falham e o resumo mecânico assume, gravar esse resultado sob a chave do provider contaminaria execuções futuras com uma resposta de fallback.

## ADR 006 — Spawn com .cmd/shell no Windows

Providers locais como `codex` e `claude` normalmente chegam como shims `.cmd` no Windows. Por isso os providers usam `.cmd` com `shell: true` no Windows, mantendo spawn direto nas demais plataformas.

## ADR 007 — Subdiretórios exclusivos em test/.tmp

Cada arquivo de teste usa seu próprio subdiretório em `test/.tmp/`. Isso evita corridas entre testes paralelos e impede que uma limpeza remova arquivos ainda usados por outro teste.

## ADR 008 — Listener local em serve.ts

O servidor de replay escuta somente em `127.0.0.1`, implementado em `src/cli/serve.ts`. A ferramenta é local por desenho e não expõe o replay na rede.
