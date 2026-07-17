import {
  rotuloValidationStatus,
  tomValidationStatus,
} from '../../../../src/meeting/presenter.ts';

import type { ValidationTone } from '../../../../src/meeting/presenter.ts';
import type { ValidationStatus } from '../../../../src/shared/meeting-plan-schema.ts';

const toneClasses: Record<ValidationTone, string> = {
  success: 'border-emerald-400/30 bg-emerald-400/10 text-emerald-100',
  info: 'border-cyan-400/30 bg-cyan-400/10 text-cyan-100',
  neutral: 'border-slate-400/30 bg-slate-400/10 text-slate-200',
  warning: 'border-amber-400/30 bg-amber-400/10 text-amber-100',
  danger: 'border-rose-400/30 bg-rose-400/10 text-rose-100',
};

type MeetingStatusBadgeProps = {
  status: ValidationStatus;
};

export function MeetingStatusBadge({ status }: MeetingStatusBadgeProps) {
  const tone = tomValidationStatus[status];

  return (
    <span
      className={`rounded-md border px-2.5 py-1 text-xs font-semibold ${toneClasses[tone]}`}
    >
      {rotuloValidationStatus[status]}
    </span>
  );
}
