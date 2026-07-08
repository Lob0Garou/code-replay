import { z } from 'zod';

import { anotacaoSchema } from '../shared/session-schema.ts';
import type { Passo } from '../shared/session-schema.ts';

export const anotacaoIaSchema = anotacaoSchema.omit({
  provider: true,
  model: true,
  geradaEm: true,
});

export type AnotacaoIa = z.infer<typeof anotacaoIaSchema>;

export interface EntradaAnotacao {
  passo: Passo;
  repoNome: string;
  branch: string;
  indice: number;
  total: number;
}

export interface Anotador {
  nome: string;
  modelo: string;
  anotar(entrada: EntradaAnotacao, prompt: string): Promise<AnotacaoIa>;
}
