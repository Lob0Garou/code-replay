import { AlertCircle, ChevronsUpDown, FileWarning } from 'lucide-react';
import { memo, useEffect, useMemo, useRef, useState } from 'react';

import { LIMITE_HIGHLIGHT_LINHAS, tokenizarLinhas } from '../../lib/shiki';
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
  | { tipo: 'carregando'; chave: string }
  | {
      tipo: 'pronto';
      chave: string;
      conteudo: string;
      tokens: TokenLinha[][];
      highlightDesativado: boolean;
    }
  | { tipo: 'binario'; chave: string; bytes: number }
  | { tipo: 'nao-encontrado'; chave: string }
  | { tipo: 'erro'; chave: string; mensagem: string };

type Segmento = { tipo: 'codigo' | 'gap'; inicio: number; fim: number };

// Tokens já calculados por passo:arquivo — revisitar (prev/next/reiniciar/auto-play)
// não paga a tokenização de novo.
const tokenCache = new Map<string, TokenLinha[][]>();

// Modo foco: quantas linhas de contexto ao redor de cada trecho alterado, e a
// "ponte" mínima — buracos menores que isso não valem colapsar, ficam visíveis.
const CONTEXTO_FOCO = 3;
const PONTE_FOCO = 6;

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

// Regiões a exibir no modo foco: cada trecho destacado (e cada marcador de
// remoção) expandido com contexto, com regiões próximas fundidas.
function faixasVisiveis(
  total: number,
  destaques: Array<[number, number]>,
  marcadores: number[],
): Array<[number, number]> {
  const pontos: Array<[number, number]> = [];

  for (const [inicio, fim] of destaques) {
    pontos.push([inicio, fim]);
  }

  for (const apos of marcadores) {
    pontos.push([Math.max(1, apos), Math.min(total, apos + 1)]);
  }

  if (pontos.length === 0) {
    return [[1, total]];
  }

  const expandidas = pontos
    .map(
      ([inicio, fim]): [number, number] => [
        Math.max(1, inicio - CONTEXTO_FOCO),
        Math.min(total, fim + CONTEXTO_FOCO),
      ],
    )
    .sort((a, b) => a[0] - b[0]);

  const fundidas: Array<[number, number]> = [];

  for (const faixa of expandidas) {
    const ultima = fundidas.at(-1);

    if (ultima && faixa[0] <= ultima[1] + 1 + PONTE_FOCO) {
      ultima[1] = Math.max(ultima[1], faixa[1]);
    } else {
      fundidas.push([...faixa]);
    }
  }

  return fundidas;
}

function construirSegmentos(total: number, visiveis: Array<[number, number]>): Segmento[] {
  const segmentos: Segmento[] = [];
  let cursor = 1;

  for (const [inicio, fim] of visiveis) {
    if (inicio > cursor) {
      segmentos.push({ tipo: 'gap', inicio: cursor, fim: inicio - 1 });
    }

    segmentos.push({ tipo: 'codigo', inicio, fim });
    cursor = fim + 1;
  }

  if (cursor <= total) {
    segmentos.push({ tipo: 'gap', inicio: cursor, fim: total });
  }

  return segmentos;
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

const LinhaCodigo = memo(function LinhaCodigo({
  numeroLinha,
  tokens,
  textoLinha,
  destacada,
  ribbonAntes,
}: {
  numeroLinha: number;
  tokens: TokenLinha[];
  textoLinha: string;
  destacada: boolean;
  ribbonAntes: boolean;
}) {
  return (
    <div>
      {ribbonAntes ? <RibbonRemocao /> : null}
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
            ' '
          )}
        </span>
      </div>
    </div>
  );
});

function BotaoGap({
  linhas,
  onExpandir,
}: {
  linhas: number;
  onExpandir: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onExpandir}
      className="group flex w-full items-center gap-3 border-y border-white/5 bg-white/[0.015] px-4 py-1.5 text-left text-xs text-slate-500 transition hover:bg-cyan-300/[0.06] hover:text-cyan-100"
    >
      <ChevronsUpDown className="h-3.5 w-3.5 shrink-0 opacity-60 group-hover:opacity-100" />
      <span className="tabular-nums">
        {linhas} {linhas === 1 ? 'linha inalterada' : 'linhas inalteradas'} — clique para expandir
      </span>
    </button>
  );
}

type CodeViewerProps = {
  mostrarArquivos?: boolean;
};

export function CodeViewer({ mostrarArquivos = true }: CodeViewerProps) {
  const sessao = useReplayStore((estado) => estado.sessao);
  const passoAtual = useReplayStore((estado) => estado.passoAtual);
  const arquivoAtivo = useReplayStore((estado) => estado.arquivoAtivo);
  const setArquivoAtivo = useReplayStore((estado) => estado.setArquivoAtivo);
  const passo = sessao?.passos[passoAtual] ?? null;
  const arquivo = passo?.arquivos[arquivoAtivo] ?? passo?.arquivos[0] ?? null;
  const chaveScroll = arquivo && passo ? `${passo.id}:${arquivo.caminho}` : 'sem-arquivo';
  const [estadoCodigo, setEstadoCodigo] = useState<EstadoCodigo>({
    tipo: 'carregando',
    chave: chaveScroll,
  });
  const [modoFoco, setModoFoco] = useState(true);
  const [gapsAbertos, setGapsAbertos] = useState<Set<number>>(new Set());
  const [chaveAnterior, setChaveAnterior] = useState('sem-arquivo');
  const containerRef = useRef<HTMLDivElement | null>(null);

  const estadoExibido: EstadoCodigo =
    estadoCodigo.chave === chaveScroll
      ? estadoCodigo
      : { tipo: 'carregando', chave: chaveScroll };

  // Trocou de arquivo/passo: recolhe os gaps (os índices não valem entre arquivos).
  // Ajuste de estado durante o render — padrão recomendado, sem effect/cascata.
  if (chaveScroll !== chaveAnterior) {
    setChaveAnterior(chaveScroll);
    setGapsAbertos(new Set());
  }

  useScrollToHighlight(
    containerRef,
    chaveScroll,
    arquivo?.linhasDestaque ?? [],
    estadoCodigo.tipo === 'pronto' && estadoCodigo.chave === chaveScroll,
  );

  useEffect(() => {
    let cancelado = false;

    async function carregarCodigo(
      passoSelecionado: Passo,
      arquivoSelecionado: Arquivo,
      chaveSelecionada: string,
    ) {
      setEstadoCodigo({ tipo: 'carregando', chave: chaveSelecionada });

      try {
        const blob = await buscarBlob(passoSelecionado, arquivoSelecionado);

        if (cancelado) {
          return;
        }

        if (arquivoSelecionado.binario || blob.binario) {
          setEstadoCodigo({
            tipo: 'binario',
            chave: chaveSelecionada,
            bytes: bytesTexto(blob.conteudo),
          });
          return;
        }

        const totalLinhas = blob.conteudo.split('\n').length;
        const highlightDesativado = totalLinhas > LIMITE_HIGHLIGHT_LINHAS;
        let tokens = tokenCache.get(chaveSelecionada);

        if (!tokens) {
          // Arquivo gigante: pular o highlight síncrono (trava a thread) e ir de texto puro.
          tokens = highlightDesativado
            ? []
            : await tokenizarLinhas(blob.conteudo, arquivoSelecionado.linguagem);
          tokenCache.set(chaveSelecionada, tokens);
        }

        if (!cancelado) {
          setEstadoCodigo({
            tipo: 'pronto',
            chave: chaveSelecionada,
            conteudo: blob.conteudo,
            tokens,
            highlightDesativado,
          });
        }
      } catch (error) {
        if (cancelado) {
          return;
        }

        if (error instanceof BlobNaoEncontrado) {
          setEstadoCodigo({ tipo: 'nao-encontrado', chave: chaveSelecionada });
          return;
        }

        const mensagem = error instanceof Error ? error.message : 'Erro desconhecido';
        setEstadoCodigo({ tipo: 'erro', chave: chaveSelecionada, mensagem });
      }
    }

    if (!passo || !arquivo) {
      return;
    }

    void carregarCodigo(passo, arquivo, chaveScroll);

    return () => {
      cancelado = true;
    };
  }, [arquivo, chaveScroll, passo]);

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

  // Só faz sentido focar quando há trechos destacados para isolar.
  const podeFocar = arquivo.linhasDestaque.length > 0;
  const focoAtivo = modoFoco && podeFocar;

  function abrirGap(inicio: number) {
    setGapsAbertos((atual) => {
      const proximo = new Set(atual);
      proximo.add(inicio);
      return proximo;
    });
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
          <div className="flex items-center gap-2">
            {podeFocar ? (
              <div className="flex overflow-hidden rounded-md border border-white/10 text-xs">
                <button
                  type="button"
                  onClick={() => setModoFoco(true)}
                  className={`px-2.5 py-1 font-medium transition ${
                    modoFoco
                      ? 'bg-cyan-300/15 text-cyan-100'
                      : 'bg-transparent text-slate-400 hover:text-slate-200'
                  }`}
                >
                  Só mudanças
                </button>
                <button
                  type="button"
                  onClick={() => setModoFoco(false)}
                  className={`border-l border-white/10 px-2.5 py-1 font-medium transition ${
                    modoFoco
                      ? 'bg-transparent text-slate-400 hover:text-slate-200'
                      : 'bg-cyan-300/15 text-cyan-100'
                  }`}
                >
                  Arquivo inteiro
                </button>
              </div>
            ) : null}
            <span className="rounded-md border border-white/10 bg-white/[0.04] px-2.5 py-1 text-xs font-medium text-slate-300">
              {statusTexto[arquivo.status]}
            </span>
          </div>
        </div>
      </header>

      {mostrarArquivos ? (
        <FileTabs arquivos={passo.arquivos} ativo={arquivoAtivo} onSelecionar={setArquivoAtivo} />
      ) : null}

      <div ref={containerRef} className="min-h-0 flex-1 overflow-auto bg-[#080c13]">
        {arquivo.status === 'D' ? (
          <div className="border-b border-rose-400/20 bg-rose-400/10 px-4 py-2 text-sm font-medium text-rose-100">
            Arquivo removido neste passo
          </div>
        ) : null}

        {estadoExibido.tipo === 'carregando' ? <SkeletonCodigo /> : null}

        {estadoExibido.tipo === 'binario' ? (
          <EstadoCard
            titulo="Arquivo binário"
            texto={`Arquivo binário — ${formatarBytes(estadoExibido.bytes)}.`}
          />
        ) : null}

        {estadoExibido.tipo === 'nao-encontrado' ? (
          <EstadoCard
            titulo="Blob não encontrado"
            texto="Não foi possível carregar o conteúdo deste arquivo para o passo selecionado."
            tipo="erro"
          />
        ) : null}

        {estadoExibido.tipo === 'erro' ? (
          <EstadoCard
            titulo="Falha ao carregar código"
            texto={estadoExibido.mensagem}
            tipo="erro"
          />
        ) : null}

        {estadoExibido.tipo === 'pronto'
          ? (() => {
              const linhas = quebrarLinhas(estadoExibido.conteudo);
              const total = linhas.length;
              const visiveis = focoAtivo
                ? faixasVisiveis(total, arquivo.linhasDestaque, [...linhasRemocao])
                : ([[1, total]] as Array<[number, number]>);
              const segmentos = construirSegmentos(total, visiveis);
              const tokensPorLinha = estadoExibido.tokens;

              return (
                <div
                  className={`py-3 font-mono text-[13px] leading-6 text-slate-300 ${
                    arquivo.status === 'D' ? 'opacity-55 grayscale' : ''
                  }`}
                >
                  {estadoExibido.highlightDesativado ? (
                    <div className="mx-4 mb-2 rounded border border-amber-300/20 bg-amber-300/[0.06] px-3 py-1.5 text-xs text-amber-100/90">
                      Arquivo grande ({total.toLocaleString('pt-BR')} linhas) — destaque de sintaxe
                      desativado para manter o replay fluido.
                    </div>
                  ) : null}
                  {segmentos.map((segmento) => {
                    const expandido = segmento.tipo === 'codigo' || gapsAbertos.has(segmento.inicio);

                    if (!expandido) {
                      return (
                        <BotaoGap
                          key={`gap-${segmento.inicio}`}
                          linhas={segmento.fim - segmento.inicio + 1}
                          onExpandir={() => abrirGap(segmento.inicio)}
                        />
                      );
                    }

                    const numeros: number[] = [];
                    for (let n = segmento.inicio; n <= segmento.fim; n += 1) {
                      numeros.push(n);
                    }

                    return (
                      <div key={`bloco-${segmento.inicio}`}>
                        {numeros.map((numeroLinha) => (
                          <LinhaCodigo
                            key={numeroLinha}
                            numeroLinha={numeroLinha}
                            tokens={tokensPorLinha[numeroLinha - 1] ?? []}
                            textoLinha={linhas[numeroLinha - 1] ?? ''}
                            destacada={estaDestacada(numeroLinha, arquivo.linhasDestaque)}
                            ribbonAntes={linhasRemocao.has(numeroLinha - 1)}
                          />
                        ))}
                      </div>
                    );
                  })}
                  {linhasRemocao.has(total) ? <RibbonRemocao /> : null}
                </div>
              );
            })()
          : null}
      </div>
    </section>
  );
}
