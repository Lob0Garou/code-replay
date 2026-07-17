import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  meetingPlanSchema,
  publicMeetingPlanSchema,
} from '../shared/meeting-plan-schema.ts';
import { criarMeetingPlanTeste } from './meeting-plan-fixture.ts';

function assertRejeitadoEm(valor: unknown, caminho: Array<string | number>): void {
  const resultado = meetingPlanSchema.safeParse(valor);

  assert.equal(resultado.success, false);
  if (resultado.success) {
    return;
  }

  assert.equal(
    resultado.error.issues.some((issue) => {
      try {
        assert.deepEqual(issue.path, caminho);
        return true;
      } catch {
        return false;
      }
    }),
    true,
    `Esperava issue em ${caminho.join('.') || 'raiz'}; recebidas: ${resultado.error.issues
      .map((issue) => issue.path.join('.') || 'raiz')
      .join(', ')}`,
  );
}

test('aceita Meeting Plan v2 completo', () => {
  assert.equal(meetingPlanSchema.safeParse(criarMeetingPlanTeste()).success, true);
});

test('expõe schema público estrito sem presenterGuide', () => {
  const completo = criarMeetingPlanTeste();
  const publico = structuredClone(completo) as unknown as Record<string, unknown>;
  delete publico.presenterGuide;

  assert.equal(publicMeetingPlanSchema.safeParse(publico).success, true);
  assert.equal(publicMeetingPlanSchema.safeParse(completo).success, false);
});

test('rejeita Meeting Plan v1 no caminho version', () => {
  const invalido = { ...criarMeetingPlanTeste(), version: 1 };

  assertRejeitadoEm(invalido, ['version']);
});

test('rejeita agenda cuja soma não fecha no total', () => {
  const invalido = criarMeetingPlanTeste();
  invalido.timing.totalMinutes = 11;

  const resultado = meetingPlanSchema.safeParse(invalido);
  assert.equal(resultado.success, false);
  if (!resultado.success) {
    assert.deepEqual(resultado.error.issues.at(-1)?.path, ['timing', 'totalMinutes']);
  }
});

test('rejeita baseRef igual a headRef, inclusive com caixa diferente', () => {
  const invalido = criarMeetingPlanTeste();
  invalido.source.baseRef = invalido.source.headRef.toUpperCase();

  assertRejeitadoEm(invalido, ['source', 'headRef']);
});

test('rejeita IDs de capítulo duplicados', () => {
  const invalido = criarMeetingPlanTeste();
  invalido.chapters.push(structuredClone(invalido.chapters[0]!));
  invalido.presenterGuide.chapters.push(structuredClone(invalido.presenterGuide.chapters[0]!));
  invalido.timing.totalMinutes += invalido.chapters[1]!.plannedMinutes;

  assertRejeitadoEm(invalido, ['chapters', 1, 'id']);
});

test('permite status repetido na validação global e rejeita no capítulo', () => {
  const statusGlobalRepetido = criarMeetingPlanTeste();
  statusGlobalRepetido.validation.push({
    ...structuredClone(statusGlobalRepetido.validation[0]!),
    label: 'Outra evidência com o mesmo status',
  });
  assert.equal(meetingPlanSchema.safeParse(statusGlobalRepetido).success, true);

  const statusCapituloDuplicado = criarMeetingPlanTeste();
  statusCapituloDuplicado.chapters[0]!.statuses.push('confirmed_code');
  assertRejeitadoEm(statusCapituloDuplicado, ['chapters', 0, 'statuses', 1]);
});

test('rejeita commits duplicados sem diferenciar caixa', () => {
  const invalido = criarMeetingPlanTeste();
  invalido.chapters[0]!.commits.push(invalido.source.headRef.toUpperCase());

  assertRejeitadoEm(invalido, ['chapters', 0, 'commits', 1]);
});

test('rejeita evidências duplicadas', () => {
  const invalido = criarMeetingPlanTeste();
  invalido.chapters[0]!.evidence.push(structuredClone(invalido.chapters[0]!.evidence[0]!));

  assertRejeitadoEm(invalido, ['chapters', 0, 'evidence', 1]);
});

test('rejeita evidência cujo commit não pertence ao capítulo', () => {
  const invalido = criarMeetingPlanTeste();
  invalido.chapters[0]!.evidence[0]!.commit = 'c'.repeat(40);

  assertRejeitadoEm(invalido, ['chapters', 0, 'evidence', 0, 'commit']);
});

test('rejeita status de capítulo ausente da validação global', () => {
  const invalido = criarMeetingPlanTeste();
  invalido.chapters[0]!.statuses.push('decision_pending');

  assertRejeitadoEm(invalido, ['chapters', 0, 'statuses', 1]);
});

test('rejeita guia privado sem correspondência exata com os capítulos', () => {
  const invalido = criarMeetingPlanTeste();
  invalido.presenterGuide.chapters[0]!.chapterId = 'outro-capitulo';

  assertRejeitadoEm(invalido, ['presenterGuide', 'chapters', 0, 'chapterId']);
});

test('rejeita entradas faltantes, extras e duplicadas no guia privado', () => {
  const faltante = criarMeetingPlanTeste();
  const segundoCapitulo = structuredClone(faltante.chapters[0]!);
  segundoCapitulo.id = 'segundo-capitulo';
  faltante.chapters.push(segundoCapitulo);
  faltante.timing.totalMinutes += segundoCapitulo.plannedMinutes;
  assertRejeitadoEm(faltante, ['presenterGuide', 'chapters']);

  const extra = criarMeetingPlanTeste();
  const entradaExtra = structuredClone(extra.presenterGuide.chapters[0]!);
  entradaExtra.chapterId = 'capitulo-extra';
  extra.presenterGuide.chapters.push(entradaExtra);
  assertRejeitadoEm(extra, ['presenterGuide', 'chapters', 1, 'chapterId']);

  const duplicada = criarMeetingPlanTeste();
  duplicada.presenterGuide.chapters.push(structuredClone(duplicada.presenterGuide.chapters[0]!));
  assertRejeitadoEm(duplicada, ['presenterGuide', 'chapters', 1, 'chapterId']);
});

test('rejeita ausência de productContext, product e presenterGuide', () => {
  const semContexto = criarMeetingPlanTeste() as unknown as Record<string, unknown>;
  delete semContexto.productContext;
  assertRejeitadoEm(semContexto, ['productContext']);

  const semProduto = criarMeetingPlanTeste();
  delete (semProduto.chapters[0] as unknown as Record<string, unknown>).product;
  assertRejeitadoEm(semProduto, ['chapters', 0, 'product']);

  const semGuia = criarMeetingPlanTeste() as unknown as Record<string, unknown>;
  delete semGuia.presenterGuide;
  assertRejeitadoEm(semGuia, ['presenterGuide']);
});

test('mantém todos os novos objetos estritos', () => {
  const casos: Array<{
    nome: string;
    caminho: Array<string | number>;
    alvo: (plano: ReturnType<typeof criarMeetingPlanTeste>) => object;
  }> = [
    { nome: 'productContext', caminho: ['productContext'], alvo: (plano) => plano.productContext },
    { nome: 'timing', caminho: ['timing'], alvo: (plano) => plano.timing },
    { nome: 'product', caminho: ['chapters', 0, 'product'], alvo: (plano) => plano.chapters[0]!.product },
    { nome: 'presenterGuide', caminho: ['presenterGuide'], alvo: (plano) => plano.presenterGuide },
    { nome: 'opening', caminho: ['presenterGuide', 'opening'], alvo: (plano) => plano.presenterGuide.opening },
    {
      nome: 'presenter chapter',
      caminho: ['presenterGuide', 'chapters', 0],
      alvo: (plano) => plano.presenterGuide.chapters[0]!,
    },
  ];

  for (const caso of casos) {
    const invalido = criarMeetingPlanTeste();
    Object.assign(caso.alvo(invalido), { campoExtra: caso.nome });
    assertRejeitadoEm(invalido, caso.caminho);
  }

  const raizInvalida = Object.assign(criarMeetingPlanTeste(), { campoExtra: true });
  assertRejeitadoEm(raizInvalida, []);
});

test('aplica os limites de cardinalidade dos arrays v2', () => {
  const atoresVazios = criarMeetingPlanTeste();
  atoresVazios.productContext.affectedActors = [];
  assertRejeitadoEm(atoresVazios, ['productContext', 'affectedActors']);

  const atoresDemais = criarMeetingPlanTeste();
  atoresDemais.chapters[0]!.product.affectedActors = Array.from(
    { length: 13 },
    (_, indice) => `Ator ${indice}`,
  );
  assertRejeitadoEm(atoresDemais, ['chapters', 0, 'product', 'affectedActors']);

  const semCommit = criarMeetingPlanTeste();
  semCommit.chapters[0]!.commits = [];
  assertRejeitadoEm(semCommit, ['chapters', 0, 'commits']);

  const commitsDemais = criarMeetingPlanTeste();
  commitsDemais.chapters[0]!.commits = Array.from(
    { length: 13 },
    (_, indice) => indice.toString(16).padStart(40, '0'),
  );
  commitsDemais.chapters[0]!.evidence[0]!.commit = commitsDemais.chapters[0]!.commits[0]!;
  assertRejeitadoEm(commitsDemais, ['chapters', 0, 'commits']);

  const semEvidencia = criarMeetingPlanTeste();
  semEvidencia.chapters[0]!.evidence = [];
  assertRejeitadoEm(semEvidencia, ['chapters', 0, 'evidence']);

  const evidenciasDemais = criarMeetingPlanTeste();
  const evidenciaBase = evidenciasDemais.chapters[0]!.evidence[0]!;
  evidenciasDemais.chapters[0]!.evidence = Array.from({ length: 13 }, (_, indice) => ({
    ...structuredClone(evidenciaBase),
    path: `src/Evidencia${indice}.cs`,
  }));
  assertRejeitadoEm(evidenciasDemais, ['chapters', 0, 'evidence']);

  const perguntasDemais = criarMeetingPlanTeste();
  const perguntaBase = perguntasDemais.chapters[0]!.likelyQuestions[0]!;
  perguntasDemais.chapters[0]!.likelyQuestions = Array.from(
    { length: 9 },
    () => structuredClone(perguntaBase),
  );
  assertRejeitadoEm(perguntasDemais, ['chapters', 0, 'likelyQuestions']);

  const alegacoesVazias = criarMeetingPlanTeste();
  alegacoesVazias.presenterGuide.chapters[0]!.avoidClaims = [];
  assertRejeitadoEm(alegacoesVazias, ['presenterGuide', 'chapters', 0, 'avoidClaims']);
});

test('limita capítulos públicos e entradas privadas a 1..30', () => {
  const semCapitulos = criarMeetingPlanTeste();
  semCapitulos.chapters = [];
  semCapitulos.presenterGuide.chapters = [];
  assertRejeitadoEm(semCapitulos, ['chapters']);
  assertRejeitadoEm(semCapitulos, ['presenterGuide', 'chapters']);

  const capitulosDemais = criarMeetingPlanTeste();
  const capituloBase = capitulosDemais.chapters[0]!;
  const guiaBase = capitulosDemais.presenterGuide.chapters[0]!;
  capitulosDemais.chapters = Array.from({ length: 31 }, (_, indice) => ({
    ...structuredClone(capituloBase),
    id: `capitulo-${indice + 1}`,
    plannedMinutes: 1,
  }));
  capitulosDemais.presenterGuide.chapters = capitulosDemais.chapters.map((chapter) => ({
    ...structuredClone(guiaBase),
    chapterId: chapter.id,
  }));
  capitulosDemais.timing.totalMinutes = 38;
  assertRejeitadoEm(capitulosDemais, ['chapters']);
  assertRejeitadoEm(capitulosDemais, ['presenterGuide', 'chapters']);
});

test('aceita os limites máximos de texto e rejeita vazio ou excesso', () => {
  const limitesValidos = criarMeetingPlanTeste();
  limitesValidos.title = 'c'.repeat(240);
  limitesValidos.productContext.problem = 'a'.repeat(600);
  limitesValidos.presenterGuide.opening.script = 'r'.repeat(1200);
  assert.equal(meetingPlanSchema.safeParse(limitesValidos).success, true);

  const curtoVazio = criarMeetingPlanTeste();
  curtoVazio.title = '   ';
  assertRejeitadoEm(curtoVazio, ['title']);

  const curtoLongo = criarMeetingPlanTeste();
  curtoLongo.title = 'c'.repeat(241);
  assertRejeitadoEm(curtoLongo, ['title']);

  const apresentacaoLonga = criarMeetingPlanTeste();
  apresentacaoLonga.productContext.problem = 'a'.repeat(601);
  assertRejeitadoEm(apresentacaoLonga, ['productContext', 'problem']);

  const privadoLongo = criarMeetingPlanTeste();
  privadoLongo.presenterGuide.opening.script = 'r'.repeat(1201);
  assertRejeitadoEm(privadoLongo, ['presenterGuide', 'opening', 'script']);
});

test('aplica limites inteiros de tempo e aceita guidedEvidenceMinutes zero', () => {
  const zeroGuiado = criarMeetingPlanTeste();
  zeroGuiado.timing.guidedEvidenceMinutes = 0;
  zeroGuiado.chapters[0]!.plannedMinutes = 6;
  assert.equal(meetingPlanSchema.safeParse(zeroGuiado).success, true);

  const maximosValidos = criarMeetingPlanTeste();
  maximosValidos.timing = {
    totalMinutes: 180,
    overviewMinutes: 30,
    guidedEvidenceMinutes: 90,
    closeoutMinutes: 30,
  };
  maximosValidos.chapters[0]!.plannedMinutes = 30;
  maximosValidos.presenterGuide.opening.plannedSeconds = 90;
  assert.equal(meetingPlanSchema.safeParse(maximosValidos).success, true);

  const casos: Array<{
    caminho: Array<string | number>;
    alterar: (plano: ReturnType<typeof criarMeetingPlanTeste>) => void;
  }> = [
    { caminho: ['timing', 'totalMinutes'], alterar: (plano) => { plano.timing.totalMinutes = 9; } },
    { caminho: ['timing', 'totalMinutes'], alterar: (plano) => { plano.timing.totalMinutes = 181; } },
    { caminho: ['timing', 'totalMinutes'], alterar: (plano) => { plano.timing.totalMinutes = 10.5; } },
    { caminho: ['timing', 'overviewMinutes'], alterar: (plano) => { plano.timing.overviewMinutes = 0; } },
    { caminho: ['timing', 'overviewMinutes'], alterar: (plano) => { plano.timing.overviewMinutes = 31; } },
    { caminho: ['timing', 'overviewMinutes'], alterar: (plano) => { plano.timing.overviewMinutes = 1.5; } },
    { caminho: ['timing', 'guidedEvidenceMinutes'], alterar: (plano) => { plano.timing.guidedEvidenceMinutes = -1; } },
    { caminho: ['timing', 'guidedEvidenceMinutes'], alterar: (plano) => { plano.timing.guidedEvidenceMinutes = 121; } },
    { caminho: ['timing', 'guidedEvidenceMinutes'], alterar: (plano) => { plano.timing.guidedEvidenceMinutes = 1.5; } },
    { caminho: ['timing', 'closeoutMinutes'], alterar: (plano) => { plano.timing.closeoutMinutes = 0; } },
    { caminho: ['timing', 'closeoutMinutes'], alterar: (plano) => { plano.timing.closeoutMinutes = 31; } },
    { caminho: ['timing', 'closeoutMinutes'], alterar: (plano) => { plano.timing.closeoutMinutes = 1.5; } },
    { caminho: ['chapters', 0, 'plannedMinutes'], alterar: (plano) => { plano.chapters[0]!.plannedMinutes = 0; } },
    { caminho: ['chapters', 0, 'plannedMinutes'], alterar: (plano) => { plano.chapters[0]!.plannedMinutes = 31; } },
    { caminho: ['chapters', 0, 'plannedMinutes'], alterar: (plano) => { plano.chapters[0]!.plannedMinutes = 1.5; } },
    { caminho: ['presenterGuide', 'opening', 'plannedSeconds'], alterar: (plano) => { plano.presenterGuide.opening.plannedSeconds = 9; } },
    { caminho: ['presenterGuide', 'opening', 'plannedSeconds'], alterar: (plano) => { plano.presenterGuide.opening.plannedSeconds = 91; } },
    { caminho: ['presenterGuide', 'opening', 'plannedSeconds'], alterar: (plano) => { plano.presenterGuide.opening.plannedSeconds = 10.5; } },
  ];

  for (const caso of casos) {
    const invalido = criarMeetingPlanTeste();
    caso.alterar(invalido);
    assertRejeitadoEm(invalido, caso.caminho);
  }
});

test('rejeita status de validação desconhecido, commit curto e referência simbólica', () => {
  const statusDesconhecido = criarMeetingPlanTeste();
  (statusDesconhecido.validation[0] as unknown as { status: string }).status = 'approved';
  assertRejeitadoEm(statusDesconhecido, ['validation', 0, 'status']);

  const commitCurto = criarMeetingPlanTeste();
  commitCurto.chapters[0]!.commits = ['abc'];
  assertRejeitadoEm(commitCurto, ['chapters', 0, 'commits', 0]);

  const referenciaSimbolica = criarMeetingPlanTeste();
  referenciaSimbolica.source.headRef = 'feature/reuniao';
  assertRejeitadoEm(referenciaSimbolica, ['source', 'headRef']);
});
