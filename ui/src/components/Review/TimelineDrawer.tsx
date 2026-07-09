import { X } from 'lucide-react';

import { SessionStats } from '../NarrativePane/SessionStats';
import { StepCard } from '../NarrativePane/StepCard';
import { useReplayStore } from '../../state/replayStore';

type TimelineDrawerProps = {
  aberto: boolean;
  onFechar: () => void;
};

export function TimelineDrawer({ aberto, onFechar }: TimelineDrawerProps) {
  const sessao = useReplayStore((estado) => estado.sessao);
  const passoAtual = useReplayStore((estado) => estado.passoAtual);
  const irPara = useReplayStore((estado) => estado.irPara);

  if (!sessao || !aberto) {
    return null;
  }

  function selecionarPasso(indice: number) {
    irPara(indice);

    if (window.matchMedia('(max-width: 1023px)').matches) {
      onFechar();
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      <button
        type="button"
        className="absolute inset-0 cursor-default bg-black/60"
        aria-label="Fechar timeline"
        onClick={onFechar}
      />

      <aside className="relative flex h-full w-full max-w-[34rem] flex-col border-l border-white/10 bg-[#0a0f17] shadow-2xl shadow-black/40">
        <header className="flex items-start justify-between gap-4 border-b border-white/10 px-5 py-4">
          <div>
            <p className="text-xs font-medium uppercase tracking-[0.14em] text-slate-500">
              Timeline
            </p>
            <h2 className="mt-1 text-lg font-semibold text-white">Lista completa</h2>
          </div>

          <button
            type="button"
            className="controle-icone"
            aria-label="Fechar timeline"
            onClick={onFechar}
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </header>

        <div className="min-h-0 flex-1 overflow-y-auto px-4 py-4">
          <SessionStats sessao={sessao} />

          <div className="space-y-3">
            {sessao.passos.map((passo) => (
              <StepCard
                key={passo.id}
                passo={passo}
                atual={passo.indice === passoAtual}
                onSelecionar={() => selecionarPasso(passo.indice)}
              />
            ))}
          </div>
        </div>
      </aside>
    </div>
  );
}
