export interface EntradaProcesso {
  once(evento: 'error', listener: (error: unknown) => void): unknown;
  end(prompt: string, encoding: 'utf8'): void;
}

export interface ProcessoEncerravel {
  kill(signal?: NodeJS.Signals): boolean;
}

export interface AgendadorEncerramento {
  agendar(callback: () => void, timeoutMs: number): unknown;
  cancelar(temporizador: unknown): void;
}

interface OpcoesCoordenadorEncerramentoStdin {
  processo: ProcessoEncerravel;
  cancelarTimeoutProvider: () => void;
  concluir: (error: Error) => void;
  timeoutForcadoMs?: number;
  agendador?: AgendadorEncerramento;
}

export interface CoordenadorEncerramentoStdin {
  aoFalhar(error: Error): void;
  aoFechar(): boolean;
  temFalhaPendente(): boolean;
  finalizar(): void;
}

const TIMEOUT_ENCERRAMENTO_FORCADO_MS = 1_000;
const agendadorPadrao: AgendadorEncerramento = {
  agendar: (callback, timeoutMs) => setTimeout(callback, timeoutMs),
  cancelar: (temporizador) => clearTimeout(temporizador as ReturnType<typeof setTimeout>),
};

export function criarCoordenadorEncerramentoStdin(
  opcoes: OpcoesCoordenadorEncerramentoStdin,
): CoordenadorEncerramentoStdin {
  const agendador = opcoes.agendador ?? agendadorPadrao;
  let erroStdin: Error | null = null;
  let finalizado = false;
  let timeoutProviderCancelado = false;
  let temporizadorForcado: { valor: unknown } | null = null;

  const cancelarTimeoutProvider = (): void => {
    if (timeoutProviderCancelado) {
      return;
    }

    timeoutProviderCancelado = true;
    opcoes.cancelarTimeoutProvider();
  };

  const cancelarTimeoutForcado = (): void => {
    if (!temporizadorForcado) {
      return;
    }

    const { valor } = temporizadorForcado;
    temporizadorForcado = null;
    agendador.cancelar(valor);
  };

  const finalizar = (): void => {
    if (finalizado) {
      return;
    }

    finalizado = true;
    cancelarTimeoutProvider();
    cancelarTimeoutForcado();
  };

  const concluirComErroStdin = (): void => {
    if (finalizado || !erroStdin) {
      return;
    }

    const error = erroStdin;
    finalizar();
    opcoes.concluir(error);
  };

  const solicitarEncerramento = (signal?: NodeJS.Signals): void => {
    try {
      opcoes.processo.kill(signal);
    } catch {
      // O erro original de stdin continua sendo entregue pelo fechamento forçado.
    }
  };

  const aoFalhar = (error: Error): void => {
    if (finalizado || erroStdin) {
      return;
    }

    erroStdin = error;
    cancelarTimeoutProvider();
    temporizadorForcado = {
      valor: agendador.agendar(() => {
        if (finalizado) {
          return;
        }

        solicitarEncerramento('SIGKILL');
        concluirComErroStdin();
      }, opcoes.timeoutForcadoMs ?? TIMEOUT_ENCERRAMENTO_FORCADO_MS),
    };
    solicitarEncerramento();
  };

  const aoFechar = (): boolean => {
    if (!erroStdin) {
      return false;
    }

    concluirComErroStdin();
    return true;
  };

  return {
    aoFalhar,
    aoFechar,
    temFalhaPendente: () => erroStdin !== null,
    finalizar,
  };
}

export function enviarPromptSeguro(
  entrada: EntradaProcesso | null,
  prompt: string,
  aoFalhar: (error: Error) => void,
): void {
  if (!entrada) {
    aoFalhar(new Error('Provider iniciado sem canal de entrada.'));
    return;
  }

  let falhaNotificada = false;
  const falhar = (error: unknown): void => {
    if (falhaNotificada) {
      return;
    }

    falhaNotificada = true;
    aoFalhar(error instanceof Error ? error : new Error(String(error)));
  };

  entrada.once('error', falhar);

  try {
    entrada.end(prompt, 'utf8');
  } catch (error) {
    falhar(error);
  }
}
