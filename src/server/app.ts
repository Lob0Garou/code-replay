import { existsSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import express from 'express';
import type { Response } from 'express';

import type { BlobProvider } from '../shared/blob-provider.ts';
import type { MeetingPlan } from '../shared/meeting-plan-schema.ts';
import type { RuntimeConfig } from '../shared/runtime-config.ts';
import type { Sessao } from '../shared/session-schema.ts';

const clientesSse = new Set<Response>();

type CreateAppBaseOptions = {
  sessao: Sessao;
  blobs: BlobProvider;
};

type StudyCreateAppOptions = {
  runtime?: RuntimeConfig & { mode: 'study' };
  meetingPlan?: never;
};

type MeetingCreateAppOptions = {
  runtime: RuntimeConfig & { mode: 'meeting' };
  meetingPlan: MeetingPlan;
};

export type CreateAppOptions = CreateAppBaseOptions &
  (StudyCreateAppOptions | MeetingCreateAppOptions);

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

export function createApp(opts: CreateAppOptions) {
  const runtime = opts.runtime ?? { mode: 'study' as const };

  if (runtime.mode === 'study' && opts.meetingPlan) {
    throw new Error('O modo de estudo não aceita roteiro de reunião.');
  }

  if (runtime.mode === 'meeting' && !opts.meetingPlan) {
    throw new Error('O modo de reunião exige um roteiro de reunião.');
  }

  const app = express();

  app.disable('x-powered-by');

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true });
  });

  app.get('/api/runtime', (_req, res) => {
    res.json(runtime);
  });

  app.get('/api/meeting-plan', async (_req, res) => {
    if (runtime.mode !== 'meeting' || !opts.meetingPlan) {
      res.status(404).json({ erro: 'modo reunião não está ativo' });
      return;
    }

    const { projetarMeetingPlanPublico } = await import('../meeting/meeting-plan-view.ts');

    res.set('Cache-Control', 'no-store');
    res.json(projetarMeetingPlanPublico(opts.meetingPlan));
  });

  app.get('/api/meeting-presenter-plan', (_req, res) => {
    if (runtime.mode !== 'meeting' || !opts.meetingPlan) {
      res.status(404).json({ erro: 'modo reunião não está ativo' });
      return;
    }

    res.set('Cache-Control', 'no-store');
    res.json(opts.meetingPlan);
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
      res.sendFile('index.html', { root: distUi });
    });
  }

  return app;
}
