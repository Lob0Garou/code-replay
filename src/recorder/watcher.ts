import { isAbsolute, normalize, relative, resolve } from 'node:path';

import { watch } from 'chokidar';
import type { FSWatcher } from 'chokidar';

import { criarSnapshot } from './snapshot.ts';
import type { SessaoGravacao } from './session-state.ts';

type TimerHandle = ReturnType<typeof setTimeout>;

export interface DebouncerOptions {
  silencioMs?: number;
  minIntervaloMs?: number;
  agora?: () => number;
  agendar?: (callback: () => void, ms: number) => TimerHandle;
  cancelar?: (handle: TimerHandle) => void;
}

export interface Debouncer {
  evento: (callback: () => void) => void;
  cancelar: () => void;
}

export interface WatcherReplay {
  fechar: () => Promise<void>;
}

const SEGMENTOS_IGNORADOS = new Set(['.git', 'node_modules', 'dist', 'build', '.replay']);

function agendarPadrao(callback: () => void, ms: number): TimerHandle {
  return setTimeout(callback, ms);
}

function cancelarPadrao(handle: TimerHandle): void {
  clearTimeout(handle);
}

function estaDentro(caminho: string, raiz: string): boolean {
  const rel = relative(raiz, caminho);
  return rel === '' || (rel.length > 0 && !rel.startsWith('..') && !isAbsolute(rel));
}

function temSegmentoIgnorado(caminho: string): boolean {
  return normalize(caminho)
    .split(/[\\/]+/)
    .some((segmento) => SEGMENTOS_IGNORADOS.has(segmento));
}

export function caminhoIgnorado(caminho: string, repoRoot: string, gitDir: string): boolean {
  const absoluto = isAbsolute(caminho) ? resolve(caminho) : resolve(repoRoot, caminho);

  return temSegmentoIgnorado(absoluto) || estaDentro(absoluto, gitDir);
}

export function criarDebouncer(options: DebouncerOptions = {}): Debouncer {
  const silencioMs = options.silencioMs ?? 2000;
  const minIntervaloMs = options.minIntervaloMs ?? 5000;
  const agora = options.agora ?? Date.now;
  const agendar = options.agendar ?? agendarPadrao;
  const cancelarTimer = options.cancelar ?? cancelarPadrao;
  let timer: TimerHandle | null = null;
  let callbackPendente: (() => void) | null = null;
  let ultimoDisparo = Number.NEGATIVE_INFINITY;

  function limparTimer(): void {
    if (timer) {
      cancelarTimer(timer);
      timer = null;
    }
  }

  function dispararOuEsperar(): void {
    timer = null;

    if (!callbackPendente) {
      return;
    }

    const faltaPiso = minIntervaloMs - (agora() - ultimoDisparo);

    if (faltaPiso > 0) {
      timer = agendar(dispararOuEsperar, faltaPiso);
      return;
    }

    const callback = callbackPendente;
    callbackPendente = null;
    ultimoDisparo = agora();
    callback();
  }

  return {
    evento(callback: () => void): void {
      callbackPendente = callback;
      limparTimer();
      timer = agendar(dispararOuEsperar, silencioMs);
    },
    cancelar(): void {
      limparTimer();
      callbackPendente = null;
    },
  };
}

export function iniciarWatcher(
  repoRoot: string,
  sessao: SessaoGravacao,
  onError: (error: unknown) => void = console.error,
): WatcherReplay {
  const debouncer = criarDebouncer();
  const watcher: FSWatcher = watch(repoRoot, {
    ignoreInitial: true,
    ignored: (caminho) => caminhoIgnorado(caminho, repoRoot, sessao.gitDir),
    usePolling: process.env.REPLAY_POLL === '1',
  });
  let fila = Promise.resolve();

  function enfileirarSnapshot(): void {
    fila = fila
      .then(async () => {
        await criarSnapshot(repoRoot, sessao);
      })
      .catch((error: unknown) => {
        onError(error);
      });
  }

  watcher.on('all', () => {
    debouncer.evento(enfileirarSnapshot);
  });
  watcher.on('error', onError);

  return {
    async fechar(): Promise<void> {
      debouncer.cancelar();
      await watcher.close();
      await fila;
    },
  };
}
