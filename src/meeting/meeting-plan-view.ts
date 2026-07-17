import { publicMeetingPlanSchema } from '../shared/meeting-plan-schema.ts';
import type {
  MeetingPlan,
  PublicMeetingPlan,
} from '../shared/meeting-plan-schema.ts';

export function projetarMeetingPlanPublico(plan: MeetingPlan): PublicMeetingPlan {
  const { presenterGuide, ...publicPlan } = plan;
  void presenterGuide;

  return publicMeetingPlanSchema.parse(publicPlan);
}
