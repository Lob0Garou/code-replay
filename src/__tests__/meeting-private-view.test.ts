import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';

import { criarMeetingPlanTeste } from './meeting-plan-fixture.ts';
import { projetarMeetingPlanPublico } from '../meeting/meeting-plan-view.ts';

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const meetingRoot = resolve(repoRoot, 'ui/src/components/Meeting');
const loaderModuleUrl = new URL(
  '../../ui/src/components/Meeting/loadMeetingPresenterData.ts',
  import.meta.url,
);
const alignmentModuleUrl = new URL(
  '../../ui/src/components/Meeting/meetingEvidenceAlignment.ts',
  import.meta.url,
);

const appPath = resolve(repoRoot, 'ui/src/App.tsx');
const loaderPath = resolve(meetingRoot, 'loadMeetingPresenterData.ts');
const hookPath = resolve(meetingRoot, 'useMeetingPresenterSync.ts');
const controllerPath = resolve(meetingRoot, 'meetingPresenterSyncController.ts');
const timerPath = resolve(meetingRoot, 'MeetingPresenterTimer.tsx');
const consolePath = resolve(meetingRoot, 'MeetingPresenterConsole.tsx');
const meetingAppPath = resolve(meetingRoot, 'MeetingApp.tsx');
const drawerPath = resolve(meetingRoot, 'MeetingEvidenceDrawer.tsx');
const uiTsconfigPath = resolve(repoRoot, 'ui/tsconfig.json');

type PresenterFetcher = (
  endpoint: string,
  init?: { signal?: AbortSignal },
) => Promise<Response>;

type PresenterLoader = (
  fetcher: PresenterFetcher,
  signal?: AbortSignal,
) => Promise<unknown>;

type EvidenceAlignmentState = {
  selectionKey: string | null;
  aligned: boolean;
};

type EvidenceAlignmentInput = {
  open: boolean;
  selectedEvidenceKey: string | null;
  targetResolved: boolean;
  displayedStepMatchesSelected: boolean;
  displayedFileMatchesSelected: boolean;
};

type EvidenceAlignmentResult = {
  nextState: EvidenceAlignmentState;
  evidenceAlignmentPending: boolean;
  showCodeViewer: boolean;
};

async function importarLoaderPrivado(): Promise<PresenterLoader> {
  const module = (await import(loaderModuleUrl.href)) as {
    loadMeetingPresenterData: PresenterLoader;
  };

  return module.loadMeetingPresenterData;
}

async function importarAlinhamentoEvidencia(): Promise<(
  state: EvidenceAlignmentState,
  input: EvidenceAlignmentInput,
) => EvidenceAlignmentResult> {
  const module = (await import(alignmentModuleUrl.href)) as {
    resolveMeetingEvidenceAlignment: (
      state: EvidenceAlignmentState,
      input: EvidenceAlignmentInput,
    ) => EvidenceAlignmentResult;
  };

  return module.resolveMeetingEvidenceAlignment;
}

function jsonResponse(value: unknown, status = 200): Response {
  return new Response(JSON.stringify(value), {
    status,
    headers: { 'content-type': 'application/json' },
  });
}

test('carrega o plano integral somente pelo endpoint privado', async () => {
  const loadMeetingPresenterData = await importarLoaderPrivado();
  const plan = criarMeetingPlanTeste();
  const controller = new AbortController();
  const calls: Array<{ endpoint: string; signal: AbortSignal | undefined }> = [];
  const fetcher: PresenterFetcher = async (endpoint, init) => {
    calls.push({ endpoint, signal: init?.signal });
    return jsonResponse(plan);
  };

  const result = await loadMeetingPresenterData(fetcher, controller.signal);

  assert.deepEqual(calls, [
    { endpoint: '/api/meeting-presenter-plan', signal: controller.signal },
  ]);
  assert.deepEqual(result, plan);
});

test('informa falha HTTP privada em linguagem amigável', async () => {
  const loadMeetingPresenterData = await importarLoaderPrivado();
  const fetcher: PresenterFetcher = async () => jsonResponse({ erro: 'indisponível' }, 503);

  await assert.rejects(
    () => loadMeetingPresenterData(fetcher),
    /Não foi possível carregar a visão privada da reunião.*HTTP 503/i,
  );
});

test('rejeita uma projeção pública sem presenterGuide', async () => {
  const loadMeetingPresenterData = await importarLoaderPrivado();
  const publicPlan = projetarMeetingPlanPublico(criarMeetingPlanTeste());
  const fetcher: PresenterFetcher = async () => jsonResponse(publicPlan);

  await assert.rejects(() => loadMeetingPresenterData(fetcher), /presenterGuide/);
});

test('seleciona o console somente dentro do runtime de reunião', async () => {
  const source = await readFile(appPath, 'utf8');

  assert.match(source, /resolverMeetingView/);
  assert.match(source, /MeetingPresenterConsole/);
  assert.match(
    source,
    /if \(runtime\.mode === 'meeting'\)[\s\S]*resolverMeetingView\(window\.location\.search\)[\s\S]*<MeetingPresenterConsole \/>[\s\S]*<MeetingApp \/>[\s\S]*return <StudyApp \/>/,
  );
  assert.ok(
    source.indexOf("runtime.mode === 'meeting'") <
      source.indexOf('resolverMeetingView(window.location.search)'),
  );
});

test('console privado expõe aviso, sincronização, roteiro e cronômetro sem sessão pública', async () => {
  const [source, loaderSource, timerSource] = await Promise.all([
    readFile(consolePath, 'utf8'),
    readFile(loaderPath, 'utf8'),
    readFile(timerPath, 'utf8'),
  ]);

  assert.match(source, /VISÃO PRIVADA — NÃO COMPARTILHAR/);
  assert.match(source, /Conectado/);
  assert.match(source, /Aguardando apresentação/);
  assert.match(source, /Sincronização indisponível/);
  assert.match(source, /MeetingPresenterTimer/);

  for (const field of [
    'plannedMinutes',
    'opening',
    'safeNarrative',
    'productToTechnicalBridge',
    'avoidClaims',
    'likelyQuestions',
    'safeAnswer',
    'nextTransition',
    'confirmed',
    'pending',
    'blocked',
    'nextActions',
  ]) {
    assert.match(source, new RegExp(`\\b${field}\\b`));
  }

  assert.match(source, /loadMeetingPresenterData\(fetch, controller\.signal\)/);
  assert.match(source, /index: current\.evidence\.index/);
  assert.match(source, /Abrir evidência selecionada/);
  assert.match(source, /aria-label=\{[\s\S]*evidência selecionada/i);
  assert.match(loaderSource, /\/api\/meeting-presenter-plan/);
  assert.match(loaderSource, /meetingPlanSchema\.parse/);
  assert.doesNotMatch(`${source}\n${loaderSource}`, /\/api\/session/);

  assert.match(timerSource, /Date\.now\(\)/);
  assert.match(timerSource, /setInterval/);
  assert.match(timerSource, /clearInterval/);
  assert.match(timerSource, /calcularTempoDecorrido/);
  assert.match(timerSource, /Tempo excedido/);
  assert.match(timerSource, /Iniciar/);
  assert.match(timerSource, /Pausar/);
  assert.match(timerSource, /Zerar/);
});

test('hook usa somente BroadcastChannel e o núcleo puro com cleanup completo', async () => {
  const [source, controllerSource] = await Promise.all([
    readFile(hookPath, 'utf8'),
    readFile(controllerPath, 'utf8'),
  ]);
  const syncSource = `${source}\n${controllerSource}`;

  assert.match(source, /crypto\.randomUUID\(\)/);
  assert.match(source, /new BroadcastChannel\(MEETING_CHANNEL\)/);
  assert.match(source, /baseRef.*headRef|headRef.*baseRef/s);
  assert.match(source, /meetingPresenterSyncController/);
  assert.match(source, /pageshow/);
  assert.match(source, /visibilitychange/);
  assert.match(source, /document\.visibilityState === 'visible'/);
  assert.match(source, /requestState\(\)/);

  for (const token of [
    "'hello'",
    "'request-state'",
    "'heartbeat'",
    "'state'",
    "'goodbye'",
    'meetingSyncEnvelopeSchema',
    'aplicarMensagem',
    'normalizarEstadoApresentacao',
    'incrementarRevisaoLocal',
    'criarEstadoApresentacao',
    'clearInterval',
    '.close()',
  ]) {
    assert.match(syncSource, new RegExp(token.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')));
  }

  assert.doesNotMatch(
    syncSource,
    /localStorage|sessionStorage|WebSocket|EventSource|fetch\s*\(/,
  );
});

test('apresentação pública usa o hook e mantém loader e drawer estritamente públicos', async () => {
  const [appSource, drawerSource] = await Promise.all([
    readFile(meetingAppPath, 'utf8'),
    readFile(drawerPath, 'utf8'),
  ]);

  assert.match(appSource, /useMeetingPresenterSync/);
  assert.match(appSource, /carregarMeetingPublicData\(fetch, controller\.signal\)/);
  assert.match(appSource, /evidenceIndex=\{/);
  assert.match(appSource, /onEvidenceIndexChange=\{/);
  assert.match(appSource, /questionsPage === page/);
  assert.match(appSource, /helpPage === page/);
  assert.match(appSource, /onRestoreFocusFallback=\{/);
  assert.doesNotMatch(appSource, /meeting-presenter-plan|presenterGuide/);

  assert.match(drawerSource, /evidenceIndex: number/);
  assert.match(drawerSource, /onEvidenceIndexChange: \(index: number\) => void/);
  assert.match(drawerSource, /onEvidenceIndexChange\(index\)/);
  assert.match(drawerSource, /displayingCuratedReference/);
  assert.match(drawerSource, /Alinhando evidência/);
  assert.match(drawerSource, /isConnected/);
  assert.match(drawerSource, /tabIndex >= 0/);
  assert.match(drawerSource, /onRestoreFocusFallback/);
  assert.match(drawerSource, /resolveMeetingEvidenceAlignment/);
  assert.match(
    drawerSource,
    /showCodeViewer\s*\?\s*\([\s\S]*<CodeViewer/,
  );
  assert.doesNotMatch(drawerSource, /previousOpen|setEvidenceIndex/);
});

test('drawer bloqueia troca remota sem desmontar viewer após navegação manual', async () => {
  const resolveAlignment = await importarAlinhamentoEvidencia();
  const alignedA: EvidenceAlignmentState = {
    selectionKey: 'capitulo:0:commit-a:arquivo-a.ts',
    aligned: true,
  };

  const remoteSelection = resolveAlignment(alignedA, {
    open: true,
    selectedEvidenceKey: 'capitulo:1:commit-b:arquivo-b.ts',
    targetResolved: true,
    displayedStepMatchesSelected: true,
    displayedFileMatchesSelected: false,
  });

  assert.equal(remoteSelection.showCodeViewer, false);
  assert.equal(remoteSelection.evidenceAlignmentPending, true);
  assert.deepEqual(remoteSelection.nextState, {
    selectionKey: 'capitulo:1:commit-b:arquivo-b.ts',
    aligned: false,
  });

  const curatedTargetApplied = resolveAlignment(remoteSelection.nextState, {
    open: true,
    selectedEvidenceKey: 'capitulo:1:commit-b:arquivo-b.ts',
    targetResolved: true,
    displayedStepMatchesSelected: true,
    displayedFileMatchesSelected: true,
  });

  assert.equal(curatedTargetApplied.showCodeViewer, true);
  assert.equal(curatedTargetApplied.evidenceAlignmentPending, false);
  assert.equal(curatedTargetApplied.nextState.aligned, true);

  const adjacentFileSelected = resolveAlignment(curatedTargetApplied.nextState, {
    open: true,
    selectedEvidenceKey: 'capitulo:1:commit-b:arquivo-b.ts',
    targetResolved: true,
    displayedStepMatchesSelected: true,
    displayedFileMatchesSelected: false,
  });

  assert.equal(adjacentFileSelected.showCodeViewer, true);
  assert.equal(adjacentFileSelected.evidenceAlignmentPending, false);
  assert.deepEqual(adjacentFileSelected.nextState, curatedTargetApplied.nextState);
});

test('typecheck da UI incorpora imports TypeScript com extensão', async () => {
  const config = JSON.parse(await readFile(uiTsconfigPath, 'utf8')) as {
    compilerOptions?: { allowImportingTsExtensions?: unknown };
  };

  assert.equal(config.compilerOptions?.allowImportingTsExtensions, true);
});
