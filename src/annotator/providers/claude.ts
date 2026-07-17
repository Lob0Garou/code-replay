import { spawn } from 'node:child_process';
import { existsSync, statSync } from 'node:fs';

import type { Anotador, EntradaAnotacao, AnotacaoIa } from '../types.ts';
import {
  criarCoordenadorEncerramentoStdin,
  enviarPromptSeguro,
} from './process-stdin.ts';
import { executarComCorrecao } from './validacao.ts';
import type { ExecutorPrompt } from './validacao.ts';

interface ClaudeAnotadorOpcoes {
  executar?: ExecutorPrompt;
  cwd?: string;
  modelo?: string;
  timeoutMs?: number;
}

// Experimental: depende da CLI local do Claude e segue o mesmo contrato resiliente do Codex.
export class ClaudeAnotador implements Anotador {
  nome = 'claude';
  modelo: string;
  #executar: ExecutorPrompt;

  constructor(opcoes: ClaudeAnotadorOpcoes = {}) {
    this.modelo = opcoes.modelo ?? 'desconhecido';
    this.#executar =
      opcoes.executar ??
      ((prompt) => executarClaude(prompt, opcoes.cwd, opcoes.timeoutMs ?? 120_000));
  }

  async anotar(_entrada: EntradaAnotacao, prompt: string): Promise<AnotacaoIa> {
    return executarComCorrecao(this.#executar, prompt);
  }
}

export async function executarClaude(
  prompt: string,
  cwd: string | undefined,
  timeoutMs: number,
): Promise<string> {
  return new Promise<string>((resolve, reject) => {
    // Windows: CLIs npm são shims .cmd; spawn sem shell falha (EINVAL/ENOENT).
    const windows = process.platform === 'win32';
    const child = spawn(windows ? 'claude.cmd' : 'claude', ['--print'], {
      cwd: cwdExistente(cwd),
      stdio: ['pipe', 'pipe', 'pipe'],
      shell: windows,
    });
    let stdout = '';
    let stderr = '';
    let finalizado = false;
    const temporizador = setTimeout(() => {
      if (coordenadorStdin.temFalhaPendente()) {
        return;
      }

      child.kill();
      concluir(undefined, new Error(`claude excedeu ${Math.round(timeoutMs / 1000)}s`));
    }, timeoutMs);
    const coordenadorStdin = criarCoordenadorEncerramentoStdin({
      processo: child,
      cancelarTimeoutProvider: () => clearTimeout(temporizador),
      concluir: (error) => concluir(undefined, error),
    });

    function concluir(resposta?: string, error?: Error): void {
      if (finalizado) {
        return;
      }

      finalizado = true;
      coordenadorStdin.finalizar();

      if (error) {
        reject(error);
        return;
      }

      resolve(resposta ?? '');
    }

    child.stdout?.on('data', (chunk: Buffer) => {
      stdout += chunk.toString('utf8');
    });
    child.stderr?.on('data', (chunk: Buffer) => {
      stderr += chunk.toString('utf8');
    });

    child.once('error', (error) => {
      if (!coordenadorStdin.temFalhaPendente()) {
        concluir(undefined, error);
      }
    });
    child.once('close', (code, signal) => {
      if (coordenadorStdin.aoFechar()) {
        return;
      }

      if (code === 0) {
        concluir(stdout);
        return;
      }

      const detalhe = stderr.trim() ? `: ${stderr.trim()}` : '';
      concluir(undefined, new Error(`claude encerrou com codigo ${code ?? 'n/a'} (${signal ?? 'sem sinal'})${detalhe}`));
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
