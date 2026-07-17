import { meetingPlanSchema } from '../shared/meeting-plan-schema.ts';
import type { MeetingPlan } from '../shared/meeting-plan-schema.ts';

type MeetingPlanFixtureOptions = {
  baseRef?: string;
  headRef?: string;
  evidencePath?: string;
};

export function criarMeetingPlanTeste(
  options: MeetingPlanFixtureOptions = {},
): MeetingPlan {
  const baseRef = options.baseRef ?? 'b'.repeat(40);
  const headRef = options.headRef ?? 'a'.repeat(40);
  const evidencePath = options.evidencePath ?? 'src/Abertura.cs';

  return meetingPlanSchema.parse({
    version: 2,
    title: 'Reunião de entrega',
    subtitle: 'Produto e técnica apresentados como uma única narrativa',
    source: {
      label: 'Entrega de exemplo',
      baseRef,
      headRef,
      pullRequests: ['#101'],
    },
    productContext: {
      problem: 'A operação precisa compreender a mudança sem depender da leitura do código.',
      affectedActors: ['Operação', 'Produto', 'Tecnologia'],
      deliveryObjective: 'Explicar a regra de produto e a proteção técnica correspondente.',
      expectedOutcome: 'Alinhamento mais objetivo sobre valor, evidência e limites.',
      validationApproach: 'Confirmar os critérios no ambiente oficial antes de homologar.',
    },
    timing: {
      totalMinutes: 10,
      overviewMinutes: 2,
      guidedEvidenceMinutes: 3,
      closeoutMinutes: 2,
    },
    summary: {
      delivered: ['Registro central implementado.'],
      limits: ['Integração oficial ainda não executada.'],
      decisions: ['Confirmar os critérios de homologação.'],
    },
    validation: [
      {
        label: 'Confirmado no código',
        status: 'confirmed_code',
        note: 'A implementação está presente no commit informado.',
      },
    ],
    chapters: [
      {
        id: 'registro-central',
        title: 'Registro central',
        objective: 'Conectar a necessidade operacional à garantia implementada.',
        plannedMinutes: 3,
        product: {
          problem: 'A operação não possui uma referência central rastreável.',
          affectedActors: ['Operação', 'Usuário'],
          rule: 'Cada abertura deve possuir identidade e estado explícitos.',
          journeyChange: 'A jornada passa a registrar a abertura antes das etapas externas.',
          expectedImpact: 'Benefício esperado: reduzir ambiguidades de acompanhamento.',
          successSignal: 'Confirmar em homologação que a abertura permanece rastreável.',
        },
        delivery: 'Foi criado o registro central com identidade e status.',
        mechanism: 'O agregado protege as transições e persiste o estado.',
        limit: 'A comunicação oficial com a seguradora permanece fora do escopo.',
        statuses: ['confirmed_code'],
        commits: [headRef],
        evidence: [
          {
            commit: headRef,
            path: evidencePath,
            symbol: 'Abertura',
            label: 'Implementação principal',
          },
        ],
        likelyQuestions: [
          {
            question: 'A integração externa já está ativa?',
            safeAnswer: 'Não. A evidência confirma somente o comportamento local.',
          },
        ],
      },
    ],
    closeout: {
      confirmed: ['O comportamento local está presente no commit.'],
      pending: ['A validação oficial ainda precisa ocorrer.'],
      blocked: [],
      nextActions: ['Definir e executar a homologação oficial.'],
    },
    presenterGuide: {
      opening: {
        plannedSeconds: 20,
        script: 'Vou conectar o problema de produto à evidência técnica e aos limites atuais.',
      },
      chapters: [
        {
          chapterId: 'registro-central',
          safeNarrative: 'A regra cria rastreabilidade local sem afirmar entrega externa.',
          productToTechnicalBridge: 'Para proteger essa regra, o agregado controla identidade e estado.',
          avoidClaims: ['Não afirmar que existe integração oficial ativa.'],
          nextTransition: 'Com o registro explicado, seguimos para a próxima decisão.',
        },
      ],
    },
  });
}
