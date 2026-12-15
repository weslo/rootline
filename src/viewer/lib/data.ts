import type {
  Bundle, BundleClaim, BundleMedia, BundlePerson, BundleRelationship, BundleSource, BundleStory,
} from '../../schema/bundle';
import type { Tier } from '../../schema/records';

export interface Indexed {
  b: Bundle;
  people: Map<string, BundlePerson>;
  claims: Map<string, BundleClaim>;
  sources: Map<string, BundleSource>;
  media: Map<string, BundleMedia>;
  stories: Map<string, BundleStory>;
  rels: Map<string, BundleRelationship>;
  parentsOf: Map<string, BundleRelationship[]>;
  childrenOf: Map<string, BundleRelationship[]>;
  partnersOf: Map<string, BundleRelationship[]>;
}

export function indexBundle(b: Bundle): Indexed {
  const parentsOf = new Map<string, BundleRelationship[]>();
  const childrenOf = new Map<string, BundleRelationship[]>();
  const partnersOf = new Map<string, BundleRelationship[]>();
  const add = (m: Map<string, BundleRelationship[]>, k: string, r: BundleRelationship) => {
    if (!m.has(k)) m.set(k, []);
    m.get(k)!.push(r);
  };
  for (const r of b.relationships) {
    if (r.type === 'parent-child') {
      add(parentsOf, r.b, r);
      add(childrenOf, r.a, r);
    } else {
      add(partnersOf, r.a, r);
      add(partnersOf, r.b, r);
    }
  }
  // the preferred version first, everywhere relatives are listed: a reader takes the first Father as the answer
  for (const m of [parentsOf, childrenOf, partnersOf]) for (const rs of m.values()) rs.sort((x, y) => STATUS_RANK[x.status] - STATUS_RANK[y.status]);
  return {
    b,
    people: new Map(b.people.map((p) => [p.id, p])),
    claims: new Map(b.claims.map((c) => [c.id, c])),
    sources: new Map(b.sources.map((s) => [s.id, s])),
    media: new Map(b.media.map((m) => [m.id, m])),
    stories: new Map(b.stories.map((s) => [s.id, s])),
    rels: new Map(b.relationships.map((r) => [r.id, r])),
    parentsOf, childrenOf, partnersOf,
  };
}

const STATUS_RANK: Record<BundleRelationship['status'], number> = { preferred: 0, alternate: 1, disputed: 2 };

/** Where the reading panel opens: at the side on wide screens, and on short ones (a phone on its
 *  side, a desktop zoomed in) where a bottom sheet would leave only a strip of tree; otherwise as
 *  a bottom sheet. The same test as base.css; use it wherever the panel's shape matters. */
export const SIDE_PANEL_QUERY = '(min-width: 901px), (max-height: 500px)';
export const sidePanel = () => typeof window !== 'undefined' && window.matchMedia(SIDE_PANEL_QUERY).matches;

/** Surest first. */
export const TIER_RANK: Record<Tier, number> = { documented: 0, published: 1, compiled: 2, tradition: 3, legend: 4 };

const plain = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();

/** The line on a page that a citation points at: the one holding its quote, else the one that
 *  names the person being read about (their own line rather than a "married" one). */
export function citedRegion(m: BundleMedia, cit: { quote?: string }, person?: BundlePerson): string | undefined {
  const q = cit.quote ? plain(cit.quote) : '';
  if (q) {
    const hit = m.regions.find((r) => r.text && plain(r.text) && (plain(r.text).includes(q) || q.includes(plain(r.text))));
    if (hit) return hit.label;
  }
  if (!person) return undefined;
  const full = plain(person.name);
  const parts = [person.given, person.surname].filter((w): w is string => !!w).map(plain);
  const names = (r: BundleMedia['regions'][number]) => {
    const t = ` ${plain(`${r.label} ${r.text ?? ''}`)} `;
    return t.includes(` ${full} `) || (parts.length === 2 && parts.every((w) => t.includes(` ${w} `)));
  };
  const hits = m.regions.filter(names);
  return (hits.find((r) => !/married/i.test(r.label)) ?? hits[0])?.label;
}

export const TIER_LABEL: Record<Tier, string> = {
  documented: 'Documented',
  published: 'Published',
  compiled: 'Compiled',
  tradition: 'Tradition',
  legend: 'Legend',
};

export const TIER_HELP: Record<Tier, string> = {
  documented: 'From an original record, such as a birth, marriage or death record',
  published: 'From a published genealogy, a journal, or an approved society application',
  compiled: 'From a family tree or summary that cites no original record',
  tradition: 'Handed down in the family',
  legend: 'A story, not evidence',
};

/** "12 Mar 1746/47 – 3 Jan 1809". "born 1996" is kept for the living; someone who has
 *  died but has no recorded death reads "born c. 1858, death not recorded". */
export function lifeSpan(p: BundlePerson): string {
  const b = p.birth?.text;
  const d = p.death?.text;
  if (p.living) return b ? `born ${b}` : '';
  if (b && d) return `${b} – ${d}`;
  if (b) return `born ${b}, death not recorded`;
  if (d) return `died ${d}`;
  return '';
}

/** years only, for name plates and search results: "c. 1720 – 1790", "c. 1858 – ?" */
export function shortSpan(p: BundlePerson): string {
  const by = p.birth?.year;
  const dy = p.death?.year;
  // an estimate, or a recorded "about": the same "c." the panel shows
  const est = p.birth?.estimated || /^(c\.|about)\s/i.test(p.birth?.text ?? '') ? 'c. ' : '';
  if (p.living) return by ? `born ${by}` : '';
  if (by && dy) return `${est}${by} – ${dy}`;
  if (by) return `${est}${by} – ?`;
  if (dy) return `died ${dy}`;
  return '';
}

export const KIND_LABEL: Record<string, string> = {
  birth: 'Born', death: 'Died', marriage: 'Married', burial: 'Buried', residence: 'Lived', name: 'Name',
  occupation: 'Work', office: 'Office', military: 'Served', immigration: 'Arrived',
  parentage: 'Parents', other: 'Note',
};
