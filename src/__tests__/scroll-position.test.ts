import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  calcularScrollCentralizado,
  resolverComportamentoScroll,
} from '../shared/scroll-position.ts';

test('centraliza a linha destacada dentro do container', () => {
  assert.equal(calcularScrollCentralizado(800, 400, 20), 610);
});

test('limita o scroll centralizado ao inicio do container', () => {
  assert.equal(calcularScrollCentralizado(40, 400, 20), 0);
});

test('remove animacao quando o usuario prefere movimento reduzido', () => {
  assert.equal(resolverComportamentoScroll(true), 'auto');
});

test('mantem animacao quando movimento reduzido nao foi solicitado', () => {
  assert.equal(resolverComportamentoScroll(false), 'smooth');
});
