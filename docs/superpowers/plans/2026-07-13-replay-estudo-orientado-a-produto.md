# Replay de Estudo Orientado a Produto - Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Exibir, em cada commit, uma explicacao profunda e objetiva de produto conectada a regras, validacao, arquivos e evidencias do proprio diff.

**Architecture:** Manter o contrato v1 da sessao intacto e criar um `GuiaEstudo` sidecar indexado por `passoId`. Um presenter deterministico oferece fallback honesto; a interface recebe guias por SSE e revela produto primeiro, detalhes tecnicos depois.

**Tech Stack:** TypeScript executado por Node 24, Zod, React 19, Zustand, Tailwind CSS, Node test runner e SSE existente.

---

## Estrutura de arquivos

- Criar `src/shared/study-guide-schema.ts`: contrato independente e tipos do guia.
- Criar `src/study/file-classifier.ts`: classificacao deterministica de camada, papel e relevancia.
- Criar `src/study/presenter.ts`: fallback mecanico e modelo de exibicao estavel.
- Criar `src/study/prompt.ts`: prompt estruturado com produto, evidencia e limites.
- Criar `src/study/pipeline.ts`: geracao, validacao e fallback sem bloquear o replay.
- Modificar `src/annotator/providers/codex.ts`: exportar executor generico ja testado.
- Modificar `src/annotator/providers/claude.ts`: exportar executor generico equivalente.
- Modificar `src/cli/serve.ts`: manter guias em memoria, expor leitura inicial, iniciar geracao em segundo plano e emitir `study-ready`.
- Modificar `ui/src/state/replayStore.ts`: armazenar sidecars por `passoId`.
- Modificar `ui/src/App.tsx`: consumir SSE e compor a nova experiencia.
- Criar `ui/src/components/Study/ProductCommitOverview.tsx`: produto, antes/depois e impacto.
- Criar `ui/src/components/Study/StudyDetails.tsx`: regras, limites e validacao expansiveis.
- Criar `ui/src/components/Study/FileLearningPanel.tsx`: contexto do arquivo selecionado.
- Criar `ui/src/components/Study/ImplementationFlow.tsx`: cadeia conceitual sustentada por evidencias.
- Modificar `ui/src/components/Review/AffectedFilesList.tsx`: papel e relevancia na lista.
- Criar testes focados em `src/__tests__/study-guide.test.ts`, `study-presenter.test.ts`, `study-prompt.test.ts` e ampliar `integration.test.ts`.

O arquivo congelado `src/shared/session-schema.ts` nao sera modificado.

### Task 1: Contrato sidecar e classificacao de arquivos

**Files:**
- Create: `src/shared/study-guide-schema.ts`
- Create: `src/study/file-classifier.ts`
- Test: `src/__tests__/study-guide.test.ts`

- [ ] **Step 1: Escrever o teste falhando do schema**

```ts
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { guiaEstudoSchema } from '../shared/study-guide-schema.ts';

test('guia exige evidencias e distingue fato de inferencia', () => {
  const resultado = guiaEstudoSchema.safeParse({
    passoId: 'abc',
    produto: {
      entrega: evidencia('Cria a base central', 'confirmada'),
      problema: evidencia('Dados estavam dispersos', 'inferida'),
      capacidade: evidencia('Registrar sinistros centralmente', 'confirmada'),
      antes: evidencia('Nao havia registro central', 'inferida'),
      depois: evidencia('O registro passa a ser persistido', 'confirmada'),
      impacto: evidencia('Operacao ganha rastreabilidade', 'inferida'),
    },
    negocio: { regras: [], limites: [] },
    validacao: { testes: [], verificacoes: [] },
    arquivos: [],
    conexoes: [],
    metadados: { origem: 'mecanica', cobertura: 'completa', geradoEm: '2026-07-13T12:00:00Z' },
  });
  assert.equal(resultado.success, true);
});
```

- [ ] **Step 2: Rodar o teste e confirmar falha por modulo ausente**

Run: `node --test src/__tests__/study-guide.test.ts`
Expected: FAIL com `ERR_MODULE_NOT_FOUND` para `study-guide-schema.ts`.

- [ ] **Step 3: Criar tipos validados sem tocar no contrato v1**

```ts
const evidenciaSchema = z.object({
  texto: z.string().min(1),
  confianca: z.union([z.literal('confirmada'), z.literal('inferida')]),
  evidencias: z.array(z.object({ caminho: z.string().min(1), simbolo: z.string().min(1).nullable() })),
});

export const guiaEstudoSchema = z.object({
  passoId: z.string().min(1),
  produto: z.object({
    entrega: evidenciaSchema,
    problema: evidenciaSchema,
    capacidade: evidenciaSchema,
    antes: evidenciaSchema,
    depois: evidenciaSchema,
    impacto: evidenciaSchema,
  }),
  negocio: z.object({ regras: z.array(evidenciaSchema), limites: z.array(evidenciaSchema) }),
  validacao: z.object({ testes: z.array(evidenciaSchema), verificacoes: z.array(evidenciaSchema) }),
  arquivos: z.array(arquivoEstudoSchema),
  conexoes: z.array(z.object({ de: z.string(), para: z.string(), motivo: z.string() })),
  metadados: z.object({
    origem: z.union([z.literal('codex'), z.literal('claude'), z.literal('mecanica')]),
    cobertura: z.union([z.literal('completa'), z.literal('parcial')]),
    geradoEm: z.string().datetime({ offset: true }),
  }),
});
```

- [ ] **Step 4: Testar classificacao deterministica**

Adicionar casos que classifiquem `Domain/Entities` como `dominio/principal`, `Infra/MySql` como `persistencia/suporte`, migrations como `migracao/suporte` e arquivos de teste como `teste/prova`.

- [ ] **Step 5: Implementar `classificarArquivo` com regras ordenadas**

```ts
export function classificarArquivo(caminho: string): ClassificacaoArquivo {
  const valor = caminho.replaceAll('\\', '/').toLowerCase();
  if (valor.includes('test')) return { camada: 'teste', relevancia: 'prova' };
  if (valor.includes('/migrations/')) return { camada: 'migracao', relevancia: 'suporte' };
  if (valor.includes('domain')) return { camada: 'dominio', relevancia: 'principal' };
  if (valor.includes('infra') || valor.includes('dbcontext')) return { camada: 'persistencia', relevancia: 'suporte' };
  if (valor.includes('application')) return { camada: 'aplicacao', relevancia: 'principal' };
  return { camada: 'apoio', relevancia: 'suporte' };
}
```

- [ ] **Step 6: Rodar testes focados**

Run: `node --test src/__tests__/study-guide.test.ts`
Expected: PASS.

### Task 2: Presenter e fallback de estudo honesto

**Files:**
- Create: `src/study/presenter.ts`
- Test: `src/__tests__/study-presenter.test.ts`

- [ ] **Step 1: Escrever testes falhando para fallback**

```ts
test('fallback nao inventa problema de produto', () => {
  const guia = montarGuiaMecanico(passoBase);
  assert.match(guia.produto.problema.texto, /nao pode ser confirmado/i);
  assert.equal(guia.metadados.origem, 'mecanica');
  assert.equal(guia.arquivos.find((item) => item.caminho.includes('Tests'))?.relevancia, 'prova');
});
```

- [ ] **Step 2: Rodar teste e confirmar falha por funcao ausente**

Run: `node --test src/__tests__/study-presenter.test.ts`
Expected: FAIL.

- [ ] **Step 3: Implementar fallback com linguagem objetiva**

O fallback deve usar mensagem, stats, classificacao e testes encontrados. Para campos de produto sem prova, deve retornar exatamente a ideia `Este commit nao fornece evidencia suficiente para confirmar ...` e nunca converter volume de linhas em valor de produto.

- [ ] **Step 4: Implementar papel e aprendizado por arquivo**

```ts
return {
  caminho: arquivo.caminho,
  camada: classificacao.camada,
  relevancia: classificacao.relevancia,
  papel: papelPorCamada[classificacao.camada],
  explicacao: `Este arquivo participa como ${papelPorCamada[classificacao.camada]}.`,
  aprendizado: aprendizadoPorCamada[classificacao.camada],
  evidencias: [{ caminho: arquivo.caminho, simbolo: null }],
};
```

- [ ] **Step 5: Rodar os testes focados**

Run: `node --test src/__tests__/study-presenter.test.ts`
Expected: PASS.

### Task 3: Prompt e geracao rica

**Files:**
- Create: `src/study/prompt.ts`
- Create: `src/study/pipeline.ts`
- Modify: `src/annotator/providers/codex.ts`
- Modify: `src/annotator/providers/claude.ts`
- Test: `src/__tests__/study-prompt.test.ts`
- Test: `src/__tests__/study-pipeline.test.ts`

- [ ] **Step 1: Escrever teste falhando do prompt**

Verificar que o prompt inclui as chaves `produto`, `negocio`, `validacao`, `arquivos`, `conexoes`, exige evidencias e proibe contexto externo.

- [ ] **Step 2: Implementar prompt com diff truncado e cobertura explicita**

Reutilizar `reconstruirDiff(passo)` e limitar a entrada. O prompt deve exigir JSON valido segundo `guiaEstudoSchema`, marcar inferencias e dizer `Nao trate mensagem de commit como prova suficiente de comportamento`.

- [ ] **Step 3: Escrever testes falhando do pipeline**

Cobrir resposta valida, JSON invalido e executor indisponivel. Nos dois ultimos casos, `gerarGuiaEstudo` deve retornar `montarGuiaMecanico(passo)` sem lancar erro.

- [ ] **Step 4: Exportar executores genericos existentes**

Renomear apenas a visibilidade de `executarCodex` e do equivalente Claude para `export async function`, preservando argumentos, sandbox read-only e timeout.

- [ ] **Step 5: Implementar pipeline provider-agnostic**

```ts
export async function gerarGuiaEstudo(
  entrada: EntradaEstudo,
  executar: ExecutorEstudo | null,
): Promise<GuiaEstudo> {
  if (!executar) return montarGuiaMecanico(entrada.passo);
  try {
    const bruto = await executar(montarPromptEstudo(entrada));
    return guiaEstudoSchema.parse({ ...JSON.parse(extrairJson(bruto)), passoId: entrada.passo.id });
  } catch {
    return montarGuiaMecanico(entrada.passo);
  }
}
```

- [ ] **Step 6: Rodar testes focados**

Run: `node --test src/__tests__/study-prompt.test.ts src/__tests__/study-pipeline.test.ts`
Expected: PASS.

### Task 4: Integracao em segundo plano e estado da UI

**Files:**
- Modify: `src/cli/serve.ts`
- Modify: `ui/src/state/replayStore.ts`
- Modify: `ui/src/App.tsx`
- Test: `src/__tests__/integration.test.ts`

- [ ] **Step 1: Escrever teste de integracao do evento sidecar**

O teste deve iniciar o fluxo com executor fixture, aguardar `study-ready` e confirmar que `session-schema.ts` continua sem a propriedade `guiaEstudo`.

- [ ] **Step 2: Adicionar geracao apos anotacao sem bloquear servidor**

`serve.ts` manterá um `Map<string, GuiaEstudo>`, responderá `GET /api/study-guides` com um objeto indexado por `passoId`, executara `gerarGuiasEmSegundoPlano` e emitira:

```ts
broadcast('study-ready', { passoId: passo.id, guia });
```

Cada guia será inserido no mapa antes do evento. Assim, uma conexao SSE tardia recupera o estado atual pela rota inicial. Falhas ficam contidas no sidecar e nao alteram `sessao`.

- [ ] **Step 3: Testar store antes da implementacao**

Adicionar teste para `aplicarGuiaEstudo`, troca de commit e preservacao dos guias ja recebidos.

- [ ] **Step 4: Implementar mapa de guias no Zustand**

```ts
guiasEstudo: Record<string, GuiaEstudo>;
aplicarGuiaEstudo: (passoId, guia) =>
  set((estado) => ({ guiasEstudo: { ...estado.guiasEstudo, [passoId]: guia } }));
```

- [ ] **Step 5: Consumir evento validado no App**

Buscar `/api/study-guides` junto da sessao, validar cada entrada com `guiaEstudoSchema.safeParse`, registrar listener `study-ready` e remover o listener no cleanup. O componente recebe `guiasEstudo[passo.id] ?? montarGuiaMecanico(passo)`.

- [ ] **Step 6: Rodar testes de integracao e store**

Run: `npm.cmd test`
Expected: todos os testes PASS.

### Task 5: Interface produto primeiro e aprofundamento tecnico

**Files:**
- Create: `ui/src/components/Study/ProductCommitOverview.tsx`
- Create: `ui/src/components/Study/StudyDetails.tsx`
- Create: `ui/src/components/Study/FileLearningPanel.tsx`
- Create: `ui/src/components/Study/ImplementationFlow.tsx`
- Modify: `ui/src/components/Review/AffectedFilesList.tsx`
- Modify: `ui/src/components/Review/CurrentCommitPanel.tsx`
- Modify: `ui/src/App.tsx`

- [ ] **Step 1: Criar o overview em tres blocos sempre visiveis**

Renderizar `Entrega`, `Problema resolvido` e `Capacidade criada`, cada um com selo `confirmado` ou `inferido` e contagem de evidencias. O fluxo `Antes -> Depois` aparece abaixo em duas colunas.

- [ ] **Step 2: Criar detalhes expansiveis acessiveis**

Usar `<details>` nativo com titulo `Aprofundar entendimento`, contendo regras, limites e validacao. Listas vazias devem exibir `Nenhuma evidencia encontrada neste commit.`.

- [ ] **Step 3: Enriquecer lista de arquivos**

Adicionar badges de camada e relevancia sem remover nome, status ou delta. O clique continua controlando `arquivoAtivo`.

- [ ] **Step 4: Criar painel do arquivo selecionado**

Antes do `CodeViewer`, mostrar papel, relacao com a entrega, `O que aprender aqui` e evidencias do arquivo ativo.

- [ ] **Step 5: Criar fluxo de implementacao condicional**

Renderizar conexoes em sequencia somente quando `guia.conexoes.length > 0`; omitir completamente a secao no fallback sem conexoes.

- [ ] **Step 6: Substituir a grade generica preservando metadados**

`CurrentCommitPanel` mantem titulo, mensagem, categoria, risco e stats. Os quatro cards genericos saem em favor de `ProductCommitOverview` e `StudyDetails`.

- [ ] **Step 7: Rodar lint e build**

Run: `npm.cmd run lint`
Expected: exit code 0.

Run: `npm.cmd run build`
Expected: TypeScript e Vite concluem com exit code 0.

### Task 6: Verificacao final no repositorio de sinistros

**Files:**
- No source changes expected.

- [ ] **Step 1: Rodar suite completa**

Run: `npm.cmd test`
Expected: todos os testes PASS sem alterar testes existentes.

- [ ] **Step 2: Validar qualidade estatica e bundle**

Run: `npm.cmd run lint`
Expected: exit code 0.

Run: `npm.cmd run build`
Expected: exit code 0.

- [ ] **Step 3: Inspecionar diff**

Run: `git diff --check`
Expected: sem whitespace errors.

Run: `git status --short`
Expected: apenas arquivos deste plano.

- [ ] **Step 4: Executar Replay local com dois commits**

Run: `node bin/replay.js serve C:\Users\Yuri\Desktop\Yuri\clientes\aride\codigo\portoseguro-road --commits 2 --no-open --port 4519`
Expected: HTTP 200 e eventos `annotation-ready`/`study-ready`; interromper o processo apos a inspecao.

- [ ] **Step 5: Conferir criterios visuais**

Confirmar que produto aparece antes do codigo, `Aprofundar entendimento` abre regras/limites/validacao, cada arquivo explica seu papel e a origem mecanica nao apresenta inferencias como fatos.

## Controle de versao

O plano usa checkpoints locais e verificacao de diff. Nenhum commit adicional ou push sera feito durante a implementacao sem solicitacao explicita do usuario, conforme as instrucoes do repositorio.
