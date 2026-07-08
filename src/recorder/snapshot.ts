import { mkdir } from 'node:fs/promises';

import { runGit } from '../core/git.ts';
import {
  escreverEstadoAtivoPorCaminho,
  lerEstadoAtivoPorCaminho,
  type SessaoGravacao,
} from './session-state.ts';

export interface SnapshotCriado {
  commitSha: string;
  treeSha: string;
  arquivos: number;
  mensagem: string;
  ref: string;
}

const IDENTIDADE_GIT = {
  GIT_AUTHOR_NAME: 'code-replay',
  GIT_AUTHOR_EMAIL: 'replay@local',
  GIT_COMMITTER_NAME: 'code-replay',
  GIT_COMMITTER_EMAIL: 'replay@local',
};

function doisDigitos(valor: number): string {
  return String(valor).padStart(2, '0');
}

function horaSnapshot(data: Date): string {
  return [
    doisDigitos(data.getHours()),
    doisDigitos(data.getMinutes()),
    doisDigitos(data.getSeconds()),
  ].join(':');
}

function envSnapshot(sessao: SessaoGravacao, data: Date): Record<string, string> {
  const dataGit = data.toISOString();

  return {
    ...IDENTIDADE_GIT,
    GIT_INDEX_FILE: sessao.indexPath,
    GIT_AUTHOR_DATE: dataGit,
    GIT_COMMITTER_DATE: dataGit,
  };
}

function contarArquivos(stdout: string): number {
  return stdout
    .split('\n')
    .map((linha) => linha.trim())
    .filter(Boolean).length;
}

export async function criarSnapshot(
  repoRoot: string,
  sessao: SessaoGravacao,
): Promise<SnapshotCriado | null> {
  const data = sessao.agora?.() ?? new Date();
  const env = envSnapshot(sessao, data);
  const estado = await lerEstadoAtivoPorCaminho(sessao.statePath);
  const primeiroSnapshot = !estado?.ultimoTree;

  await mkdir(sessao.replayDir, { recursive: true });

  if (primeiroSnapshot) {
    await runGit(repoRoot, ['read-tree', sessao.baseSha], { env });
  }

  await runGit(repoRoot, ['add', '-A', '.'], { env });

  const treeSha = (await runGit(repoRoot, ['write-tree'], { env })).stdout.trim();
  const baseTree = primeiroSnapshot
    ? (await runGit(repoRoot, ['rev-parse', `${sessao.baseSha}^{tree}`], { env })).stdout.trim()
    : estado.ultimoTree ?? '';
  const treeAnterior = estado?.ultimoTree ?? baseTree;

  if (treeSha === treeAnterior) {
    return null;
  }

  const arquivos = contarArquivos(
    (await runGit(repoRoot, ['diff-tree', '-r', '--name-only', treeAnterior, treeSha], { env }))
      .stdout,
  );
  const mensagem = `snapshot ${horaSnapshot(data)} \u2014 ${arquivos} arquivo(s)`;
  const parent = estado?.ultimoCommit ?? sessao.baseSha;
  const commitSha = (
    await runGit(repoRoot, ['commit-tree', treeSha, '-p', parent, '-m', mensagem], { env })
  ).stdout.trim();

  await runGit(repoRoot, ['update-ref', sessao.ref, commitSha], { env });
  await escreverEstadoAtivoPorCaminho(sessao.statePath, {
    ...(estado ?? {
      sessionId: sessao.sessionId,
      ref: sessao.ref,
      baseSha: sessao.baseSha,
      iniciadaEm: sessao.iniciadaEm,
      pid: process.pid,
    }),
    ultimoCommit: commitSha,
    ultimoTree: treeSha,
  });

  return {
    commitSha,
    treeSha,
    arquivos,
    mensagem,
    ref: sessao.ref,
  };
}
