import { GitBranch } from 'lucide-react';

import type { ReplayStatus } from '../../state/replayStore';
import type { Sessao } from '../../../../src/shared/session-schema.ts';

const statusTexto: Record<ReplayStatus, string> = {
  idle: 'aguardando',
  playing: 'reproduzindo',
  paused: 'pausado',
  finished: 'finalizado',
};

type ReviewHeaderProps = {
  sessao: Sessao | null;
  status: ReplayStatus;
  passoAtual: number;
};

export function ReviewHeader({ sessao, status, passoAtual }: ReviewHeaderProps) {
  const total = sessao?.passos.length ?? 0;
  const progresso = total > 0 ? `${passoAtual + 1} de ${total}` : '0 de 0';

  return (
    <header className="border-b border-white/10 bg-[#090e15]/95 px-5 py-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex min-w-0 flex-wrap items-center gap-3">
          <h1 className="text-lg font-semibold text-white">Code Replay</h1>
          <span className="rounded-md border border-cyan-300/25 bg-cyan-300/10 px-2 py-0.5 text-xs font-medium text-cyan-100">
            {sessao?.fonte.tipo ?? 'fonte'}
          </span>
          <span className="min-w-0 max-w-[14rem] truncate font-medium text-slate-200">
            {sessao?.repo.nome ?? 'repositorio'}
          </span>
          <span className="flex min-w-0 items-center gap-1.5 text-sm text-slate-400">
            <GitBranch className="h-3.5 w-3.5 shrink-0" />
            <span className="truncate">{sessao?.repo.branch ?? 'branch'}</span>
          </span>
          <span className="min-w-0 max-w-[18rem] truncate text-sm text-slate-500">
            {sessao?.fonte.ref ?? 'sessao local'}
          </span>
        </div>

        <div className="flex items-center gap-2">
          <span className="rounded-md border border-white/10 bg-white/[0.035] px-3 py-1.5 text-sm font-medium text-slate-200">
            {progresso}
          </span>
          <span className="rounded-md border border-white/10 bg-white/[0.035] px-3 py-1.5 text-sm font-medium text-slate-200">
            {statusTexto[status]}
          </span>
        </div>
      </div>
    </header>
  );
}
