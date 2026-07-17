import { Loader2 } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import { classificarPagina, limitarPagina } from '../../../../src/meeting/presenter.ts';
import { useReplayStore } from '../../state/replayStore';
import { carregarMeetingPublicData } from './loadMeetingData';
import { MeetingChapterView } from './MeetingChapterView';
import { MeetingCloseout } from './MeetingCloseout';
import { MeetingControls } from './MeetingControls';
import { MeetingEvidenceDrawer } from './MeetingEvidenceDrawer';
import { MeetingHeader } from './MeetingHeader';
import { MeetingOverview } from './MeetingOverview';
import { useMeetingPresenterSync } from './useMeetingPresenterSync';

import type { MeetingPublicData } from './loadMeetingData';

function digitandoEmCampo(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) {
    return false;
  }

  const tag = target.tagName.toLowerCase();

  return target.isContentEditable || tag === 'input' || tag === 'textarea' || tag === 'select';
}

export function MeetingApp() {
  const [data, setData] = useState<MeetingPublicData | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const controller = new AbortController();

    async function carregarReuniao() {
      try {
        const meetingData = await carregarMeetingPublicData(fetch, controller.signal);
        setData(meetingData);
      } catch (caughtError) {
        if (controller.signal.aborted) {
          return;
        }

        const message = caughtError instanceof Error ? caughtError.message : 'Erro desconhecido';
        setError(message);
      }
    }

    void carregarReuniao();

    return () => {
      controller.abort();
    };
  }, []);

  if (error) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-[#080c13] px-6 text-slate-100">
        <p className="max-w-xl text-center text-sm text-rose-300">
          Falha ao carregar reunião: {error}
        </p>
      </main>
    );
  }

  if (!data) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-[#080c13] text-slate-100">
        <Loader2 className="h-6 w-6 animate-spin text-cyan-200" aria-label="Carregando reunião" />
      </main>
    );
  }

  return <MeetingPresentation data={data} />;
}

function MeetingPresentation({ data }: { data: MeetingPublicData }) {
  const pageRegionRef = useRef<HTMLDivElement>(null);
  const definirSessao = useReplayStore((state) => state.definirSessao);
  const irPara = useReplayStore((state) => state.irPara);
  const setArquivoAtivo = useReplayStore((state) => state.setArquivoAtivo);
  const [questionsPage, setQuestionsPage] = useState<number | null>(null);
  const [helpPage, setHelpPage] = useState<number | null>(null);
  const totalChapters = data.plan.chapters.length;
  const totalPages = totalChapters + 2;
  const evidenceCounts = useMemo(
    () => [0, ...data.plan.chapters.map((chapter) => chapter.evidence.length), 0],
    [data.plan.chapters],
  );
  const { state, updateState } = useMeetingPresenterSync({
    role: 'shared',
    baseRef: data.plan.source.baseRef,
    headRef: data.plan.source.headRef,
    totalMinutes: data.plan.timing.totalMinutes,
    totalPages,
    evidenceCounts,
  });
  const page = state.page;
  const questionsOpen = questionsPage === page;
  const helpOpen = helpPage === page;
  const evidenceOpen = state.evidence.open;
  const evidenceIndex = state.evidence.index;
  const currentPage = classificarPagina(page, totalChapters);
  const isChapter = currentPage.tipo === 'chapter';
  const currentChapter =
    currentPage.tipo === 'chapter'
      ? (data.plan.chapters[currentPage.chapterIndex] ?? null)
      : null;
  const currentPageLabel =
    currentPage.tipo === 'overview'
      ? 'Visão geral da reunião'
      : currentPage.tipo === 'chapter'
        ? `Capítulo ${currentPage.chapterIndex + 1} de ${totalChapters}: ${currentChapter?.title ?? ''}`
        : 'Fechamento da reunião';

  const fecharPaineis = useCallback(() => {
    if (evidenceOpen) {
      updateState((current) => ({
        ...current,
        evidence: { ...current.evidence, open: false },
      }));
    }

    setQuestionsPage(null);
    setHelpPage(null);
  }, [evidenceOpen, updateState]);

  const navegar = useCallback(
    (delta: number) => {
      setQuestionsPage(null);
      setHelpPage(null);
      updateState((current) => ({
        ...current,
        page: limitarPagina(current.page + delta, totalChapters),
        evidence: { ...current.evidence, open: false },
      }));
    },
    [totalChapters, updateState],
  );

  const abrirOverview = useCallback(() => {
    setQuestionsPage(null);
    setHelpPage(null);
    updateState((current) => ({ ...current, page: 0 }));
  }, [updateState]);

  const abrirEvidencias = useCallback(() => {
    updateState((current) => ({
      ...current,
      evidence: { open: true, index: 0 },
    }));
  }, [updateState]);

  const fecharEvidencias = useCallback(() => {
    updateState((current) => ({
      ...current,
      evidence: { ...current.evidence, open: false },
    }));
  }, [updateState]);

  const selecionarEvidencia = useCallback(
    (index: number) => {
      updateState((current) => ({
        ...current,
        evidence: { ...current.evidence, index },
      }));
    },
    [updateState],
  );

  const alternarPerguntas = useCallback(() => {
    setQuestionsPage((current) => (current === page ? null : page));
  }, [page]);

  const alternarAjuda = useCallback(() => {
    setHelpPage((current) => (current === page ? null : page));
  }, [page]);

  const restaurarFocoPagina = useCallback(() => {
    pageRegionRef.current?.focus({ preventScroll: true });
  }, []);

  useEffect(() => {
    definirSessao(data.session);
  }, [data, definirSessao]);

  useEffect(() => {
    if (!evidenceOpen || !currentChapter) {
      return;
    }

    const evidence = currentChapter.evidence[evidenceIndex] ?? null;

    if (!evidence) {
      return;
    }

    const stepIndex = data.session.passos.findIndex(
      (step) => step.id.toLowerCase() === evidence.commit.toLowerCase(),
    );
    const fileIndex =
      stepIndex >= 0
        ? data.session.passos[stepIndex].arquivos.findIndex(
            (file) => file.caminho === evidence.path,
          )
        : -1;

    if (stepIndex >= 0 && fileIndex >= 0) {
      irPara(stepIndex);
      setArquivoAtivo(fileIndex);
    }
  }, [
    currentChapter,
    data.session,
    evidenceIndex,
    evidenceOpen,
    irPara,
    setArquivoAtivo,
  ]);

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, [page]);

  useEffect(() => {
    if (data) {
      pageRegionRef.current?.focus({ preventScroll: true });
    }
  }, [data, page]);

  useEffect(() => {
    function aoPressionar(event: KeyboardEvent) {
      if (event.defaultPrevented) {
        return;
      }

      if (
        digitandoEmCampo(event.target) ||
        event.ctrlKey ||
        event.metaKey ||
        event.altKey
      ) {
        return;
      }

      const key = event.key.toLowerCase();

      if (key === 'escape') {
        if (evidenceOpen || helpOpen || questionsOpen) {
          event.preventDefault();
          fecharPaineis();
        }
        return;
      }

      if (key === 'e' && isChapter && !helpOpen) {
        event.preventDefault();

        if (evidenceOpen) {
          fecharEvidencias();
        } else {
          abrirEvidencias();
        }

        return;
      }

      if (evidenceOpen || helpOpen) {
        return;
      }

      if (event.key === 'ArrowLeft') {
        event.preventDefault();
        navegar(-1);
        return;
      }

      if (event.key === 'ArrowRight') {
        event.preventDefault();
        navegar(1);
        return;
      }

      if (key === 'o') {
        event.preventDefault();
        abrirOverview();
        return;
      }

      if (key === 'q' && isChapter) {
        event.preventDefault();
        alternarPerguntas();
      }
    }

    window.addEventListener('keydown', aoPressionar);

    return () => {
      window.removeEventListener('keydown', aoPressionar);
    };
  }, [
    abrirOverview,
    abrirEvidencias,
    alternarPerguntas,
    evidenceOpen,
    fecharEvidencias,
    fecharPaineis,
    helpOpen,
    isChapter,
    navegar,
    questionsOpen,
  ]);

  return (
    <main
      data-testid="meeting-shell"
      className="min-h-screen overflow-x-hidden bg-[#080c13] pb-24 text-slate-100"
    >
      <MeetingHeader
        title={data.plan.title}
        sourceLabel={data.plan.source.label}
        page={page + 1}
        totalPages={totalPages}
      />

      <div className="sr-only" aria-live="polite" aria-atomic="true">
        {currentPageLabel}
      </div>

      <div
        ref={pageRegionRef}
        role="region"
        tabIndex={-1}
        aria-label={currentPageLabel}
        className="min-w-0 outline-none"
      >
        {currentPage.tipo === 'overview' ? (
          <MeetingOverview plan={data.plan} />
        ) : currentPage.tipo === 'chapter' ? (
          <MeetingChapterView
            chapter={data.plan.chapters[currentPage.chapterIndex]}
            position={currentPage.chapterIndex + 1}
            total={totalChapters}
            questionsOpen={questionsOpen}
            onToggleQuestions={alternarPerguntas}
            onOpenEvidence={abrirEvidencias}
          />
        ) : (
          <MeetingCloseout closeout={data.plan.closeout} />
        )}
      </div>

      {helpOpen ? (
        <aside
          id="meeting-shortcuts-help"
          className="fixed bottom-20 right-3 z-50 max-w-[calc(100vw-1.5rem)] rounded-xl border border-cyan-300/25 bg-[#0c131d]/95 px-4 py-3 text-sm leading-6 text-slate-200 shadow-2xl shadow-black/40 backdrop-blur-xl sm:right-6 sm:max-w-xl"
        >
          ←/→ navegam · O abre a visão geral · Q mostra perguntas · E abre evidências · Esc fecha painéis.
        </aside>
      ) : null}

      <MeetingEvidenceDrawer
        open={evidenceOpen}
        chapter={currentChapter}
        session={data.session}
        evidenceIndex={evidenceIndex}
        onEvidenceIndexChange={selecionarEvidencia}
        onClose={fecharEvidencias}
        onRestoreFocusFallback={restaurarFocoPagina}
      />

      <MeetingControls
        page={page}
        totalPages={totalPages}
        helpOpen={helpOpen}
        onPrevious={() => navegar(-1)}
        onNext={() => navegar(1)}
        onOverview={abrirOverview}
        onToggleHelp={alternarAjuda}
      />
    </main>
  );
}
