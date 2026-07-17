import { AlertTriangle, Loader2 } from 'lucide-react';
import { useEffect, useState } from 'react';

import { CodeViewer } from './components/CodePane/CodeViewer';
import { MeetingApp } from './components/Meeting/MeetingApp';
import { MeetingPresenterConsole } from './components/Meeting/MeetingPresenterConsole';
import { AffectedFilesList } from './components/Review/AffectedFilesList';
import { CurrentCommitPanel } from './components/Review/CurrentCommitPanel';
import { ManualReviewControls } from './components/Review/ManualReviewControls';
import { ReviewHeader } from './components/Review/ReviewHeader';
import { TimelineDrawer } from './components/Review/TimelineDrawer';
import { FileLearningPanel } from './components/Study/FileLearningPanel';
import { ImplementationFlow } from './components/Study/ImplementationFlow';
import { useReplayStore } from './state/replayStore';
import { runtimeConfigSchema } from '../../src/shared/runtime-config.ts';
import { guiaEstudoSchema } from '../../src/shared/study-guide-schema.ts';
import { resolverMeetingView } from '../../src/meeting/presenter.ts';
import { montarGuiaMecanico } from '../../src/study/presenter.ts';

import type { RuntimeConfig } from '../../src/shared/runtime-config.ts';
import type { Anotacao, Sessao } from '../../src/shared/session-schema.ts';
import type { GuiaEstudo } from '../../src/shared/study-guide-schema.ts';
import type { ReactNode } from 'react';

type EstadoSessao =
  | { tipo: 'carregando' }
  | { tipo: 'erro'; mensagem: string }
  | { tipo: 'pronto' };

type EventoAnotacao = {
  passoId: string;
  anotacao: Anotacao;
};

type EventoGuiaEstudo = {
  passoId: string;
  guia: GuiaEstudo;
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

function lerEventoGuiaEstudo(data: string): EventoGuiaEstudo | null {
  try {
    const valor: unknown = JSON.parse(data);

    if (isRegistro(valor) && typeof valor.passoId === 'string') {
      const resultado = guiaEstudoSchema.safeParse(valor.guia);

      if (resultado.success) {
        return { passoId: valor.passoId, guia: resultado.data };
      }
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
  const [runtime, setRuntime] = useState<RuntimeConfig | null>(null);
  const [erro, setErro] = useState<string | null>(null);

  useEffect(() => {
    const controller = new AbortController();

    async function carregarRuntime() {
      try {
        const resposta = await fetch('/api/runtime', { signal: controller.signal });

        if (!resposta.ok) {
          throw new Error(`HTTP ${resposta.status}`);
        }

        const configuracao = runtimeConfigSchema.parse(await resposta.json());
        setRuntime(configuracao);
      } catch (error) {
        if (controller.signal.aborted) {
          return;
        }

        const mensagem = error instanceof Error ? error.message : 'Erro desconhecido';
        setErro(mensagem);
      }
    }

    void carregarRuntime();

    return () => {
      controller.abort();
    };
  }, []);

  if (erro) {
    return (
      <EstadoTela
        titulo="Não foi possível iniciar"
        texto={erro}
        icone={<AlertTriangle className="h-5 w-5 text-rose-300" />}
      />
    );
  }

  if (!runtime) {
    return (
      <EstadoTela
        titulo="Preparando experiência"
        texto="Lendo a configuração local."
        icone={<Loader2 className="h-5 w-5 animate-spin text-cyan-200" />}
      />
    );
  }

  if (runtime.mode === 'meeting') {
    return resolverMeetingView(window.location.search) === 'presenter' ? (
      <MeetingPresenterConsole />
    ) : (
      <MeetingApp />
    );
  }

  return <StudyApp />;
}

function StudyApp() {
  const [estadoSessao, setEstadoSessao] = useState<EstadoSessao>({ tipo: 'carregando' });
  const [timelineAberta, setTimelineAberta] = useState(false);
  const sessao = useReplayStore((estado) => estado.sessao);
  const status = useReplayStore((estado) => estado.status);
  const passoAtual = useReplayStore((estado) => estado.passoAtual);
  const arquivoAtivo = useReplayStore((estado) => estado.arquivoAtivo);
  const guiasEstudo = useReplayStore((estado) => estado.guiasEstudo);
  const definirSessao = useReplayStore((estado) => estado.definirSessao);
  const aplicarAnotacao = useReplayStore((estado) => estado.aplicarAnotacao);
  const aplicarGuiaEstudo = useReplayStore((estado) => estado.aplicarGuiaEstudo);
  const setArquivoAtivo = useReplayStore((estado) => estado.setArquivoAtivo);
  const next = useReplayStore((estado) => estado.next);
  const prev = useReplayStore((estado) => estado.prev);
  const reiniciar = useReplayStore((estado) => estado.reiniciar);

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
        void carregarGuiasIniciais();
      } catch (error) {
        if (controller.signal.aborted) {
          return;
        }

        const mensagem = error instanceof Error ? error.message : 'Erro desconhecido';
        setEstadoSessao({ tipo: 'erro', mensagem });
      }
    }

    async function carregarGuiasIniciais() {
      try {
        const resposta = await fetch('/api/study-guides', { signal: controller.signal });

        if (!resposta.ok) {
          return;
        }

        const guias: unknown = await resposta.json();

        if (!isRegistro(guias)) {
          return;
        }

        for (const [passoId, valor] of Object.entries(guias)) {
          const resultado = guiaEstudoSchema.safeParse(valor);

          if (resultado.success) {
            aplicarGuiaEstudo(passoId, resultado.data);
          }
        }
      } catch {
        // O guia e opcional; o fallback mecanico preserva o replay.
      }
    }

    void carregarSessao();

    return () => {
      controller.abort();
    };
  }, [aplicarGuiaEstudo, definirSessao]);

  useEffect(() => {
    const eventos = new EventSource('/api/events');

    function aoReceberAnotacao(evento: MessageEvent<string>) {
      const dados = lerEventoAnotacao(evento.data);

      if (dados) {
        aplicarAnotacao(dados.passoId, dados.anotacao);
      }
    }

    function aoReceberGuia(evento: MessageEvent<string>) {
      const dados = lerEventoGuiaEstudo(evento.data);

      if (dados) {
        aplicarGuiaEstudo(dados.passoId, dados.guia);
      }
    }

    eventos.addEventListener('annotation-ready', aoReceberAnotacao);
    eventos.addEventListener('study-ready', aoReceberGuia);

    return () => {
      eventos.removeEventListener('annotation-ready', aoReceberAnotacao);
      eventos.removeEventListener('study-ready', aoReceberGuia);
      eventos.close();
    };
  }, [aplicarAnotacao, aplicarGuiaEstudo]);

  useEffect(() => {
    function aoPressionar(evento: KeyboardEvent) {
      if (digitandoEmCampo(evento.target)) {
        return;
      }

      if (evento.key === ' ') {
        evento.preventDefault();
        next();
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

    }

    window.addEventListener('keydown', aoPressionar);

    return () => {
      window.removeEventListener('keydown', aoPressionar);
    };
  }, [next, prev, reiniciar]);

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

  const passo = sessao?.passos[passoAtual] ?? null;
  const guia = passo ? (guiasEstudo[passo.id] ?? montarGuiaMecanico(passo)) : null;
  const arquivoAtual = passo?.arquivos[arquivoAtivo] ?? null;
  const estudoArquivo =
    guia?.arquivos.find((arquivo) => arquivo.caminho === arquivoAtual?.caminho) ?? null;

  return (
    <main className="flex min-h-screen flex-col bg-[#080c13] text-slate-100">
      <ReviewHeader sessao={sessao} status={status} passoAtual={passoAtual} />

      <section className="min-h-0 flex-1 overflow-y-auto px-4 py-4">
        <div className="mx-auto flex w-full max-w-[1560px] flex-col gap-4">
          {passo && guia ? (
            <>
              <CurrentCommitPanel passo={passo} guia={guia} />
              <AffectedFilesList
                arquivos={passo.arquivos}
                estudos={guia.arquivos}
                ativo={arquivoAtivo}
                onSelecionar={setArquivoAtivo}
              />
              <div className="min-h-[46vh]">
                <ImplementationFlow guia={guia} />
                <FileLearningPanel arquivo={estudoArquivo} />
                <div className="h-[46vh] min-h-[22rem]">
                  <CodeViewer mostrarArquivos={false} />
                </div>
              </div>
            </>
          ) : (
            <div className="rounded-lg border border-white/10 bg-white/[0.035] p-5 text-sm text-slate-300">
              Nenhum commit disponível para revisar.
            </div>
          )}
        </div>
      </section>

      <TimelineDrawer aberto={timelineAberta} onFechar={() => setTimelineAberta(false)} />
      <ManualReviewControls onAbrirTimeline={() => setTimelineAberta(true)} />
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
