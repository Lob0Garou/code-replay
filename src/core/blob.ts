import type { BlobProvider, BlobResult } from '../shared/blob-provider.ts';
import { runGitBuffer } from './git.ts';

function temByteNulo(buffer: Buffer): boolean {
  return buffer.subarray(0, 8 * 1024).includes(0);
}

export class GitBlobProvider implements BlobProvider {
  private readonly repoRoot: string;

  constructor(repoRoot: string) {
    this.repoRoot = repoRoot;
  }

  async getBlob(stepId: string, caminho: string): Promise<BlobResult | null> {
    const atual = await this.lerBlob(`${stepId}:${caminho}`);

    if (atual) {
      return atual;
    }

    return this.lerBlob(`${stepId}~1:${caminho}`);
  }

  private async lerBlob(ref: string): Promise<BlobResult | null> {
    try {
      const { stdout } = await runGitBuffer(this.repoRoot, ['show', ref]);
      const binario = temByteNulo(stdout);

      return {
        conteudo: binario ? '' : stdout.toString('utf8'),
        binario,
      };
    } catch {
      return null;
    }
  }
}
