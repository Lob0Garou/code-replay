import { ChevronDown } from 'lucide-react';

import { rotuloConfianca } from '../../../../src/study/presenter.ts';

import type { AfirmacaoEstudo, GuiaEstudo } from '../../../../src/shared/study-guide-schema.ts';

function ListaEstudo({ itens }: { itens: AfirmacaoEstudo[] }) {
  if (itens.length === 0) {
    return <p className="text-sm leading-6 text-slate-500">Nenhuma evidência encontrada neste commit.</p>;
  }

  return (
    <ul className="space-y-4">
      {itens.map((item, indice) => (
        <li key={`${item.texto}-${indice}`} className="border-l border-white/10 pl-3">
          <p className="text-sm leading-6 text-slate-300">{item.texto}</p>
          <p className="mt-1 text-[11px] font-medium uppercase tracking-[0.1em] text-slate-500">
            {rotuloConfianca[item.confianca]} · {item.evidencias.length} evidência(s)
          </p>
        </li>
      ))}
    </ul>
  );
}

function Grupo({ titulo, itens }: { titulo: string; itens: AfirmacaoEstudo[] }) {
  return (
    <section className="min-w-0 py-4">
      <h3 className="mb-3 text-xs font-semibold uppercase tracking-[0.14em] text-slate-500">{titulo}</h3>
      <ListaEstudo itens={itens} />
    </section>
  );
}

export function StudyDetails({ guia }: { guia: GuiaEstudo }) {
  const validacoes = [...guia.validacao.testes, ...guia.validacao.verificacoes];

  return (
    <details className="group border-t border-white/10">
      <summary className="flex cursor-pointer list-none items-center justify-between gap-3 py-4 text-sm font-semibold text-slate-200 outline-none transition hover:text-white focus-visible:ring-2 focus-visible:ring-cyan-300/60">
        <span>Aprofundar entendimento</span>
        <span className="flex items-center gap-2 text-xs font-normal text-slate-500">
          regras, limites e validação
          <ChevronDown className="h-4 w-4 transition group-open:rotate-180" />
        </span>
      </summary>
      <div className="grid gap-x-8 border-t border-white/10 pb-2 md:grid-cols-3">
        <Grupo titulo="Regras de negócio" itens={guia.negocio.regras} />
        <Grupo titulo="Limites atuais" itens={guia.negocio.limites} />
        <Grupo titulo="Como validar" itens={validacoes} />
      </div>
    </details>
  );
}
