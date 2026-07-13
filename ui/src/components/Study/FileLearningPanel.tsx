import { BookOpen, Layers3 } from 'lucide-react';

import { rotuloCamada, rotuloRelevancia } from '../../../../src/study/presenter.ts';

import type { ArquivoEstudo } from '../../../../src/shared/study-guide-schema.ts';

export function FileLearningPanel({ arquivo }: { arquivo: ArquivoEstudo | null }) {
  if (!arquivo) {
    return null;
  }

  return (
    <section className="border-x border-t border-white/10 bg-[#0d131c] px-5 py-5" aria-label="Guia do arquivo atual">
      <div className="flex min-w-0 flex-wrap items-start justify-between gap-4">
        <div className="min-w-0">
          <p className="text-xs font-semibold uppercase tracking-[0.14em] text-cyan-300">Por que este arquivo existe no commit</p>
          <p className="mt-2 max-w-4xl text-sm leading-6 text-slate-300">{arquivo.explicacao}</p>
        </div>
        <div className="flex shrink-0 flex-wrap gap-2">
          <span className="inline-flex items-center gap-1.5 rounded border border-white/10 px-2 py-1 text-xs text-slate-300">
            <Layers3 className="h-3.5 w-3.5" />
            {rotuloCamada[arquivo.camada]}
          </span>
          <span className="rounded border border-white/10 px-2 py-1 text-xs text-slate-300">
            {rotuloRelevancia[arquivo.relevancia]}
          </span>
        </div>
      </div>

      <div className="mt-4 grid gap-4 border-t border-white/10 pt-4 lg:grid-cols-[0.8fr_1.2fr]">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.12em] text-slate-500">Papel</p>
          <p className="mt-1 text-sm leading-6 text-slate-300">{arquivo.papel}</p>
        </div>
        <div>
          <p className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.12em] text-slate-500">
            <BookOpen className="h-3.5 w-3.5" /> O que aprender aqui
          </p>
          <p className="mt-1 text-sm leading-6 text-slate-300">{arquivo.aprendizado}</p>
        </div>
      </div>
    </section>
  );
}
