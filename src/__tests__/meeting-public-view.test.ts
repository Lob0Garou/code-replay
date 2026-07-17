import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';

import { criarMeetingPlanTeste } from './meeting-plan-fixture.ts';
import { projetarMeetingPlanPublico } from '../meeting/meeting-plan-view.ts';

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const meetingRoot = resolve(repoRoot, 'ui/src/components/Meeting');

type MeetingPublicLoader = (
  fetcher: (
    endpoint: string,
    init?: { signal?: AbortSignal },
  ) => Promise<Response>,
  signal?: AbortSignal,
) => Promise<{ plan: unknown; session: unknown }>;

const loaderModuleUrl = new URL(
  '../../ui/src/components/Meeting/loadMeetingData.ts',
  import.meta.url,
);
const { carregarMeetingPublicData } = (await import(loaderModuleUrl.href)) as {
  carregarMeetingPublicData: MeetingPublicLoader;
};

const appPath = resolve(meetingRoot, 'MeetingApp.tsx');
const loaderPath = resolve(meetingRoot, 'loadMeetingData.ts');
const actorChipsPath = resolve(meetingRoot, 'MeetingActorChips.tsx');
const overviewPath = resolve(meetingRoot, 'MeetingOverview.tsx');
const chapterPath = resolve(meetingRoot, 'MeetingChapterView.tsx');
const closeoutPath = resolve(meetingRoot, 'MeetingCloseout.tsx');
const demoSessionPath = resolve(repoRoot, 'fixtures/demo-session/session.json');

type MeetingResponseFixture = {
  plan: unknown;
  session: unknown;
  planStatus?: number;
  sessionStatus?: number;
};

function jsonResponse(value: unknown, status: number): Response {
  return new Response(JSON.stringify(value), {
    status,
    headers: { 'content-type': 'application/json' },
  });
}

function criarMeetingFetcher({
  plan,
  session,
  planStatus = 200,
  sessionStatus = 200,
}: MeetingResponseFixture) {
  const calls: Array<{ endpoint: string; signal: AbortSignal | undefined }> = [];
  const fetcher = async (
    endpoint: string,
    init?: { signal?: AbortSignal },
  ): Promise<Response> => {
    calls.push({ endpoint, signal: init?.signal });

    if (endpoint === '/api/meeting-plan') {
      return jsonResponse(plan, planStatus);
    }

    if (endpoint === '/api/session') {
      return jsonResponse(session, sessionStatus);
    }

    throw new Error(`Endpoint inesperado: ${endpoint}`);
  };

  return { calls, fetcher };
}

test('carrega e valida somente os dados publicos da reuniao', async () => {
  const demoSession = JSON.parse(await readFile(demoSessionPath, 'utf8')) as unknown;
  const publicPlan = projetarMeetingPlanPublico(criarMeetingPlanTeste());
  const controller = new AbortController();
  const { calls, fetcher } = criarMeetingFetcher({ plan: publicPlan, session: demoSession });

  const result = await carregarMeetingPublicData(fetcher, controller.signal);

  assert.deepEqual(
    calls.map((call) => call.endpoint),
    ['/api/meeting-plan', '/api/session'],
  );
  assert.deepEqual(
    calls.map((call) => call.signal),
    [controller.signal, controller.signal],
  );
  assert.deepEqual(result.plan, publicPlan);
  assert.deepEqual(result.session, demoSession);
});

test('informa falha HTTP da reuniao em linguagem amigavel', async () => {
  const demoSession = JSON.parse(await readFile(demoSessionPath, 'utf8')) as unknown;
  const publicPlan = projetarMeetingPlanPublico(criarMeetingPlanTeste());
  const { fetcher } = criarMeetingFetcher({
    plan: publicPlan,
    session: demoSession,
    planStatus: 503,
  });

  await assert.rejects(
    () => carregarMeetingPublicData(fetcher),
    /Não foi possível carregar a reunião.*HTTP 503/i,
  );
});

test('rejeita plano integral quando o endpoint publico vaza presenterGuide', async () => {
  const demoSession = JSON.parse(await readFile(demoSessionPath, 'utf8')) as unknown;
  const { fetcher } = criarMeetingFetcher({
    plan: criarMeetingPlanTeste(),
    session: demoSession,
  });

  await assert.rejects(() => carregarMeetingPublicData(fetcher), /presenterGuide/);
});

test('rejeita sessao que nao respeita o schema publico', async () => {
  const demoSession = JSON.parse(await readFile(demoSessionPath, 'utf8')) as Record<
    string,
    unknown
  >;
  const publicPlan = projetarMeetingPlanPublico(criarMeetingPlanTeste());
  const { fetcher } = criarMeetingFetcher({
    plan: publicPlan,
    session: { ...demoSession, schemaVersion: 99 },
  });

  await assert.rejects(() => carregarMeetingPublicData(fetcher), /schemaVersion/);
});

test('mantem a apresentacao compartilhada na fronteira publica', async () => {
  const sources = await Promise.all(
    [appPath, loaderPath, overviewPath, chapterPath, closeoutPath].map((path) =>
      readFile(path, 'utf8'),
    ),
  );
  const [appSource, loaderSource] = sources;
  const fetchTargets = [...appSource.matchAll(/fetch\((['"])([^'"]+)\1/g)].map(
    (match) => match[2],
  );

  assert.match(appSource, /carregarMeetingPublicData\(fetch, controller\.signal\)/);
  assert.deepEqual(fetchTargets, []);
  assert.doesNotMatch(appSource, /publicMeetingPlanSchema|sessionSchema|planResponse|sessionResponse/);
  assert.match(loaderSource, /\bpublicMeetingPlanSchema\b/);
  assert.match(loaderSource, /\bPublicMeetingPlan\b/);

  for (const source of sources) {
    assert.doesNotMatch(source, /meeting-presenter-plan/);
    assert.doesNotMatch(source, /\bpresenterGuide\b/);
    assert.doesNotMatch(source, /\bprivate\b|\bprivate(?:Meeting)?Plan\b/i);
  }
});

test('apresenta o contexto do produto antes do resumo executivo', async () => {
  const overviewSource = await readFile(overviewPath, 'utf8');

  assert.match(overviewSource, /\bPublicMeetingPlan\b/);
  assert.match(overviewSource, /Contexto do produto/);

  for (const label of [
    'Problema',
    'Objetivo da entrega',
    'Resultado esperado',
    'Como validar',
  ]) {
    assert.match(overviewSource, new RegExp(label));
  }

  for (const field of [
    'productContext',
    'problem',
    'affectedActors',
    'deliveryObjective',
    'expectedOutcome',
    'validationApproach',
  ]) {
    assert.match(overviewSource, new RegExp(`\\b${field}\\b`));
  }

  assert.ok(
    overviewSource.indexOf('Contexto do produto') < overviewSource.indexOf('title="Entregue"'),
  );
  assert.doesNotMatch(overviewSource, /Resultado confirmado/);

  for (const metadataBinding of [
    /plan\.source\.pullRequests/,
    /plan\.source\.label/,
    /plan\.chapters\.length/,
    /plan\.source\.baseRef/,
    /plan\.source\.headRef/,
  ]) {
    assert.match(overviewSource, metadataBinding);
  }

  assert.match(overviewSource, /title="Entregue"/);
  assert.match(overviewSource, /items=\{plan\.summary\.delivered\}/);
  assert.match(overviewSource, /title="Limites conhecidos"/);
  assert.match(overviewSource, /items=\{plan\.summary\.limits\}/);
  assert.match(overviewSource, /title="Decisões necessárias"/);
  assert.match(overviewSource, /items=\{plan\.summary\.decisions\}/);
  assert.match(overviewSource, /Validação da entrega/);
  assert.match(overviewSource, /plan\.validation\.map/);
  assert.match(overviewSource, /MeetingStatusBadge/);
  assert.doesNotMatch(overviewSource, /text-slate-500/);
  assert.match(overviewSource, /text-slate-400/);
});

test('organiza cada capitulo publico em quatro movimentos', async () => {
  const chapterSource = await readFile(chapterPath, 'utf8');

  assert.match(chapterSource, /\bPublicMeetingChapter\b/);

  for (const heading of [
    '1 · Contexto e regra de produto',
    '2 · Resposta técnica',
    '3 · Impacto esperado',
    '4 · Evidência e limite',
  ]) {
    assert.match(chapterSource, new RegExp(heading));
  }

  for (const label of [
    'Problema',
    'Regra adotada',
    'Entrega',
    'Como funciona',
    'Mudança na jornada',
    'Benefício esperado',
    'Sinal de sucesso',
    'Limite ou decisão',
  ]) {
    assert.match(chapterSource, new RegExp(label));
  }

  assert.match(chapterSource, /\{chapter\.title\}/);
  assert.match(chapterSource, /\{chapter\.objective\}/);
  assert.match(chapterSource, /new Set\(chapter\.statuses\)/);
  assert.match(chapterSource, /MeetingStatusBadge/);
  assert.match(chapterSource, /const evidenceLabel/);
  assert.match(chapterSource, /chapter\.evidence\.length/);
  assert.match(chapterSource, /chapter\.evidence\.slice\(0, 2\)\.map/);
  assert.match(chapterSource, /formatEvidence\(evidence\)/);
  assert.match(chapterSource, /onClick=\{onOpenEvidence\}/);
  assert.match(chapterSource, /Abrir evidências no código/);
  assert.match(chapterSource, /Perguntas para alinhamento/);
  assert.match(chapterSource, /onClick=\{onToggleQuestions\}/);
  assert.match(chapterSource, /chapter\.likelyQuestions\.length/);
  assert.match(chapterSource, /chapter\.likelyQuestions\.map/);
  assert.match(chapterSource, /item\.safeAnswer/);
  assert.doesNotMatch(chapterSource, /text-slate-500/);
  assert.match(chapterSource, /text-slate-400/);
});

test('move o foco e anuncia cada pagina publica da reuniao', async () => {
  const appSource = await readFile(appPath, 'utf8');

  assert.match(appSource, /const pageRegionRef = useRef<HTMLDivElement>\(null\)/);
  assert.match(appSource, /pageRegionRef\.current\?\.focus\(\{ preventScroll: true \}\)/);
  assert.match(appSource, /\[data, page\]/);
  assert.match(appSource, /role="region"/);
  assert.match(appSource, /tabIndex=\{-1\}/);
  assert.match(appSource, /aria-label=\{currentPageLabel\}/);
  assert.match(appSource, /aria-live="polite"/);
  assert.match(appSource, /aria-atomic="true"/);
  assert.match(appSource, /Visão geral da reunião/);
  assert.match(appSource, /Capítulo \$\{/);
  assert.match(appSource, /Fechamento da reunião/);
});

test('reutiliza chips de atores como lista semantica nos movimentos publicos', async () => {
  const [chipsSource, overviewSource, chapterSource] = await Promise.all([
    readFile(actorChipsPath, 'utf8').catch(() => ''),
    readFile(overviewPath, 'utf8'),
    readFile(chapterPath, 'utf8'),
  ]);

  assert.match(chipsSource, /export function MeetingActorChips/);
  assert.match(chipsSource, /<ul\s+aria-label="Pessoas e áreas afetadas"/);
  assert.match(chipsSource, /<li/);
  assert.match(chipsSource, /actors\.map/);
  assert.doesNotMatch(chipsSource, /text-slate-500/);
  assert.match(chipsSource, /text-slate-400/);

  assert.match(overviewSource, /import \{ MeetingActorChips \} from '\.\/MeetingActorChips'/);
  assert.match(
    overviewSource,
    /actors=\{plan\.productContext\.affectedActors\}/,
  );
  assert.doesNotMatch(overviewSource, /affectedActors\.map/);

  assert.match(chapterSource, /import \{ MeetingActorChips \} from '\.\/MeetingActorChips'/);
  assert.match(chapterSource, /actors=\{chapter\.product\.affectedActors\}/);
  assert.doesNotMatch(chapterSource, /function ActorChips|affectedActors\.map/);
});

test('tipa o fechamento com o plano publico', async () => {
  const closeoutSource = await readFile(closeoutPath, 'utf8');

  assert.match(closeoutSource, /PublicMeetingPlan\['closeout'\]/);
  assert.match(closeoutSource, /title="Confirmado"/);
  assert.match(closeoutSource, /items=\{closeout\.confirmed\}/);
  assert.match(closeoutSource, /title="Pendente"/);
  assert.match(closeoutSource, /items=\{closeout\.pending\}/);
  assert.match(closeoutSource, /title="Bloqueado"/);
  assert.match(closeoutSource, /items=\{closeout\.blocked\}/);
  assert.match(closeoutSource, /title="Próximos passos"/);
  assert.match(closeoutSource, /items=\{closeout\.nextActions\}/);
});
