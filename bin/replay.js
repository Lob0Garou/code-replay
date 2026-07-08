#!/usr/bin/env node

try {
  await import('../dist/cli/index.js');
} catch (error) {
  console.error('Compile primeiro: npm run build');

  if (process.env.CODE_REPLAY_DEBUG) {
    console.error(error);
  }

  process.exitCode = 1;
}
