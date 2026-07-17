import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  MEETING_CHANNEL,
  aplicarMensagem,
  calcularTempoDecorrido,
  compararRevisoes,
  criarEstadoApresentacao,
  criarMensagem,
  criarTimer,
  incrementarRevisao,
  incrementarRevisaoLocal,
  iniciarTimer,
  meetingPresentationStateSchema,
  meetingRevisionSchema,
  meetingSyncEnvelopeSchema,
  meetingTimerSchema,
  normalizarEstadoApresentacao,
  pausarTimer,
  zerarTimer,
} from '../meeting/presenter-sync.ts';
import type {
  MeetingPresentationState,
  MeetingSyncEnvelope,
} from '../meeting/presenter-sync.ts';

const limites = {
  meetingId: 'meeting-1',
  senderId: 'local',
  totalPages: 10,
  evidenceCount: 2,
};

function estadoComRevisao(
  sourceId: string,
  counter: number,
  overrides: Partial<MeetingPresentationState> = {},
): MeetingPresentationState {
  return {
    ...criarEstadoApresentacao(sourceId, 30),
    ...overrides,
    revision: { counter, sourceId },
  };
}

function mensagemDeEstado(
  state: MeetingPresentationState,
  overrides: Partial<MeetingSyncEnvelope> = {},
): MeetingSyncEnvelope {
  return criarMensagem({
    version: 1,
    type: 'state',
    meetingId: limites.meetingId,
    senderId: 'remote',
    sentAt: 1_000,
    payload: { state },
    ...overrides,
  });
}

test('expõe o canal congelado da sincronização da reunião', () => {
  assert.equal(MEETING_CHANNEL, 'code-replay:meeting-presenter:v1');
});

test('cronômetro usa timestamps ao iniciar, pausar e retomar', () => {
  const idle = criarTimer(30);
  assert.deepEqual(idle, {
    phase: 'idle',
    durationMs: 1_800_000,
    elapsedMs: 0,
    anchorEpochMs: null,
  });

  const running = iniciarTimer(idle, 1_000);
  assert.equal(calcularTempoDecorrido(running, 6_000), 5_000);

  const paused = pausarTimer(running, 6_000);
  assert.deepEqual(paused, {
    phase: 'paused',
    durationMs: 1_800_000,
    elapsedMs: 5_000,
    anchorEpochMs: null,
  });
  assert.equal(calcularTempoDecorrido(paused, 20_000), 5_000);

  const resumed = iniciarTimer(paused, 20_000);
  assert.equal(calcularTempoDecorrido(resumed, 23_000), 8_000);
});

test('iniciar e pausar são idempotentes na fase correspondente', () => {
  const running = iniciarTimer(criarTimer(30), 1_000);
  assert.deepEqual(iniciarTimer(running, 2_000), running);

  const paused = pausarTimer(running, 2_000);
  assert.deepEqual(pausarTimer(paused, 4_000), paused);
});

test('zerar retorna ao estado ocioso sem alterar a duração', () => {
  const running = iniciarTimer(criarTimer(30), 1_000);
  const paused = pausarTimer(running, 8_500);

  assert.deepEqual(zerarTimer(paused), {
    phase: 'idle',
    durationMs: 1_800_000,
    elapsedMs: 0,
    anchorEpochMs: null,
  });
});

test('tempo decorrido pode ultrapassar a duração planejada', () => {
  const running = iniciarTimer(criarTimer(1), 1_000);
  assert.equal(calcularTempoDecorrido(running, 91_000), 90_000);
});

test('cronômetro satura no maior inteiro seguro e continua serializável', () => {
  const maximum = Number.MAX_SAFE_INTEGER;

  for (const elapsedMs of [maximum - 5, maximum]) {
    const running = {
      phase: 'running' as const,
      durationMs: maximum,
      elapsedMs,
      anchorEpochMs: 1,
    };

    assert.equal(calcularTempoDecorrido(running, maximum), maximum);

    const paused = pausarTimer(running, maximum);
    assert.equal(paused.elapsedMs, maximum);
    assert.equal(Number.isFinite(paused.elapsedMs), true);
    assert.equal(Number.isSafeInteger(paused.elapsedMs), true);

    const parsed = JSON.parse(JSON.stringify(paused)) as unknown;
    assert.equal(meetingTimerSchema.safeParse(parsed).success, true);
    assert.equal((parsed as { elapsedMs: unknown }).elapsedMs, maximum);
  }
});

test('schemas numéricos rejeitam valores não finitos ou acima do inteiro seguro', () => {
  const maximum = Number.MAX_SAFE_INTEGER;
  const idle = criarTimer(30);
  const state = criarEstadoApresentacao('remote', 30);

  const invalidTimers = [
    { ...idle, durationMs: maximum + 1 },
    { ...idle, elapsedMs: Number.POSITIVE_INFINITY },
    {
      phase: 'running',
      durationMs: idle.durationMs,
      elapsedMs: 0,
      anchorEpochMs: Number.NaN,
    },
    {
      phase: 'running',
      durationMs: idle.durationMs,
      elapsedMs: 0,
      anchorEpochMs: maximum + 1,
    },
  ];

  for (const timer of invalidTimers) {
    assert.equal(meetingTimerSchema.safeParse(timer).success, false);
  }

  assert.equal(
    meetingSyncEnvelopeSchema.safeParse({
      version: 1,
      type: 'state',
      meetingId: 'meeting-1',
      senderId: 'remote',
      sentAt: maximum + 1,
      payload: { state },
    }).success,
    false,
  );
  assert.equal(
    meetingRevisionSchema.safeParse({
      counter: maximum + 1,
      sourceId: 'remote',
    }).success,
    false,
  );
  assert.throws(
    () => criarTimer(maximum / 60_000 + 1),
    RangeError,
  );
});

test('pausar cronômetro ocioso preserva o estado sem acumular tempo', () => {
  const idle = criarTimer(30);
  assert.deepEqual(pausarTimer(idle, 50_000), idle);
});

test('relógio anterior à âncora não reduz nem corrompe o tempo acumulado', () => {
  const running = {
    phase: 'running' as const,
    durationMs: 60_000,
    elapsedMs: 4_000,
    anchorEpochMs: 10_000,
  };

  assert.equal(calcularTempoDecorrido(running, 5_000), 4_000);
  assert.deepEqual(pausarTimer(running, 5_000), {
    phase: 'paused',
    durationMs: 60_000,
    elapsedMs: 4_000,
    anchorEpochMs: null,
  });
});

test('cronômetro rejeita minutos e timestamps negativos de forma uniforme', () => {
  const idle = criarTimer(30);
  const running = iniciarTimer(idle, 1_000);

  assert.throws(() => criarTimer(-1), RangeError);
  assert.throws(() => iniciarTimer(idle, -1), RangeError);
  assert.throws(() => pausarTimer(running, -1), RangeError);
  assert.throws(() => calcularTempoDecorrido(running, -1), RangeError);
});

test('estado inicial usa a origem e o total planejado sem conteúdo privado', () => {
  assert.deepEqual(criarEstadoApresentacao('origem-a', 30), {
    page: 0,
    evidence: { open: false, index: 0 },
    timer: {
      phase: 'idle',
      durationMs: 1_800_000,
      elapsedMs: 0,
      anchorEpochMs: null,
    },
    revision: { counter: 0, sourceId: 'origem-a' },
  });
});

test('normalização limita página e evidência e fecha overview e fechamento', () => {
  const state = estadoComRevisao('origem-a', 0, {
    page: 4,
    evidence: { open: true, index: 8 },
  });

  const overview = normalizarEstadoApresentacao(
    { ...state, page: -4 },
    { totalPages: 10, evidenceCount: 2 },
  );
  assert.equal(overview.page, 0);
  assert.deepEqual(overview.evidence, { open: false, index: 1 });

  const chapter = normalizarEstadoApresentacao(state, {
    totalPages: 10,
    evidenceCount: 2,
  });
  assert.equal(chapter.page, 4);
  assert.deepEqual(chapter.evidence, { open: true, index: 1 });

  const closeout = normalizarEstadoApresentacao(
    { ...state, page: 99, evidence: { open: true, index: -9 } },
    { totalPages: 10, evidenceCount: 2 },
  );
  assert.equal(closeout.page, 9);
  assert.deepEqual(closeout.evidence, { open: false, index: 0 });
});

test('normalização fecha a evidência quando não há itens', () => {
  const state = estadoComRevisao('origem-a', 0, {
    page: 3,
    evidence: { open: true, index: 7 },
  });

  const normalized = normalizarEstadoApresentacao(state, {
    totalPages: 10,
    evidenceCount: 0,
  });

  assert.deepEqual(normalized.evidence, { open: false, index: 0 });
});

test('normalização reconstrói a allowlist e remove campos privados extras', () => {
  const state = estadoComRevisao('origem-a', 3, {
    page: 2,
    evidence: { open: true, index: 0 },
  });
  const structuralState = {
    ...state,
    presenterGuide: { opening: 'conteúdo privado' },
    secret: 'conteúdo privado',
    evidence: { ...state.evidence, secret: 'conteúdo privado' },
    timer: { ...state.timer, secret: 'conteúdo privado' },
    revision: { ...state.revision, secret: 'conteúdo privado' },
  } as unknown as MeetingPresentationState;

  const normalized = normalizarEstadoApresentacao(structuralState, {
    totalPages: 10,
    evidenceCount: 2,
  });

  assert.deepEqual(normalized, {
    page: 2,
    evidence: { open: true, index: 0 },
    timer: state.timer,
    revision: state.revision,
  });
  assert.equal(JSON.stringify(normalized).includes('conteúdo privado'), false);
});

test('revisão local incrementa o contador e troca a origem sem mutar o estado', () => {
  const current = estadoComRevisao('remote', 7);

  assert.deepEqual(incrementarRevisao(current.revision, 'local'), {
    counter: 8,
    sourceId: 'local',
  });

  const next = incrementarRevisaoLocal(current, 'local');
  assert.notStrictEqual(next, current);
  assert.deepEqual(next.revision, { counter: 8, sourceId: 'local' });
  assert.deepEqual(current.revision, { counter: 7, sourceId: 'remote' });
});

test('revisões são comparadas primeiro por contador e depois por sourceId', () => {
  assert.equal(
    compararRevisoes(
      { counter: 2, sourceId: 'a' },
      { counter: 1, sourceId: 'z' },
    ),
    1,
  );
  assert.equal(
    compararRevisoes(
      { counter: 2, sourceId: 'a' },
      { counter: 2, sourceId: 'b' },
    ),
    -1,
  );
  assert.equal(
    compararRevisoes(
      { counter: 2, sourceId: 'a' },
      { counter: 2, sourceId: 'a' },
    ),
    0,
  );
});

test('aplica somente estado remoto com revisão maior e preserva a revisão recebida', () => {
  const current = estadoComRevisao('local', 3);
  const remote = estadoComRevisao('remote', 4, {
    page: 99,
    evidence: { open: true, index: 9 },
  });

  const result = aplicarMensagem(current, mensagemDeEstado(remote), limites);

  assert.equal(result.accepted, true);
  assert.deepEqual(result.state.revision, { counter: 4, sourceId: 'remote' });
  assert.equal(result.state.page, 9);
  assert.deepEqual(result.state.evidence, { open: false, index: 1 });
});

test('estado remoto antigo, duplicado, próprio ou de outra reunião é rejeitado', () => {
  const current = estadoComRevisao('local', 3);
  const antigo = mensagemDeEstado(estadoComRevisao('remote', 2));
  const duplicado = mensagemDeEstado(estadoComRevisao('local', 3));
  const proprio = mensagemDeEstado(estadoComRevisao('remote', 4), {
    senderId: limites.senderId,
  });
  const outraReuniao = mensagemDeEstado(estadoComRevisao('remote', 4), {
    meetingId: 'meeting-2',
  });

  for (const message of [antigo, duplicado, proprio, outraReuniao]) {
    const result = aplicarMensagem(current, message, limites);
    assert.equal(result.accepted, false);
    assert.strictEqual(result.state, current);
  }
});

test('mensagem inválida ou sem snapshot de estado é rejeitada sem alterar o estado', () => {
  const current = estadoComRevisao('local', 3);
  const heartbeat = criarMensagem({
    version: 1,
    type: 'heartbeat',
    meetingId: limites.meetingId,
    senderId: 'remote',
    sentAt: 1_000,
    payload: { role: 'shared' },
  });
  const invalidVersion = {
    ...mensagemDeEstado(estadoComRevisao('remote', 4)),
    version: 2,
  };

  for (const message of [heartbeat, invalidVersion, null]) {
    const result = aplicarMensagem(current, message, limites);
    assert.equal(result.accepted, false);
    assert.strictEqual(result.state, current);
  }
});

test('schema aceita envelopes v1 com payload estrito para cada tipo', () => {
  const state = estadoComRevisao('remote', 1);
  const messages = [
    {
      version: 1,
      type: 'hello',
      meetingId: 'meeting-1',
      senderId: 'remote',
      sentAt: 1_000,
      payload: { role: 'presenter' },
    },
    {
      version: 1,
      type: 'heartbeat',
      meetingId: 'meeting-1',
      senderId: 'remote',
      sentAt: 1_000,
      payload: { role: 'shared' },
    },
    {
      version: 1,
      type: 'request-state',
      meetingId: 'meeting-1',
      senderId: 'remote',
      sentAt: 1_000,
      payload: {},
    },
    {
      version: 1,
      type: 'state',
      meetingId: 'meeting-1',
      senderId: 'remote',
      sentAt: 1_000,
      payload: { state },
    },
    {
      version: 1,
      type: 'goodbye',
      meetingId: 'meeting-1',
      senderId: 'remote',
      sentAt: 1_000,
      payload: { role: 'presenter' },
    },
  ];

  for (const message of messages) {
    assert.equal(meetingSyncEnvelopeSchema.safeParse(message).success, true);
  }
});

test('schema permite state somente no envelope state e role somente em presença', () => {
  const state = estadoComRevisao('remote', 1);
  const base = {
    version: 1,
    meetingId: 'meeting-1',
    senderId: 'remote',
    sentAt: 1_000,
  };

  const invalidMessages = [
    { ...base, type: 'hello', payload: { role: 'shared', state } },
    { ...base, type: 'heartbeat', payload: { role: 'shared', state } },
    { ...base, type: 'goodbye', payload: { role: 'shared', state } },
    { ...base, type: 'request-state', payload: { role: 'shared' } },
    { ...base, type: 'request-state', payload: { state } },
    { ...base, type: 'state', payload: { role: 'presenter', state } },
    { ...base, type: 'state', payload: {} },
  ];

  for (const message of invalidMessages) {
    assert.equal(meetingSyncEnvelopeSchema.safeParse(message).success, false);
  }
});

test('snapshot estrito rejeita presenterGuide, notas, perguntas e extras aninhados', () => {
  const state = estadoComRevisao('remote', 1);
  const invalidStates = [
    { ...state, presenterGuide: { opening: 'privado' } },
    { ...state, notas: ['privado'] },
    { ...state, evidence: { ...state.evidence, perguntas: ['privado'] } },
    { ...state, timer: { ...state.timer, notas: 'privado' } },
    { ...state, revision: { ...state.revision, extra: true } },
  ];

  for (const invalidState of invalidStates) {
    assert.equal(meetingPresentationStateSchema.safeParse(invalidState).success, false);
  }
});

test('envelope estrito rejeita versão, tipo, papel e campos extras inválidos', () => {
  const valid = mensagemDeEstado(estadoComRevisao('remote', 1));
  const invalidMessages = [
    { ...valid, version: 2 },
    { ...valid, type: 'notes' },
    { ...valid, extra: true },
    { ...valid, payload: { ...valid.payload, extra: true } },
    {
      version: 1,
      type: 'hello',
      meetingId: 'meeting-1',
      senderId: 'remote',
      sentAt: 1_000,
      payload: { role: 'observer' },
    },
  ];

  for (const invalidMessage of invalidMessages) {
    assert.equal(meetingSyncEnvelopeSchema.safeParse(invalidMessage).success, false);
  }
});
