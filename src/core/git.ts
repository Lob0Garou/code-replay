import { execFile } from 'node:child_process';
import { resolve } from 'node:path';
import { promisify } from 'node:util';

const execFileAsync = promisify(execFile);
const GIT_CONFIG_ARGS = ['-c', 'core.quotepath=false', '-c', 'color.ui=false'];
const MAX_BUFFER = 64 * 1024 * 1024;

interface GitOptions {
  maxBuffer?: number;
  env?: Record<string, string>;
}

interface GitError extends Error {
  code?: number | string;
  stderr?: string | Buffer;
  stdout?: string | Buffer;
}

export interface GitResult {
  stdout: string;
  stderr: string;
}

function gitArgs(args: string[]): string[] {
  return [...GIT_CONFIG_ARGS, ...args];
}

function ambienteGit(opts: GitOptions): NodeJS.ProcessEnv {
  return opts.env ? { ...process.env, ...opts.env } : process.env;
}

async function existeRepositorioGit(repoRoot: string, opts: GitOptions = {}): Promise<boolean> {
  try {
    await execFileAsync('git', gitArgs(['rev-parse', '--git-dir']), {
      cwd: repoRoot,
      encoding: 'utf8',
      env: ambienteGit(opts),
      maxBuffer: MAX_BUFFER,
    });
    return true;
  } catch {
    return false;
  }
}

function stderrComoTexto(error: GitError): string {
  if (Buffer.isBuffer(error.stderr)) {
    return error.stderr.toString('utf8').trim();
  }

  return (error.stderr ?? error.message).toString().trim();
}

async function erroGit(
  repoRoot: string,
  args: string[],
  error: unknown,
  opts: GitOptions = {},
): Promise<never> {
  const gitError = error as GitError;
  const comando = ['git', ...args].join(' ');
  const podeNaoSerRepo = args[0] !== 'init';

  if (
    podeNaoSerRepo &&
    typeof gitError.code !== 'string' &&
    !(await existeRepositorioGit(repoRoot, opts))
  ) {
    throw new Error(`Diretório não é um repositório git: ${resolve(repoRoot)}`);
  }

  const detalhe = stderrComoTexto(gitError);
  throw new Error(`Falha ao executar ${comando}: ${detalhe}`);
}

export async function runGit(
  repoRoot: string,
  args: string[],
  opts: GitOptions = {},
): Promise<GitResult> {
  try {
    const promessa = execFileAsync('git', gitArgs(args), {
      cwd: repoRoot,
      encoding: 'utf8',
      env: ambienteGit(opts),
      maxBuffer: opts.maxBuffer ?? MAX_BUFFER,
    });

    // git que lê stdin (ex.: mktree) espera EOF; sem fechar o pipe, trava.
    promessa.child.stdin?.end();

    const { stdout, stderr } = await promessa;

    return {
      stdout: stdout.toString(),
      stderr: stderr.toString(),
    };
  } catch (error) {
    return erroGit(repoRoot, args, error, opts);
  }
}

export async function runGitBuffer(
  repoRoot: string,
  args: string[],
  opts: GitOptions = {},
): Promise<{ stdout: Buffer; stderr: Buffer }> {
  try {
    const promessa = execFileAsync('git', gitArgs(args), {
      cwd: repoRoot,
      encoding: 'buffer',
      env: ambienteGit(opts),
      maxBuffer: opts.maxBuffer ?? MAX_BUFFER,
    });

    promessa.child.stdin?.end();

    const { stdout, stderr } = await promessa;

    return {
      stdout: Buffer.isBuffer(stdout) ? stdout : Buffer.from(stdout),
      stderr: Buffer.isBuffer(stderr) ? stderr : Buffer.from(stderr),
    };
  } catch (error) {
    return erroGit(repoRoot, args, error, opts);
  }
}

export async function resolverGitRoot(caminho: string): Promise<string> {
  const absoluto = resolve(caminho);
  const { stdout } = await runGit(absoluto, ['rev-parse', '--show-toplevel']);

  return resolve(stdout.trim());
}
