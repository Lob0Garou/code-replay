import assert from 'node:assert/strict';
import { test } from 'node:test';

import { adicionarGuiaAoMapa, montarGuiaMecanico } from '../study/presenter.ts';

import type { Passo } from '../shared/session-schema.ts';

const passo: Passo = {
  id: 'store-step',
  indice: 0,
  tipo: 'commit',
  autor: 'Yuri',
  quando: '2026-07-13T12:00:00Z',
  mensagem: 'feat: estudo',
  stats: { arquivos: 0, adicoes: 0, remocoes: 0 },
  arquivos: [],
  anotacao: null,
};

test('atualizacao preserva guias por passo sem mutar o mapa anterior', () => {
  const guia = montarGuiaMecanico(passo);
  const anterior = { existente: { ...guia, passoId: 'existente' } };

  const atualizado = adicionarGuiaAoMapa(anterior, 'store-step', guia);

  assert.equal(atualizado['store-step'], guia);
  assert.equal(atualizado.existente, anterior.existente);
  assert.equal('store-step' in anterior, false);
});
