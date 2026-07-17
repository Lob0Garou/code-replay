import { useEffect, useState } from 'react';

import { calcularTempoDecorrido } from '../../../../src/meeting/presenter-sync.ts';

import type { MeetingTimer } from '../../../../src/meeting/presenter-sync.ts';

type MeetingPresenterTimerProps = {
  timer: MeetingTimer;
  onStart: () => void;
  onPause: () => void;
  onReset: () => void;
};

function formatarDuracao(durationMs: number): string {
  const totalSeconds = Math.floor(durationMs / 1_000);
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;

  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
}

const timerPhaseLabel: Record<MeetingTimer['phase'], string> = {
  idle: 'Não iniciado',
  running: 'Em andamento',
  paused: 'Pausado',
};

export function MeetingPresenterTimer({
  timer,
  onStart,
  onPause,
  onReset,
}: MeetingPresenterTimerProps) {
  const [now, setNow] = useState(timer.anchorEpochMs ?? 0);

  useEffect(() => {
    if (timer.phase !== 'running') {
      return;
    }

    const repaintTimer = window.setInterval(() => {
      setNow(Date.now());
    }, 500);

    return () => {
      window.clearInterval(repaintTimer);
    };
  }, [timer.phase]);

  const elapsedMs = calcularTempoDecorrido(timer, now);
  const exceeded = elapsedMs > timer.durationMs;

  return (
    <section className="rounded-xl border border-cyan-300/20 bg-cyan-300/[0.045] p-4">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-cyan-300">
            Cronômetro
          </p>
          <p
            className={`mt-2 font-mono text-4xl font-semibold tabular-nums ${
              exceeded ? 'text-amber-200' : 'text-white'
            }`}
            aria-live="off"
          >
            {formatarDuracao(elapsedMs)}
          </p>
          <p className="mt-1 text-xs text-slate-400">
            Planejado: {formatarDuracao(timer.durationMs)} · {timerPhaseLabel[timer.phase]}
          </p>
          {exceeded ? (
            <p className="mt-2 text-sm font-semibold text-amber-200" role="status">
              Tempo excedido
            </p>
          ) : null}
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={onStart}
            disabled={timer.phase === 'running'}
            className="controle-primario"
          >
            {timer.phase === 'paused' ? 'Retomar' : 'Iniciar'}
          </button>
          <button
            type="button"
            onClick={onPause}
            disabled={timer.phase !== 'running'}
            className="controle-secundario"
          >
            Pausar
          </button>
          <button type="button" onClick={onReset} className="controle-secundario">
            Zerar
          </button>
        </div>
      </div>
    </section>
  );
}
