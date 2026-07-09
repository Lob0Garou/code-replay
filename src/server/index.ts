import { readFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { DEFAULT_PORT } from '../shared/constants.ts';
import { sessionSchema } from '../shared/session-schema.ts';
import { createApp } from './app.ts';
import { FixtureBlobProvider } from './fixture-blobs.ts';
import { startServer } from './start.ts';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const sessionPath = resolve(root, 'fixtures/demo-session/session.json');
const blobsRoot = resolve(root, 'fixtures/demo-session/blobs');

const raw = await readFile(sessionPath, 'utf8');
const sessao = sessionSchema.parse(JSON.parse(raw));
const app = createApp({
  sessao,
  blobs: new FixtureBlobProvider(blobsRoot),
});
const porta = await startServer(app, DEFAULT_PORT);

console.log(`Servidor demo em http://127.0.0.1:${porta}`);
