import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  montarGuiaMecanico,
  rotuloCamada,
  rotuloConfianca,
  rotuloRelevancia,
} from '../study/presenter.ts';

import type { Passo } from '../shared/session-schema.ts';

const passo: Passo = {
  id: 'commit-1',
  indice: 0,
  tipo: 'commit',
  autor: 'Yuri',
  quando: '2026-07-13T12:00:00Z',
  mensagem: 'feat(sinistro): adiciona base central',
  stats: { arquivos: 2, adicoes: 120, remocoes: 3 },
  arquivos: [
    {
      caminho: 'src/Aride.Domain.Model/Entities/Claims/CentralClaim.cs',
      caminhoAnterior: null,
      status: 'A',
      binario: false,
      linguagem: 'csharp',
      hunks: [
        {
          velhoInicio: 0,
          velhoLinhas: 0,
          novoInicio: 1,
          novoLinhas: 4,
          linhas: [
            { tipo: 'add', texto: 'public sealed class CentralClaim' },
            { tipo: 'add', texto: '{' },
            { tipo: 'add', texto: 'if (organizationId <= 0)' },
            { tipo: 'add', texto: 'throw new ArgumentOutOfRangeException();' },
          ],
        },
      ],
      linhasDestaque: [],
      marcadoresRemocao: [],
    },
    {
      caminho: 'src/Aride.UnityTests/CentralClaimTests.cs',
      caminhoAnterior: null,
      status: 'A',
      binario: false,
      linguagem: 'csharp',
      hunks: [],
      linhasDestaque: [],
      marcadoresRemocao: [],
    },
  ],
  anotacao: null,
};

test('fallback mecanico descreve arquivos sem inventar problema de produto', () => {
  const guia = montarGuiaMecanico(passo);

  assert.equal(guia.passoId, 'commit-1');
  assert.equal(guia.metadados.origem, 'mecanica');
  assert.equal(guia.produto.entrega.texto, 'O commit declara a entrega: adiciona base central.');
  assert.match(guia.produto.problema.texto, /motivo de negócio específico não está comprovado/i);
  assert.match(guia.produto.capacidade.texto, /elementos de domínio/i);
  assert.match(guia.produto.antes.texto, /não faziam parte da base/i);
  assert.match(guia.produto.depois.texto, /passam a existir/i);
  assert.match(guia.produto.impacto.texto, /capacidade interna/i);
  assert.match(guia.negocio.limites.map((item) => item.texto).join(' '), /controller|api/i);
});

test('fallback explica papel e aprendizado de cada arquivo', () => {
  const guia = montarGuiaMecanico(passo);
  const dominio = guia.arquivos[0];
  const teste = guia.arquivos[1];

  assert.equal(dominio?.camada, 'dominio');
  assert.equal(dominio?.relevancia, 'principal');
  assert.match(dominio?.papel ?? '', /regra|negocio/i);
  assert.match(dominio?.aprendizado ?? '', /invariante|comportamento/i);
  assert.equal(teste?.camada, 'teste');
  assert.equal(teste?.relevancia, 'prova');
  assert.equal(guia.validacao.testes.length, 1);
  assert.equal(guia.validacao.testes[0]?.confianca, 'confirmada');
  assert.match(guia.negocio.regras[0]?.texto ?? '', /organizationId <= 0/);
  assert.equal(guia.conexoes.length, 1);
  assert.equal(guia.conexoes[0]?.de, dominio?.caminho);
  assert.equal(guia.conexoes[0]?.para, teste?.caminho);
});

test('rotulos de estudo sao objetivos e em portugues', () => {
  assert.equal(rotuloConfianca.confirmada, 'confirmado no código');
  assert.equal(rotuloConfianca.inferida, 'inferido do commit');
  assert.equal(rotuloCamada.persistencia, 'persistência');
  assert.equal(rotuloRelevancia.prova, 'prova');
});
