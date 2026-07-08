import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import type { Server } from 'node:http';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { after, before, test } from 'node:test';

import { createApp } from '../server/app.ts';
import { FixtureBlobProvider } from '../server/fixture-blobs.ts';
import { sessionSchema } from '../shared/session-schema.ts';

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const fixturePath = resolve(repoRoot, 'fixtures/demo-session/session.json');
const blobsRoot = resolve(repoRoot, 'fixtures/demo-session/blobs');

let server: Server;
let baseUrl: string;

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
