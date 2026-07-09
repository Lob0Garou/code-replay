import { ListTree, RotateCcw, SkipBack, SkipForward } from 'lucide-react';

import { useReplayStore } from '../../state/replayStore';

import type { ReplayStatus } from '../../state/replayStore';

type ManualReviewControlsProps = {
  onAbrirTimeline: () => void;
};

const statusTexto: Record<ReplayStatus, string> = {
  idle: 'aguardando',
  playing: 'reproduzindo',
  paused: 'pausado',
  finished: 'finalizado',
};

export function ManualReviewControls({ onAbrirTimeline }: ManualReviewControlsProps) {
  const sessao = useReplayStore((estado) => estado.sessao);
  const status = useReplayStore((estado) => estado.status);
  const passoAtual = useReplayStore((estado) => estado.passoAtual);
  const prev = useReplayStore((estado) => estado.prev);
  const next = useReplayStore((estado) => estado.next);
  const reiniciar = useReplayStore((estado) => estado.reiniciar);

  const total = sessao?.passos.length ?? 0;
  const progresso = total > 0 ? ((passoAtual + 1) / total) * 100 : 0;
  const desabilitado = !sessao || total === 0;
  const noUltimo = total > 0 && passoAtual >= total - 1;

  return (
    <footer className="border-t border-white/10 bg-[#0a0f17]/95 px-4 py-3">
      <div className="flex flex-wrap items-center gap-3">
        <button
          type="button"
          onClick={prev}
          disabled={desabilitado || passoAtual === 0}
          className="controle-secundario whitespace-nowrap"
          title="Commit anterior"
          aria-label="Commit anterior"
        >
          <SkipBack className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>Anterior</span>
        </button>

        <button
          type="button"
          onClick={next}
          disabled={desabilitado || status === 'finished'}
          className="controle-primario whitespace-nowrap"
          title={noUltimo ? 'Finalizar review' : 'Próximo commit'}
          aria-label={noUltimo ? 'Finalizar review' : 'Próximo commit'}
        >
          <SkipForward className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{noUltimo ? 'Finalizar review' : 'Próximo commit'}</span>
        </button>

        <button
          type="button"
          onClick={onAbrirTimeline}
          disabled={desabilitado}
          className="controle-secundario whitespace-nowrap"
          title="Ver timeline"
          aria-label="Ver timeline"
        >
          <ListTree className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>Ver timeline</span>
        </button>

        <button
          type="button"
          onClick={reiniciar}
          disabled={desabilitado}
          className="controle-secundario whitespace-nowrap"
          title="Reiniciar review"
          aria-label="Reiniciar review"
        >
          <RotateCcw className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>Reiniciar</span>
        </button>

        <div className="min-w-[12rem] flex-1">
          <div className="flex items-center justify-between gap-3 text-xs text-slate-400">
            <span className="whitespace-nowrap">
              commit {total > 0 ? passoAtual + 1 : 0} de {total}
            </span>
            <span className="whitespace-nowrap">{statusTexto[status]}</span>
          </div>
          <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-white/[0.07]">
            <div
              className="h-full rounded-full bg-cyan-300 transition-[width] duration-300"
              style={{ width: `${progresso}%` }}
            />
          </div>
        </div>
      </div>
    </footer>
  );
}
