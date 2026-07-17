import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { test } from 'node:test';

import {
  criarCoordenadorEncerramentoStdin,
  enviarPromptSeguro,
} from '../annotator/providers/process-stdin.ts';

class ProcessoFalso extends EventEmitter {
  sinais: Array<NodeJS.Signals | undefined> = [];

  kill(signal?: NodeJS.Signals): boolean {
    this.sinais.push(signal);
    return true;
  }
}

function criarAgendadorControlado(timeoutEsperadoMs: number) {
  const identificador = Symbol('temporizador-forcado');
  const cancelados: unknown[] = [];
  let callback: (() => void) | null = null;

  return {
    agendador: {
      agendar(acao: () => void, timeoutMs: number): unknown {
        assert.equal(timeoutMs, timeoutEsperadoMs);
        callback = acao;
        return identificador;
      },
      cancelar(temporizador: unknown): void {
        cancelados.push(temporizador);
      },
    },
    cancelados,
    disparar(): void {
      assert.ok(callback);
      callback();
    },
    identificador,
  };
}

class EntradaComErroAssincrono extends EventEmitter {
  end(prompt: string, encoding: 'utf8'): void {
    assert.equal(prompt, 'prompt');
    assert.equal(encoding, 'utf8');
    queueMicrotask(() => {
      const error = Object.assign(new Error('write EOF'), { code: 'EOF' });
      this.emit('error', error);
    });
  }
}

class EntradaComErroSincrono extends EventEmitter {
  end(prompt: string, encoding: 'utf8'): void {
    assert.equal(prompt, 'prompt');
    assert.equal(encoding, 'utf8');
    throw new Error('stdin já encerrado');
  }
}

class EntradaComErroDuplo extends EventEmitter {
  end(prompt: string, encoding: 'utf8'): void {
    assert.equal(prompt, 'prompt');
    assert.equal(encoding, 'utf8');
    queueMicrotask(() => this.emit('error', new Error('erro tardio')));
    throw new Error('erro síncrono');
  }
}

test('encaminha erro assíncrono do stdin ao callback', { timeout: 500 }, async () => {
  const error = await new Promise<Error>((resolve) => {
    enviarPromptSeguro(new EntradaComErroAssincrono(), 'prompt', resolve);
  });

  assert.equal((error as Error & { code?: string }).code, 'EOF');
});

test('encaminha exceção síncrona do stdin ao callback', { timeout: 500 }, async () => {
  const error = await new Promise<Error>((resolve) => {
    enviarPromptSeguro(new EntradaComErroSincrono(), 'prompt', resolve);
  });

  assert.equal(error.message, 'stdin já encerrado');
});

test('notifica apenas uma falha quando exceção síncrona antecede erro assíncrono', { timeout: 500 }, async () => {
  const erros: Error[] = [];

  enviarPromptSeguro(new EntradaComErroDuplo(), 'prompt', (error) => erros.push(error));
  await Promise.resolve();

  assert.equal(erros.length, 1);
  assert.equal(erros[0]?.message, 'erro síncrono');
});

test('falha de stdin solicita encerramento e só conclui com o erro original após close', { timeout: 500 }, () => {
  const processo = new ProcessoFalso();
  const agendamento = criarAgendadorControlado(25);
  const concluidos: Error[] = [];
  let cancelamentosProvider = 0;
  const coordenador = criarCoordenadorEncerramentoStdin({
    processo,
    cancelarTimeoutProvider: () => {
      cancelamentosProvider += 1;
    },
    concluir: (error) => concluidos.push(error),
    timeoutForcadoMs: 25,
    agendador: agendamento.agendador,
  });
  const errorOriginal = Object.assign(new Error('write EOF'), { code: 'EOF' });

  processo.once('close', () => coordenador.aoFechar());
  coordenador.aoFalhar(errorOriginal);

  assert.deepEqual(processo.sinais, [undefined]);
  assert.equal(coordenador.temFalhaPendente(), true);
  assert.equal(concluidos.length, 0);
  assert.equal(cancelamentosProvider, 1);

  processo.emit('close', 1, null);

  assert.equal(concluidos.length, 1);
  assert.equal(concluidos[0], errorOriginal);
  assert.deepEqual(agendamento.cancelados, [agendamento.identificador]);

  coordenador.finalizar();
  assert.equal(cancelamentosProvider, 1);
  assert.equal(agendamento.cancelados.length, 1);
});

test('força SIGKILL e conclui uma vez quando close não chega', { timeout: 500 }, () => {
  const processo = new ProcessoFalso();
  const agendamento = criarAgendadorControlado(25);
  const concluidos: Error[] = [];
  let cancelamentosProvider = 0;
  const coordenador = criarCoordenadorEncerramentoStdin({
    processo,
    cancelarTimeoutProvider: () => {
      cancelamentosProvider += 1;
    },
    concluir: (error) => concluidos.push(error),
    timeoutForcadoMs: 25,
    agendador: agendamento.agendador,
  });
  const errorOriginal = new Error('stdin encerrado');

  processo.once('close', () => coordenador.aoFechar());
  coordenador.aoFalhar(errorOriginal);
  assert.equal(concluidos.length, 0);

  agendamento.disparar();
  agendamento.disparar();
  processo.emit('close', null, 'SIGKILL');

  assert.deepEqual(processo.sinais, [undefined, 'SIGKILL']);
  assert.equal(concluidos.length, 1);
  assert.equal(concluidos[0], errorOriginal);
  assert.equal(cancelamentosProvider, 1);
  assert.deepEqual(agendamento.cancelados, [agendamento.identificador]);
});
