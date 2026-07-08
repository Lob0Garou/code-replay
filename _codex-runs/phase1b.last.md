Implementado dentro de `ui/` apenas.

**Arquivos**
- [App.tsx](</C:/Users/Yuri/Desktop/yuri/06-Projetos-e-Labs/code-replay-wt-1b/ui/src/App.tsx>)
- [index.css](</C:/Users/Yuri/Desktop/yuri/06-Projetos-e-Labs/code-replay-wt-1b/ui/src/index.css>)
- [main.tsx](</C:/Users/Yuri/Desktop/yuri/06-Projetos-e-Labs/code-replay-wt-1b/ui/src/main.tsx>)
- [replayStore.ts](</C:/Users/Yuri/Desktop/yuri/06-Projetos-e-Labs/code-replay-wt-1b/ui/src/state/replayStore.ts>)
- [shiki.ts](</C:/Users/Yuri/Desktop/yuri/06-Projetos-e-Labs/code-replay-wt-1b/ui/src/lib/shiki.ts>)
- [PlaybackControls.tsx](</C:/Users/Yuri/Desktop/yuri/06-Projetos-e-Labs/code-replay-wt-1b/ui/src/components/PlaybackControls.tsx>)
- [CodeViewer.tsx](</C:/Users/Yuri/Desktop/yuri/06-Projetos-e-Labs/code-replay-wt-1b/ui/src/components/CodePane/CodeViewer.tsx>)
- [FileTabs.tsx](</C:/Users/Yuri/Desktop/yuri/06-Projetos-e-Labs/code-replay-wt-1b/ui/src/components/CodePane/FileTabs.tsx>)
- [useScrollToHighlight.ts](</C:/Users/Yuri/Desktop/yuri/06-Projetos-e-Labs/code-replay-wt-1b/ui/src/components/CodePane/useScrollToHighlight.ts>)
- [Timeline.tsx](</C:/Users/Yuri/Desktop/yuri/06-Projetos-e-Labs/code-replay-wt-1b/ui/src/components/NarrativePane/Timeline.tsx>)
- [StepCard.tsx](</C:/Users/Yuri/Desktop/yuri/06-Projetos-e-Labs/code-replay-wt-1b/ui/src/components/NarrativePane/StepCard.tsx>)
- [SessionStats.tsx](</C:/Users/Yuri/Desktop/yuri/06-Projetos-e-Labs/code-replay-wt-1b/ui/src/components/NarrativePane/SessionStats.tsx>)

A máquina de replay fica em zustand: `idle`, `playing`, `paused`, `finished`; ao carregar a sessão entra em `playing`, agenda `setTimeout` por passo usando tamanho da anotação e velocidade, segura no passo se `anotacao` for `null`, avança até `finished`, e limpa/reagenda timer em pause, jump, restart, velocidade e anotação SSE.

**Verificação**
- `npm.cmd run lint`: exit 0.
- `npx.cmd tsc -p ui/tsconfig.json --noEmit`: exit 0.
- `npm.cmd run build`: exit 0; gerou `dist/ui/index.html`, `index-B6w3c6G3.js` e `index-teJ2fwZ5.css`. Vite emitiu warning de chunks grandes por Shiki.
- `node --test --test-isolation=none src/__tests__/`: exit 1 por `ERR_UNSUPPORTED_DIR_IMPORT` no Node v24.14.1 ao importar o diretório.
- Recuperação: `node --test --test-isolation=none src/__tests__/server.test.ts src/__tests__/schema.test.ts`: exit 0, 7/7 testes passaram.

**Desvios**
O comando exato de testes não ficou verde por comportamento de invocação do Node com diretório ESM; os arquivos de teste explícitos passaram. Não fiz smoke visual/browser porque a spec proibiu servidor/processos longos nesta execução.

**Follow-up humano**
Fazer smoke visual do autoplay, scroll+flash, clique na timeline, abas de arquivo, teclado e responsivo no browser/orquestrador.