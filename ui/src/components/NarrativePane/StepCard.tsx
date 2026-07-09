import { ChevronDown } from 'lucide-react';
import { useState } from 'react';

import { useReplayStore } from '../../state/replayStore';

import type { Anotacao, Arquivo, Passo } from '../../../../src/shared/session-schema.ts';
import type { KeyboardEvent, MouseEvent } from 'react';

const riscoClasses: Record<Anotacao['risco'], string> = {
  baixo: 'border-emerald-400/30 bg-emerald-400/10 text-emerald-100',
  medio: 'border-amber-400/30 bg-amber-400/10 text-amber-100',
  alto: 'border-rose-400/30 bg-rose-400/10 text-rose-100',
};

const riscoTexto: Record<Anotacao['risco'], string> = {
  baixo: 'baixo',
  medio: 'médio',
  alto: 'alto',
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

function formatarHora(valor: string): string {
  return new Intl.DateTimeFormat('pt-BR', {
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date(valor));
}

function nomeArquivo(caminho: string): string {
  return caminho.split('/').at(-1) ?? caminho;
}

function statusArquivo(arquivo: Arquivo): string {
  const nomes: Record<Arquivo['status'], string> = {
    A: 'adicionado',
    M: 'modificado',
    D: 'removido',
    R: 'renomeado',
  };

  return nomes[arquivo.status];
}

function Badge({ children, className }: { children: string; className: string }) {
  return (
    <span className={`rounded-md border px-2 py-0.5 text-[11px] font-medium ${className}`}>
      {children}
    </span>
  );
}

function TypingIndicator() {
  return (
    <div className="mt-4 flex items-center gap-3 text-sm text-slate-400">
      <span className="flex h-7 items-center gap-1 rounded-full border border-white/10 bg-white/[0.04] px-3">
        <span className="h-1.5 w-1.5 animate-typing-dot rounded-full bg-slate-400" />
        <span className="h-1.5 w-1.5 animate-typing-dot rounded-full bg-slate-400 [animation-delay:120ms]" />
        <span className="h-1.5 w-1.5 animate-typing-dot rounded-full bg-slate-400 [animation-delay:240ms]" />
      </span>
      <span>escrevendo…</span>
    </div>
  );
}

type StepCardProps = {
  passo: Passo;
  atual: boolean;
  onSelecionar: () => void;
};

export function StepCard({ passo, atual, onSelecionar }: StepCardProps) {
  const [aberto, setAberto] = useState(true);
  const irPara = useReplayStore((estado) => estado.irPara);
  const setArquivoAtivo = useReplayStore((estado) => estado.setArquivoAtivo);
  const anotacao = passo.anotacao;

  function selecionarArquivo(evento: MouseEvent<HTMLButtonElement>, indice: number) {
    evento.stopPropagation();
    irPara(passo.indice);
    setArquivoAtivo(indice);
  }

  function alternarAberto(evento: MouseEvent<HTMLButtonElement>) {
    evento.stopPropagation();
    setAberto((valor) => !valor);
  }

  function selecionarPorTeclado(evento: KeyboardEvent<HTMLElement>) {
    if (evento.key === 'Enter' || evento.key === ' ') {
      evento.preventDefault();
      onSelecionar();
    }
  }

  return (
    <article
      role="button"
      tabIndex={0}
      onClick={onSelecionar}
      onKeyDown={selecionarPorTeclado}
      className={`card-entrada rounded-lg border bg-[#101620]/94 p-4 transition ${
        atual
          ? 'border-cyan-300/45 shadow-[0_0_0_1px_rgba(103,232,249,0.18)]'
          : 'border-white/10 hover:border-white/20'
      }`}
    >
      <div className="block w-full text-left">
        <div className="flex items-start justify-between gap-3">
          <div>
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
              <span className="font-mono text-cyan-200">#{passo.indice + 1}</span>
              <span>{formatarHora(passo.quando)}</span>
              <span className="rounded border border-white/10 px-1.5 py-0.5 text-[11px] text-slate-400">
                {passo.tipo}
              </span>
            </div>
            {passo.mensagem ? (
              <p className="mt-2 text-xs leading-5 text-slate-500">{passo.mensagem}</p>
            ) : null}
          </div>
          {atual ? (
            <span className="rounded-full bg-cyan-300/15 px-2 py-0.5 text-[11px] font-medium text-cyan-100">
              atual
            </span>
          ) : null}
        </div>
      </div>

      {anotacao ? (
        <>
          <div className="mt-4 flex flex-wrap gap-2">
            <Badge className={riscoClasses[anotacao.risco]}>{`risco ${riscoTexto[anotacao.risco]}`}</Badge>
            <Badge className={categoriaClasses[anotacao.categoria]}>
              {categoriaTexto[anotacao.categoria]}
            </Badge>
          </div>

          <button
            type="button"
            onClick={alternarAberto}
            className="mt-3 flex w-full items-start justify-between gap-3 text-left"
            aria-expanded={aberto}
          >
            <h3 className="text-base font-semibold leading-6 text-white">{anotacao.resumo}</h3>
            <ChevronDown
              className={`mt-1 h-4 w-4 shrink-0 text-slate-500 transition ${
                aberto ? 'rotate-180' : ''
              }`}
              aria-hidden="true"
            />
          </button>

          {aberto ? (
            <div className="mt-3 space-y-3 text-sm leading-6 text-slate-300">
              <p>{anotacao.o_que_mudou}</p>
              <p className="text-slate-400">{anotacao.por_que}</p>
              <p className="text-slate-400">{anotacao.impacto}</p>
              <p className="text-slate-500">{anotacao.risco_motivo}</p>
            </div>
          ) : null}
        </>
      ) : (
        <TypingIndicator />
      )}

      <div className="mt-4 flex flex-wrap gap-2">
        {passo.arquivos.map((arquivo, indice) => (
          <button
            key={`${passo.id}:${arquivo.caminho}`}
            type="button"
            onClick={(evento) => selecionarArquivo(evento, indice)}
            className="max-w-full truncate rounded-md border border-white/10 bg-white/[0.035] px-2.5 py-1 text-xs text-slate-300 transition hover:border-cyan-300/40 hover:bg-cyan-300/10 hover:text-white"
            title={`${arquivo.caminho} (${statusArquivo(arquivo)})`}
          >
            {nomeArquivo(arquivo.caminho)}
          </button>
        ))}
      </div>
    </article>
  );
}
