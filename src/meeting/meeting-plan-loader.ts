import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';

import { meetingPlanSchema } from '../shared/meeting-plan-schema.ts';
import type { MeetingPlan } from '../shared/meeting-plan-schema.ts';
import type { Sessao } from '../shared/session-schema.ts';

export async function carregarMeetingPlan(caminho: string): Promise<MeetingPlan> {
  const caminhoAbsoluto = resolve(caminho);
  let conteudo: string;

  try {
    conteudo = await readFile(caminhoAbsoluto, 'utf8');
  } catch {
    throw new Error(`Roteiro de reunião não encontrado: ${caminhoAbsoluto}`);
  }

  let json: unknown;

  try {
    json = JSON.parse(conteudo) as unknown;
  } catch {
    throw new Error(`Roteiro de reunião não contém JSON válido: ${caminhoAbsoluto}`);
  }

  const resultado = meetingPlanSchema.safeParse(json);

  if (!resultado.success) {
    const primeiroProblema = resultado.error.issues[0]!;
    const caminhoProblema =
      primeiroProblema.path.length > 0 ? primeiroProblema.path.join('.') : 'raiz';

    throw new Error(`Roteiro inválido em ${caminhoProblema}: ${primeiroProblema.message}`);
  }

  return resultado.data;
}

export function validarMeetingPlanContraSessao(plan: MeetingPlan, sessao: Sessao): void {
  const passosPorId = new Map(sessao.passos.map((passo) => [passo.id.toLowerCase(), passo]));
  const baseRoteiro = plan.source.baseRef.toLowerCase();
  const baseSessao = sessao.fonte.base.toLowerCase();
  const headRoteiro = plan.source.headRef.toLowerCase();
  const headSessao = sessao.fonte.ref.toLowerCase();

  if (baseRoteiro !== baseSessao) {
    throw new Error(
      `baseRef do roteiro não corresponde à sessão: roteiro=${plan.source.baseRef}, sessão=${sessao.fonte.base}.`,
    );
  }

  if (headRoteiro !== headSessao) {
    throw new Error(
      `headRef do roteiro não corresponde à sessão: roteiro=${plan.source.headRef}, sessão=${sessao.fonte.ref}.`,
    );
  }

  if (!passosPorId.has(headRoteiro)) {
    throw new Error(
      `O commit objetivo do roteiro não foi encontrado nos passos extraídos: ${plan.source.headRef}.`,
    );
  }

  for (const capitulo of plan.chapters) {
    const commitsDoCapitulo = new Set(capitulo.commits.map((commit) => commit.toLowerCase()));

    for (const commit of capitulo.commits) {
      if (!passosPorId.has(commit.toLowerCase())) {
        throw new Error(
          `O commit do capítulo não pertence à sessão: capítulo=${capitulo.id}, commit=${commit}, base extraída=${sessao.fonte.base}.`,
        );
      }
    }

    for (const evidencia of capitulo.evidence) {
      const commitEvidencia = evidencia.commit.toLowerCase();
      const passo = passosPorId.get(commitEvidencia);

      if (!passo || !commitsDoCapitulo.has(commitEvidencia)) {
        throw new Error(
          `A evidência referencia commit fora do capítulo: capítulo=${capitulo.id}, commit=${evidencia.commit}.`,
        );
      }

      if (!passo.arquivos.some((arquivo) => arquivo.caminho === evidencia.path)) {
        throw new Error(
          `A evidência não pertence ao commit: commit=${evidencia.commit}, caminho=${evidencia.path}.`,
        );
      }
    }
  }
}
