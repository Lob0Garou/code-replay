import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  diferencaEmDias,
  isDataPtBr,
  mensagemFormato,
  parseDataPtBr,
} from './parse-data.ts';
import { criarExemploHoje, explicarFormato, normalizarDataEntrada } from './normalizar-data.ts';

test('parseDataPtBr converte uma data brasileira para ISO', () => {
  const resultado = parseDataPtBr('08/07/2026');

  assert.equal(resultado.iso, '2026-07-08');
  assert.deepEqual(resultado.componentes, {
    dia: 8,
    mes: 7,
    ano: 2026,
  });
});

test('parseDataPtBr tolera espaços ao redor das barras', () => {
  const resultado = parseDataPtBr(' 08 / 07 / 2026 ');

  assert.equal(resultado.iso, '2026-07-08');
});

test('parseDataPtBr rejeita datas impossíveis no calendário', () => {
  assert.throws(() => parseDataPtBr('31/02/2026'), /inexistente/);
});

test('isDataPtBr diferencia valores válidos e inválidos', () => {
  assert.equal(isDataPtBr('1/1/2026'), true);
  assert.equal(isDataPtBr('2026-01-01'), false);
});

test('diferencaEmDias calcula intervalos em UTC', () => {
  assert.equal(diferencaEmDias('08/07/2026', '10/07/2026'), 2);
});

test('normalizarDataEntrada compacta espaços e separadores', () => {
  assert.equal(normalizarDataEntrada(' 08 / 07 / 2026 '), '08/07/2026');
});

test('explicarFormato orienta o usuário em português', () => {
  assert.match(explicarFormato(), /DD\/MM\/AAAA/);
  assert.match(mensagemFormato, /DD\/MM\/AAAA/);
});

test('criarExemploHoje usa UTC para evitar fuso local', () => {
  const data = new Date('2026-07-08T23:30:00.000Z');

  assert.equal(criarExemploHoje(data), '08/07/2026');
});
