import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { newestMtime, viewerIsStale } from '../src/build/emit';

const at = (file: string, seconds: number) => {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  if (!fs.existsSync(file)) fs.writeFileSync(file, '');
  fs.utimesSync(file, seconds, seconds);
};

describe('viewerIsStale', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'rootline-viewer-'));
  const index = path.join(root, 'dist', 'viewer', 'index.html');
  const src = path.join(root, 'src', 'viewer');

  it('is stale when there is no built viewer', () => {
    at(path.join(src, 'App.tsx'), 1_000);
    expect(viewerIsStale(index, [src])).toBe(true);
  });

  it('is fresh when the build is newer than every source', () => {
    at(index, 2_000);
    expect(viewerIsStale(index, [src])).toBe(false);
  });

  it('is stale once any nested source changes after the build', () => {
    at(path.join(src, 'scene', 'Scene.tsx'), 3_000);
    expect(newestMtime([src])).toBe(3_000_000);
    expect(viewerIsStale(index, [src])).toBe(true);
  });

  it('ignores sources that are not there (an install that ships only dist)', () => {
    expect(viewerIsStale(index, [path.join(root, 'nowhere')])).toBe(false);
    fs.rmSync(root, { recursive: true, force: true });
  });
});
