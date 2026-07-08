import { readFile, writeFile } from 'node:fs/promises';
import { existsSync, statSync } from 'node:fs';
import { resolve } from 'node:path';
import { parseArgs } from 'node:util';

import { anotarSessao } from '../annotator/pipeline.ts';
import { ClaudeAnotador } from '../annotator/providers/claude.ts';
import { CodexAnotador } from '../annotator/providers/codex.ts';
import { NoneAnotador } from '../annotator/providers/none.ts';
import { resolverCacheDir } from '../annotator/cache.ts';
import { sessionSchema } from '../shared/session-schema.ts';
import type { Anotador } from '../annotator/types.ts';
import type { Sessao } from '../shared/session-schema.ts';

const USO_ANNOTATE = `Uso:
  replay annotate <arquivo-session.json> [--provider codex|claude|none] [--limit N] [--cache-dir <dir>]

Opções:
  --provider <nome>  Provider de anotação: codex, claude ou none (padrão: codex)
  --limit <n>        Quantidade máxima de passos pendentes para anotar
  --cache-dir <dir>  Diretório de cache das anotações
  --help             Mostra esta ajuda`;

interface ValoresAnnotate {
  provider?: string;
  limit?: string;
  'cache-dir'?: string;
  help?: boolean;
}

export async function executarAnnotate(args: string[]): Promise<number> {
  let parsed: ReturnType<typeof parseArgs>;

  try {
    parsed = parseArgs({
      args,
      allowPositionals: true,
      options: {
        provider: { type: 'string' },
        limit: { type: 'string' },
        'cache-dir': { type: 'string' },
        help: { type: 'boolean' },
      },
    });
  } catch (error) {
    const mensagem = error instanceof Error ? error.message : String(error);
    console.error(`Erro: opção inválida - ${mensagem}`);
    console.error(USO_ANNOTATE);
    return 2;
  }

  const valores = parsed.values as ValoresAnnotate;

  if (valores.help) {
    console.log(USO_ANNOTATE);
    return 0;
  }

  if (parsed.positionals.length !== 1) {
    console.error('Erro: informe exatamente um arquivo de sessão JSON.');
    console.error(USO_ANNOTATE);
    return 2;
  }

  const arquivoSessao = resolve(process.cwd(), parsed.positionals[0] ?? '');
  const provider = valores.provider ?? 'codex';
  const limite = normalizarLimite(valores.limit);

  if (limite === null || !['codex', 'claude', 'none'].includes(provider)) {
    console.error('Erro: flags inválidas para annotate.');
    console.error(USO_ANNOTATE);
    return 2;
  }

  try {
    const raw = await readFile(arquivoSessao, 'utf8');
    const sessao = sessionSchema.parse(JSON.parse(raw));
    const cacheDir = await resolverCacheDir(sessao, valores['cache-dir'], arquivoSessao);
    const anotador = criarAnotador(provider, sessao);
    const resultado = await anotarSessao(sessao, {
      anotador,
      cacheDir,
      limite,
      log: (mensagem) => console.log(mensagem),
    });

    await writeFile(arquivoSessao, `${JSON.stringify(resultado.sessao, null, 2)}\n`, 'utf8');
    console.log(
      `Totais: ${resultado.contadores.anotados} anotado(s), ${resultado.contadores.cacheHits} cache hit(s), ${resultado.contadores.falhas} falha(s).`,
    );

    return 0;
  } catch (error) {
    if (erroComCodigo(error, 'ENOENT')) {
      console.error(`Erro: arquivo de sessão não encontrado: ${arquivoSessao}`);
      console.error('Dica: gere um arquivo com `replay <caminho> --export sessao.json`.');
      return 2;
    }

    const mensagem = error instanceof Error ? error.message : String(error);
    console.error(`Erro: arquivo de sessão inválido ou indisponível - ${mensagem}`);
    return 2;
  }
}

function erroComCodigo(error: unknown, codigo: string): boolean {
  return Boolean(
    error &&
      typeof error === 'object' &&
      'code' in error &&
      error.code === codigo,
  );
}

function normalizarLimite(valor: string | undefined): number | undefined | null {
  if (!valor) {
    return undefined;
  }

  const limite = Number(valor);

  if (!Number.isInteger(limite) || limite <= 0) {
    return null;
  }

  return limite;
}

function criarAnotador(provider: string, sessao: Sessao): Anotador {
  const cwd = cwdExistente(sessao.repo.raiz);

  if (provider === 'codex') {
    return new CodexAnotador({ cwd });
  }

  if (provider === 'claude') {
    return new ClaudeAnotador({ cwd });
  }

  return new NoneAnotador();
}

function cwdExistente(cwd: string): string {
  if (!cwd || !existsSync(cwd)) {
    return process.cwd();
  }

  try {
    return statSync(cwd).isDirectory() ? cwd : process.cwd();
  } catch {
    return process.cwd();
  }
}
