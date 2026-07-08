import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { after, test } from 'node:test';

import { runGit } from '../core/git.ts';
import { extrairPassosDeShadow, montarSessao } from '../core/steps.ts';
import { criarSessao, escreverNota } from '../recorder/session-state.ts';
import { criarSnapshot } from '../recorder/snapshot.ts';
import { criarDebouncer } from '../recorder/watcher.ts';
import { sessionSchema } from '../shared/session-schema.ts';

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
// Subdiretório exclusivo: arquivos de teste rodam em paralelo e cada um
// limpa apenas a própria árvore (apagar test/.tmp inteiro cria corrida).
const tmpRoot = resolve(repoRoot, 'test/.tmp/recorder');

async function removerTmp(): Promise<void> {
  try {
    await rm(tmpRoot, { recursive: true, force: true });
  } catch (error) {
    if (
      error &&
      typeof error === 'object' &&
      'code' in error &&
      error.code === 'EBUSY'
    ) {
      return;
    }

    throw error;
  }
}

async function criarRepo(nome: string): Promise<string> {
  const caminho = resolve(tmpRoot, nome);
  await rm(caminho, { recursive: true, force: true });
  await mkdir(caminho, { recursive: true });
  await runGit(caminho, ['init', '-b', 'main']);
  await writeFile(resolve(caminho, 'a.txt'), 'linha 1\nlinha 2\n', 'utf8');
  await runGit(caminho, ['add', '.']);
  await runGit(caminho, [
    '-c',
    'user.email=t@t',
    '-c',
    'user.name=t',
    'commit',
    '-m',
    'base',
  ]);

  return caminho;
}

async function gitDir(repo: string): Promise<string> {
  const { stdout } = await runGit(repo, ['rev-parse', '--absolute-git-dir']);
  return stdout.trim();
}

async function statusPorcelain(repo: string): Promise<string> {
  const { stdout } = await runGit(repo, ['status', '--porcelain']);
  return stdout;
}

async function head(repo: string): Promise<string> {
  const { stdout } = await runGit(repo, ['rev-parse', 'HEAD']);
  return stdout.trim();
}

async function hashArquivo(caminho: string): Promise<string> {
  const conteudo = await readFile(caminho);
  return createHash('sha256').update(conteudo).digest('hex');
}

async function editarArquivo(repo: string, conteudo: string): Promise<void> {
  await writeFile(resolve(repo, 'a.txt'), conteudo, 'utf8');
}

after(async () => {
  await removerTmp();
});

test('snapshot preserva status, HEAD e index real byte a byte', async () => {
  const repo = await criarRepo('recorder-invariant');
  const dirGit = await gitDir(repo);
  const indexReal = resolve(dirGit, 'index');

  await editarArquivo(repo, 'linha 1 staged\nlinha 2\n');
  await runGit(repo, ['add', 'a.txt']);
  await editarArquivo(repo, 'linha 1 staged\nlinha 2 unstaged\n');
  await writeFile(resolve(repo, 'novo.txt'), 'arquivo novo\n', 'utf8');

  const statusAntes = await statusPorcelain(repo);
  const headAntes = await head(repo);
  const indexAntes = await hashArquivo(indexReal);
  const sessao = await criarSessao(repo, {
    agora: () => new Date('2026-07-08T10:00:00.000Z'),
    pid: 1234,
  });

  const primeiro = await criarSnapshot(repo, sessao);
  assert.ok(primeiro);

  assert.equal(await statusPorcelain(repo), statusAntes);
  assert.equal(await head(repo), headAntes);
  assert.equal(await hashArquivo(indexReal), indexAntes);

  await editarArquivo(repo, 'linha 1 staged\nlinha 2 unstaged\nlinha 3\n');
  const statusAntesSegundo = await statusPorcelain(repo);
  const headAntesSegundo = await head(repo);
  const indexAntesSegundo = await hashArquivo(indexReal);

  const segundo = await criarSnapshot(repo, sessao);
  assert.ok(segundo);

  assert.equal(await statusPorcelain(repo), statusAntesSegundo);
  assert.equal(await head(repo), headAntesSegundo);
  assert.equal(await hashArquivo(indexReal), indexAntesSegundo);
});

test('snapshot sem mudanca real retorna null e nao move a ref', async () => {
  const repo = await criarRepo('recorder-dedup');
  const sessao = await criarSessao(repo, {
    agora: () => new Date('2026-07-08T10:00:00.000Z'),
    pid: 1234,
  });
  await editarArquivo(repo, 'linha 1 alterada\nlinha 2\n');

  const primeiro = await criarSnapshot(repo, sessao);
  assert.ok(primeiro);
  const refAntes = (await runGit(repo, ['rev-parse', `refs/replay/${sessao.sessionId}`])).stdout.trim();

  const segundo = await criarSnapshot(repo, sessao);
  assert.equal(segundo, null);
  const refDepois = (await runGit(repo, ['rev-parse', `refs/replay/${sessao.sessionId}`])).stdout.trim();

  assert.equal(refDepois, refAntes);
});

test('snapshots formam cadeia linear ate o commit base', async () => {
  const repo = await criarRepo('recorder-chain');
  let tick = 0;
  const sessao = await criarSessao(repo, {
    agora: () => new Date(Date.UTC(2026, 6, 8, 10, 0, tick++)),
    pid: 1234,
  });

  for (const conteudo of [
    'linha 1 v1\nlinha 2\n',
    'linha 1 v2\nlinha 2\n',
    'linha 1 v3\nlinha 2\n',
  ]) {
    await editarArquivo(repo, conteudo);
    assert.ok(await criarSnapshot(repo, sessao));
  }

  const ref = `refs/replay/${sessao.sessionId}`;
  const count = (await runGit(repo, ['rev-list', '--count', ref, `^${sessao.baseSha}`])).stdout.trim();
  assert.equal(count, '3');

  const commits = (await runGit(repo, ['rev-list', '--reverse', ref, `^${sessao.baseSha}`])).stdout
    .trim()
    .split('\n');
  const parents = await Promise.all(
    commits.map(async (sha) => (await runGit(repo, ['show', '-s', '--format=%P', sha])).stdout.trim()),
  );

  assert.equal(parents[0], sessao.baseSha);
  assert.equal(parents[1], commits[0]);
  assert.equal(parents[2], commits[1]);
});

test('nota entre snapshots vira mensagem apenas do snapshot seguinte', async () => {
  const repo = await criarRepo('recorder-notes');
  const datas = [
    new Date('2026-07-08T10:00:00.000Z'),
    new Date('2026-07-08T10:00:10.000Z'),
    new Date('2026-07-08T10:00:20.000Z'),
  ];
  let indiceData = 0;
  const sessao = await criarSessao(repo, {
    agora: () => datas[indiceData++] ?? datas.at(-1) ?? new Date(),
    pid: 1234,
  });

  await editarArquivo(repo, 'linha 1 snapshot 1\nlinha 2\n');
  assert.ok(await criarSnapshot(repo, sessao));

  await escreverNota(repo, 'trocar estrategia', new Date('2026-07-08T10:00:15.000Z'));

  await editarArquivo(repo, 'linha 1 snapshot 2\nlinha 2\n');
  assert.ok(await criarSnapshot(repo, sessao));

  const passos = await extrairPassosDeShadow(repo, sessao.sessionId);
  assert.equal(passos.length, 2);
  assert.equal(passos[0]?.mensagem, null);
  assert.equal(passos[1]?.mensagem, 'trocar estrategia');
});

test('extracao shadow monta passos snapshot validos com hunks e destaques', async () => {
  const repo = await criarRepo('recorder-extraction');
  let tick = 0;
  const sessao = await criarSessao(repo, {
    agora: () => new Date(Date.UTC(2026, 6, 8, 10, 0, tick++)),
    pid: 1234,
  });
  await editarArquivo(repo, 'linha 1\nlinha dois alterada\nlinha 3\n');
  assert.ok(await criarSnapshot(repo, sessao));

  const passos = await extrairPassosDeShadow(repo, sessao.sessionId);
  const sessaoExportada = await montarSessao(repo, passos, {
    tipo: 'shadow',
    ref: `refs/replay/${sessao.sessionId}`,
    base: sessao.baseSha,
  });

  assert.equal(sessionSchema.safeParse(sessaoExportada).success, true);
  assert.equal(passos[0]?.tipo, 'snapshot');
  assert.equal(passos[0]?.autor, 'gravador');
  assert.ok((passos[0]?.arquivos[0]?.hunks.length ?? 0) > 0);
  assert.ok((passos[0]?.arquivos[0]?.linhasDestaque.length ?? 0) > 0);
});

test('debouncer coalesce bursts e respeita piso de intervalo', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout', 'Date'], now: 0 });
  const disparos: number[] = [];
  const registrarDisparo = (): void => {
    disparos.push(Date.now());
  };
  const debouncer = criarDebouncer({
    silencioMs: 2000,
    minIntervaloMs: 5000,
  });

  for (let indice = 0; indice < 5; indice += 1) {
    debouncer.evento(registrarDisparo);
    t.mock.timers.tick(250);
  }

  t.mock.timers.tick(1749);
  assert.deepEqual(disparos, []);

  t.mock.timers.tick(1);
  assert.deepEqual(disparos, [3000]);

  debouncer.evento(registrarDisparo);
  t.mock.timers.tick(2000);
  assert.deepEqual(disparos, [3000]);

  t.mock.timers.tick(3000);
  assert.deepEqual(disparos, [3000, 8000]);

  debouncer.evento(registrarDisparo);
  t.mock.timers.tick(2000);
  assert.deepEqual(disparos, [3000, 8000]);
  t.mock.timers.tick(3000);
  assert.deepEqual(disparos, [3000, 8000, 13000]);

  debouncer.cancelar();
});
