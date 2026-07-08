# Code Replay

Code Replay é um app local para reproduzir a evolução de um repositório git como um walkthrough animado e narrado em português brasileiro.

Status atual: fase 0. O contrato de sessão, a fixture demo, o servidor Express, o CLI e a UI placeholder estão scaffoldados para permitir as próximas fases em paralelo.

## Como rodar a demonstração

```powershell
npm.cmd run build
node bin/replay.js --fixture
```

Use `--no-open` para não abrir o navegador automaticamente.

## Testes e validação

```powershell
npm.cmd run lint
node --test --test-isolation=none src/__tests__/
npm.cmd run build
node scripts/validate-session.mjs fixtures/demo-session/session.json
```

## Exportar a sessão fixture

```powershell
node bin/replay.js --fixture --export test/.tmp/export-smoke.json --no-open
```

O motor git real chega na fase 1A. A UI animada chega na fase 1B.
