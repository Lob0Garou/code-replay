import assert from 'node:assert/strict';
import { test } from 'node:test';

import { guiaEstudoSchema } from '../shared/study-guide-schema.ts';
import { classificarArquivo } from '../study/file-classifier.ts';

function afirmacao(texto: string, confianca: 'confirmada' | 'inferida') {
  return {
    texto,
    confianca,
    evidencias: [{ caminho: 'src/Domain/CentralClaim.cs', simbolo: 'CentralClaim' }],
  };
}

function guiaValido() {
  return {
    passoId: 'abc123',
    produto: {
      entrega: afirmacao('Cria a base central de sinistros.', 'confirmada'),
      problema: afirmacao('Os registros estavam dispersos.', 'inferida'),
      capacidade: afirmacao('O sistema passa a registrar sinistros centralmente.', 'confirmada'),
      antes: afirmacao('Nao havia persistencia central.', 'inferida'),
      depois: afirmacao('O registro passa a ter identidade e status.', 'confirmada'),
      impacto: afirmacao('A operacao ganha rastreabilidade.', 'inferida'),
    },
    negocio: {
      regras: [afirmacao('A organizacao deve ser valida.', 'confirmada')],
      limites: [afirmacao('Nao integra seguradoras neste commit.', 'confirmada')],
    },
    validacao: {
      testes: [afirmacao('O agregado possui testes unitarios.', 'confirmada')],
      verificacoes: [afirmacao('Validar persistencia em MySQL.', 'inferida')],
    },
    arquivos: [
      {
        caminho: 'src/Domain/CentralClaim.cs',
        camada: 'dominio',
        relevancia: 'principal',
        papel: 'Modela o registro central.',
        explicacao: 'Concentra identidade, status e regras de transicao.',
        aprendizado: 'Observe como o agregado protege seus invariantes.',
        evidencias: [{ caminho: 'src/Domain/CentralClaim.cs', simbolo: 'CentralClaim' }],
      },
    ],
    conexoes: [
      {
        de: 'src/Domain/CentralClaim.cs',
        para: 'src/Infra/CentralClaimMap.cs',
        motivo: 'O mapa persiste o agregado.',
      },
    ],
    metadados: {
      origem: 'codex',
      cobertura: 'completa',
      geradoEm: '2026-07-13T12:00:00Z',
    },
  };
}

test('guia valida produto, evidencias e confianca sem alterar a sessao v1', () => {
  assert.equal(guiaEstudoSchema.safeParse(guiaValido()).success, true);

  const invalido = guiaValido();
  invalido.produto.entrega.confianca = 'suposta' as 'confirmada';

  assert.equal(guiaEstudoSchema.safeParse(invalido).success, false);
});

test('classifica arquivos por papel arquitetural e relevancia para estudo', () => {
  assert.deepEqual(classificarArquivo('src/Aride.Domain.Model/Entities/Claims/CentralClaim.cs'), {
    camada: 'dominio',
    relevancia: 'principal',
  });
  assert.deepEqual(classificarArquivo('src/Aride.Infra.MySql/Mappings/CentralClaimMap.cs'), {
    camada: 'persistencia',
    relevancia: 'suporte',
  });
  assert.deepEqual(classificarArquivo('src/Aride.Infra.MySql/Migrations/InitialCentral.cs'), {
    camada: 'migracao',
    relevancia: 'suporte',
  });
  assert.deepEqual(classificarArquivo('src/Aride.Infra.MySql/MigrationsClaim/InitialCentral.cs'), {
    camada: 'migracao',
    relevancia: 'suporte',
  });
  assert.deepEqual(classificarArquivo('src/Aride.UnityTests/CentralClaimTests.cs'), {
    camada: 'teste',
    relevancia: 'prova',
  });
});
