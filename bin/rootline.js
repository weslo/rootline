#!/usr/bin/env node
// Runs the compiled CLI when present; otherwise runs the TypeScript source via tsx
// (development, or a linked checkout that hasn't been built).
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const dist = new URL('../dist/cli.js', import.meta.url);
if (existsSync(fileURLToPath(dist)) && !process.env.ROOTLINE_FROM_SOURCE) {
  await import(dist.href);
} else {
  const { register } = await import('tsx/esm/api');
  register();
  await import(new URL('../src/cli.ts', import.meta.url).href);
}
