import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { ENGINE_ROOT, findEngineRoot } from '../src/build/config-load';

describe('findEngineRoot', () => {
  it('finds the engine from source and from a bundle one folder shallower', () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'rootline-root-'));
    fs.writeFileSync(path.join(root, 'package.json'), JSON.stringify({ name: 'rootline' }));
    fs.mkdirSync(path.join(root, 'src', 'build'), { recursive: true });
    fs.mkdirSync(path.join(root, 'dist'), { recursive: true });
    expect(findEngineRoot(path.join(root, 'src', 'build'))).toBe(root);
    expect(findEngineRoot(path.join(root, 'dist'))).toBe(root);
    fs.rmSync(root, { recursive: true, force: true });
  });

  it('passes over another package.json on the way up', () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'rootline-root-'));
    fs.writeFileSync(path.join(root, 'package.json'), JSON.stringify({ name: 'rootline' }));
    fs.mkdirSync(path.join(root, 'node_modules', 'other'), { recursive: true });
    fs.writeFileSync(path.join(root, 'node_modules', 'other', 'package.json'), JSON.stringify({ name: 'other' }));
    expect(findEngineRoot(path.join(root, 'node_modules', 'other'))).toBe(root);
    fs.rmSync(root, { recursive: true, force: true });
  });

  it('is this checkout', () => {
    expect(fs.existsSync(path.join(ENGINE_ROOT, 'vite.config.ts'))).toBe(true);
  });
});
