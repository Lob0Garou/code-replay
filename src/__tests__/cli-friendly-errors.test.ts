import assert from 'node:assert/strict';
import { test } from 'node:test';

import { executarAnnotate } from '../cli/cmd-annotate.ts';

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
