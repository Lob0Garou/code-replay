import type { ValidationStatus } from '../shared/meeting-plan-schema.ts';

export type ValidationTone = 'success' | 'info' | 'neutral' | 'warning' | 'danger';
export type MeetingView = 'shared' | 'presenter';

export function resolverMeetingView(search: string): MeetingView {
  const params = new URLSearchParams(search);
  return params.get('visao') === 'apresentador' ? 'presenter' : 'shared';
}

export const rotuloValidationStatus: Record<ValidationStatus, string> = {
  confirmed_code: 'Confirmado no código',
  validated_local: 'Validado localmente',
  not_executed_current_analysis: 'Não executado nesta análise',
  not_validated_official: 'Não validado no ambiente oficial',
  stub: 'Stub — sem integração externa',
  decision_pending: 'Decisão pendente',
  blocked_environment: 'Bloqueado pelo ambiente',
};

export const tomValidationStatus: Record<ValidationStatus, ValidationTone> = {
  confirmed_code: 'success',
  validated_local: 'info',
  not_executed_current_analysis: 'neutral',
  not_validated_official: 'neutral',
  stub: 'warning',
  decision_pending: 'warning',
  blocked_environment: 'danger',
};

export type MeetingPage =
  | { tipo: 'overview' }
  | { tipo: 'chapter'; chapterIndex: number }
  | { tipo: 'closeout' };

export function limitarPagina(pagina: number, totalChapters: number): number {
  return Math.max(0, Math.min(pagina, totalChapters + 1));
}

export function classificarPagina(pagina: number, totalChapters: number): MeetingPage {
  const paginaLimitada = limitarPagina(pagina, totalChapters);

  if (paginaLimitada === 0) {
    return { tipo: 'overview' };
  }

  if (paginaLimitada === totalChapters + 1) {
    return { tipo: 'closeout' };
  }

  return { tipo: 'chapter', chapterIndex: paginaLimitada - 1 };
}
