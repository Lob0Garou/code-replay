import assert from 'node:assert/strict';
import { mkdir, rm, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { after, test } from 'node:test';

import { GitBlobProvider } from '../core/blob.ts';
import { runGit } from '../core/git.ts';
import { extrairPassosDeCommits, montarSessao } from '../core/steps.ts';
import { sessionSchema } from '../shared/session-schema.ts';

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
// Subdiretório exclusivo: arquivos de teste rodam em paralelo e cada um
// limpa apenas a própria árvore (apagar test/.tmp inteiro cria corrida).
const tmpRoot = resolve(repoRoot, 'test/.tmp/engine');
const fixtureRepo = resolve(tmpRoot, 'engine-repo');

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

async function commit(mensagem: string, corpo?: string): Promise<void> {
  await runGit(fixtureRepo, ['add', '.']);
  const args = [
    '-c',
    'user.email=t@t',
    '-c',
    'user.name=t',
    'commit',
    '-m',
    mensagem,
  ];

  if (corpo) {
    args.push('-m', corpo);
  }

  await runGit(fixtureRepo, args);
}

async function criarRepoComQuatroCommits(): Promise<void> {
  await removerTmp();
  await mkdir(fixtureRepo, { recursive: true });
  await runGit(fixtureRepo, ['init', '-b', 'main']);

  await writeFile(
    resolve(fixtureRepo, 'a.ts'),
    [
      'export const a = 1;',
      'export const b = 2;',
      'export const c = 3;',
      'export const d = 4;',
      'export const e = 5;',
      'export const f = 6;',
      'export const g = 7;',
      'export const h = 8;',
      'export const j = 10;',
      '',
    ].join('\n'),
    'utf8',
  );
  await commit('adiciona a.ts', 'corpo inicial');

  await writeFile(
    resolve(fixtureRepo, 'a.ts'),
    [
      'export const a = 1;',
      'export const b = 20;',
      'export const c = 3;',
      'export const d = 4;',
      'export const e = 5;',
      'export const f = 6;',
      'export const g = 7;',
      'export const h = 8;',
      'export const i = 9;',
      'export const j = 10;',
      '',
    ].join('\n'),
    'utf8',
  );
  await writeFile(resolve(fixtureRepo, 'b.md'), '# B\n\ntexto\n', 'utf8');
  await commit('altera a.ts e adiciona b');

  await mkdir(resolve(fixtureRepo, 'src'), { recursive: true });
  await runGit(fixtureRepo, ['mv', 'a.ts', 'src/a.ts']);
  await commit('move a.ts para src');

  await rm(resolve(fixtureRepo, 'b.md'));
  await mkdir(resolve(fixtureRepo, 'assets'), { recursive: true });
  await writeFile(resolve(fixtureRepo, 'assets/bin.dat'), Buffer.from([0, 1, 2, 3, 0, 255]));
  await commit('remove b e adiciona binario');
}

after(async () => {
  await removerTmp();
});

test('extrai passos de commits reais e monta sessao valida', async () => {
  await criarRepoComQuatroCommits();

  const passos = await extrairPassosDeCommits(fixtureRepo, { commits: 4 });

  assert.equal(passos.length, 4);
  assert.deepEqual(
    passos.map((passo) => passo.indice),
    [0, 1, 2, 3],
  );
  assert.deepEqual(
    passos.map((passo) => passo.tipo),
    ['commit', 'commit', 'commit', 'commit'],
  );
  assert.equal(passos[0]?.mensagem, 'adiciona a.ts\n\ncorpo inicial');

  const passoRaiz = passos[0];
  assert.equal(passoRaiz?.arquivos[0]?.status, 'A');
  assert.equal(passoRaiz.arquivos[0]?.caminho, 'a.ts');
  assert.ok((passoRaiz.arquivos[0]?.hunks.length ?? 0) > 0);
  assert.equal(passoRaiz.stats.arquivos, 1);
  assert.equal(passoRaiz.stats.adicoes, 9);
  assert.equal(passoRaiz.stats.remocoes, 0);

  const passoModifica = passos[1];
  assert.deepEqual(
    passoModifica?.arquivos.map((arquivo) => [arquivo.caminho, arquivo.status]),
    [
      ['a.ts', 'M'],
      ['b.md', 'A'],
    ],
  );
  assert.equal(passoModifica.stats.arquivos, 2);
  assert.equal(passoModifica.stats.adicoes, 5);
  assert.equal(passoModifica.stats.remocoes, 1);

  const passoRename = passos[2];
  assert.deepEqual(
    passoRename?.arquivos.map((arquivo) => ({
      caminho: arquivo.caminho,
      caminhoAnterior: arquivo.caminhoAnterior,
      status: arquivo.status,
    })),
    [{ caminho: 'src/a.ts', caminhoAnterior: 'a.ts', status: 'R' }],
  );

  const passoDeleteBinary = passos[3];
  assert.deepEqual(
    passoDeleteBinary?.arquivos.map((arquivo) => ({
      caminho: arquivo.caminho,
      status: arquivo.status,
      binario: arquivo.binario,
      marcadoresRemocao: arquivo.marcadoresRemocao,
    })),
    [
      {
        caminho: 'assets/bin.dat',
        status: 'A',
        binario: true,
        marcadoresRemocao: [],
      },
      {
        caminho: 'b.md',
        status: 'D',
        binario: false,
        marcadoresRemocao: [{ apos: 0 }],
      },
    ],
  );
  assert.equal(passoDeleteBinary.stats.arquivos, 2);
  assert.equal(passoDeleteBinary.stats.adicoes, 0);
  assert.equal(passoDeleteBinary.stats.remocoes, 3);

  const sessao = await montarSessao(fixtureRepo, passos, {
    tipo: 'commits',
    ref: 'HEAD',
    base: 'HEAD~4',
  });

  assert.equal(sessionSchema.safeParse(sessao).success, true);
  assert.equal(sessao.repo.nome, 'engine-repo');
  assert.equal(sessao.repo.branch, 'main');
  assert.equal(sessao.repo.raiz.includes('\\'), false);

  const desde = await extrairPassosDeCommits(fixtureRepo, { desde: passos[0].id });
  assert.deepEqual(
    desde.map((passo) => passo.mensagem),
    ['altera a.ts e adiciona b', 'move a.ts para src', 'remove b e adiciona binario'],
  );

  const segundoCommit = passos[1];
  assert.ok(segundoCommit);
  const ate = await extrairPassosDeCommits(fixtureRepo, {
    desde: passos[0].id,
    ate: segundoCommit.id,
  });
  assert.deepEqual(
    ate.map((passo) => passo.mensagem),
    ['altera a.ts e adiciona b'],
  );
});

test('rejeita ate sem referencia base em desde', async () => {
  await criarRepoComQuatroCommits();
  const passos = await extrairPassosDeCommits(fixtureRepo, { commits: 4 });
  const segundoCommit = passos[1];
  assert.ok(segundoCommit);

  await assert.rejects(
    extrairPassosDeCommits(fixtureRepo, { ate: segundoCommit.id }),
    /A opção ate exige uma referência base em desde\./,
  );
});

test('GitBlobProvider le conteudo textual, fallback de deletado e binario', async () => {
  await criarRepoComQuatroCommits();
  const passos = await extrairPassosDeCommits(fixtureRepo, { commits: 4 });
  const provider = new GitBlobProvider(fixtureRepo);

  const blobRenomeado = await provider.getBlob(passos[2].id, 'src/a.ts');
  assert.equal(blobRenomeado?.binario, false);
  assert.match(blobRenomeado?.conteudo ?? '', /export const i = 9;/);

  const blobDeletado = await provider.getBlob(passos[3].id, 'b.md');
  assert.equal(blobDeletado?.binario, false);
  assert.match(blobDeletado?.conteudo ?? '', /# B/);

  const blobBinario = await provider.getBlob(passos[3].id, 'assets/bin.dat');
  assert.deepEqual(blobBinario, { conteudo: '', binario: true });

  const ausente = await provider.getBlob(passos[3].id, 'ausente.txt');
  assert.equal(ausente, null);
});
