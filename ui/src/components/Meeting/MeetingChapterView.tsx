import { Braces, ChevronDown, ChevronUp } from 'lucide-react';

import { MeetingActorChips } from './MeetingActorChips';
import { MeetingStatusBadge } from './MeetingStatusBadge';

import type {
  MeetingEvidence,
  PublicMeetingChapter,
} from '../../../../src/shared/meeting-plan-schema.ts';
import type { ReactNode } from 'react';

type MeetingChapterViewProps = {
  chapter: PublicMeetingChapter;
  position: number;
  total: number;
  questionsOpen: boolean;
  onToggleQuestions: () => void;
  onOpenEvidence: () => void;
};

type ChapterBlockProps = {
  title: string;
  children: ReactNode;
  className?: string;
};

type LabeledTextProps = {
  label: string;
  value: string;
  className?: string;
};

function ChapterBlock({ title, children, className = '' }: ChapterBlockProps) {
  return (
    <section className={`min-w-0 rounded-xl border border-white/10 bg-white/[0.025] p-5 ${className}`}>
      <h3 className="text-xs font-semibold uppercase tracking-[0.15em] text-slate-400">{title}</h3>
      <div className="mt-3 min-w-0 break-words text-sm leading-7 text-slate-300">{children}</div>
    </section>
  );
}

function LabeledText({ label, value, className = '' }: LabeledTextProps) {
  return (
    <div className={`min-w-0 ${className}`}>
      <p className="text-xs font-semibold uppercase tracking-[0.12em] text-slate-400">
        {label}
      </p>
      <p className="mt-1 min-w-0 break-words text-sm leading-6 text-slate-300">{value}</p>
    </div>
  );
}

function formatEvidence(evidence: MeetingEvidence): string {
  return [evidence.commit.slice(0, 7), evidence.path, evidence.symbol]
    .filter((part): part is string => Boolean(part))
    .join(' · ');
}

export function MeetingChapterView({
  chapter,
  position,
  total,
  questionsOpen,
  onToggleQuestions,
  onOpenEvidence,
}: MeetingChapterViewProps) {
  const uniqueStatuses = [...new Set(chapter.statuses)];
  const questionsId = `meeting-questions-${chapter.id}`;
  const evidenceLabel = `${chapter.evidence.length} ${
    chapter.evidence.length === 1 ? 'evidência curada' : 'evidências curadas'
  }`;

  return (
    <article
      data-testid="meeting-chapter"
      className="mx-auto w-full max-w-[1600px] min-w-0 overflow-x-hidden px-4 py-8 sm:px-6 lg:py-12"
    >
      <header className="min-w-0 max-w-5xl break-words">
        <p className="text-xs font-semibold uppercase tracking-[0.18em] text-cyan-300">
          Capítulo {position} de {total}
        </p>
        <h2 className="mt-3 text-3xl font-semibold leading-tight tracking-tight text-white sm:text-5xl">
          {chapter.title}
        </h2>
        <p className="mt-4 text-base leading-7 text-slate-300 sm:text-lg">{chapter.objective}</p>
        <div className="mt-5 flex min-w-0 flex-wrap gap-2">
          {uniqueStatuses.map((status) => (
            <MeetingStatusBadge key={status} status={status} />
          ))}
        </div>
      </header>

      <div className="mt-8 grid min-w-0 gap-4 lg:grid-cols-2">
        <ChapterBlock title="1 · Contexto e regra de produto">
          <div className="space-y-5">
            <LabeledText label="Problema" value={chapter.product.problem} />
            <MeetingActorChips actors={chapter.product.affectedActors} />
            <LabeledText label="Regra adotada" value={chapter.product.rule} />
          </div>
        </ChapterBlock>
        <ChapterBlock title="2 · Resposta técnica">
          <div className="space-y-5">
            <LabeledText label="Entrega" value={chapter.delivery} />
            <LabeledText label="Como funciona" value={chapter.mechanism} />
          </div>
        </ChapterBlock>
        <ChapterBlock title="3 · Impacto esperado">
          <div className="space-y-5">
            <LabeledText label="Mudança na jornada" value={chapter.product.journeyChange} />
            <LabeledText label="Benefício esperado" value={chapter.product.expectedImpact} />
            <LabeledText label="Sinal de sucesso" value={chapter.product.successSignal} />
          </div>
        </ChapterBlock>
        <ChapterBlock
          title="4 · Evidência e limite"
          className="border-cyan-400/20 bg-cyan-400/[0.04]"
        >
          <p className="font-medium text-cyan-100">{evidenceLabel}</p>
          <ul className="mt-3 min-w-0 space-y-2 font-mono text-xs leading-5 text-slate-400">
            {chapter.evidence.slice(0, 2).map((evidence, index) => (
              <li
                key={`${evidence.commit}-${evidence.path}-${evidence.symbol ?? 'sem-simbolo'}-${index}`}
                className="min-w-0 break-all"
              >
                {formatEvidence(evidence)}
              </li>
            ))}
          </ul>
          <button
            type="button"
            onClick={onOpenEvidence}
            className="controle-secundario mt-4 max-w-full"
          >
            <Braces className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span className="min-w-0 truncate">Abrir evidências no código</span>
          </button>
          <LabeledText
            label="Limite ou decisão"
            value={chapter.limit}
            className="mt-5 border-t border-amber-300/15 pt-5"
          />
        </ChapterBlock>
      </div>

      <section className="mt-6 min-w-0 overflow-hidden rounded-xl border border-white/10 bg-white/[0.025]">
        <button
          type="button"
          onClick={onToggleQuestions}
          aria-expanded={questionsOpen}
          aria-controls={questionsId}
          className="flex w-full min-w-0 items-center justify-between gap-4 px-5 py-4 text-left text-sm font-semibold text-slate-100 transition hover:bg-white/[0.035]"
        >
          <span className="min-w-0">Perguntas para alinhamento</span>
          {questionsOpen ? (
            <ChevronUp className="h-4 w-4 shrink-0 text-cyan-300" aria-hidden="true" />
          ) : (
            <ChevronDown className="h-4 w-4 shrink-0 text-slate-400" aria-hidden="true" />
          )}
        </button>

        {questionsOpen ? (
          <div id={questionsId} className="border-t border-white/10 px-5 py-5">
            {chapter.likelyQuestions.length > 0 ? (
              <ol className="min-w-0 space-y-5">
                {chapter.likelyQuestions.map((item, index) => (
                  <li key={`${item.question}-${index}`} className="min-w-0 break-words">
                    <p className="font-medium leading-6 text-white">{item.question}</p>
                    <p className="mt-2 text-sm leading-6 text-slate-400">
                      <span className="font-medium text-cyan-200">Resposta segura: </span>
                      {item.safeAnswer}
                    </p>
                  </li>
                ))}
              </ol>
            ) : (
              <p className="text-sm text-slate-400">Nenhuma pergunta registrada.</p>
            )}
          </div>
        ) : null}
      </section>
    </article>
  );
}
