import Fuse from 'fuse.js';
import type { BundlePerson } from '../../schema/bundle';

/** lower case, accents off: "Ödön" finds "odon" */
const fold = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const wordsOf = (s: string) => fold(s).split(/[^\p{L}\p{N}']+/u).filter(Boolean);
/** a query word of three or four digits is a year */
const YEAR = /^\d{3,4}$/;
/** how far from a searched year a life may start or end and still be listed */
const NEAR = 25;
/** a life with no recorded end is taken to run this long */
const SPAN = 90;

/**
 * Find people by name, other names, place or year.
 *
 * Words are matched from their start ("vey" finds Vey, never Tolley): a name first,
 * then other names, then places, then (for words of three letters or more) anywhere
 * inside a word. Misspellings are tried last, and only for queries of five letters or
 * more, where a near miss is likely to be meant. Within each rank, nearer relatives
 * come first.
 *
 * A year ("1881") lists who was born or died that year first, then who was alive in
 * it, then lives that start or end within 25 years of it, nearest first; with a name
 * ("vey 1881") only among the people the name finds.
 */
export function peopleSearch(people: BundlePerson[]) {
  const rows = people.map((p) => ({
    p,
    name: wordsOf(p.name),
    other: wordsOf(p.otherNames.join(' ')),
    places: wordsOf([p.birth?.place, p.death?.place].filter(Boolean).join(' ')),
    text: fold([p.name, ...p.otherNames, p.birth?.place, p.death?.place].filter(Boolean).join(' ')),
    // for the fuzzy pass
    fName: p.name,
    fOther: p.otherNames.join(' '),
    fPlaces: [p.birth?.place, p.death?.place].filter(Boolean).join(' '),
  }));
  const fuse = new Fuse(rows, { keys: [{ name: 'fName', weight: 3 }, 'fOther', 'fPlaces'], threshold: 0.3, ignoreLocation: true });
  const nearFirst = (a: BundlePerson, b: BundlePerson) =>
    (a.generation ?? Infinity) - (b.generation ?? Infinity) || a.name.localeCompare(b.name);

  const byText = (q: string): BundlePerson[] => {
    const toks = wordsOf(q);
    if (!toks.length) return [];
    const starts = (ws: string[]) => toks.every((t) => ws.some((w) => w.startsWith(t)));
    const rank = (r: (typeof rows)[number]) => {
      if (starts(r.name)) return 0;
      if (starts([...r.name, ...r.other])) return 1;
      if (starts([...r.name, ...r.other, ...r.places])) return 2;
      if (toks.every((t) => t.length >= 3 && r.text.includes(t))) return 3;
      return -1;
    };
    const hits = rows
      .map((r) => ({ p: r.p, k: rank(r) }))
      .filter((h) => h.k >= 0)
      .sort((a, b) => a.k - b.k || nearFirst(a.p, b.p))
      .map((h) => h.p);
    if (toks.join('').length < 5) return hits;
    const seen = new Set(hits.map((p) => p.id));
    return [...hits, ...fuse.search(q).map((f) => f.item.p).filter((p) => !seen.has(p.id))];
  };

  return (query: string): BundlePerson[] => {
    const toks = query.trim().split(/\s+/).filter(Boolean);
    const year = toks.find((t) => YEAR.test(t));
    const rest = toks.filter((t) => !YEAR.test(t)).join(' ');
    if (!year) return byText(rest);
    const y = Number(year);
    const pool = rest ? byText(rest) : [...people].sort(nearFirst);
    const order = new Map(pool.map((p, i) => [p.id, i]));
    const score = (p: BundlePerson) => {
      const b = p.birth?.year;
      const d = p.death?.year;
      if (b === y || d === y) return 0;
      const end = d ?? (p.living ? Infinity : b !== undefined ? b + SPAN : undefined);
      if (b !== undefined && end !== undefined && b <= y && y <= end) return 1 + Math.abs(y - b) / 1e4;
      const gap = Math.min(...[b, d].filter((v): v is number => v !== undefined).map((v) => Math.abs(v - y)));
      return gap <= NEAR ? 2 + gap / 100 : Infinity;
    };
    return pool
      .map((p) => ({ p, s: score(p) }))
      .filter((x) => x.s < Infinity)
      .sort((a, b) => a.s - b.s || order.get(a.p.id)! - order.get(b.p.id)!)
      .map((x) => x.p);
  };
}

/** a query that searches by year */
export const hasYear = (query: string) => query.trim().split(/\s+/).some((t) => YEAR.test(t));

/**
 * Why someone turned up for a query, in a few plain words, when their name alone
 * doesn't say it: "born in Harrowmere", "also written Vey", "born 1881", "alive in
 * 1881". Undefined when the name explains the match.
 */
export function matchReason(p: BundlePerson, query: string): string | undefined {
  const toks = query.trim().split(/\s+/).filter(Boolean);
  const year = toks.find((t) => YEAR.test(t));
  const why: string[] = [];
  // words the name doesn't account for: an other name, a place, or a near miss of one
  const name = wordsOf(p.name);
  const left = wordsOf(toks.filter((t) => !YEAR.test(t)).join(' ')).filter((t) => !name.some((w) => w.startsWith(t)));
  if (left.length) {
    const has = (s: string) => {
      const ws = wordsOf(s);
      return left.some((t) => ws.some((w) => w.startsWith(t)) || (t.length >= 3 && fold(s).includes(t)));
    };
    // the part of a place ("Harrowmere" of "Harrowmere, Ardane") that matched
    const part = (place: string) => place.split(/\s*,\s*/).find(has) ?? place;
    const other = p.otherNames.find(has);
    if (other) why.push(`also written ${other}`);
    else if (p.birth?.place && has(p.birth.place)) why.push(`born in ${part(p.birth.place)}`);
    else if (p.death?.place && has(p.death.place)) why.push(`died in ${part(p.death.place)}`);
  }
  if (year) {
    const y = Number(year);
    const b = p.birth?.year;
    const d = p.death?.year;
    const end = d ?? (p.living ? Infinity : b !== undefined ? b + SPAN : undefined);
    if (b === y) why.push(`born ${y}`);
    else if (d === y) why.push(`died ${y}`);
    else if (b !== undefined && end !== undefined && b <= y && y <= end) why.push(`alive in ${y}`);
    else {
      // near the year: whichever end of the life is nearer it
      const near = [b !== undefined ? ([`born ${b}`, Math.abs(b - y)] as const) : null, d !== undefined ? ([`died ${d}`, Math.abs(d - y)] as const) : null]
        .filter((x) => x !== null)
        .sort((x, z) => x[1] - z[1])[0];
      if (near) why.push(near[0]);
    }
  }
  return why.length ? why.join(', ') : undefined;
}
