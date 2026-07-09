import { appendFile, mkdir, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';

import { runGit } from '../core/git.ts';

export interface MetaSessao {
  sessionId: string;
  baseSha: string;
  iniciadaEm: string;
  encerradaEm: string | null;
}

export interface EstadoSessaoAtiva {
  sessionId: string;
  ref: string;
  baseSha: string;
  iniciadaEm: string;
  pid: number;
  ultimoCommit?: string;
  ultimoTree?: string;
}

export interface NotaSessao {
  ts: string;
  texto: string;
}

export interface RelogioSessao {
  agora?: () => Date;
}

export interface CriarSessaoOptions extends RelogioSessao {
  pid?: number;
}

export interface SessaoGravacao extends RelogioSessao {
  sessionId: string;
  ref: string;
  baseSha: string;
  iniciadaEm: string;
  gitDir: string;
  replayDir: string;
  statePath: string;
  indexPath: string;
  sessionDir: string;
  metaPath: string;
  notesPath: string;
}

export interface CaminhosReplay {
  gitDir: string;
  replayDir: string;
  statePath: string;
  indexPath: string;
  sessionsDir: string;
  sessionDir: string;
  metaPath: string;
  notesPath: string;
}

const JSON_ESPACO = 2;
const SESSION_ID_RE = /^s-\d{8}-\d{6}$/;

function doisDigitos(valor: number): string {
  return String(valor).padStart(2, '0');
}

function idSessao(data: Date): string {
  return [
    's-',
    data.getFullYear(),
    doisDigitos(data.getMonth() + 1),
    doisDigitos(data.getDate()),
    '-',
    doisDigitos(data.getHours()),
    doisDigitos(data.getMinutes()),
    doisDigitos(data.getSeconds()),
  ].join('');
}

function validarSessionId(sessionId: string): void {
  if (sessionId && !SESSION_ID_RE.test(sessionId)) {
    throw new Error(`Id de sessão inválido: ${sessionId}`);
  }
}

function jsonLinha(valor: unknown): string {
  return `${JSON.stringify(valor)}\n`;
}

async function lerJson<T>(caminho: string): Promise<T | null> {
  try {
    return JSON.parse(await readFile(caminho, 'utf8')) as T;
  } catch (error) {
    if (
      error &&
      typeof error === 'object' &&
      'code' in error &&
      error.code === 'ENOENT'
    ) {
      return null;
    }

    throw error;
  }
}

async function escreverJson(caminho: string, valor: unknown): Promise<void> {
  await mkdir(dirname(caminho), { recursive: true });
  await writeFile(caminho, `${JSON.stringify(valor, null, JSON_ESPACO)}\n`, 'utf8');
}

export async function resolverGitDir(repoRoot: string): Promise<string> {
  const { stdout } = await runGit(repoRoot, ['rev-parse', '--absolute-git-dir']);
  return resolve(stdout.trim());
}

export function caminhosReplay(gitDir: string, sessionId = ''): CaminhosReplay {
  validarSessionId(sessionId);

  const replayDir = resolve(gitDir, 'replay');
  const sessionsDir = resolve(replayDir, 'sessions');
  const sessionDir = sessionId ? resolve(sessionsDir, sessionId) : sessionsDir;

  return {
    gitDir,
    replayDir,
    statePath: resolve(replayDir, 'state.json'),
    indexPath: sessionId ? resolve(replayDir, `index-${sessionId}`) : resolve(replayDir, 'index'),
    sessionsDir,
    sessionDir,
    metaPath: sessionId ? resolve(sessionDir, 'meta.json') : resolve(sessionsDir, 'meta.json'),
    notesPath: sessionId ? resolve(sessionDir, 'notes.jsonl') : resolve(sessionsDir, 'notes.jsonl'),
  };
}

export async function lerEstadoAtivo(repoRoot: string): Promise<EstadoSessaoAtiva | null> {
  const gitDir = await resolverGitDir(repoRoot);
  return lerEstadoAtivoPorCaminho(caminhosReplay(gitDir).statePath);
}

export async function escreverEstadoAtivo(
  repoRoot: string,
  estado: EstadoSessaoAtiva,
): Promise<void> {
  const gitDir = await resolverGitDir(repoRoot);
  await escreverEstadoAtivoPorCaminho(caminhosReplay(gitDir).statePath, estado);
}

export async function lerEstadoAtivoPorCaminho(
  statePath: string,
): Promise<EstadoSessaoAtiva | null> {
  return lerJson<EstadoSessaoAtiva>(statePath);
}

export async function escreverEstadoAtivoPorCaminho(
  statePath: string,
  estado: EstadoSessaoAtiva,
): Promise<void> {
  await escreverJson(statePath, estado);
}

export async function lerMetaSessao(repoRoot: string, sessionId: string): Promise<MetaSessao> {
  const gitDir = await resolverGitDir(repoRoot);
  const meta = await lerJson<MetaSessao>(caminhosReplay(gitDir, sessionId).metaPath);

  if (!meta) {
    throw new Error(`Sessão não encontrada: ${sessionId}`);
  }

  return meta;
}

export async function carregarSessao(
  repoRoot: string,
  sessionId: string,
  relogio: RelogioSessao = {},
): Promise<SessaoGravacao> {
  const gitDir = await resolverGitDir(repoRoot);
  const caminhos = caminhosReplay(gitDir, sessionId);
  const meta = await lerMetaSessao(repoRoot, sessionId);

  return {
    sessionId,
    ref: `refs/replay/${sessionId}`,
    baseSha: meta.baseSha,
    iniciadaEm: meta.iniciadaEm,
    gitDir,
    replayDir: caminhos.replayDir,
    statePath: caminhos.statePath,
    indexPath: caminhos.indexPath,
    sessionDir: caminhos.sessionDir,
    metaPath: caminhos.metaPath,
    notesPath: caminhos.notesPath,
    agora: relogio.agora,
  };
}

export async function criarSessao(
  repoRoot: string,
  options: CriarSessaoOptions = {},
): Promise<SessaoGravacao> {
  const existente = await lerEstadoAtivo(repoRoot);

  if (existente) {
    throw new Error(`Já existe uma sessão ativa: ${existente.sessionId}`);
  }

  const gitDir = await resolverGitDir(repoRoot);
  const agora = options.agora?.() ?? new Date();
  const sessionId = idSessao(agora);
  const caminhos = caminhosReplay(gitDir, sessionId);
  const { stdout } = await runGit(repoRoot, ['rev-parse', 'HEAD']);
  const baseSha = stdout.trim();
  const iniciadaEm = agora.toISOString();
  const ref = `refs/replay/${sessionId}`;
  const meta: MetaSessao = {
    sessionId,
    baseSha,
    iniciadaEm,
    encerradaEm: null,
  };
  const estado: EstadoSessaoAtiva = {
    sessionId,
    ref,
    baseSha,
    iniciadaEm,
    pid: options.pid ?? process.pid,
  };

  await mkdir(caminhos.sessionDir, { recursive: true });
  await escreverJson(caminhos.metaPath, meta);
  await escreverJson(caminhos.statePath, estado);

  return {
    sessionId,
    ref,
    baseSha,
    iniciadaEm,
    gitDir,
    replayDir: caminhos.replayDir,
    statePath: caminhos.statePath,
    indexPath: caminhos.indexPath,
    sessionDir: caminhos.sessionDir,
    metaPath: caminhos.metaPath,
    notesPath: caminhos.notesPath,
    agora: options.agora,
  };
}

export async function finalizarSessao(
  repoRoot: string,
  sessionId: string,
  encerradaEm = new Date(),
): Promise<void> {
  const gitDir = await resolverGitDir(repoRoot);
  const caminhos = caminhosReplay(gitDir, sessionId);
  const meta = await lerMetaSessao(repoRoot, sessionId);

  await escreverJson(caminhos.metaPath, {
    ...meta,
    encerradaEm: encerradaEm.toISOString(),
  });

  const estado = await lerEstadoAtivo(repoRoot);

  if (estado?.sessionId === sessionId) {
    await rm(caminhos.statePath, { force: true });
  }
}

export async function escreverNota(
  repoRoot: string,
  texto: string,
  quando = new Date(),
): Promise<NotaSessao> {
  const estado = await lerEstadoAtivo(repoRoot);

  if (!estado) {
    throw new Error('Nenhuma sessão ativa para receber nota.');
  }

  const gitDir = await resolverGitDir(repoRoot);
  const caminhos = caminhosReplay(gitDir, estado.sessionId);
  const nota = {
    ts: quando.toISOString(),
    texto,
  };

  await mkdir(caminhos.sessionDir, { recursive: true });
  await appendFile(caminhos.notesPath, jsonLinha(nota), 'utf8');

  return nota;
}

export async function lerNotas(repoRoot: string, sessionId: string): Promise<NotaSessao[]> {
  const gitDir = await resolverGitDir(repoRoot);
  const caminho = caminhosReplay(gitDir, sessionId).notesPath;

  try {
    const conteudo = await readFile(caminho, 'utf8');
    return conteudo
      .split('\n')
      .map((linha) => linha.trim())
      .filter(Boolean)
      .map((linha) => JSON.parse(linha) as NotaSessao);
  } catch (error) {
    if (
      error &&
      typeof error === 'object' &&
      'code' in error &&
      error.code === 'ENOENT'
    ) {
      return [];
    }

    throw error;
  }
}

export async function listarIdsDeSessoes(repoRoot: string): Promise<string[]> {
  const gitDir = await resolverGitDir(repoRoot);
  const sessionsDir = caminhosReplay(gitDir).sessionsDir;

  try {
    const entries = await readdir(sessionsDir, { withFileTypes: true });
    return entries
      .filter((entry) => entry.isDirectory())
      .map((entry) => entry.name)
      .filter((nome) => nome.startsWith('s-'))
      .sort();
  } catch (error) {
    if (
      error &&
      typeof error === 'object' &&
      'code' in error &&
      error.code === 'ENOENT'
    ) {
      return [];
    }

    throw error;
  }
}
