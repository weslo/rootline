/**
 * Roots layout: the root person at the top, ancestors growing downward.
 *  - y is time: birth year (estimated where missing) through a polylinear
 *    era scale, so era bands are exact rectangles and time stays monotone
 *  - x comes from a tidy tree over a father-first spanning tree of the DAG,
 *    then a 2D collision sweep (cards overlap only if close in x AND y), then
 *    a few passes pulling each node back over its parents
 *  - pedigree collapse: one node, extra links, a ×N badge
 *  - alternates: ghost subtrees beside the preferred parents (toggle)
 * Pure functions: no DOM, so it is unit-tested and runs in a worker if needed.
 */
import { hierarchy, tree } from 'd3-hierarchy';
import type { Bundle, BundlePerson, BundleRelationship } from '../../schema/bundle';
import type { Era } from '../../schema/config';
import type { Tier } from '../../schema/records';

export interface LayoutOptions {
  showAlternates: boolean;
  cardW: number;
  cardH: number;
  gapX: number;
  /** vertical pixels per generation inside an era */
  genPx: number;
  minEraPx: number;
  /** 'tidy': centre parents over their subtrees; 'child': keep ancestors beside their child */
  anchor: 'tidy' | 'child';
}

export const DEFAULT_LAYOUT: LayoutOptions = {
  showAlternates: true,
  cardW: 168,
  cardH: 58,
  gapX: 22,
  genPx: 150,
  minEraPx: 260,
  anchor: 'child',
};

export interface LayoutNode {
  id: string;
  person: BundlePerson;
  x: number;
  y: number;
  year: number;
  depth: number;
  ghost: boolean;
  /** number of times this person is reached (pedigree collapse) */
  multiplicity: number;
  clamped: boolean;
  eraIndex: number;
}

export interface LayoutLink {
  id: string;
  child: string;
  parent: string;
  rel: BundleRelationship;
  ghost: boolean;
  /** extra link for a revisited (collapsed-pedigree) ancestor */
  extra: boolean;
  tier: Tier;
}

export interface LayoutBand {
  era: Era;
  index: number;
  y0: number;
  y1: number;
  yearTop: number;
  yearBottom: number;
}

export interface Layout {
  nodes: LayoutNode[];
  links: LayoutLink[];
  bands: LayoutBand[];
  byId: Map<string, LayoutNode>;
  width: number;
  height: number;
  minX: number;
  maxX: number;
  yearToY: (year: number) => number;
}

interface TNode {
  id: string;
  depth: number;
  ghost: boolean;
  children: TNode[];
}

export function indexParents(b: Bundle) {
  const parentsOf = new Map<string, BundleRelationship[]>();
  for (const r of b.relationships) {
    if (r.type !== 'parent-child') continue;
    if (!parentsOf.has(r.b)) parentsOf.set(r.b, []);
    parentsOf.get(r.b)!.push(r);
  }
  const people = new Map(b.people.map((p) => [p.id, p]));
  const order = (r: BundleRelationship) =>
    (r.status === 'preferred' ? 0 : 10) + (people.get(r.a)?.sex === 'M' ? 0 : people.get(r.a)?.sex === 'F' ? 1 : 2);
  for (const list of parentsOf.values()) list.sort((x, y) => order(x) - order(y));
  return { parentsOf, people };
}

export function computeLayout(b: Bundle, opts: LayoutOptions = DEFAULT_LAYOUT): Layout {
  const { parentsOf, people } = indexParents(b);
  const rootId = b.meta.rootId;
  const visible = (r: BundleRelationship) => r.status === 'preferred' || (opts.showAlternates && r.status !== undefined);

  /* ---- spanning tree: DFS, father first, first visit wins ---- */
  const visits = new Map<string, number>();
  const placed = new Set<string>();
  const extraLinks: Array<{ child: string; rel: BundleRelationship; ghost: boolean }> = [];
  const treeLinks: Array<{ child: string; rel: BundleRelationship; ghost: boolean }> = [];
  const nodeInfo = new Map<string, { depth: number; ghost: boolean }>();

  const build = (id: string, depth: number, ghost: boolean): TNode => {
    placed.add(id);
    visits.set(id, (visits.get(id) ?? 0) + 1);
    const node: TNode = { id, depth, ghost, children: [] };
    const rels = (parentsOf.get(id) ?? []).filter(visible).filter((r) => people.has(r.a));
    nodeInfo.set(id, { depth, ghost });
    for (const r of rels) {
      const g = ghost || r.status !== 'preferred';
      if (placed.has(r.a)) {
        visits.set(r.a, (visits.get(r.a) ?? 0) + 1);
        extraLinks.push({ child: id, rel: r, ghost: g });
        continue;
      }
      treeLinks.push({ child: id, rel: r, ghost: g });
      node.children.push(build(r.a, depth + 1, g));
    }
    return node;
  };
  if (!people.has(rootId)) return emptyLayout(b);
  const root = build(rootId, 0, false);

  /* ---- y: polylinear era scale ---- */
  const yearOf = (id: string) => people.get(id)?.layoutYear ?? 0;
  const eras = [...b.meta.eras].sort((x, y) => (y.from ?? -Infinity) - (x.from ?? -Infinity));
  const placedIds = [...placed];
  const years = placedIds.map(yearOf);
  const maxYear = Math.max(...years, new Date(b.meta.generatedAt).getFullYear());
  const minYear = Math.min(...years);
  const eraIndexOf = (year: number) => {
    const i = eras.findIndex((e) => (e.from === undefined || year >= e.from) && (e.to === undefined || year < e.to));
    return i < 0 ? eras.length - 1 : i;
  };
  const gensInEra = eras.map(() => new Set<number>());
  for (const id of placedIds) gensInEra[eraIndexOf(yearOf(id))].add(nodeInfo.get(id)!.depth);
  const bands: LayoutBand[] = [];
  let yCursor = 0;
  const topPad = opts.cardH + 70;
  eras.forEach((era, i) => {
    const yearTop = era.to ?? maxYear + 4;
    const yearBottom = era.from ?? Math.min(minYear - 30, (era.to ?? minYear) - 100);
    const gens = gensInEra[i].size;
    const height = gens ? Math.max(opts.minEraPx, gens * opts.genPx) : Math.round(opts.minEraPx * 0.45);
    bands.push({ era, index: i, y0: yCursor, y1: yCursor + height, yearTop, yearBottom });
    yCursor += height;
  });
  // map years against the bands' own bounds, shifted once by topPad (snapshot
  // first: the loop below moves the bands, and band 0 is stretched up to 0)
  const span = bands.map((b) => [b.y0 + topPad, b.y1 + topPad] as const);
  // a whole plate fits inside its band: years map between the insets
  const inset = opts.cardH / 2 + 12;
  const yearToY = (year: number) => {
    const i = eraIndexOf(year);
    const band = bands[i];
    const [y0, y1] = span[i];
    const t = (band.yearTop - year) / Math.max(1, band.yearTop - band.yearBottom);
    const room = Math.max(0, y1 - y0 - 2 * inset);
    return y0 + inset + Math.min(1, Math.max(0, t)) * room;
  };
  for (const band of bands) {
    band.y0 += topPad;
    band.y1 += topPad;
  }
  if (bands.length) bands[0].y0 = 0;

  /* ---- x: tidy tree on the spanning tree ---- */
  const h = hierarchy<TNode>(root, (d) => d.children);
  tree<TNode>()
    .nodeSize([opts.cardW + opts.gapX, 1])
    .separation((a, c) => (a.parent === c.parent ? 1 : 1.15))(h);

  const nodes: LayoutNode[] = [];
  const byId = new Map<string, LayoutNode>();
  const tidyX = new Map<string, number>();
  h.each((d) => {
    const info = nodeInfo.get(d.data.id)!;
    const p = people.get(d.data.id)!;
    const n: LayoutNode = {
      id: d.data.id, person: p, x: d.x ?? 0, y: yearToY(yearOf(d.data.id)), year: yearOf(d.data.id),
      depth: info.depth, ghost: info.ghost, multiplicity: visits.get(d.data.id) ?? 1,
      clamped: false,
      eraIndex: eraIndexOf(yearOf(d.data.id)),
    };
    nodes.push(n);
    byId.set(n.id, n);
    tidyX.set(n.id, n.x);
  });

  /* ---- enforce parents below children (clamp impossible chronology) ---- */
  const minDy = opts.cardH + 26;
  h.each((d) => {
    if (!d.parent) return;
    const self = byId.get(d.data.id)!;
    const child = byId.get(d.parent.data.id)!;
    if (self.y < child.y + minDy) {
      self.y = child.y + minDy;
      // flag only chronology that is impossible (a parent born after, or within
      // 12 years of, the child), not ordinary spacing between generations
      self.clamped = self.year > child.year - 12;
    }
  });

  /* ---- grow any band whose generations were pushed past its bottom edge,
     moving everything below it down by the same amount (gaps only widen) ---- */
  let offset = 0;
  bands.forEach((band, i) => {
    band.y0 += i ? offset : 0;
    band.y1 += offset;
    let lowest = -Infinity;
    for (const n of nodes) {
      if (n.eraIndex !== i) continue;
      n.y += offset;
      lowest = Math.max(lowest, n.y + inset);
    }
    const over = lowest - band.y1;
    if (over > 0) {
      band.y1 += over;
      offset += over;
    }
  });

  /* ---- child-anchored targets: the tidy tree fixes left-to-right ORDER (so
     lines never cross), but each ancestor aims to sit just beside its child.
     Compaction then spreads only where cards actually collide, so the top of
     the tree stays compact and readable and the deep generations fan out. ---- */
  if (opts.anchor === 'child') {
    const half = (opts.cardW + opts.gapX) / 2;
    h.eachBefore((d) => {
      if (!d.parent) return;
      const child = byId.get(d.parent.data.id)!;
      const self = byId.get(d.data.id)!;
      const sibs = d.parent.children ?? [];
      const i = sibs.indexOf(d);
      const side = sibs.length === 1 ? 0 : i === 0 ? -1 : i === sibs.length - 1 ? 1 : 0;
      // keep the tidy order as a tie-breaker by nudging toward the tidy x
      self.x = child.x + side * half + (self.x - child.x) * 0.02;
    });
  }

  /* ---- 2D compaction: stay as close as possible to the target x, keep the
     left-to-right order, never let cards overlap (iterative projection) ---- */
  compact(nodes, opts, tidyX);

  const minX = Math.min(...nodes.map((n) => n.x)) - opts.cardW;
  const maxX = Math.max(...nodes.map((n) => n.x)) + opts.cardW;

  const links: LayoutLink[] = [];
  for (const l of treeLinks) {
    links.push({ id: `${l.rel.id}`, child: l.child, parent: l.rel.a, rel: l.rel, ghost: l.ghost, extra: false, tier: l.rel.tier });
  }
  for (const l of extraLinks) {
    if (!byId.has(l.rel.a)) continue;
    links.push({ id: `${l.rel.id}#x`, child: l.child, parent: l.rel.a, rel: l.rel, ghost: l.ghost, extra: true, tier: l.rel.tier });
  }

  const height = (bands[bands.length - 1]?.y1 ?? 0) + 120;
  return { nodes, links, bands, byId, width: maxX - minX, height, minX, maxX, yearToY };
}

const ROW_GAP = 18;

/**
 * Minimise Σ (x - tidyX)² subject to x_j - x_i ≥ cardW + gapX for every pair of
 * cards that overlap vertically, keeping the tidy-tree order. Pairwise
 * projection (both nodes move half the deficit), then one guaranteeing sweep.
 */
export function compact(nodes: LayoutNode[], opts: LayoutOptions, order?: Map<string, number>) {
  const ox = (n: LayoutNode) => order?.get(n.id) ?? n.x;
  const sorted = [...nodes].sort((a, c) => ox(a) - ox(c) || a.depth - c.depth);
  const target = sorted.map((n) => n.x);
  const minDx = opts.cardW + opts.gapX;
  const vSpan = opts.cardH + ROW_GAP;
  // vertical-overlap pairs (i left of j); bucket by y to stay ~O(n·k)
  const pairs: Array<[number, number]> = [];
  const byRow = new Map<number, number[]>();
  sorted.forEach((n, i) => {
    const row = Math.floor(n.y / vSpan);
    for (const r of [row - 1, row, row + 1]) {
      for (const j of byRow.get(r) ?? []) if (Math.abs(sorted[j].y - n.y) < vSpan) pairs.push([j, i]);
    }
    (byRow.get(row) ?? byRow.set(row, []).get(row)!).push(i);
  });
  const x = target.slice();
  for (let iter = 0; iter < 240; iter++) {
    let worst = 0;
    for (const [i, j] of pairs) {
      const deficit = x[i] + minDx - x[j];
      if (deficit > 0) {
        x[i] -= deficit / 2;
        x[j] += deficit / 2;
        if (deficit > worst) worst = deficit;
      }
    }
    if (iter % 6 === 5) for (let k = 0; k < x.length; k++) x[k] += 0.08 * (target[k] - x[k]);
    if (worst < 0.5) break;
  }
  // guarantee: one left-to-right sweep removes any residual overlap
  const after = new Map<number, number[]>();
  for (const [i, j] of pairs) (after.get(j) ?? after.set(j, []).get(j)!).push(i);
  for (let j = 0; j < sorted.length; j++) {
    for (const i of after.get(j) ?? []) if (x[j] < x[i] + minDx) x[j] = x[i] + minDx;
  }
  sorted.forEach((n, k) => (n.x = x[k]));
}

function emptyLayout(b: Bundle): Layout {
  return { nodes: [], links: [], bands: [], byId: new Map(), width: 0, height: 0, minX: 0, maxX: 0, yearToY: () => 0 };
  void b;
}

/** A root-ward "roots" curve: leaves the child's bottom, enters the parent's top. */
export function linkPath(cx: number, cy: number, px: number, py: number, cardH: number): string {
  const y0 = cy + cardH / 2;
  const y1 = py - cardH / 2;
  const my = (y0 + y1) / 2;
  return `M${cx},${y0} C${cx},${my} ${px},${my} ${px},${y1}`;
}

/** A line between two people: the ids along it, and for each step whether it goes to a
 *  parent (further back) and whether it runs along another possible parent's link. */
export interface Line {
  ids: string[];
  back: boolean[];
  ghost: boolean[];
}

/**
 * Every nearest line from `a` at once: the fewest drawn links to each person, by any mix
 * of parent and child steps, through anyone drawn (preferred links before other possible
 * parents among equals). Undefined for someone no drawn line joins to `a`.
 */
export function linesFrom(L: Layout, a: string): (b: string) => Line | undefined {
  if (!L.byId.has(a)) return () => undefined;
  const near = new Map<string, Array<{ id: string; back: boolean; ghost: boolean }>>();
  const add = (x: string, id: string, back: boolean, ghost: boolean) => (near.get(x) ?? near.set(x, []).get(x)!).push({ id, back, ghost });
  for (const l of L.links) {
    add(l.child, l.parent, true, l.ghost);
    add(l.parent, l.child, false, l.ghost);
  }
  for (const list of near.values()) list.sort((x, y) => Number(x.ghost) - Number(y.ghost));
  const prev = new Map<string, { from: string; back: boolean; ghost: boolean }>([[a, { from: a, back: false, ghost: false }]]);
  const queue = [a];
  for (let i = 0; i < queue.length; i++) {
    for (const { id, back, ghost } of near.get(queue[i]) ?? []) {
      if (prev.has(id)) continue;
      prev.set(id, { from: queue[i], back, ghost });
      queue.push(id);
    }
  }
  return (b) => {
    if (!prev.has(b)) return undefined;
    const line: Line = { ids: [b], back: [], ghost: [] };
    for (let at = b; at !== a; ) {
      const step = prev.get(at)!;
      line.back.push(step.back);
      line.ghost.push(step.ghost);
      line.ids.push((at = step.from));
    }
    line.ids.reverse();
    line.back.reverse();
    line.ghost.reverse();
    return line;
  };
}

/** The nearest line between two people on the stone (see linesFrom): ids from `a` to `b`,
 *  empty when no drawn line joins them. */
export function nearestLine(L: Layout, a: string, b: string): string[] {
  if (!L.byId.has(b)) return [];
  return linesFrom(L, a)(b)?.ids ?? [];
}

/** Ids on the preferred path from a person up to the root (for "show path"). */
export function pathToRoot(b: Bundle, id: string): string[] {
  const childrenOf = new Map<string, BundleRelationship[]>();
  for (const r of b.relationships) if (r.type === 'parent-child') (childrenOf.get(r.a) ?? childrenOf.set(r.a, []).get(r.a)!).push(r);
  const rootId = b.meta.rootId;
  // BFS from id toward root over child links, preferring preferred links
  const prev = new Map<string, string>();
  const queue = [id];
  const seen = new Set([id]);
  while (queue.length) {
    const cur = queue.shift()!;
    if (cur === rootId) break;
    const rels = (childrenOf.get(cur) ?? []).sort((x, y) => (x.status === 'preferred' ? 0 : 1) - (y.status === 'preferred' ? 0 : 1));
    for (const r of rels) {
      if (seen.has(r.b)) continue;
      seen.add(r.b);
      prev.set(r.b, cur);
      queue.push(r.b);
    }
  }
  if (!seen.has(rootId)) return [id];
  const path = [rootId];
  let cur = rootId;
  while (cur !== id) {
    cur = prev.get(cur)!;
    path.push(cur);
  }
  return path.reverse();
}
