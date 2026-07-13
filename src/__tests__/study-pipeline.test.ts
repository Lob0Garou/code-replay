import assert from 'node:assert/strict';
import { test } from 'node:test';

import { gerarGuiaEstudo } from '../study/pipeline.ts';
import { executarClaude } from '../annotator/providers/claude.ts';
import { executarCodex } from '../annotator/providers/codex.ts';

import type { Passo } from '../shared/session-schema.ts';

const passo: Passo = {
  id: 'commit-pipeline',
  indice: 0,
  tipo: 'commit',
  autor: 'Yuri',
  quando: '2026-07-13T12:00:00Z',
  mensagem: 'feat: cria base central',
  stats: { arquivos: 1, adicoes: 1, remocoes: 0 },
  arquivos: [
    {
      caminho: 'src/Domain/CentralClaim.cs',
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

function afirmacao(texto: string) {
  return {
    texto,
    confianca: 'confirmada',
    evidencias: [{ caminho: 'src/Domain/CentralClaim.cs', simbolo: 'CentralClaim' }],
  };
}

function respostaValida() {
  return JSON.stringify({
    produto: {
      entrega: afirmacao('Cria o registro central.'),
      problema: afirmacao('Faltava uma raiz central.'),
      capacidade: afirmacao('Registra sinistros com identidade.'),
      antes: afirmacao('Nao havia agregado central.'),
      depois: afirmacao('O agregado passa a existir.'),
      impacto: afirmacao('Permite evoluir rastreabilidade.'),
    },
    negocio: { regras: [afirmacao('A referencia e obrigatoria.')], limites: [] },
    validacao: { testes: [], verificacoes: [afirmacao('Executar testes de dominio.')] },
    arquivos: [
      {
        caminho: 'src/Domain/CentralClaim.cs',
        camada: 'dominio',
        relevancia: 'principal',
        papel: 'Modela o sinistro central.',
        explicacao: 'Protege identidade e estado.',
        aprendizado: 'Observe as invariantes.',
        evidencias: [{ caminho: 'src/Domain/CentralClaim.cs', simbolo: 'CentralClaim' }],
      },
    ],
    conexoes: [],
  });
}

const entrada = { passo, repoNome: 'portoseguro-road', branch: 'feat/base' };

test('providers expõem o executor generico preservando os anotadores existentes', () => {
  assert.equal(typeof executarCodex, 'function');
  assert.equal(typeof executarClaude, 'function');
});

test('pipeline valida resposta rica e adiciona metadados confiaveis', async () => {
  const guia = await gerarGuiaEstudo(entrada, {
    origem: 'codex',
    executar: async () => respostaValida(),
  });

  assert.equal(guia.passoId, 'commit-pipeline');
  assert.equal(guia.metadados.origem, 'codex');
  assert.equal(guia.produto.capacidade.texto, 'Registra sinistros com identidade.');
});

test('pipeline cai para leitura mecanica quando resposta e invalida', async () => {
  const guia = await gerarGuiaEstudo(entrada, {
    origem: 'codex',
    executar: async () => 'resposta sem json',
  });

  assert.equal(guia.metadados.origem, 'mecanica');
  assert.match(guia.produto.problema.texto, /motivo de negócio específico não está comprovado/i);
});

test('pipeline rejeita evidencia que nao pertence ao commit', async () => {
  const resposta = JSON.parse(respostaValida()) as {
    produto: { entrega: { evidencias: Array<{ caminho: string; simbolo: string | null }> } };
  };
  resposta.produto.entrega.evidencias[0] = {
    caminho: 'src/arquivo-fora-do-commit.cs',
    simbolo: null,
  };

  const guia = await gerarGuiaEstudo(entrada, {
    origem: 'codex',
    executar: async () => JSON.stringify(resposta),
  });

  assert.equal(guia.metadados.origem, 'mecanica');
});

test('pipeline mecanico nao chama executor', async () => {
  let chamadas = 0;
  const guia = await gerarGuiaEstudo(entrada, {
    origem: 'mecanica',
    executar: async () => {
      chamadas += 1;
      return respostaValida();
    },
  });

  assert.equal(chamadas, 0);
  assert.equal(guia.metadados.origem, 'mecanica');
});
