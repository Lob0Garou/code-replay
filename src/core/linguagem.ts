import { extname } from 'node:path';

const LINGUAGENS: Record<string, string> = {
  '.bash': 'bash',
  '.cs': 'csharp',
  '.css': 'css',
  '.cts': 'typescript',
  '.htm': 'html',
  '.html': 'html',
  '.js': 'javascript',
  '.jsx': 'jsx',
  '.json': 'json',
  '.md': 'markdown',
  '.mdx': 'markdown',
  '.mts': 'typescript',
  '.ps1': 'powershell',
  '.psd1': 'powershell',
  '.psm1': 'powershell',
  '.py': 'python',
  '.sh': 'bash',
  '.sql': 'sql',
  '.toml': 'toml',
  '.ts': 'typescript',
  '.tsx': 'tsx',
  '.yaml': 'yaml',
  '.yml': 'yaml',
  '.zsh': 'bash',
};

export function detectarLinguagem(caminho: string): string {
  const extensao = extname(caminho).toLowerCase();

  return LINGUAGENS[extensao] ?? 'text';
}
