import { Pause, Play, RotateCcw, SkipBack, SkipForward } from 'lucide-react';

import { useReplayStore } from '../state/replayStore';

import type { VelocidadeReplay } from '../state/replayStore';

const velocidades: VelocidadeReplay[] = [0.5, 1, 2];

const statusTexto = {
  idle: 'aguardando',
  playing: 'reproduzindo',
  paused: 'pausado',
  finished: 'finalizado',
};

export function PlaybackControls() {
  const sessao = useReplayStore((estado) => estado.sessao);
  const status = useReplayStore((estado) => estado.status);
  const passoAtual = useReplayStore((estado) => estado.passoAtual);
  const velocidade = useReplayStore((estado) => estado.velocidade);
  const play = useReplayStore((estado) => estado.play);
  const pause = useReplayStore((estado) => estado.pause);
  const prev = useReplayStore((estado) => estado.prev);
  const next = useReplayStore((estado) => estado.next);
  const reiniciar = useReplayStore((estado) => estado.reiniciar);
  const setVelocidade = useReplayStore((estado) => estado.setVelocidade);

  const total = sessao?.passos.length ?? 0;
  const progresso = total > 0 ? ((passoAtual + 1) / total) * 100 : 0;
  const tocando = status === 'playing';
  const desabilitado = !sessao || total === 0;

  return (
    <footer className="border-t border-white/10 bg-[#0a0f17]/95 px-4 py-3">
      <div className="flex flex-wrap items-center gap-3">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={prev}
            disabled={desabilitado || passoAtual === 0}
            className="controle-icone"
            title="Passo anterior"
            aria-label="Passo anterior"
          >
            <SkipBack className="h-4 w-4" />
          </button>

          <button
            type="button"
            onClick={tocando ? pause : play}
            disabled={desabilitado || status === 'finished'}
            className="controle-primario"
            title={tocando ? 'Pausar replay' : 'Reproduzir replay'}
            aria-label={tocando ? 'Pausar replay' : 'Reproduzir replay'}
          >
            {tocando ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
            <span className="hidden sm:inline">{tocando ? 'Pausar' : 'Reproduzir'}</span>
          </button>

          <button
            type="button"
            onClick={next}
            disabled={desabilitado || status === 'finished'}
            className="controle-icone"
            title="Próximo passo"
            aria-label="Próximo passo"
          >
            <SkipForward className="h-4 w-4" />
          </button>
        </div>

        <div className="flex items-center gap-1 rounded-md border border-white/10 bg-white/[0.035] p-1">
          {velocidades.map((opcao) => (
            <button
              key={opcao}
              type="button"
              onClick={() => setVelocidade(opcao)}
              className={`rounded px-2.5 py-1 text-xs font-medium transition ${
                velocidade === opcao
                  ? 'bg-cyan-300 text-slate-950'
                  : 'text-slate-400 hover:bg-white/[0.06] hover:text-white'
              }`}
              aria-pressed={velocidade === opcao}
            >
              {opcao}x
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={reiniciar}
          disabled={desabilitado}
          className="controle-secundario"
          title="Reiniciar replay"
          aria-label="Reiniciar replay"
        >
          <RotateCcw className="h-4 w-4" />
          <span>Reiniciar</span>
        </button>

        <div className="min-w-[12rem] flex-1">
          <div className="flex items-center justify-between gap-3 text-xs text-slate-400">
            <span>
              passo {total > 0 ? passoAtual + 1 : 0} de {total}
            </span>
            <span>{statusTexto[status]}</span>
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
