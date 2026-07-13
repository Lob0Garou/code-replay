import { ArrowRight } from 'lucide-react';

import { nomeArquivoCurto } from '../../../../src/shared/review-presenter.ts';

import type { GuiaEstudo } from '../../../../src/shared/study-guide-schema.ts';

export function ImplementationFlow({ guia }: { guia: GuiaEstudo }) {
  if (guia.conexoes.length === 0) {
    return null;
  }

  return (
    <section className="border-x border-t border-white/10 bg-[#0d131c] px-5 py-4">
      <h2 className="text-xs font-semibold uppercase tracking-[0.14em] text-slate-500">Como a entrega se conecta</h2>
      <div className="mt-3 flex flex-wrap gap-2">
        {guia.conexoes.map((conexao, indice) => (
          <div
            key={`${conexao.de}-${conexao.para}-${indice}`}
            title={conexao.motivo}
            className="inline-flex min-w-0 items-center gap-2 rounded border border-white/10 px-3 py-2 text-xs text-slate-300"
          >
            <span className="max-w-48 truncate">{nomeArquivoCurto(conexao.de)}</span>
            <ArrowRight className="h-3.5 w-3.5 shrink-0 text-cyan-300" />
            <span className="max-w-48 truncate">{nomeArquivoCurto(conexao.para)}</span>
          </div>
        ))}
      </div>
    </section>
  );
}
