import type { Arquivo, Hunk, LinhaDiff } from '../shared/session-schema.ts';
import { calcularDestaques } from './highlight-ranges.ts';
import { detectarLinguagem } from './linguagem.ts';

type StatusArquivo = Arquivo['status'];

export interface NumstatEntry {
  caminho: string;
  caminhoAnterior: string | null;
  adicoes: number;
  remocoes: number;
  binario: boolean;
}

interface StatusEntry {
  caminho: string;
  caminhoAnterior: string | null;
  status: StatusArquivo;
}

interface DiffSecao {
  caminho: string;
  caminhoAnterior: string | null;
  statusHint: StatusArquivo | null;
  binario: boolean;
  hunks: Hunk[];
}

function textoNul(valor: string | Buffer): string {
  return Buffer.isBuffer(valor) ? valor.toString('utf8') : valor;
}

function mapearStatus(statusGit: string): StatusArquivo {
  const codigo = statusGit[0];

  if (codigo === 'A' || codigo === 'C') {
    return 'A';
  }

  if (codigo === 'D') {
    return 'D';
  }

  if (codigo === 'R') {
    return 'R';
  }

  return 'M';
}

function removerPrefixoGit(caminho: string): string | null {
  if (caminho === '/dev/null') {
    return null;
  }

  if (caminho.startsWith('a/') || caminho.startsWith('b/')) {
    return caminho.slice(2);
  }

  return caminho;
}

function caminhoDeLinhaArquivo(linha: string): string | null {
  const partes = linha.split(/\s+/);
  const caminho = partes[1];

  if (!caminho) {
    return null;
  }

  return removerPrefixoGit(caminho);
}

function caminhosDoCabecalho(linha: string): { antigo: string; novo: string } | null {
  const match = /^diff --git a\/(.+) b\/(.+)$/.exec(linha);

  if (!match) {
    return null;
  }

  return {
    antigo: match[1],
    novo: match[2],
  };
}

function linhasNormalizadas(diffTexto: string): string[] {
  return diffTexto.split('\n').map((linha) => (linha.endsWith('\r') ? linha.slice(0, -1) : linha));
}

function secoesDiff(diffTexto: string): string[][] {
  const linhas = linhasNormalizadas(diffTexto);
  const secoes: string[][] = [];
  let atual: string[] = [];

  for (const linha of linhas) {
    if (linha.startsWith('diff --git ') && atual.length > 0) {
      secoes.push(atual);
      atual = [linha];
      continue;
    }

    if (linha.startsWith('diff --git ') || atual.length > 0) {
      atual.push(linha);
    }
  }

  if (atual.length > 0) {
    secoes.push(atual);
  }

  return secoes;
}

function parseHunkHeader(linha: string): Hunk | null {
  const match = /^@@ -(\d+)(?:,(\d+))? \+(\d+)(?:,(\d+))? @@/.exec(linha);

  if (!match) {
    return null;
  }

  return {
    velhoInicio: Number(match[1]),
    velhoLinhas: match[2] ? Number(match[2]) : 1,
    novoInicio: Number(match[3]),
    novoLinhas: match[4] ? Number(match[4]) : 1,
    linhas: [],
  };
}

function linhaDiff(linha: string): LinhaDiff | null {
  const prefixo = linha[0];

  if (prefixo === ' ') {
    return { tipo: 'ctx', texto: linha.slice(1) };
  }

  if (prefixo === '+') {
    return { tipo: 'add', texto: linha.slice(1) };
  }

  if (prefixo === '-') {
    return { tipo: 'del', texto: linha.slice(1) };
  }

  return null;
}

function parseSecao(linhas: string[]): DiffSecao | null {
  const header = caminhosDoCabecalho(linhas[0] ?? '');
  let caminho = header?.novo ?? '';
  let caminhoAnterior = header?.antigo ?? null;
  let statusHint: StatusArquivo | null = null;
  let binario = false;
  const hunks: Hunk[] = [];
  let hunkAtual: Hunk | null = null;

  for (const linha of linhas) {
    if (linha.startsWith('rename from ')) {
      caminhoAnterior = linha.slice('rename from '.length);
      statusHint = 'R';
      continue;
    }

    if (linha.startsWith('rename to ')) {
      caminho = linha.slice('rename to '.length);
      statusHint = 'R';
      continue;
    }

    if (linha.startsWith('new file mode ')) {
      statusHint = 'A';
      continue;
    }

    if (linha.startsWith('deleted file mode ')) {
      statusHint = 'D';
      continue;
    }

    if (linha.startsWith('--- ')) {
      const antigo = caminhoDeLinhaArquivo(linha);
      caminhoAnterior = antigo ?? caminhoAnterior;
      continue;
    }

    if (linha.startsWith('+++ ')) {
      const novo = caminhoDeLinhaArquivo(linha);

      if (novo) {
        caminho = novo;
      }
      continue;
    }

    if (linha.startsWith('Binary files ')) {
      binario = true;
      hunkAtual = null;
      continue;
    }

    const novoHunk = parseHunkHeader(linha);

    if (novoHunk) {
      hunks.push(novoHunk);
      hunkAtual = novoHunk;
      continue;
    }

    if (!hunkAtual || linha.startsWith('\\ No newline at end of file')) {
      continue;
    }

    const parsedLinha = linhaDiff(linha);

    if (parsedLinha) {
      hunkAtual.linhas.push(parsedLinha);
    }
  }

  if (!caminho && caminhoAnterior) {
    caminho = caminhoAnterior;
  }

  if (!caminho) {
    return null;
  }

  if (statusHint !== 'R') {
    caminhoAnterior = null;
  }

  return {
    caminho,
    caminhoAnterior,
    statusHint,
    binario,
    hunks,
  };
}

export function parseNameStatus(statusNul: string | Buffer): StatusEntry[] {
  const tokens = textoNul(statusNul).split('\0');
  const entries: StatusEntry[] = [];
  let indice = 0;

  while (indice < tokens.length) {
    const statusGit = tokens[indice];
    indice += 1;

    if (!statusGit) {
      continue;
    }

    const status = mapearStatus(statusGit);

    if (statusGit[0] === 'R' || statusGit[0] === 'C') {
      const anterior = tokens[indice] ?? '';
      const atual = tokens[indice + 1] ?? '';
      indice += 2;
      entries.push({
        caminho: atual,
        caminhoAnterior: statusGit[0] === 'R' ? anterior : null,
        status,
      });
      continue;
    }

    const caminho = tokens[indice] ?? '';
    indice += 1;
    entries.push({
      caminho,
      caminhoAnterior: null,
      status,
    });
  }

  return entries.filter((entry) => entry.caminho.length > 0);
}

export function parseNumstat(numstatNul: string | Buffer): NumstatEntry[] {
  const tokens = textoNul(numstatNul).split('\0');
  const entries: NumstatEntry[] = [];
  let indice = 0;

  while (indice < tokens.length) {
    const token = tokens[indice];
    indice += 1;

    if (!token) {
      continue;
    }

    const [adicoesRaw, remocoesRaw, caminhoRaw = ''] = token.split('\t');
    let caminho = caminhoRaw;
    let caminhoAnterior: string | null = null;

    if (!caminho) {
      caminhoAnterior = tokens[indice] ?? null;
      caminho = tokens[indice + 1] ?? '';
      indice += 2;
    }

    if (!caminho) {
      continue;
    }

    const binario = adicoesRaw === '-' || remocoesRaw === '-';
    entries.push({
      caminho,
      caminhoAnterior,
      adicoes: binario ? 0 : Number(adicoesRaw),
      remocoes: binario ? 0 : Number(remocoesRaw),
      binario,
    });
  }

  return entries;
}

export function resumirNumstat(numstatNul: string | Buffer): {
  arquivos: number;
  adicoes: number;
  remocoes: number;
} {
  const entries = parseNumstat(numstatNul);

  return {
    arquivos: entries.length,
    adicoes: entries.reduce((total, entry) => total + entry.adicoes, 0),
    remocoes: entries.reduce((total, entry) => total + entry.remocoes, 0),
  };
}

export function parseDiffArquivos(
  diffTexto: string,
  statusNul: string | Buffer,
  numstatNul: string | Buffer,
): Arquivo[] {
  const statusEntries = parseNameStatus(statusNul);
  const numstatPorCaminho = new Map(parseNumstat(numstatNul).map((entry) => [entry.caminho, entry]));
  const secoes = secoesDiff(diffTexto).map(parseSecao).filter((secao) => secao !== null);
  const secoesPorCaminho = new Map(secoes.map((secao) => [secao.caminho, secao]));
  const usados = new Set<string>();

  const arquivos = statusEntries.map((entry) => {
    const secao = secoesPorCaminho.get(entry.caminho);
    const numstat = numstatPorCaminho.get(entry.caminho);
    usados.add(entry.caminho);

    const base: Arquivo = {
      caminho: entry.caminho,
      caminhoAnterior: entry.status === 'R' ? entry.caminhoAnterior ?? secao?.caminhoAnterior ?? null : null,
      status: entry.status,
      binario: Boolean(numstat?.binario || secao?.binario),
      linguagem: detectarLinguagem(entry.caminho),
      hunks: numstat?.binario || secao?.binario ? [] : secao?.hunks ?? [],
      linhasDestaque: [],
      marcadoresRemocao: [],
    };
    const destaques = calcularDestaques(base);

    return {
      ...base,
      ...destaques,
    };
  });

  for (const secao of secoes) {
    if (usados.has(secao.caminho)) {
      continue;
    }

    const status = secao.statusHint ?? 'M';
    const base: Arquivo = {
      caminho: secao.caminho,
      caminhoAnterior: status === 'R' ? secao.caminhoAnterior : null,
      status,
      binario: secao.binario,
      linguagem: detectarLinguagem(secao.caminho),
      hunks: secao.binario ? [] : secao.hunks,
      linhasDestaque: [],
      marcadoresRemocao: [],
    };
    const destaques = calcularDestaques(base);
    arquivos.push({
      ...base,
      ...destaques,
    });
  }

  return arquivos;
}
