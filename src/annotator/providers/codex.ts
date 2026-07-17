import { spawn } from 'node:child_process';
import { existsSync, statSync } from 'node:fs';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import type { Anotador, EntradaAnotacao, AnotacaoIa } from '../types.ts';
import {
  criarCoordenadorEncerramentoStdin,
  enviarPromptSeguro,
} from './process-stdin.ts';
import { executarComCorrecao } from './validacao.ts';
import type { ExecutorPrompt } from './validacao.ts';

interface CodexAnotadorOpcoes {
  executar?: ExecutorPrompt;
  cwd?: string;
  modelo?: string;
  timeoutMs?: number;
}

export class CodexAnotador implements Anotador {
  nome = 'codex';
  modelo: string;
  #executar: ExecutorPrompt;

  constructor(opcoes: CodexAnotadorOpcoes = {}) {
    this.modelo = opcoes.modelo ?? 'gpt-5.5';
    this.#executar =
      opcoes.executar ?? ((prompt) => executarCodex(prompt, opcoes.cwd, opcoes.timeoutMs ?? 120_000));
  }

  async anotar(_entrada: EntradaAnotacao, prompt: string): Promise<AnotacaoIa> {
    return executarComCorrecao(this.#executar, prompt);
  }
}

export async function executarCodex(
  prompt: string,
  cwd: string | undefined,
  timeoutMs: number,
): Promise<string> {
  const tmpRoot = await mkdtemp(join(tmpdir(), 'code-replay-codex-'));
  const tmpFile = join(tmpRoot, 'last-message.txt');

  try {
    await executarProcesso(
      'codex',
      ['exec', '--sandbox', 'read-only', '--output-last-message', tmpFile, '-'],
      prompt,
      cwdExistente(cwd),
      timeoutMs,
    );

    return await readFile(tmpFile, 'utf8');
  } finally {
    await rm(tmpRoot, { recursive: true, force: true });
  }
}

async function executarProcesso(
  comando: string,
  args: string[],
  prompt: string,
  cwd: string,
  timeoutMs: number,
): Promise<void> {
  await new Promise<void>((resolve, reject) => {
    // Windows: CLIs npm são shims .cmd; spawn sem shell falha (EINVAL/ENOENT).
    const windows = process.platform === 'win32';
    const executavel = windows ? `${comando}.cmd` : comando;
    const argumentos = windows ? args.map((arg) => (/\s/.test(arg) ? `"${arg}"` : arg)) : args;
    const child = spawn(executavel, argumentos, {
      cwd,
      stdio: ['pipe', 'ignore', 'pipe'],
      shell: windows,
    });
    let stderr = '';
    let finalizado = false;
    const temporizador = setTimeout(() => {
      if (coordenadorStdin.temFalhaPendente()) {
        return;
      }

      child.kill();
      concluir(new Error(`${comando} excedeu ${Math.round(timeoutMs / 1000)}s`));
    }, timeoutMs);
    const coordenadorStdin = criarCoordenadorEncerramentoStdin({
      processo: child,
      cancelarTimeoutProvider: () => clearTimeout(temporizador),
      concluir: (error) => concluir(error),
    });

    function concluir(error?: Error): void {
      if (finalizado) {
        return;
      }

      finalizado = true;
      coordenadorStdin.finalizar();

      if (error) {
        reject(error);
        return;
      }

      resolve();
    }

    child.stderr?.on('data', (chunk: Buffer) => {
      stderr += chunk.toString('utf8');
    });

    child.once('error', (error) => {
      if (!coordenadorStdin.temFalhaPendente()) {
        concluir(error);
      }
    });
    child.once('close', (code, signal) => {
      if (coordenadorStdin.aoFechar()) {
        return;
      }

      if (code === 0) {
        concluir();
        return;
      }

      const detalhe = stderr.trim() ? `: ${stderr.trim()}` : '';
      concluir(new Error(`${comando} encerrou com codigo ${code ?? 'n/a'} (${signal ?? 'sem sinal'})${detalhe}`));
    });

    enviarPromptSeguro(child.stdin, prompt, coordenadorStdin.aoFalhar);
  });
}

function cwdExistente(cwd: string | undefined): string {
  if (!cwd || !existsSync(cwd)) {
    return process.cwd();
  }

  try {
    return statSync(cwd).isDirectory() ? cwd : process.cwd();
  } catch {
    return process.cwd();
  }
}
