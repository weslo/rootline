import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { loadConfig } from '../src/build/config-load';
import { makeBundle, privacyLint } from '../src/build/bundle';
import { modelFor } from '../src/build/pipeline';
import { computeLayout, DEFAULT_LAYOUT, nearestLine, pathToRoot } from '../src/viewer/layout/layout';

async function demoBundle(audience: 'family' | 'public' = 'family') {
  const lc = await loadConfig(path.join(__dirname, '../examples/demo-family'));
  const { model, findings } = modelFor(lc);
  return makeBundle(model, lc.config, { audience, target: 'static', findings, mediaOut: new Map(), now: new Date('2026-12-14') });
}

describe('demo bundle', () => {
  it('has ~60 people over 12+ generations with the required features', async () => {
    const b = await demoBundle();
    expect(b.people.length).toBeGreaterThanOrEqual(55);
    expect(Math.max(...b.people.map((p) => p.generation ?? 0))).toBeGreaterThanOrEqual(12);
    expect(b.people.some((p) => p.paths > 1)).toBe(true); // pedigree collapse
    expect(b.relationships.some((r) => r.status === 'alternate')).toBe(true); // disputed parentage
    expect(b.people.some((p) => p.tier === 'legend')).toBe(true);
    expect(b.people.filter((p) => p.living).length).toBeGreaterThanOrEqual(3);
    expect(b.stories.length).toBeGreaterThanOrEqual(3);
  });

  it('shows living people with birth year only and no birth place', async () => {
    const b = await demoBundle();
    const j = b.people.find((p) => p.id === 'juniper-ashdown-1996')!;
    expect(j.living).toBe(true);
    expect(j.birth?.text).toBe('1996');
    expect(j.birth?.place).toBeUndefined();
    const claim = b.claims.find((c) => c.subject === j.id && c.kind === 'birth' && c.status === 'preferred')!;
    expect(claim.date).toBe('1996');
    expect(claim.place).toBeUndefined();
  });

  it('public audience drops living people, review items and findings', async () => {
    const b = await demoBundle('public');
    expect(b.people.some((p) => p.living)).toBe(false);
    expect(b.review).toEqual([]);
    expect(b.findings).toEqual([]);
    expect(b.stories).toEqual([]);
  });

  it('passes the privacy lint, and the lint catches contact info', async () => {
    expect(privacyLint(await demoBundle())).toEqual([]);
    const hits = privacyLint({ a: 'write to someone@example.com', b: 'call 203 555-1418', c: 'at 12 Larkspur Drive, Lowmere' });
    expect(hits.map((h) => h.kind).sort()).toEqual(['email address', 'phone number', 'street address']);
  });
});

describe('layout', () => {
  it('puts every parent below its child and never overlaps cards', async () => {
    const b = await demoBundle();
    const L = computeLayout(b);
    for (const l of L.links) {
      if (l.extra) continue;
      expect(L.byId.get(l.parent)!.y).toBeGreaterThan(L.byId.get(l.child)!.y);
    }
    const { cardW, cardH } = DEFAULT_LAYOUT;
    for (let i = 0; i < L.nodes.length; i++) {
      for (let j = i + 1; j < L.nodes.length; j++) {
        const a = L.nodes[i];
        const c = L.nodes[j];
        const overlap = Math.abs(a.x - c.x) < cardW && Math.abs(a.y - c.y) < cardH;
        expect(overlap, `${a.id} overlaps ${c.id}`).toBe(false);
      }
    }
  });

  it('draws a collapsed-pedigree ancestor once, with an extra link', async () => {
    const b = await demoBundle();
    const L = computeLayout(b);
    const thaddeus = L.nodes.filter((n) => n.id === 'thaddeus-quayle-1844');
    expect(thaddeus).toHaveLength(1);
    expect(L.links.filter((l) => l.parent === 'thaddeus-quayle-1844')).toHaveLength(2);
  });

  it('places alternates as ghost subtrees only when asked', async () => {
    const b = await demoBundle();
    const on = computeLayout(b, { ...DEFAULT_LAYOUT, showAlternates: true });
    const off = computeLayout(b, { ...DEFAULT_LAYOUT, showAlternates: false });
    expect(on.byId.get('hiram-vey-1850')?.ghost).toBe(true);
    expect(off.byId.has('hiram-vey-1850')).toBe(false);
  });

  it('draws every ancestor, however far back', async () => {
    const b = await demoBundle();
    const L = computeLayout(b, { ...DEFAULT_LAYOUT, showAlternates: true });
    // everyone reached from the first person along any line is on the stone
    const reached = new Set([b.meta.rootId]);
    for (let grew = true; grew; ) {
      grew = false;
      for (const r of b.relationships) if (r.type === 'parent-child' && reached.has(r.b) && !reached.has(r.a)) grew = !!reached.add(r.a);
    }
    for (const id of reached) expect(L.byId.has(id), id).toBe(true);
  });

  it('finds the nearest line between two people, down and back up', async () => {
    const L = computeLayout(await demoBundle());
    // a grandparent: straight down through the parent
    expect(nearestLine(L, 'edmund-ashdown-1931', 'juniper-ashdown-1996')).toEqual(['edmund-ashdown-1931', 'tobias-ashdown-1964', 'juniper-ashdown-1996']);
    // the two sides of the family meet at their grandchild
    expect(nearestLine(L, 'tobias-ashdown-1964', 'rafe-vey-1938')).toEqual(['tobias-ashdown-1964', 'juniper-ashdown-1996', 'marisol-vey-1967', 'rafe-vey-1938']);
    expect(nearestLine(L, 'juniper-ashdown-1996', 'nobody')).toEqual([]);
  });

  it('keeps era bands contiguous and time monotone', async () => {
    const b = await demoBundle();
    const L = computeLayout(b);
    for (let i = 1; i < L.bands.length; i++) expect(L.bands[i].y0).toBeCloseTo(L.bands[i - 1].y1);
    expect(L.yearToY(1990)).toBeLessThan(L.yearToY(1900));
    expect(L.yearToY(1700)).toBeLessThan(L.yearToY(1650));
  });

  it('keeps every plate wholly inside the band of the era its person lived in', async () => {
    const b = await demoBundle();
    const L = computeLayout(b);
    expect(L.nodes.length).toBeGreaterThan(40);
    for (const n of L.nodes) {
      const band = L.bands[n.eraIndex];
      expect(n.y - DEFAULT_LAYOUT.cardH / 2, n.id).toBeGreaterThanOrEqual(band.y0);
      expect(n.y + DEFAULT_LAYOUT.cardH / 2, n.id).toBeLessThanOrEqual(band.y1);
    }
    for (let i = 1; i < L.bands.length; i++) expect(L.bands[i].y0).toBeCloseTo(L.bands[i - 1].y1);
  });

  it('finds the path to the root', async () => {
    const b = await demoBundle();
    const p = pathToRoot(b, 'obadiah-ashdown-1690');
    expect(p[0]).toBe('obadiah-ashdown-1690');
    expect(p[p.length - 1]).toBe('juniper-ashdown-1996');
  });

  it('lays out 1,000 people quickly', async () => {
    const b = await demoBundle();
    // synthetic stress: a deep balanced pedigree of ~1,000 people
    const people = [...b.people];
    const rels = [...b.relationships];
    const base = people.find((p) => p.id === b.meta.rootId)!;
    let frontier = [base.id];
    let n = 0;
    while (people.length < 1000) {
      const next: string[] = [];
      for (const child of frontier) {
        for (const sex of ['M', 'F'] as const) {
          const id = `stress-${n++}`;
          people.push({ ...base, id, name: `Stress ${n}`, sex, living: false, layoutYear: 1990 - 29 * (Math.log2(n + 2) | 0), generation: 1 });
          rels.push({ id: `pc:${id}>${child}`, type: 'parent-child', a: id, b: child, qualifier: 'biological', status: 'preferred', tier: 'compiled', claimIds: [], citationCount: 0 });
          next.push(id);
        }
      }
      frontier = next;
    }
    const t0 = performance.now();
    const L = computeLayout({ ...b, people, relationships: rels }, DEFAULT_LAYOUT);
    const ms = performance.now() - t0;
    expect(L.nodes.length).toBeGreaterThan(900);
    expect(ms).toBeLessThan(1500);
  });
});
