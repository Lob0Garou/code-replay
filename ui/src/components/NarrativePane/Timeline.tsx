import { useEffect, useMemo, useRef } from 'react';

import { useReplayStore } from '../../state/replayStore';
import { SessionStats } from './SessionStats';
import { StepCard } from './StepCard';

export function Timeline() {
  const sessao = useReplayStore((estado) => estado.sessao);
  const status = useReplayStore((estado) => estado.status);
  const passoAtual = useReplayStore((estado) => estado.passoAtual);
  const irPara = useReplayStore((estado) => estado.irPara);
  const fimRef = useRef<HTMLDivElement | null>(null);

  const passosVisiveis = useMemo(() => {
    if (!sessao) {
      return [];
    }

    if (status === 'finished') {
      return sessao.passos;
    }

    return sessao.passos.filter((passo) => passo.indice <= passoAtual);
  }, [passoAtual, sessao, status]);

  useEffect(() => {
    fimRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [passosVisiveis.length]);

  if (!sessao) {
    return null;
  }

  return (
    <aside className="flex h-full min-h-0 flex-col border-l border-white/10 bg-[#0a0f17]">
      <div className="border-b border-white/10 px-5 py-4">
        <p className="text-xs font-medium uppercase tracking-[0.14em] text-slate-500">
          Narrativa
        </p>
        <h2 className="mt-1 text-lg font-semibold text-white">Linha do tempo comentada</h2>
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto px-4 py-4">
        {status === 'finished' ? <SessionStats sessao={sessao} /> : null}

        <div className="space-y-3">
          {passosVisiveis.map((passo) => (
            <StepCard
              key={passo.id}
              passo={passo}
              atual={passo.indice === passoAtual}
              onSelecionar={() => irPara(passo.indice)}
            />
          ))}
        </div>
        <div ref={fimRef} className="h-1" />
      </div>
    </aside>
  );
}
