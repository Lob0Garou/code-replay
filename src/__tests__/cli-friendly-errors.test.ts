import assert from 'node:assert/strict';
import { test } from 'node:test';

import { executarAnnotate } from '../cli/cmd-annotate.ts';
import { main } from '../cli/index.ts';

test('annotate informa arquivo inexistente sem expor ENOENT', async (t) => {
  const erros: string[] = [];

  t.mock.method(console, 'error', (mensagem?: unknown, ...resto: unknown[]) => {
    erros.push([mensagem, ...resto].map(String).join(' '));
  });

  const codigo = await executarAnnotate(['arquivo-que-nao-existe.json']);
  const saida = erros.join('\n');

  assert.equal(codigo, 2);
  assert.match(saida, /arquivo de sessão não encontrado/i);
  assert.doesNotMatch(saida, /ENOENT|no such file or directory|stack/i);
});

test('modo reuniao exige roteiro', async (t) => {
  const erros: string[] = [];

  t.mock.method(console, 'error', (mensagem?: unknown, ...resto: unknown[]) => {
    erros.push([mensagem, ...resto].map(String).join(' '));
  });

  const codigo = await main(['.', '--modo-reuniao']);

  assert.equal(codigo, 2);
  assert.match(erros.join('\n'), /--roteiro é obrigatório/i);
});

test('modo reuniao rejeita provider explicito', async (t) => {
  const erros: string[] = [];

  t.mock.method(console, 'error', (mensagem?: unknown, ...resto: unknown[]) => {
    erros.push([mensagem, ...resto].map(String).join(' '));
  });

  const codigo = await main([
    '.',
    '--modo-reuniao',
    '--roteiro',
    'meeting.json',
    '--provider',
    'codex',
  ]);

  assert.equal(codigo, 2);
  assert.match(erros.join('\n'), /--provider.*incompatível.*--modo-reuniao/i);
});

test('modo reuniao exige caminho do repositorio antes de ler roteiro', async (t) => {
  const erros: string[] = [];

  t.mock.method(console, 'error', (mensagem?: unknown, ...resto: unknown[]) => {
    erros.push([mensagem, ...resto].map(String).join(' '));
  });

  const codigo = await main(['--modo-reuniao', '--roteiro', 'meeting.json']);

  assert.equal(codigo, 2);
  assert.match(erros.join('\n'), /caminho do repositório.*obrigatório/i);
  assert.doesNotMatch(erros.join('\n'), /roteiro de reunião não encontrado/i);
});

test('modo reuniao rejeita fixture', async (t) => {
  const erros: string[] = [];

  t.mock.method(console, 'error', (mensagem?: unknown, ...resto: unknown[]) => {
    erros.push([mensagem, ...resto].map(String).join(' '));
  });

  const codigo = await main([
    '.',
    '--modo-reuniao',
    '--roteiro',
    'meeting.json',
    '--fixture',
  ]);

  assert.equal(codigo, 2);
  assert.match(erros.join('\n'), /--fixture.*incompatível.*--modo-reuniao/i);
});
