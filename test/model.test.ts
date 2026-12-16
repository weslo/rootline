import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { loadDataset } from '../src/build/load';
import { relationLabel, resolveModel } from '../src/build/model';
import { validate } from '../src/validate';

const dataDir = path.join(__dirname, 'fixtures/mini');
const today = new Date('2026-12-14');

function build() {
  const ds = loadDataset({ dataDir });
  const m = resolveModel(ds, { rootId: 'ada-quill-1990', today });
  return { ds, m, findings: validate(m) };
}

describe('loading and ids', () => {
  it('maps import keys through matches.yaml and mints the rest', () => {
    const { ds } = build();
    expect(ds.loadIssues.filter((i) => i.severity === 'error')).toEqual([]);
    expect(ds.keyMap.get('t:1')).toBe('ada-quill-1990');
    expect(ds.keyMap.get('t:2')).toBe('bram-quill-1960');
    expect(ds.minted.has('t:1')).toBe(false);
    expect(ds.minted.get('t:2')).toBe('bram-quill-1960');
  });

  it('collapses sameAs keys into one person (pedigree collapse)', () => {
    const { ds } = build();
    expect(ds.keyMap.get('t:8')).toBe(ds.keyMap.get('t:10'));
    const p = ds.people.get(ds.keyMap.get('t:8')!)!;
    expect(p.keys.sort()).toEqual(['t:10', 't:8']);
  });

  it('lets overlays patch minted people and add new ones', () => {
    const { ds } = build();
    expect(ds.people.get('ada-quill-1990')!.living).toBe(true);
    expect(ds.people.get('wren-ashby-1958')!.displayName).toBe('Wren Ashby');
  });

  it('loads markdown stories with frontmatter', () => {
    const { ds } = build();
    expect(ds.stories.get('first')!.about).toEqual(['bram-quill-1960']);
  });
});

describe('resolution', () => {
  it('prefers the better-tier birth claim and records the conflict', () => {
    const { m } = build();
    expect(m.preferred.get('ada-quill-1990')!.birth!.date).toBe('3 Mar 1991');
    expect(m.preferred.get('ada-quill-1990')!.birth!.tier).toBe('documented');
    expect(m.conflicts.some((c) => c.subject === 'ada-quill-1990' && c.claimKind === 'birth')).toBe(true);
  });

  it('resolves competing fathers: explicit preferred wins, other becomes alternate', () => {
    const { m } = build();
    const rels = m.parentRels.get('cora-fenwick-1962')!;
    const wren = rels.find((r) => r.a === 'wren-ashby-1958')!;
    const felix = rels.find((r) => r.a === 'felix-fenwick-1931')!;
    expect(wren.status).toBe('preferred');
    expect(wren.qualifier).toBe('probable');
    expect(felix.status).toBe('alternate');
    expect(m.conflicts.some((c) => c.kind === 'parentage' && c.subject === 'cora-fenwick-1962')).toBe(true);
  });

  it('puts people reached only via alternate parentage on the alternate branch', () => {
    const { m } = build();
    expect(m.derived.get('felix-fenwick-1931')!.reach).toBe('alternate');
    expect(m.derived.get('felix-fenwick-1931')!.relationNote).toBe("through Cora Fenwick's other possible parents");
    expect(m.derived.get('greta-holm')!.reach).toBe('tree'); // mother is not contested
  });

  it('counts pedigree-collapse paths', () => {
    const { m, ds } = build();
    const hollis = ds.keyMap.get('t:8')!;
    expect(m.derived.get(hollis)!.paths).toBe(2);
    expect(m.derived.get(hollis)!.relation).toBe('great-grandfather');
  });

  it('estimates missing birth years from relatives', () => {
    const { m } = build();
    const ivy = m.estimates.get('ivy-stone')!;
    expect(ivy.estimated).toBe(true);
    expect(ivy.year).toBeGreaterThan(1890);
    expect(ivy.year).toBeLessThan(1915);
  });

  it('applies the living rule', () => {
    const { m } = build();
    expect(m.derived.get('bram-quill-1960')!.living).toBe(true);
    expect(m.derived.get('hollis-marr-1900')!.living).toBe(false);
  });
});

describe('labels', () => {
  it.each([
    [1, 'M', 'father'],
    [2, 'F', 'grandmother'],
    [3, 'M', 'great-grandfather'],
    [4, 'M', '2nd great-grandfather'],
    [11, 'F', '9th great-grandmother'],
    [23, 'M', '21st great-grandfather'],
    [13, 'M', '11th great-grandfather'],
  ])('generation %i (%s) → %s', (g, s, label) => expect(relationLabel(g, s)).toBe(label));
});

describe('validator', () => {
  it('flags death before birth', () => {
    const { findings } = build();
    expect(findings.some((f) => f.code === 'death-before-birth' && f.subjects.includes('dorian-quill-1930'))).toBe(true);
  });
  it('flags uncited claims as warnings', () => {
    const { findings } = build();
    const f = findings.find((x) => x.code === 'uncited' && x.subjects.includes('felix-fenwick-1931'));
    expect(f?.severity).toBe('warning');
  });
  it('flags possible duplicates but not parent/child namesakes', () => {
    const { findings } = build();
    expect(findings.some((f) => f.code === 'possible-duplicate' && f.subjects.includes('otto-vane-1990'))).toBe(true);
  });
  it('flags a future date as an error, or as info once the claim is disputed', () => {
    const { m } = build();
    const c = [...m.claims.values()].find((x) => x.kind === 'birth' && x.parsed?.year !== undefined)!;
    c.parsed = { ...c.parsed!, year: 2853 };
    c.status = 'preferred';
    expect(validate(m).find((f) => f.code === 'future-date')?.severity).toBe('error');
    c.status = 'disputed';
    const f = validate(m).find((x) => x.code === 'future-date');
    expect(f?.severity).toBe('info');
    expect(f?.message).toContain('kept as recorded');
  });

  it('reports conflicts as info, not errors', () => {
    const { findings } = build();
    const conflicts = findings.filter((f) => f.code.startsWith('conflict'));
    expect(conflicts.length).toBeGreaterThan(0);
    expect(conflicts.every((f) => f.severity === 'info')).toBe(true);
  });
  it('flags parents who are too young', () => {
    const { findings } = build();
    // Elsie (1935) has father Hollis (1900): fine. Dorian (1930) and Bram (1960): 30, fine.
    // Wren (1958) as father of Cora (1962): 4 years → too young.
    expect(findings.some((f) => f.code === 'parent-too-young' && f.subjects.includes('wren-ashby-1958'))).toBe(true);
  });
});

describe('splitName', () => {
  it('takes no surname from a byname', async () => {
    const { splitName } = await import('../src/build/bundle');
    expect(splitName('Oswy the Lantern-Bearer').surname).toBeUndefined();
    expect(splitName('John of Gaunt').surname).toBeUndefined();
    expect(splitName('Simon de Montfort').surname).toBe('Montfort');
    expect(splitName('Ezra Vey').surname).toBe('Vey');
  });
});
