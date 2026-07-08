import { AlertTriangle, GitBranch, Loader2 } from 'lucide-react';
import { useEffect, useState } from 'react';

import { CodeViewer } from './components/CodePane/CodeViewer';
import { Timeline } from './components/NarrativePane/Timeline';
import { PlaybackControls } from './components/PlaybackControls';
import { useReplayStore } from './state/replayStore';

import type { Anotacao, Sessao } from '../../src/shared/session-schema.ts';
import type { ReactNode } from 'react';
import type { VelocidadeReplay } from './state/replayStore';

type EstadoSessao =
  | { tipo: 'carregando' }
  | { tipo: 'erro'; mensagem: string }
  | { tipo: 'pronto' };

type EventoAnotacao = {
  passoId: string;
  anotacao: Anotacao;
};

function isRegistro(valor: unknown): valor is Record<string, unknown> {
  return typeof valor === 'object' && valor !== null;
}

function lerEventoAnotacao(data: string): EventoAnotacao | null {
  try {
    const valor: unknown = JSON.parse(data);

    if (
      isRegistro(valor) &&
      typeof valor.passoId === 'string' &&
      isRegistro(valor.anotacao)
    ) {
      return {
        passoId: valor.passoId,
        anotacao: valor.anotacao as Anotacao,
      };
    }
  } catch {
    return null;
  }

  return null;
}

function digitandoEmCampo(alvo: EventTarget | null): boolean {
  if (!(alvo instanceof HTMLElement)) {
    return false;
  }

  const tag = alvo.tagName.toLowerCase();

  return alvo.isContentEditable || tag === 'input' || tag === 'textarea' || tag === 'select';
}

export function App() {
  const [estadoSessao, setEstadoSessao] = useState<EstadoSessao>({ tipo: 'carregando' });
  const sessao = useReplayStore((estado) => estado.sessao);
  const status = useReplayStore((estado) => estado.status);
  const definirSessao = useReplayStore((estado) => estado.definirSessao);
  const aplicarAnotacao = useReplayStore((estado) => estado.aplicarAnotacao);
  const play = useReplayStore((estado) => estado.play);
  const pause = useReplayStore((estado) => estado.pause);
  const next = useReplayStore((estado) => estado.next);
  const prev = useReplayStore((estado) => estado.prev);
  const reiniciar = useReplayStore((estado) => estado.reiniciar);
  const setVelocidade = useReplayStore((estado) => estado.setVelocidade);

  useEffect(() => {
    const controller = new AbortController();

    async function carregarSessao() {
      try {
        const resposta = await fetch('/api/session', { signal: controller.signal });

        if (!resposta.ok) {
          throw new Error(`HTTP ${resposta.status}`);
        }

        const sessaoCarregada = (await resposta.json()) as Sessao;
        definirSessao(sessaoCarregada);
        setEstadoSessao({ tipo: 'pronto' });
      } catch (error) {
        if (controller.signal.aborted) {
          return;
        }

        const mensagem = error instanceof Error ? error.message : 'Erro desconhecido';
        setEstadoSessao({ tipo: 'erro', mensagem });
      }
    }

    void carregarSessao();

    return () => {
      controller.abort();
    };
  }, [definirSessao]);

  useEffect(() => {
    const eventos = new EventSource('/api/events');

    function aoReceberAnotacao(evento: MessageEvent<string>) {
      const dados = lerEventoAnotacao(evento.data);

      if (dados) {
        aplicarAnotacao(dados.passoId, dados.anotacao);
      }
    }

    eventos.addEventListener('annotation-ready', aoReceberAnotacao);

    return () => {
      eventos.removeEventListener('annotation-ready', aoReceberAnotacao);
      eventos.close();
    };
  }, [aplicarAnotacao]);

  useEffect(() => {
    function aoPressionar(evento: KeyboardEvent) {
      if (digitandoEmCampo(evento.target)) {
        return;
      }

      if (evento.key === ' ') {
        evento.preventDefault();

        if (status === 'playing') {
          pause();
        } else {
          play();
        }

        return;
      }

      if (evento.key === 'ArrowLeft') {
        evento.preventDefault();
        prev();
        return;
      }

      if (evento.key === 'ArrowRight') {
        evento.preventDefault();
        next();
        return;
      }

      if (evento.key.toLowerCase() === 'r') {
        evento.preventDefault();
        reiniciar();
        return;
      }

      const mapaVelocidade: Record<string, VelocidadeReplay> = {
        '1': 0.5,
        '2': 1,
        '3': 2,
      };
      const velocidade = mapaVelocidade[evento.key];

      if (velocidade) {
        setVelocidade(velocidade);
      }
    }

    window.addEventListener('keydown', aoPressionar);

    return () => {
      window.removeEventListener('keydown', aoPressionar);
    };
  }, [next, pause, play, prev, reiniciar, setVelocidade, status]);

  if (estadoSessao.tipo === 'carregando') {
    return (
      <EstadoTela
        titulo="Carregando sessão"
        texto="Buscando os passos e preparando o replay."
        icone={<Loader2 className="h-5 w-5 animate-spin text-cyan-200" />}
      />
    );
  }

  if (estadoSessao.tipo === 'erro') {
    return (
      <EstadoTela
        titulo="Não foi possível carregar"
        texto={estadoSessao.mensagem}
        icone={<AlertTriangle className="h-5 w-5 text-rose-300" />}
      />
    );
  }

  return (
    <main className="flex min-h-screen flex-col bg-[#080c13] text-slate-100">
      <header className="border-b border-white/10 bg-[#0a0f17]/95 px-5 py-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-3">
              <h1 className="text-xl font-semibold tracking-normal text-white">Code Replay</h1>
              <span className="rounded-md border border-cyan-300/25 bg-cyan-300/10 px-2 py-0.5 text-xs font-medium text-cyan-100">
                {sessao?.fonte.tipo ?? 'fonte'}
              </span>
            </div>
            <div className="mt-2 flex flex-wrap items-center gap-3 text-sm text-slate-400">
              <span className="font-medium text-slate-200">{sessao?.repo.nome ?? 'repositório'}</span>
              <span className="flex items-center gap-1.5">
                <GitBranch className="h-3.5 w-3.5" />
                {sessao?.repo.branch ?? 'branch'}
              </span>
              <span>{sessao?.fonte.ref ?? 'sessão local'}</span>
            </div>
          </div>

          <div className="rounded-md border border-white/10 bg-white/[0.035] px-3 py-2 text-right">
            <p className="text-xs uppercase tracking-[0.14em] text-slate-500">Status</p>
            <p className="mt-1 text-sm font-medium text-slate-200">
              {status === 'playing'
                ? 'reproduzindo'
                : status === 'paused'
                  ? 'pausado'
                  : status === 'finished'
                    ? 'finalizado'
                    : 'aguardando'}
            </p>
          </div>
        </div>
      </header>

      <section className="grid min-h-0 flex-1 gap-0 lg:grid-cols-[minmax(0,1fr)_minmax(420px,480px)]">
        <div className="min-h-[55vh] min-w-0 p-4 lg:min-h-0">
          <CodeViewer />
        </div>
        <Timeline />
      </section>

      <PlaybackControls />
    </main>
  );
}

function EstadoTela({
  titulo,
  texto,
  icone,
}: {
  titulo: string;
  texto: string;
  icone: ReactNode;
}) {
  return (
    <main className="flex min-h-screen items-center justify-center bg-[#080c13] px-6 text-slate-100">
      <div className="max-w-md rounded-lg border border-white/10 bg-white/[0.035] p-6 text-center shadow-2xl shadow-black/25">
        <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-full border border-white/10 bg-white/[0.05]">
          {icone}
        </div>
        <h1 className="mt-4 text-2xl font-semibold tracking-normal text-white">{titulo}</h1>
        <p className="mt-3 text-sm leading-6 text-slate-400">{texto}</p>
      </div>
    </main>
  );
}
