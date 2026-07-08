import { useEffect, useState } from 'react';

import type { Sessao } from '../../src/shared/session-schema.ts';

type EstadoSessao =
  | { status: 'carregando' }
  | { status: 'erro'; mensagem: string }
  | { status: 'pronto'; sessao: Sessao };

type Passo = Sessao['passos'][number];
type Anotacao = NonNullable<Passo['anotacao']>;

const riscoClasses: Record<Anotacao['risco'], string> = {
  baixo: 'border-emerald-400/30 bg-emerald-400/10 text-emerald-200',
  medio: 'border-amber-400/30 bg-amber-400/10 text-amber-200',
  alto: 'border-rose-400/30 bg-rose-400/10 text-rose-200',
};

const categoriaClasses: Record<Anotacao['categoria'], string> = {
  feature: 'border-sky-400/30 bg-sky-400/10 text-sky-200',
  fix: 'border-lime-400/30 bg-lime-400/10 text-lime-200',
  refactor: 'border-violet-400/30 bg-violet-400/10 text-violet-200',
  config: 'border-slate-400/30 bg-slate-400/10 text-slate-200',
  test: 'border-cyan-400/30 bg-cyan-400/10 text-cyan-200',
  docs: 'border-orange-400/30 bg-orange-400/10 text-orange-200',
  style: 'border-pink-400/30 bg-pink-400/10 text-pink-200',
  chore: 'border-zinc-400/30 bg-zinc-400/10 text-zinc-200',
};

export function App() {
  const [estado, setEstado] = useState<EstadoSessao>({ status: 'carregando' });

  useEffect(() => {
    const controller = new AbortController();

    async function carregarSessao() {
      try {
        const resposta = await fetch('/api/session', { signal: controller.signal });

        if (!resposta.ok) {
          throw new Error(`HTTP ${resposta.status}`);
        }

        const sessao = (await resposta.json()) as Sessao;
        setEstado({ status: 'pronto', sessao });
      } catch (error) {
        if (controller.signal.aborted) {
          return;
        }

        const mensagem = error instanceof Error ? error.message : 'Erro desconhecido';
        setEstado({ status: 'erro', mensagem });
      }
    }

    void carregarSessao();

    return () => {
      controller.abort();
    };
  }, []);

  if (estado.status === 'carregando') {
    return <EstadoTela titulo="Carregando sessão" texto="Buscando /api/session..." />;
  }

  if (estado.status === 'erro') {
    return <EstadoTela titulo="Não foi possível carregar" texto={estado.mensagem} />;
  }

  return (
    <main className="min-h-screen bg-[#080b12] text-slate-100">
      <div className="mx-auto flex min-h-screen w-full max-w-5xl flex-col px-5 py-8 sm:px-8">
        <header className="border-b border-white/10 pb-6">
          <p className="text-sm font-medium text-cyan-300">{estado.sessao.repo.nome}</p>
          <h1 className="mt-2 text-4xl font-semibold tracking-normal text-white">Code Replay</h1>
          <p className="mt-3 max-w-2xl text-sm leading-6 text-slate-400">
            Sessão fixture com {estado.sessao.passos.length} passos em {estado.sessao.repo.branch}.
          </p>
        </header>

        <ol className="flex-1 divide-y divide-white/10">
          {estado.sessao.passos.map((passo) => (
            <li key={passo.id}>
              <PassoCard passo={passo} />
            </li>
          ))}
        </ol>

        <footer className="border-t border-white/10 pt-5 text-sm text-slate-500">
          Fase 0 — o replay animado chega na fase 1B
        </footer>
      </div>
    </main>
  );
}

function PassoCard({ passo }: { passo: Passo }) {
  const anotacao = passo.anotacao;
  const titulo = anotacao?.resumo ?? passo.mensagem ?? 'Passo sem descrição';

  return (
    <article className="grid gap-4 py-5 sm:grid-cols-[4rem_1fr]">
      <div className="flex h-11 w-11 items-center justify-center rounded-md border border-white/10 bg-white/5 text-sm font-semibold text-slate-200">
        {passo.indice + 1}
      </div>

      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-2">
          {anotacao ? (
            <>
              <Badge className={riscoClasses[anotacao.risco]}>{`risco ${anotacao.risco}`}</Badge>
              <Badge className={categoriaClasses[anotacao.categoria]}>{anotacao.categoria}</Badge>
            </>
          ) : null}
          <span className="text-sm text-slate-500">
            {passo.stats.arquivos} arquivo{passo.stats.arquivos === 1 ? '' : 's'}
          </span>
        </div>

        <h2 className="mt-3 text-lg font-semibold tracking-normal text-white">{titulo}</h2>
        <p className="mt-2 text-sm leading-6 text-slate-400">
          {passo.mensagem ?? 'Snapshot de sessão sem mensagem de commit.'}
        </p>

        <div className="mt-3 flex flex-wrap gap-2">
          {passo.arquivos.map((arquivo) => (
            <span
              key={`${passo.id}:${arquivo.caminho}`}
              className="rounded-md border border-white/10 bg-white/[0.03] px-2.5 py-1 text-xs text-slate-300"
            >
              {arquivo.status} {arquivo.caminho}
            </span>
          ))}
        </div>
      </div>
    </article>
  );
}

function Badge({ children, className }: { children: string; className: string }) {
  return (
    <span className={`rounded-md border px-2.5 py-1 text-xs font-medium ${className}`}>
      {children}
    </span>
  );
}

function EstadoTela({ titulo, texto }: { titulo: string; texto: string }) {
  return (
    <main className="flex min-h-screen items-center justify-center bg-[#080b12] px-6 text-slate-100">
      <div className="max-w-md text-center">
        <h1 className="text-2xl font-semibold tracking-normal text-white">{titulo}</h1>
        <p className="mt-3 text-sm leading-6 text-slate-400">{texto}</p>
      </div>
    </main>
  );
}
