/**
 * Resolve a merged Dataset into a Model:
 *  - every claim gets a tier and a status (preferred / alternate / disputed)
 *  - singular facts (birth, death, burial, marriage) pick one preferred claim
 *  - each child's father and mother slots pick one preferred parent
 *  - derived: estimated birth years, generations, pedigree-collapse path
 *    counts, reach (tree / alternate-only / detached), relationship labels,
 *    living status
 * Nothing is "fixed": disagreements become conflicts for the report.
 */
import { formatGenDate, type GenDate, parseGenDate } from '../schema/gendate';
import {
  type Claim, type ClaimStatus, type Dataset, type Person, type Relationship, type Source, type Tier,
  tierRank, TIERS,
} from '../schema/records';

export interface ResolvedClaim extends Claim {
  tier: Tier;
  status: ClaimStatus;
  parsed?: GenDate;
}

export interface ResolvedRel extends Relationship {
  status: ClaimStatus;
  tier: Tier;
  claimIds: string[];
}

export interface Conflict {
  kind: 'fact' | 'parentage';
  /** person id (fact/parentage child) or partner rel id (marriage) */
  subject: string;
  claimKind: string;
  preferred: string[]; // claim ids or rel ids
  others: string[];
  summary: string;
}

export interface Estimate {
  year: number;
  estimated: boolean;
  lo: number;
  hi: number;
  infeasible?: boolean;
}

export interface Derived {
  generation?: number;
  paths: number;
  reach: 'tree' | 'alternate' | 'detached';
  relation?: string;
  relationNote?: string;
  viaAlternateOf?: string;
  tier: Tier;
  living: boolean;
  livingReason: 'explicit' | 'rule' | 'unknown-dates' | 'dead';
  otherGenerations: number[];
}

export interface Model {
  ds: Dataset;
  rootId: string;
  today: Date;
  livingYears: number;
  claims: Map<string, ResolvedClaim>;
  claimsBySubject: Map<string, ResolvedClaim[]>;
  rels: Map<string, ResolvedRel>;
  parentRels: Map<string, ResolvedRel[]>; // child → rels (a = parent)
  childRels: Map<string, ResolvedRel[]>; // parent → rels (b = child)
  partnerRels: Map<string, ResolvedRel[]>;
  preferred: Map<string, { birth?: ResolvedClaim; death?: ResolvedClaim; burial?: ResolvedClaim }>;
  estimates: Map<string, Estimate>;
  derived: Map<string, Derived>;
  conflicts: Conflict[];
}

export const SINGULAR_KINDS = new Set(['birth', 'death', 'burial', 'marriage']);

export function sourceTier(s: Source | undefined): Tier {
  if (!s) return 'compiled';
  if (s.tier) return s.tier;
  switch (s.kind) {
    case 'original-record':
    case 'vital-record':
      return 'documented';
    case 'published-genealogy':
    case 'journal':
      return 'published';
    case 'lineage-application':
      return s.status === 'approved' ? 'published' : 'compiled';
    case 'compiled-tree':
    case 'family-summary':
      return 'compiled';
    case 'tradition':
      return 'tradition';
    case 'legend':
      return 'legend';
  }
}

export function claimTier(c: Claim, sources: Map<string, Source>): Tier {
  if (c.confidence) return c.confidence;
  if (!c.citations.length) return 'compiled';
  let best: Tier = 'legend';
  for (const cit of c.citations) {
    const t = sourceTier(sources.get(cit.sourceId));
    if (tierRank(t) < tierRank(best)) best = t;
  }
  return best;
}

const precisionRank = (d?: GenDate): number => {
  if (!d || !d.start) return 9;
  if (d.qualifier === 'exact') return 0;
  if (d.qualifier === 'month-year') return 1;
  if (d.qualifier === 'year') return 2;
  if (d.qualifier === 'about' || d.qualifier === 'between') return 3;
  return 4;
};

export function normalizePlace(p?: string): string {
  if (!p) return '';
  return p
    .toLowerCase()
    .replace(/\([^)]*\)/g, ' ')
    .replace(/\b(pr|per|prob|bu|poss|probably|perhaps|buried|of)\b\.?/g, ' ')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

/** Do two dates plausibly describe the same event? */
export function datesCompatible(a?: GenDate, b?: GenDate): boolean {
  if (!a?.year || !b?.year) return true;
  const fuzzy = (d: GenDate) => d.qualifier === 'about' || d.qualifier === 'between' || d.qualifier === 'before' || d.qualifier === 'after';
  if (fuzzy(a) || fuzzy(b)) {
    if (a.qualifier === 'before' && b.year <= a.year) return true;
    if (b.qualifier === 'before' && a.year <= b.year) return true;
    if (a.qualifier === 'after' && b.year >= a.year) return true;
    if (b.qualifier === 'after' && a.year >= b.year) return true;
    return Math.abs(a.year - b.year) <= 2;
  }
  // Old Style / New Style: "1746/47" vs "1747" or "1746"
  const ys = (d: GenDate) => new Set([d.year, d.osYear].filter((x): x is number => x !== undefined));
  const sameYear = [...ys(a)].some((y) => ys(b).has(y));
  if (!sameYear) return false;
  if (a.start?.m && b.start?.m && a.start.m !== b.start.m) return false;
  if (a.start?.d && b.start?.d && a.start.d !== b.start.d) return false;
  return true;
}

export function placesCompatible(a?: string, b?: string): boolean {
  const x = normalizePlace(a);
  const y = normalizePlace(b);
  return !x || !y || x === y;
}

const ORD = (n: number) => {
  const s = ['th', 'st', 'nd', 'rd'];
  const v = n % 100;
  return n + (s[(v - 20) % 10] || s[v] || s[0]);
};

export function relationLabel(gen: number, sex?: string): string {
  const w = sex === 'M' ? ['father', 'grandfather'] : sex === 'F' ? ['mother', 'grandmother'] : ['parent', 'grandparent'];
  if (gen === 0) return 'root';
  if (gen === 1) return w[0];
  if (gen === 2) return w[1];
  if (gen === 3) return `great-${w[1]}`;
  return `${ORD(gen - 2)} great-${w[1]}`;
}

export interface ResolveOptions {
  rootId: string;
  livingYears?: number;
  today?: Date;
}

export function resolveModel(ds: Dataset, opts: ResolveOptions): Model {
  const today = opts.today ?? new Date();
  const m: Model = {
    ds, rootId: opts.rootId, today, livingYears: opts.livingYears ?? 110,
    claims: new Map(), claimsBySubject: new Map(), rels: new Map(), parentRels: new Map(), childRels: new Map(),
    partnerRels: new Map(), preferred: new Map(), estimates: new Map(), derived: new Map(), conflicts: [],
  };

  /* ---------- claims: tier + parsed date ---------- */
  for (const c of ds.claims.values()) {
    const rc: ResolvedClaim = { ...c, tier: claimTier(c, ds.sources), status: c.status ?? 'preferred', parsed: parseGenDate(c.date) };
    m.claims.set(c.id, rc);
    if (!m.claimsBySubject.has(c.subject)) m.claimsBySubject.set(c.subject, []);
    m.claimsBySubject.get(c.subject)!.push(rc);
  }

  /* ---------- singular facts ---------- */
  for (const [subject, list] of m.claimsBySubject) {
    const byKind = new Map<string, ResolvedClaim[]>();
    for (const c of list) {
      if (!SINGULAR_KINDS.has(c.kind)) continue;
      if (!byKind.has(c.kind)) byKind.set(c.kind, []);
      byKind.get(c.kind)!.push(c);
    }
    for (const [kind, group] of byKind) {
      const original = new Map(group.map((c) => [c.id, ds.claims.get(c.id)!.status]));
      let pick = group.filter((c) => original.get(c.id) === 'preferred');
      if (!pick.length) pick = group.filter((c) => original.get(c.id) === undefined);
      if (!pick.length) pick = group.slice();
      pick.sort((a, b) => tierRank(a.tier) - tierRank(b.tier) || precisionRank(a.parsed) - precisionRank(b.parsed));
      const chosen = pick[0];
      // a group made only of disputed claims has no preferred claim at all
      const allDisputed = group.every((c) => original.get(c.id) === 'disputed');
      for (const c of group) {
        const o = original.get(c.id);
        if (allDisputed) c.status = 'disputed';
        else if (c === chosen) c.status = 'preferred';
        else c.status = o === 'preferred' || o === undefined ? 'alternate' : o;
      }
      if (allDisputed) continue;
      const disagree = group.filter((c) => c !== chosen && (!datesCompatible(c.parsed, chosen.parsed) || !placesCompatible(c.place, chosen.place)));
      if (disagree.length) {
        const fmt = (c: ResolvedClaim) => [c.date, c.place].filter(Boolean).join(', ') || '(no date/place)';
        m.conflicts.push({
          kind: 'fact', subject, claimKind: kind, preferred: [chosen.id], others: disagree.map((c) => c.id),
          summary: `${kind}: ${fmt(chosen)} [${chosen.tier}] vs ${disagree.map((c) => `${fmt(c)} [${c.tier}]`).join('; ')}`,
        });
      }
      if (kind !== 'marriage') {
        if (!m.preferred.has(subject)) m.preferred.set(subject, {});
        (m.preferred.get(subject) as Record<string, ResolvedClaim>)[kind] = chosen;
      }
    }
  }

  /* ---------- relationships ---------- */
  for (const r of ds.relationships.values()) {
    const claims = (m.claimsBySubject.get(r.id) ?? []).filter((c) => c.kind === 'parentage' || c.kind === 'marriage');
    const tier = claims.length ? claims.reduce<Tier>((best, c) => (tierRank(c.tier) < tierRank(best) ? c.tier : best), 'legend') : 'compiled';
    const rr: ResolvedRel = { ...r, status: 'preferred', tier, claimIds: claims.map((c) => c.id) };
    m.rels.set(r.id, rr);
    if (r.type === 'parent-child') {
      push(m.parentRels, r.b, rr);
      push(m.childRels, r.a, rr);
    } else {
      push(m.partnerRels, r.a, rr);
      push(m.partnerRels, r.b, rr);
    }
  }

  /* ---------- parentage: one preferred father and mother per child ---------- */
  for (const [child, rels] of m.parentRels) {
    const slots = new Map<string, ResolvedRel[]>();
    for (const r of rels) {
      const parent = ds.people.get(r.a);
      const claimRole = r.claimIds.map((id) => m.claims.get(id)?.value).find(Boolean);
      const slot = parent?.sex === 'M' ? 'father' : parent?.sex === 'F' ? 'mother' : claimRole ?? 'parent';
      push(slots, slot, r);
    }
    for (const [slot, group] of slots) {
      const explicit = (r: ResolvedRel): ClaimStatus | undefined => {
        const sts = r.claimIds.map((id) => ds.claims.get(id)?.status);
        if (sts.includes('preferred')) return 'preferred';
        if (sts.length && sts.every((s) => s === 'disputed')) return 'disputed';
        if (sts.length && sts.every((s) => s === 'alternate' || s === 'disputed')) return 'alternate';
        return undefined;
      };
      if (group.length === 1) {
        const ex = explicit(group[0]);
        group[0].status = ex === 'disputed' || ex === 'alternate' ? ex : 'preferred';
        syncClaims(m, group[0]);
        continue;
      }
      let pick = group.filter((r) => explicit(r) === 'preferred');
      if (!pick.length) pick = group.filter((r) => explicit(r) === undefined);
      if (!pick.length) pick = group.slice();
      pick.sort((a, b) => tierRank(a.tier) - tierRank(b.tier));
      const chosen = pick[0];
      for (const r of group) {
        const ex = explicit(r);
        r.status = r === chosen ? 'preferred' : ex === 'disputed' ? 'disputed' : 'alternate';
        syncClaims(m, r);
      }
      const name = (id: string) => ds.people.get(id)?.displayName ?? id;
      m.conflicts.push({
        kind: 'parentage', subject: child, claimKind: slot, preferred: [chosen.id], others: group.filter((r) => r !== chosen).map((r) => r.id),
        summary: `${slot}: ${name(chosen.a)} [${chosen.tier}, preferred] vs ${group.filter((r) => r !== chosen).map((r) => `${name(r.a)} [${r.tier}, ${r.status}]`).join('; ')}`,
      });
    }
  }

  // partner rels: a partnership is preferred unless all its claims say otherwise
  for (const r of m.rels.values()) {
    if (r.type !== 'partner') continue;
    const sts = r.claimIds.map((id) => ds.claims.get(id)?.status);
    if (sts.length && sts.every((s) => s === 'disputed')) r.status = 'disputed';
  }

  estimateBirthYears(m);
  deriveReach(m);
  return m;
}

function syncClaims(m: Model, r: ResolvedRel) {
  for (const id of r.claimIds) {
    const c = m.claims.get(id)!;
    const orig = m.ds.claims.get(id)!.status;
    if (r.status === 'preferred') c.status = orig === 'disputed' ? 'disputed' : orig === 'alternate' ? 'alternate' : 'preferred';
    else c.status = orig === 'disputed' ? 'disputed' : 'alternate';
  }
}

function push<K, V>(map: Map<K, V[]>, k: K, v: V) {
  if (!map.has(k)) map.set(k, []);
  map.get(k)!.push(v);
}

/* ------------------------------------------------------------ estimates */

const PARENT_GAP = { M: 31, F: 27, U: 29 } as const;

export function knownBirthYear(m: Model, id: string): number | undefined {
  return m.preferred.get(id)?.birth?.parsed?.year;
}

function estimateBirthYears(m: Model) {
  const { ds } = m;
  const sexOf = (id: string) => (ds.people.get(id)?.sex ?? 'U') as 'M' | 'F' | 'U';

  for (const id of ds.people.keys()) {
    const y = knownBirthYear(m, id);
    if (y !== undefined) m.estimates.set(id, { year: y, estimated: false, lo: y, hi: y });
  }

  // feasibility interval from known neighbours only
  const interval = (id: string): [number, number] => {
    let lo = -Infinity;
    let hi = Infinity;
    const sex = sexOf(id);
    for (const r of m.childRels.get(id) ?? []) {
      const c = knownBirthYear(m, r.b);
      if (c === undefined) continue;
      lo = Math.max(lo, c - (sex === 'F' ? 55 : 70));
      hi = Math.min(hi, c - 13);
    }
    for (const r of m.parentRels.get(id) ?? []) {
      const p = knownBirthYear(m, r.a);
      if (p === undefined) continue;
      const psex = sexOf(r.a);
      lo = Math.max(lo, p + 13);
      hi = Math.min(hi, p + (psex === 'F' ? 55 : 70));
    }
    const death = m.preferred.get(id)?.death?.parsed?.year;
    if (death !== undefined) {
      lo = Math.max(lo, death - 105);
      hi = Math.min(hi, death);
    }
    return [lo, hi];
  };

  for (let round = 0; round < 200; round++) {
    let changed = false;
    for (const id of ds.people.keys()) {
      if (m.estimates.has(id)) continue;
      const guesses: number[] = [];
      for (const r of m.childRels.get(id) ?? []) {
        const c = m.estimates.get(r.b);
        if (c && r.status !== 'disputed') guesses.push(c.year - PARENT_GAP[sexOf(id)]);
      }
      if (!guesses.length) {
        for (const r of m.parentRels.get(id) ?? []) {
          const p = m.estimates.get(r.a);
          if (p && r.status !== 'disputed') guesses.push(p.year + PARENT_GAP[sexOf(r.a)]);
        }
      }
      if (!guesses.length) {
        for (const r of m.partnerRels.get(id) ?? []) {
          const other = r.a === id ? r.b : r.a;
          const o = m.estimates.get(other);
          if (o && !o.estimated) guesses.push(o.year + (sexOf(id) === 'F' ? 3 : -3));
        }
      }
      const death = m.preferred.get(id)?.death?.parsed?.year;
      if (!guesses.length && death !== undefined) guesses.push(death - 60);
      if (!guesses.length) continue;
      const [lo, hi] = interval(id);
      let year = Math.round(guesses.reduce((a, b) => a + b, 0) / guesses.length);
      const infeasible = lo > hi;
      if (!infeasible) year = Math.min(Math.max(year, lo), hi);
      m.estimates.set(id, { year, estimated: true, lo, hi, infeasible });
      changed = true;
    }
    if (!changed) break;
  }
}

/* ------------------------------------------------------------ reach */

function deriveReach(m: Model) {
  const { ds, rootId } = m;
  const preferredParents = (id: string) => (m.parentRels.get(id) ?? []).filter((r) => r.status === 'preferred');
  const preferredChildren = (id: string) => (m.childRels.get(id) ?? []).filter((r) => r.status === 'preferred');

  // BFS over preferred parentage → generation, all depths
  const gen = new Map<string, number>();
  const depths = new Map<string, Set<number>>();
  if (ds.people.has(rootId)) {
    gen.set(rootId, 0);
    const queue: Array<[string, number]> = [[rootId, 0]];
    const seenAt = new Set<string>();
    while (queue.length) {
      const [id, d] = queue.shift()!;
      const key = `${id}@${d}`;
      if (seenAt.has(key)) continue;
      seenAt.add(key);
      if (!depths.has(id)) depths.set(id, new Set());
      depths.get(id)!.add(d);
      if (d > 400) continue; // cycle guard
      for (const r of preferredParents(id)) {
        if (!gen.has(r.a)) gen.set(r.a, d + 1);
        queue.push([r.a, d + 1]);
      }
    }
  }

  // path counts (memoised DFS toward root)
  const paths = new Map<string, number>();
  const visiting = new Set<string>();
  const countPaths = (id: string): number => {
    if (id === rootId) return 1;
    if (paths.has(id)) return paths.get(id)!;
    if (visiting.has(id)) return 0; // cycle
    visiting.add(id);
    let total = 0;
    for (const r of preferredChildren(id)) if (gen.has(r.b)) total += countPaths(r.b);
    visiting.delete(id);
    paths.set(id, total);
    return total;
  };

  // alternate reach: BFS over all non-disputed edges, remembering the first alternate edge
  const altGen = new Map<string, { d: number; via?: string }>();
  if (ds.people.has(rootId)) {
    altGen.set(rootId, { d: 0 });
    const queue: string[] = [rootId];
    while (queue.length) {
      const id = queue.shift()!;
      const cur = altGen.get(id)!;
      for (const r of m.parentRels.get(id) ?? []) {
        if (r.status === 'disputed' && !cur.via) {
          // disputed branches are still navigable as alternates
        }
        if (altGen.has(r.a)) continue;
        const via = cur.via ?? (r.status !== 'preferred' ? id : undefined);
        altGen.set(r.a, { d: cur.d + 1, via });
        queue.push(r.a);
      }
    }
  }

  const minYear = m.today.getFullYear() - m.livingYears;
  for (const p of ds.people.values()) {
    const g = gen.get(p.id);
    const reach: Derived['reach'] = g !== undefined ? 'tree' : altGen.has(p.id) ? 'alternate' : 'detached';
    const ag = altGen.get(p.id);
    const effectiveGen = g ?? ag?.d;
    let relation: string | undefined;
    let relationNote: string | undefined;
    if (effectiveGen !== undefined) relation = relationLabel(effectiveGen, p.sex);
    if (p.id === rootId) relation = 'root';
    if (reach === 'alternate' && ag?.via) {
      relationNote = `through ${ds.people.get(ag.via)?.displayName ?? ag.via}'s other possible parents`;
    }
    const others = [...(depths.get(p.id) ?? [])].filter((d) => d !== g).sort((a, b) => a - b);
    if (reach === 'tree' && others.length) {
      relationNote = `also ${others.map((d) => relationLabel(d, p.sex)).join(', ')} by another line`;
    }

    // connection tier: best preferred link to a child on the tree (or alternate link)
    const links = (m.childRels.get(p.id) ?? []).filter((r) => (reach === 'tree' ? r.status === 'preferred' && gen.has(r.b) : altGen.has(r.b)));
    let tier: Tier = p.id === rootId ? 'documented' : 'compiled';
    if (links.length) tier = links.reduce<Tier>((b, r) => (tierRank(r.tier) < tierRank(b) ? r.tier : b), TIERS[TIERS.length - 1]);

    // living: explicit flag, else no death claim and born within livingYears (or no dates at all)
    const hasDeath = (m.claimsBySubject.get(p.id) ?? []).some((c) => c.kind === 'death' || c.kind === 'burial');
    const est = m.estimates.get(p.id);
    let living: boolean;
    let livingReason: Derived['livingReason'];
    if (p.living !== undefined) {
      living = p.living;
      livingReason = 'explicit';
    } else if (hasDeath) {
      living = false;
      livingReason = 'dead';
    } else if (!est) {
      living = true;
      livingReason = 'unknown-dates';
    } else {
      living = est.year > minYear;
      livingReason = living ? 'rule' : 'dead';
    }

    m.derived.set(p.id, {
      generation: effectiveGen,
      paths: reach === 'tree' ? countPaths(p.id) : 0,
      reach, relation, relationNote, viaAlternateOf: ag?.via, tier, living, livingReason, otherGenerations: others,
    });
  }
}

export function describeDate(c?: ResolvedClaim): string {
  return c?.parsed ? formatGenDate(c.parsed) : c?.date ?? '';
}
