import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';

import { sessionSchema } from '../shared/session-schema.ts';

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const fixturePath = resolve(repoRoot, 'fixtures/demo-session/session.json');

async function loadFixture(): Promise<Record<string, unknown>> {
  const raw = await readFile(fixturePath, 'utf8');
  return JSON.parse(raw) as Record<string, unknown>;
}

test('fixture demo valida com 5 passos', async () => {
  const fixture = await loadFixture();
  const sessao = sessionSchema.parse(fixture);

  assert.equal(sessao.passos.length, 5);
});

test('rejeita schemaVersion diferente de 1', async () => {
  const fixture = await loadFixture();
  const invalida = { ...fixture, schemaVersion: 2 };

  assert.equal(sessionSchema.safeParse(invalida).success, false);
});

test('rejeita passo sem arquivos', async () => {
  const fixture = await loadFixture();
  const invalida = JSON.parse(JSON.stringify(fixture)) as {
    passos: Array<Record<string, unknown>>;
  };

  delete invalida.passos[0]?.arquivos;

  assert.equal(sessionSchema.safeParse(invalida).success, false);
});
