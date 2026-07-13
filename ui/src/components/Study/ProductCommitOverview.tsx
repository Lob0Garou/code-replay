import { ArrowRight, CheckCircle2, Sparkles } from 'lucide-react';

import { rotuloConfianca } from '../../../../src/study/presenter.ts';

import type { AfirmacaoEstudo, GuiaEstudo } from '../../../../src/shared/study-guide-schema.ts';

function SeloConfianca({ afirmacao }: { afirmacao: AfirmacaoEstudo }) {
  const confirmado = afirmacao.confianca === 'confirmada';

  return (
    <span
      title={`${afirmacao.evidencias.length} evidência(s) vinculada(s)`}
      className={`inline-flex items-center gap-1.5 text-[11px] font-medium uppercase tracking-[0.11em] ${
        confirmado ? 'text-emerald-300' : 'text-amber-300'
      }`}
    >
      {confirmado ? <CheckCircle2 className="h-3.5 w-3.5" /> : <Sparkles className="h-3.5 w-3.5" />}
      {rotuloConfianca[afirmacao.confianca]}
    </span>
  );
}

function Afirmacao({ titulo, afirmacao }: { titulo: string; afirmacao: AfirmacaoEstudo }) {
  return (
    <div className="min-w-0 py-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-xs font-semibold uppercase tracking-[0.14em] text-slate-500">{titulo}</h3>
        <SeloConfianca afirmacao={afirmacao} />
      </div>
      <p className="mt-2 max-w-3xl text-[15px] leading-7 text-slate-200">{afirmacao.texto}</p>
    </div>
  );
}

export function ProductCommitOverview({ guia }: { guia: GuiaEstudo }) {
  return (
    <section className="mt-6 border-t border-white/10" aria-label="Visão de produto do commit">
      <div className="grid min-w-0 divide-y divide-white/10 lg:grid-cols-[1.15fr_0.85fr] lg:divide-x lg:divide-y-0">
        <div className="min-w-0 pr-0 lg:pr-7">
          <Afirmacao titulo="Problema de produto" afirmacao={guia.produto.problema} />
        </div>
        <div className="min-w-0 lg:pl-7">
          <Afirmacao titulo="Capacidade criada" afirmacao={guia.produto.capacidade} />
        </div>
      </div>

      <div className="grid min-w-0 border-t border-white/10 md:grid-cols-[1fr_auto_1fr] md:items-stretch">
        <Afirmacao titulo="Antes" afirmacao={guia.produto.antes} />
        <div className="hidden items-center px-6 text-cyan-300 md:flex" aria-hidden="true">
          <ArrowRight className="h-5 w-5" />
        </div>
        <div className="min-w-0 md:text-right">
          <Afirmacao titulo="Depois" afirmacao={guia.produto.depois} />
        </div>
      </div>

      <div className="border-t border-white/10">
        <Afirmacao titulo="Impacto operacional" afirmacao={guia.produto.impacto} />
      </div>
    </section>
  );
}
