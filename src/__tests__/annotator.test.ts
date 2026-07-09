import assert from 'node:assert/strict';
import { rm } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { after, test } from 'node:test';

import { anotarSessao } from '../annotator/pipeline.ts';
import { montarPrompt } from '../annotator/prompt.ts';
import { CodexAnotador } from '../annotator/providers/codex.ts';
import { NoneAnotador } from '../annotator/providers/none.ts';
import { anotacaoIaSchema } from '../annotator/types.ts';
import { sessionSchema } from '../shared/session-schema.ts';
import type { Anotacao, Arquivo, LinhaDiff, Passo, Sessao } from '../shared/session-schema.ts';
import type { Anotador, AnotacaoIa, EntradaAnotacao } from '../annotator/types.ts';

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const tmpRoot = resolve(repoRoot, 'test/.tmp/annotator');

const agora = '2026-07-08T12:00:00.000Z';

const anotacaoExistente: Anotacao = {
  resumo: 'Anotacao existente',
  o_que_mudou: 'Ja estava anotado.',
  por_que: 'Fixture inicial.',
  risco: 'baixo',
  risco_motivo: 'Sem risco relevante.',
  impacto: 'Mantem o passo pronto.',
  categoria: 'chore',
  provider: 'fixture',
  model: 'fixture-v1',
  geradaEm: agora,
};

function anotacaoIa(parcial: Partial<AnotacaoIa> = {}): AnotacaoIa {
  return {
    resumo: 'Resumo valido do passo',
    o_que_mudou: 'Descreve objetivamente as alteracoes reais deste passo.',
    por_que: 'Explica a motivacao tecnica com base na mensagem e nos arquivos.',
    risco: 'baixo',
    risco_motivo: 'Mudanca pequena e localizada.',
    impacto: 'Impacto limitado ao escopo alterado.',
    categoria: 'feature',
    ...parcial,
  };
}

function linhas(tipo: LinhaDiff['tipo'], quantidade: number, prefixo: string): LinhaDiff[] {
  return Array.from({ length: quantidade }, (_, indice) => ({
    tipo,
    texto: `${prefixo} ${indice}`,
  }));
}

function arquivo(
  caminho: string,
  status: Arquivo['status'],
  linhasDiff: LinhaDiff[],
  extras: Partial<Arquivo> = {},
): Arquivo {
  const adicoes = linhasDiff.filter((linha) => linha.tipo === 'add').length;
  const remocoes = linhasDiff.filter((linha) => linha.tipo === 'del').length;
  const contexto = linhasDiff.filter((linha) => linha.tipo === 'ctx').length;

  return {
    caminho,
    caminhoAnterior: null,
    status,
    binario: false,
    linguagem: caminho.endsWith('.md') ? 'markdown' : 'typescript',
    hunks: [
      {
        velhoInicio: status === 'A' ? 0 : 1,
        velhoLinhas: status === 'A' ? 0 : remocoes + contexto,
        novoInicio: status === 'D' ? 0 : 1,
        novoLinhas: status === 'D' ? 0 : adicoes + contexto,
        linhas: linhasDiff,
      },
    ],
    linhasDestaque: [],
    marcadoresRemocao: [],
    ...extras,
  };
}

function contarLinhas(passoArquivo: Arquivo, tipo: LinhaDiff['tipo']): number {
  return passoArquivo.hunks.reduce(
    (total, hunk) => total + hunk.linhas.filter((linha) => linha.tipo === tipo).length,
    0,
  );
}

function passo(
  id: string,
  arquivos: Arquivo[],
  extras: Partial<Passo> = {},
): Passo {
  return {
    id,
    indice: extras.indice ?? 0,
    tipo: 'commit',
    autor: 'Teste',
    quando: agora,
    mensagem: `feat: ${id}`,
    stats: {
      arquivos: arquivos.length,
      adicoes: arquivos.reduce((total, item) => total + contarLinhas(item, 'add'), 0),
      remocoes: arquivos.reduce((total, item) => total + contarLinhas(item, 'del'), 0),
    },
    arquivos,
    anotacao: null,
    ...extras,
  };
}

function sessao(passos: Passo[]): Sessao {
  return {
    schemaVersion: 1,
    gerador: 'code-replay-test',
    criadoEm: agora,
    repo: {
      nome: 'repo-teste',
      raiz: '',
      branch: 'main',
    },
    fonte: {
      tipo: 'fixture',
      ref: 'teste',
      base: 'main',
    },
    passos,
  };
}

function entrada(passoAtual: Passo): EntradaAnotacao {
  return {
    passo: passoAtual,
    repoNome: 'repo-teste',
    branch: 'main',
    indice: 1,
    total: 1,
  };
}

after(async () => {
  await rm(tmpRoot, { recursive: true, force: true });
});

test('pipeline anota apenas passos pendentes, em ordem, respeita limite e valida a sessao', async () => {
  const chamadas: string[] = [];
  const anotador: Anotador = {
    nome: 'codex',
    modelo: 'fake-model',
    async anotar(entradaAtual) {
      chamadas.push(entradaAtual.passo.id);
      return anotacaoIa({ resumo: `Anotado ${entradaAtual.passo.id}` });
    },
  };
  const cacheDir = resolve(tmpRoot, 'pipeline-limite');
  const base = sessao([
    passo('passo-0', [arquivo('src/pronto.ts', 'M', linhas('add', 1, 'pronto'))], {
      indice: 0,
      anotacao: anotacaoExistente,
    }),
    passo('passo-1', [arquivo('src/um.ts', 'M', linhas('add', 1, 'um'))], { indice: 1 }),
    passo('passo-2', [arquivo('src/dois.ts', 'M', linhas('add', 1, 'dois'))], { indice: 2 }),
  ]);

  const resultado = await anotarSessao(base, { anotador, cacheDir, limite: 1 });

  assert.deepEqual(chamadas, ['passo-1']);
  assert.equal(resultado.contadores.anotados, 1);
  assert.equal(resultado.contadores.cacheHits, 0);
  assert.equal(resultado.contadores.falhas, 0);
  assert.equal(resultado.sessao.passos[0]?.anotacao?.provider, 'fixture');
  assert.equal(resultado.sessao.passos[1]?.anotacao?.provider, 'codex');
  assert.equal(resultado.sessao.passos[2]?.anotacao, null);
  assert.equal(sessionSchema.safeParse(resultado.sessao).success, true);
});

test('cache evita chamadas repetidas do provider em uma segunda execucao identica', async () => {
  let chamadas = 0;
  const anotador: Anotador = {
    nome: 'codex',
    modelo: 'fake-model',
    async anotar(entradaAtual) {
      chamadas += 1;
      return anotacaoIa({ resumo: `Cache ${entradaAtual.passo.id}` });
    },
  };
  const cacheDir = resolve(tmpRoot, 'cache-segunda-execucao');
  const base = sessao([
    passo('cache-1', [arquivo('src/a.ts', 'M', linhas('add', 1, 'a'))], { indice: 0 }),
    passo('cache-2', [arquivo('src/b.ts', 'M', linhas('add', 2, 'b'))], { indice: 1 }),
  ]);

  const primeira = await anotarSessao(base, { anotador, cacheDir });
  assert.equal(primeira.contadores.cacheHits, 0);
  assert.equal(chamadas, 2);

  chamadas = 0;
  const segunda = await anotarSessao(base, { anotador, cacheDir });

  assert.equal(chamadas, 0);
  assert.equal(segunda.contadores.cacheHits, 2);
  assert.equal(segunda.contadores.anotados, 2);
  assert.equal(sessionSchema.safeParse(segunda.sessao).success, true);
});

test('provider codex faz uma correcao quando a primeira resposta nao e JSON valido', async () => {
  const respostas = ['sem json', JSON.stringify(anotacaoIa({ resumo: 'Resposta corrigida' }))];
  const prompts: string[] = [];
  const codex = new CodexAnotador({
    async executar(promptAtual) {
      prompts.push(promptAtual);
      return respostas.shift() ?? '';
    },
  });

  const resultado = await codex.anotar(
    entrada(passo('codex-ok', [arquivo('src/a.ts', 'M', linhas('add', 1, 'a'))])),
    'prompt inicial',
  );

  assert.equal(prompts.length, 2);
  assert.match(prompts[1] ?? '', /Sua resposta anterior não validou/);
  assert.equal(resultado.resumo, 'Resposta corrigida');
  assert.equal(anotacaoIaSchema.safeParse(resultado).success, true);
});

test('provider codex falha apos duas respostas ruins e pipeline cai para anotador none', async () => {
  const codex = new CodexAnotador({
    async executar() {
      return 'resposta invalida';
    },
  });

  await assert.rejects(() =>
    codex.anotar(
      entrada(passo('codex-ruim', [arquivo('src/a.ts', 'M', linhas('add', 1, 'a'))])),
      'prompt inicial',
    ),
  );

  const falho: Anotador = {
    nome: 'codex',
    modelo: 'fake-model',
    async anotar() {
      throw new Error('provider indisponivel');
    },
  };
  const resultado = await anotarSessao(
    sessao([passo('fallback', [arquivo('src/a.ts', 'M', linhas('add', 1, 'a'))])]),
    { anotador: falho, cacheDir: resolve(tmpRoot, 'fallback-none') },
  );

  assert.equal(resultado.contadores.falhas, 1);
  assert.equal(resultado.contadores.anotados, 1);
  assert.equal(resultado.sessao.passos[0]?.anotacao?.provider, 'none');
  assert.equal(resultado.sessao.passos[0]?.anotacao?.model, 'mecanico');
  assert.equal(sessionSchema.safeParse(resultado.sessao).success, true);
});

test('prompt trunca diff grande e mantem bloco completo de estatisticas', () => {
  const grande = arquivo('src/grande.ts', 'M', linhas('add', 3000, 'linha enorme'));
  const pequeno = arquivo('docs/guia.md', 'M', linhas('add', 1, 'guia'));
  const prompt = montarPrompt(entrada(passo('grande', [grande, pequeno])));
  const linhasGrandes = prompt.split('\n').filter((linha) => linha.includes('linha enorme')).length;

  assert.ok(linhasGrandes <= 400, `diff grande vazou ${linhasGrandes} linhas`);
  assert.match(prompt, /\[\.\.\. \d+ linhas omitidas \.\.\.\]/);
  assert.match(prompt, /src\/grande\.ts \| M \| \+3000 -0/);
  assert.match(prompt, /docs\/guia\.md \| M \| \+1 -0/);
  assert.match(prompt, /\+linha enorme 0/);
  assert.match(prompt, /\+linha enorme 2999/);

  const lockfile = arquivo('package-lock.json', 'M', linhas('add', 40, 'lock'));
  const promptLock = montarPrompt(entrada(passo('lock', [lockfile])));

  assert.match(promptLock, /package-lock\.json \| M \| \+40 -0/);
  assert.equal(promptLock.includes('diff --git a/package-lock.json'), false);
});

test('provider none valida saida e aplica heuristicas de categoria e risco', async () => {
  const provider = new NoneAnotador();
  const casos = [
    {
      passo: passo('testes', [arquivo('src/calculo.test.ts', 'M', linhas('add', 2, 'teste'))]),
      categoria: 'test',
      risco: 'baixo',
    },
    {
      passo: passo('docs', [arquivo('README.md', 'M', linhas('add', 2, 'doc'))]),
      categoria: 'docs',
      risco: 'baixo',
    },
    {
      passo: passo('config', [arquivo('tsconfig.node.json', 'M', linhas('add', 250, 'config'))]),
      categoria: 'config',
      risco: 'medio',
    },
  ] as const;

  for (const caso of casos) {
    const resultado = await provider.anotar(entrada(caso.passo), 'prompt mecanico');

    assert.equal(anotacaoIaSchema.safeParse(resultado).success, true);
    assert.equal(resultado.categoria, caso.categoria);
    assert.equal(resultado.risco, caso.risco);
  }
});
