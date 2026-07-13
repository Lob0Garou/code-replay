import type { CamadaArquivo, RelevanciaArquivo } from '../shared/study-guide-schema.ts';

export type ClassificacaoArquivo = {
  camada: CamadaArquivo;
  relevancia: RelevanciaArquivo;
};

export function classificarArquivo(caminho: string): ClassificacaoArquivo {
  const normalizado = caminho.replaceAll('\\', '/').toLowerCase();
  const nome = normalizado.split('/').at(-1) ?? normalizado;

  if (ehTeste(normalizado, nome)) {
    return { camada: 'teste', relevancia: 'prova' };
  }

  if (normalizado.includes('/migration') || nome.includes('migration')) {
    return { camada: 'migracao', relevancia: 'suporte' };
  }

  if (normalizado.includes('domain')) {
    return { camada: 'dominio', relevancia: 'principal' };
  }

  if (
    normalizado.includes('application') ||
    normalizado.includes('/commands/') ||
    normalizado.includes('/queries/') ||
    nome.includes('handler')
  ) {
    return { camada: 'aplicacao', relevancia: 'principal' };
  }

  if (
    normalizado.includes('infra') ||
    normalizado.includes('dbcontext') ||
    normalizado.includes('/mappings/') ||
    nome.includes('configuration')
  ) {
    return { camada: 'persistencia', relevancia: 'suporte' };
  }

  if (
    normalizado.includes('controller') ||
    normalizado.includes('webapi') ||
    normalizado.includes('/presentation/')
  ) {
    return { camada: 'apresentacao', relevancia: 'principal' };
  }

  if (nome.endsWith('.md') || normalizado.includes('/docs/')) {
    return { camada: 'documentacao', relevancia: 'suporte' };
  }

  if (ehConfiguracao(normalizado, nome)) {
    return { camada: 'configuracao', relevancia: 'suporte' };
  }

  return { camada: 'apoio', relevancia: 'suporte' };
}

function ehTeste(caminho: string, nome: string): boolean {
  return (
    caminho.includes('test') ||
    caminho.includes('/specs/') ||
    nome.endsWith('.spec.ts') ||
    nome.endsWith('.test.ts')
  );
}

function ehConfiguracao(caminho: string, nome: string): boolean {
  return (
    caminho.includes('/config') ||
    caminho.startsWith('.github/') ||
    nome.endsWith('.json') ||
    nome.endsWith('.yml') ||
    nome.endsWith('.yaml') ||
    nome.includes('config')
  );
}
