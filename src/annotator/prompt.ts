import type { Arquivo, Hunk, LinhaDiff, Passo } from '../shared/session-schema.ts';
import type { EntradaAnotacao } from './types.ts';

export const PROMPT_VERSION = 1;

const LIMITE_TOTAL_DIFF = 1500;
const LIMITE_POR_ARQUIVO = 400;

interface EstatisticaArquivo {
  caminho: string;
  caminhoAnterior: string | null;
  status: Arquivo['status'];
  linguagem: string;
  binario: boolean;
  adicoes: number;
  remocoes: number;
}

export function montarPrompt(entrada: EntradaAnotacao): string {
  const { passo } = entrada;
  const estatisticas = passo.arquivos.map(calcularEstatistica);
  const mensagem = passo.mensagem?.trim();

  return [
    `Voce e um revisor tecnico narrando um passo do Code Replay em portugues do Brasil.`,
    '',
    'Contexto do passo:',
    `- Repositorio: ${entrada.repoNome}`,
    `- Branch: ${entrada.branch}`,
    `- Passo: ${entrada.indice}/${entrada.total}`,
    `- Tipo: ${passo.tipo}`,
    `- Timestamp: ${passo.quando}`,
    `- Mensagem/nota: ${mensagem ? normalizarUmaLinha(mensagem) : '(sem mensagem)'}`,
    '- Arquivos:',
    ...estatisticas.map(
      (item) =>
        `  - ${formatarCaminho(item)} (${item.status}, +${item.adicoes} -${item.remocoes})`,
    ),
    '',
    'Visao estatistica completa por arquivo:',
    ...estatisticas.map(formatarLinhaEstatistica),
    '',
    'Diff reconstruido para analise:',
    reconstruirDiffParaPrompt(passo),
    '',
    'Instrucoes de resposta:',
    'Responda APENAS com JSON valido, sem markdown fence, sem texto antes ou depois.',
    'O JSON deve ter exatamente estes 7 campos de conteudo:',
    '{',
    '  "resumo": "string",',
    '  "o_que_mudou": "string",',
    '  "por_que": "string",',
    '  "risco": "baixo|medio|alto",',
    '  "risco_motivo": "string",',
    '  "impacto": "string",',
    '  "categoria": "feature|fix|refactor|config|test|docs|style|chore"',
    '}',
    '- resumo: ate 140 caracteres, concreto e sem filler.',
    '- o_que_mudou: descreva as mudancas observaveis no diff.',
    '- por_que: infira a motivacao a partir da mensagem e dos arquivos, sem inventar contexto externo.',
    '- risco: use somente baixo, medio ou alto.',
    '- risco_motivo: explique objetivamente o principal risco ou por que ele e baixo.',
    '- impacto: descreva o efeito pratico para quem revisa ou usa o codigo.',
    '- categoria: use somente feature, fix, refactor, config, test, docs, style ou chore.',
    'Escreva para um revisor tecnico: seja objetivo, concreto e sem frases genericas.',
  ].join('\n');
}

export function reconstruirDiff(passo: Passo): string {
  return passo.arquivos.map((arquivo) => reconstruirArquivoCompleto(arquivo).join('\n')).join('\n');
}

function reconstruirDiffParaPrompt(passo: Passo): string {
  const blocos = passo.arquivos
    .filter((arquivo) => !ehArtefatoGerado(arquivo.caminho))
    .map((arquivo) => {
      if (arquivo.binario) {
        return [`arquivo binario (status ${arquivo.status}): ${arquivo.caminho}`];
      }

      return truncarLinhas(reconstruirArquivoCompleto(arquivo), LIMITE_POR_ARQUIVO);
    });

  if (blocos.length === 0) {
    return 'Nenhum diff textual incluido; consulte as estatisticas completas acima.';
  }

  const linhas: string[] = [];

  for (const bloco of blocos) {
    const separador = linhas.length > 0 ? 1 : 0;
    const espacoDisponivel = LIMITE_TOTAL_DIFF - linhas.length - separador;

    if (espacoDisponivel <= 0) {
      break;
    }

    if (separador > 0) {
      linhas.push('');
    }

    if (bloco.length <= espacoDisponivel) {
      linhas.push(...bloco);
      continue;
    }

    linhas.push(...truncarLinhas(bloco, espacoDisponivel));
    break;
  }

  return linhas.join('\n');
}

function reconstruirArquivoCompleto(arquivo: Arquivo): string[] {
  const caminhoAntigo = arquivo.caminhoAnterior ?? arquivo.caminho;
  const linhas = [`diff --git a/${caminhoAntigo} b/${arquivo.caminho}`];

  if (arquivo.status === 'R' && arquivo.caminhoAnterior) {
    linhas.push(`rename from ${arquivo.caminhoAnterior}`, `rename to ${arquivo.caminho}`);
  }

  if (arquivo.binario) {
    linhas.push(`arquivo binario (status ${arquivo.status})`);
    return linhas;
  }

  linhas.push(cabecalhoAntigo(arquivo), cabecalhoNovo(arquivo));

  for (const hunk of arquivo.hunks) {
    linhas.push(formatarCabecalhoHunk(hunk));
    linhas.push(...hunk.linhas.map(formatarLinhaDiff));
  }

  return linhas;
}

function cabecalhoAntigo(arquivo: Arquivo): string {
  if (arquivo.status === 'A') {
    return '--- /dev/null';
  }

  return `--- a/${arquivo.caminhoAnterior ?? arquivo.caminho}`;
}

function cabecalhoNovo(arquivo: Arquivo): string {
  if (arquivo.status === 'D') {
    return '+++ /dev/null';
  }

  return `+++ b/${arquivo.caminho}`;
}

function formatarCabecalhoHunk(hunk: Hunk): string {
  return `@@ -${hunk.velhoInicio},${hunk.velhoLinhas} +${hunk.novoInicio},${hunk.novoLinhas} @@`;
}

function formatarLinhaDiff(linha: LinhaDiff): string {
  if (linha.tipo === 'add') {
    return `+${linha.texto}`;
  }

  if (linha.tipo === 'del') {
    return `-${linha.texto}`;
  }

  return ` ${linha.texto}`;
}

function truncarLinhas(linhas: string[], limite: number): string[] {
  if (linhas.length <= limite) {
    return linhas;
  }

  if (limite <= 1) {
    return [`[... ${linhas.length} linhas omitidas ...]`];
  }

  const disponiveis = limite - 1;
  const inicio = Math.ceil(disponiveis / 2);
  const fim = disponiveis - inicio;
  const finais = fim > 0 ? linhas.slice(-fim) : [];
  const omitidas = linhas.length - inicio - fim;

  return [...linhas.slice(0, inicio), `[... ${omitidas} linhas omitidas ...]`, ...finais];
}

function calcularEstatistica(arquivo: Arquivo): EstatisticaArquivo {
  return {
    caminho: arquivo.caminho,
    caminhoAnterior: arquivo.caminhoAnterior,
    status: arquivo.status,
    linguagem: arquivo.linguagem,
    binario: arquivo.binario,
    adicoes: contarLinhas(arquivo, 'add'),
    remocoes: contarLinhas(arquivo, 'del'),
  };
}

function contarLinhas(arquivo: Arquivo, tipo: LinhaDiff['tipo']): number {
  return arquivo.hunks.reduce(
    (total, hunk) => total + hunk.linhas.filter((linha) => linha.tipo === tipo).length,
    0,
  );
}

function formatarLinhaEstatistica(item: EstatisticaArquivo): string {
  const origem = item.caminhoAnterior ? ` (antes: ${item.caminhoAnterior})` : '';
  const natureza = item.binario ? 'binario' : item.linguagem;

  return `- ${item.caminho}${origem} | ${item.status} | +${item.adicoes} -${item.remocoes} | ${natureza}`;
}

function formatarCaminho(item: EstatisticaArquivo): string {
  if (item.caminhoAnterior) {
    return `${item.caminhoAnterior} -> ${item.caminho}`;
  }

  return item.caminho;
}

function normalizarUmaLinha(valor: string): string {
  return valor.replace(/\s+/g, ' ');
}

function ehArtefatoGerado(caminho: string): boolean {
  const normalizado = caminho.replaceAll('\\', '/');
  const nome = normalizado.split('/').at(-1) ?? normalizado;

  return (
    nome === 'package-lock.json' ||
    nome === 'npm-shrinkwrap.json' ||
    nome === 'yarn.lock' ||
    nome === 'pnpm-lock.yaml' ||
    nome.includes('.min.') ||
    normalizado === 'dist' ||
    normalizado.startsWith('dist/') ||
    normalizado.includes('/dist/')
  );
}
