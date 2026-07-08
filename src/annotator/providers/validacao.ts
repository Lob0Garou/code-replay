import { anotacaoIaSchema } from '../types.ts';
import type { AnotacaoIa } from '../types.ts';

export type ExecutorPrompt = (prompt: string) => Promise<string>;

export async function executarComCorrecao(
  executar: ExecutorPrompt,
  prompt: string,
): Promise<AnotacaoIa> {
  try {
    return validarResposta(await executar(prompt));
  } catch (error) {
    const promptCorrecao = [
      prompt,
      '',
      `Sua resposta anterior não validou: ${resumirErro(error)}`,
      'Responda novamente APENAS com o JSON.',
    ].join('\n');

    return validarResposta(await executar(promptCorrecao));
  }
}

function validarResposta(resposta: string): AnotacaoIa {
  const inicio = resposta.indexOf('{');
  const fim = resposta.lastIndexOf('}');

  if (inicio === -1 || fim === -1 || fim <= inicio) {
    throw new Error('resposta sem objeto JSON');
  }

  const trecho = resposta.slice(inicio, fim + 1);
  const parsed = JSON.parse(trecho) as unknown;

  return anotacaoIaSchema.parse(parsed);
}

function resumirErro(error: unknown): string {
  const mensagem = error instanceof Error ? error.message : String(error);
  return mensagem.replace(/\s+/g, ' ').slice(0, 600);
}
