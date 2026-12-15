/**
 * Id scheme.
 *  - Canonical ids: lowercase slugs ([a-z0-9-]), minted once, never changed.
 *    They double as viewer deep links (#obadiah-ashdown-1690).
 *  - Import keys: "<importer>:<local id>", e.g. "chart:26" or "ged:@I123@".
 *    Unstable across re-exports, so matches.yaml maps them to canonical ids.
 */

export const RESERVED_HASHES = ['settings', 'sidebar', 'customize', 'upgrade', 'downloads', 'intro', 'about', 'search'];

export function isImportKey(id: string): boolean {
  return id.includes(':');
}

export function isValidCanonicalId(id: string): boolean {
  return /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(id) && !isReservedHash(id);
}

export function isReservedHash(id: string): boolean {
  return RESERVED_HASHES.includes(id) || id.startsWith('comment-');
}

export function slugify(s: string, maxWords = 6): string {
  const base = s
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[‘’'`]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return base.split('-').filter(Boolean).slice(0, maxWords).join('-');
}

const TITLE_WORDS = /\b(capt|captain|rev|reverend|dr|sir|lt|lieut|col|esq|knight|hon|mr|ms)\b\.?/gi;

/** Slug stem for a person name: text before the first comma, quotes/parens removed, titles dropped. */
export function nameStem(name: string): string {
  let s = name.split(',')[0] ?? name;
  s = s.replace(/\([^)]*\)/g, ' ').replace(/["“”]/g, ' ').replace(/\?/g, ' ');
  s = s.replace(TITLE_WORDS, ' ');
  const slug = slugify(s, 5);
  return slug || 'person';
}

export function mintPersonId(name: string, year: number | undefined, taken: Set<string>, fallback?: string): string {
  let stem = nameStem(name);
  if (stem === 'unknown' || stem === 'person') stem = fallback ? `${stem}-${slugify(fallback)}` : stem;
  let id = year !== undefined && Number.isFinite(year) ? `${stem}-${Math.round(year)}` : stem;
  if (isReservedHash(id)) id = `${id}-person`;
  let n = 2;
  let candidate = id;
  while (taken.has(candidate)) candidate = `${id}-${n++}`;
  taken.add(candidate);
  return candidate;
}

export function parentChildRelId(parent: string, child: string): string {
  return `pc:${parent}>${child}`;
}

export function partnerRelId(a: string, b: string): string {
  const [x, y] = [a, b].sort();
  return `pt:${x}+${y}`;
}

/** Placeholder names ("unknown", "Mrs. Thomas Browne", "Unknown Grome"): not real given names. */
export function looksLikePlaceholder(name: string): boolean {
  const n = name.trim();
  if (!n) return true;
  if (/^(unknown|unk\.?|n\.?n\.?|\?+|–|-)$/i.test(n)) return true;
  if (/^unknown\b/i.test(n)) return true;
  if (/^mrs\.?(\s|$)/i.test(n)) return true;
  return false;
}

/** Union-find over keys, for "(also #N)" / sameAs groups. */
export class UnionFind {
  private parent = new Map<string, string>();
  find(x: string): string {
    if (!this.parent.has(x)) this.parent.set(x, x);
    let p = this.parent.get(x)!;
    if (p !== x) {
      p = this.find(p);
      this.parent.set(x, p);
    }
    return p;
  }
  union(a: string, b: string) {
    const ra = this.find(a);
    const rb = this.find(b);
    if (ra !== rb) this.parent.set(rb, ra);
  }
}
