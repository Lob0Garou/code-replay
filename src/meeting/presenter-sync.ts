import { z } from 'zod';

export const MEETING_CHANNEL = 'code-replay:meeting-presenter:v1';

const MAX_SAFE_SYNC_NUMBER = Number.MAX_SAFE_INTEGER;
const nonNegativeNumberSchema = z
  .number()
  .finite()
  .nonnegative()
  .max(MAX_SAFE_SYNC_NUMBER);
const nonNegativeIntegerSchema = z
  .number()
  .int()
  .nonnegative()
  .max(MAX_SAFE_SYNC_NUMBER);
const syncIdSchema = z.string().min(1);

const idleTimerSchema = z
  .object({
    phase: z.literal('idle'),
    durationMs: nonNegativeNumberSchema,
    elapsedMs: nonNegativeNumberSchema,
    anchorEpochMs: z.null(),
  })
  .strict();

const runningTimerSchema = z
  .object({
    phase: z.literal('running'),
    durationMs: nonNegativeNumberSchema,
    elapsedMs: nonNegativeNumberSchema,
    anchorEpochMs: nonNegativeNumberSchema,
  })
  .strict();

const pausedTimerSchema = z
  .object({
    phase: z.literal('paused'),
    durationMs: nonNegativeNumberSchema,
    elapsedMs: nonNegativeNumberSchema,
    anchorEpochMs: z.null(),
  })
  .strict();

export const meetingTimerSchema = z.discriminatedUnion('phase', [
  idleTimerSchema,
  runningTimerSchema,
  pausedTimerSchema,
]);

export const meetingRevisionSchema = z
  .object({
    counter: nonNegativeIntegerSchema,
    sourceId: syncIdSchema,
  })
  .strict();

export const meetingEvidenceStateSchema = z
  .object({
    open: z.boolean(),
    index: nonNegativeIntegerSchema,
  })
  .strict();

export const meetingPresentationStateSchema = z
  .object({
    page: nonNegativeIntegerSchema,
    evidence: meetingEvidenceStateSchema,
    timer: meetingTimerSchema,
    revision: meetingRevisionSchema,
  })
  .strict();

export const meetingPresenceRoleSchema = z.enum(['shared', 'presenter']);

const presencePayloadSchema = z
  .object({
    role: meetingPresenceRoleSchema,
  })
  .strict();

const requestStatePayloadSchema = z.object({}).strict();

const statePayloadSchema = z
  .object({
    state: meetingPresentationStateSchema,
  })
  .strict();

const envelopeBaseShape = {
  version: z.literal(1),
  meetingId: syncIdSchema,
  senderId: syncIdSchema,
  sentAt: nonNegativeIntegerSchema,
};

const helloEnvelopeSchema = z
  .object({
    ...envelopeBaseShape,
    type: z.literal('hello'),
    payload: presencePayloadSchema,
  })
  .strict();

const heartbeatEnvelopeSchema = z
  .object({
    ...envelopeBaseShape,
    type: z.literal('heartbeat'),
    payload: presencePayloadSchema,
  })
  .strict();

const requestStateEnvelopeSchema = z
  .object({
    ...envelopeBaseShape,
    type: z.literal('request-state'),
    payload: requestStatePayloadSchema,
  })
  .strict();

const stateEnvelopeSchema = z
  .object({
    ...envelopeBaseShape,
    type: z.literal('state'),
    payload: statePayloadSchema,
  })
  .strict();

const goodbyeEnvelopeSchema = z
  .object({
    ...envelopeBaseShape,
    type: z.literal('goodbye'),
    payload: presencePayloadSchema,
  })
  .strict();

export const meetingSyncEnvelopeSchema = z.discriminatedUnion('type', [
  helloEnvelopeSchema,
  heartbeatEnvelopeSchema,
  requestStateEnvelopeSchema,
  stateEnvelopeSchema,
  goodbyeEnvelopeSchema,
]);

export const meetingPresentationLimitsSchema = z
  .object({
    totalPages: z.number().int().positive().max(MAX_SAFE_SYNC_NUMBER),
    evidenceCount: nonNegativeIntegerSchema,
  })
  .strict();

export const meetingMessageApplicationOptionsSchema = z
  .object({
    meetingId: syncIdSchema,
    senderId: syncIdSchema,
    totalPages: z.number().int().positive().max(MAX_SAFE_SYNC_NUMBER),
    evidenceCount: nonNegativeIntegerSchema,
  })
  .strict();

export type MeetingTimer = z.infer<typeof meetingTimerSchema>;
export type MeetingRevision = z.infer<typeof meetingRevisionSchema>;
export type MeetingEvidenceState = z.infer<typeof meetingEvidenceStateSchema>;
export type MeetingPresentationState = z.infer<typeof meetingPresentationStateSchema>;
export type MeetingPresenceRole = z.infer<typeof meetingPresenceRoleSchema>;
export type MeetingSyncEnvelope = z.infer<typeof meetingSyncEnvelopeSchema>;
export type MeetingPresentationLimits = z.infer<typeof meetingPresentationLimitsSchema>;
export type MeetingMessageApplicationOptions = z.infer<
  typeof meetingMessageApplicationOptionsSchema
>;

export type MeetingMessageApplicationResult =
  | { accepted: false; state: MeetingPresentationState }
  | { accepted: true; state: MeetingPresentationState };

function validarNumeroNaoNegativo(value: number, field: string): number {
  if (!Number.isFinite(value) || value < 0 || value > MAX_SAFE_SYNC_NUMBER) {
    throw new RangeError(
      `${field} deve ser um número finito entre zero e o maior inteiro seguro.`,
    );
  }

  return value;
}

function normalizarInteiro(value: number): number {
  if (!Number.isFinite(value)) {
    return 0;
  }

  return Math.trunc(value);
}

function limitar(value: number, minimum: number, maximum: number): number {
  return Math.max(minimum, Math.min(value, maximum));
}

function somarTempoSeguro(elapsedMs: number, deltaMs: number): number {
  return Math.min(MAX_SAFE_SYNC_NUMBER, elapsedMs + deltaMs);
}

export function criarTimer(totalMinutes: number): MeetingTimer {
  const minutes = validarNumeroNaoNegativo(totalMinutes, 'totalMinutes');
  const durationMs = validarNumeroNaoNegativo(minutes * 60_000, 'durationMs');

  return {
    phase: 'idle',
    durationMs,
    elapsedMs: 0,
    anchorEpochMs: null,
  };
}

export function iniciarTimer(timer: MeetingTimer, now: number): MeetingTimer {
  const anchorEpochMs = validarNumeroNaoNegativo(now, 'now');
  const validTimer = meetingTimerSchema.parse(timer);

  if (validTimer.phase === 'running') {
    return validTimer;
  }

  return {
    ...validTimer,
    phase: 'running',
    anchorEpochMs,
  };
}

export function calcularTempoDecorrido(timer: MeetingTimer, now: number): number {
  const currentEpochMs = validarNumeroNaoNegativo(now, 'now');
  const validTimer = meetingTimerSchema.parse(timer);

  if (validTimer.phase !== 'running') {
    return validTimer.elapsedMs;
  }

  return somarTempoSeguro(
    validTimer.elapsedMs,
    Math.max(0, currentEpochMs - validTimer.anchorEpochMs),
  );
}

export function pausarTimer(timer: MeetingTimer, now: number): MeetingTimer {
  const currentEpochMs = validarNumeroNaoNegativo(now, 'now');
  const validTimer = meetingTimerSchema.parse(timer);

  if (validTimer.phase !== 'running') {
    return validTimer;
  }

  return {
    phase: 'paused',
    durationMs: validTimer.durationMs,
    elapsedMs: somarTempoSeguro(
      validTimer.elapsedMs,
      Math.max(0, currentEpochMs - validTimer.anchorEpochMs),
    ),
    anchorEpochMs: null,
  };
}

export function zerarTimer(timer: MeetingTimer): MeetingTimer {
  const validTimer = meetingTimerSchema.parse(timer);

  return {
    phase: 'idle',
    durationMs: validTimer.durationMs,
    elapsedMs: 0,
    anchorEpochMs: null,
  };
}

export function criarEstadoApresentacao(
  sourceId: string,
  totalMinutes: number,
): MeetingPresentationState {
  const revision = meetingRevisionSchema.parse({ counter: 0, sourceId });

  return {
    page: 0,
    evidence: { open: false, index: 0 },
    timer: criarTimer(totalMinutes),
    revision,
  };
}

export function incrementarRevisao(
  revision: MeetingRevision,
  sourceId: string,
): MeetingRevision {
  const validRevision = meetingRevisionSchema.parse(revision);
  const validSourceId = syncIdSchema.parse(sourceId);

  if (validRevision.counter === MAX_SAFE_SYNC_NUMBER) {
    throw new RangeError('counter atingiu o maior inteiro seguro suportado.');
  }

  return {
    counter: validRevision.counter + 1,
    sourceId: validSourceId,
  };
}

export function incrementarRevisaoLocal(
  state: MeetingPresentationState,
  sourceId: string,
): MeetingPresentationState {
  meetingPresentationStateSchema.parse(state);

  return {
    ...state,
    revision: incrementarRevisao(state.revision, sourceId),
  };
}

export function compararRevisoes(
  left: MeetingRevision,
  right: MeetingRevision,
): -1 | 0 | 1 {
  const validLeft = meetingRevisionSchema.parse(left);
  const validRight = meetingRevisionSchema.parse(right);

  if (validLeft.counter !== validRight.counter) {
    return validLeft.counter > validRight.counter ? 1 : -1;
  }

  if (validLeft.sourceId === validRight.sourceId) {
    return 0;
  }

  return validLeft.sourceId > validRight.sourceId ? 1 : -1;
}

export function normalizarEstadoApresentacao(
  state: MeetingPresentationState,
  limits: MeetingPresentationLimits,
): MeetingPresentationState {
  const validLimits = meetingPresentationLimitsSchema.parse(limits);
  const page = limitar(normalizarInteiro(state.page), 0, validLimits.totalPages - 1);
  const evidenceIndex = limitar(
    normalizarInteiro(state.evidence.index),
    0,
    Math.max(validLimits.evidenceCount - 1, 0),
  );
  const isBoundaryPage = page === 0 || page === validLimits.totalPages - 1;
  const timer: MeetingTimer =
    state.timer.phase === 'running'
      ? {
          phase: 'running',
          durationMs: state.timer.durationMs,
          elapsedMs: state.timer.elapsedMs,
          anchorEpochMs: state.timer.anchorEpochMs,
        }
      : state.timer.phase === 'paused'
        ? {
            phase: 'paused',
            durationMs: state.timer.durationMs,
            elapsedMs: state.timer.elapsedMs,
            anchorEpochMs: null,
          }
        : {
            phase: 'idle',
            durationMs: state.timer.durationMs,
            elapsedMs: state.timer.elapsedMs,
            anchorEpochMs: null,
          };

  return {
    page,
    evidence: {
      open:
        validLimits.evidenceCount > 0 &&
        !isBoundaryPage &&
        state.evidence.open,
      index: evidenceIndex,
    },
    timer,
    revision: {
      counter: state.revision.counter,
      sourceId: state.revision.sourceId,
    },
  };
}

export function criarMensagem(message: unknown): MeetingSyncEnvelope {
  return meetingSyncEnvelopeSchema.parse(message);
}

export function aplicarMensagem(
  current: MeetingPresentationState,
  message: unknown,
  options: MeetingMessageApplicationOptions,
): MeetingMessageApplicationResult {
  meetingPresentationStateSchema.parse(current);
  const validOptions = meetingMessageApplicationOptionsSchema.parse(options);
  const result = meetingSyncEnvelopeSchema.safeParse(message);

  if (!result.success) {
    return { accepted: false, state: current };
  }

  const envelope = result.data;
  if (
    envelope.type !== 'state' ||
    envelope.meetingId !== validOptions.meetingId ||
    envelope.senderId === validOptions.senderId ||
    compararRevisoes(envelope.payload.state.revision, current.revision) <= 0
  ) {
    return { accepted: false, state: current };
  }

  return {
    accepted: true,
    state: normalizarEstadoApresentacao(envelope.payload.state, {
      totalPages: validOptions.totalPages,
      evidenceCount: validOptions.evidenceCount,
    }),
  };
}
