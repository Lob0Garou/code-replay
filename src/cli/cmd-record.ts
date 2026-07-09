import { rm } from 'node:fs/promises';
import { parseArgs } from 'node:util';

import { resolverGitRoot, runGit } from '../core/git.ts';
import { extrairPassosDeShadow, montarSessao } from '../core/steps.ts';
import {
  caminhosReplay,
  carregarSessao,
  criarSessao,
  escreverNota,
  finalizarSessao,
  lerEstadoAtivo,
  lerMetaSessao,
  listarIdsDeSessoes,
  resolverGitDir,
} from '../recorder/session-state.ts';
import { criarSnapshot } from '../recorder/snapshot.ts';
import { iniciarWatcher } from '../recorder/watcher.ts';
import { sessionSchema, type Sessao } from '../shared/session-schema.ts';

const USO_RECORD = `Uso:
  replay record start [caminho]
  replay record note "texto" [caminho]
  replay record stop [caminho]
  replay sessions list [caminho]
  replay sessions clean [caminho] [--id sessionId]`;

function caminhoOuCwd(caminho: string | undefined): string {
  return caminho ?? process.cwd();
}

function pidEstaVivo(pid: number): boolean {
  if (!Number.isInteger(pid) || pid <= 0) {
    return false;
  }

  try {
    process.kill(pid, 0);
    return true;
  } catch (error) {
    if (
      error &&
      typeof error === 'object' &&
      'code' in error &&
      error.code === 'ESRCH'
    ) {
      return false;
    }

    return true;
  }
}

async function listarRefIdsReplay(repoRoot: string): Promise<string[]> {
  const { stdout } = await runGit(repoRoot, [
    'for-each-ref',
    '--format=%(refname)',
    'refs/replay',
  ]);

  return stdout
    .split('\n')
    .map((linha) => linha.trim())
    .filter(Boolean)
    .map((ref) => ref.replace(/^refs\/replay\//, ''))
    .sort();
}

async function contarSnapshots(repoRoot: string, sessionId: string, baseSha: string): Promise<number> {
  const { stdout } = await runGit(repoRoot, [
    'rev-list',
    '--count',
    `refs/replay/${sessionId}`,
    `^${baseSha}`,
  ]);

  return Number(stdout.trim());
}

async function recordStart(caminho: string | undefined): Promise<number> {
  const repoRoot = await resolverGitRoot(caminhoOuCwd(caminho));
  const sessao = await criarSessao(repoRoot);
  const watcher = iniciarWatcher(repoRoot, sessao, (error) => {
    const mensagem = error instanceof Error ? error.message : String(error);
    console.error(`Erro no gravador: ${mensagem}`);
  });

  console.log(`Sessão iniciada: ${sessao.sessionId}`);
  console.log('Ctrl+C encerra; use `replay record note "..."` para anotar intenção.');

  return new Promise<number>((resolve) => {
    process.once('SIGINT', () => {
      void (async () => {
        await watcher.fechar();
        await criarSnapshot(repoRoot, sessao);
        await finalizarSessao(repoRoot, sessao.sessionId);
        console.log(`Sessão encerrada: ${sessao.sessionId}`);
        resolve(0);
      })().catch((error: unknown) => {
        const mensagem = error instanceof Error ? error.message : String(error);
        console.error(`Erro ao encerrar gravador: ${mensagem}`);
        resolve(2);
      });
    });
  });
}

async function recordNote(texto: string | undefined, caminho: string | undefined): Promise<number> {
  if (!texto) {
    console.error('Erro: informe o texto da nota.');
    console.error(USO_RECORD);
    return 2;
  }

  const repoRoot = await resolverGitRoot(caminhoOuCwd(caminho));
  const nota = await escreverNota(repoRoot, texto);

  console.log(`Nota registrada em ${nota.ts}`);
  return 0;
}

async function recordStop(caminho: string | undefined): Promise<number> {
  const repoRoot = await resolverGitRoot(caminhoOuCwd(caminho));
  const estado = await lerEstadoAtivo(repoRoot);

  if (!estado) {
    console.log('Nenhuma sessão ativa encontrada.');
    return 0;
  }

  if (pidEstaVivo(estado.pid)) {
    console.error(
      `Sessão ${estado.sessionId} ainda está ativa no PID ${estado.pid}; encerre com Ctrl+C no processo do gravador.`,
    );
    return 2;
  }

  await finalizarSessao(repoRoot, estado.sessionId);
  console.log(`Estado órfão removido: ${estado.sessionId}`);
  return 0;
}

async function sessionsList(caminho: string | undefined): Promise<number> {
  const repoRoot = await resolverGitRoot(caminhoOuCwd(caminho));
  const ids = await listarRefIdsReplay(repoRoot);
  const ativo = await lerEstadoAtivo(repoRoot);

  if (ids.length === 0) {
    console.log('Nenhuma sessão replay encontrada.');
    return 0;
  }

  for (const id of ids) {
    const meta = await lerMetaSessao(repoRoot, id);
    const snapshots = await contarSnapshots(repoRoot, id, meta.baseSha);
    const encerrada = meta.encerradaEm ?? 'em andamento';
    const ativa = ativo?.sessionId === id ? 'sim' : 'não';

    console.log(
      `${id} | ${snapshots} snapshot(s) | início: ${meta.iniciadaEm} | fim: ${encerrada} | ativa: ${ativa}`,
    );
  }

  return 0;
}

async function limparSessao(repoRoot: string, sessionId: string): Promise<void> {
  const gitDir = await resolverGitDir(repoRoot);
  const caminhos = caminhosReplay(gitDir, sessionId);

  await runGit(repoRoot, ['update-ref', '-d', `refs/replay/${sessionId}`]);
  await rm(caminhos.indexPath, { force: true });
  await rm(caminhos.sessionDir, { recursive: true, force: true });
}

async function sessionsClean(args: string[]): Promise<number> {
  let parsed: ReturnType<typeof parseArgs>;

  try {
    parsed = parseArgs({
      args,
      allowPositionals: true,
      options: {
        id: { type: 'string' },
      },
    });
  } catch (error) {
    const mensagem = error instanceof Error ? error.message : String(error);
    console.error(`Erro: opção inválida - ${mensagem}`);
    console.error(USO_RECORD);
    return 2;
  }

  const valores = parsed.values as { id?: string };
  const [caminho] = parsed.positionals;
  const repoRoot = await resolverGitRoot(caminhoOuCwd(caminho));
  const ativo = await lerEstadoAtivo(repoRoot);

  if (valores.id) {
    if (ativo?.sessionId === valores.id) {
      console.error(`Sessão ativa não pode ser limpa: ${valores.id}`);
      return 2;
    }

    await limparSessao(repoRoot, valores.id);
    console.log(`Sessão removida: ${valores.id}`);
    return 0;
  }

  const ids = await listarIdsDeSessoes(repoRoot);
  let removidas = 0;

  for (const id of ids) {
    if (ativo?.sessionId === id) {
      continue;
    }

    const meta = await lerMetaSessao(repoRoot, id);

    if (!meta.encerradaEm) {
      continue;
    }

    await limparSessao(repoRoot, id);
    removidas += 1;
  }

  console.log(`${removidas} sessão(ões) encerrada(s) removida(s).`);
  return 0;
}

async function sessionsDispatch(subcomando: string | undefined, args: string[]): Promise<number> {
  if (subcomando === 'list') {
    return sessionsList(args[0]);
  }

  if (subcomando === 'clean') {
    return sessionsClean(args);
  }

  console.error(USO_RECORD);
  return 2;
}

async function recordDispatch(subcomando: string | undefined, args: string[]): Promise<number> {
  if (subcomando === 'start') {
    return recordStart(args[0]);
  }

  if (subcomando === 'note') {
    return recordNote(args[0], args[1]);
  }

  if (subcomando === 'stop') {
    return recordStop(args[0]);
  }

  console.error(USO_RECORD);
  return 2;
}

export async function executarComandoRecordOuSessions(args: string[]): Promise<number> {
  const [grupo, subcomando, ...resto] = args;

  try {
    if (grupo === 'record') {
      return await recordDispatch(subcomando, resto);
    }

    if (grupo === 'sessions') {
      return await sessionsDispatch(subcomando, resto);
    }

    console.error(USO_RECORD);
    return 2;
  } catch (error) {
    const mensagem = error instanceof Error ? error.message : String(error);

    if (mensagem.includes('Nenhuma sessão ativa para receber nota')) {
      console.error('Erro: nenhuma sessão ativa para receber nota.');
      console.error('Dica: inicie uma sessão com `replay record start [caminho]`.');
      return 2;
    }

    console.error(`Erro: ${mensagem}`);
    return 2;
  }
}

export async function resolverSessaoParaExport(
  repoRoot: string,
  valor: string,
): Promise<string> {
  if (valor !== 'ultima') {
    await carregarSessao(repoRoot, valor);
    return valor;
  }

  const ids = await listarRefIdsReplay(repoRoot);
  const comSnapshots: string[] = [];

  for (const id of ids) {
    const meta = await lerMetaSessao(repoRoot, id);
    const snapshots = await contarSnapshots(repoRoot, id, meta.baseSha);

    if (snapshots > 0) {
      comSnapshots.push(id);
    }
  }

  const ultima = comSnapshots.at(-1);

  if (!ultima) {
    throw new Error('Nenhuma sessão shadow com snapshots foi encontrada.');
  }

  return ultima;
}

export async function montarSessaoShadowParaExport(
  repoRoot: string,
  valor: string,
): Promise<{ sessao: Sessao; passos: number }> {
  const sessionId = await resolverSessaoParaExport(repoRoot, valor);
  const meta = await lerMetaSessao(repoRoot, sessionId);
  const passos = await extrairPassosDeShadow(repoRoot, sessionId);
  const sessao = await montarSessao(repoRoot, passos, {
    tipo: 'shadow',
    ref: `refs/replay/${sessionId}`,
    base: meta.baseSha,
  });

  sessionSchema.parse(sessao);

  return {
    sessao,
    passos: passos.length,
  };
}
