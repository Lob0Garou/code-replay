import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import type { Server } from 'node:http';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { after, before, test } from 'node:test';

import { createApp } from '../server/app.ts';
import { FixtureBlobProvider } from '../server/fixture-blobs.ts';
import {
  meetingPlanSchema,
  publicMeetingPlanSchema,
} from '../shared/meeting-plan-schema.ts';
import { runtimeConfigSchema } from '../shared/runtime-config.ts';
import { sessionSchema } from '../shared/session-schema.ts';
import { criarMeetingPlanTeste } from './meeting-plan-fixture.ts';

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const fixturePath = resolve(repoRoot, 'fixtures/demo-session/session.json');
const blobsRoot = resolve(repoRoot, 'fixtures/demo-session/blobs');

let server: Server;
let baseUrl: string;

const sentinelaPrivada = 'SENTINELA_PRIVADA_DO_SERVIDOR';
const sentinelaRespostaPublica = 'SENTINELA_RESPOSTA_SEGURA_DO_SERVIDOR';

async function criarContextoMeeting() {
  const raw = await readFile(fixturePath, 'utf8');
  const sessaoFixture = sessionSchema.parse(JSON.parse(raw));
  const primeiroPasso = sessaoFixture.passos[0];
  assert(primeiroPasso);

  const primeiroArquivo = primeiroPasso.arquivos[0];
  assert(primeiroArquivo);

  const meetingCommit = 'a'.repeat(40);
  const sessaoMeeting = sessionSchema.parse({
    ...sessaoFixture,
    passos: [{ ...primeiroPasso, id: meetingCommit }],
  });
  const plan = criarMeetingPlanTeste({
    headRef: meetingCommit,
    evidencePath: primeiroArquivo.caminho,
  });
  plan.presenterGuide.opening.script = sentinelaPrivada;
  plan.chapters[0]!.likelyQuestions[0]!.safeAnswer = sentinelaRespostaPublica;

  return { sessaoMeeting, plan };
}

before(async () => {
  const raw = await readFile(fixturePath, 'utf8');
  const sessao = sessionSchema.parse(JSON.parse(raw));
  const app = createApp({
    sessao,
    blobs: new FixtureBlobProvider(blobsRoot),
  });

  server = app.listen(0, '127.0.0.1');
  await new Promise<void>((resolveListen) => {
    server.once('listening', resolveListen);
  });

  const address = server.address();
  assert(address && typeof address === 'object');
  baseUrl = `http://127.0.0.1:${address.port}`;
});

after(async () => {
  await new Promise<void>((resolveClose, reject) => {
    server.close((error) => {
      if (error) {
        reject(error);
        return;
      }

      resolveClose();
    });
  });
});

test('GET /api/health retorna ok true', async () => {
  const resposta = await fetch(`${baseUrl}/api/health`);
  const body = (await resposta.json()) as { ok?: boolean };

  assert.equal(resposta.status, 200);
  assert.equal(body.ok, true);
});

test('expõe runtime e roteiro apenas no modo reunião', async () => {
  const respostaRuntimeStudy = await fetch(`${baseUrl}/api/runtime`);

  assert.equal(respostaRuntimeStudy.status, 200);
  assert.deepEqual(await respostaRuntimeStudy.json(), { mode: 'study' });

  const respostaPlanoStudy = await fetch(`${baseUrl}/api/meeting-plan`);
  assert.equal(respostaPlanoStudy.status, 404);

  const respostaPlanoApresentadorStudy = await fetch(
    `${baseUrl}/api/meeting-presenter-plan`,
  );
  assert.equal(respostaPlanoApresentadorStudy.status, 404);

  const { sessaoMeeting, plan } = await criarContextoMeeting();
  const appMeeting = createApp({
    sessao: sessaoMeeting,
    blobs: new FixtureBlobProvider(blobsRoot),
    runtime: { mode: 'meeting' },
    meetingPlan: plan,
  });
  const serverMeeting = appMeeting.listen(0, '127.0.0.1');

  try {
    await new Promise<void>((resolveListen) => {
      serverMeeting.once('listening', resolveListen);
    });

    const addressMeeting = serverMeeting.address();
    assert(addressMeeting && typeof addressMeeting === 'object');
    const baseUrlMeeting = `http://127.0.0.1:${addressMeeting.port}`;

    const respostaRuntimeMeeting = await fetch(`${baseUrlMeeting}/api/runtime`);
    assert.equal(respostaRuntimeMeeting.status, 200);
    assert.deepEqual(await respostaRuntimeMeeting.json(), { mode: 'meeting' });

    const respostaPlanoPublico = await fetch(`${baseUrlMeeting}/api/meeting-plan`);
    const respostaPlanoPrivado = await fetch(
      `${baseUrlMeeting}/api/meeting-presenter-plan`,
    );
    const jsonPublico = await respostaPlanoPublico.json();
    const jsonPrivado = await respostaPlanoPrivado.json();
    const serializadoPublico = JSON.stringify(jsonPublico);
    const serializadoPrivado = JSON.stringify(jsonPrivado);

    assert.equal(respostaPlanoPublico.status, 200);
    assert.equal(respostaPlanoPrivado.status, 200);
    assert.equal(respostaPlanoPublico.headers.get('cache-control'), 'no-store');
    assert.equal(respostaPlanoPrivado.headers.get('cache-control'), 'no-store');
    assert.equal(publicMeetingPlanSchema.safeParse(jsonPublico).success, true);
    assert.equal(meetingPlanSchema.safeParse(jsonPrivado).success, true);
    assert.equal(serializadoPublico.includes('presenterGuide'), false);
    assert.equal(serializadoPublico.includes(sentinelaPrivada), false);
    assert.equal(serializadoPublico.includes(sentinelaRespostaPublica), true);
    assert.equal(serializadoPrivado.includes('presenterGuide'), true);
    assert.equal(serializadoPrivado.includes(sentinelaPrivada), true);
    assert.deepEqual(jsonPrivado, plan);
  } finally {
    await new Promise<void>((resolveClose, reject) => {
      serverMeeting.close((error) => {
        if (error) {
          reject(error);
          return;
        }

        resolveClose();
      });
    });
  }
});

test('rejeita roteiro de reunião quando o runtime está em modo de estudo', async () => {
  const { sessaoMeeting, plan } = await criarContextoMeeting();

  assert.throws(
    () =>
      createApp({
        sessao: sessaoMeeting,
        blobs: new FixtureBlobProvider(blobsRoot),
        runtime: { mode: 'study' },
        meetingPlan: plan,
      } as never),
    /modo de estudo não aceita roteiro de reunião/,
  );
});

test('rejeita modo de reunião sem roteiro', async () => {
  const { sessaoMeeting } = await criarContextoMeeting();

  assert.throws(
    () =>
      createApp({
        sessao: sessaoMeeting,
        blobs: new FixtureBlobProvider(blobsRoot),
        runtime: { mode: 'meeting' },
      } as never),
    /modo de reunião exige um roteiro de reunião/,
  );
});

test('runtimeConfigSchema rejeita modo desconhecido e propriedades extras', () => {
  assert.equal(runtimeConfigSchema.safeParse({ mode: 'preview' }).success, false);
  assert.equal(runtimeConfigSchema.safeParse({ mode: 'study', extra: true }).success, false);
});

test('GET /api/session retorna sessao valida com 5 passos', async () => {
  const resposta = await fetch(`${baseUrl}/api/session`);
  const body = await resposta.json();
  const sessao = sessionSchema.parse(body);

  assert.equal(resposta.status, 200);
  assert.equal(sessao.passos.length, 5);
});

test('GET /api/blob retorna blob conhecido', async () => {
  const params = new URLSearchParams({
    step: 'passo-0-cria-parser',
    path: 'src/parse-data.ts',
  });
  const resposta = await fetch(`${baseUrl}/api/blob?${params.toString()}`);
  const body = (await resposta.json()) as { conteudo?: string; binario?: boolean };

  assert.equal(resposta.status, 200);
  assert.equal(body.binario, false);
  if (typeof body.conteudo !== 'string') {
    assert.fail('conteúdo do blob ausente');
  }

  assert.ok(body.conteudo.length > 0);
});

test('GET /api/blob retorna 404 para blob ausente', async () => {
  const params = new URLSearchParams({
    step: 'passo-0-cria-parser',
    path: 'src/ausente.ts',
  });
  const resposta = await fetch(`${baseUrl}/api/blob?${params.toString()}`);
  const body = (await resposta.json()) as { erro?: string };

  assert.equal(resposta.status, 404);
  assert.equal(body.erro, 'blob não encontrado');
});
