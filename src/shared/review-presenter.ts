import type { Anotacao, Arquivo, Passo } from './session-schema.ts';

export type FileStats = {
  adicoes: number;
  remocoes: number;
};

export type BlocosPasso = {
  titulo: string;
  oQueMudou: string;
  porQueImporta: string;
  ondeRevisar: string;
  risco: Anotacao['risco'];
  categoria: Anotacao['categoria'];
};

export const statusArquivoTexto = {
  M: 'modificado',
  A: 'adicionado',
  D: 'removido',
  R: 'renomeado',
} satisfies Record<Arquivo['status'], string>;

export const riscoTexto = {
  baixo: 'baixo',
  medio: 'medio',
  alto: 'alto',
} satisfies Record<Anotacao['risco'], string>;

export const categoriaTexto = {
  feature: 'funcionalidade',
  fix: 'correcao',
  refactor: 'refatoracao',
  config: 'configuracao',
  test: 'teste',
  docs: 'documentacao',
  style: 'estilo',
  chore: 'manutencao',
} satisfies Record<Anotacao['categoria'], string>;

export function nomeArquivoCurto(caminho: string): string {
  const partes = caminho.split(/[\\/]/);
  return partes.at(-1) ?? caminho;
}

export function formatarMensagemCurta(mensagem: string | null): string {
  const primeiraLinha = mensagem?.split(/\r?\n/, 1)[0]?.trim();
  return primeiraLinha || 'Sem mensagem de commit';
}

export function statsArquivo(arquivo: Arquivo): FileStats {
  return arquivo.hunks.reduce<FileStats>(
    (stats, hunk) => {
      for (const linha of hunk.linhas) {
        if (linha.tipo === 'add') {
          stats.adicoes += 1;
        }

        if (linha.tipo === 'del') {
          stats.remocoes += 1;
        }
      }

      return stats;
    },
    { adicoes: 0, remocoes: 0 },
  );
}

export function deltaArquivoTexto(arquivo: Arquivo): string {
  const stats = statsArquivo(arquivo);
  return `+${stats.adicoes} -${stats.remocoes}`;
}

export function deltaPassoTexto(passo: Passo): string {
  const arquivosTexto = passo.stats.arquivos === 1 ? 'arquivo alterado' : 'arquivos alterados';
  return `${passo.stats.arquivos} ${arquivosTexto}, com +${passo.stats.adicoes} -${passo.stats.remocoes}.`;
}

export function primeiroArquivoRevisavel(passo: Passo): Arquivo | null {
  return (
    passo.arquivos.find((arquivo) => !arquivo.binario && arquivo.hunks.length > 0) ??
    passo.arquivos.find((arquivo) => !arquivo.binario) ??
    passo.arquivos[0] ??
    null
  );
}

export function montarBlocosPasso(passo: Passo): BlocosPasso {
  if (passo.anotacao) {
    return montarBlocosComAnotacao(passo.anotacao);
  }

  const primeiroArquivo = primeiroArquivoRevisavel(passo);
  const ondeRevisar = primeiroArquivo
    ? `Comece por ${nomeArquivoCurto(primeiroArquivo.caminho)}.`
    : 'Revise os arquivos alterados.';

  return {
    titulo: formatarMensagemCurta(passo.mensagem),
    oQueMudou: deltaPassoTexto(passo),
    porQueImporta:
      'Anotacao da IA ainda nao chegou; use os arquivos e trechos destacados para revisar a mudanca.',
    ondeRevisar,
    risco: 'medio',
    categoria: 'chore',
  };
}

function montarBlocosComAnotacao(anotacao: Anotacao): BlocosPasso {
  return {
    titulo: anotacao.resumo,
    oQueMudou: anotacao.o_que_mudou,
    porQueImporta: anotacao.por_que,
    ondeRevisar: anotacao.impacto,
    risco: anotacao.risco,
    categoria: anotacao.categoria,
  };
}
