import { meetingPlanSchema } from '../../../../src/shared/meeting-plan-schema.ts';

import type { MeetingPlan } from '../../../../src/shared/meeting-plan-schema.ts';

export type MeetingPresenterDataFetcher = (
  endpoint: string,
  init?: { signal?: AbortSignal },
) => Promise<Response>;

export async function loadMeetingPresenterData(
  fetcher: MeetingPresenterDataFetcher,
  signal?: AbortSignal,
): Promise<MeetingPlan> {
  const response = await fetcher('/api/meeting-presenter-plan', { signal });

  if (!response.ok) {
    throw new Error(
      `Não foi possível carregar a visão privada da reunião (HTTP ${response.status}).`,
    );
  }

  return meetingPlanSchema.parse(await response.json());
}
