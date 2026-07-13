import { z } from 'zod';

export const confiancaEstudoSchema = z.union([
  z.literal('confirmada'),
  z.literal('inferida'),
]);

export const evidenciaCodigoSchema = z.object({
  caminho: z.string().min(1),
  simbolo: z.string().min(1).nullable(),
});

export const afirmacaoEstudoSchema = z.object({
  texto: z.string().min(1),
  confianca: confiancaEstudoSchema,
  evidencias: z.array(evidenciaCodigoSchema),
});

export const camadaArquivoSchema = z.union([
  z.literal('dominio'),
  z.literal('aplicacao'),
  z.literal('persistencia'),
  z.literal('migracao'),
  z.literal('teste'),
  z.literal('apresentacao'),
  z.literal('configuracao'),
  z.literal('documentacao'),
  z.literal('apoio'),
]);

export const relevanciaArquivoSchema = z.union([
  z.literal('principal'),
  z.literal('suporte'),
  z.literal('prova'),
]);

export const arquivoEstudoSchema = z.object({
  caminho: z.string().min(1),
  camada: camadaArquivoSchema,
  relevancia: relevanciaArquivoSchema,
  papel: z.string().min(1),
  explicacao: z.string().min(1),
  aprendizado: z.string().min(1),
  evidencias: z.array(evidenciaCodigoSchema),
});

export const guiaEstudoSchema = z.object({
  passoId: z.string().min(1),
  produto: z.object({
    entrega: afirmacaoEstudoSchema,
    problema: afirmacaoEstudoSchema,
    capacidade: afirmacaoEstudoSchema,
    antes: afirmacaoEstudoSchema,
    depois: afirmacaoEstudoSchema,
    impacto: afirmacaoEstudoSchema,
  }),
  negocio: z.object({
    regras: z.array(afirmacaoEstudoSchema),
    limites: z.array(afirmacaoEstudoSchema),
  }),
  validacao: z.object({
    testes: z.array(afirmacaoEstudoSchema),
    verificacoes: z.array(afirmacaoEstudoSchema),
  }),
  arquivos: z.array(arquivoEstudoSchema),
  conexoes: z.array(
    z.object({
      de: z.string().min(1),
      para: z.string().min(1),
      motivo: z.string().min(1),
    }),
  ),
  metadados: z.object({
    origem: z.union([z.literal('codex'), z.literal('claude'), z.literal('mecanica')]),
    cobertura: z.union([z.literal('completa'), z.literal('parcial')]),
    geradoEm: z.string().datetime({ offset: true }),
  }),
});

export const conteudoGuiaEstudoSchema = guiaEstudoSchema.omit({
  passoId: true,
  metadados: true,
});

export type ConfiancaEstudo = z.infer<typeof confiancaEstudoSchema>;
export type EvidenciaCodigo = z.infer<typeof evidenciaCodigoSchema>;
export type AfirmacaoEstudo = z.infer<typeof afirmacaoEstudoSchema>;
export type CamadaArquivo = z.infer<typeof camadaArquivoSchema>;
export type RelevanciaArquivo = z.infer<typeof relevanciaArquivoSchema>;
export type ArquivoEstudo = z.infer<typeof arquivoEstudoSchema>;
export type GuiaEstudo = z.infer<typeof guiaEstudoSchema>;
export type ConteudoGuiaEstudo = z.infer<typeof conteudoGuiaEstudoSchema>;
