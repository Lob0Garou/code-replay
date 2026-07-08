import type { Anotacao, Sessao } from '../../../../src/shared/session-schema.ts';

type Barra = {
  chave: string;
  rotulo: string;
  valor: number;
  classe: string;
};

const riscoTexto: Record<Anotacao['risco'], string> = {
  baixo: 'baixo',
  medio: 'médio',
  alto: 'alto',
};

const riscoBarra: Record<Anotacao['risco'], string> = {
  baixo: 'bg-emerald-300',
  medio: 'bg-amber-300',
  alto: 'bg-rose-300',
};

const categoriaTexto: Record<Anotacao['categoria'], string> = {
  feature: 'funcionalidade',
  fix: 'correção',
  refactor: 'refatoração',
  config: 'configuração',
  test: 'teste',
  docs: 'documentação',
  style: 'estilo',
  chore: 'manutenção',
};

const categoriaBarra: Record<Anotacao['categoria'], string> = {
  feature: 'bg-cyan-300',
  fix: 'bg-lime-300',
  refactor: 'bg-violet-300',
  config: 'bg-slate-300',
  test: 'bg-blue-300',
  docs: 'bg-orange-300',
  style: 'bg-pink-300',
  chore: 'bg-zinc-300',
};

function duracaoSessao(sessao: Sessao): string {
  const primeiro = sessao.passos[0];
  const ultimo = sessao.passos.at(-1);

  if (!primeiro || !ultimo) {
    return '0 min';
  }

  const minutos = Math.max(0, Math.round((Date.parse(ultimo.quando) - Date.parse(primeiro.quando)) / 60_000));

  if (minutos < 60) {
    return `${minutos} min`;
  }

  const horas = Math.floor(minutos / 60);
  const resto = minutos % 60;

  return `${horas} h ${resto} min`;
}

function montarBarras(sessao: Sessao) {
  const riscos = new Map<Anotacao['risco'], number>();
  const categorias = new Map<Anotacao['categoria'], number>();

  for (const passo of sessao.passos) {
    if (!passo.anotacao) {
      continue;
    }

    riscos.set(passo.anotacao.risco, (riscos.get(passo.anotacao.risco) ?? 0) + 1);
    categorias.set(
      passo.anotacao.categoria,
      (categorias.get(passo.anotacao.categoria) ?? 0) + 1,
    );
  }

  return {
    riscos: Array.from(riscos.entries()).map<Barra>(([risco, valor]) => ({
      chave: risco,
      rotulo: riscoTexto[risco],
      valor,
      classe: riscoBarra[risco],
    })),
    categorias: Array.from(categorias.entries()).map<Barra>(([categoria, valor]) => ({
      chave: categoria,
      rotulo: categoriaTexto[categoria],
      valor,
      classe: categoriaBarra[categoria],
    })),
  };
}

function BarraResumo({ item, total }: { item: Barra; total: number }) {
  const largura = total > 0 ? `${(item.valor / total) * 100}%` : '0%';

  return (
    <div className="space-y-1">
      <div className="flex items-center justify-between gap-3 text-xs">
        <span className="truncate text-slate-300">{item.rotulo}</span>
        <span className="font-mono text-slate-500">{item.valor}</span>
      </div>
      <div className="h-1.5 overflow-hidden rounded-full bg-white/[0.06]">
        <div className={`h-full rounded-full ${item.classe}`} style={{ width: largura }} />
      </div>
    </div>
  );
}

export function SessionStats({ sessao }: { sessao: Sessao }) {
  const arquivosUnicos = new Set(sessao.passos.flatMap((passo) => passo.arquivos.map((arquivo) => arquivo.caminho)));
  const adicoes = sessao.passos.reduce((total, passo) => total + passo.stats.adicoes, 0);
  const remocoes = sessao.passos.reduce((total, passo) => total + passo.stats.remocoes, 0);
  const barras = montarBarras(sessao);
  const totalAnotado = sessao.passos.filter((passo) => passo.anotacao).length;

  return (
    <section className="mb-4 rounded-lg border border-white/10 bg-white/[0.035] p-4">
      <div className="grid grid-cols-2 gap-3">
        <ResumoValor rotulo="passos" valor={String(sessao.passos.length)} />
        <ResumoValor rotulo="arquivos" valor={String(arquivosUnicos.size)} />
        <ResumoValor rotulo="adições" valor={`+${adicoes}`} />
        <ResumoValor rotulo="remoções" valor={`-${remocoes}`} />
      </div>
      <div className="mt-3 rounded-md border border-white/10 bg-black/15 px-3 py-2 text-xs text-slate-400">
        Duração: <span className="font-medium text-slate-200">{duracaoSessao(sessao)}</span>
      </div>

      <div className="mt-4 space-y-4">
        <div>
          <h3 className="text-xs font-semibold uppercase tracking-[0.12em] text-slate-500">
            Risco
          </h3>
          <div className="mt-2 space-y-2">
            {barras.riscos.map((item) => (
              <BarraResumo key={item.chave} item={item} total={totalAnotado} />
            ))}
          </div>
        </div>

        <div>
          <h3 className="text-xs font-semibold uppercase tracking-[0.12em] text-slate-500">
            Categoria
          </h3>
          <div className="mt-2 space-y-2">
            {barras.categorias.map((item) => (
              <BarraResumo key={item.chave} item={item} total={totalAnotado} />
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}

function ResumoValor({ rotulo, valor }: { rotulo: string; valor: string }) {
  return (
    <div className="rounded-md border border-white/10 bg-black/15 px-3 py-2">
      <p className="text-[11px] uppercase tracking-[0.12em] text-slate-500">{rotulo}</p>
      <p className="mt-1 font-mono text-lg text-white">{valor}</p>
    </div>
  );
}
