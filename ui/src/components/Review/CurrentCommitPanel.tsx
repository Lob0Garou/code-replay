import {
  categoriaTexto,
  deltaPassoTexto,
  montarBlocosPasso,
  riscoTexto,
} from '../../../../src/shared/review-presenter.ts';

import type { Anotacao, Passo } from '../../../../src/shared/session-schema.ts';

const riscoClasses: Record<Anotacao['risco'], string> = {
  baixo: 'border-emerald-400/30 bg-emerald-400/10 text-emerald-100',
  medio: 'border-amber-400/30 bg-amber-400/10 text-amber-100',
  alto: 'border-rose-400/30 bg-rose-400/10 text-rose-100',
};

const categoriaClasses: Record<Anotacao['categoria'], string> = {
  feature: 'border-cyan-400/30 bg-cyan-400/10 text-cyan-100',
  fix: 'border-lime-400/30 bg-lime-400/10 text-lime-100',
  refactor: 'border-violet-400/30 bg-violet-400/10 text-violet-100',
  config: 'border-slate-400/30 bg-slate-400/10 text-slate-100',
  test: 'border-blue-400/30 bg-blue-400/10 text-blue-100',
  docs: 'border-orange-400/30 bg-orange-400/10 text-orange-100',
  style: 'border-pink-400/30 bg-pink-400/10 text-pink-100',
  chore: 'border-zinc-400/30 bg-zinc-400/10 text-zinc-100',
};

function Badge({ children, className }: { children: string; className: string }) {
  return (
    <span
      className={`max-w-full rounded-md border px-2.5 py-1 text-xs font-medium leading-none ${className}`}
    >
      {children}
    </span>
  );
}

function Bloco({ titulo, texto }: { titulo: string; texto: string }) {
  return (
    <section className="min-w-0 rounded-lg border border-white/10 bg-white/[0.035] p-4">
      <h3 className="text-xs font-medium uppercase tracking-[0.14em] text-slate-500">{titulo}</h3>
      <p className="mt-2 break-words text-sm leading-6 text-slate-300">{texto}</p>
    </section>
  );
}

function mensagemCurta(mensagem: string | null): string {
  return mensagem?.split(/\r?\n/, 1)[0]?.trim() || 'Sem mensagem de commit';
}

export function CurrentCommitPanel({ passo }: { passo: Passo }) {
  const blocos = montarBlocosPasso(passo);
  const anotacaoPendente = !passo.anotacao;
  const risco = blocos.risco;
  const categoria = blocos.categoria;
  const arquivosTexto = passo.stats.arquivos === 1 ? '1 arquivo' : `${passo.stats.arquivos} arquivos`;
  const textoRisco =
    passo.anotacao?.risco_motivo ?? `Risco ${riscoTexto[risco]} atribuido automaticamente.`;

  return (
    <article className="min-w-0 rounded-lg border border-white/10 bg-[#101620]/94 p-5">
      <div className="min-w-0">
        <p className="font-mono text-xs font-medium uppercase tracking-[0.14em] text-cyan-200">
          Review guiado #{passo.indice + 1}
        </p>
        <h2 className="mt-2 min-w-0 break-words text-2xl font-semibold leading-8 text-white">
          {blocos.titulo}
        </h2>
        <p className="mt-2 min-w-0 break-words text-sm leading-6 text-slate-400">
          {mensagemCurta(passo.mensagem)}
        </p>
      </div>

      <div className="mt-4 flex min-w-0 flex-wrap gap-2">
        {anotacaoPendente ? (
          <Badge className="border-cyan-300/25 bg-cyan-300/10 text-cyan-100">
            anotacao carregando
          </Badge>
        ) : null}
        <Badge className={riscoClasses[risco]}>{`risco ${riscoTexto[risco]}`}</Badge>
        <Badge className={categoriaClasses[categoria]}>{categoriaTexto[categoria]}</Badge>
        <Badge className="border-white/10 bg-white/[0.035] text-slate-200">{arquivosTexto}</Badge>
        <Badge className="border-white/10 bg-white/[0.035] text-slate-200">
          {deltaPassoTexto(passo)}
        </Badge>
      </div>

      <div className="mt-5 grid min-w-0 gap-3 md:grid-cols-2">
        <Bloco titulo="O que mudou" texto={blocos.oQueMudou} />
        <Bloco titulo="Por que importa" texto={blocos.porQueImporta} />
        <Bloco titulo="Onde revisar" texto={blocos.ondeRevisar} />
        <Bloco titulo="Risco" texto={textoRisco} />
      </div>
    </article>
  );
}
