import type { PublicMeetingPlan } from '../../../../src/shared/meeting-plan-schema.ts';

type MeetingCloseoutProps = {
  closeout: PublicMeetingPlan['closeout'];
};

type CloseoutColumnProps = {
  title: string;
  items: string[];
  toneClass: string;
  markerClass: string;
};

function CloseoutColumn({ title, items, toneClass, markerClass }: CloseoutColumnProps) {
  return (
    <section className={`min-w-0 rounded-xl border p-5 ${toneClass}`}>
      <h3 className="text-sm font-semibold text-white">{title}</h3>
      {items.length > 0 ? (
        <ul className="mt-4 space-y-3 text-sm leading-6 text-slate-300">
          {items.map((item, index) => (
            <li key={`${title}-${index}`} className="flex min-w-0 gap-3">
              <span className={`mt-2 h-1.5 w-1.5 shrink-0 rounded-full ${markerClass}`} />
              <span className="min-w-0 break-words">{item}</span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-4 text-sm italic leading-6 text-slate-500">Nenhum item registrado.</p>
      )}
    </section>
  );
}

export function MeetingCloseout({ closeout }: MeetingCloseoutProps) {
  return (
    <section
      data-testid="meeting-closeout"
      className="mx-auto w-full max-w-[1600px] min-w-0 break-words px-4 py-8 sm:px-6 lg:py-12"
    >
      <p className="text-xs font-semibold uppercase tracking-[0.18em] text-cyan-300">
        Síntese final
      </p>
      <h2 className="mt-3 text-3xl font-semibold tracking-tight text-white sm:text-5xl">
        Fechamento da reunião
      </h2>

      <div className="mt-8 grid min-w-0 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <CloseoutColumn
          title="Confirmado"
          items={closeout.confirmed}
          toneClass="border-emerald-400/25 bg-emerald-400/[0.055]"
          markerClass="bg-emerald-300"
        />
        <CloseoutColumn
          title="Pendente"
          items={closeout.pending}
          toneClass="border-amber-400/25 bg-amber-400/[0.055]"
          markerClass="bg-amber-300"
        />
        <CloseoutColumn
          title="Bloqueado"
          items={closeout.blocked}
          toneClass="border-rose-400/25 bg-rose-400/[0.055]"
          markerClass="bg-rose-300"
        />
        <CloseoutColumn
          title="Próximos passos"
          items={closeout.nextActions}
          toneClass="border-cyan-400/25 bg-cyan-400/[0.055]"
          markerClass="bg-cyan-300"
        />
      </div>
    </section>
  );
}
