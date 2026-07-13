import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  categoriaTexto,
  formatarMensagemCurta,
  montarBlocosPasso,
  nomeArquivoCurto,
  riscoTexto,
  statsArquivo,
  statusArquivoTexto,
} from '../shared/review-presenter.ts';

import type { Passo } from '../shared/session-schema.ts';

const passoBase: Passo = {
  id: 'abc123',
  indice: 2,
  tipo: 'commit',
  autor: 'Yuri',
  quando: '2026-07-09T03:00:00Z',
  mensagem: 'Adiciona validacao do usuario\n\nCorpo longo do commit',
  stats: {
    arquivos: 2,
    adicoes: 39,
    remocoes: 1,
  },
  arquivos: [
    {
      caminho:
        'src/Aride.Domain/Commands/Contracts/CreateClaimNotification/CreateClaimNotificationCommandValidation.cs',
      caminhoAnterior: null,
      status: 'M',
      binario: false,
      linguagem: 'csharp',
      hunks: [
        {
          velhoInicio: 18,
          velhoLinhas: 3,
          novoInicio: 18,
          novoLinhas: 3,
          linhas: [
            { tipo: 'ctx', texto: 'RuleFor(x => x.CreateByUserId)' },
            { tipo: 'del', texto: '.GreaterThanOrEqualTo(0)' },
            { tipo: 'add', texto: '.GreaterThan(0)' },
          ],
        },
      ],
      linhasDestaque: [[19, 19]],
      marcadoresRemocao: [],
    },
  ],
  anotacao: null,
};

test('formatadores retornam textos em pt-BR sem tocar no schema', () => {
  assert.equal(statusArquivoTexto.M, 'modificado');
  assert.equal(riscoTexto.medio, 'medio');
  assert.equal(categoriaTexto.feature, 'funcionalidade');
  assert.equal(
    nomeArquivoCurto(passoBase.arquivos[0].caminho),
    'CreateClaimNotificationCommandValidation.cs',
  );
});

test('statsArquivo soma adicoes e remocoes do hunk', () => {
  assert.deepEqual(statsArquivo(passoBase.arquivos[0]), { adicoes: 1, remocoes: 1 });
});

test('formatarMensagemCurta usa apenas a primeira linha', () => {
  assert.equal(formatarMensagemCurta(passoBase.mensagem), 'Adiciona validacao do usuario');
  assert.equal(formatarMensagemCurta(null), 'Sem mensagem de commit');
});

test('montarBlocosPasso cria fallback mecanico quando anotacao ainda nao existe', () => {
  const blocos = montarBlocosPasso(passoBase);

  assert.equal(blocos.titulo, 'Adiciona validacao do usuario');
  assert.equal(blocos.oQueMudou, '2 arquivos alterados, com +39 -1.');
  assert.equal(
    blocos.porQueImporta,
    'Anotacao da IA ainda nao chegou; use os arquivos e trechos destacados para revisar a mudanca.',
  );
  assert.equal(blocos.ondeRevisar, 'Comece por CreateClaimNotificationCommandValidation.cs.');
  assert.equal(blocos.risco, 'medio');
  assert.equal(blocos.categoria, 'chore');
});

test('montarBlocosPasso usa anotacao quando ela existe', () => {
  const passo: Passo = {
    ...passoBase,
    anotacao: {
      resumo: 'Valida usuario criador',
      o_que_mudou: 'A validacao exige usuario maior que zero.',
      por_que: 'Evita notificacao sem usuario valido.',
      risco: 'baixo',
      risco_motivo: 'Mudanca pequena e coberta por validacao.',
      impacto: 'Aberturas invalidas falham mais cedo.',
      categoria: 'fix',
      provider: 'codex',
      model: 'gpt',
      geradaEm: '2026-07-09T03:01:00Z',
    },
  };

  const blocos = montarBlocosPasso(passo);

  assert.equal(blocos.titulo, 'Valida usuario criador');
  assert.equal(blocos.oQueMudou, 'A validacao exige usuario maior que zero.');
  assert.equal(blocos.porQueImporta, 'Evita notificacao sem usuario valido.');
  assert.equal(blocos.ondeRevisar, 'Aberturas invalidas falham mais cedo.');
  assert.equal(blocos.risco, 'baixo');
  assert.equal(blocos.categoria, 'fix');
});
