import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';

import {
  executarComandoRecordOuSessions,
  montarSessaoShadowParaExport,
} from './cmd-record.ts';
import { servirRepositorio } from './serve.ts';
import { resolverGitRoot } from '../core/git.ts';
import { extrairPassosDeCommits, montarSessao } from '../core/steps.ts';
import { DEFAULT_PORT } from '../shared/constants.ts';
import { sessionSchema } from '../shared/session-schema.ts';
import { carregarMeetingPlan } from '../meeting/meeting-plan-loader.ts';
import { createApp } from '../server/app.ts';
import { FixtureBlobProvider } from '../server/fixture-blobs.ts';
import { openBrowser } from '../server/open-browser.ts';
import { startServer } from '../server/start.ts';
import type { OpcoesServirRepositorio } from './serve.ts';

const USO = `Uso:
  Replay
    replay <caminho> [--port 4517] [--no-open] [--sem-ia] [--provider codex|claude|none] [--commits N] [--desde ref]
      Serve um replay dos commits do repositório.
    replay <caminho> [--port 4517] [--no-open] [--provider codex|claude|none] [--sessao <id|ultima>]
      Serve uma gravação feita pelo gravador.
    replay <caminho> --modo-reuniao --roteiro <arquivo.json> [--port 4517] [--no-open]
      Serve uma apresentação curada pelo roteiro, sem anotações ou guias gerados por IA.
    replay --fixture [--port 4517] [--no-open]
      Serve a sessão demo embutida.
    replay demo [--port 4517] [--no-open]
      Atalho para a sessão demo embutida.

  Gravador
    replay record start [caminho]
      Inicia uma sessão de gravação por shadow-commits.
    replay record note "texto" [caminho]
      Registra uma nota para a sessão ativa.
    replay record stop [caminho]
      Finaliza o estado órfão de uma sessão ativa que já parou.

  Utilitários
    replay <caminho> --export arquivo.json [--commits N] [--desde ref] [--sem-ia] [--no-open]
      Exporta commits para session.json sem servir.
    replay <caminho> --export arquivo.json --sessao <id|ultima>
      Exporta uma gravação para session.json sem servir.
    replay --fixture --export arquivo.json
      Exporta a sessão demo embutida.
    replay sessions list [caminho]
      Lista sessões gravadas no repositório.
    replay sessions clean [caminho] [--id sessionId]
      Remove sessões gravadas encerradas ou uma sessão específica.
    replay annotate <arquivo-session.json> [--provider codex|claude|none] [--limit N] [--cache-dir <dir>]
      Anota uma sessão exportada e regrava o arquivo.

Opções:
  --fixture           Usa a sessão demo local
  --port <n>         Porta preferida do servidor local
  --no-open          Não abre o navegador automaticamente
  --sem-ia           Usa anotação mecânica local, sem chamar provider externo
  --provider <nome>  Provider de anotação em segundo plano: codex, claude ou none
  --commits <n>      Quantidade de commits recentes para servir/exportar
  --desde <ref>      Usa commits em <ref>..HEAD
  --sessao <id>      Usa uma sessão shadow por id ou "ultima"
  --export <arquivo> Exporta a sessão e encerra
  --modo-reuniao     Ativa a apresentação curada, sem processamento de IA
  --roteiro <arquivo> Usa o roteiro JSON obrigatório do modo reunião
  --help             Mostra esta ajuda`;

interface ValoresCli {
  fixture?: boolean;
  help?: boolean;
  port?: string;
  'no-open'?: boolean;
  'sem-ia'?: boolean;
  provider?: string;
  commits?: string;
  desde?: string;
  sessao?: string;
  export?: string;
  'modo-reuniao'?: boolean;
  roteiro?: string;
}

function packageRoot(): string {
  return resolve(dirname(fileURLToPath(import.meta.url)), '../..');
}

export async function carregarFixture() {
  const root = packageRoot();
  const sessionPath = resolve(root, 'fixtures/demo-session/session.json');
  const blobsRoot = resolve(root, 'fixtures/demo-session/blobs');
  const raw = await readFile(sessionPath, 'utf8');

  return {
    sessao: sessionSchema.parse(JSON.parse(raw)),
    blobs: new FixtureBlobProvider(blobsRoot),
  };
}

function normalizarPorta(valor: string | undefined): number {
  if (!valor) {
    return DEFAULT_PORT;
  }

  const porta = Number(valor);

  if (!Number.isInteger(porta) || porta <= 0 || porta > 65535) {
    throw new Error(`Porta inválida: ${valor}`);
  }

  return porta;
}

async function exportarFixture(caminho: string): Promise<void> {
  const { sessao } = await carregarFixture();
  const destino = resolve(process.cwd(), caminho);

  await mkdir(dirname(destino), { recursive: true });
  await writeFile(destino, `${JSON.stringify(sessao, null, 2)}\n`, 'utf8');
  console.log(`Sessão fixture exportada para ${destino}`);
}

function normalizarCommits(valor: string | undefined): number | undefined {
  if (!valor) {
    return undefined;
  }

  const commits = Number(valor);

  if (!Number.isInteger(commits) || commits <= 0) {
    throw new Error(`Valor inválido para --commits: ${valor}`);
  }

  return commits;
}

function normalizarProvider(valores: ValoresCli): OpcoesServirRepositorio['provider'] | null {
  const provider = valores['sem-ia'] === true ? 'none' : valores.provider ?? 'codex';

  if (provider === 'codex' || provider === 'claude' || provider === 'none') {
    return provider;
  }

  return null;
}

function validarFlagsMeeting(valores: ValoresCli, comando: string | undefined): string | null {
  if (valores['modo-reuniao'] !== true) {
    return valores.roteiro !== undefined ? '--roteiro exige --modo-reuniao.' : null;
  }

  if (valores.roteiro === undefined) {
    return '--roteiro é obrigatório com --modo-reuniao.';
  }

  const flagsIncompativeis: Array<keyof ValoresCli> = [
    'fixture',
    'sem-ia',
    'provider',
    'commits',
    'desde',
    'sessao',
    'export',
  ];

  for (const flag of flagsIncompativeis) {
    if (valores[flag] !== undefined) {
      return `--${flag} é incompatível com --modo-reuniao.`;
    }
  }

  if (!comando) {
    return 'O caminho do repositório é obrigatório no modo reunião.';
  }

  if (comando === 'demo') {
    return 'O comando demo não aceita --modo-reuniao; informe o caminho de um repositório.';
  }

  return null;
}

function linhasErroAmigavel(mensagem: string): string[] {
  if (mensagem.includes('Diretório não é um repositório git')) {
    return [
      `Erro: ${mensagem}`,
      'Dica: rode dentro de um repositório git ou use `replay --fixture` para abrir a demo.',
    ];
  }

  if (mensagem.includes('does not have any commits yet')) {
    return [
      'Erro: este repositório ainda não tem nenhum commit para montar o replay.',
      'Dica: faça pelo menos um commit ou use `replay --fixture` para abrir a demo.',
    ];
  }

  if (mensagem.includes('spawn EPERM')) {
    return [
      'Erro: o Git não pôde ser executado neste ambiente (spawn EPERM).',
      'Dica: verifique permissões, antivírus ou execute novamente fora do sandbox.',
    ];
  }

  return [`Erro: ${mensagem}`];
}

function imprimirErroAmigavel(error: unknown): void {
  const mensagem = error instanceof Error ? error.message : String(error);

  for (const linha of linhasErroAmigavel(mensagem)) {
    console.error(linha);
  }
}

async function exportarRepositorio(
  caminhoRepo: string,
  caminhoExport: string,
  valores: ValoresCli,
): Promise<void> {
  const repoRoot = await resolverGitRoot(caminhoRepo);
  const destino = resolve(process.cwd(), caminhoExport);

  if (valores.sessao) {
    const shadow = await montarSessaoShadowParaExport(repoRoot, valores.sessao);

    await mkdir(dirname(destino), { recursive: true });
    await writeFile(destino, `${JSON.stringify(shadow.sessao, null, 2)}\n`, 'utf8');
    console.log(`Sessão shadow exportada: ${shadow.passos} passos → ${destino}`);
    return;
  }

  const commits = normalizarCommits(valores.commits);
  const passos = await extrairPassosDeCommits(repoRoot, {
    commits,
    desde: valores.desde,
  });
  const sessao = await montarSessao(repoRoot, passos, {
    tipo: 'commits',
    ref: 'HEAD',
    base: valores.desde ?? `HEAD~${commits ?? 10}`,
  });

  await mkdir(dirname(destino), { recursive: true });
  await writeFile(destino, `${JSON.stringify(sessao, null, 2)}\n`, 'utf8');
  console.log(`Sessão exportada: ${passos.length} passos → ${destino}`);
}

async function iniciarFixture(valores: ValoresCli): Promise<void> {
  const portaPreferida = normalizarPorta(valores.port);
  const { sessao, blobs } = await carregarFixture();
  const app = createApp({ sessao, blobs });
  const porta = await startServer(app, portaPreferida);
  const url = `http://127.0.0.1:${porta}`;

  console.log(`Code Replay rodando em ${url}`);

  if (!valores['no-open']) {
    openBrowser(url);
  }
}

async function iniciarRepositorio(caminhoRepo: string, valores: ValoresCli): Promise<boolean> {
  if (valores['modo-reuniao'] === true) {
    const meetingPlan = await carregarMeetingPlan(valores.roteiro!);

    await servirRepositorio({
      caminho: caminhoRepo,
      porta: normalizarPorta(valores.port),
      abrirNavegador: valores['no-open'] !== true,
      provider: 'none',
      desde: meetingPlan.source.baseRef,
      ate: meetingPlan.source.headRef,
      meetingPlan,
    });

    return true;
  }

  const provider = normalizarProvider(valores);

  if (!provider) {
    console.error('Erro: --provider deve ser codex, claude ou none.');
    console.error(USO);
    return false;
  }

  await servirRepositorio({
    caminho: caminhoRepo,
    porta: normalizarPorta(valores.port),
    abrirNavegador: valores['no-open'] !== true,
    provider,
    sessaoId: valores.sessao,
    commits: normalizarCommits(valores.commits),
    desde: valores.desde,
  });

  return true;
}

export async function main(args: string[]): Promise<number> {
  if (args[0] === 'record' || args[0] === 'sessions') {
    return executarComandoRecordOuSessions(args);
  }

  // Fase 3 annotator: isola flags do comando novo do roteador legado.
  if (args[0] === 'annotate') {
    const { executarAnnotate } = await import('./cmd-annotate.ts');
    return executarAnnotate(args.slice(1));
  }

  let parsed: ReturnType<typeof parseArgs>;

  try {
    parsed = parseArgs({
      args,
      allowPositionals: true,
      options: {
        fixture: { type: 'boolean' },
        help: { type: 'boolean' },
        port: { type: 'string' },
        'no-open': { type: 'boolean' },
        'sem-ia': { type: 'boolean' },
        provider: { type: 'string' },
        commits: { type: 'string' },
        desde: { type: 'string' },
        sessao: { type: 'string' },
        export: { type: 'string' },
        'modo-reuniao': { type: 'boolean' },
        roteiro: { type: 'string' },
      },
    });
  } catch (error) {
    const mensagem = error instanceof Error ? error.message : String(error);
    console.error(`Erro: opção inválida — ${mensagem}`);
    console.error(USO);
    return 2;
  }

  const valores = parsed.values as ValoresCli;
  const [comando] = parsed.positionals;

  if (valores.help) {
    console.log(USO);
    return 0;
  }

  const erroFlagsMeeting = validarFlagsMeeting(valores, comando);

  if (erroFlagsMeeting) {
    console.error(`Erro: ${erroFlagsMeeting}`);
    return 2;
  }

  const modoFixture = valores.fixture === true || comando === 'demo';

  try {
    if (valores.export) {
      if (modoFixture) {
        await exportarFixture(valores.export);
        return 0;
      }

      if (!comando) {
        console.error('Erro: informe o caminho do repositório para usar --export.');
        console.error(USO);
        return 2;
      }

      await exportarRepositorio(comando, valores.export, valores);
      return 0;
    }

    if (modoFixture) {
      await iniciarFixture(valores);
      return 0;
    }

    if (comando) {
      return (await iniciarRepositorio(comando, valores)) ? 0 : 2;
    }

    console.log(USO);
    return 0;
  } catch (error) {
    imprimirErroAmigavel(error);
    return 2;
  }
}

function deveExecutarCli(): boolean {
  const entrada = process.argv[1] ? resolve(process.argv[1]) : '';
  const modulo = fileURLToPath(import.meta.url);
  const entradaNormalizada = entrada.replaceAll('\\', '/');

  return entrada === modulo || entradaNormalizada.endsWith('/bin/replay.js');
}

if (deveExecutarCli()) {
  const codigo = await main(process.argv.slice(2));
  process.exitCode = codigo;
}
