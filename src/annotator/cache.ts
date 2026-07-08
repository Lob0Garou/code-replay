import { createHash } from 'node:crypto';
import { constants } from 'node:fs';
import { access, mkdir, readFile, stat, writeFile } from 'node:fs/promises';
import { dirname, isAbsolute, resolve } from 'node:path';

import { anotacaoSchema } from '../shared/session-schema.ts';
import type { Anotacao, Sessao } from '../shared/session-schema.ts';
import { PROMPT_VERSION } from './prompt.ts';

export function calcularChaveCache(
  diffReconstruido: string,
  provider: string,
  modelo: string,
): string {
  return createHash('sha256')
    .update(`${diffReconstruido}\n${provider}\n${modelo}\n${PROMPT_VERSION}`)
    .digest('hex');
}

export async function resolverCacheDir(
  sessao: Sessao,
  override?: string,
  arquivoSessao?: string,
): Promise<string> {
  if (override) {
    return resolve(process.cwd(), override);
  }

  const gitDir = await resolverGitDir(sessao.repo.raiz);

  if (gitDir) {
    return resolve(gitDir, 'replay/cache/annotations');
  }

  const base = arquivoSessao ? dirname(resolve(process.cwd(), arquivoSessao)) : process.cwd();
  return resolve(base, '.replay-cache');
}

export async function lerCache(cacheDir: string, chave: string): Promise<Anotacao | null> {
  try {
    const raw = await readFile(resolve(cacheDir, `${chave}.json`), 'utf8');
    const parsed = JSON.parse(raw) as unknown;
    const validado = anotacaoSchema.safeParse(parsed);

    return validado.success ? validado.data : null;
  } catch {
    return null;
  }
}

export async function gravarCache(
  cacheDir: string,
  chave: string,
  anotacao: Anotacao,
): Promise<void> {
  await mkdir(cacheDir, { recursive: true });
  const validada = anotacaoSchema.parse(anotacao);
  await writeFile(resolve(cacheDir, `${chave}.json`), `${JSON.stringify(validada, null, 2)}\n`, 'utf8');
}

async function resolverGitDir(repoRaiz: string): Promise<string | null> {
  if (!repoRaiz) {
    return null;
  }

  const raiz = resolve(process.cwd(), repoRaiz);

  try {
    await access(raiz, constants.R_OK);
  } catch {
    return null;
  }

  const gitPath = resolve(raiz, '.git');

  try {
    const info = await stat(gitPath);

    if (info.isDirectory()) {
      return gitPath;
    }

    if (!info.isFile()) {
      return null;
    }

    const conteudo = await readFile(gitPath, 'utf8');
    const match = /^gitdir:\s*(.+)\s*$/m.exec(conteudo);

    if (!match) {
      return null;
    }

    const gitDir = match[1]?.trim();

    if (!gitDir) {
      return null;
    }

    return isAbsolute(gitDir) ? gitDir : resolve(raiz, gitDir);
  } catch {
    return null;
  }
}
