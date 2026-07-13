import { create } from 'zustand';
import { adicionarGuiaAoMapa } from '../../../src/study/presenter.ts';

import type { Anotacao, Sessao } from '../../../src/shared/session-schema.ts';
import type { GuiaEstudo } from '../../../src/shared/study-guide-schema.ts';

export type ReplayStatus = 'idle' | 'playing' | 'paused' | 'finished';
export type VelocidadeReplay = 0.5 | 1 | 2;

type ReplayStore = {
  sessao: Sessao | null;
  guiasEstudo: Record<string, GuiaEstudo>;
  status: ReplayStatus;
  passoAtual: number;
  arquivoAtivo: number;
  velocidade: VelocidadeReplay;
  definirSessao: (sessao: Sessao) => void;
  play: () => void;
  pause: () => void;
  next: () => void;
  prev: () => void;
  irPara: (indice: number) => void;
  reiniciar: () => void;
  setVelocidade: (velocidade: VelocidadeReplay) => void;
  setArquivoAtivo: (indice: number) => void;
  aplicarAnotacao: (passoId: string, anotacao: Anotacao) => void;
  aplicarGuiaEstudo: (passoId: string, guia: GuiaEstudo) => void;
};

let timer: ReturnType<typeof setTimeout> | null = null;

function limparTimer() {
  if (timer) {
    clearTimeout(timer);
    timer = null;
  }
}

function calcularTempoPasso(anotacao: Anotacao, velocidade: VelocidadeReplay): number {
  const caracteres = `${anotacao.resumo}${anotacao.o_que_mudou}`.length;
  const tempoBase = Math.min(15_000, 4_000 + caracteres * 25);

  return tempoBase / velocidade;
}

function limitarIndice(indice: number, total: number): number {
  if (total <= 0) {
    return 0;
  }

  return Math.min(Math.max(indice, 0), total - 1);
}

export const useReplayStore = create<ReplayStore>((set, get) => {
  function agendarAvanco() {
    limparTimer();

    const estado = get();
    const sessao = estado.sessao;

    if (!sessao || estado.status !== 'playing') {
      return;
    }

    const passo = sessao.passos[estado.passoAtual];

    if (!passo) {
      set({ status: 'finished' });
      return;
    }

    if (!passo.anotacao) {
      return;
    }

    const indiceAgendado = estado.passoAtual;

    timer = setTimeout(() => {
      const atual = get();

      if (atual.status !== 'playing' || atual.passoAtual !== indiceAgendado || !atual.sessao) {
        return;
      }

      if (atual.passoAtual >= atual.sessao.passos.length - 1) {
        limparTimer();
        set({ status: 'finished' });
        return;
      }

      set({ passoAtual: atual.passoAtual + 1, arquivoAtivo: 0 });
      agendarAvanco();
    }, calcularTempoPasso(passo.anotacao, estado.velocidade));
  }

  return {
    sessao: null,
    guiasEstudo: {},
    status: 'idle',
    passoAtual: 0,
    arquivoAtivo: 0,
    velocidade: 1,

    definirSessao: (sessao) => {
      limparTimer();
      set({
        sessao,
        guiasEstudo: {},
        status: sessao.passos.length > 0 ? 'paused' : 'finished',
        passoAtual: 0,
        arquivoAtivo: 0,
      });
    },

    play: () => {
      const estado = get();

      if (!estado.sessao || estado.status === 'finished') {
        return;
      }

      set({ status: 'playing' });
      agendarAvanco();
    },

    pause: () => {
      limparTimer();

      if (get().status === 'playing') {
        set({ status: 'paused' });
      }
    },

    next: () => {
      limparTimer();

      const estado = get();
      const sessao = estado.sessao;

      if (!sessao) {
        return;
      }

      if (estado.passoAtual >= sessao.passos.length - 1) {
        set({ status: 'finished' });
        return;
      }

      const continuarTocando = estado.status === 'playing';
      set({
        passoAtual: estado.passoAtual + 1,
        arquivoAtivo: 0,
        status: continuarTocando ? 'playing' : 'paused',
      });

      if (continuarTocando) {
        agendarAvanco();
      }
    },

    prev: () => {
      limparTimer();

      const estado = get();
      const continuarTocando = estado.status === 'playing';

      set({
        passoAtual: limitarIndice(estado.passoAtual - 1, estado.sessao?.passos.length ?? 0),
        arquivoAtivo: 0,
        status: continuarTocando ? 'playing' : 'paused',
      });

      if (continuarTocando) {
        agendarAvanco();
      }
    },

    irPara: (indice) => {
      limparTimer();

      const total = get().sessao?.passos.length ?? 0;

      set({
        passoAtual: limitarIndice(indice, total),
        arquivoAtivo: 0,
        status: 'paused',
      });
    },

    reiniciar: () => {
      limparTimer();

      const sessao = get().sessao;

      set({
        passoAtual: 0,
        arquivoAtivo: 0,
        status: sessao && sessao.passos.length > 0 ? 'paused' : 'finished',
      });
    },

    setVelocidade: (velocidade) => {
      set({ velocidade });

      if (get().status === 'playing') {
        agendarAvanco();
      }
    },

    setArquivoAtivo: (indice) => {
      const estado = get();
      const arquivos = estado.sessao?.passos[estado.passoAtual]?.arquivos.length ?? 0;

      set({ arquivoAtivo: limitarIndice(indice, arquivos) });
    },

    aplicarAnotacao: (passoId, anotacao) => {
      const sessao = get().sessao;

      if (!sessao) {
        return;
      }

      set({
        sessao: {
          ...sessao,
          passos: sessao.passos.map((passo) =>
            passo.id === passoId ? { ...passo, anotacao } : passo,
          ),
        },
      });

      if (get().status === 'playing') {
        agendarAvanco();
      }
    },

    aplicarGuiaEstudo: (passoId, guia) => {
      set((estado) => ({
        guiasEstudo: adicionarGuiaAoMapa(estado.guiasEstudo, passoId, guia),
      }));
    },
  };
});

export function selecionarPassoAtual(sessao: Sessao | null, passoAtual: number) {
  return sessao?.passos[passoAtual] ?? null;
}
