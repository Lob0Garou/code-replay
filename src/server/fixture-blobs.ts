import { readFile } from 'node:fs/promises';
import { isAbsolute, resolve, sep } from 'node:path';

import type { BlobProvider, BlobResult } from '../shared/blob-provider.ts';

function isNodeError(error: unknown): error is NodeJS.ErrnoException {
  return error instanceof Error && 'code' in error;
}

function caminhoSeguro(root: string, stepId: string, caminho: string): string | null {
  if (!stepId || stepId.includes('/') || stepId.includes('\\') || stepId === '..') {
    return null;
  }

  if (!caminho || isAbsolute(caminho) || caminho.includes('\\')) {
    return null;
  }

  const partes = caminho.split('/');

  if (partes.some((parte) => !parte || parte === '..')) {
    return null;
  }

  const rootResolvido = resolve(root);
  const alvo = resolve(rootResolvido, stepId, ...partes);
  const rootNormalizado = rootResolvido.toLowerCase();
  const alvoNormalizado = alvo.toLowerCase();

  if (!alvoNormalizado.startsWith(`${rootNormalizado}${sep}`)) {
    return null;
  }

  return alvo;
}

export class FixtureBlobProvider implements BlobProvider {
  private readonly root: string;

  constructor(root: string) {
    this.root = root;
  }

  async getBlob(stepId: string, caminho: string): Promise<BlobResult | null> {
    const arquivo = caminhoSeguro(this.root, stepId, caminho);

    if (!arquivo) {
      return null;
    }

    try {
      const conteudo = await readFile(arquivo, 'utf8');
      return { conteudo, binario: false };
    } catch (error) {
      if (isNodeError(error) && error.code === 'ENOENT') {
        return null;
      }

      throw error;
    }
  }
}
