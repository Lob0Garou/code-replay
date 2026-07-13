import { reconstruirDiff } from '../annotator/prompt.ts';

import type { Passo } from '../shared/session-schema.ts';

export type EntradaEstudo = {
  passo: Passo;
  repoNome: string;
  branch: string;
};

const LIMITE_DIFF_ESTUDO = 1_500;

export function montarPromptEstudo(entrada: EntradaEstudo): string {
  const diffCompleto = reconstruirDiff(entrada.passo);
  const linhas = diffCompleto.split('\n');
  const diff = truncarCentro(linhas, LIMITE_DIFF_ESTUDO).join('\n');
  const cobertura = linhas.length > LIMITE_DIFF_ESTUDO ? 'parcial' : 'completa';

  return [
    'Voce e um mentor senior explicando um commit para o proprio desenvolvedor estudar.',
    'Priorize visao de produto, regras observaveis e conexao direta com o codigo.',
    '',
    `Repositorio: ${entrada.repoNome}`,
    `Branch: ${entrada.branch}`,
    `Commit: ${entrada.passo.id}`,
    `Mensagem: ${entrada.passo.mensagem?.trim() || '(sem mensagem)'}`,
    `Cobertura do diff: ${cobertura}`,
    '',
    'Regras de confiabilidade:',
    '- Nao invente contexto externo, usuarios, processos ou integracoes ausentes do commit.',
    '- A mensagem do commit nao e prova suficiente de comportamento; confirme no diff.',
    '- Use confianca "confirmada" apenas quando houver evidencia concreta no diff.',
    '- Use confianca "inferida" quando a conclusao for plausivel, mas nao demonstrada integralmente.',
    '- Toda afirmacao confirmada deve citar pelo menos um caminho alterado neste commit.',
    '- Declare limites, stubs, simulacoes, ausencia de endpoint e lacunas de validacao quando observaveis.',
    '- Explique cada arquivo pelo papel que cumpre na entrega, nao apenas pelo tipo da extensao.',
    '',
    'Responda APENAS com JSON valido, sem markdown e com esta estrutura exata:',
    '{',
    '  "produto": {',
    '    "entrega": <afirmacao>,',
    '    "problema": <afirmacao>,',
    '    "capacidade": <afirmacao>,',
    '    "antes": <afirmacao>,',
    '    "depois": <afirmacao>,',
    '    "impacto": <afirmacao>',
    '  },',
    '  "negocio": { "regras": [<afirmacao>], "limites": [<afirmacao>] },',
    '  "validacao": { "testes": [<afirmacao>], "verificacoes": [<afirmacao>] },',
    '  "arquivos": [{',
    '    "caminho": "string",',
    '    "camada": "dominio|aplicacao|persistencia|migracao|teste|apresentacao|configuracao|documentacao|apoio",',
    '    "relevancia": "principal|suporte|prova",',
    '    "papel": "string", "explicacao": "string", "aprendizado": "string",',
    '    "evidencias": [<evidencia>]',
    '  }],',
    '  "conexoes": [{ "de": "caminho", "para": "caminho", "motivo": "string" }]',
    '}',
    '<afirmacao> = { "texto": "string", "confianca": "confirmada|inferida", "evidencias": [<evidencia>] }',
    '<evidencia> = { "caminho": "arquivo alterado", "simbolo": "nome ou null" }',
    '',
    'Diff do commit:',
    diff,
  ].join('\n');
}

export function coberturaPromptEstudo(passo: Passo): 'completa' | 'parcial' {
  return reconstruirDiff(passo).split('\n').length > LIMITE_DIFF_ESTUDO ? 'parcial' : 'completa';
}

function truncarCentro(linhas: string[], limite: number): string[] {
  if (linhas.length <= limite) {
    return linhas;
  }

  const disponiveis = limite - 1;
  const inicio = Math.ceil(disponiveis / 2);
  const fim = disponiveis - inicio;
  return [
    ...linhas.slice(0, inicio),
    `[... ${linhas.length - inicio - fim} linhas omitidas ...]`,
    ...linhas.slice(-fim),
  ];
}
