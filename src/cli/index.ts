import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { parseArgs } from 'node:util';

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
  replay <caminho>

Opções:
  --fixture          Usa a sessão demo local
  --port <n>        Porta preferida do servidor local
  --no-open         Não abre o navegador automaticamente
  --sem-ia          Aceito nesta fase, ainda sem efeito
  --provider <nome> Aceito nesta fase, ainda sem efeito
  --commits <n>     Aceito nesta fase, ainda sem efeito
  --export <arquivo> Exporta a sessão fixture e encerra
  --help            Mostra esta ajuda`;

interface ValoresCli {
  fixture?: boolean;
  help?: boolean;
  port?: string;
  'no-open'?: boolean;
  'sem-ia'?: boolean;
  provider?: string;
  commits?: string;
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
    commits: valores.commits ? Number(valores.commits) : null,
  };
}

async function exportarFixture(caminho: string): Promise<void> {
  const { sessao } = await carregarFixture();
  const destino = resolve(process.cwd(), caminho);

  await mkdir(dirname(destino), { recursive: true });
  await writeFile(destino, `${JSON.stringify(sessao, null, 2)}\n`, 'utf8');
  console.log(`Sessão fixture exportada para ${destino}`);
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
      if (!modoFixture) {
        console.error('Erro: --export nesta fase só funciona com --fixture.');
        console.error(USO);
        return 2;
      }

      await exportarFixture(valores.export);
      return 0;
    }

    if (modoFixture) {
      await iniciarFixture(valores);
      return 0;
    }

    if (comando) {
      console.error('O motor git chega na fase 1A. Use --fixture para a demonstração.');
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
