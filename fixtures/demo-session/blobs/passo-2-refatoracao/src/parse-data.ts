import { criarErroData, normalizarDataEntrada } from './normalizar-data.ts';

const FORMATO_BR = /^\s*(\d{1,2})\/(\d{1,2})\/(\d{4})\s*$/;
const MILISSEGUNDOS_POR_DIA = 24 * 60 * 60 * 1000;

export interface ParseDataResultado {
  data: Date;
  iso: string;
  componentes: {
    dia: number;
    mes: number;
    ano: number;
  };
}

export function parseDataPtBr(valor: string): ParseDataResultado {
  const entrada = normalizarDataEntrada(valor);
  const match = FORMATO_BR.exec(entrada);

  if (!match) {
    throw criarErroData('formato', valor);
  }

  const [, diaTexto, mesTexto, anoTexto] = match;
  const dia = Number(diaTexto);
  const mes = Number(mesTexto);
  const ano = Number(anoTexto);

  const data = new Date(Date.UTC(ano, mes - 1, dia));
  const dataReal =
    data.getUTCFullYear() === ano &&
    data.getUTCMonth() === mes - 1 &&
    data.getUTCDate() === dia;

  if (!dataReal) {
    throw criarErroData('calendario', valor);
  }

  return {
    data,
    iso: data.toISOString().slice(0, 10),
    componentes: { dia, mes, ano },
  };
}

export function diferencaEmDias(inicio: string, fim: string): number {
  const dataInicio = parseDataPtBr(inicio).data;
  const dataFim = parseDataPtBr(fim).data;
  const diferenca = dataFim.getTime() - dataInicio.getTime();

  return Math.round(diferenca / MILISSEGUNDOS_POR_DIA);
}

export function isDataPtBr(valor: string): boolean {
  try {
    parseDataPtBr(valor);
    return true;
  } catch {
    return false;
  }
}

export const exemplosAceitos = ['08/07/2026', '1/1/2026', '31/12/2026'];

export const mensagemFormato = 'Use datas no formato DD/MM/AAAA.';
