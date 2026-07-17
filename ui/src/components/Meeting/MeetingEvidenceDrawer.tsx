import { ArrowLeft } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';

import { useReplayStore } from '../../state/replayStore';
import { CodeViewer } from '../CodePane/CodeViewer';
import {
  INITIAL_MEETING_EVIDENCE_ALIGNMENT,
  resolveMeetingEvidenceAlignment,
} from './meetingEvidenceAlignment';

import type { PublicMeetingChapter } from '../../../../src/shared/meeting-plan-schema.ts';
import type { Sessao } from '../../../../src/shared/session-schema.ts';
import type { KeyboardEvent } from 'react';

type MeetingEvidenceDrawerProps = {
  open: boolean;
  chapter: PublicMeetingChapter | null;
  session: Sessao;
  evidenceIndex: number;
  onEvidenceIndexChange: (index: number) => void;
  onClose: () => void;
  onRestoreFocusFallback: () => void;
};

const FOCUSABLE_SELECTOR = [
  'a[href]',
  'button:not([disabled])',
  'input:not([disabled])',
  'select:not([disabled])',
  'textarea:not([disabled])',
  '[tabindex]:not([tabindex="-1"])',
  '[contenteditable="true"]',
].join(',');

function canRestoreFocus(element: HTMLElement | null): element is HTMLElement {
  return Boolean(
    element?.isConnected &&
      element.matches(FOCUSABLE_SELECTOR) &&
      element.tabIndex >= 0 &&
      !element.matches(':disabled') &&
      element.getAttribute('aria-disabled') !== 'true' &&
      !element.closest('[hidden], [aria-hidden="true"], [inert]'),
  );
}

export function MeetingEvidenceDrawer({
  open,
  chapter,
  session,
  evidenceIndex,
  onEvidenceIndexChange,
  onClose,
  onRestoreFocusFallback,
}: MeetingEvidenceDrawerProps) {
  const panelRef = useRef<HTMLElement | null>(null);
  const closeButtonRef = useRef<HTMLButtonElement | null>(null);
  const returnFocusRef = useRef<HTMLElement | null>(null);
  const [evidenceAlignment, setEvidenceAlignment] = useState(
    INITIAL_MEETING_EVIDENCE_ALIGNMENT,
  );
  const passoAtual = useReplayStore((state) => state.passoAtual);
  const arquivoAtivo = useReplayStore((state) => state.arquivoAtivo);

  const selectedEvidence = chapter?.evidence[evidenceIndex] ?? null;
  const stepIndex = selectedEvidence
    ? session.passos.findIndex(
        (step) => step.id.toLowerCase() === selectedEvidence.commit.toLowerCase(),
      )
    : -1;
  const fileIndex =
    selectedEvidence && stepIndex >= 0
      ? session.passos[stepIndex].arquivos.findIndex(
          (file) => file.caminho === selectedEvidence.path,
        )
      : -1;
  const resolved = stepIndex >= 0 && fileIndex >= 0;
  const displayedStep = resolved ? (session.passos[passoAtual] ?? null) : null;
  const displayedFile = displayedStep
    ? (displayedStep.arquivos[arquivoAtivo] ?? displayedStep.arquivos[0] ?? null)
    : null;
  const selectedEvidenceKey =
    chapter && selectedEvidence
      ? `${chapter.id}:${evidenceIndex}:${selectedEvidence.commit.toLowerCase()}:${selectedEvidence.path}`
      : null;
  const displayedStepMatchesSelected = Boolean(
    selectedEvidence &&
      displayedStep &&
      displayedStep.id.toLowerCase() === selectedEvidence.commit.toLowerCase(),
  );
  const displayedFileMatchesSelected = Boolean(
    selectedEvidence && displayedFile && displayedFile.caminho === selectedEvidence.path,
  );
  const displayingCuratedReference = Boolean(
    displayedStepMatchesSelected && displayedFileMatchesSelected,
  );
  const { nextState, evidenceAlignmentPending, showCodeViewer } =
    resolveMeetingEvidenceAlignment(evidenceAlignment, {
      open,
      selectedEvidenceKey,
      targetResolved: resolved,
      displayedStepMatchesSelected,
      displayedFileMatchesSelected,
    });

  if (
    evidenceAlignment.selectionKey !== nextState.selectionKey ||
    evidenceAlignment.aligned !== nextState.aligned
  ) {
    setEvidenceAlignment(nextState);
  }

  useEffect(() => {
    if (!open) {
      return;
    }

    const activeElement = document.activeElement;
    returnFocusRef.current = activeElement instanceof HTMLElement ? activeElement : null;

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const frame = requestAnimationFrame(() => {
      closeButtonRef.current?.focus();
    });

    return () => {
      cancelAnimationFrame(frame);
      document.body.style.overflow = previousOverflow;

      if (canRestoreFocus(returnFocusRef.current)) {
        returnFocusRef.current.focus();
      } else {
        onRestoreFocusFallback();
      }

      returnFocusRef.current = null;
    };
  }, [onRestoreFocusFallback, open]);

  function handleKeyDown(event: KeyboardEvent<HTMLElement>) {
    if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      onClose();
      return;
    }

    if (event.key !== 'Tab') {
      return;
    }

    const panel = panelRef.current;

    if (!panel) {
      return;
    }

    const focusableElements = Array.from(
      panel.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR),
    ).filter((element) => element.getAttribute('aria-hidden') !== 'true');

    if (focusableElements.length === 0) {
      event.preventDefault();
      panel.focus();
      return;
    }

    const firstElement = focusableElements[0];
    const lastElement = focusableElements.at(-1) ?? firstElement;
    const activeElement = document.activeElement;
    const focusIsInside = activeElement instanceof Node && panel.contains(activeElement);

    if (event.shiftKey && (!focusIsInside || activeElement === firstElement)) {
      event.preventDefault();
      lastElement.focus();
      return;
    }

    if (!event.shiftKey && (!focusIsInside || activeElement === lastElement)) {
      event.preventDefault();
      firstElement.focus();
    }
  }

  function selectEvidence(index: number) {
    onEvidenceIndexChange(index);
  }

  if (!open || !chapter) {
    return null;
  }

  return (
    <div
      data-testid="meeting-evidence"
      className="fixed inset-0 z-50 flex justify-end bg-black/70 backdrop-blur-sm"
    >
      <button
        type="button"
        tabIndex={-1}
        aria-label="Fechar evidências"
        onClick={onClose}
        className="absolute inset-0 cursor-default"
      />

      <aside
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="meeting-evidence-title"
        tabIndex={-1}
        onKeyDown={handleKeyDown}
        className="relative z-10 flex h-screen w-[92vw] max-w-[1100px] min-w-0 flex-col border-l border-white/10 bg-[#080d15] shadow-2xl shadow-black/70"
      >
        <header className="flex min-w-0 flex-wrap items-center justify-between gap-4 border-b border-white/10 px-4 py-4 sm:px-6">
          <div className="min-w-0">
            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-cyan-300">
              Evidências curadas
            </p>
            <h2 id="meeting-evidence-title" className="mt-1 truncate text-xl font-semibold text-white">
              {chapter.title}
            </h2>
          </div>
          <button
            ref={closeButtonRef}
            type="button"
            onClick={onClose}
            className="controle-secundario shrink-0"
          >
            <ArrowLeft className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>Voltar ao capítulo</span>
          </button>
        </header>

        <div
          className="flex min-w-0 shrink-0 gap-2 overflow-x-auto border-b border-white/10 px-4 py-3 sm:px-6"
          role="group"
          aria-label="Evidências disponíveis"
        >
          {chapter.evidence.map((evidence, index) => {
            const selected = index === evidenceIndex;

            return (
              <button
                key={`${evidence.commit}-${evidence.path}-${evidence.symbol ?? 'sem-simbolo'}-${index}`}
                type="button"
                aria-pressed={selected}
                onClick={() => selectEvidence(index)}
                className={`shrink-0 rounded-lg border px-3 py-2 text-left text-sm transition ${
                  selected
                    ? 'border-cyan-300/50 bg-cyan-300/15 text-cyan-50'
                    : 'border-white/10 bg-white/[0.035] text-slate-300 hover:border-white/20 hover:bg-white/[0.06]'
                }`}
              >
                <span className="font-medium">{evidence.label}</span>
                <span className="mt-1 block font-mono text-[11px] text-slate-400">
                  {evidence.commit.slice(0, 7)}
                </span>
              </button>
            );
          })}
        </div>

        <section className="grid min-w-0 shrink-0 gap-3 border-b border-white/10 px-4 py-3 sm:grid-cols-2 sm:px-6">
          {selectedEvidence ? (
            <div className="min-w-0 rounded-lg border border-cyan-300/15 bg-cyan-300/[0.035] p-3">
              <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-cyan-300">
                Referência curada
              </p>
              <p className="mt-1 break-words font-medium text-slate-100">
                {selectedEvidence.label}
              </p>
              <div className="mt-2 flex min-w-0 flex-wrap gap-x-4 gap-y-1 font-mono text-xs leading-5 text-slate-400">
                <span>{selectedEvidence.commit.slice(0, 7)}</span>
                <span className="min-w-0 break-all">{selectedEvidence.path}</span>
                {selectedEvidence.symbol && displayingCuratedReference ? (
                  <span className="min-w-0 break-all text-cyan-200">{selectedEvidence.symbol}</span>
                ) : null}
              </div>
            </div>
          ) : null}

          <div className="min-w-0 rounded-lg border border-white/10 bg-white/[0.025] p-3">
            <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-slate-500">
              Em exibição
            </p>
            {displayedStep && displayedFile ? (
              <div className="mt-2 flex min-w-0 flex-wrap gap-x-4 gap-y-1 font-mono text-xs leading-5 text-slate-300">
                <span>{displayedStep.id.slice(0, 7)}</span>
                <span className="min-w-0 break-all">{displayedFile.caminho}</span>
              </div>
            ) : (
              <p className="mt-2 text-sm text-slate-500">Nenhum arquivo em exibição.</p>
            )}
          </div>
        </section>

        <div className="min-h-0 min-w-0 flex-1 p-3 sm:p-4">
          {showCodeViewer ? (
            <CodeViewer
              key={`${selectedEvidence?.commit ?? 'sem-commit'}:${selectedEvidence?.path ?? 'sem-caminho'}`}
              mostrarArquivos
            />
          ) : evidenceAlignmentPending ? (
            <div
              role="status"
              className="flex min-h-40 items-center justify-center rounded-xl border border-cyan-300/20 bg-cyan-300/[0.035] p-5 text-sm text-cyan-100"
            >
              Alinhando evidência…
            </div>
          ) : (
            <div className="rounded-xl border border-rose-400/30 bg-rose-400/10 p-5 text-sm leading-6 text-rose-100">
              <h3 className="font-semibold">Evidência indisponível nesta sessão</h3>
              <p className="mt-2 text-rose-100/80">
                O commit ou o caminho curado não foi encontrado. Volte ao capítulo e valide a
                sessão carregada antes de apresentar este trecho.
              </p>
            </div>
          )}
        </div>
      </aside>
    </div>
  );
}
