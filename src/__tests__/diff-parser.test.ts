import assert from 'node:assert/strict';
import { test } from 'node:test';

import { calcularDestaques } from '../core/highlight-ranges.ts';
import { parseDiffArquivos } from '../core/diff-parser.ts';

test('parseia diff de modificacao com multiplos hunks e destaques no arquivo novo', () => {
  const diff = [
    'diff --git a/a.ts b/a.ts',
    'index 1111111..2222222 100644',
    '--- a/a.ts',
    '+++ b/a.ts',
    '@@ -1,4 +1,4 @@',
    ' const a = 1;',
    '-const b = 2;',
    '+const b = 20;',
    ' const c = 3;',
    ' const d = 4;',
    '@@ -8,3 +8,4 @@',
    ' const h = 8;',
    '+const i = 9;',
    ' const j = 10;',
    ' const k = 11;',
    '',
  ].join('\n');

  const [arquivo] = parseDiffArquivos(
    diff,
    'M\0a.ts\0',
    '2\t1\ta.ts\0',
  );

  assert.equal(arquivo?.caminho, 'a.ts');
  assert.equal(arquivo.status, 'M');
  assert.equal(arquivo.binario, false);
  assert.equal(arquivo.linguagem, 'typescript');
  assert.deepEqual(arquivo.linhasDestaque, [
    [2, 2],
    [9, 9],
  ]);
  assert.deepEqual(arquivo.marcadoresRemocao, []);
  assert.deepEqual(arquivo.hunks, [
    {
      velhoInicio: 1,
      velhoLinhas: 4,
      novoInicio: 1,
      novoLinhas: 4,
      linhas: [
        { tipo: 'ctx', texto: 'const a = 1;' },
        { tipo: 'del', texto: 'const b = 2;' },
        { tipo: 'add', texto: 'const b = 20;' },
        { tipo: 'ctx', texto: 'const c = 3;' },
        { tipo: 'ctx', texto: 'const d = 4;' },
      ],
    },
    {
      velhoInicio: 8,
      velhoLinhas: 3,
      novoInicio: 8,
      novoLinhas: 4,
      linhas: [
        { tipo: 'ctx', texto: 'const h = 8;' },
        { tipo: 'add', texto: 'const i = 9;' },
        { tipo: 'ctx', texto: 'const j = 10;' },
        { tipo: 'ctx', texto: 'const k = 11;' },
      ],
    },
  ]);
});

test('calcula marcador de remocao para hunk sem linhas adicionadas', () => {
  const diff = [
    'diff --git a/a.ts b/a.ts',
    'index 1111111..2222222 100644',
    '--- a/a.ts',
    '+++ b/a.ts',
    '@@ -2,3 +2,2 @@',
    ' keep1',
    '-delete me',
    ' keep2',
    '',
  ].join('\n');

  const [arquivo] = parseDiffArquivos(diff, 'M\0a.ts\0', '0\t1\ta.ts\0');

  assert.deepEqual(arquivo?.linhasDestaque, []);
  assert.deepEqual(arquivo.marcadoresRemocao, [{ apos: 2 }]);
  assert.deepEqual(calcularDestaques(arquivo), {
    linhasDestaque: [],
    marcadoresRemocao: [{ apos: 2 }],
  });
});

test('parseia rename, arquivo novo, arquivo deletado, binario, no-newline e caminho acentuado', () => {
  const diff = [
    'diff --git a/antigo.md b/novo.md',
    'similarity index 100%',
    'rename from antigo.md',
    'rename to novo.md',
    'diff --git a/novo.ts b/novo.ts',
    'new file mode 100644',
    'index 0000000..3333333',
    '--- /dev/null',
    '+++ b/novo.ts',
    '@@ -0,0 +1,2 @@',
    '+export const ola = "oi";',
    '+export const tchau = "tchau";',
    'diff --git a/old.txt b/old.txt',
    'deleted file mode 100644',
    'index 4444444..0000000',
    '--- a/old.txt',
    '+++ /dev/null',
    '@@ -1,2 +0,0 @@',
    '-old',
    '-file',
    'diff --git a/foto.png b/foto.png',
    'new file mode 100644',
    'index 0000000..5555555',
    'Binary files /dev/null and b/foto.png differ',
    'diff --git a/sem-newline.txt b/sem-newline.txt',
    'index 6666666..7777777 100644',
    '--- a/sem-newline.txt',
    '+++ b/sem-newline.txt',
    '@@ -1 +1 @@',
    '-old',
    '\\ No newline at end of file',
    '+new',
    '\\ No newline at end of file',
    'diff --git a/src/ação.ts b/src/ação.ts',
    'index 8888888..9999999 100644',
    '--- a/src/ação.ts',
    '+++ b/src/ação.ts',
    '@@ -1 +1 @@',
    '-export const acao = 1;',
    '+export const acao = 2;',
    '',
  ].join('\n');

  const arquivos = parseDiffArquivos(
    diff,
    [
      'R100',
      'antigo.md',
      'novo.md',
      'A',
      'novo.ts',
      'D',
      'old.txt',
      'A',
      'foto.png',
      'M',
      'sem-newline.txt',
      'M',
      'src/ação.ts',
      '',
    ].join('\0'),
    [
      '0\t0\t\0antigo.md\0novo.md',
      '2\t0\tnovo.ts',
      '0\t2\told.txt',
      '-\t-\tfoto.png',
      '1\t1\tsem-newline.txt',
      '1\t1\tsrc/ação.ts',
      '',
    ].join('\0'),
  );

  assert.deepEqual(
    arquivos.map((arquivo) => ({
      caminho: arquivo.caminho,
      caminhoAnterior: arquivo.caminhoAnterior,
      status: arquivo.status,
      binario: arquivo.binario,
      linhasDestaque: arquivo.linhasDestaque,
      marcadoresRemocao: arquivo.marcadoresRemocao,
    })),
    [
      {
        caminho: 'novo.md',
        caminhoAnterior: 'antigo.md',
        status: 'R',
        binario: false,
        linhasDestaque: [],
        marcadoresRemocao: [],
      },
      {
        caminho: 'novo.ts',
        caminhoAnterior: null,
        status: 'A',
        binario: false,
        linhasDestaque: [[1, 2]],
        marcadoresRemocao: [],
      },
      {
        caminho: 'old.txt',
        caminhoAnterior: null,
        status: 'D',
        binario: false,
        linhasDestaque: [],
        marcadoresRemocao: [{ apos: 0 }],
      },
      {
        caminho: 'foto.png',
        caminhoAnterior: null,
        status: 'A',
        binario: true,
        linhasDestaque: [],
        marcadoresRemocao: [],
      },
      {
        caminho: 'sem-newline.txt',
        caminhoAnterior: null,
        status: 'M',
        binario: false,
        linhasDestaque: [[1, 1]],
        marcadoresRemocao: [],
      },
      {
        caminho: 'src/ação.ts',
        caminhoAnterior: null,
        status: 'M',
        binario: false,
        linhasDestaque: [[1, 1]],
        marcadoresRemocao: [],
      },
    ],
  );

  const semNewline = arquivos.find((arquivo) => arquivo.caminho === 'sem-newline.txt');
  assert.deepEqual(semNewline?.hunks[0]?.linhas, [
    { tipo: 'del', texto: 'old' },
    { tipo: 'add', texto: 'new' },
  ]);
});

test('mapeia copy como adicao e normaliza diff CRLF', () => {
  const diff = [
    'diff --git a/base.sh b/copia.sh',
    'new file mode 100644',
    'index 0000000..1234567',
    '--- /dev/null',
    '+++ b/copia.sh',
    '@@ -0,0 +1 @@',
    '+echo oi',
    '',
  ].join('\r\n');

  const [arquivo] = parseDiffArquivos(
    diff,
    'C100\0base.sh\0copia.sh\0',
    '1\t0\t\0base.sh\0copia.sh\0',
  );

  assert.equal(arquivo?.caminho, 'copia.sh');
  assert.equal(arquivo.status, 'A');
  assert.equal(arquivo.caminhoAnterior, null);
  assert.equal(arquivo.linguagem, 'bash');
  assert.deepEqual(arquivo.linhasDestaque, [[1, 1]]);
  assert.deepEqual(arquivo.hunks[0]?.linhas, [{ tipo: 'add', texto: 'echo oi' }]);
});
