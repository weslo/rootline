import { describe, expect, it } from 'vitest';
import { expandDualYear, formatGenDate, parseGenDate } from '../src/schema/gendate';

describe('expandDualYear', () => {
  it.each([
    [1746, '47', 1747],
    [1599, '00', 1600],
    [1742, '3', 1743],
    [858, '59', 859],
    [1750, '51', 1751],
    [1699, '00', 1700],
    [1609, '0', 1610],
  ])('%i/%s → %i', (y, s, expected) => expect(expandDualYear(y, s)).toBe(expected));

  it('rejects non-consecutive dual years', () => {
    expect(expandDualYear(1746, '49')).toBeNull();
  });
});

describe('parseGenDate', () => {
  const cases: Array<[string, Partial<ReturnType<typeof parseGenDate>>]> = [
    ['1994', { qualifier: 'year', year: 1994 }],
    ['1746/47', { qualifier: 'year', year: 1747, osYear: 1746, dual: '1746/47' }],
    ['1599/00', { qualifier: 'year', year: 1600, osYear: 1599 }],
    ['20 Jan 1658', { qualifier: 'exact', year: 1658, start: { y: 1658, m: 1, d: 20 } }],
    ['22 Jan 1742/3', { qualifier: 'exact', year: 1743, osYear: 1742, start: { y: 1743, m: 1, d: 22 } }],
    ['C. 1677', { qualifier: 'about', year: 1677 }],
    ['C. 1761/2', { qualifier: 'about', year: 1762, osYear: 1761 }],
    ['Aft. 31 Mar 1751', { qualifier: 'after', year: 1751, start: { y: 1751, m: 3, d: 31 } }],
    ['Aft. 1751', { qualifier: 'after', year: 1751 }],
    ['Abt 1620', { qualifier: 'about', year: 1620 }],
    ['Dec 17, 1951', { qualifier: 'exact', start: { y: 1951, m: 12, d: 17 } }],
    ['June 10, 1946', { qualifier: 'exact', start: { y: 1946, m: 6, d: 10 } }],
    ['Apr 1629', { qualifier: 'month-year', start: { y: 1629, m: 4 } }],
    ['22Feb 1893', { qualifier: 'exact', start: { y: 1893, m: 2, d: 22 } }],
    ['bef. 1700', { qualifier: 'before', year: 1700 }],
    ['between 1600 and 1610', { qualifier: 'between', start: { y: 1600 }, end: { y: 1610 } }],
    ['Nov 26, 2853', { qualifier: 'exact', year: 2853 }],
    ['858/59', { year: 859, osYear: 858 }],
  ];
  it.each(cases)('%s', (input, expected) => {
    const d = parseGenDate(input)!;
    expect(d.original).toBe(input);
    expect(d.parseError).toBeUndefined();
    expect(d).toMatchObject(expected as object);
  });

  it('keeps the original and reports bad dual dates', () => {
    const d = parseGenDate('1746/49')!;
    expect(d.original).toBe('1746/49');
    expect(d.parseError).toMatch(/consecutive/);
  });

  it('reports unreadable dates without throwing', () => {
    const d = parseGenDate('the spring after the flood')!;
    expect(d.qualifier).toBe('unknown');
    expect(d.parseError).toBeTruthy();
  });

  it('sorts Old Style dates in New Style', () => {
    expect(parseGenDate('1599/00')!.sortKey!).toBeGreaterThan(parseGenDate('1599')!.sortKey!);
  });

  it('formats with dual dating preserved', () => {
    expect(formatGenDate(parseGenDate('C. 1761/2'))).toBe('c. 1761/2');
    expect(formatGenDate(parseGenDate('22 Jan 1742/3'))).toBe('22 Jan 1742/3');
    expect(formatGenDate(parseGenDate('Dec 17, 1951'))).toBe('17 Dec 1951');
    expect(formatGenDate(parseGenDate('Dec 17, 1951'), { yearOnly: true })).toBe('1951');
  });
});
