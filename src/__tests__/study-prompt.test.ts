import assert from 'node:assert/strict';
import { test } from 'node:test';

import { montarPromptEstudo } from '../study/prompt.ts';

import type { Passo } from '../shared/session-schema.ts';

const passo: Passo = {
  id: 'commit-prompt',
  indice: 0,
  tipo: 'commit',
  autor: 'Yuri',
  quando: '2026-07-13T12:00:00Z',
  mensagem: 'feat: cria base central',
  stats: { arquivos: 1, adicoes: 3, remocoes: 0 },
  arquivos: [
    {
      caminho: 'src/Domain/CentralClaim.cs',
      caminhoAnterior: null,
      status: 'A',
      binario: false,
      linguagem: 'csharp',
      hunks: [
        {
          velhoInicio: 0,
          velhoLinhas: 0,
          novoInicio: 1,
          novoLinhas: 3,
          linhas: [
            { tipo: 'add', texto: 'public sealed class CentralClaim' },
            { tipo: 'add', texto: '{' },
            { tipo: 'add', texto: '}' },
          ],
        },
      ],
      linhasDestaque: [[1, 3]],
      marcadoresRemocao: [],
    },
  ],
  anotacao: null,
};

test('prompt exige visao de produto, limites, validacao e evidencias', () => {
  const prompt = montarPromptEstudo({
    passo,
    repoNome: 'portoseguro-road',
    branch: 'feat/base-central-sinistros',
  });

  assert.match(prompt, /"produto"/);
  assert.match(prompt, /"negocio"/);
  assert.match(prompt, /"validacao"/);
  assert.match(prompt, /"arquivos"/);
  assert.match(prompt, /"conexoes"/);
  assert.match(prompt, /evidencias/i);
  assert.match(prompt, /nao invente contexto externo/i);
  assert.match(prompt, /mensagem do commit.*nao e prova/i);
  assert.match(prompt, /CentralClaim\.cs/);
});
