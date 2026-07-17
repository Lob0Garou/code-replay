import { z } from 'zod';

export const validationStatusSchema = z.union([
  z.literal('confirmed_code'),
  z.literal('validated_local'),
  z.literal('not_executed_current_analysis'),
  z.literal('not_validated_official'),
  z.literal('stub'),
  z.literal('decision_pending'),
  z.literal('blocked_environment'),
]);

export const commitSchema = z.string().regex(/^[0-9a-f]{40}$/i);
export const textoCurto = z.string().trim().min(1).max(240);
export const textoApresentacao = z.string().trim().min(1).max(600);
export const textoRoteiroPrivado = z.string().trim().min(1).max(1200);

const chapterIdSchema = z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/);

export const validationItemSchema = z
  .object({
    label: textoCurto,
    status: validationStatusSchema,
    note: textoApresentacao,
  })
  .strict();

export const meetingEvidenceSchema = z
  .object({
    commit: commitSchema,
    path: z.string().trim().min(1).max(500),
    symbol: z.string().trim().min(1).max(200).nullable(),
    label: textoCurto,
  })
  .strict();

const likelyQuestionSchema = z
  .object({
    question: textoCurto,
    safeAnswer: textoApresentacao,
  })
  .strict();

const productContextSchema = z
  .object({
    problem: textoApresentacao,
    affectedActors: z.array(textoCurto).min(1).max(12),
    deliveryObjective: textoApresentacao,
    expectedOutcome: textoApresentacao,
    validationApproach: textoApresentacao,
  })
  .strict();

const timingSchema = z
  .object({
    totalMinutes: z.number().int().min(10).max(180),
    overviewMinutes: z.number().int().min(1).max(30),
    guidedEvidenceMinutes: z.number().int().min(0).max(120),
    closeoutMinutes: z.number().int().min(1).max(30),
  })
  .strict();

const chapterProductSchema = z
  .object({
    problem: textoApresentacao,
    affectedActors: z.array(textoCurto).min(1).max(12),
    rule: textoApresentacao,
    journeyChange: textoApresentacao,
    expectedImpact: textoApresentacao,
    successSignal: textoApresentacao,
  })
  .strict();

export const meetingChapterSchema = z
  .object({
    id: chapterIdSchema,
    title: textoCurto,
    objective: textoApresentacao,
    plannedMinutes: z.number().int().min(1).max(30),
    product: chapterProductSchema,
    delivery: textoApresentacao,
    mechanism: textoApresentacao,
    limit: textoApresentacao,
    statuses: z.array(validationStatusSchema).min(1),
    commits: z.array(commitSchema).min(1).max(12),
    evidence: z.array(meetingEvidenceSchema).min(1).max(12),
    likelyQuestions: z.array(likelyQuestionSchema).max(8),
  })
  .strict();

const presenterChapterSchema = z
  .object({
    chapterId: chapterIdSchema,
    safeNarrative: textoRoteiroPrivado,
    productToTechnicalBridge: textoRoteiroPrivado,
    avoidClaims: z.array(textoApresentacao).min(1).max(8),
    nextTransition: textoRoteiroPrivado,
  })
  .strict();

const presenterGuideSchema = z
  .object({
    opening: z
      .object({
        plannedSeconds: z.number().int().min(10).max(90),
        script: textoRoteiroPrivado,
      })
      .strict(),
    chapters: z.array(presenterChapterSchema).min(1).max(30),
  })
  .strict();

const publicMeetingPlanShape = {
  version: z.literal(2),
  title: textoCurto,
  subtitle: textoCurto,
  source: z
    .object({
      label: textoCurto,
      baseRef: commitSchema,
      headRef: commitSchema,
      pullRequests: z.array(textoCurto).max(12),
    })
    .strict(),
  productContext: productContextSchema,
  timing: timingSchema,
  summary: z
    .object({
      delivered: z.array(textoApresentacao).min(1).max(12),
      limits: z.array(textoApresentacao).min(1).max(12),
      decisions: z.array(textoApresentacao).min(1).max(12),
    })
    .strict(),
  validation: z.array(validationItemSchema).min(1).max(20),
  chapters: z.array(meetingChapterSchema).min(1).max(30),
  closeout: z
    .object({
      confirmed: z.array(textoApresentacao).min(1).max(20),
      pending: z.array(textoApresentacao).max(20),
      blocked: z.array(textoApresentacao).max(20),
      nextActions: z.array(textoApresentacao).min(1).max(20),
    })
    .strict(),
};

const publicMeetingPlanObjectSchema = z.object(publicMeetingPlanShape).strict();
type PublicMeetingPlanData = z.infer<typeof publicMeetingPlanObjectSchema>;
type IssuePath = Array<string | number>;
type AddIssue = (path: IssuePath, message: string) => void;

function refinarPlanoPublico(plan: PublicMeetingPlanData, addIssue: AddIssue): void {
  if (plan.source.baseRef.toLowerCase() === plan.source.headRef.toLowerCase()) {
    addIssue(
      ['source', 'headRef'],
      'headRef deve ser diferente de baseRef para identificar uma entrega reproduzível.',
    );
  }

  const globalStatuses = new Set(plan.validation.map((item) => item.status));

  const chapterIds = new Set<string>();

  plan.chapters.forEach((chapter, chapterIndex) => {
    if (chapterIds.has(chapter.id)) {
      addIssue(
        ['chapters', chapterIndex, 'id'],
        `O id de capítulo "${chapter.id}" está duplicado.`,
      );
    } else {
      chapterIds.add(chapter.id);
    }

    const chapterStatuses = new Set<string>();
    chapter.statuses.forEach((status, statusIndex) => {
      if (chapterStatuses.has(status)) {
        addIssue(
          ['chapters', chapterIndex, 'statuses', statusIndex],
          `O status "${status}" está duplicado no capítulo "${chapter.id}".`,
        );
      } else {
        chapterStatuses.add(status);
      }

      if (!globalStatuses.has(status)) {
        addIssue(
          ['chapters', chapterIndex, 'statuses', statusIndex],
          `O status "${status}" do capítulo não possui validação global correspondente.`,
        );
      }
    });

    const chapterCommits = new Set<string>();
    chapter.commits.forEach((commit, commitIndex) => {
      const normalizedCommit = commit.toLowerCase();
      if (chapterCommits.has(normalizedCommit)) {
        addIssue(
          ['chapters', chapterIndex, 'commits', commitIndex],
          `O commit "${commit}" está duplicado no capítulo "${chapter.id}".`,
        );
      } else {
        chapterCommits.add(normalizedCommit);
      }
    });

    const evidenceKeys = new Set<string>();
    chapter.evidence.forEach((evidence, evidenceIndex) => {
      const evidenceKey = JSON.stringify([
        evidence.commit.toLowerCase(),
        evidence.path,
        evidence.symbol,
      ]);

      if (evidenceKeys.has(evidenceKey)) {
        addIssue(
          ['chapters', chapterIndex, 'evidence', evidenceIndex],
          `A evidência do commit "${evidence.commit}" e caminho "${evidence.path}" está duplicada.`,
        );
      } else {
        evidenceKeys.add(evidenceKey);
      }

      if (!chapterCommits.has(evidence.commit.toLowerCase())) {
        addIssue(
          ['chapters', chapterIndex, 'evidence', evidenceIndex, 'commit'],
          `O commit "${evidence.commit}" da evidência não pertence ao capítulo "${chapter.id}".`,
        );
      }
    });
  });

  const agenda =
    plan.timing.overviewMinutes +
    plan.timing.guidedEvidenceMinutes +
    plan.timing.closeoutMinutes +
    plan.chapters.reduce((total, chapter) => total + chapter.plannedMinutes, 0);

  if (agenda !== plan.timing.totalMinutes) {
    addIssue(
      ['timing', 'totalMinutes'],
      `A agenda soma ${agenda} minutos, mas totalMinutes informa ${plan.timing.totalMinutes}.`,
    );
  }
}

export const publicMeetingPlanSchema = publicMeetingPlanObjectSchema.superRefine(
  (plan, context) => {
    refinarPlanoPublico(plan, (path, message) => {
      context.addIssue({ code: 'custom', path, message });
    });
  },
);

const meetingPlanObjectSchema = z
  .object({
    ...publicMeetingPlanShape,
    presenterGuide: presenterGuideSchema,
  })
  .strict();

type MeetingPlanData = z.infer<typeof meetingPlanObjectSchema>;

function refinarGuiaPrivado(plan: MeetingPlanData, addIssue: AddIssue): void {
  const publicChapterIds = new Set(plan.chapters.map((chapter) => chapter.id));
  const presenterChapterIds = new Set<string>();

  plan.presenterGuide.chapters.forEach((chapterGuide, guideIndex) => {
    if (presenterChapterIds.has(chapterGuide.chapterId)) {
      addIssue(
        ['presenterGuide', 'chapters', guideIndex, 'chapterId'],
        `O guia do capítulo "${chapterGuide.chapterId}" está duplicado.`,
      );
    } else {
      presenterChapterIds.add(chapterGuide.chapterId);
    }

    if (!publicChapterIds.has(chapterGuide.chapterId)) {
      addIssue(
        ['presenterGuide', 'chapters', guideIndex, 'chapterId'],
        `O guia referencia o capítulo inexistente "${chapterGuide.chapterId}".`,
      );
    }
  });

  for (const chapterId of publicChapterIds) {
    if (!presenterChapterIds.has(chapterId)) {
      addIssue(
        ['presenterGuide', 'chapters'],
        `O capítulo "${chapterId}" não possui uma entrada correspondente no guia privado.`,
      );
    }
  }
}

export const meetingPlanSchema = meetingPlanObjectSchema.superRefine((plan, context) => {
  const addIssue: AddIssue = (path, message) => {
    context.addIssue({ code: 'custom', path, message });
  };

  refinarPlanoPublico(plan, addIssue);
  refinarGuiaPrivado(plan, addIssue);
});

export type ValidationStatus = z.infer<typeof validationStatusSchema>;
export type ValidationItem = z.infer<typeof validationItemSchema>;
export type MeetingEvidence = z.infer<typeof meetingEvidenceSchema>;
export type PublicMeetingPlan = z.infer<typeof publicMeetingPlanSchema>;
export type PublicMeetingChapter = PublicMeetingPlan['chapters'][number];
export type MeetingChapter = PublicMeetingChapter;
export type MeetingPlan = z.infer<typeof meetingPlanSchema>;
