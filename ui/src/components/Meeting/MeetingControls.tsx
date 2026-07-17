import { ArrowLeft, ArrowRight, CircleHelp, House } from 'lucide-react';

type MeetingControlsProps = {
  page: number;
  totalPages: number;
  helpOpen: boolean;
  onPrevious: () => void;
  onNext: () => void;
  onOverview: () => void;
  onToggleHelp: () => void;
};

export function MeetingControls({
  page,
  totalPages,
  helpOpen,
  onPrevious,
  onNext,
  onOverview,
  onToggleHelp,
}: MeetingControlsProps) {
  const atOverview = page === 0;
  const atLastPage = page >= totalPages - 1;

  return (
    <nav
      aria-label="Navegação da reunião"
      className="fixed inset-x-0 bottom-0 z-40 border-t border-white/10 bg-[#080c13]/95 px-2 py-3 backdrop-blur-xl sm:px-6"
    >
      <div className="mx-auto flex w-full max-w-[1600px] items-center justify-center gap-1.5 sm:gap-2">
        <button
          type="button"
          onClick={onOverview}
          disabled={atOverview}
          className="controle-secundario shrink-0 px-2 sm:px-3"
          aria-label="Visão geral"
          title="Visão geral"
        >
          <House className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span className="hidden sm:inline">Visão geral</span>
        </button>

        <button
          type="button"
          onClick={onPrevious}
          disabled={atOverview}
          className="controle-secundario shrink-0 px-2 sm:px-3"
          aria-label="Anterior"
          title="Anterior"
        >
          <ArrowLeft className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>Anterior</span>
        </button>

        <button
          type="button"
          onClick={onNext}
          disabled={atLastPage}
          className="controle-primario shrink-0 px-2 sm:px-3"
          aria-label="Próximo"
          title="Próximo"
        >
          <span>Próximo</span>
          <ArrowRight className="h-4 w-4 shrink-0" aria-hidden="true" />
        </button>

        <button
          type="button"
          onClick={onToggleHelp}
          className="controle-icone shrink-0"
          aria-label="Ajuda de atalhos"
          aria-expanded={helpOpen}
          aria-controls="meeting-shortcuts-help"
          title="Ajuda de atalhos"
        >
          <CircleHelp className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>
    </nav>
  );
}
