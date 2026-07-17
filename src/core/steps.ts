import { basename, resolve } from 'node:path';

import { GERADOR } from '../shared/constants.ts';
import { SCHEMA_VERSION } from '../shared/session-schema.ts';
import type { Passo, Sessao } from '../shared/session-schema.ts';
import { lerMetaSessao, lerNotas } from '../recorder/session-state.ts';
import { parseDiffArquivos, resumirNumstat } from './diff-parser.ts';
import { runGit } from './git.ts';

export interface OpcoesExtracao {
  commits?: number;
  desde?: string;
  ate?: string;
}

interface CommitInfo {
  sha: string;
  autor: string;
  quando: string;
  mensagem: string;
}

interface OpcoesMontarPasso {
  tipo?: Passo['tipo'];
  autor?: string;
  mensagem?: string | null;
}

const FORMATO_LOG = '%H%x1f%an%x1f%aI%x1f%s%x1f%b%x1e';

function parseCommits(stdout: string): CommitInfo[] {
  return stdout
    .split('\x1e')
    .map((registro) => registro.replace(/^\n/, '').trimEnd())
    .filter((registro) => registro.length > 0)
    .map((registro) => {
      const partes = registro.split('\x1f');
      const body = partes.slice(4).join('\x1f').trimEnd();
      const subject = partes[3] ?? '';

      return {
        sha: partes[0] ?? '',
        autor: partes[1] ?? '',
        quando: partes[2] ?? '',
        mensagem: body ? `${subject}\n\n${body}` : subject,
      };
    })
    .filter((commit) => commit.sha.length > 0);
}

async function ultimosShas(repoRoot: string, commits: number): Promise<string[]> {
  const { stdout } = await runGit(repoRoot, ['log', '-n', String(commits), '--format=%H']);

  return stdout
    .split('\n')
    .map((linha) => linha.trim())
    .filter(Boolean)
    .reverse();
}

async function carregarCommits(repoRoot: string, opcoes: OpcoesExtracao): Promise<CommitInfo[]> {
  if (opcoes.desde) {
    const ate = opcoes.ate ?? 'HEAD';
    const { stdout } = await runGit(repoRoot, [
      'log',
      '--reverse',
      `--format=${FORMATO_LOG}`,
      `${opcoes.desde}..${ate}`,
    ]);

    return parseCommits(stdout);
  }

  if (opcoes.ate) {
    throw new Error('A opção ate exige uma referência base em desde.');
  }

  const limite = opcoes.commits ?? 10;

  if (!Number.isInteger(limite) || limite <= 0) {
    throw new Error(`Valor inválido para commits: ${String(opcoes.commits)}`);
  }

  const shas = await ultimosShas(repoRoot, limite);
  const commits: CommitInfo[] = [];

  for (const sha of shas) {
    const { stdout } = await runGit(repoRoot, ['show', '-s', `--format=${FORMATO_LOG}`, sha]);
    commits.push(...parseCommits(stdout));
  }

  return commits;
}

async function emptyTree(repoRoot: string): Promise<string> {
  const { stdout } = await runGit(repoRoot, ['mktree']);

  return stdout.trim();
}

async function primeiroParentOuEmptyTree(
  repoRoot: string,
  sha: string,
  emptyTreeSha: string,
): Promise<string> {
  const { stdout } = await runGit(repoRoot, ['show', '-s', '--format=%P', sha]);
  const [primeiroParent] = stdout.trim().split(/\s+/).filter(Boolean);

  return primeiroParent ?? emptyTreeSha;
}

async function montarPasso(
  repoRoot: string,
  commit: CommitInfo,
  indice: number,
  base: string,
  opcoes: OpcoesMontarPasso = {},
): Promise<Passo> {
  const [diff, nameStatus, numstat] = await Promise.all([
    runGit(repoRoot, ['diff', '--find-renames', '--unified=3', base, commit.sha]),
    runGit(repoRoot, ['diff', '--name-status', '--find-renames', '-z', base, commit.sha]),
    runGit(repoRoot, ['diff', '--numstat', '-z', base, commit.sha]),
  ]);

  return {
    id: commit.sha,
    indice,
    tipo: opcoes.tipo ?? 'commit',
    autor: opcoes.autor ?? commit.autor,
    quando: commit.quando,
    mensagem: 'mensagem' in opcoes ? opcoes.mensagem ?? null : commit.mensagem,
    stats: resumirNumstat(numstat.stdout),
    arquivos: parseDiffArquivos(diff.stdout, nameStatus.stdout, numstat.stdout),
    anotacao: null,
  };
}

function escolherNota(
  notas: Array<{ ts: string; texto: string }>,
  inicioExclusivo: number | null,
  fimInclusivo: number,
): string | null {
  const candidatas = notas.filter((nota) => {
    const ts = Date.parse(nota.ts);

    if (Number.isNaN(ts)) {
      return false;
    }

    return ts <= fimInclusivo && (inicioExclusivo === null || ts > inicioExclusivo);
  });

  return candidatas.at(-1)?.texto ?? null;
}

export async function extrairPassosDeCommits(
  repoRoot: string,
  opcoes: OpcoesExtracao = {},
): Promise<Passo[]> {
  const commits = await carregarCommits(repoRoot, opcoes);
  const emptyTreeSha = await emptyTree(repoRoot);
  const passos: Passo[] = [];

  for (const [indice, commit] of commits.entries()) {
    const base = await primeiroParentOuEmptyTree(repoRoot, commit.sha, emptyTreeSha);
    passos.push(await montarPasso(repoRoot, commit, indice, base));
  }

  return passos;
}

export async function extrairPassosDeShadow(
  repoRoot: string,
  sessionId: string,
): Promise<Passo[]> {
  const meta = await lerMetaSessao(repoRoot, sessionId);
  const ref = `refs/replay/${sessionId}`;
  const { stdout } = await runGit(repoRoot, [
    'log',
    '--reverse',
    `--format=${FORMATO_LOG}`,
    `${meta.baseSha}..${ref}`,
  ]);
  const commits = parseCommits(stdout);
  const notas = (await lerNotas(repoRoot, sessionId)).sort(
    (a, b) => Date.parse(a.ts) - Date.parse(b.ts),
  );
  const passos: Passo[] = [];
  let base = meta.baseSha;
  let tempoAnterior: number | null = null;

  for (const [indice, commit] of commits.entries()) {
    const tempoAtual = Date.parse(commit.quando);
    const mensagem = escolherNota(notas, tempoAnterior, tempoAtual);

    passos.push(
      await montarPasso(repoRoot, commit, indice, base, {
        tipo: 'snapshot',
        autor: 'gravador',
        mensagem,
      }),
    );

    base = commit.sha;
    tempoAnterior = tempoAtual;
  }

  return passos;
}

export async function montarSessao(
  repoRoot: string,
  passos: Passo[],
  fonte: Sessao['fonte'],
): Promise<Sessao> {
  const raiz = resolve(repoRoot);
  const { stdout } = await runGit(raiz, ['rev-parse', '--abbrev-ref', 'HEAD']);

  return {
    schemaVersion: SCHEMA_VERSION,
    gerador: GERADOR,
    criadoEm: new Date().toISOString(),
    repo: {
      nome: basename(raiz),
      raiz: raiz.replaceAll('\\', '/'),
      branch: stdout.trim(),
    },
    fonte,
    passos,
  };
}
