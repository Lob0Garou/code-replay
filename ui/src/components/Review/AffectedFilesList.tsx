import {
  deltaArquivoTexto,
  nomeArquivoCurto,
  statusArquivoTexto,
} from '../../../../src/shared/review-presenter.ts';
import { rotuloCamada, rotuloRelevancia } from '../../../../src/study/presenter.ts';

import type { Arquivo } from '../../../../src/shared/session-schema.ts';
import type { ArquivoEstudo } from '../../../../src/shared/study-guide-schema.ts';

const statusDotClasses: Record<Arquivo['status'], string> = {
  A: 'bg-emerald-300',
  M: 'bg-amber-300',
  D: 'bg-rose-300',
  R: 'bg-cyan-300',
};

type AffectedFilesListProps = {
  arquivos: Arquivo[];
  estudos: ArquivoEstudo[];
  ativo: number;
  onSelecionar: (indice: number) => void;
};

export function AffectedFilesList({ arquivos, estudos, ativo, onSelecionar }: AffectedFilesListProps) {
  if (arquivos.length === 0) {
    return null;
  }

  const contador = arquivos.length === 1 ? '1 arquivo' : `${arquivos.length} arquivos`;

  return (
    <section className="min-w-0 rounded-lg border border-white/10 bg-[#101620]/94 p-4">
      <header className="flex min-w-0 flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="truncate text-sm font-semibold text-white">Arquivos afetados</h2>
          <p className="mt-1 truncate text-xs font-medium uppercase tracking-[0.14em] text-slate-500">
            Lista de revisao
          </p>
        </div>
        <span className="shrink-0 rounded-md border border-white/10 bg-white/[0.035] px-2.5 py-1 text-xs font-medium text-slate-200">
          {contador}
        </span>
      </header>

      <div className="mt-4 grid min-w-0 gap-px overflow-hidden rounded-lg border border-white/10 bg-white/10 sm:grid-cols-2">
        {arquivos.map((arquivo, indice) => {
          const selecionado = indice === ativo;
          const status = statusArquivoTexto[arquivo.status];
          const estudo = estudos.find((item) => item.caminho === arquivo.caminho);

          return (
            <button
              key={`${arquivo.caminho}-${indice}`}
              type="button"
              title={`${arquivo.caminho} - ${status}`}
              onClick={() => onSelecionar(indice)}
              className={`min-w-0 p-3 text-left transition ${
                selecionado
                  ? 'bg-cyan-300/10 shadow-[inset_3px_0_0_rgba(103,232,249,0.75)]'
                  : 'bg-[#0d131c] hover:bg-white/[0.055]'
              }`}
            >
              <div className="flex min-w-0 items-center gap-2">
                <span
                  className={`h-2 w-2 shrink-0 rounded-full ${statusDotClasses[arquivo.status]}`}
                  aria-hidden="true"
                />
                <span className="min-w-0 flex-1 truncate text-sm font-medium text-slate-100">
                  {nomeArquivoCurto(arquivo.caminho)}
                </span>
                <span className="shrink-0 font-mono text-xs text-slate-400">
                  {deltaArquivoTexto(arquivo)}
                </span>
              </div>

              <div className="mt-2 flex min-w-0 items-center justify-between gap-2">
                <div className="flex min-w-0 flex-wrap gap-1.5">
                  <span className="shrink-0 text-xs font-medium text-slate-400">{status}</span>
                  {estudo ? (
                    <>
                      <span className="text-xs text-slate-600">·</span>
                      <span className="text-xs text-slate-400">{rotuloCamada[estudo.camada]}</span>
                      <span className="text-xs text-slate-600">·</span>
                      <span className="text-xs text-slate-500">{rotuloRelevancia[estudo.relevancia]}</span>
                    </>
                  ) : null}
                </div>
                {selecionado ? (
                  <span className="min-w-0 truncate text-xs font-medium text-cyan-100">em foco</span>
                ) : null}
              </div>
            </button>
          );
        })}
      </div>
    </section>
  );
}
