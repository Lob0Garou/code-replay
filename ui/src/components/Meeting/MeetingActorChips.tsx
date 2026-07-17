type MeetingActorChipsProps = {
  actors: string[];
  className?: string;
};

export function MeetingActorChips({
  actors,
  className = '',
}: MeetingActorChipsProps) {
  return (
    <div className={`min-w-0 ${className}`}>
      <p className="text-xs font-semibold uppercase tracking-[0.12em] text-slate-400">
        Pessoas e áreas afetadas
      </p>
      <ul aria-label="Pessoas e áreas afetadas" className="mt-2 flex min-w-0 flex-wrap gap-2">
        {actors.map((actor, index) => (
          <li
            key={`${actor}-${index}`}
            className="min-w-0 max-w-full break-words rounded-full border border-cyan-300/20 bg-cyan-300/[0.07] px-3 py-1 text-xs font-medium text-cyan-100"
          >
            {actor}
          </li>
        ))}
      </ul>
    </div>
  );
}
