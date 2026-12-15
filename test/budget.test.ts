import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { ARTIFACT_LIMITS, checkArtifactBudget } from '../src/build/budget';

function site(files: Record<string, string | Buffer>) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'rootline-budget-'));
  for (const [p, c] of Object.entries(files)) {
    fs.mkdirSync(path.dirname(path.join(dir, p)), { recursive: true });
    fs.writeFileSync(path.join(dir, p), c);
  }
  return dir;
}

const ok = { 'index.html': '<!doctype html><title>x</title><script src="./assets/a.js"></script>', 'assets/a.js': 'console.log(1)', 'bundle.json': '{}' };

describe('artifact budget', () => {
  it('passes a small, clean site', () => {
    const r = checkArtifactBudget(site(ok));
    expect(r.violations).toEqual([]);
    expect(r.ok).toBe(true);
  });

  it('fails on too many files', () => {
    const files: Record<string, string> = { ...ok };
    for (let i = 0; i < 260; i++) files[`media/m${i}.webp`] = 'x';
    expect(checkArtifactBudget(site(files)).violations.join()).toMatch(/files \(limit 256\)/);
  });

  it('fails on an oversize index.html and total size', () => {
    const r = checkArtifactBudget(site({ ...ok }), { ...ARTIFACT_LIMITS, maxIndexBytes: 10, maxTotalBytes: 20 });
    expect(r.violations.join()).toMatch(/index.html is/);
    expect(r.violations.join()).toMatch(/total/);
  });

  it('rejects AVIF images', () => {
    expect(checkArtifactBudget(site({ ...ok, 'media/a.avif': 'x' })).violations.join()).toMatch(/\.avif not allowed/);
  });

  it('rejects external resources except the allowed CDNs', () => {
    const r = checkArtifactBudget(site({ ...ok, 'index.html': '<script src="https://evil.example/x.js"></script><link rel="stylesheet" href="https://cdnjs.cloudflare.com/a.css">' }));
    expect(r.violations).toHaveLength(1);
    expect(r.violations[0]).toMatch(/evil\.example/);
  });

  it('rejects sandbox-breaking APIs in scripts', () => {
    const r = checkArtifactBudget(site({ ...ok, 'assets/a.js': 'window.open("x");history.pushState({},"","/a");location.hash="#/a"' }));
    const v = r.violations.join('\n');
    expect(v).toMatch(/window\.open/);
    expect(v).toMatch(/pushState/);
    expect(v).toMatch(/"#\/" hash routes/);
  });
});
