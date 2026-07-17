import assert from 'node:assert/strict';
import { test } from 'node:test';

import { criarMeetingPlanTeste } from './meeting-plan-fixture.ts';
import { projetarMeetingPlanPublico } from '../meeting/meeting-plan-view.ts';
import {
  meetingPlanSchema,
  publicMeetingPlanSchema,
} from '../shared/meeting-plan-schema.ts';

const sentinelaPrivada = 'SENTINELA_PRIVADA_NAO_COMPARTILHAR';
const sentinelaRespostaPublica = 'SENTINELA_RESPOSTA_SEGURA_PUBLICA';

test('projeção pública remove somente presenterGuide sem alterar a origem', () => {
  const plan = criarMeetingPlanTeste();
  plan.presenterGuide.opening.script = sentinelaPrivada;
  plan.chapters[0]!.likelyQuestions[0]!.safeAnswer = sentinelaRespostaPublica;
  const original = structuredClone(plan);

  const publicPlan = projetarMeetingPlanPublico(plan);
  const serialized = JSON.stringify(publicPlan);

  assert.equal(meetingPlanSchema.safeParse(plan).success, true);
  assert.equal(publicMeetingPlanSchema.safeParse(publicPlan).success, true);
  assert.deepEqual(
    Object.keys(publicPlan),
    Object.keys(plan).filter((key) => key !== 'presenterGuide'),
  );
  assert.equal(serialized.includes('presenterGuide'), false);
  assert.equal(serialized.includes(sentinelaPrivada), false);
  assert.equal(serialized.includes(sentinelaRespostaPublica), true);
  assert.deepEqual(publicPlan.chapters[0]!.likelyQuestions, plan.chapters[0]!.likelyQuestions);
  assert.deepEqual(plan, original);
});
