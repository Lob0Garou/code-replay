import assert from 'node:assert/strict';
import { mkdir, rm, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { after, test } from 'node:test';

import {
  carregarMeetingPlan,
  validarMeetingPlanContraSessao,
} from '../meeting/meeting-plan-loader.ts';
import type { MeetingPlan } from '../shared/meeting-plan-schema.ts';
import type { Sessao } from '../shared/session-schema.ts';
import { criarMeetingPlanTeste } from './meeting-plan-fixture.ts';

const tmpRoot = resolve('test/.tmp/meeting-plan-loader');
const commit = 'a'.repeat(40);
const base = 'b'.repeat(40);

function sessao(): Sessao {
  return {
    schemaVersion: 1,
    gerador: 'code-replay/teste',
    criadoEm: '2026-07-16T12:00:00.000Z',
    repo: {
      nome: 'exemplo',
      raiz: '/repos/exemplo',
      branch: 'feature/reuniao',
    },
    fonte: {
      tipo: 'commits',
      ref: commit,
      base,
    },
    passos: [
      {
        id: commit,
        indice: 0,
        tipo: 'commit',
        autor: 'Equipe Demo',
        quando: '2026-07-16T12:00:00.000Z',
        mensagem: 'feat: adiciona abertura da reunião',
        stats: {
          arquivos: 1,
          adicoes: 10,
          remocoes: 0,
        },
        arquivos: [
          {
            caminho: 'src/Abertura.cs',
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
      },
    ],
  };
}

function roteiro(): MeetingPlan {
  return criarMeetingPlanTeste({
    baseRef: base,
    headRef: commit,
    evidencePath: 'src/Abertura.cs',
  });
}

async function salvarRoteiro(nome: string, conteudo: unknown): Promise<string> {
  const caminho = resolve(tmpRoot, nome);
  await mkdir(tmpRoot, { recursive: true });
  await writeFile(caminho, JSON.stringify(conteudo), 'utf8');
  return caminho;
}

after(async () => {
  await rm(tmpRoot, { recursive: true, force: true });
});

test('carrega um roteiro JSON v2 válido', async () => {
  const caminho = await salvarRoteiro('roteiro-valido.json', roteiro());

  const carregado = await carregarMeetingPlan(caminho);

  assert.equal(carregado.title, 'Reunião de entrega');
  assert.equal(carregado.version, 2);
});

test('informa o caminho version ao carregar Meeting Plan v1', async () => {
  const caminho = await salvarRoteiro('roteiro-v1.json', { ...roteiro(), version: 1 });

  await assert.rejects(() => carregarMeetingPlan(caminho), /Roteiro inválido em version/);
});

test('informa o caminho profundo de product.problem ausente', async () => {
  const semProblema = roteiro();
  delete (
    semProblema.chapters[0]!.product as unknown as { problem?: string }
  ).problem;
  const caminho = await salvarRoteiro('roteiro-sem-problema.json', semProblema);

  await assert.rejects(
    () => carregarMeetingPlan(caminho),
    /Roteiro inválido em chapters\.0\.product\.problem/,
  );
});

test('aceita um roteiro coerente com a sessão extraída', () => {
  assert.doesNotThrow(() => validarMeetingPlanContraSessao(roteiro(), sessao()));
});

test('rejeita baseRef e headRef diferentes da sessão extraída', () => {
  const baseDiferente = roteiro();
  baseDiferente.source.baseRef = 'c'.repeat(40);
  assert.throws(
    () => validarMeetingPlanContraSessao(baseDiferente, sessao()),
    /baseRef do roteiro não corresponde à sessão/,
  );

  const headDiferente = roteiro();
  headDiferente.source.headRef = 'c'.repeat(40);
  assert.throws(
    () => validarMeetingPlanContraSessao(headDiferente, sessao()),
    /headRef do roteiro não corresponde à sessão/,
  );
});

test('rejeita commit de capítulo ausente da sessão', () => {
  const commitAusente = roteiro();
  commitAusente.chapters[0]!.commits = ['c'.repeat(40)];

  assert.throws(
    () => validarMeetingPlanContraSessao(commitAusente, sessao()),
    /commit do capítulo não pertence à sessão/,
  );
});

test('rejeita arquivo de evidência ausente do commit', () => {
  const evidenciaAusente = roteiro();
  evidenciaAusente.chapters[0]!.evidence[0]!.path = 'src/Ausente.cs';

  assert.throws(
    () => validarMeetingPlanContraSessao(evidenciaAusente, sessao()),
    /evidência não pertence ao commit/,
  );
});
