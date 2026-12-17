/**
 * Genealogical dates. The original string is always kept; parsing only adds
 * structure. Supports exact, about, before, after, between, year-only and
 * month-year dates, plus Old Style dual dating ("1746/47", "1599/00", "1742/3").
 */

export type DatePart = { y: number; m?: number; d?: number };

export type DateQualifier =
  | 'exact'
  | 'month-year'
  | 'year'
  | 'about'
  | 'before'
  | 'after'
  | 'between'
  | 'unknown';

export interface GenDate {
  original: string;
  qualifier: DateQualifier;
  /** precision of `start` (independent of about/before/after) */
  precision?: 'day' | 'month' | 'year';
  start?: DatePart;
  end?: DatePart;
  /** the dual-dated year as written, e.g. "1746/47" */
  dual?: string;
  /** Old Style year (first half of a dual date) */
  osYear?: number;
  /** New Style year used for all arithmetic */
  year?: number;
  /** decimal year for sorting */
  sortKey?: number;
  parseError?: string;
}

const MONTHS: Record<string, number> = {
  jan: 1, january: 1, feb: 2, february: 2, mar: 3, march: 3, apr: 4, april: 4,
  may: 5, jun: 6, june: 6, jul: 7, july: 7, aug: 8, august: 8, sep: 9, sept: 9,
  september: 9, oct: 10, october: 10, nov: 11, november: 11, dec: 12, december: 12,
};

const MONTH_ABBR = ['', 'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

const QUALIFIER_PREFIXES: Array<[RegExp, DateQualifier]> = [
  [/^(abt\.?|about|c\.|ca\.?|circa|est\.?|~)\s*/i, 'about'],
  [/^(bef\.?|before)\s*/i, 'before'],
  [/^(aft\.?|after)\s*/i, 'after'],
];

/** "1746/47" → 1747; "1599/00" → 1600; "1742/3" → 1743. Returns null if not y+1. */
export function expandDualYear(first: number, suffix: string): number | null {
  const k = suffix.length;
  const base = 10 ** k;
  let candidate = Math.floor(first / base) * base + Number(suffix);
  if (candidate <= first) candidate += base;
  return candidate === first + 1 ? candidate : null;
}

interface YearToken { year: number; osYear?: number; dual?: string; error?: string }

function parseYearToken(tok: string): YearToken | null {
  const m = /^(\d{1,4})(?:\/(\d{1,2}))?$/.exec(tok);
  if (!m) return null;
  const first = Number(m[1]);
  if (!m[2]) return { year: first };
  const ns = expandDualYear(first, m[2]);
  if (ns === null) {
    return { year: first, osYear: first, dual: tok, error: `dual date "${tok}" does not describe consecutive years` };
  }
  return { year: ns, osYear: first, dual: tok };
}

/** Parse a single (non-range) date expression without qualifier. */
function parseSimple(s: string): { part: DatePart; precision: 'day' | 'month' | 'year'; yt: YearToken } | { error: string } {
  const t = s.trim().replace(/\s+/g, ' ').replace(/,/g, ', ').replace(/\s+,/g, ',').replace(/\s+/g, ' ');
  // allow "22Feb 1893"
  const norm = t.replace(/^(\d{1,2})([A-Za-z])/, '$1 $2');
  let m: RegExpExecArray | null;

  // 20 Jan 1658 | 22 Jan 1742/3
  if ((m = /^(\d{1,2}) ([A-Za-z]+)\.? (\d{1,4}(?:\/\d{1,2})?)$/.exec(norm))) {
    const mon = MONTHS[m[2].toLowerCase()];
    const yt = parseYearToken(m[3]);
    if (!mon || !yt) return { error: `unrecognised date "${s}"` };
    return { part: { y: yt.year, m: mon, d: Number(m[1]) }, precision: 'day', yt };
  }
  // Dec 17, 1951 | Mar. 12 1670
  if ((m = /^([A-Za-z]+)\.? (\d{1,2}),? (\d{1,4}(?:\/\d{1,2})?)$/.exec(norm))) {
    const mon = MONTHS[m[1].toLowerCase()];
    const yt = parseYearToken(m[3]);
    if (!mon || !yt) return { error: `unrecognised date "${s}"` };
    return { part: { y: yt.year, m: mon, d: Number(m[2]) }, precision: 'day', yt };
  }
  // Apr 1629
  if ((m = /^([A-Za-z]+)\.?,? (\d{1,4}(?:\/\d{1,2})?)$/.exec(norm))) {
    const mon = MONTHS[m[1].toLowerCase()];
    const yt = parseYearToken(m[2]);
    if (!mon || !yt) return { error: `unrecognised date "${s}"` };
    return { part: { y: yt.year, m: mon }, precision: 'month', yt };
  }
  // 1746/47 | 1994
  if ((m = /^(\d{1,4}(?:\/\d{1,2})?)$/.exec(norm))) {
    const yt = parseYearToken(m[1])!;
    return { part: { y: yt.year }, precision: 'year', yt };
  }
  return { error: `unrecognised date "${s}"` };
}

function sortKeyOf(p: DatePart): number {
  return p.y + ((p.m ?? 7) - 1) / 12 + ((p.d ?? 15) - 1) / 365;
}

export function parseGenDate(input: string | null | undefined): GenDate | undefined {
  if (input === null || input === undefined) return undefined;
  const original = String(input);
  let s = original.trim();
  if (!s) return undefined;

  // between X and Y / bet. X and Y / X-Y
  const m = /^(?:bet\.?|between)\s+(.+?)\s+(?:and|&|-|–)\s+(.+)$/i.exec(s);
  if (m) {
    const a = parseSimple(m[1]);
    const b = parseSimple(m[2]);
    if ('error' in a || 'error' in b) {
      return { original, qualifier: 'unknown', parseError: ('error' in a ? a.error : (b as { error: string }).error) };
    }
    return {
      original,
      qualifier: 'between',
      precision: a.precision,
      start: a.part,
      end: b.part,
      year: Math.round((a.part.y + b.part.y) / 2),
      sortKey: (sortKeyOf(a.part) + sortKeyOf(b.part)) / 2,
      dual: a.yt.dual ?? b.yt.dual,
      parseError: a.yt.error ?? b.yt.error,
    };
  }

  let qualifier: DateQualifier | undefined;
  for (const [re, q] of QUALIFIER_PREFIXES) {
    if (re.test(s)) {
      qualifier = q;
      s = s.replace(re, '');
      break;
    }
  }

  const r = parseSimple(s);
  if ('error' in r) return { original, qualifier: 'unknown', parseError: r.error };
  const precisionQualifier: DateQualifier = r.precision === 'day' ? 'exact' : r.precision === 'month' ? 'month-year' : 'year';
  return {
    original,
    qualifier: qualifier ?? precisionQualifier,
    precision: r.precision,
    start: r.part,
    dual: r.yt.dual,
    osYear: r.yt.osYear,
    year: r.part.y,
    sortKey: sortKeyOf(r.part),
    parseError: r.yt.error,
  };
}

/** Human display, keeping dual dating: "c. 1761/62", "22 Jan 1742/43", "bef. 1700". */
export function formatGenDate(d: GenDate | undefined, opts: { yearOnly?: boolean } = {}): string {
  if (!d) return '';
  if (d.qualifier === 'unknown' || !d.start) return d.original;
  const yearStr = (p: DatePart, dual?: string) => (dual && p === d.start ? dual : String(p.y));
  const fmt = (p: DatePart, dual?: string) => {
    if (opts.yearOnly || !p.m) return yearStr(p, dual);
    if (!p.d) return `${MONTH_ABBR[p.m]} ${yearStr(p, dual)}`;
    return `${p.d} ${MONTH_ABBR[p.m]} ${yearStr(p, dual)}`;
  };
  const main = fmt(d.start, d.dual);
  switch (d.qualifier) {
    case 'about': return `c. ${main}`;
    case 'before': return `bef. ${main}`;
    case 'after': return `aft. ${main}`;
    case 'between': return `${main}–${d.end ? fmt(d.end) : '?'}`;
    default: return main;
  }
}

export function yearOf(d: GenDate | undefined): number | undefined {
  return d?.year;
}
