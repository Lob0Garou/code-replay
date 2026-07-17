import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  classificarPagina,
  limitarPagina,
  resolverMeetingView,
  rotuloValidationStatus,
  tomValidationStatus,
} from '../meeting/presenter.ts';

test('classifica e limita a navegação determinística de uma reunião com oito capítulos', () => {
  assert.deepEqual(classificarPagina(0, 8), { tipo: 'overview' });
  assert.deepEqual(classificarPagina(1, 8), { tipo: 'chapter', chapterIndex: 0 });
  assert.deepEqual(classificarPagina(8, 8), { tipo: 'chapter', chapterIndex: 7 });
  assert.deepEqual(classificarPagina(9, 8), { tipo: 'closeout' });
  assert.equal(limitarPagina(-1, 8), 0);
  assert.equal(limitarPagina(10, 8), 9);
});

test('apresenta o rótulo de stub e os tons de validação esperados', () => {
  assert.equal(rotuloValidationStatus.stub, 'Stub — sem integração externa');
  assert.equal(tomValidationStatus.stub, 'warning');
  assert.equal(tomValidationStatus.not_validated_official, 'neutral');
  assert.equal(tomValidationStatus.blocked_environment, 'danger');
  assert.equal(tomValidationStatus.confirmed_code, 'success');
});

test('resolve a visão de reunião somente para o parâmetro exato do apresentador', () => {
  assert.equal(resolverMeetingView(''), 'shared');
  assert.equal(resolverMeetingView('?visao=apresentador'), 'presenter');
  assert.equal(resolverMeetingView('?visao=desconhecida'), 'shared');
  assert.equal(resolverMeetingView('?visao=Apresentador'), 'shared');
  assert.equal(resolverMeetingView('?visao=apresentador&origem=atalho'), 'presenter');
});
