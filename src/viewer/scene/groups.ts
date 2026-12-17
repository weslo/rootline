/**
 * Far out, where the faces would overlap, nearby people gather into groups: one
 * medallion with the count, at the middle of the people it stands for. Groups form only
 * where they are needed (where faces would touch, and more widely once a lone face would
 * drop under GROUP_FACE_R on screen), keep to one era where they can (the stone keeps reading as
 * time: only medallions that would still overlap, where the layers run thin, gather across
 * a boundary), and nest: each coarser level is made of whole groups of the level before,
 * so zooming out only ever gathers people and zooming in only ever parts them.
 */

/** a lone face's radius on screen, in pixels, below which faces gather into groups */
export const GROUP_FACE_R = 8;
/** how much further out each level of grouping is than the one before */
export const GROUP_STEP = 1.15;
/** how close, on screen, two faces or groups may come before they gather (px): room for a
 *  middling group's medallion on each side */
export const GROUP_REACH = 34;

/** a group's medallion radius on screen (px), by how many people it holds */
export const groupRadius = (n: number) => Math.min(22, 10 + 2.6 * Math.log2(Math.max(2, n)));

export interface GroupPoint {
  id: string;
  x: number;
  y: number;
  eraIndex: number;
}

export interface FaceGroup {
  /** stable across renders: the first member, by the order the points came in */
  key: string;
  /** the middle of the members, in layout units */
  x: number;
  y: number;
  /** the era of most of its members, and the span of eras it reaches (lowest index first) */
  eraIndex: number;
  eras: [number, number];
  members: string[];
}

export interface GroupLevel {
  /** this level applies at this zoom and below (down to the next level's) */
  k: number;
  groups: FaceGroup[];
  /** each grouped person's group key */
  of: Map<string, string>;
}

interface Item {
  key: string;
  x: number;
  y: number;
  eraIndex: number;
  eras: [number, number];
  members: string[];
}

/** two items as one: everyone in both, at the middle of them all */
function merge(a: Item, b: Item): Item {
  const n = a.members.length + b.members.length;
  return {
    key: a.key,
    x: (a.x * a.members.length + b.x * b.members.length) / n,
    y: (a.y * a.members.length + b.y * b.members.length) / n,
    eraIndex: a.members.length >= b.members.length ? a.eraIndex : b.eraIndex,
    eras: [Math.min(a.eras[0], b.eras[0]), Math.max(a.eras[1], b.eras[1])],
    members: [...a.members, ...b.members],
  };
}

export interface GroupOptions {
  /** the first level: where the faces take over from the plates */
  kTop: number;
  /** from here out a lone face is as small as it gets, and nearby people gather widely */
  kReach: number;
  /** the last level: as far out as the view goes */
  kMin: number;
  /** a lone face's radius on screen at zoom k (px) */
  faceR: (k: number) => number;
  /** never grouped: the person open */
  keep?: ReadonlySet<string>;
}

/**
 * The levels of grouping, from `kTop` out to `kMin`, GROUP_STEP apart. Each is made from
 * the one before: from `kReach` out, an item joins the first seed of its own era within
 * GROUP_REACH (on screen, at that level's zoom), seeds taken in order; at every level,
 * whatever would still overlap is merged (settle).
 */
export function groupLevels(points: GroupPoint[], o: GroupOptions): GroupLevel[] {
  const keep = o.keep ?? new Set<string>();
  const levels: GroupLevel[] = [];
  let items: Item[] = points.map((p) => ({ key: p.id, x: p.x, y: p.y, eraIndex: p.eraIndex, eras: [p.eraIndex, p.eraIndex], members: [p.id] }));
  const kept = (it: Item) => it.members.length === 1 && keep.has(it.members[0]);
  for (let k = o.kTop; k >= o.kMin / GROUP_STEP && levels.length < 60; k /= GROUP_STEP) {
    if (k > o.kReach * 1.0001) {
      items = settle(items, k, kept, o.faceR(k));
      levels.push(level(k, items));
      continue;
    }
    const reach = GROUP_REACH / k;
    // a grid of reach-sized cells, so each item looks only at its neighbours
    const cell = (v: number) => Math.floor(v / reach);
    const grid = new Map<string, Item[]>();
    for (const it of items) {
      const g = `${it.eraIndex}:${cell(it.x)}:${cell(it.y)}`;
      (grid.get(g) ?? grid.set(g, []).get(g)!).push(it);
    }
    const taken = new Set<Item>();
    const next: Item[] = [];
    for (const seed of items) {
      if (taken.has(seed)) continue;
      taken.add(seed);
      const kept = seed.members.length === 1 && keep.has(seed.members[0]);
      const joined: Item[] = [seed];
      if (!kept) {
        const cx = cell(seed.x);
        const cy = cell(seed.y);
        for (let gx = cx - 1; gx <= cx + 1; gx++)
          for (let gy = cy - 1; gy <= cy + 1; gy++)
            for (const it of grid.get(`${seed.eraIndex}:${gx}:${gy}`) ?? []) {
              if (taken.has(it) || (it.members.length === 1 && keep.has(it.members[0]))) continue;
              if (Math.hypot(it.x - seed.x, it.y - seed.y) <= reach) {
                taken.add(it);
                joined.push(it);
              }
            }
      }
      if (joined.length === 1) {
        next.push(seed);
        continue;
      }
      next.push(joined.reduce(merge));
    }
    items = settle(next, k, kept, o.faceR(k));
    levels.push(level(k, items));
  }
  return levels;
}

/** a level as drawn: its groups (items of more than one), and each grouped person's group */
function level(k: number, items: Item[]): GroupLevel {
  const groups = items.filter((it) => it.members.length > 1).map((it) => ({ key: it.key, x: it.x, y: it.y, eraIndex: it.eraIndex, eras: it.eras, members: it.members }));
  const of = new Map<string, string>();
  for (const g of groups) for (const m of g.members) of.set(m, g.key);
  return { k, groups, of };
}

/**
 * Merge whatever would still overlap at zoom k (a group's middle can drift toward a
 * neighbour, and a group's medallion is larger than a face), across an era boundary only
 * where the layers run too thin to keep them apart, until nothing touches.
 */
function settle(items: Item[], k: number, kept: (it: Item) => boolean, faceR: number): Item[] {
  const radiusOf = (it: Item) => (it.members.length === 1 ? faceR : groupRadius(it.members.length));
  const span = (2 * Math.max(faceR, groupRadius(1e6)) + 4) / k;
  for (let round = 0; round < 12; round++) {
    const cell = (v: number) => Math.floor(v / span);
    const grid = new Map<string, Item[]>();
    for (const it of items) {
      const g = `${cell(it.x)}:${cell(it.y)}`;
      (grid.get(g) ?? grid.set(g, []).get(g)!).push(it);
    }
    const gone = new Set<Item>();
    const out: Item[] = [];
    let merged = false;
    for (const a of items) {
      if (gone.has(a)) continue;
      let cur = a;
      if (!kept(a)) {
        const cx = cell(a.x);
        const cy = cell(a.y);
        for (let gx = cx - 1; gx <= cx + 1; gx++)
          for (let gy = cy - 1; gy <= cy + 1; gy++)
            for (const b of grid.get(`${gx}:${gy}`) ?? []) {
              if (b === a || gone.has(b) || kept(b)) continue;
              // room for the count's pill and the medallions behind, and a little between
              if (Math.hypot(b.x - cur.x, b.y - cur.y) * k < radiusOf(cur) + radiusOf(b) + 10) {
                gone.add(b);
                cur = merge(cur, b);
                merged = true;
              }
            }
      }
      gone.add(a);
      out.push(cur);
    }
    items = out;
    if (!merged) break;
  }
  return items;
}

/** the level in force at zoom k: the first made for a zoom at or below k, so nothing drawn
 *  between two levels can overlap (none before the first; the last past the end) */
export function levelAt(levels: GroupLevel[], k: number): GroupLevel | undefined {
  if (!levels.length || k > levels[0].k * 1.0001) return undefined;
  return levels.find((l) => l.k <= k * 1.0001) ?? levels[levels.length - 1];
}

/** "the Vey family", "the Vey and Pike families", "the Vey, Pike and Quayle families", "the Vey,
 *  Pike and 2 other families" */
export function familyWords(surnames: string[]): string {
  const count = new Map<string, number>();
  for (const s of surnames) if (s) count.set(s, (count.get(s) ?? 0) + 1);
  const names = [...count.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).map(([s]) => s);
  if (!names.length) return '';
  if (names.length === 1) return `the ${names[0]} family`;
  if (names.length === 2) return `the ${names[0]} and ${names[1]} families`;
  if (names.length === 3) return `the ${names[0]}, ${names[1]} and ${names[2]} families`;
  return `the ${names[0]}, ${names[1]} and ${names.length - 2} other families`;
}
