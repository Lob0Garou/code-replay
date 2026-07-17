import { publicMeetingPlanSchema } from '../../../../src/shared/meeting-plan-schema.ts';
import { sessionSchema } from '../../../../src/shared/session-schema.ts';

import type { PublicMeetingPlan } from '../../../../src/shared/meeting-plan-schema.ts';
import type { Sessao } from '../../../../src/shared/session-schema.ts';

export type MeetingPublicData = {
  plan: PublicMeetingPlan;
  session: Sessao;
};

export type MeetingDataFetcher = (
  endpoint: string,
  init?: { signal?: AbortSignal },
) => Promise<Response>;

export async function carregarMeetingPublicData(
  fetcher: MeetingDataFetcher,
  signal?: AbortSignal,
): Promise<MeetingPublicData> {
  const [planResponse, sessionResponse] = await Promise.all([
    fetcher('/api/meeting-plan', { signal }),
    fetcher('/api/session', { signal }),
  ]);

  if (!planResponse.ok || !sessionResponse.ok) {
    throw new Error(
      `Não foi possível carregar a reunião (roteiro público: HTTP ${planResponse.status}; sessão: HTTP ${sessionResponse.status}).`,
    );
  }

  const [planJson, sessionJson] = await Promise.all([
    planResponse.json(),
    sessionResponse.json(),
  ]);

  return {
    plan: publicMeetingPlanSchema.parse(planJson),
    session: sessionSchema.parse(sessionJson),
  };
}
