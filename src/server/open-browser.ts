import { spawn } from 'node:child_process';

export function openBrowser(url: string): void {
  const child = spawn('cmd', ['/c', 'start', '', url], {
    detached: true,
    stdio: 'ignore',
  });

  child.unref();
}
