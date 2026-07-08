import { bundledLanguages, createHighlighter } from 'shiki';

import type { BundledLanguage, Highlighter, ThemedToken } from 'shiki';

const TEMA = 'github-dark-default';
const LINGUAGEM_TEXTO = 'text';

// Acima disso o highlight (síncrono) trava a thread — ex.: package-lock.json com
// milhares de linhas. Arquivos maiores são renderizados em texto puro.
export const LIMITE_HIGHLIGHT_LINHAS = 1500;

export type TokenLinha = ThemedToken;

let highlighterPromise: Promise<Highlighter> | null = null;
const linguagensCarregadas = new Set<string>();

function obterHighlighter(): Promise<Highlighter> {
  highlighterPromise ??= createHighlighter({
    themes: [TEMA],
    langs: [],
  });

  return highlighterPromise;
}

function normalizarLinguagem(linguagem: string): BundledLanguage | typeof LINGUAGEM_TEXTO {
  const chave = linguagem.trim().toLowerCase();

  if (chave in bundledLanguages) {
    return chave as BundledLanguage;
  }

  return LINGUAGEM_TEXTO;
}

async function carregarLinguagem(
  highlighter: Highlighter,
  linguagem: BundledLanguage | typeof LINGUAGEM_TEXTO,
) {
  if (linguagem === LINGUAGEM_TEXTO || linguagensCarregadas.has(linguagem)) {
    return;
  }

  await highlighter.loadLanguage(linguagem);
  linguagensCarregadas.add(linguagem);
}

export async function tokenizarLinhas(
  codigo: string,
  linguagem: string,
): Promise<TokenLinha[][]> {
  const highlighter = await obterHighlighter();
  const linguagemNormalizada = normalizarLinguagem(linguagem);

  await carregarLinguagem(highlighter, linguagemNormalizada);

  return highlighter.codeToTokensBase(codigo, {
    lang: linguagemNormalizada,
    theme: TEMA,
  });
}
