type MeetingHeaderProps = {
  title: string;
  sourceLabel: string;
  page: number;
  totalPages: number;
};

export function MeetingHeader({ title, sourceLabel, page, totalPages }: MeetingHeaderProps) {
  return (
    <header className="sticky top-0 z-30 border-b border-white/10 bg-[#080c13]/90 px-4 py-3 backdrop-blur-xl sm:px-6">
      <div className="mx-auto flex w-full max-w-[1600px] min-w-0 items-center justify-between gap-4">
        <div className="min-w-0">
          <p className="truncate text-[11px] font-semibold uppercase tracking-[0.16em] text-cyan-300">
            {sourceLabel}
          </p>
          <h1 className="mt-0.5 truncate text-base font-semibold text-white sm:text-lg">{title}</h1>
        </div>

        <p
          aria-label={`Página ${page} de ${totalPages}`}
          className="shrink-0 rounded-md border border-white/10 bg-white/[0.04] px-3 py-1.5 text-sm font-semibold tabular-nums text-slate-200"
        >
          <span aria-hidden="true">
            {page} / {totalPages}
          </span>
        </p>
      </div>
    </header>
  );
}
