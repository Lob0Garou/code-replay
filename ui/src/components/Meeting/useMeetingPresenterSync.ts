import { useCallback, useEffect, useRef, useState } from 'react';

import {
  MEETING_CHANNEL,
  criarEstadoApresentacao,
} from '../../../../src/meeting/presenter-sync.ts';
import {
  atualizarEstadoMeetingLocal,
  createMeetingPresenterSyncController,
  normalizarEstadoMeetingPorPagina,
} from './meetingPresenterSyncController';

import type {
  MeetingPresenceRole,
  MeetingPresentationState,
} from '../../../../src/meeting/presenter-sync.ts';
import type {
  MeetingPresenterSyncController,
  MeetingPresenterSyncScheduler,
  MeetingPresenterSyncStatus,
  MeetingPresenterSyncTransport,
  MeetingStateUpdater,
} from './meetingPresenterSyncController';

export type { MeetingPresenterSyncStatus };

type MeetingPresenterSyncOptions = {
  role: MeetingPresenceRole;
  baseRef: string;
  headRef: string;
  totalMinutes: number;
  totalPages: number;
  evidenceCounts: readonly number[];
};

const browserScheduler: MeetingPresenterSyncScheduler = {
  now: () => Date.now(),
  setInterval: (callback, delayMs) => window.setInterval(callback, delayMs),
  clearInterval: (handle) => window.clearInterval(handle as number),
  setTimeout: (callback, delayMs) => window.setTimeout(callback, delayMs),
  clearTimeout: (handle) => window.clearTimeout(handle as number),
};

function criarTransporteBroadcast(
  channel: BroadcastChannel,
): MeetingPresenterSyncTransport {
  return {
    postMessage: (message) => {
      channel.postMessage(message);
    },
    subscribe: (listener) => {
      function receive(event: MessageEvent<unknown>) {
        listener(event.data);
      }

      channel.addEventListener('message', receive);

      return () => {
        channel.removeEventListener('message', receive);
      };
    },
    close: () => {
      channel.close();
    },
  };
}

export function useMeetingPresenterSync({
  role,
  baseRef,
  headRef,
  totalMinutes,
  totalPages,
  evidenceCounts,
}: MeetingPresenterSyncOptions) {
  const [senderId] = useState(() => crypto.randomUUID());
  const [state, setState] = useState<MeetingPresentationState>(() =>
    normalizarEstadoMeetingPorPagina(
      criarEstadoApresentacao(senderId, totalMinutes),
      totalPages,
      evidenceCounts,
    ),
  );
  const [status, setStatus] = useState<MeetingPresenterSyncStatus>(() =>
    typeof BroadcastChannel === 'undefined' ? 'unavailable' : 'waiting',
  );
  const stateRef = useRef(state);
  const controllerRef = useRef<MeetingPresenterSyncController | null>(null);

  const updateState = useCallback(
    (updater: MeetingStateUpdater) => {
      const controller = controllerRef.current;

      if (controller) {
        controller.updateState(updater);
        return;
      }

      const result = atualizarEstadoMeetingLocal(
        stateRef.current,
        updater,
        senderId,
        totalPages,
        evidenceCounts,
      );

      if (!result.changed) {
        return;
      }

      stateRef.current = result.state;
      setState(result.state);
    },
    [evidenceCounts, senderId, totalPages],
  );

  useEffect(() => {
    let channel: BroadcastChannel | null = null;

    if (typeof BroadcastChannel !== 'undefined') {
      try {
        channel = new BroadcastChannel(MEETING_CHANNEL);
      } catch {
        channel = null;
      }
    }

    const controller = createMeetingPresenterSyncController({
      role,
      baseRef,
      headRef,
      senderId,
      totalMinutes,
      totalPages,
      evidenceCounts,
      initialState: stateRef.current,
      transport: channel ? criarTransporteBroadcast(channel) : null,
      scheduler: browserScheduler,
      onStateChange: (next) => {
        stateRef.current = next;
        setState(next);
      },
      onStatusChange: setStatus,
    });

    controllerRef.current = controller;
    controller.start();

    function requestState() {
      controller.requestState();
    }

    function requestStateWhenVisible() {
      if (document.visibilityState === 'visible') {
        controller.requestState();
      }
    }

    window.addEventListener('pageshow', requestState);
    document.addEventListener('visibilitychange', requestStateWhenVisible);

    return () => {
      window.removeEventListener('pageshow', requestState);
      document.removeEventListener('visibilitychange', requestStateWhenVisible);
      controller.dispose();

      if (controllerRef.current === controller) {
        controllerRef.current = null;
      }
    };
  }, [
    baseRef,
    evidenceCounts,
    headRef,
    role,
    senderId,
    totalMinutes,
    totalPages,
  ]);

  return { state, status, updateState };
}
