import type { Server } from 'node:http';

import type { Express } from 'express';

export async function startServer(app: Express, portPreferida: number): Promise<number> {
  const limite = portPreferida + 20;

  for (let porta = portPreferida; porta <= limite; porta += 1) {
    try {
      await ouvir(app, porta);
      return porta;
    } catch (error) {
      if (isEnderecoEmUso(error)) {
        continue;
      }

      throw error;
    }
  }

  throw new Error(`Não foi possível abrir uma porta entre ${portPreferida} e ${limite}.`);
}

function ouvir(app: Express, porta: number): Promise<Server> {
  return new Promise((resolveListen, reject) => {
    const server = app.listen(porta, '127.0.0.1');

    server.once('listening', () => {
      resolveListen(server);
    });

    server.once('error', (error) => {
      reject(error);
    });
  });
}

function isEnderecoEmUso(error: unknown): boolean {
  return error instanceof Error && 'code' in error && error.code === 'EADDRINUSE';
}
