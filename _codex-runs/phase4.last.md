Implementado.

**Arquivos**
- [src/cli/serve.ts](/C:/Users/Yuri/Desktop/yuri/06-Projetos-e-Labs/code-replay/src/cli/serve.ts) criado
- [src/cli/index.ts](/C:/Users/Yuri/Desktop/yuri/06-Projetos-e-Labs/code-replay/src/cli/index.ts) alterado
- [src/__tests__/integration.test.ts](/C:/Users/Yuri/Desktop/yuri/06-Projetos-e-Labs/code-replay/src/__tests__/integration.test.ts) criado

**Sessão servida**
`createApp` já serializa `opts.sessao` no momento de cada `/api/session`, então mantive o mesmo objeto em memória. Como `anotarSessao` clona internamente, o `onAnotacao` procura o passo pelo `id`, grava `.anotacao` no objeto servido e depois emite `broadcast('annotation-ready', { passoId, anotacao })`.

**Verificação**
- `npm.cmd run lint`: exit 0
- `node --test --test-isolation=none src/__tests__/*.test.ts`: exit 1, 27 testes, 19 passaram, 8 falharam por `git init -b main: spawn EPERM`
- Falhas EPERM exatas: 2 em `engine.test.ts`, 1 em `integration.test.ts`, 5 em `recorder.test.ts`, todas no spawn de git via Node `child_process`
- `npm.cmd run build`: exit 0, com aviso Vite de chunks grandes
- `node bin/replay.js --help`: exit 0, PT-BR, mostra o novo uso de `replay <caminho>`

**Desvio**
Usei um listener local em `serve.ts` em vez de reutilizar `src/server/start.ts`, porque `startServer` retorna só a porta e não expõe o `Server` necessário para `encerrar()` e para descobrir a porta real quando `porta: 0`. Não alterei `start.ts` por estar fora da allowlist.

**Follow-up humano**
Re-rodar `node --test --test-isolation=none src/__tests__/*.test.ts` fora deste sandbox, onde Node consiga fazer `child_process` para `git`.