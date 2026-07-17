import assert from 'node:assert/strict';
import { test } from 'node:test';

import type {
  MeetingPresentationState,
  MeetingPresenceRole,
} from '../meeting/presenter-sync.ts';

const controllerModuleUrl = new URL(
  '../../ui/src/components/Meeting/meetingPresenterSyncController.ts',
  import.meta.url,
);

type TimerTask = {
  id: number;
  kind: 'interval' | 'timeout';
  dueAt: number;
  intervalMs: number;
  callback: () => void;
};

type FakeSchedulerApi = {
  now: () => number;
  setInterval: (callback: () => void, delayMs: number) => unknown;
  clearInterval: (handle: unknown) => void;
  setTimeout: (callback: () => void, delayMs: number) => unknown;
  clearTimeout: (handle: unknown) => void;
};

class FakeScheduler {
  nowMs = 1_000;
  clearedIntervals = 0;
  clearedTimeouts = 0;
  private nextId = 1;
  private readonly tasks = new Map<number, TimerTask>();

  readonly api: FakeSchedulerApi = {
    now: () => this.nowMs,
    setInterval: (callback, delayMs) => this.schedule('interval', callback, delayMs),
    clearInterval: (handle) => this.clear(handle, 'interval'),
    setTimeout: (callback, delayMs) => this.schedule('timeout', callback, delayMs),
    clearTimeout: (handle) => this.clear(handle, 'timeout'),
  };

  get activeIntervals(): number {
    return [...this.tasks.values()].filter((task) => task.kind === 'interval').length;
  }

  jumpWithoutRunning(deltaMs: number): void {
    this.nowMs += deltaMs;
  }

  advanceBy(deltaMs: number): void {
    const target = this.nowMs + deltaMs;

    while (true) {
      const next = [...this.tasks.values()]
        .filter((task) => task.dueAt <= target)
        .sort((left, right) => left.dueAt - right.dueAt || left.id - right.id)[0];

      if (!next) {
        break;
      }

      this.nowMs = next.dueAt;

      if (next.kind === 'timeout') {
        this.tasks.delete(next.id);
      } else {
        next.dueAt += next.intervalMs;
      }

      next.callback();
    }

    this.nowMs = target;
  }

  private schedule(
    kind: TimerTask['kind'],
    callback: () => void,
    delayMs: number,
  ): number {
    const id = this.nextId;
    this.nextId += 1;
    this.tasks.set(id, {
      id,
      kind,
      dueAt: this.nowMs + delayMs,
      intervalMs: delayMs,
      callback,
    });
    return id;
  }

  private clear(handle: unknown, kind: TimerTask['kind']): void {
    const id = typeof handle === 'number' ? handle : -1;
    const task = this.tasks.get(id);

    if (!task || task.kind !== kind) {
      return;
    }

    this.tasks.delete(id);

    if (kind === 'interval') {
      this.clearedIntervals += 1;
    } else {
      this.clearedTimeouts += 1;
    }
  }
}

type FakeTransport = {
  postMessage: (message: unknown) => void;
  subscribe: (listener: (message: unknown) => void) => () => void;
  close: () => void;
};

type LoggedMessage = {
  senderId: string;
  type: string;
  message: unknown;
};

class FakeHubEndpoint implements FakeTransport {
  closed = false;
  muted = false;
  listener: ((message: unknown) => void) | null = null;
  readonly senderId: string;
  private readonly hub: FakeHub;

  constructor(hub: FakeHub, senderId: string) {
    this.hub = hub;
    this.senderId = senderId;
  }

  postMessage(message: unknown): void {
    if (this.closed) {
      throw new Error('transporte fechado');
    }

    if (!this.muted) {
      this.hub.deliver(this, message);
    }
  }

  subscribe(listener: (message: unknown) => void): () => void {
    this.listener = listener;

    return () => {
      if (this.listener === listener) {
        this.listener = null;
      }
    };
  }

  close(): void {
    this.closed = true;
    this.listener = null;
  }
}

class FakeHub {
  readonly endpoints: FakeHubEndpoint[] = [];
  readonly messages: LoggedMessage[] = [];

  create(senderId: string): FakeHubEndpoint {
    const endpoint = new FakeHubEndpoint(this, senderId);
    this.endpoints.push(endpoint);
    return endpoint;
  }

  clearMessages(): void {
    this.messages.length = 0;
  }

  deliver(source: FakeHubEndpoint, message: unknown): void {
    const envelope = message as { type?: unknown };
    this.messages.push({
      senderId: source.senderId,
      type: typeof envelope.type === 'string' ? envelope.type : 'invalid',
      message,
    });

    for (const endpoint of this.endpoints) {
      if (
        endpoint !== source &&
        !endpoint.closed &&
        !endpoint.muted &&
        endpoint.listener
      ) {
        endpoint.listener(message);
      }
    }
  }
}

type Controller = {
  start: () => void;
  dispose: () => void;
  getState: () => MeetingPresentationState;
  getStatus: () => 'connected' | 'waiting' | 'unavailable';
  updateState: (
    updater: (current: MeetingPresentationState) => MeetingPresentationState,
  ) => boolean;
  requestState: () => boolean;
};

type ControllerOptions = {
  role: MeetingPresenceRole;
  baseRef: string;
  headRef: string;
  senderId: string;
  totalMinutes: number;
  totalPages: number;
  evidenceCounts: readonly number[];
  initialState?: MeetingPresentationState;
  transport: FakeTransport | null;
  scheduler: FakeSchedulerApi;
  onStateChange?: (state: MeetingPresentationState) => void;
  onStatusChange?: (status: Controller['getStatus'] extends () => infer T ? T : never) => void;
};

type ControllerModule = {
  createMeetingPresenterSyncController: (options: ControllerOptions) => Controller;
};

async function importarController(): Promise<ControllerModule> {
  return (await import(controllerModuleUrl.href)) as ControllerModule;
}

function options(
  role: MeetingPresenceRole,
  senderId: string,
  transport: FakeTransport | null,
  scheduler: FakeScheduler,
): ControllerOptions {
  return {
    role,
    baseRef: 'b'.repeat(40),
    headRef: 'a'.repeat(40),
    senderId,
    totalMinutes: 30,
    totalPages: 3,
    evidenceCounts: [0, 2, 0],
    transport,
    scheduler: scheduler.api,
  };
}

async function criarPar() {
  const { createMeetingPresenterSyncController } = await importarController();
  const scheduler = new FakeScheduler();
  const hub = new FakeHub();
  const sharedTransport = hub.create('shared-1');
  const presenterTransport = hub.create('presenter-1');
  const shared = createMeetingPresenterSyncController(
    options('shared', 'shared-1', sharedTransport, scheduler),
  );
  const presenter = createMeetingPresenterSyncController(
    options('presenter', 'presenter-1', presenterTransport, scheduler),
  );

  shared.start();
  scheduler.advanceBy(0);
  shared.updateState((current) => ({ ...current, page: 1 }));
  presenter.start();
  scheduler.advanceBy(0);

  return {
    scheduler,
    hub,
    sharedTransport,
    presenterTransport,
    shared,
    presenter,
  };
}

test('duas instâncias fazem handshake, pedem snapshot e entram conectadas', async () => {
  const pair = await criarPar();

  assert.equal(pair.shared.getStatus(), 'connected');
  assert.equal(pair.presenter.getStatus(), 'connected');
  assert.equal(pair.presenter.getState().page, 1);
  assert.ok(pair.hub.messages.some((message) => message.type === 'hello'));
  assert.ok(pair.hub.messages.some((message) => message.type === 'request-state'));
  assert.ok(pair.hub.messages.some((message) => message.type === 'state'));

  pair.shared.dispose();
  pair.presenter.dispose();
});

test('estado remoto é aplicado sem eco e update local no-op não publica nem revisa', async () => {
  const pair = await criarPar();
  pair.hub.clearMessages();

  const changed = pair.shared.updateState((current) => ({
    ...current,
    page: 2,
  }));

  assert.equal(changed, true);
  assert.equal(pair.presenter.getState().page, 2);
  assert.deepEqual(
    pair.hub.messages.map(({ senderId, type }) => ({ senderId, type })),
    [{ senderId: 'shared-1', type: 'state' }],
  );

  const beforeNoop = pair.shared.getState();
  const messageCount = pair.hub.messages.length;
  const noop = pair.shared.updateState((current) => ({
    ...current,
    page: current.page,
    evidence: { ...current.evidence },
    timer: { ...current.timer },
  }));

  assert.equal(noop, false);
  assert.equal(pair.shared.getState().revision.counter, beforeNoop.revision.counter);
  assert.equal(pair.hub.messages.length, messageCount);

  pair.shared.dispose();
  pair.presenter.dispose();
});

test('evidência sincronizada é limitada por página e fecha nas páginas de borda', async () => {
  const pair = await criarPar();
  pair.hub.clearMessages();

  pair.shared.updateState((current) => ({
    ...current,
    page: 1,
    evidence: { open: true, index: 99 },
  }));

  assert.deepEqual(pair.shared.getState().evidence, { open: true, index: 1 });
  assert.deepEqual(pair.presenter.getState().evidence, { open: true, index: 1 });

  pair.shared.updateState((current) => ({
    ...current,
    page: 0,
    evidence: { open: true, index: 1 },
  }));

  assert.deepEqual(pair.shared.getState().evidence, { open: false, index: 0 });
  assert.deepEqual(pair.presenter.getState().evidence, { open: false, index: 0 });

  pair.shared.dispose();
  pair.presenter.dispose();
});

test('cleanup envia goodbye, limpa timers, remove listener e fecha transporte', async () => {
  const pair = await criarPar();
  assert.equal(pair.scheduler.activeIntervals, 4);
  pair.hub.clearMessages();

  pair.shared.dispose();

  assert.equal(pair.sharedTransport.closed, true);
  assert.equal(pair.sharedTransport.listener, null);
  assert.equal(pair.scheduler.clearedIntervals, 2);
  assert.equal(pair.presenter.getStatus(), 'waiting');
  assert.deepEqual(
    pair.hub.messages.map(({ senderId, type }) => ({ senderId, type })),
    [{ senderId: 'shared-1', type: 'goodbye' }],
  );

  pair.presenter.dispose();
  assert.equal(pair.presenterTransport.closed, true);
  assert.equal(pair.scheduler.activeIntervals, 0);
});

test('fallback sem transporte mantém atualização local e status indisponível', async () => {
  const { createMeetingPresenterSyncController } = await importarController();
  const scheduler = new FakeScheduler();
  const controller = createMeetingPresenterSyncController(
    options('shared', 'shared-local', null, scheduler),
  );

  controller.start();
  scheduler.advanceBy(0);
  const changed = controller.updateState((current) => ({ ...current, page: 1 }));

  assert.equal(controller.getStatus(), 'unavailable');
  assert.equal(changed, true);
  assert.equal(controller.getState().page, 1);
  assert.equal(controller.getState().revision.counter, 1);
  assert.equal(scheduler.activeIntervals, 0);

  controller.dispose();
});

test('peer reaparecido após stale solicita snapshot e pedidos de lifecycle são limitados', async () => {
  const pair = await criarPar();
  pair.presenterTransport.muted = true;
  pair.scheduler.advanceBy(8_000);

  assert.equal(pair.shared.getStatus(), 'waiting');

  pair.hub.clearMessages();
  pair.presenterTransport.muted = false;
  pair.scheduler.advanceBy(2_000);

  assert.equal(pair.shared.getStatus(), 'connected');
  assert.ok(
    pair.hub.messages.some(
      (message) => message.senderId === 'shared-1' && message.type === 'request-state',
    ),
  );

  pair.hub.clearMessages();
  pair.scheduler.advanceBy(1_000);
  pair.shared.requestState();
  pair.shared.requestState();
  pair.shared.requestState();

  assert.equal(
    pair.hub.messages.filter(
      (message) => message.senderId === 'shared-1' && message.type === 'request-state',
    ).length,
    1,
  );

  pair.scheduler.advanceBy(749);
  assert.equal(
    pair.hub.messages.filter(
      (message) => message.senderId === 'shared-1' && message.type === 'request-state',
    ).length,
    1,
  );

  pair.scheduler.advanceBy(1);
  assert.equal(
    pair.hub.messages.filter(
      (message) => message.senderId === 'shared-1' && message.type === 'request-state',
    ).length,
    2,
  );

  pair.shared.dispose();
  pair.presenter.dispose();
});

test('peer stale que reaparece antes do sweep também força ressincronização', async () => {
  const pair = await criarPar();
  pair.scheduler.jumpWithoutRunning(8_000);
  pair.hub.clearMessages();

  pair.presenterTransport.postMessage({
    version: 1,
    type: 'heartbeat',
    meetingId: `${'b'.repeat(40)}:${'a'.repeat(40)}`,
    senderId: 'presenter-1',
    sentAt: pair.scheduler.nowMs,
    payload: { role: 'presenter' },
  });

  assert.ok(
    pair.hub.messages.some(
      (message) => message.senderId === 'shared-1' && message.type === 'request-state',
    ),
  );

  pair.shared.dispose();
  pair.presenter.dispose();
});

test('pedido pendente não duplica ressincronização após retomada da aba', async () => {
  const pair = await criarPar();
  pair.hub.clearMessages();

  pair.shared.requestState();
  pair.scheduler.jumpWithoutRunning(1_000);
  pair.shared.requestState();
  pair.scheduler.advanceBy(0);

  assert.equal(
    pair.hub.messages.filter(
      (message) => message.senderId === 'shared-1' && message.type === 'request-state',
    ).length,
    1,
  );

  pair.shared.dispose();
  pair.presenter.dispose();
});
