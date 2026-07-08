import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { parseArgs } from 'node:util';

import {
  executarComandoRecordOuSessions,
  montarSessaoShadowParaExport,
} from './cmd-record.ts';
import { resolverGitRoot } from '../core/git.ts';
import { extrairPassosDeCommits, montarSessao } from '../core/steps.ts';
import { DEFAULT_PORT } from '../shared/constants.ts';
import { sessionSchema } from '../shared/session-schema.ts';
import { createApp } from '../server/app.ts';
import { FixtureBlobProvider } from '../server/fixture-blobs.ts';
import { openBrowser } from '../server/open-browser.ts';
import { startServer } from '../server/start.ts';

const USO = `Uso:
  replay --fixture [--port 4517] [--no-open]
  replay demo [--port 4517] [--no-open]
  replay --fixture --export arquivo.json
  replay <caminho> --export arquivo.json [--commits N] [--desde ref] [--sem-ia] [--no-open]
  replay <caminho> --export arquivo.json --sessao <id|ultima>
  replay record start [caminho]
  replay record note "texto" [caminho]
  replay record stop [caminho]
  replay sessions list [caminho]
  replay sessions clean [caminho] [--id sessionId]
  replay annotate <arquivo-session.json> [--provider codex|claude|none] [--limit N]
  replay <caminho>

Opções:
  --fixture          Usa a sessão demo local
  --port <n>        Porta preferida do servidor local
  --no-open         Não abre o navegador automaticamente
  --sem-ia          Aceito nesta fase, ainda sem efeito
  --provider <nome> Aceito nesta fase, ainda sem efeito
  --commits <n>     Quantidade de commits recentes para exportar
  --desde <ref>     Exporta commits em <ref>..HEAD
  --sessao <id>     Exporta uma sessão shadow por id ou "ultima"
  --export <arquivo> Exporta a sessão e encerra
  --help            Mostra esta ajuda`;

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
}

async function carregarFixture() {
  const root = process.cwd();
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

function registrarOpcoesFuturas(valores: ValoresCli): void {
  void {
    semIa: valores['sem-ia'] === true,
    provider: valores.provider ?? 'none',
  };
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

async function main(args: string[]): Promise<number> {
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

  registrarOpcoesFuturas(valores);

  if (valores.help) {
    console.log(USO);
    return 0;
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
      console.error('A visualização de repositórios reais chega na fase 4. Use --export ou --fixture.');
      return 2;
    }

    console.log(USO);
    return 0;
  } catch (error) {
    const mensagem = error instanceof Error ? error.message : String(error);
    console.error(`Erro: ${mensagem}`);
    return 2;
  }
}

const codigo = await main(process.argv.slice(2));
process.exitCode = codigo;
