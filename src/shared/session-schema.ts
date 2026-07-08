import { z } from 'zod';

export const SCHEMA_VERSION = 1;

const isoDateTimeSchema = z.string().refine(
  (valor) =>
    /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{3})?(?:Z|[+-]\d{2}:\d{2})$/.test(valor) &&
    !Number.isNaN(Date.parse(valor)),
  { message: 'deve ser uma data ISO 8601' },
);

const rangeSchema = z
  .tuple([z.number().int().min(1), z.number().int().min(1)])
  .refine(([inicio, fim]) => inicio <= fim, { message: 'inicio deve ser menor ou igual a fim' });

export const linhaDiffSchema = z.object({
  tipo: z.union([z.literal('ctx'), z.literal('add'), z.literal('del')]),
  texto: z.string(),
});

export const hunkSchema = z.object({
  velhoInicio: z.number().int().min(0),
  velhoLinhas: z.number().int().min(0),
  novoInicio: z.number().int().min(0),
  novoLinhas: z.number().int().min(0),
  linhas: z.array(linhaDiffSchema),
});

export const arquivoSchema = z.object({
  caminho: z.string().min(1),
  caminhoAnterior: z.string().min(1).nullable(),
  status: z.union([z.literal('M'), z.literal('A'), z.literal('D'), z.literal('R')]),
  binario: z.boolean(),
  linguagem: z.string().min(1),
  hunks: z.array(hunkSchema),
  linhasDestaque: z.array(rangeSchema),
  marcadoresRemocao: z.array(
    z.object({
      apos: z.number().int().min(0),
    }),
  ),
});

export const anotacaoSchema = z.object({
  resumo: z.string().max(140),
  o_que_mudou: z.string(),
  por_que: z.string(),
  risco: z.union([z.literal('baixo'), z.literal('medio'), z.literal('alto')]),
  risco_motivo: z.string(),
  impacto: z.string(),
  categoria: z.union([
    z.literal('feature'),
    z.literal('fix'),
    z.literal('refactor'),
    z.literal('config'),
    z.literal('test'),
    z.literal('docs'),
    z.literal('style'),
    z.literal('chore'),
  ]),
  provider: z.string(),
  model: z.string(),
  geradaEm: isoDateTimeSchema,
});

export const passoSchema = z.object({
  id: z.string().min(1),
  indice: z.number().int().min(0),
  tipo: z.union([z.literal('commit'), z.literal('snapshot')]),
  autor: z.string(),
  quando: isoDateTimeSchema,
  mensagem: z.string().nullable(),
  stats: z.object({
    arquivos: z.number().int().min(0),
    adicoes: z.number().int().min(0),
    remocoes: z.number().int().min(0),
  }),
  arquivos: z.array(arquivoSchema),
  anotacao: anotacaoSchema.nullable(),
});

export const sessionSchema = z.object({
  schemaVersion: z.literal(SCHEMA_VERSION),
  gerador: z.string(),
  criadoEm: isoDateTimeSchema,
  repo: z.object({
    nome: z.string(),
    raiz: z.string(),
    branch: z.string(),
  }),
  fonte: z.object({
    tipo: z.union([
      z.literal('commits'),
      z.literal('shadow'),
      z.literal('misto'),
      z.literal('fixture'),
    ]),
    ref: z.string(),
    base: z.string(),
  }),
  passos: z.array(passoSchema),
});

export type LinhaDiff = z.infer<typeof linhaDiffSchema>;
export type Hunk = z.infer<typeof hunkSchema>;
export type Arquivo = z.infer<typeof arquivoSchema>;
export type Anotacao = z.infer<typeof anotacaoSchema>;
export type Passo = z.infer<typeof passoSchema>;
export type Sessao = z.infer<typeof sessionSchema>;
