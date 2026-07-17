import { AlertTriangle, Loader2 } from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';

import { classificarPagina, limitarPagina } from '../../../../src/meeting/presenter.ts';
import {
  iniciarTimer,
  pausarTimer,
  zerarTimer,
} from '../../../../src/meeting/presenter-sync.ts';
import { loadMeetingPresenterData } from './loadMeetingPresenterData';
import { MeetingPresenterTimer } from './MeetingPresenterTimer';
import { useMeetingPresenterSync } from './useMeetingPresenterSync';

import type { MeetingPlan } from '../../../../src/shared/meeting-plan-schema.ts';
import type { ReactNode } from 'react';
import type { MeetingPresenterSyncStatus } from './useMeetingPresenterSync';

const syncStatusLabel: Record<MeetingPresenterSyncStatus, string> = {
  connected: 'Conectado',
  waiting: 'Aguardando apresentação',
  unavailable: 'Sincronização indisponível',
};

const syncStatusClass: Record<MeetingPresenterSyncStatus, string> = {
  connected: 'border-emerald-300/30 bg-emerald-300/10 text-emerald-100',
  waiting: 'border-amber-300/30 bg-amber-300/10 text-amber-100',
  unavailable: 'border-rose-300/30 bg-rose-300/10 text-rose-100',
};

export function MeetingPresenterConsole() {
  const [plan, setPlan] = useState<MeetingPlan | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const controller = new AbortController();

    async function carregarConsole() {
      try {
        const presenterPlan = await loadMeetingPresenterData(fetch, controller.signal);
        setPlan(presenterPlan);
      } catch (caughtError) {
        if (controller.signal.aborted) {
          return;
        }

        const message = caughtError instanceof Error ? caughtError.message : 'Erro desconhecido';
        setError(message);
      }
    }

    void carregarConsole();

    return () => {
      controller.abort();
    };
  }, []);

  if (error) {
    return (
      <PrivateShell>
        <div className="mx-auto flex min-h-[70vh] max-w-xl items-center justify-center px-6">
          <div className="rounded-xl border border-rose-300/25 bg-rose-300/[0.06] p-6 text-center">
            <AlertTriangle className="mx-auto h-6 w-6 text-rose-200" aria-hidden="true" />
            <h1 className="mt-3 text-xl font-semibold text-white">
              Não foi possível carregar o console
            </h1>
            <p className="mt-2 text-sm leading-6 text-rose-100/80">{error}</p>
          </div>
        </div>
      </PrivateShell>
    );
  }

  if (!plan) {
    return (
      <PrivateShell>
        <div className="flex min-h-[70vh] items-center justify-center">
          <Loader2
            className="h-6 w-6 animate-spin text-amber-200"
            aria-label="Carregando console privado"
          />
        </div>
      </PrivateShell>
    );
  }

  return (
    <PrivateShell>
      <MeetingPresenterContent
        key={`${plan.source.baseRef}:${plan.source.headRef}`}
        plan={plan}
      />
    </PrivateShell>
  );
}

function PrivateShell({ children }: { children: ReactNode }) {
  return (
    <main className="min-h-screen bg-[#080c13] text-slate-100">
      <header className="sticky top-0 z-40 border-b border-amber-300/30 bg-[#1b1208]/95 px-4 py-3 backdrop-blur-xl sm:px-6">
        <p className="text-center text-sm font-black uppercase tracking-[0.18em] text-amber-200">
          VISÃO PRIVADA — NÃO COMPARTILHAR
        </p>
      </header>
      {children}
    </main>
  );
}

function MeetingPresenterContent({ plan }: { plan: MeetingPlan }) {
  const totalChapters = plan.chapters.length;
  const totalPages = totalChapters + 2;
  const evidenceCounts = useMemo(
    () => [0, ...plan.chapters.map((chapter) => chapter.evidence.length), 0],
    [plan.chapters],
  );
  const { state, status, updateState } = useMeetingPresenterSync({
    role: 'presenter',
    baseRef: plan.source.baseRef,
    headRef: plan.source.headRef,
    totalMinutes: plan.timing.totalMinutes,
    totalPages,
    evidenceCounts,
  });
  const currentPage = classificarPagina(state.page, totalChapters);
  const currentChapter =
    currentPage.tipo === 'chapter'
      ? (plan.chapters[currentPage.chapterIndex] ?? null)
      : null;
  const currentGuide = currentChapter
    ? (plan.presenterGuide.chapters.find(
        (chapterGuide) => chapterGuide.chapterId === currentChapter.id,
      ) ?? null)
    : null;
  const plannedMinutes =
    currentPage.tipo === 'overview'
      ? plan.timing.overviewMinutes
      : currentPage.tipo === 'chapter'
        ? plan.chapters[currentPage.chapterIndex].plannedMinutes
        : plan.timing.closeoutMinutes;

  const navegarPara = useCallback(
    (targetPage: number) => {
      updateState((current) => ({
        ...current,
        page: limitarPagina(targetPage, totalChapters),
        evidence: { ...current.evidence, open: false },
      }));
    },
    [totalChapters, updateState],
  );

  const iniciar = useCallback(() => {
    updateState((current) => ({
      ...current,
      timer: iniciarTimer(current.timer, Date.now()),
    }));
  }, [updateState]);

  const pausar = useCallback(() => {
    updateState((current) => ({
      ...current,
      timer: pausarTimer(current.timer, Date.now()),
    }));
  }, [updateState]);

  const zerar = useCallback(() => {
    updateState((current) => ({
      ...current,
      timer: zerarTimer(current.timer),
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

  const alternarEvidencia = useCallback(() => {
    updateState((current) => ({
      ...current,
      evidence: current.evidence.open
        ? { ...current.evidence, open: false }
        : { open: true, index: current.evidence.index },
    }));
  }, [updateState]);

  return (
    <div className="mx-auto w-full max-w-[1500px] px-4 py-5 sm:px-6 sm:py-7">
      <section className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(20rem,0.72fr)]">
        <div className="rounded-xl border border-white/10 bg-white/[0.035] p-5">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="min-w-0">
              <p className="text-xs font-semibold uppercase tracking-[0.16em] text-cyan-300">
                {plan.source.label}
              </p>
              <h1 className="mt-2 text-2xl font-semibold text-white">{plan.title}</h1>
              <p className="mt-2 text-sm leading-6 text-slate-400">{plan.subtitle}</p>
            </div>

            <span
              className={`shrink-0 rounded-full border px-3 py-1.5 text-xs font-semibold ${syncStatusClass[status]}`}
              role="status"
              aria-live="polite"
            >
              {syncStatusLabel[status]}
            </span>
          </div>

          <div className="mt-5 flex flex-wrap gap-2 text-sm text-slate-300">
            <span className="rounded-md border border-white/10 bg-white/[0.035] px-3 py-1.5">
              Página {state.page + 1} de {totalPages}
            </span>
            <span className="rounded-md border border-white/10 bg-white/[0.035] px-3 py-1.5">
              Tempo planejado desta etapa: {plannedMinutes} min
            </span>
          </div>

          <nav className="mt-5 flex flex-wrap gap-2" aria-label="Controle privado da apresentação">
            <button
              type="button"
              onClick={() => navegarPara(0)}
              disabled={state.page === 0}
              className="controle-secundario"
            >
              Visão geral
            </button>
            <button
              type="button"
              onClick={() => navegarPara(state.page - 1)}
              disabled={state.page === 0}
              className="controle-secundario"
            >
              Anterior
            </button>
            <button
              type="button"
              onClick={() => navegarPara(state.page + 1)}
              disabled={state.page >= totalPages - 1}
              className="controle-primario"
            >
              Próximo
            </button>
          </nav>
        </div>

        <MeetingPresenterTimer
          timer={state.timer}
          onStart={iniciar}
          onPause={pausar}
          onReset={zerar}
        />
      </section>

      <section className="mt-4 rounded-xl border border-white/10 bg-white/[0.025] p-5 sm:p-6">
        {currentPage.tipo === 'overview' ? (
          <PresenterOverview plan={plan} />
        ) : currentPage.tipo === 'chapter' && currentChapter && currentGuide ? (
          <PresenterChapter
            chapter={currentChapter}
            guide={currentGuide}
            evidenceIndex={state.evidence.index}
            evidenceOpen={state.evidence.open}
            onEvidenceIndexChange={selecionarEvidencia}
            onToggleEvidence={alternarEvidencia}
          />
        ) : (
          <PresenterCloseout closeout={plan.closeout} />
        )}
      </section>
    </div>
  );
}

function PresenterOverview({ plan }: { plan: MeetingPlan }) {
  return (
    <div className="grid gap-5 lg:grid-cols-2">
      <PrivateSection title="Abertura sugerida">
        <p className="text-sm leading-7 text-slate-200">
          {plan.presenterGuide.opening.script}
        </p>
        <p className="mt-3 text-xs text-slate-400">
          Tempo sugerido: {plan.presenterGuide.opening.plannedSeconds}s
        </p>
      </PrivateSection>

      <PrivateSection title="Agenda">
        <ol className="space-y-2 text-sm leading-6 text-slate-300">
          <li>Visão geral · {plan.timing.overviewMinutes} min</li>
          {plan.chapters.map((chapter) => (
            <li key={chapter.id}>
              {chapter.title} · {chapter.plannedMinutes} min
            </li>
          ))}
          <li>Evidências guiadas · {plan.timing.guidedEvidenceMinutes} min</li>
          <li>Fechamento · {plan.timing.closeoutMinutes} min</li>
          <li className="font-semibold text-white">Total · {plan.timing.totalMinutes} min</li>
        </ol>
      </PrivateSection>
    </div>
  );
}

type PresenterChapterProps = {
  chapter: MeetingPlan['chapters'][number];
  guide: MeetingPlan['presenterGuide']['chapters'][number];
  evidenceIndex: number;
  evidenceOpen: boolean;
  onEvidenceIndexChange: (index: number) => void;
  onToggleEvidence: () => void;
};

function PresenterChapter({
  chapter,
  guide,
  evidenceIndex,
  evidenceOpen,
  onEvidenceIndexChange,
  onToggleEvidence,
}: PresenterChapterProps) {
  const selectedEvidence = chapter.evidence[evidenceIndex] ?? chapter.evidence[0];

  return (
    <div>
      <p className="text-xs font-semibold uppercase tracking-[0.16em] text-cyan-300">
        Capítulo · {chapter.plannedMinutes} min planejados
      </p>
      <h2 className="mt-2 text-3xl font-semibold text-white">{chapter.title}</h2>

      <div className="mt-6 grid gap-4 lg:grid-cols-2">
        <PrivateSection title="Narrativa segura">
          <p className="text-sm leading-7 text-slate-200">{guide.safeNarrative}</p>
        </PrivateSection>

        <PrivateSection title="Ponte produto-técnica">
          <p className="text-sm leading-7 text-slate-200">
            {guide.productToTechnicalBridge}
          </p>
        </PrivateSection>

        <PrivateSection title="Afirmações a evitar" tone="warning">
          <ul className="space-y-2 text-sm leading-6 text-amber-100/90">
            {guide.avoidClaims.map((claim, index) => (
              <li key={`${claim}-${index}`}>• {claim}</li>
            ))}
          </ul>
        </PrivateSection>

        <PrivateSection title="Próxima transição">
          <p className="text-sm leading-7 text-slate-200">{guide.nextTransition}</p>
        </PrivateSection>
      </div>

      <PrivateSection title="Perguntas prováveis e respostas seguras" className="mt-4">
        {chapter.likelyQuestions.length > 0 ? (
          <div className="space-y-3">
            {chapter.likelyQuestions.map((item, index) => (
              <article
                key={`${item.question}-${index}`}
                className="rounded-lg border border-white/10 bg-black/10 p-4"
              >
                <h3 className="text-sm font-semibold text-white">{item.question}</h3>
                <p className="mt-2 text-sm leading-6 text-slate-300">{item.safeAnswer}</p>
              </article>
            ))}
          </div>
        ) : (
          <p className="text-sm text-slate-400">Nenhuma pergunta provável registrada.</p>
        )}
      </PrivateSection>

      <PrivateSection title="Evidências e seleção" className="mt-4">
        <div className="flex flex-wrap gap-2">
          {chapter.evidence.map((evidence, index) => (
            <button
              key={`${evidence.commit}-${evidence.path}-${index}`}
              type="button"
              aria-pressed={index === evidenceIndex}
              onClick={() => onEvidenceIndexChange(index)}
              className={`rounded-lg border px-3 py-2 text-left text-sm ${
                index === evidenceIndex
                  ? 'border-cyan-300/50 bg-cyan-300/15 text-cyan-50'
                  : 'border-white/10 bg-white/[0.035] text-slate-300'
              }`}
            >
              {evidence.label}
            </button>
          ))}
        </div>

        <div className="mt-4 rounded-lg border border-white/10 bg-black/10 p-4">
          <p className="font-medium text-white">{selectedEvidence.label}</p>
          <p className="mt-2 break-all font-mono text-xs text-slate-400">
            {selectedEvidence.commit.slice(0, 7)} · {selectedEvidence.path}
          </p>
          <button
            type="button"
            onClick={onToggleEvidence}
            aria-label={
              evidenceOpen
                ? 'Fechar evidência na apresentação'
                : 'Abrir evidência selecionada na apresentação'
            }
            className="controle-secundario mt-4"
          >
            {evidenceOpen
              ? 'Fechar evidência na apresentação'
              : 'Abrir evidência selecionada'}
          </button>
        </div>
      </PrivateSection>
    </div>
  );
}

function PresenterCloseout({ closeout }: { closeout: MeetingPlan['closeout'] }) {
  const groups = [
    { title: 'Confirmado', items: closeout.confirmed },
    { title: 'Pendente', items: closeout.pending },
    { title: 'Bloqueado', items: closeout.blocked },
    { title: 'Próximas ações', items: closeout.nextActions },
  ];

  return (
    <div>
      <p className="text-xs font-semibold uppercase tracking-[0.16em] text-cyan-300">
        Fechamento
      </p>
      <h2 className="mt-2 text-3xl font-semibold text-white">Síntese para encerrar</h2>
      <div className="mt-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {groups.map((group) => (
          <PrivateSection key={group.title} title={group.title}>
            {group.items.length > 0 ? (
              <ul className="space-y-2 text-sm leading-6 text-slate-300">
                {group.items.map((item, index) => (
                  <li key={`${group.title}-${index}`}>• {item}</li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-slate-400">Nenhum item registrado.</p>
            )}
          </PrivateSection>
        ))}
      </div>
    </div>
  );
}

function PrivateSection({
  title,
  children,
  className = '',
  tone = 'default',
}: {
  title: string;
  children: ReactNode;
  className?: string;
  tone?: 'default' | 'warning';
}) {
  return (
    <section
      className={`rounded-xl border p-4 ${
        tone === 'warning'
          ? 'border-amber-300/25 bg-amber-300/[0.055]'
          : 'border-white/10 bg-white/[0.025]'
      } ${className}`}
    >
      <h2 className="text-sm font-semibold text-white">{title}</h2>
      <div className="mt-3">{children}</div>
    </section>
  );
}
