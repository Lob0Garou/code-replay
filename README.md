# Code Replay

[![CI](https://github.com/Lob0Garou/code-replay/actions/workflows/ci.yml/badge.svg)](https://github.com/Lob0Garou/code-replay/actions/workflows/ci.yml)

> **EN** — Code Replay is a local app that turns a git repository's change history into an auditable walkthrough: code on the left, a step-by-step narrative on the right, a clickable timeline and playback controls. It also ships a shadow-commit recorder (`replay record`) for capturing uncommitted work and an AI annotator that writes the narrative. Built for auditing AI-assisted work, explaining product evolution and demonstrating real work. Docs below are in Brazilian Portuguese; the CLI runs anywhere Node 24+ and git are available.

Code Replay é um app local que transforma a história de mudanças de um repositório git em um walkthrough auditável: código à esquerda, narrativa passo a passo em português brasileiro à direita, timeline clicável e controles de reprodução. Ele foi feito para revisar decisões técnicas, explicar evolução de produto e demonstrar trabalho real sem depender de um ambiente remoto.

O foco não é substituir `git log` ou review de PR. O foco é criar uma leitura guiada para auditoria e aprendizado: o dono do projeto consegue mostrar o que mudou, por que mudou, onde o risco ficou concentrado e como cada etapa se conecta ao resultado final.

## Requisitos

- Node.js 24 ou superior.
- Git instalado e disponível no `PATH`.

## Instalação

```powershell
npm.cmd install
npm.cmd run build
npm.cmd link
```

Depois do `npm.cmd link`, o comando global fica disponível como:

```powershell
replay --help
```

## Uso rápido

### Modo reunião

O modo reunião carrega um roteiro local já revisado, agrupa os commits em capítulos e abre as evidências correspondentes sem iniciar IA.

```powershell
replay C:\caminho\para\repo --modo-reuniao --roteiro C:\caminho\para\meeting.json
```

O servidor local oferece dois endereços: `/` é a apresentação pública e `/?visao=apresentador` é o console privado. Compartilhe somente a janela pública. O console privado nunca abre automaticamente; quando necessário, abra manualmente o segundo endereço apenas na máquina do apresentador.

Esse modo funciona inteiramente no ambiente local, sem IA e sem envio externo. O roteiro é lido do disco e a apresentação não depende de deploy ou serviço remoto.

Use `←` e `→` para navegar, `O` para voltar à visão geral, `Q` para abrir as perguntas prováveis, `E` para abrir as evidências e `Esc` para fechar painéis. O roteiro define a base e o head da revisão, os estados de validação, as perguntas prováveis e o fechamento da apresentação.

### 1. Replay de commits

```powershell
replay C:\caminho\para\repo
```

Por padrão, o app usa os últimos 10 commits, abre um servidor local e tenta abrir o navegador. Para limitar ou escolher um intervalo:

```powershell
replay . --commits 5
replay . --desde main~10
```

### 2. Gravador para trabalho sem commits

Use o gravador quando você quer capturar evolução de trabalho local sem mexer no `HEAD`, no index real ou na worktree.

```powershell
replay record start .
```

Enquanto ele roda, trabalhe normalmente no repo. Em outro terminal, registre notas quando fizer sentido:

```powershell
replay record note "ajustei o fluxo de login"
```

Volte ao terminal do gravador e pressione `Ctrl+C` para encerrar. Depois, abra a última sessão:

```powershell
replay . --sessao ultima
```

O gravador cria shadow-commits em `refs/replay/*` e mantém os metadados em `.git/replay/`.

### 3. Demo embutida

```powershell
replay --fixture
replay demo
```

Na UI: `Espaço`, `←` e `→` avançam ou navegam pelos passos, e `R` reinicia. Ao final, a timeline fica clicável para voltar a qualquer passo.

## Referência de comandos

| Comando | O que faz |
| --- | --- |
| `replay <caminho>` | Serve o replay dos commits do repositório. |
| `replay <caminho> --commits N` | Usa os `N` commits mais recentes. |
| `replay <caminho> --desde <ref>` | Usa commits em `<ref>..HEAD`. |
| `replay <caminho> --sessao <id\|ultima>` | Serve uma sessão gravada por shadow-commits. |
| `replay <caminho> --provider codex\|claude\|none` | Escolhe o provider de anotação em segundo plano. |
| `replay <caminho> --sem-ia` | Usa somente anotação mecânica local. |
| `replay <caminho> --modo-reuniao --roteiro <meeting.json>` | Serve uma apresentação local com janela pública e console privado, sem IA ou envio externo. |
| `replay <caminho> --port 4517` | Define a porta preferida do servidor local. |
| `replay <caminho> --no-open` | Não abre o navegador automaticamente. |
| `replay --fixture` | Serve a sessão demo embutida. |
| `replay demo` | Atalho para a sessão demo embutida. |
| `replay <caminho> --export <arquivo.json>` | Exporta a sessão de commits sem servir. |
| `replay <caminho> --export <arquivo.json> --sessao <id\|ultima>` | Exporta uma gravação sem servir. |
| `replay --fixture --export <arquivo.json>` | Exporta a demo embutida. |
| `replay record start [caminho]` | Inicia o gravador de sessão. |
| `replay record note "texto" [caminho]` | Registra uma nota na sessão ativa. |
| `replay record stop [caminho]` | Finaliza estado órfão de uma sessão cujo processo já parou. |
| `replay sessions list [caminho]` | Lista sessões gravadas em `refs/replay/*`. |
| `replay sessions clean [caminho]` | Remove sessões encerradas. |
| `replay sessions clean [caminho] --id <sessionId>` | Remove uma sessão específica, se ela não estiver ativa. |
| `replay annotate <arquivo.json>` | Anota uma sessão exportada e regrava o arquivo. |
| `replay annotate <arquivo.json> --provider codex\|claude\|none` | Escolhe o provider para anotação offline. |
| `replay annotate <arquivo.json> --limit N` | Anota no máximo `N` passos pendentes. |
| `replay annotate <arquivo.json> --cache-dir <dir>` | Usa um diretório de cache específico. |
| `replay --help` | Mostra a ajuda da CLI. |

## Como a anotação IA funciona

O replay é montado primeiro com dados mecânicos de git: commits, diffs, hunks, estatísticas e arquivos. Depois, a anotação roda em segundo plano com o provider escolhido: `codex`, `claude` ou `none`.

O cache é por hash do diff reconstruído, provider, modelo e versão do prompt. Em repositórios git, ele fica em `.git/replay/cache/annotations/`; para arquivos exportados fora de um repo, cai para um cache local ao lado do JSON. Respostas do fallback mecânico não entram no cache, porque gravá-las com a chave de um provider real contaminaria replays futuros.

Se o provider falhar, o app usa um resumo mecânico local para manter o replay utilizável. O custo de providers externos depende do tamanho do diff e do modelo, mas a ordem esperada é de centavos por sessão típica.

## Arquitetura em 10 linhas

1. A CLI em `src/cli/` interpreta comandos e flags.
2. O motor git em `src/core/` extrai commits, diffs, hunks e blobs.
3. Tudo vira `session.json` v1, validado por zod.
4. O contrato congelado vive em `src/shared/session-schema.ts`.
5. O servidor Express expõe sessão, blobs e eventos locais.
6. A UI React consome a sessão e controla playback/timeline.
7. Shiki destaca código na UI.
8. O anotador gera narrativa em PT-BR ou usa fallback mecânico.
9. O gravador cria snapshots com `GIT_INDEX_FILE` isolado.
10. Shadow-commits ficam em `refs/replay/*`, sem tocar no histórico do usuário.

## Garantias de segurança do gravador

Invariante: `replay record` nunca altera `HEAD`, o index real nem o conteúdo da worktree do usuário. Ele escreve snapshots usando `GIT_INDEX_FILE` apontando para um index próprio em `.git/replay/` e move apenas refs sob `refs/replay/*`.

Esse invariante é testado em `src/__tests__/recorder.test.ts`: o teste compara status, `HEAD` e hash byte a byte do index real antes e depois dos snapshots. Também há testes para deduplicação, cadeia linear de snapshots, notas entre snapshots e extração de sessão shadow válida.

## Solução de problemas

| Problema | O que fazer |
| --- | --- |
| Porta ocupada | A CLI tenta portas seguintes a partir da porta preferida. Se quiser controlar, use `--port <n>`. |
| Diretório não é repo git | Rode dentro de um repositório ou use `replay --fixture` para abrir a demo. |
| Repo sem commits | Faça pelo menos um commit antes do replay de commits, ou use o gravador após existir um commit base. |
| `codex` ausente | Use `--provider none` ou `--sem-ia`; o replay continua com anotação mecânica. |
| `claude` ausente | Use `--provider codex`, `--provider none` ou `--sem-ia`. |
| JSON exportado inválido | Gere novamente com `replay <caminho> --export sessao.json` e rode `replay annotate sessao.json`. |

## Limitações conhecidas e roadmap curto

- Export HTML estático.
- Mapa de arquivos para navegar por áreas do repo.
- Diff lado a lado.
- Modo quiz para aprendizado guiado.
