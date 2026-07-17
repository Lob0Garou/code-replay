import type { Server } from 'node:http';
import { existsSync, statSync } from 'node:fs';
import type { AddressInfo } from 'node:net';

import type { Express } from 'express';

import { anotarSessao } from '../annotator/pipeline.ts';
import { resolverCacheDir } from '../annotator/cache.ts';
import { ClaudeAnotador, executarClaude } from '../annotator/providers/claude.ts';
import { CodexAnotador, executarCodex } from '../annotator/providers/codex.ts';
import { NoneAnotador } from '../annotator/providers/none.ts';
import type { Anotador } from '../annotator/types.ts';
import { GitBlobProvider } from '../core/blob.ts';
import { resolverGitRoot } from '../core/git.ts';
import { extrairPassosDeCommits, montarSessao } from '../core/steps.ts';
import { validarMeetingPlanContraSessao } from '../meeting/meeting-plan-loader.ts';
import { montarSessaoShadowParaExport } from './cmd-record.ts';
import { broadcast, createApp } from '../server/app.ts';
import { openBrowser } from '../server/open-browser.ts';
import type { MeetingPlan } from '../shared/meeting-plan-schema.ts';
import type { Sessao } from '../shared/session-schema.ts';
import type { GuiaEstudo } from '../shared/study-guide-schema.ts';
import { gerarGuiaEstudo } from '../study/pipeline.ts';
import type { ExecutorEstudo, OpcoesGerarGuia } from '../study/pipeline.ts';

export interface OpcoesServirRepositorio {
  caminho: string;
  porta: number;
  abrirNavegador: boolean;
  provider: 'codex' | 'claude' | 'none';
  sessaoId?: string;
  commits?: number;
  desde?: string;
  ate?: string;
  meetingPlan?: MeetingPlan;
  log?: (mensagem: string) => void;
}

export interface ServidorRepositorio {
  porta: number;
  url: string;
  encerrar: () => Promise<void>;
}

export async function servirRepositorio(
  opts: OpcoesServirRepositorio,
): Promise<ServidorRepositorio> {
  const log = opts.log ?? ((mensagem: string) => console.log(mensagem));
  const repoRoot = await resolverGitRoot(opts.caminho);
  const sessao = await montarSessaoRepositorio(repoRoot, opts);

  if (opts.meetingPlan) {
    validarMeetingPlanContraSessao(opts.meetingPlan, sessao);
  }

  const blobs = new GitBlobProvider(repoRoot);
  const app = opts.meetingPlan
    ? createApp({
        sessao,
        blobs,
        runtime: { mode: 'meeting' },
        meetingPlan: opts.meetingPlan,
      })
    : createApp({ sessao, blobs });
  const guiasEstudo = opts.meetingPlan ? null : new Map<string, GuiaEstudo>();

  if (guiasEstudo) {
    app.get('/api/study-guides', (_req, res) => {
      res.json(Object.fromEntries(guiasEstudo));
    });
  }

  const { porta, server } = await iniciarServidor(app, opts.porta);
  const url = `http://127.0.0.1:${porta}`;

  if (opts.meetingPlan) {
    const totalCapitulos = opts.meetingPlan.chapters.length;
    const rotuloCapitulo = totalCapitulos === 1 ? 'capítulo' : 'capítulos';
    log(`Code Replay em modo reunião — ${totalCapitulos} ${rotuloCapitulo}.`);
    log(`Apresentação: ${url}`);
    log(`Console privado: ${url}/?visao=apresentador`);
  } else {
    log(
      `Code Replay rodando em ${url} — ${sessao.passos.length} passos (anotação em segundo plano: ${opts.provider})`,
    );
  }

  if (opts.abrirNavegador) {
    openBrowser(url);
  }

  if (guiasEstudo) {
    void prepararAnalisesEmSegundoPlano(sessao, opts.provider, guiasEstudo, log).catch(
      (error: unknown) => {
        const mensagem = error instanceof Error ? error.message : String(error);
        log(`Erro na análise em segundo plano: ${mensagem}`);
      },
    );
  }

  return {
    porta,
    url,
    encerrar: criarEncerrador(server),
  };
}

async function prepararAnalisesEmSegundoPlano(
  sessao: Sessao,
  provider: OpcoesServirRepositorio['provider'],
  guiasEstudo: Map<string, GuiaEstudo>,
  log: (mensagem: string) => void,
): Promise<void> {
  await anotarEmSegundoPlano(sessao, provider, log);
  await gerarGuiasEmSegundoPlano(sessao, provider, guiasEstudo, log);
}

async function montarSessaoRepositorio(
  repoRoot: string,
  opts: OpcoesServirRepositorio,
): Promise<Sessao> {
  if (opts.sessaoId) {
    const shadow = await montarSessaoShadowParaExport(repoRoot, opts.sessaoId);

    return shadow.sessao;
  }

  const commits = opts.commits ?? 10;
  const passos = await extrairPassosDeCommits(repoRoot, {
    commits,
    desde: opts.desde,
    ate: opts.ate,
  });

  return montarSessao(repoRoot, passos, {
    tipo: 'commits',
    ref: opts.ate ?? 'HEAD',
    base: opts.desde ?? `HEAD~${commits}`,
  });
}

async function anotarEmSegundoPlano(
  sessao: Sessao,
  provider: OpcoesServirRepositorio['provider'],
  log: (mensagem: string) => void,
): Promise<void> {
  const anotador = criarAnotador(provider, sessao);
  const cacheDir = await resolverCacheDir(sessao);
  const resultado = await anotarSessao(sessao, {
    anotador,
    cacheDir,
    log,
    onAnotacao: (passoId, anotacao) => {
      const passo = sessao.passos.find((item) => item.id === passoId);

      if (passo) {
        passo.anotacao = anotacao;
      }

      broadcast('annotation-ready', { passoId, anotacao });
    },
  });

  log(
    `Anotação concluída: ${resultado.contadores.anotados} anotado(s), ${resultado.contadores.cacheHits} cache hit(s), ${resultado.contadores.falhas} falha(s).`,
  );
}

async function gerarGuiasEmSegundoPlano(
  sessao: Sessao,
  provider: OpcoesServirRepositorio['provider'],
  guiasEstudo: Map<string, GuiaEstudo>,
  log: (mensagem: string) => void,
): Promise<void> {
  const opcoes = criarExecutorEstudo(provider, sessao);

  for (const passo of sessao.passos) {
    const guia = await gerarGuiaEstudo(
      {
        passo,
        repoNome: sessao.repo.nome,
        branch: sessao.repo.branch,
      },
      opcoes,
    );

    guiasEstudo.set(passo.id, guia);
    broadcast('study-ready', { passoId: passo.id, guia });
  }

  log(`Guias de estudo concluídos: ${guiasEstudo.size} pronto(s).`);
}

function criarExecutorEstudo(
  provider: OpcoesServirRepositorio['provider'],
  sessao: Sessao,
): OpcoesGerarGuia {
  const cwd = cwdExistente(sessao.repo.raiz);
  let executar: ExecutorEstudo | null = null;

  if (provider === 'codex') {
    executar = (prompt) => executarCodex(prompt, cwd, 180_000);
  }

  if (provider === 'claude') {
    executar = (prompt) => executarClaude(prompt, cwd, 180_000);
  }

  return {
    origem: provider === 'none' ? 'mecanica' : provider,
    executar,
  };
}

function criarAnotador(provider: OpcoesServirRepositorio['provider'], sessao: Sessao): Anotador {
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

async function iniciarServidor(app: Express, portaPreferida: number): Promise<{
  porta: number;
  server: Server;
}> {
  const limite = portaPreferida === 0 ? 0 : portaPreferida + 20;

  for (let porta = portaPreferida; porta <= limite; porta += 1) {
    try {
      const server = await ouvir(app, porta);
      const address = server.address();

      if (!isAddressInfo(address)) {
        await fecharServidor(server);
        throw new Error('Servidor local sem porta TCP disponível.');
      }

      return {
        porta: address.port,
        server,
      };
    } catch (error) {
      if (portaPreferida !== 0 && isEnderecoEmUso(error)) {
        continue;
      }

      throw error;
    }
  }

  throw new Error(`Não foi possível abrir uma porta entre ${portaPreferida} e ${limite}.`);
}

function ouvir(app: Express, porta: number): Promise<Server> {
  return new Promise((resolveListen, reject) => {
    const server = app.listen(porta, '127.0.0.1');

    server.once('listening', () => {
      resolveListen(server);
    });

    server.once('error', (error) => {
      reject(error);
    });
  });
}

function criarEncerrador(server: Server): () => Promise<void> {
  let encerrado = false;

  return async () => {
    if (encerrado) {
      return;
    }

    encerrado = true;
    await fecharServidor(server);
  };
}

function fecharServidor(server: Server): Promise<void> {
  return new Promise((resolveClose, reject) => {
    server.close((error) => {
      if (error) {
        reject(error);
        return;
      }

      resolveClose();
    });
  });
}

function isAddressInfo(address: string | AddressInfo | null): address is AddressInfo {
  return typeof address === 'object' && address !== null;
}

function isEnderecoEmUso(error: unknown): boolean {
  return error instanceof Error && 'code' in error && error.code === 'EADDRINUSE';
}
