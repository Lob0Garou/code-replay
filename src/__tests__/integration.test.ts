import assert from 'node:assert/strict';
import { mkdir, rm, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { after, test } from 'node:test';

import { runGit } from '../core/git.ts';
import { carregarFixture } from '../cli/index.ts';
import { servirRepositorio } from '../cli/serve.ts';
import {
  meetingPlanSchema,
  publicMeetingPlanSchema,
} from '../shared/meeting-plan-schema.ts';
import { sessionSchema } from '../shared/session-schema.ts';
import { guiaEstudoSchema } from '../shared/study-guide-schema.ts';
import type { GuiaEstudo } from '../shared/study-guide-schema.ts';
import type { Sessao } from '../shared/session-schema.ts';
import { criarMeetingPlanTeste } from './meeting-plan-fixture.ts';

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const tmpRoot = resolve(repoRoot, 'test/.tmp/integration');
const fixtureRepo = resolve(tmpRoot, 'repo');

let servidor: Awaited<ReturnType<typeof servirRepositorio>> | null = null;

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

async function commit(mensagem: string): Promise<void> {
  await runGit(fixtureRepo, ['add', '.']);
  await runGit(fixtureRepo, [
    '-c',
    'user.email=t@t',
    '-c',
    'user.name=t',
    'commit',
    '-m',
    mensagem,
  ]);
}

async function criarRepoComTresCommits(): Promise<void> {
  await removerTmp();
  await mkdir(fixtureRepo, { recursive: true });
  await runGit(fixtureRepo, ['init', '-b', 'main']);

  await writeFile(resolve(fixtureRepo, 'historia.txt'), 'inicio\n', 'utf8');
  await commit('adiciona historia');

  await writeFile(resolve(fixtureRepo, 'historia.txt'), 'inicio\nmeio\n', 'utf8');
  await commit('expande historia');

  await writeFile(resolve(fixtureRepo, 'resumo.md'), '# Resumo\n\nfim\n', 'utf8');
  await commit('adiciona resumo');
}

async function carregarSessao(url: string): Promise<Sessao> {
  const resposta = await fetch(`${url}/api/session`);
  const body = await resposta.json();

  assert.equal(resposta.status, 200);
  return sessionSchema.parse(body);
}

async function aguardarAnotacoes(url: string): Promise<Sessao> {
  const limite = Date.now() + 5000;

  while (Date.now() < limite) {
    const sessao = await carregarSessao(url);

    if (sessao.passos.every((passo) => passo.anotacao !== null)) {
      return sessao;
    }

    await new Promise((resolvePoll) => {
      setTimeout(resolvePoll, 50);
    });
  }

  assert.fail('anotacoes nao ficaram prontas em ate 5s');
}

async function aguardarGuias(url: string, total: number): Promise<Record<string, GuiaEstudo>> {
  const limite = Date.now() + 5000;

  while (Date.now() < limite) {
    const resposta = await fetch(`${url}/api/study-guides`);
    assert.equal(resposta.status, 200);
    const body = (await resposta.json()) as Record<string, unknown>;
    const entradas = Object.entries(body);

    if (entradas.length === total) {
      return Object.fromEntries(
        entradas.map(([passoId, guia]) => [passoId, guiaEstudoSchema.parse(guia)]),
      );
    }

    await new Promise((resolvePoll) => setTimeout(resolvePoll, 50));
  }

  assert.fail('guias de estudo nao ficaram prontos em ate 5s');
}

after(async () => {
  if (servidor) {
    await servidor.encerrar();
  }

  await removerTmp();
});

test('servirRepositorio monta sessao real, serve blobs git e atualiza anotacoes em segundo plano', async () => {
  await criarRepoComTresCommits();

  servidor = await servirRepositorio({
    caminho: fixtureRepo,
    porta: 0,
    abrirNavegador: false,
    provider: 'none',
  });

  const sessaoInicial = await carregarSessao(servidor.url);

  assert.equal(sessaoInicial.passos.length, 3);

  const passoDois = sessaoInicial.passos[1];
  assert.ok(passoDois);

  const params = new URLSearchParams({
    step: passoDois.id,
    path: 'historia.txt',
  });
  const respostaBlob = await fetch(`${servidor.url}/api/blob?${params.toString()}`);
  const blob = (await respostaBlob.json()) as { conteudo?: string; binario?: boolean };

  assert.equal(respostaBlob.status, 200);
  assert.equal(blob.binario, false);
  assert.equal(blob.conteudo, 'inicio\nmeio\n');

  const sessaoAnotada = await aguardarAnotacoes(servidor.url);
  const guias = await aguardarGuias(servidor.url, 3);

  assert.equal(sessaoAnotada.passos.length, 3);
  assert.equal(sessaoAnotada.passos.every((passo) => passo.anotacao?.provider === 'none'), true);
  assert.equal(Object.keys(guias).length, 3);
  assert.equal(Object.values(guias).every((guia) => guia.metadados.origem === 'mecanica'), true);
  assert.equal(
    sessaoAnotada.passos.every((passo) => !('guiaEstudo' in passo)),
    true,
  );
});

test('servirRepositorio em modo reuniao usa roteiro curado sem iniciar analises em segundo plano', async () => {
  await criarRepoComTresCommits();

  const { stdout } = await runGit(fixtureRepo, ['log', '--reverse', '--format=%H']);
  const commits = stdout
    .split('\n')
    .map((linha) => linha.trim())
    .filter(Boolean);
  const baseRef = commits[0];
  const headRef = commits[2];

  assert.equal(commits.length, 3);
  assert.ok(baseRef);
  assert.ok(headRef);

  const sentinelaPrivada = 'SENTINELA_PRIVADA_DA_INTEGRACAO';
  const sentinelaRespostaPublica = 'SENTINELA_RESPOSTA_SEGURA_DA_INTEGRACAO';
  const meetingPlan = criarMeetingPlanTeste({
    baseRef,
    headRef,
    evidencePath: 'resumo.md',
  });
  meetingPlan.presenterGuide.opening.script = sentinelaPrivada;
  meetingPlan.chapters[0]!.likelyQuestions[0]!.safeAnswer = sentinelaRespostaPublica;
  const logs: string[] = [];

  const servidorMeeting = await servirRepositorio({
    caminho: fixtureRepo,
    porta: 0,
    abrirNavegador: false,
    provider: 'none',
    desde: baseRef,
    ate: headRef,
    meetingPlan,
    log: (mensagem) => logs.push(mensagem),
  });

  try {
    const respostaRuntime = await fetch(`${servidorMeeting.url}/api/runtime`);
    assert.equal(respostaRuntime.status, 200);
    assert.deepEqual(await respostaRuntime.json(), { mode: 'meeting' });

    const sessao = await carregarSessao(servidorMeeting.url);
    assert.equal(sessao.schemaVersion, 1);
    assert.equal(sessao.passos.every((passo) => passo.anotacao === null), true);

    const respostaGuias = await fetch(`${servidorMeeting.url}/api/study-guides`);
    assert.equal(respostaGuias.status, 404);

    const respostaPlanoPublico = await fetch(`${servidorMeeting.url}/api/meeting-plan`);
    const respostaPlanoPrivado = await fetch(
      `${servidorMeeting.url}/api/meeting-presenter-plan`,
    );
    const jsonPublico = await respostaPlanoPublico.json();
    const jsonPrivado = await respostaPlanoPrivado.json();
    const planoPublico = publicMeetingPlanSchema.parse(jsonPublico);
    const planoPrivado = meetingPlanSchema.parse(jsonPrivado);

    assert.equal(respostaPlanoPublico.status, 200);
    assert.equal(respostaPlanoPrivado.status, 200);
    assert.equal(respostaPlanoPublico.headers.get('cache-control'), 'no-store');
    assert.equal(respostaPlanoPrivado.headers.get('cache-control'), 'no-store');
    assert.equal(planoPublico.chapters.length, 1);
    assert.equal(JSON.stringify(planoPublico).includes('presenterGuide'), false);
    assert.equal(JSON.stringify(planoPublico).includes(sentinelaPrivada), false);
    assert.equal(JSON.stringify(planoPublico).includes(sentinelaRespostaPublica), true);
    assert.equal(JSON.stringify(planoPrivado).includes(sentinelaPrivada), true);
    assert.deepEqual(planoPrivado, meetingPlan);
    assert.deepEqual(logs, [
      'Code Replay em modo reunião — 1 capítulo.',
      `Apresentação: ${servidorMeeting.url}`,
      `Console privado: ${servidorMeeting.url}/?visao=apresentador`,
    ]);
  } finally {
    await servidorMeeting.encerrar();
  }
});

test('carregarFixture resolve fixture a partir da raiz do pacote fora do cwd', async () => {
  const cwdAnterior = process.cwd();
  const cwdTemporario = resolve(tmpRoot, 'cwd-fora-do-projeto');

  await mkdir(cwdTemporario, { recursive: true });

  try {
    process.chdir(cwdTemporario);
    const { sessao } = await carregarFixture();

    assert.equal(sessao.passos.length, 5);
    assert.equal(sessionSchema.safeParse(sessao).success, true);
  } finally {
    process.chdir(cwdAnterior);
  }
});
