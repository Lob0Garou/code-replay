import type { Arquivo } from '../../../../src/shared/session-schema.ts';

const statusClasses: Record<Arquivo['status'], string> = {
  A: 'bg-emerald-400',
  M: 'bg-cyan-400',
  D: 'bg-rose-400',
  R: 'bg-amber-400',
};

const statusTexto: Record<Arquivo['status'], string> = {
  A: 'adicionado',
  M: 'modificado',
  D: 'removido',
  R: 'renomeado',
};

type FileTabsProps = {
  arquivos: Arquivo[];
  ativo: number;
  onSelecionar: (indice: number) => void;
};

function nomeArquivo(caminho: string): string {
  return caminho.split('/').at(-1) ?? caminho;
}

function statsArquivo(arquivo: Arquivo) {
  return arquivo.hunks.reduce(
    (acumulado, hunk) => {
      for (const linha of hunk.linhas) {
        if (linha.tipo === 'add') {
          acumulado.adicoes += 1;
        }

        if (linha.tipo === 'del') {
          acumulado.remocoes += 1;
        }
      }

      return acumulado;
    },
    { adicoes: 0, remocoes: 0 },
  );
}

export function FileTabs({ arquivos, ativo, onSelecionar }: FileTabsProps) {
  if (arquivos.length <= 1) {
    return null;
  }

  return (
    <div className="flex min-h-12 items-center gap-2 overflow-x-auto border-b border-white/10 bg-[#0c111b]/95 px-3 py-2">
      {arquivos.map((arquivo, indice) => {
        const selecionado = indice === ativo;
        const stats = statsArquivo(arquivo);

        return (
          <button
            key={`${arquivo.status}:${arquivo.caminho}`}
            type="button"
            onClick={() => onSelecionar(indice)}
            className={`group flex max-w-[19rem] shrink-0 items-center gap-2 rounded-md border px-3 py-2 text-left text-xs transition ${
              selecionado
                ? 'border-cyan-300/50 bg-cyan-300/10 text-white'
                : 'border-white/10 bg-white/[0.03] text-slate-300 hover:border-white/20 hover:bg-white/[0.06]'
            }`}
            title={`${arquivo.caminho} (${statusTexto[arquivo.status]})`}
          >
            <span
              className={`h-2 w-2 rounded-full ${statusClasses[arquivo.status]}`}
              aria-hidden="true"
            />
            <span className="min-w-0 truncate font-medium">{nomeArquivo(arquivo.caminho)}</span>
            <span className="rounded border border-white/10 bg-black/20 px-1.5 py-0.5 font-mono text-[11px] text-slate-300">
              +{stats.adicoes} -{stats.remocoes}
            </span>
          </button>
        );
      })}
    </div>
  );
}
