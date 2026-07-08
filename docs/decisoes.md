# Decisões da Fase 0

## ADR 001 — Schema v1 congelado

O arquivo `src/shared/session-schema.ts` é a fonte única de verdade para CLI, servidor, UI e fases futuras. A versão inicial é `schemaVersion: 1` e mudanças incompatíveis exigem migração explícita.

## ADR 002 — BlobProvider como fronteira

O contrato `BlobProvider` separa metadados do replay do conteúdo completo dos arquivos. A fase 0 usa fixture local; fases futuras podem buscar blobs em commits, snapshots ou cache sem alterar rotas.

## ADR 003 — Porta padrão 4517

O servidor local usa `127.0.0.1:4517` por padrão e tenta até vinte portas seguintes quando a porta preferida está ocupada.
