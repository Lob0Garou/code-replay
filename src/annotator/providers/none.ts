import { anotacaoIaSchema } from '../types.ts';
import type { Anotador, EntradaAnotacao, AnotacaoIa } from '../types.ts';
import type { Arquivo, Passo } from '../../shared/session-schema.ts';

export class NoneAnotador implements Anotador {
  nome = 'none';
  modelo = 'mecanico';

  async anotar(entrada: EntradaAnotacao, prompt: string): Promise<AnotacaoIa> {
    void prompt;

    const { passo } = entrada;
    const categoria = inferirCategoria(passo);
    const risco = inferirRisco(passo);
    const arquivos = listarArquivos(passo.arquivos);
    const resumoBase = passo.mensagem?.trim() || `Altera ${passo.stats.arquivos} arquivo(s): ${arquivos}`;
    const totalLinhas = passo.stats.adicoes + passo.stats.remocoes;

    return anotacaoIaSchema.parse({
      resumo: limitar(normalizarUmaLinha(resumoBase), 140),
      o_que_mudou: `Resumo mecânico - IA indisponível. O passo altera ${passo.stats.arquivos} arquivo(s), com +${passo.stats.adicoes} -${passo.stats.remocoes}: ${arquivos}.`,
      por_que: passo.mensagem
        ? `A motivação foi inferida mecanicamente pela mensagem: ${normalizarUmaLinha(passo.mensagem)}.`
        : 'Sem mensagem no passo; a motivação não foi inferida além dos arquivos alterados.',
      risco,
      risco_motivo:
        risco === 'medio'
          ? `Risco médio por ${totalLinhas > 200 ? 'volume acima de 200 linhas alteradas' : 'remoção de arquivo'}.`
          : 'Risco baixo por alteração pequena e sem remoção de arquivo.',
      impacto: `Impacto mecânico limitado aos caminhos alterados: ${arquivos}.`,
      categoria,
    });
  }
}

function inferirCategoria(passo: Passo): AnotacaoIa['categoria'] {
  const caminhos = passo.arquivos.map((arquivo) => arquivo.caminho.toLowerCase());

  if (caminhos.some((caminho) => caminho.includes('test') || caminho.includes('spec'))) {
    return 'test';
  }

  if (
    caminhos.some(
      (caminho) =>
        caminho.endsWith('readme.md') ||
        caminho.startsWith('docs/') ||
        caminho.includes('/docs/') ||
        caminho.endsWith('.md'),
    )
  ) {
    return 'docs';
  }

  if (caminhos.some(ehArquivoConfig)) {
    return 'config';
  }

  const adicionados = passo.arquivos.filter((arquivo) => arquivo.status === 'A').length;

  if (adicionados > passo.arquivos.length / 2) {
    return 'feature';
  }

  return 'refactor';
}

function inferirRisco(passo: Passo): AnotacaoIa['risco'] {
  const totalLinhas = passo.stats.adicoes + passo.stats.remocoes;
  const removeArquivo = passo.arquivos.some((arquivo) => arquivo.status === 'D');

  return totalLinhas > 200 || removeArquivo ? 'medio' : 'baixo';
}

function ehArquivoConfig(caminho: string): boolean {
  const nome = caminho.split('/').at(-1) ?? caminho;

  return (
    caminho.startsWith('.github/') ||
    nome === 'package.json' ||
    nome === 'package-lock.json' ||
    nome === 'tsconfig.json' ||
    nome.startsWith('tsconfig.') ||
    nome.startsWith('eslint.') ||
    nome.startsWith('vite.') ||
    nome.startsWith('postcss.') ||
    nome.startsWith('tailwind.') ||
    nome.includes('.config.')
  );
}

function listarArquivos(arquivos: Arquivo[]): string {
  const nomes = arquivos.slice(0, 4).map((arquivo) => `${arquivo.caminho} (${arquivo.status})`);
  const restantes = arquivos.length - nomes.length;

  if (restantes > 0) {
    nomes.push(`mais ${restantes}`);
  }

  return nomes.join(', ');
}

function normalizarUmaLinha(valor: string): string {
  return valor.replace(/\s+/g, ' ');
}

function limitar(valor: string, maximo: number): string {
  if (valor.length <= maximo) {
    return valor;
  }

  return valor.slice(0, maximo - 1).trimEnd();
}
