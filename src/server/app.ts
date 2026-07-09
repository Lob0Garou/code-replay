import { existsSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import express from 'express';
import type { Response } from 'express';

import type { BlobProvider } from '../shared/blob-provider.ts';
import type { Sessao } from '../shared/session-schema.ts';

const clientesSse = new Set<Response>();

function repoRoot(): string {
  return resolve(dirname(fileURLToPath(import.meta.url)), '../..');
}

function escreverEvento(resposta: Response, evento: string, dados: unknown): void {
  resposta.write(`event: ${evento}\n`);
  resposta.write(`data: ${JSON.stringify(dados)}\n\n`);
}

export function broadcast(evento: string, dados: unknown): void {
  for (const resposta of clientesSse) {
    escreverEvento(resposta, evento, dados);
  }
}

export function createApp(opts: { sessao: Sessao; blobs: BlobProvider }) {
  const app = express();

  app.disable('x-powered-by');

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true });
  });

  app.get('/api/session', (_req, res) => {
    res.json(opts.sessao);
  });

  app.get('/api/blob', async (req, res, next) => {
    try {
      const step = typeof req.query.step === 'string' ? req.query.step : '';
      const caminho = typeof req.query.path === 'string' ? req.query.path : '';
      const blob = step && caminho ? await opts.blobs.getBlob(step, caminho) : null;

      if (!blob) {
        res.status(404).json({ erro: 'blob não encontrado' });
        return;
      }

      res.json(blob);
    } catch (error) {
      next(error);
    }
  });

  app.get('/api/events', (req, res) => {
    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders();

    clientesSse.add(res);
    escreverEvento(res, 'hello', { ok: true });

    req.on('close', () => {
      clientesSse.delete(res);
    });
  });

  const distUi = resolve(repoRoot(), 'dist/ui');
  const indexHtml = resolve(distUi, 'index.html');

  if (existsSync(indexHtml)) {
    app.use(express.static(distUi));
    app.get(/^(?!\/api(?:\/|$)).*/, (_req, res) => {
      res.sendFile(indexHtml);
    });
  }

  return app;
}
