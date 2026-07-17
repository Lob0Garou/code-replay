import { MeetingActorChips } from './MeetingActorChips';
import { MeetingStatusBadge } from './MeetingStatusBadge';

import type { PublicMeetingPlan } from '../../../../src/shared/meeting-plan-schema.ts';
import type { ReactNode } from 'react';

type MeetingOverviewProps = {
  plan: PublicMeetingPlan;
};

type SummaryCardProps = {
  title: string;
  items: string[];
  toneClass: string;
  markerClass: string;
};

type ProductContextFieldProps = {
  label: string;
  children: ReactNode;
  className?: string;
};

function SummaryCard({ title, items, toneClass, markerClass }: SummaryCardProps) {
  return (
    <article className={`min-w-0 rounded-xl border p-5 ${toneClass}`}>
      <h3 className="text-sm font-semibold text-white">{title}</h3>
      <ul className="mt-4 space-y-3 text-sm leading-6 text-slate-300">
        {items.map((item, index) => (
          <li key={`${title}-${index}`} className="flex min-w-0 gap-3">
            <span className={`mt-2 h-1.5 w-1.5 shrink-0 rounded-full ${markerClass}`} />
            <span className="min-w-0 break-words">{item}</span>
          </li>
        ))}
      </ul>
    </article>
  );
}

function MetadataChip({ children }: { children: ReactNode }) {
  return (
    <span className="min-w-0 max-w-full rounded-full border border-white/10 bg-white/[0.035] px-3 py-1.5 text-xs font-medium text-slate-300">
      {children}
    </span>
  );
}

function ProductContextField({
  label,
  children,
  className = '',
}: ProductContextFieldProps) {
  return (
    <div className={`min-w-0 rounded-lg border border-white/10 bg-black/10 p-4 ${className}`}>
      <p className="text-xs font-semibold uppercase tracking-[0.12em] text-slate-400">
        {label}
      </p>
      <div className="mt-2 min-w-0 break-words text-sm leading-6 text-slate-300">
        {children}
      </div>
    </div>
  );
}

export function MeetingOverview({ plan }: MeetingOverviewProps) {
  const sourceMetadata =
    plan.source.pullRequests.length > 0
      ? plan.source.pullRequests.join(' · ')
      : plan.source.label;
  const chapterLabel = `${plan.chapters.length} ${
    plan.chapters.length === 1 ? 'capítulo' : 'capítulos'
  }`;
  const rangeLabel = `${plan.source.baseRef.slice(0, 7)}..${plan.source.headRef.slice(0, 7)}`;

  return (
    <section
      data-testid="meeting-overview"
      className="mx-auto w-full max-w-[1600px] min-w-0 break-words px-4 py-8 sm:px-6 lg:py-12"
    >
      <div className="min-w-0 max-w-5xl">
        <p className="text-xs font-semibold uppercase tracking-[0.18em] text-cyan-300">
          Resumo executivo
        </p>
        <h2 className="mt-3 text-2xl font-semibold leading-tight tracking-tight text-white sm:text-4xl">
          {plan.subtitle}
        </h2>

        <div className="mt-6 flex min-w-0 flex-wrap gap-2">
          <MetadataChip>{sourceMetadata}</MetadataChip>
          <MetadataChip>{chapterLabel}</MetadataChip>
          <MetadataChip>
            <span className="font-mono">{rangeLabel}</span>
          </MetadataChip>
        </div>
      </div>

      <section className="mt-8 min-w-0 rounded-xl border border-cyan-400/20 bg-cyan-400/[0.035] p-5 sm:p-6">
        <h3 className="text-sm font-semibold uppercase tracking-[0.14em] text-cyan-200">
          Contexto do produto
        </h3>
        <div className="mt-5 grid min-w-0 gap-4 lg:grid-cols-2">
          <ProductContextField label="Problema" className="lg:col-span-2">
            {plan.productContext.problem}
          </ProductContextField>
          <MeetingActorChips
            actors={plan.productContext.affectedActors}
            className="rounded-lg border border-white/10 bg-black/10 p-4"
          />
          <ProductContextField label="Objetivo da entrega">
            {plan.productContext.deliveryObjective}
          </ProductContextField>
          <ProductContextField label="Resultado esperado">
            {plan.productContext.expectedOutcome}
          </ProductContextField>
          <ProductContextField label="Como validar">
            {plan.productContext.validationApproach}
          </ProductContextField>
        </div>
      </section>

      <div className="mt-8 grid min-w-0 gap-4 lg:grid-cols-3">
        <SummaryCard
          title="Entregue"
          items={plan.summary.delivered}
          toneClass="border-emerald-400/20 bg-emerald-400/[0.055]"
          markerClass="bg-emerald-300"
        />
        <SummaryCard
          title="Limites conhecidos"
          items={plan.summary.limits}
          toneClass="border-amber-400/20 bg-amber-400/[0.055]"
          markerClass="bg-amber-300"
        />
        <SummaryCard
          title="Decisões necessárias"
          items={plan.summary.decisions}
          toneClass="border-cyan-400/20 bg-cyan-400/[0.055]"
          markerClass="bg-cyan-300"
        />
      </div>

      <section className="mt-8 min-w-0 rounded-xl border border-white/10 bg-white/[0.025] p-5 sm:p-6">
        <h3 className="text-sm font-semibold uppercase tracking-[0.14em] text-slate-400">
          Validação da entrega
        </h3>
        <ul className="mt-4 divide-y divide-white/10">
          {plan.validation.map((item, index) => (
            <li
              key={`${item.label}-${item.status}-${index}`}
              className="min-w-0 py-4 first:pt-0 last:pb-0"
            >
              <div className="flex min-w-0 flex-wrap items-center gap-2">
                <span className="min-w-0 font-medium text-slate-100">{item.label}</span>
                <MeetingStatusBadge status={item.status} />
              </div>
              <p className="mt-2 min-w-0 break-words text-sm leading-6 text-slate-400">
                {item.note}
              </p>
            </li>
          ))}
        </ul>
      </section>
    </section>
  );
}
