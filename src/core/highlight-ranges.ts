import type { Arquivo, Hunk } from '../shared/session-schema.ts';

type Range = [number, number];

interface Destaques {
  linhasDestaque: Range[];
  marcadoresRemocao: Array<{ apos: number }>;
}

function mesclarRanges(ranges: Range[]): Range[] {
  const ordenados = [...ranges].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const mesclados: Range[] = [];

  for (const range of ordenados) {
    const anterior = mesclados.at(-1);

    if (!anterior || range[0] > anterior[1] + 1) {
      mesclados.push([...range]);
      continue;
    }

    anterior[1] = Math.max(anterior[1], range[1]);
  }

  return mesclados;
}

function marcadorRemocao(hunk: Hunk): { apos: number } | null {
  const temDel = hunk.linhas.some((linha) => linha.tipo === 'del');
  const temAdd = hunk.linhas.some((linha) => linha.tipo === 'add');

  if (!temDel || temAdd) {
    return null;
  }

  let linhaNova = hunk.novoInicio;

  for (const linha of hunk.linhas) {
    if (linha.tipo === 'del') {
      return { apos: Math.max(0, linhaNova - 1) };
    }

    linhaNova += 1;
  }

  return null;
}

export function calcularDestaques(arquivo: Pick<Arquivo, 'status' | 'hunks'>): Destaques {
  if (arquivo.status === 'D') {
    return {
      linhasDestaque: [],
      marcadoresRemocao: [{ apos: 0 }],
    };
  }

  const ranges: Range[] = [];
  const marcadoresRemocao: Array<{ apos: number }> = [];

  for (const hunk of arquivo.hunks) {
    let linhaNova = hunk.novoInicio;

    for (const linha of hunk.linhas) {
      if (linha.tipo === 'add') {
        ranges.push([linhaNova, linhaNova]);
        linhaNova += 1;
        continue;
      }

      if (linha.tipo === 'ctx') {
        linhaNova += 1;
      }
    }

    const marcador = marcadorRemocao(hunk);

    if (marcador) {
      marcadoresRemocao.push(marcador);
    }
  }

  return {
    linhasDestaque: mesclarRanges(ranges),
    marcadoresRemocao,
  };
}
