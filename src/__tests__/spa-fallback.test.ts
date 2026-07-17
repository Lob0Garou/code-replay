import assert from 'node:assert/strict';
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import type { Server } from 'node:http';
import { dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { test } from 'node:test';

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const tmpRoot = resolve(repoRoot, 'test/.tmp/spa-fallback');

test('fallback SPA serve o index em worktree com segmento pontuado', async () => {
  const isolatedRoot = resolve(tmpRoot, '.config', 'product-study-main');
  const appSource = resolve(repoRoot, 'src/server/app.ts');
  const isolatedApp = resolve(isolatedRoot, 'src/server/app.ts');
  const isolatedIndex = resolve(isolatedRoot, 'dist/ui/index.html');

  await rm(tmpRoot, { recursive: true, force: true });
  await mkdir(dirname(isolatedApp), { recursive: true });
  await mkdir(dirname(isolatedIndex), { recursive: true });
  await writeFile(isolatedApp, await readFile(appSource, 'utf8'));
  await writeFile(isolatedIndex, '<!doctype html><title>SPA fallback</title>');

  const { createApp } = await import(`${pathToFileURL(isolatedApp).href}?test=${Date.now()}`);
  const app = createApp({
    sessao: {},
    blobs: { getBlob: async () => null },
  } as never);
  const server = app.listen(0, '127.0.0.1') as Server;

  try {
    await new Promise<void>((resolveListen) => {
      server.once('listening', resolveListen);
    });

    const address = server.address();
    assert(address && typeof address === 'object');

    const response = await fetch(`http://127.0.0.1:${address.port}/rota-interna`);
    const html = await response.text();

    assert.equal(response.status, 200);
    assert.match(response.headers.get('content-type') ?? '', /^text\/html\b/);
    assert.match(html, /SPA fallback/);
  } finally {
    await new Promise<void>((resolveClose, reject) => {
      server.close((error) => {
        if (error) {
          reject(error);
          return;
        }

        resolveClose();
      });
    });
    await rm(tmpRoot, { recursive: true, force: true });
  }
});
