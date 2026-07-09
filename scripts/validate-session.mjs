#!/usr/bin/env node

import { readFile } from 'node:fs/promises';

import { sessionSchema } from '../src/shared/session-schema.ts';

const caminho = process.argv[2];

if (!caminho) {
  console.error('Uso: node scripts/validate-session.mjs <session.json>');
  process.exitCode = 1;
} else {
  try {
    const conteudo = await readFile(caminho, 'utf8');
    const resultado = sessionSchema.safeParse(JSON.parse(conteudo));

    if (!resultado.success) {
      console.error('ERRO: sessão inválida');

      for (const issue of resultado.error.issues) {
        const trilha = issue.path.length > 0 ? issue.path.join('.') : '(raiz)';
        console.error(`- ${trilha}: ${issue.message}`);
      }

      process.exitCode = 1;
    } else {
      console.log(`OK: sessão válida — ${resultado.data.passos.length} passos`);
    }
  } catch (error) {
    const mensagem = error instanceof Error ? error.message : String(error);
    console.error(`ERRO: não foi possível validar a sessão — ${mensagem}`);
    process.exitCode = 1;
  }
}
