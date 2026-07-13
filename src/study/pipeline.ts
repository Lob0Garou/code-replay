import {
  conteudoGuiaEstudoSchema,
  guiaEstudoSchema,
} from '../shared/study-guide-schema.ts';
import { montarGuiaMecanico } from './presenter.ts';
import { coberturaPromptEstudo, montarPromptEstudo } from './prompt.ts';

import type { GuiaEstudo } from '../shared/study-guide-schema.ts';
import type { EntradaEstudo } from './prompt.ts';

export type ExecutorEstudo = (prompt: string) => Promise<string>;

export type OpcoesGerarGuia = {
  origem: 'codex' | 'claude' | 'mecanica';
  executar: ExecutorEstudo | null;
};

export async function gerarGuiaEstudo(
  entrada: EntradaEstudo,
  opcoes: OpcoesGerarGuia,
): Promise<GuiaEstudo> {
  if (opcoes.origem === 'mecanica' || !opcoes.executar) {
    return montarGuiaMecanico(entrada.passo);
  }

  try {
    const resposta = await opcoes.executar(montarPromptEstudo(entrada));
    const conteudo = conteudoGuiaEstudoSchema.parse(extrairJson(resposta));
    validarReferencias(conteudo, new Set(entrada.passo.arquivos.map((arquivo) => arquivo.caminho)));

    return guiaEstudoSchema.parse({
      ...conteudo,
      passoId: entrada.passo.id,
      metadados: {
        origem: opcoes.origem,
        cobertura: coberturaPromptEstudo(entrada.passo),
        geradoEm: new Date().toISOString(),
      },
    });
  } catch {
    return montarGuiaMecanico(entrada.passo);
  }
}

function extrairJson(resposta: string): unknown {
  const inicio = resposta.indexOf('{');
  const fim = resposta.lastIndexOf('}');

  if (inicio === -1 || fim <= inicio) {
    throw new Error('resposta sem objeto JSON');
  }

  return JSON.parse(resposta.slice(inicio, fim + 1)) as unknown;
}

function validarReferencias(
  conteudo: ReturnType<typeof conteudoGuiaEstudoSchema.parse>,
  caminhosAlterados: Set<string>,
): void {
  const evidencias = [
    ...Object.values(conteudo.produto).flatMap((item) => item.evidencias),
    ...conteudo.negocio.regras.flatMap((item) => item.evidencias),
    ...conteudo.negocio.limites.flatMap((item) => item.evidencias),
    ...conteudo.validacao.testes.flatMap((item) => item.evidencias),
    ...conteudo.validacao.verificacoes.flatMap((item) => item.evidencias),
    ...conteudo.arquivos.flatMap((item) => item.evidencias),
  ];

  for (const evidencia of evidencias) {
    if (!caminhosAlterados.has(evidencia.caminho)) {
      throw new Error(`evidencia fora do commit: ${evidencia.caminho}`);
    }
  }

  for (const arquivo of conteudo.arquivos) {
    if (!caminhosAlterados.has(arquivo.caminho)) {
      throw new Error(`arquivo de estudo fora do commit: ${arquivo.caminho}`);
    }
  }

  for (const conexao of conteudo.conexoes) {
    if (!caminhosAlterados.has(conexao.de) || !caminhosAlterados.has(conexao.para)) {
      throw new Error('conexao referencia arquivo fora do commit');
    }
  }
}
