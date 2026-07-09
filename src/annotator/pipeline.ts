import { anotacaoSchema, sessionSchema } from '../shared/session-schema.ts';
import type { Anotacao, Sessao } from '../shared/session-schema.ts';
import { calcularChaveCache, gravarCache, lerCache, resolverCacheDir } from './cache.ts';
import { montarPrompt, reconstruirDiff } from './prompt.ts';
import { NoneAnotador } from './providers/none.ts';
import type { Anotador, EntradaAnotacao } from './types.ts';

interface OpcoesAnotarSessao {
  anotador: Anotador;
  cacheDir?: string;
  limite?: number;
  onAnotacao?: (passoId: string, anotacao: Anotacao) => void | Promise<void>;
  log?: (mensagem: string) => void;
}

interface ResultadoAnotarSessao {
  sessao: Sessao;
  contadores: {
    anotados: number;
    cacheHits: number;
    falhas: number;
  };
}

export async function anotarSessao(
  sessao: Sessao,
  opts: OpcoesAnotarSessao,
): Promise<ResultadoAnotarSessao> {
  const sessaoAtual = sessionSchema.parse(JSON.parse(JSON.stringify(sessao)) as unknown);
  const cacheDir = await resolverCacheDir(sessaoAtual, opts.cacheDir);
  const contadores = {
    anotados: 0,
    cacheHits: 0,
    falhas: 0,
  };
  let pendentesProcessados = 0;

  for (const passo of sessaoAtual.passos) {
    if (passo.anotacao) {
      continue;
    }

    if (opts.limite !== undefined && pendentesProcessados >= opts.limite) {
      break;
    }

    pendentesProcessados += 1;
    const entrada = montarEntrada(sessaoAtual, passo);
    const diffReconstruido = reconstruirDiff(passo);
    const chave = calcularChaveCache(diffReconstruido, opts.anotador.nome, opts.anotador.modelo);
    const cache = await lerCache(cacheDir, chave);

    if (cache) {
      passo.anotacao = cache;
      contadores.cacheHits += 1;
      contadores.anotados += 1;
      opts.log?.(`[${entrada.indice}/${entrada.total}] cache hit`);
      await opts.onAnotacao?.(passo.id, cache);
      continue;
    }

    const inicio = Date.now();
    const prompt = montarPrompt(entrada);
    const anotacao = await anotarPassoComFallback(entrada, prompt, opts.anotador, contadores, opts.log);

    passo.anotacao = anotacao;
    contadores.anotados += 1;

    // Só cacheia resultado do provider titular; cachear o fallback sob a
    // chave do titular envenenaria todos os replays futuros.
    if (anotacao.provider === opts.anotador.nome) {
      await tentarGravarCache(cacheDir, chave, anotacao, opts.log);
    }
    opts.log?.(
      `[${entrada.indice}/${entrada.total}] anotado (${anotacao.provider}, ${formatarDuracao(inicio)})`,
    );
    await opts.onAnotacao?.(passo.id, anotacao);
  }

  return {
    sessao: sessionSchema.parse(sessaoAtual),
    contadores,
  };
}

async function anotarPassoComFallback(
  entrada: EntradaAnotacao,
  prompt: string,
  anotador: Anotador,
  contadores: { falhas: number },
  log?: (mensagem: string) => void,
): Promise<Anotacao> {
  try {
    const conteudo = await anotador.anotar(entrada, prompt);

    return montarAnotacao(conteudo, anotador.nome, anotador.modelo);
  } catch (error) {
    contadores.falhas += 1;
    const motivo = error instanceof Error ? error.message : String(error);
    log?.(
      `[${entrada.indice}/${entrada.total}] provider ${anotador.nome} falhou (${motivo}) — usando resumo mecânico`,
    );
    const none = new NoneAnotador();
    const conteudo = await none.anotar(entrada, prompt);

    return montarAnotacao(conteudo, none.nome, none.modelo);
  }
}

function montarEntrada(sessao: Sessao, passo: Sessao['passos'][number]): EntradaAnotacao {
  return {
    passo,
    repoNome: sessao.repo.nome,
    branch: sessao.repo.branch,
    indice: passo.indice + 1,
    total: sessao.passos.length,
  };
}

function montarAnotacao(
  conteudo: Omit<Anotacao, 'provider' | 'model' | 'geradaEm'>,
  provider: string,
  model: string,
): Anotacao {
  return anotacaoSchema.parse({
    ...conteudo,
    provider,
    model,
    geradaEm: new Date().toISOString(),
  });
}

async function tentarGravarCache(
  cacheDir: string,
  chave: string,
  anotacao: Anotacao,
  log: ((mensagem: string) => void) | undefined,
): Promise<void> {
  try {
    await gravarCache(cacheDir, chave, anotacao);
  } catch (error) {
    const mensagem = error instanceof Error ? error.message : String(error);
    log?.(`aviso: cache nao gravado (${mensagem})`);
  }
}

function formatarDuracao(inicio: number): string {
  const segundos = Math.max(0, Math.round((Date.now() - inicio) / 1000));
  return `${segundos}s`;
}
