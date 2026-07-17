import {
  aplicarMensagem,
  criarEstadoApresentacao,
  criarMensagem,
  incrementarRevisaoLocal,
  meetingSyncEnvelopeSchema,
  normalizarEstadoApresentacao,
} from '../../../../src/meeting/presenter-sync.ts';

import type {
  MeetingPresenceRole,
  MeetingPresentationState,
  MeetingSyncEnvelope,
} from '../../../../src/meeting/presenter-sync.ts';

const HEARTBEAT_INTERVAL_MS = 2_000;
const PRESENCE_SWEEP_INTERVAL_MS = 1_000;
const PRESENCE_STALE_MS = 7_000;
const RESYNC_THROTTLE_MS = 750;

export type MeetingPresenterSyncStatus =
  | 'connected'
  | 'waiting'
  | 'unavailable';

export type MeetingPresenterSyncTransport = {
  postMessage: (message: unknown) => void;
  subscribe: (listener: (message: unknown) => void) => () => void;
  close: () => void;
};

export type MeetingPresenterSyncScheduler = {
  now: () => number;
  setInterval: (callback: () => void, delayMs: number) => unknown;
  clearInterval: (handle: unknown) => void;
  setTimeout: (callback: () => void, delayMs: number) => unknown;
  clearTimeout: (handle: unknown) => void;
};

export type MeetingStateUpdater = (
  current: MeetingPresentationState,
) => MeetingPresentationState;

type MeetingPresenterSyncControllerOptions = {
  role: MeetingPresenceRole;
  baseRef: string;
  headRef: string;
  senderId: string;
  totalMinutes: number;
  totalPages: number;
  evidenceCounts: readonly number[];
  initialState?: MeetingPresentationState;
  transport: MeetingPresenterSyncTransport | null;
  scheduler: MeetingPresenterSyncScheduler;
  onStateChange?: (state: MeetingPresentationState) => void;
  onStatusChange?: (status: MeetingPresenterSyncStatus) => void;
};

type RemotePeer = {
  role: MeetingPresenceRole;
  lastSeenAt: number;
};

export type MeetingPresenterSyncController = {
  start: () => void;
  dispose: () => void;
  getState: () => MeetingPresentationState;
  getStatus: () => MeetingPresenterSyncStatus;
  updateState: (updater: MeetingStateUpdater) => boolean;
  requestState: () => boolean;
};

export function normalizarEstadoMeetingPorPagina(
  state: MeetingPresentationState,
  totalPages: number,
  evidenceCounts: readonly number[],
): MeetingPresentationState {
  const maxEvidenceCount = Math.max(0, ...evidenceCounts);
  const pageNormalized = normalizarEstadoApresentacao(state, {
    totalPages,
    evidenceCount: maxEvidenceCount,
  });

  return normalizarEstadoApresentacao(pageNormalized, {
    totalPages,
    evidenceCount: evidenceCounts[pageNormalized.page] ?? 0,
  });
}

function estadosSemanticosIguais(
  left: MeetingPresentationState,
  right: MeetingPresentationState,
): boolean {
  return (
    left.page === right.page &&
    left.evidence.open === right.evidence.open &&
    left.evidence.index === right.evidence.index &&
    left.timer.phase === right.timer.phase &&
    left.timer.durationMs === right.timer.durationMs &&
    left.timer.elapsedMs === right.timer.elapsedMs &&
    left.timer.anchorEpochMs === right.timer.anchorEpochMs
  );
}

export function atualizarEstadoMeetingLocal(
  current: MeetingPresentationState,
  updater: MeetingStateUpdater,
  senderId: string,
  totalPages: number,
  evidenceCounts: readonly number[],
): { changed: boolean; state: MeetingPresentationState } {
  const normalized = normalizarEstadoMeetingPorPagina(
    updater(current),
    totalPages,
    evidenceCounts,
  );

  if (estadosSemanticosIguais(current, normalized)) {
    return { changed: false, state: current };
  }

  return {
    changed: true,
    state: incrementarRevisaoLocal(normalized, senderId),
  };
}

export function createMeetingPresenterSyncController({
  role,
  baseRef,
  headRef,
  senderId,
  totalMinutes,
  totalPages,
  evidenceCounts,
  initialState,
  transport,
  scheduler,
  onStateChange = () => undefined,
  onStatusChange = () => undefined,
}: MeetingPresenterSyncControllerOptions): MeetingPresenterSyncController {
  const meetingId = `${baseRef}:${headRef}`;
  const maxEvidenceCount = Math.max(0, ...evidenceCounts);
  const peers = new Map<string, RemotePeer>();
  let state = normalizarEstadoMeetingPorPagina(
    initialState ?? criarEstadoApresentacao(senderId, totalMinutes),
    totalPages,
    evidenceCounts,
  );
  let status: MeetingPresenterSyncStatus = transport ? 'waiting' : 'unavailable';
  let available = transport !== null;
  let started = false;
  let disposed = false;
  let counterpartSeen = false;
  let unsubscribe: (() => void) | null = null;
  let heartbeatTimer: unknown = null;
  let presenceTimer: unknown = null;
  let handshakeTimer: unknown = null;
  let statusNotificationTimer: unknown = null;
  let pendingRequestTimer: unknown = null;
  let lastRequestAt = Number.NEGATIVE_INFINITY;

  function setStatus(next: MeetingPresenterSyncStatus): void {
    if (status === next) {
      return;
    }

    status = next;
    onStatusChange(status);
  }

  function post(envelope: MeetingSyncEnvelope): boolean {
    if (!transport || !available || disposed) {
      return false;
    }

    try {
      transport.postMessage(envelope);
      return true;
    } catch {
      available = false;
      setStatus('unavailable');
      return false;
    }
  }

  function presenceEnvelope(
    type: 'hello' | 'heartbeat' | 'goodbye',
  ): MeetingSyncEnvelope {
    return criarMensagem({
      version: 1,
      type,
      meetingId,
      senderId,
      sentAt: scheduler.now(),
      payload: { role },
    });
  }

  function sendSnapshot(): boolean {
    return post(
      criarMensagem({
        version: 1,
        type: 'state',
        meetingId,
        senderId,
        sentAt: scheduler.now(),
        payload: { state },
      }),
    );
  }

  function dispatchStateRequest(): boolean {
    if (!available) {
      return false;
    }

    lastRequestAt = scheduler.now();

    return post(
      criarMensagem({
        version: 1,
        type: 'request-state',
        meetingId,
        senderId,
        sentAt: lastRequestAt,
        payload: {},
      }),
    );
  }

  function requestState(): boolean {
    if (!transport || !available || disposed) {
      return false;
    }

    const waitMs = lastRequestAt + RESYNC_THROTTLE_MS - scheduler.now();

    if (waitMs <= 0) {
      if (pendingRequestTimer !== null) {
        scheduler.clearTimeout(pendingRequestTimer);
        pendingRequestTimer = null;
      }

      return dispatchStateRequest();
    }

    if (pendingRequestTimer === null) {
      pendingRequestTimer = scheduler.setTimeout(() => {
        pendingRequestTimer = null;
        dispatchStateRequest();
      }, waitMs);
    }

    return false;
  }

  function hasCounterpart(at = scheduler.now()): boolean {
    return [...peers.values()].some(
      (peer) => peer.role !== role && at - peer.lastSeenAt <= PRESENCE_STALE_MS,
    );
  }

  function refreshPresenceStatus(): void {
    if (!available) {
      setStatus('unavailable');
      return;
    }

    setStatus(hasCounterpart() ? 'connected' : 'waiting');
  }

  function receivePresence(
    envelope: Extract<MeetingSyncEnvelope, { type: 'hello' | 'heartbeat' }>,
  ): void {
    const receivedAt = scheduler.now();
    const hadCounterpart = hasCounterpart(receivedAt);
    const isCounterpart = envelope.payload.role !== role;

    peers.set(envelope.senderId, {
      role: envelope.payload.role,
      lastSeenAt: receivedAt,
    });
    refreshPresenceStatus();

    if (envelope.type === 'hello') {
      post(presenceEnvelope('heartbeat'));
      sendSnapshot();
    }

    if (!isCounterpart) {
      return;
    }

    const reappeared = counterpartSeen && !hadCounterpart;
    counterpartSeen = true;

    if (reappeared) {
      requestState();
    }
  }

  function receive(message: unknown): void {
    const parsed = meetingSyncEnvelopeSchema.safeParse(message);

    if (!parsed.success) {
      return;
    }

    const envelope = parsed.data;

    if (envelope.meetingId !== meetingId || envelope.senderId === senderId) {
      return;
    }

    if (envelope.type === 'hello' || envelope.type === 'heartbeat') {
      receivePresence(envelope);
      return;
    }

    if (envelope.type === 'goodbye') {
      peers.delete(envelope.senderId);
      refreshPresenceStatus();
      return;
    }

    if (envelope.type === 'request-state') {
      sendSnapshot();
      return;
    }

    const peer = peers.get(envelope.senderId);

    if (peer) {
      peers.set(envelope.senderId, {
        ...peer,
        lastSeenAt: scheduler.now(),
      });
    }

    const result = aplicarMensagem(state, envelope, {
      meetingId,
      senderId,
      totalPages,
      evidenceCount: maxEvidenceCount,
    });

    if (!result.accepted) {
      return;
    }

    state = normalizarEstadoMeetingPorPagina(
      result.state,
      totalPages,
      evidenceCounts,
    );
    onStateChange(state);
  }

  function sweepPresence(): void {
    const now = scheduler.now();

    for (const [peerId, peer] of peers) {
      if (now - peer.lastSeenAt > PRESENCE_STALE_MS) {
        peers.delete(peerId);
      }
    }

    refreshPresenceStatus();
  }

  function start(): void {
    if (started || disposed) {
      return;
    }

    started = true;
    statusNotificationTimer = scheduler.setTimeout(() => {
      statusNotificationTimer = null;
      onStatusChange(status);
    }, 0);

    if (!transport) {
      return;
    }

    unsubscribe = transport.subscribe(receive);
    handshakeTimer = scheduler.setTimeout(() => {
      handshakeTimer = null;
      post(presenceEnvelope('hello'));
      requestState();
    }, 0);
    heartbeatTimer = scheduler.setInterval(() => {
      post(presenceEnvelope('heartbeat'));
    }, HEARTBEAT_INTERVAL_MS);
    presenceTimer = scheduler.setInterval(sweepPresence, PRESENCE_SWEEP_INTERVAL_MS);
  }

  function updateState(updater: MeetingStateUpdater): boolean {
    const result = atualizarEstadoMeetingLocal(
      state,
      updater,
      senderId,
      totalPages,
      evidenceCounts,
    );

    if (!result.changed) {
      return false;
    }

    state = result.state;
    onStateChange(state);
    sendSnapshot();
    return true;
  }

  function clearTimer(
    handle: unknown,
    clear: (timer: unknown) => void,
  ): null {
    if (handle !== null) {
      clear(handle);
    }

    return null;
  }

  function dispose(): void {
    if (disposed) {
      return;
    }

    if (available) {
      post(presenceEnvelope('goodbye'));
    }

    disposed = true;
    handshakeTimer = clearTimer(handshakeTimer, scheduler.clearTimeout);
    statusNotificationTimer = clearTimer(
      statusNotificationTimer,
      scheduler.clearTimeout,
    );
    pendingRequestTimer = clearTimer(pendingRequestTimer, scheduler.clearTimeout);
    heartbeatTimer = clearTimer(heartbeatTimer, scheduler.clearInterval);
    presenceTimer = clearTimer(presenceTimer, scheduler.clearInterval);
    unsubscribe?.();
    unsubscribe = null;
    transport?.close();
    available = false;
    peers.clear();
  }

  return {
    start,
    dispose,
    getState: () => state,
    getStatus: () => status,
    updateState,
    requestState,
  };
}
