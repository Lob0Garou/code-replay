import { guiaEstudoSchema } from '../shared/study-guide-schema.ts';
import { classificarArquivo } from './file-classifier.ts';

import type { Arquivo, Passo } from '../shared/session-schema.ts';
import type {
  AfirmacaoEstudo,
  ArquivoEstudo,
  CamadaArquivo,
  ConfiancaEstudo,
  GuiaEstudo,
  RelevanciaArquivo,
} from '../shared/study-guide-schema.ts';

export const rotuloConfianca = {
  confirmada: 'confirmado no código',
  inferida: 'inferido do commit',
} satisfies Record<ConfiancaEstudo, string>;

export const rotuloCamada = {
  dominio: 'domínio',
  aplicacao: 'aplicação',
  persistencia: 'persistência',
  migracao: 'migração',
  teste: 'teste',
  apresentacao: 'apresentação',
  configuracao: 'configuração',
  documentacao: 'documentação',
  apoio: 'apoio',
} satisfies Record<CamadaArquivo, string>;

export const rotuloRelevancia = {
  principal: 'principal',
  suporte: 'suporte',
  prova: 'prova',
} satisfies Record<RelevanciaArquivo, string>;

export function adicionarGuiaAoMapa(
  atual: Record<string, GuiaEstudo>,
  passoId: string,
  guia: GuiaEstudo,
): Record<string, GuiaEstudo> {
  return { ...atual, [passoId]: guia };
}

const papelPorCamada: Record<CamadaArquivo, string> = {
  dominio: 'Concentra comportamento e regras de negócio.',
  aplicacao: 'Orquestra o caso de uso e coordena as dependências.',
  persistencia: 'Traduz e armazena o estado usado pela funcionalidade.',
  migracao: 'Materializa a estrutura necessária no banco de dados.',
  teste: 'Prova comportamentos e protege a entrega contra regressões.',
  apresentacao: 'Expõe a capacidade para consumidores da aplicação.',
  configuracao: 'Registra dependências ou ajusta o ambiente de execução.',
  documentacao: 'Explica uso, decisões ou operação da mudança.',
  apoio: 'Dá suporte técnico à implementação principal.',
};

const aprendizadoPorCamada: Record<CamadaArquivo, string> = {
  dominio: 'Observe os comportamentos, invariantes e transições protegidas pelo modelo.',
  aplicacao: 'Observe a sequência do caso de uso, entradas, saídas e dependências acionadas.',
  persistencia: 'Observe como entidades, campos e relacionamentos são persistidos.',
  migracao: 'Observe quais tabelas, colunas, índices e restrições passam a existir.',
  teste: 'Observe quais cenários são considerados prova do comportamento esperado.',
  apresentacao: 'Observe o contrato exposto, as respostas e a tradução para o caso de uso.',
  configuracao: 'Observe quais componentes precisam ser registrados para a funcionalidade operar.',
  documentacao: 'Observe as decisões e instruções que acompanham a entrega.',
  apoio: 'Observe como este arquivo viabiliza ou conecta a implementação principal.',
};

export function montarGuiaMecanico(passo: Passo): GuiaEstudo {
  const arquivos = passo.arquivos.map(montarArquivoEstudo);
  const arquivosTeste = arquivos.filter((arquivo) => arquivo.camada === 'teste');
  const mensagem = primeiraLinha(passo.mensagem) ?? 'Commit sem mensagem descritiva';
  const intencao = extrairIntencao(mensagem);
  const camadas = camadasPresentes(arquivos);
  const adicionados = passo.arquivos.filter((arquivo) => arquivo.status === 'A');
  const evidenciasPrincipais = arquivos
    .filter((arquivo) => arquivo.relevancia === 'principal')
    .flatMap((arquivo) => arquivo.evidencias)
    .slice(0, 6);
  const regras = extrairRegras(passo.arquivos);
  const limites = montarLimites(arquivos);

  return guiaEstudoSchema.parse({
    passoId: passo.id,
    produto: {
      entrega: afirmacao(
        `O commit declara a entrega: ${intencao}.`,
        'inferida',
        evidenciasPrincipais,
      ),
      problema: afirmacao(
        `A mudança indica que a base anterior ainda não cobria integralmente "${intencao}"; o motivo de negócio específico não está comprovado neste commit.`,
        'inferida',
        evidenciasPrincipais,
      ),
      capacidade: afirmacao(
        `A base passa a contar com ${descreverCamadas(camadas)} para sustentar "${intencao}".`,
        'inferida',
        evidenciasPrincipais,
      ),
      antes: afirmacao(
        adicionados.length > 0
          ? `Antes deste commit, ${adicionados.length} artefato(s) agora adicionados não faziam parte da base analisada.`
          : `Antes deste commit, os ${passo.stats.arquivos} artefato(s) alterados ainda estavam na versão anterior exibida pelo diff.`,
        'confirmada',
        evidenciasDosArquivos((adicionados.length > 0 ? adicionados : passo.arquivos).slice(0, 6)),
      ),
      depois: afirmacao(
        `Depois do commit, passam a existir ou operar juntos ${descreverCamadas(camadas)}, com ${arquivosTeste.length} arquivo(s) de prova automatizada.`,
        'confirmada',
        evidenciasDosArquivos(passo.arquivos.slice(0, 6)),
      ),
      impacto: afirmacao(
        `O impacto comprovável é ampliar a capacidade interna da solução para "${intencao}". ${impactoExterno(arquivos)}`,
        'inferida',
        evidenciasPrincipais,
      ),
    },
    negocio: {
      regras,
      limites,
    },
    validacao: {
      testes: arquivosTeste.map((arquivo) =>
        afirmacao(
          `Há prova automatizada em ${arquivo.caminho}.`,
          'confirmada',
          arquivo.evidencias,
        ),
      ),
      verificacoes: [
        afirmacao(
          'Revise os arquivos principais e confirme se os testes cobrem as regras observadas.',
          'inferida',
          arquivos.filter((arquivo) => arquivo.relevancia === 'principal').flatMap((item) => item.evidencias),
        ),
      ],
    },
    arquivos,
    conexoes: montarConexoes(arquivos),
    metadados: {
      origem: 'mecanica',
      cobertura: 'completa',
      geradoEm: new Date().toISOString(),
    },
  });
}

export function montarArquivoEstudo(arquivo: Arquivo): ArquivoEstudo {
  const classificacao = classificarArquivo(arquivo.caminho);
  const simbolo = extrairSimbolo(arquivo);
  const evidencia = { caminho: arquivo.caminho, simbolo };
  const foco = simbolo ? ` O principal símbolo observado é ${simbolo}.` : '';

  return {
    caminho: arquivo.caminho,
    camada: classificacao.camada,
    relevancia: classificacao.relevancia,
    papel: papelPorCamada[classificacao.camada],
    explicacao: `Este arquivo participa como ${rotuloCamada[classificacao.camada]} e foi ${statusTexto(arquivo.status)} neste commit.${foco}`,
    aprendizado: aprendizadoPorCamada[classificacao.camada],
    evidencias: [evidencia],
  };
}

function afirmacao(
  texto: string,
  confianca: AfirmacaoEstudo['confianca'],
  evidencias: AfirmacaoEstudo['evidencias'],
): AfirmacaoEstudo {
  return { texto, confianca, evidencias };
}

function evidenciasDosArquivos(arquivos: Arquivo[]): AfirmacaoEstudo['evidencias'] {
  return arquivos.map((arquivo) => ({ caminho: arquivo.caminho, simbolo: extrairSimbolo(arquivo) }));
}

function extrairIntencao(mensagem: string): string {
  const semPrefixo = mensagem.replace(/^[a-z]+(?:\([^)]+\))?!?:\s*/i, '').trim();
  return semPrefixo || mensagem;
}

function camadasPresentes(arquivos: ArquivoEstudo[]): CamadaArquivo[] {
  const ordem: CamadaArquivo[] = [
    'dominio',
    'aplicacao',
    'persistencia',
    'migracao',
    'apresentacao',
    'configuracao',
    'documentacao',
    'apoio',
    'teste',
  ];
  return ordem.filter((camada) => arquivos.some((arquivo) => arquivo.camada === camada));
}

function descreverCamadas(camadas: CamadaArquivo[]): string {
  const nomes = camadas.map((camada) =>
    camada === 'teste' ? 'provas automatizadas' : `elementos de ${rotuloCamada[camada]}`,
  );

  if (nomes.length === 0) {
    return 'artefatos técnicos de apoio';
  }

  if (nomes.length === 1) {
    return nomes[0] ?? 'artefatos técnicos de apoio';
  }

  return `${nomes.slice(0, -1).join(', ')} e ${nomes.at(-1)}`;
}

function impactoExterno(arquivos: ArquivoEstudo[]): string {
  return arquivos.some((arquivo) => arquivo.camada === 'apresentacao')
    ? 'Há alteração na camada de apresentação, mas o efeito para usuários ainda deve ser confirmado pelo fluxo executável.'
    : 'Como não há controller ou API alterado, este commit não comprova disponibilização direta para usuários externos.';
}

function extrairRegras(arquivos: Arquivo[]): AfirmacaoEstudo[] {
  const regras: AfirmacaoEstudo[] = [];

  for (const arquivo of arquivos) {
    for (const hunk of arquivo.hunks) {
      for (const linha of hunk.linhas) {
        if (linha.tipo !== 'add') {
          continue;
        }

        const condicao = linha.texto.trim().match(/^if\s*\((.+)\)$/)?.[1];

        if (condicao) {
          regras.push(
            afirmacao(
              `Validação explícita no código: \`${condicao}\`.`,
              'confirmada',
              [{ caminho: arquivo.caminho, simbolo: extrairSimbolo(arquivo) }],
            ),
          );
        }

        if (regras.length >= 6) {
          return regras;
        }
      }
    }
  }

  return regras;
}

function montarLimites(arquivos: ArquivoEstudo[]): AfirmacaoEstudo[] {
  const limites: AfirmacaoEstudo[] = [];
  const principais = arquivos.filter((arquivo) => arquivo.relevancia === 'principal').flatMap((item) => item.evidencias);

  if (!arquivos.some((arquivo) => arquivo.camada === 'apresentacao')) {
    limites.push(
      afirmacao(
        'Não há controller ou API entre os arquivos alterados; a entrega observada é interna e não comprova exposição externa.',
        'confirmada',
        principais.slice(0, 6),
      ),
    );
  }

  if (!arquivos.some((arquivo) => arquivo.camada === 'teste')) {
    limites.push(
      afirmacao(
        'Não há arquivo de teste alterado neste commit; a cobertura automatizada da mudança não está comprovada aqui.',
        'confirmada',
        [],
      ),
    );
  }

  limites.push(
    afirmacao(
      'A leitura mecânica confirma estrutura e padrões explícitos; motivação empresarial e resultado em produção exigem contexto adicional.',
      'confirmada',
      [],
    ),
  );

  return limites;
}

function montarConexoes(arquivos: ArquivoEstudo[]): GuiaEstudo['conexoes'] {
  const representantes = camadasPresentes(arquivos)
    .map((camada) => arquivos.find((arquivo) => arquivo.camada === camada))
    .filter((arquivo): arquivo is ArquivoEstudo => arquivo !== undefined);

  return representantes.slice(0, -1).map((arquivo, indice) => {
    const proximo = representantes[indice + 1]!;
    return {
      de: arquivo.caminho,
      para: proximo.caminho,
      motivo: `${rotuloCamada[arquivo.camada]} se conecta a ${rotuloCamada[proximo.camada]} na composição desta entrega.`,
    };
  });
}

function extrairSimbolo(arquivo: Arquivo): string | null {
  for (const hunk of arquivo.hunks) {
    for (const linha of hunk.linhas) {
      if (linha.tipo === 'del') {
        continue;
      }

      const simbolo = linha.texto.match(/\b(?:class|interface|record|struct)\s+([A-Za-z_][A-Za-z0-9_]*)/)?.[1];

      if (simbolo) {
        return simbolo;
      }
    }
  }

  return null;
}

function primeiraLinha(mensagem: string | null): string | null {
  return mensagem?.split(/\r?\n/, 1)[0]?.trim() || null;
}

function statusTexto(status: Arquivo['status']): string {
  const textos = { A: 'adicionado', M: 'modificado', D: 'removido', R: 'renomeado' } as const;
  return textos[status];
}
