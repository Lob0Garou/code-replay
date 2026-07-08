export type MotivoErroData = 'formato' | 'calendario';

const ESPACOS_REPETIDOS = /\s+/g;
const SEPARADOR_SOLTO = /\s*\/\s*/g;

export function normalizarDataEntrada(valor: string): string {
  return valor
    .normalize('NFKC')
    .replace(ESPACOS_REPETIDOS, ' ')
    .replace(SEPARADOR_SOLTO, '/')
    .trim();
}

export function criarErroData(motivo: MotivoErroData, valor: string): Error {
  if (motivo === 'calendario') {
    return new Error(`Data inexistente no calendário: ${valor}`);
  }

  return new Error(`Data em formato inválido: ${valor}`);
}

export function explicarFormato(): string {
  return [
    'Informe uma data brasileira no formato DD/MM/AAAA.',
    'Dias e meses podem ter um ou dois dígitos.',
    'Espaços ao redor das barras são tolerados.',
  ].join(' ');
}

export function criarExemploHoje(agora: Date): string {
  const dia = String(agora.getUTCDate()).padStart(2, '0');
  const mes = String(agora.getUTCMonth() + 1).padStart(2, '0');
  const ano = String(agora.getUTCFullYear());

  return `${dia}/${mes}/${ano}`;
}

export const exemplosNormalizacao = [
  [' 08 / 07 / 2026 ', '08/07/2026'],
  ['1/1/2026', '1/1/2026'],
  ['３１/１２/２０２６', '31/12/2026'],
] as const;
