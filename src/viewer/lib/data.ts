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

export const TIER_LABEL: Record<Tier, string> = {
  documented: 'Documented',
  published: 'Published',
  compiled: 'Compiled',
  tradition: 'Tradition',
  legend: 'Legend',
};

export const TIER_HELP: Record<Tier, string> = {
  documented: 'Backed by an original or vital record',
  published: 'From a published genealogy, a peer-reviewed journal or a society-approved application',
  compiled: 'From a compiled tree or summary, without a primary citation',
  tradition: 'Family tradition',
  legend: 'Legend: a story, not evidence',
};

export function lifeSpan(p: BundlePerson): string {
  const b = p.birth?.text;
  const d = p.death?.text;
  if (p.living) return b ? `b. ${b}` : '';
  if (b && d) return `${b} – ${d}`;
  if (b) return `b. ${b}`;
  if (d) return `d. ${d}`;
  return '';
}

export function shortSpan(p: BundlePerson): string {
  const by = p.birth?.year;
  const dy = p.death?.year;
  const est = p.birth?.estimated ? '~' : '';
  if (p.living) return by ? `b. ${by}` : '';
  if (by && dy) return `${est}${by}–${dy}`;
  if (by) return `${est}${by}–`;
  if (dy) return `–${dy}`;
  return '';
}

export const KIND_LABEL: Record<string, string> = {
  birth: 'Born', death: 'Died', marriage: 'Married', burial: 'Buried', residence: 'Lived', name: 'Name',
  occupation: 'Occupation', office: 'Office', military: 'Military service', immigration: 'Arrived',
  parentage: 'Parents', other: 'Note',
};
