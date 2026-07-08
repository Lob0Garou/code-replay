import { AlertCircle, FileWarning } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';

import { tokenizarLinhas } from '../../lib/shiki';
import { useReplayStore } from '../../state/replayStore';
import { FileTabs } from './FileTabs';
import { useScrollToHighlight } from './useScrollToHighlight';

import type { Arquivo, Passo } from '../../../../src/shared/session-schema.ts';
import type { TokenLinha } from '../../lib/shiki';

type BlobResposta = {
  conteudo: string;
  binario: boolean;
};

type EstadoCodigo =
  | { tipo: 'carregando' }
  | { tipo: 'pronto'; conteudo: string; tokens: TokenLinha[][] }
  | { tipo: 'binario'; bytes: number }
  | { tipo: 'nao-encontrado' }
  | { tipo: 'erro'; mensagem: string };

const blobCache = new Map<string, Promise<BlobResposta>>();

const statusTexto: Record<Arquivo['status'], string> = {
  A: 'adicionado',
  M: 'modificado',
  D: 'removido',
  R: 'renomeado',
};

class BlobNaoEncontrado extends Error {
  constructor() {
    super('Blob não encontrado');
  }
}

function chaveBlob(passo: Passo, arquivo: Arquivo): string {
  return `${passo.id}:${arquivo.caminho}`;
}

function buscarBlob(passo: Passo, arquivo: Arquivo): Promise<BlobResposta> {
  const chave = chaveBlob(passo, arquivo);
  const blobExistente = blobCache.get(chave);

  if (blobExistente) {
    return blobExistente;
  }

  const parametros = new URLSearchParams({
    step: passo.id,
    path: arquivo.caminho,
  });

  const promessa = fetch(`/api/blob?${parametros.toString()}`)
    .then(async (resposta) => {
      if (resposta.status === 404) {
        throw new BlobNaoEncontrado();
      }

      if (!resposta.ok) {
        throw new Error(`HTTP ${resposta.status}`);
      }

      return (await resposta.json()) as BlobResposta;
    })
    .catch((error: unknown) => {
      if (!(error instanceof BlobNaoEncontrado)) {
        blobCache.delete(chave);
      }

      throw error;
    });

  blobCache.set(chave, promessa);
  return promessa;
}

function quebrarLinhas(conteudo: string): string[] {
  const linhas = conteudo.replace(/\r\n/g, '\n').split('\n');

  return linhas.length > 0 ? linhas : [''];
}

function estaDestacada(linha: number, faixas: Array<[number, number]>): boolean {
  return faixas.some(([inicio, fim]) => linha >= inicio && linha <= fim);
}

function formatarBytes(bytes: number): string {
  if (bytes < 1024) {
    return `${bytes} bytes`;
  }

  return `${new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 1 }).format(bytes / 1024)} KB`;
}

function bytesTexto(texto: string): number {
  return new Blob([texto]).size;
}

function RibbonRemocao() {
  return (
    <div className="relative h-2 bg-rose-500/10">
      <div className="absolute left-[4.75rem] right-4 top-1/2 h-px -translate-y-1/2 bg-rose-400/70 shadow-[0_0_12px_rgba(251,113,133,0.35)]" />
    </div>
  );
}

function EstadoCard({
  titulo,
  texto,
  tipo = 'neutro',
}: {
  titulo: string;
  texto: string;
  tipo?: 'neutro' | 'erro';
}) {
  const Icone = tipo === 'erro' ? AlertCircle : FileWarning;

  return (
    <div className="m-4 rounded-lg border border-white/10 bg-white/[0.035] p-5 text-sm text-slate-300">
      <div className="flex items-start gap-3">
        <Icone className={tipo === 'erro' ? 'mt-0.5 h-5 w-5 text-rose-300' : 'mt-0.5 h-5 w-5 text-cyan-300'} />
        <div>
          <h3 className="font-semibold text-white">{titulo}</h3>
          <p className="mt-1 leading-6 text-slate-400">{texto}</p>
        </div>
      </div>
    </div>
  );
}

function SkeletonCodigo() {
  return (
    <div className="space-y-2 p-4">
      {Array.from({ length: 18 }, (_valor, indice) => (
        <div key={indice} className="grid grid-cols-[3.5rem_1fr] gap-4">
          <div className="h-4 rounded bg-white/[0.04]" />
          <div
            className="h-4 rounded bg-white/[0.06]"
            style={{ width: `${72 - (indice % 5) * 9}%` }}
          />
        </div>
      ))}
    </div>
  );
}

function TokenSpan({ token }: { token: TokenLinha }) {
  return <span style={{ color: token.color, backgroundColor: token.bgColor }}>{token.content}</span>;
}

export function CodeViewer() {
  const sessao = useReplayStore((estado) => estado.sessao);
  const passoAtual = useReplayStore((estado) => estado.passoAtual);
  const arquivoAtivo = useReplayStore((estado) => estado.arquivoAtivo);
  const setArquivoAtivo = useReplayStore((estado) => estado.setArquivoAtivo);
  const [estadoCodigo, setEstadoCodigo] = useState<EstadoCodigo>({ tipo: 'carregando' });
  const containerRef = useRef<HTMLDivElement | null>(null);

  const passo = sessao?.passos[passoAtual] ?? null;
  const arquivo = passo?.arquivos[arquivoAtivo] ?? passo?.arquivos[0] ?? null;
  const chaveScroll = arquivo && passo ? `${passo.id}:${arquivo.caminho}` : 'sem-arquivo';

  useScrollToHighlight(containerRef, chaveScroll, arquivo?.linhasDestaque ?? []);

  useEffect(() => {
    let cancelado = false;

    async function carregarCodigo(passoSelecionado: Passo, arquivoSelecionado: Arquivo) {
      setEstadoCodigo({ tipo: 'carregando' });

      try {
        const blob = await buscarBlob(passoSelecionado, arquivoSelecionado);

        if (cancelado) {
          return;
        }

        if (arquivoSelecionado.binario || blob.binario) {
          setEstadoCodigo({ tipo: 'binario', bytes: bytesTexto(blob.conteudo) });
          return;
        }

        const tokens = await tokenizarLinhas(blob.conteudo, arquivoSelecionado.linguagem);

        if (!cancelado) {
          setEstadoCodigo({ tipo: 'pronto', conteudo: blob.conteudo, tokens });
        }
      } catch (error) {
        if (cancelado) {
          return;
        }

        if (error instanceof BlobNaoEncontrado) {
          setEstadoCodigo({ tipo: 'nao-encontrado' });
          return;
        }

        const mensagem = error instanceof Error ? error.message : 'Erro desconhecido';
        setEstadoCodigo({ tipo: 'erro', mensagem });
      }
    }

    if (!passo || !arquivo) {
      return;
    }

    void carregarCodigo(passo, arquivo);

    return () => {
      cancelado = true;
    };
  }, [passo, arquivo]);

  const linhasRemocao = useMemo(
    () => new Set(arquivo?.marcadoresRemocao.map((marcador) => marcador.apos) ?? []),
    [arquivo],
  );

  if (!passo || !arquivo) {
    return (
      <section className="flex h-full min-h-0 flex-col overflow-hidden rounded-lg border border-white/10 bg-[#0c111b]">
        <EstadoCard
          titulo="Nenhum arquivo disponível"
          texto="A sessão carregou sem arquivos para este passo."
        />
      </section>
    );
  }

  return (
    <section className="flex h-full min-h-0 flex-col overflow-hidden rounded-lg border border-white/10 bg-[#0c111b] shadow-2xl shadow-black/30">
      <header className="border-b border-white/10 bg-[#0b1019]/95 px-4 py-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="text-xs font-medium uppercase tracking-[0.14em] text-slate-500">
              Arquivo atual
            </p>
            <h2 className="mt-1 truncate font-mono text-sm text-slate-100">{arquivo.caminho}</h2>
          </div>
          <span className="rounded-md border border-white/10 bg-white/[0.04] px-2.5 py-1 text-xs font-medium text-slate-300">
            {statusTexto[arquivo.status]}
          </span>
        </div>
      </header>

      <FileTabs arquivos={passo.arquivos} ativo={arquivoAtivo} onSelecionar={setArquivoAtivo} />

      <div ref={containerRef} className="min-h-0 flex-1 overflow-auto bg-[#080c13]">
        {arquivo.status === 'D' ? (
          <div className="border-b border-rose-400/20 bg-rose-400/10 px-4 py-2 text-sm font-medium text-rose-100">
            Arquivo removido neste passo
          </div>
        ) : null}

        {estadoCodigo.tipo === 'carregando' ? <SkeletonCodigo /> : null}

        {estadoCodigo.tipo === 'binario' ? (
          <EstadoCard
            titulo="Arquivo binário"
            texto={`Arquivo binário — ${formatarBytes(estadoCodigo.bytes)}.`}
          />
        ) : null}

        {estadoCodigo.tipo === 'nao-encontrado' ? (
          <EstadoCard
            titulo="Blob não encontrado"
            texto="Não foi possível carregar o conteúdo deste arquivo para o passo selecionado."
            tipo="erro"
          />
        ) : null}

        {estadoCodigo.tipo === 'erro' ? (
          <EstadoCard
            titulo="Falha ao carregar código"
            texto={estadoCodigo.mensagem}
            tipo="erro"
          />
        ) : null}

        {estadoCodigo.tipo === 'pronto' ? (
          <div
            className={`py-3 font-mono text-[13px] leading-6 text-slate-300 ${
              arquivo.status === 'D' ? 'opacity-55 grayscale' : ''
            }`}
          >
            {quebrarLinhas(estadoCodigo.conteudo).map((textoLinha, indice) => {
              const numeroLinha = indice + 1;
              const tokens = estadoCodigo.tokens[indice] ?? [];
              const destacada = estaDestacada(numeroLinha, arquivo.linhasDestaque);

              return (
                <div key={numeroLinha}>
                  {linhasRemocao.has(numeroLinha - 1) ? <RibbonRemocao /> : null}
                  <div
                    data-highlight-line={numeroLinha}
                    className={`grid min-w-max grid-cols-[4.75rem_1fr] pr-4 transition-colors ${
                      destacada
                        ? 'border-l-2 border-emerald-300/80 bg-emerald-300/[0.105]'
                        : 'border-l-2 border-transparent hover:bg-white/[0.025]'
                    }`}
                  >
                    <span className="select-none border-r border-white/5 pr-4 text-right text-xs tabular-nums text-slate-600">
                      {numeroLinha}
                    </span>
                    <span className="whitespace-pre pl-4">
                      {tokens.length > 0 ? (
                        tokens.map((token, tokenIndice) => (
                          <TokenSpan key={`${numeroLinha}:${tokenIndice}`} token={token} />
                        ))
                      ) : textoLinha.length > 0 ? (
                        textoLinha
                      ) : (
                        '\u00a0'
                      )}
                    </span>
                  </div>
                </div>
              );
            })}
            {linhasRemocao.has(quebrarLinhas(estadoCodigo.conteudo).length) ? (
              <RibbonRemocao />
            ) : null}
          </div>
        ) : null}
      </div>
    </section>
  );
}
