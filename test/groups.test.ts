import { describe, expect, it } from 'vitest';
import { familyWords, GROUP_FACE_R, GROUP_REACH, GROUP_STEP, groupLevels as levelsOf, levelAt } from '../src/viewer/scene/groups';

type P = { id: string; x: number; y: number; eraIndex: number };
// the levels from kTop out to kMin, grouping widely from the first (faces at their smallest)
const groupLevels = (pts: P[], kTop: number, kMin: number, keep?: Set<string>) =>
  levelsOf(pts, { kTop, kReach: kTop, kMin, faceR: () => GROUP_FACE_R, keep });

const row = (n: number, gap: number, eraIndex = 0, y = 0) => Array.from({ length: n }, (_, i) => ({ id: `p${eraIndex}-${i}`, x: i * gap, y, eraIndex }));

describe('groupLevels', () => {
  it('leaves people apart who are further apart than the reach', () => {
    const [first] = groupLevels(row(4, 100), 1, 1);
    // 100 layout units at k 1 is 100px, past GROUP_REACH
    expect(first.groups).toHaveLength(0);
  });

  it('gathers people who would overlap, at the middle of them', () => {
    const [first] = groupLevels(row(2, GROUP_REACH - 4), 1, 1);
    expect(first.groups).toHaveLength(1);
    expect(first.groups[0].members).toEqual(['p0-0', 'p0-1']);
    expect(first.groups[0].x).toBeCloseTo((GROUP_REACH - 4) / 2);
  });

  it('keeps to one era, crossing only where faces would still overlap', () => {
    // 28px apart: close enough to gather within an era, not so close that faces crowd
    expect(groupLevels([...row(1, 10, 0, 0), ...row(1, 10, 1, 28)], 1, 1)[0].groups).toHaveLength(0);
    expect(groupLevels([{ id: 'a', x: 0, y: 0, eraIndex: 0 }, { id: 'b', x: 0, y: 28, eraIndex: 0 }], 1, 1)[0].groups).toHaveLength(1);
    // 10px apart in two thin layers: the faces would overlap, so they gather, across the line
    const [thin] = groupLevels([...row(1, 10, 0, 0), ...row(1, 10, 1, 10)], 1, 1);
    expect(thin.groups).toHaveLength(1);
    expect(thin.groups[0].eras).toEqual([0, 1]);
  });

  it('never gathers the people it is told to keep', () => {
    const [first] = groupLevels(row(3, 5), 1, 1, new Set(['p0-1']));
    expect(first.of.has('p0-1')).toBe(false);
    expect(first.groups[0].members).toEqual(['p0-0', 'p0-2']);
  });

  it('nests: each level further out holds whole groups of the one before', () => {
    const levels = groupLevels(row(40, 12), 1, 1 / GROUP_STEP ** 4);
    expect(levels.length).toBeGreaterThanOrEqual(5);
    for (let i = 1; i < levels.length; i++) {
      for (const g of levels[i - 1].groups) {
        const outer = new Set(g.members.map((m) => levels[i].of.get(m)));
        expect(outer.size).toBe(1);
      }
      expect(levels[i].groups.length).toBeLessThanOrEqual(levels[i - 1].groups.length);
    }
  });

  it('picks the level in force at a zoom: the next one further out', () => {
    const levels = groupLevels(row(10, 10), 1, 0.5);
    expect(levelAt(levels, 2)).toBeUndefined();
    expect(levelAt(levels, 1)?.k).toBe(1);
    // between the second level and the third, the third is in force: nothing drawn can overlap
    expect(levelAt(levels, 0.95 / GROUP_STEP)?.k).toBeCloseTo(1 / GROUP_STEP ** 2);
  });

  it('before faces are at their smallest, gathers only what would overlap', () => {
    const pts = [{ id: 'a', x: 0, y: 0, eraIndex: 0 }, { id: 'b', x: 30, y: 0, eraIndex: 0 }, { id: 'c', x: 200, y: 0, eraIndex: 0 }, { id: 'd', x: 212, y: 0, eraIndex: 0 }];
    // at k 1 with 10px faces: a and b are 30px apart (clear), c and d 12px (overlapping)
    const [first] = levelsOf(pts, { kTop: 1, kReach: 0.1, kMin: 1, faceR: () => 10 });
    expect(first.groups.map((g) => g.members)).toEqual([['c', 'd']]);
  });
});

describe('familyWords', () => {
  it('names the families, the commonest first', () => {
    expect(familyWords(['Vey'])).toBe('the Vey family');
    expect(familyWords(['Pike', 'Vey', 'Vey'])).toBe('the Vey and Pike families');
    expect(familyWords(['Vey', 'Pike', 'Ash'])).toBe('the Ash, Pike and Vey families');
    expect(familyWords(['Vey', 'Vey', 'Pike', 'Ash', 'Quayle'])).toBe('the Vey, Ash and 2 other families');
    expect(familyWords(['', ''])).toBe('');
  });
});
