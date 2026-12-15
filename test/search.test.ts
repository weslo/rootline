import { describe, expect, it } from 'vitest';
import type { BundlePerson } from '../src/schema/bundle';
import { hasYear, peopleSearch } from '../src/viewer/lib/search';

let n = 0;
function person(name: string, born?: number, died?: number, more: Partial<BundlePerson> = {}): BundlePerson {
  const [given, ...rest] = name.split(' ');
  return {
    id: `p${n++}`, name, given, surname: rest.join(' '), otherNames: [], living: false, placeholder: false, tags: [],
    yearEstimated: false, paths: 1, reach: 'tree', tier: 'compiled', citationCount: 0, claimIds: [], mediaIds: [], storyIds: [],
    conflicts: 0, hasDocuments: false,
    birth: born ? { text: String(born), year: born } : undefined,
    death: died ? { text: String(died), year: died } : undefined,
    ...more,
  };
}

const people = [
  person('Agnes Tolley', 1915, 2004, { generation: 3 }),
  person('Rafe Vey', 1938, 2001, { generation: 2 }),
  person('Ezra Vey', 1881, 1949, { generation: 4 }),
  person('Silas Vey', 1910, 1975, { generation: 3 }),
  person('Lemuel Ashdown', 1723, 1790, { generation: 9 }),
  person('Edmund Ashdown', 1931, 2010, { generation: 2 }),
  person('Josiah Ashdown', 1868, 1931, { generation: 4 }),
  person('Hester Quayle', 1902, 1988, { generation: 3, birth: { text: '1902', year: 1902, place: 'Harrowmere' } }),
  person('Nora Pike', 1858, undefined, { generation: 5 }),
];
const find = peopleSearch(people);
const names = (q: string) => find(q).map((p) => p.name);

describe('search by name', () => {
  it('matches words from their start, so a short surname finds only that surname', () => {
    expect(names('vey')).toEqual(['Rafe Vey', 'Silas Vey', 'Ezra Vey']);
  });

  it('puts nearer relatives first among equal matches', () => {
    expect(names('ashdown')).toEqual(['Edmund Ashdown', 'Josiah Ashdown', 'Lemuel Ashdown']);
  });

  it('finds a place', () => {
    expect(names('harrow')).toEqual(['Hester Quayle']);
  });

  it('still finds a misspelt longer name', () => {
    expect(names('ashdwon')).toContain('Lemuel Ashdown');
  });
});

describe('search by year', () => {
  it('lists who was born or died that year first, then who was alive in it, then near years', () => {
    const got = names('1881');
    expect(got[0]).toBe('Ezra Vey');
    // alive in 1881
    expect(got.slice(1, 3).sort()).toEqual(['Josiah Ashdown', 'Nora Pike']);
    // nothing 1723 or 1931 from a digit-by-digit near miss
    expect(got).not.toContain('Lemuel Ashdown');
    expect(got).not.toContain('Edmund Ashdown');
  });

  it('narrows a year by name', () => {
    expect(names('vey 1910')).toEqual(['Silas Vey', 'Ezra Vey']);
  });

  it('knows a year query', () => {
    expect(hasYear('1881')).toBe(true);
    expect(hasYear('Vey 1881')).toBe(true);
    expect(hasYear('Vey')).toBe(false);
  });
});
