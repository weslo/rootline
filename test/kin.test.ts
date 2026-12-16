import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { loadConfig } from '../src/build/config-load';
import { makeBundle } from '../src/build/bundle';
import { modelFor } from '../src/build/pipeline';
import { computeLayout, DEFAULT_LAYOUT, linesFrom } from '../src/viewer/layout/layout';
import { indexBundle } from '../src/viewer/lib/data';
import { bloodWord, hops, kinship } from '../src/viewer/lib/kin';

async function demo(showAlternates = false) {
  const lc = await loadConfig(path.join(__dirname, '../examples/demo-family'));
  const { model, findings } = modelFor(lc);
  const b = makeBundle(model, lc.config, { audience: 'family', target: 'static', findings, mediaOut: new Map(), now: new Date('2026-12-14') });
  const L = computeLayout(b, { ...DEFAULT_LAYOUT, showAlternates });
  const data = indexBundle(b);
  return { b, L, data, kin: (a: string, z: string) => kinship(linesFrom(L, a)(z), data) };
}

describe('kinship', () => {
  it.each([
    [1, 0, 'M', 'father'],
    [2, 0, 'F', 'grandmother'],
    [3, 0, 'M', 'great-grandfather'],
    [5, 0, 'F', '3rd great-grandmother'],
    [0, 1, 'F', 'daughter'],
    [0, 4, 'M', '2nd great-grandson'],
    [1, 1, 'F', 'sister'],
    [2, 1, 'F', 'aunt'],
    [4, 1, 'M', '2nd great-uncle'],
    [1, 3, 'M', 'great-nephew'],
    [2, 2, undefined, '1st cousin'],
    [3, 2, undefined, '1st cousin once removed'],
    [3, 5, undefined, '2nd cousin twice removed'],
    [1, 0, undefined, 'parent'],
  ])('up %i, down %i (%s) → %s', (up, down, sex, word) => expect(bloodWord(up, down, sex)).toBe(word));

  it('reads a marriage where a line goes down to a child and up to their other parent', () => {
    const line = { ids: ['a', 'c', 'b', 'p'], back: [false, true, true], ghost: [false, false, false] };
    expect(hops(line)).toEqual([
      { kind: 'marriage', from: 'a', to: 'b' },
      { kind: 'blood', up: 1, down: 0, to: 'p' },
    ]);
  });

  it('names ties from the person open, not from the first person', async () => {
    const { kin } = await demo();
    expect(kin('juniper-ashdown-1996', 'edmund-ashdown-1931')).toBe("Juniper's grandfather");
    expect(kin('edmund-ashdown-1931', 'juniper-ashdown-1996')).toBe("Edmund's granddaughter");
    expect(kin('tobias-ashdown-1964', 'marisol-vey-1967')).toBe("Tobias's wife");
    expect(kin('tobias-ashdown-1964', 'rafe-vey-1938')).toBe("Tobias's father-in-law");
    expect(kin('edmund-ashdown-1931', 'rafe-vey-1938')).toBe("Edmund's daughter-in-law's father");
    expect(kin('juniper-ashdown-1996', 'juniper-ashdown-1996')).toBe('');
  });

  it('says "relative by marriage" when a chain of in-laws gets long', async () => {
    const { kin } = await demo(true);
    // 7th great-grandson's wife's 2nd great-grandfather
    expect(kin('obadiah-ashdown-1690', 'hiram-vey-1850')).toMatch(/relative by marriage$/);
  });

  it('says "possibly" when the line runs through other possible parents', async () => {
    const { b, L, kin } = await demo(true);
    const ghost = L.links.find((l) => l.ghost)!;
    expect(ghost).toBeDefined();
    expect(kin(b.meta.rootId, ghost.parent)).toMatch(/^Possibly /);
  });
});
