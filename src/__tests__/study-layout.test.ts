import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const appPath = resolve(repoRoot, 'ui/src/App.tsx');

test('mantem o visualizador em viewport dedicado apos os paineis de estudo', async () => {
  const appSource = await readFile(appPath, 'utf8');

  assert.match(
    appSource,
    /<div className="min-h-\[46vh\]">\s*<ImplementationFlow guia=\{guia\} \/>\s*<FileLearningPanel arquivo=\{estudoArquivo\} \/>\s*<div className="h-\[46vh\] min-h-\[22rem\]">\s*<CodeViewer mostrarArquivos=\{false\} \/>\s*<\/div>\s*<\/div>/,
  );
});
