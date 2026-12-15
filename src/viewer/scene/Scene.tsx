import { animate, motion, motionValue, type MotionValue, useMotionValue, useTransform } from 'motion/react';
import { type CSSProperties, memo, useEffect, useImperativeHandle, useLayoutEffect, useMemo, useRef, useState, type Ref } from 'react';
import type { ZoomTransform } from 'd3-zoom';
import type { BundlePerson } from '../../schema/bundle';
import type { Indexed } from '../lib/data';
import { shortSpan, sidePanel } from '../lib/data';
import { SocietyMarkShape, societyIndex } from '../lib/marks';
import { fitName } from '../lib/textfit';
import { type Layout, type LayoutLink, type LayoutNode, linkPath } from '../layout/layout';
import { type Camera, createCamera } from './camera';

export interface SceneHandle {
  camera: () => Camera | null;
  /** fly back to the first view: the first person near the top, as many generations as stay readable */
  home: () => Promise<void>;
  /** fly to a person; `instant` jumps there (a link opened straight to someone) */
  focus: (id: string, k?: number, instant?: boolean) => Promise<void>;
  /** animate the camera so all the given people fit on screen */
  /** if the people don't fit at reading size, frame `anchor` and the next few ids after it instead */
  fit: (ids: string[], opts?: { duration?: number; maxK?: number; pad?: number; anchor?: string }) => Promise<void>;
  /** a person's centre in client (viewport) coordinates, with the current zoom */
  screenPos: (id: string) => { x: number; y: number; k: number } | null;
  worldPos: (id: string) => { x: number; y: number } | null;
}

interface Props {
  data: Indexed;
  layout: Layout;
  selectedId?: string;
  hoverId?: string;
  pathIds: Set<string>;
  lens: string;
  reducedMotion: boolean;
  cardW: number;
  cardH: number;
  onSelect: (id: string) => void;
  onHover: (id: string | undefined, link?: LayoutLink) => void;
  onToggle: (id: string, open: boolean) => void;
  onBackground: () => void;
  handleRef: Ref<SceneHandle>;
}

type Pos = { x: MotionValue<number>; y: MotionValue<number> };
/** a screen box: left, top, right, bottom */
type Box = [number, number, number, number];
/** the forms an era name takes, widest first: name and years; the name alone; the name alone, set narrower */
const ERA_FIT = ['', ' era-compact', ' era-compact era-small'];

/** where a far-zoom surname sits on screen for its dot at (sx, sy): centred just above
 *  it (17px letters, baseline 0.62em up; see SurnameLabel), clear of the dot itself */
function surnameBox(n: LayoutNode, sx: number, sy: number): Box {
  const w = (familyName(n.person)?.length ?? 4) * 9.6 + 10;
  return [sx - w / 2, sy - 24, sx + w / 2, sy - 5];
}

const LOD = [
  { cls: 'lod-far', max: 0.42 },
  { cls: 'lod-mid', max: 1.35 },
  { cls: 'lod-near', max: Infinity },
];
/** the zoom at which name plates are at reading size; the first view never goes below it */
const READABLE_K = 0.9;
/** the scene sits below the header; era labels keep this much clear of its top edge */
const TOP = 10;
/** framing a person or a line: screen pixels kept clear above the top plate (its ×N
 *  badge hangs above it) and below the bottom one */
const CLEAR_ABOVE = 30;
const CLEAR_BELOW = 12;
/** how far "+N more" (and Fold) reach below a plate's bottom edge, in world units */
const STUB_DROP = 40;
/** a traced line's bottom plate may sit this share of its height under the sheet's edge */
const TUCK = 0.24;
/** on narrow screens a traced run may overhang the sides by this share of a plate's width */
const SLACK = 0.18;
/** when the reader last pressed Tab: only focus moved by Tab brings a plate into view,
 *  never focus a panel hands back to its opener when it closes */
let tabbedAt = -Infinity;

export function Scene(props: Props) {
  const { layout, data, reducedMotion } = props;
  const wrapRef = useRef<HTMLDivElement>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  const gRef = useRef<SVGGElement>(null);
  const eraRef = useRef<HTMLDivElement>(null);
  const surnameRef = useRef<SVGGElement>(null);
  const cameraRef = useRef<Camera | null>(null);
  const lodRef = useRef('');
  const cullTimer = useRef(0);
  const lastK = useRef(1);
  const reducedRef = useRef(reducedMotion);
  reducedRef.current = reducedMotion;
  const onHoverRef = useRef(props.onHover);
  onHoverRef.current = props.onHover;
  const posRef = useRef(new Map<string, Pos>());
  const labelSize = useRef(new Map<string, [number, number, number]>());
  /** plates showing a Fold control below them (a branch opened here with "+N more") */
  const foldRef = useRef(new Set<string>());
  const altNotesRef = useRef<Array<{ id: string; x: number; y: number }>>([]);
  const badgesRef = useRef(data.b.meta.badges);
  badgesRef.current = data.b.meta.badges;
  const placed = useRef(false);
  const layoutRef = useRef(layout);
  layoutRef.current = layout;
  /** the corner dock (the line key and a highlight's key) in scene pixels, kept clear by era names */
  const dockBox = useRef<[number, number, number, number] | null>(null);
  const cardRef = useRef({ w: props.cardW, h: props.cardH });
  cardRef.current = { w: props.cardW, h: props.cardH };
  /** the person whose "+N more" was just pressed: once their branch is laid out, the view makes room for it */
  const unfoldRef = useRef<string | null>(null);

  const measureDock = () => {
    const dock = document.querySelector<HTMLElement>('.stage-dock');
    dockBox.current = dock?.offsetParent && dock.offsetWidth ? [dock.offsetLeft, dock.offsetTop, dock.offsetLeft + dock.offsetWidth, dock.offsetTop + dock.offsetHeight] : null;
  };

  /** a plate's screen box in a given view, at its laid-out place, with its ×N badge above and "+N more" (or Fold) below */
  const plateBox = (n: LayoutNode, k: number, tx: number, ty: number): Box => {
    const { w: cw, h: ch } = cardRef.current;
    const x = n.x * k + tx;
    const y = n.y * k + ty;
    return [x - (cw / 2) * k, y - (ch / 2) * k - (n.person.paths > 1 ? 22 * k : 0), x + (cw / 2) * k, y + (ch / 2) * k + (n.hiddenAncestors || foldRef.current.has(n.id) ? 46 * k : 0)];
  };

  /** where a plate's names and dates are inked, in screen pixels, in a given view */
  const inkBox = (n: LayoutNode, k: number, tx: number, ty: number): Box => {
    const { w: cw, h: ch } = cardRef.current;
    const ink = plateText(n.person, cw, ch, n.person.tags.some((t) => badgesRef.current[t]));
    const x0 = (n.x - cw / 2) * k + tx;
    const y0 = (n.y - ch / 2) * k + ty;
    return [x0 + 14 * k, y0 + ink.inkTop * k, x0 + (cw - 14) * k, y0 + ink.inkBottom * k];
  };

  /**
   * The corner dock ("What the lines mean", and a highlight's key) is part of the
   * frame, like the header: a framing keeps plates out from under it. Given a view
   * (k, tx, ty), returns it slid up or down by the least that clears the dock, while
   * the `keep` plates that were wholly in the open stone stay so. Where no slide
   * clears it (a dense tree packs plates every 30px), the dock may sit over a
   * plate's blank lower margin but never over its name or dates. `guard` limits
   * which plates must stay clear (all of them by default): framing a person or a
   * line guards just those it frames, and the dock is the frame's lower edge.
   */
  const clearDock = (k: number, tx: number, ty: number, keep: LayoutNode[], area: { w: number; h: number }, guard?: LayoutNode[]) => {
    measureDock();
    const d = dockBox.current;
    // no dock, or one wholly under the sheet, where nothing shows anyway
    if (!d || d[1] >= area.h) return { tx, ty, cost: 0 };
    const m = 8;
    const dock: Box = [d[0] - m, d[1] - m, d[2] + m, d[3] + m];
    const cover = (a: Box, b: Box) => Math.max(0, Math.min(a[2], b[2]) - Math.max(a[0], b[0])) * Math.max(0, Math.min(a[3], b[3]) - Math.max(a[1], b[1]));
    // only plates in the dock's column can meet it
    const near = (guard ?? layoutRef.current.nodes).filter((n) => {
      const b = plateBox(n, k, tx, ty);
      return b[0] < dock[2] && b[2] > dock[0];
    });
    const inView = (b: Box) => b[0] >= 0 && b[2] <= area.w && b[1] >= TOP && b[3] <= area.h;
    const held = keep.filter((n) => inView(plateBox(n, k, tx, ty)));
    // covered ink counts heavily, a covered blank margin a little, and so does every
    // pixel the view moves from where the framing wanted it
    const cost = (dy: number) => {
      let c = Math.abs(dy) * 40;
      for (const n of near) {
        const a = cover(plateBox(n, k, tx, ty + dy), dock);
        if (a) c += a / 2 + 100 * cover(inkBox(n, k, tx, ty + dy), dock);
      }
      return c;
    };
    let best = 0;
    let bestCost = cost(0);
    if (!bestCost) return { tx, ty, cost: 0 };
    const reach = Math.round(area.h * 0.22);
    for (let dy = -reach; dy <= reach; dy += 2) {
      if (!held.every((n) => inView(plateBox(n, k, tx, ty + dy)))) continue;
      const c = cost(dy);
      if (c < bestCost) {
        bestCost = c;
        best = dy;
      }
    }
    return { tx, ty: ty + best, cost: bestCost };
  };

  /** a plate's inked run across (names and dates), in world units from its centre */
  const inkSpan = (n: LayoutNode): [number, number] => {
    const { w: cw, h: ch } = cardRef.current;
    const t = plateText(n.person, cw, ch, n.person.tags.some((x) => badgesRef.current[x]));
    const wide = Math.max(...t.fitted.lines.map((l) => measureText(l, `650 ${t.fitted.size}px`)), t.dates ? measureText(t.dates, '400 16.5px') : 0);
    return [-cw / 2 + 14, Math.min(cw / 2 - 14, -cw / 2 + 14 + wide)];
  };

  /**
   * The first view: the first person near the top, with as many generations as stay
   * readable, in the open stone (left of an open panel, above an open sheet: "Back
   * to …" leaves the panel open). Returns the world point for the centre of the
   * scene and the zoom.
   *
   * Names stay at reading size (20px at k 0.9 and up). Where three generations are
   * too wide for that (a portrait iPad, a phone), the view holds k 0.9 and keeps
   * whole, in order, the first person, then their parents (or at least their names),
   * and centres the grandparents' names (not their plates' blank right ends) in what
   * is left, so any cropping falls evenly on both sides. Where they are too tall, it
   * shows two generations the same way.
   */
  const homeView = () => {
    const svg = svgRef.current;
    if (!svg) return null;
    const W = svg.clientWidth || window.innerWidth;
    const H = svg.clientHeight || window.innerHeight;
    const { w } = openStone();
    let { h } = openStone();
    // a wide dock along the bottom (a highlight's key, two or three rows of it) is the
    // open stone's lower edge, as it is for a line: the generations framed stay above
    // it, and only those beyond the frame pass under it, as under any edge
    measureDock();
    const d = dockBox.current;
    const wideDock = !!d && d[1] < h && d[2] - d[0] > w * 0.3;
    if (wideDock) h = Math.max(h / 2, d[1] - 8);
    const L = layoutRef.current;
    const { w: cw, h: ch } = cardRef.current;
    const side = W > 900 ? 40 : 14;
    const rows = (depth: number) => L.nodes.filter((n) => !n.ghost && n.depth <= depth);
    /** the world x run of some plates: whole, or (ink) from the first letter of a name to the end of the longest line */
    const run = (pts: LayoutNode[], ink: boolean) => {
      let x0 = Infinity;
      let x1 = -Infinity;
      for (const p of pts) {
        const [a, b] = ink ? inkSpan(p) : [-cw / 2, cw / 2];
        x0 = Math.min(x0, p.x + a);
        x1 = Math.max(x1, p.x + b);
      }
      return { x0, x1 };
    };
    const frame = (depth: number) => {
      const pts = rows(depth);
      if (!pts.length) return null;
      const { x0, x1 } = run(pts, false);
      // room above the first person for the era name
      const y0 = Math.min(...pts.map((p) => p.y)) - ch / 2 - 64;
      const y1 = Math.max(...pts.map((p) => p.y)) + ch / 2 + 70;
      const k = Math.min(1.05, w / (x1 - x0 + 2 * side), h / (y1 - y0));
      return { k, cx: (x0 + x1) / 2, y0, y1, pts, depth };
    };
    let f = frame(2);
    if (!f) return null;
    let cropped = false;
    if (f.k < READABLE_K) {
      const k = READABLE_K;
      if ((f.y1 - f.y0) * k > h) f = frame(1) ?? f;
      if (f.k < READABLE_K) {
        // the centre may move only so far that the nearer generations stay whole
        const half = w / 2 / k;
        let lo = -Infinity;
        let hi = Infinity;
        for (let d = 0; d < f.depth; d++) {
          for (const ink of [false, true]) {
            const r = run(rows(d), ink);
            const m = (ink ? 4 : side) / k;
            const l = Math.max(lo, r.x1 + m - half);
            const u = Math.min(hi, r.x0 - m + half);
            if (l <= u) {
              lo = l;
              hi = u;
              break;
            }
          }
        }
        const g = run(f.pts, true);
        const clamp = (x: number) => Math.min(hi, Math.max(lo, x));
        let cx = clamp((g.x0 + g.x1) / 2);
        // names are read from the left: where an even crop would cut the first
        // letters of the leftmost name, its start shows instead and the rightmost
        // name gives up its end, by no more than the slack a traced line allows
        const cut = cx - half - g.x0 + 4 / k;
        if (cut > 0 && g.x1 - (cx - cut + half) <= SLACK * cw) cx = clamp(cx - cut);
        f = { ...f, k, cx };
        cropped = true;
      }
    }
    const k0 = Math.min(1.1, Math.max(READABLE_K, f.k));
    // world y0 lands at the top edge of the scene; then the view steps clear of the
    // corner dock, keeping the framed generations in view. Rows of plates come every
    // 30px or so, so a slide alone can mean a long one: a slightly different zoom
    // (never below reading size) often finds a clear spot nearer the top. A view
    // already cropping at reading size keeps its zoom: any other would crop more.
    let best = { k: k0, tx: w / 2 - f.cx * k0, ty: -f.y0 * k0, cost: Infinity };
    for (const dk of cropped ? [0] : [0, -0.03, 0.03, -0.06, 0.06, -0.09, -0.12]) {
      const k = Math.min(1.1, Math.max(READABLE_K, k0 + dk));
      const c = clearDock(k, w / 2 - f.cx * k, -f.y0 * k, f.pts, { w, h }, wideDock ? f.pts : undefined);
      const cost = c.cost + Math.abs(k - k0) * 20000;
      if (cost < best.cost) best = { k, tx: c.tx, ty: c.ty, cost };
      if (!best.cost) break;
    }
    return { x: (W / 2 - best.tx) / best.k, y: (H / 2 - best.ty) / best.k, k: best.k };
  };

  const nBands = layout.bands.length;
  const stratumOf = (i: number) => (nBands <= 1 ? 0 : Math.round((i * 9) / (nBands - 1)));

  /* ---- camera ---- */
  useLayoutEffect(() => {
    const svg = svgRef.current!;
    const onTransform = (t: ZoomTransform) => {
      gRef.current?.setAttribute('transform', t.toString());
      const lod = LOD.find((l) => t.k <= l.max)!.cls;
      if (lod !== lodRef.current && wrapRef.current) {
        wrapRef.current.classList.remove(...LOD.map((l) => l.cls));
        wrapRef.current.classList.add(lod);
        lodRef.current = lod;
      }
      // --k sizes the far-zoom surname labels. Set it only on that group, only when
      // it is visible, and only when k moved noticeably: a custom property on the
      // scene root would restyle all ~1,000 elements on every frame.
      if (t.k <= 0.42 && surnameRef.current && Math.abs(t.k - lastK.current) / lastK.current > 0.06) {
        surnameRef.current.style.setProperty('--k', String(t.k));
        lastK.current = t.k;
      }
      positionEraLabels(t);
      window.clearTimeout(cullTimer.current);
      cullTimer.current = window.setTimeout(() => cullSurnames(t), 90);
    };
    // a tooltip names the plate under the pointer; once the view moves it would name
    // the wrong one, so any flight, pan or gesture puts it away
    cameraRef.current = createCamera(svg, onTransform, () => reducedRef.current, () => onHoverRef.current(undefined));
    const first = () => {
      // a link that opens on a person has already placed the camera
      if (placed.current) return;
      const f = homeView();
      if (f) cameraRef.current?.jumpTo(f.x, f.y, f.k, 0.5, 0.5);
    };
    first();
    requestAnimationFrame(first);
    // plaque sizes change with the breakpoint and once the display face arrives;
    // the dock changes size with a highlight's key and hides under the sheet
    const dock = document.querySelector<HTMLElement>('.stage-dock');
    const remeasure = () => {
      labelSize.current.clear();
      measureDock();
      if (cameraRef.current) positionEraLabels(cameraRef.current.current());
    };
    const ro = dock && typeof ResizeObserver !== 'undefined' ? new ResizeObserver(remeasure) : null;
    if (dock) ro?.observe(dock);
    measureDock();
    window.addEventListener('resize', remeasure);
    void document.fonts?.ready.then(remeasure);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Tab') tabbedAt = performance.now();
    };
    document.addEventListener('keydown', onKey, true);
    return () => {
      window.removeEventListener('resize', remeasure);
      document.removeEventListener('keydown', onKey, true);
      ro?.disconnect();
      cameraRef.current?.cancel();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /**
   * Era names. Every layer in view carries its name: at the top of the visible part
   * of the layer on the left edge if that is clear, else on the right edge, else the
   * name alone (no years), then the name alone set narrower, and only then lower in
   * the layer or in a gap between plates. Clear means clear of every plate (with its
   * ×N badge and "+N more"), the "other possible parents" notes, the corner dock, the
   * panel or sheet, the names already placed and, at far zoom, the dots and the
   * surnames showing. A layer only a sliver of which is in view keeps no name.
   */
  const positionEraLabels = (t: ZoomTransform) => {
    const el = eraRef.current;
    const svg = svgRef.current;
    if (!el || !svg) return;
    const kids = el.children;
    const L = layoutRef.current;
    const bands = L.bands;
    const { w: cardW, h: cardH } = cardRef.current;
    // the open stone: left of the panel, above the sheet
    const area = openStone();
    const right = area.w;
    const bottom = area.h;
    const obstacles: Box[] = [];
    if (t.k > 0.42) {
      const cw = (cardW / 2) * t.k;
      const ch = (cardH / 2) * t.k;
      const near = t.k > 1.35;
      for (const n of L.nodes) {
        const p = posRef.current.get(n.id);
        const x = (p ? p.x.get() : n.x) * t.k + t.x;
        const y = (p ? p.y.get() : n.y) * t.k + t.y;
        // the ×N badge hangs above a plate; "+N more" (or Fold) below; a thumbnail beside it up close
        const box: Box = [x - cw, y - ch - (n.person.paths > 1 ? 22 * t.k : 0), x + cw + (near && n.person.mediaIds.length ? 60 * t.k : 0), y + ch + (n.hiddenAncestors || foldRef.current.has(n.id) ? 46 * t.k : 0)];
        if (box[2] < 0 || box[0] > right || box[3] < 0 || box[1] > bottom) continue;
        obstacles.push(box);
      }
      for (const a of altNotesRef.current) obstacles.push([(a.x - 88) * t.k + t.x, (a.y - 15) * t.k + t.y, (a.x + 88) * t.k + t.x, (a.y + 13) * t.k + t.y]);
    } else {
      // far: the dots, and the surnames the cull left showing
      for (const n of L.nodes) {
        const p = posRef.current.get(n.id);
        const x = (p ? p.x.get() : n.x) * t.k + t.x;
        const y = (p ? p.y.get() : n.y) * t.k + t.y;
        if (x < -20 || x > right + 20 || y < -20 || y > bottom + 20) continue;
        obstacles.push([x - 6, y - 6, x + 6, y + 6]);
      }
      for (const s of surnameRef.current?.querySelectorAll<SVGGElement>('g.surname') ?? []) {
        if (s.style.display === 'none') continue;
        const n = L.byId.get(s.dataset.id!);
        const p = posRef.current.get(s.dataset.id!);
        if (n && p) obstacles.push(surnameBox(n, p.x.get() * t.k + t.x, p.y.get() * t.k + t.y));
      }
    }
    if (dockBox.current) obstacles.push(dockBox.current);
    const hits = (x: number, y: number, w: number, h: number) => obstacles.find(([a, b, c, d]) => x < c + 4 && x + w > a - 4 && y < d + 4 && y + h > b - 4);
    /** the highest clear top for a w×h name at x, from `lo` down to `last` */
    const scan = (x: number, w: number, h: number, lo: number, last: number) => {
      for (let y = lo; y <= last; ) {
        const hit = hits(x, y, w, h);
        if (!hit) return y;
        y = Math.max(y + 2, hit[3] + 4); // jump below what it hit
      }
      return null;
    };
    for (let i = 0; i < bands.length && i < kids.length; i++) {
      const b = bands[i];
      const node = kids[i] as HTMLElement;
      const base = `era-label${b.era.mist ? ' era-mist' : ''}`;
      const lo = Math.max(b.y0 * t.k + t.y + 8, TOP);
      // the deepest layer's stone runs on below the tree (see .strata), and so does its name
      const hi = Math.min(i === bands.length - 1 ? Infinity : b.y1 * t.k + t.y, bottom) - 6;
      const fits = ERA_FIT.map((v) => eraSize(i, v, node, base));
      const lx = fits[0][0];
      if (hi - lo < Math.min(...fits.map((f) => f[2]))) {
        node.style.display = 'none';
        continue;
      }
      type Spot = { v: number; side: 'left' | 'right' | 'gap'; x: number; y: number };
      const xFor = (v: number, side: 'left' | 'right') => (side === 'left' ? lx : right - lx - fits[v][1]);
      const tryAt = (v: number, side: 'left' | 'right', last: number): Spot | null => {
        const [, w, h] = fits[v];
        const x = xFor(v, side);
        if (x < lx) return null;
        const y = scan(x, w, h, lo, Math.min(last, hi - h));
        return y === null ? null : { v, side, x, y };
      };
      // the fullest form that fits, on the left edge where it can
      const order: Array<[number, 'left' | 'right']> = [];
      for (let v = 0; v < ERA_FIT.length; v++) for (const side of ['left', 'right'] as const) order.push([v, side]);
      let spot: Spot | null = null;
      // near the top of the layer first (no drifting to mid-layer), then anywhere in it
      const nearLast = lo + Math.max(64, 0.35 * (hi - lo));
      for (const last of [nearLast, hi]) {
        for (const [v, side] of order) if ((spot = tryAt(v, side, last))) break;
        if (spot) break;
      }
      // a gap between plates, in the shorter forms
      if (!spot) {
        for (let v = 1; v < ERA_FIT.length && !spot; v++) {
          const [, w, h] = fits[v];
          const xs = obstacles.flatMap(([a, , c]) => [c + 12, a - 12 - w]).filter((x) => x >= lx && x + w <= right - lx);
          for (const x of xs) {
            const y = scan(x, w, h, lo, hi - h);
            if (y !== null && (!spot || y < spot.y)) spot = { v, side: 'gap', x, y };
          }
        }
      }
      // nowhere clear: the narrowest form where it covers least, rather than no name at all
      if (!spot) {
        const v = ERA_FIT.length - 1;
        const [, w, h] = fits[v];
        let best = Infinity;
        for (const side of ['left', 'right'] as const) {
          const x = xFor(v, side);
          for (let y = lo; y <= hi - h; y += 4) {
            const cover = obstacles.reduce((s, [a, bb, c, d]) => s + Math.max(0, Math.min(c, x + w) - Math.max(a, x)) * Math.max(0, Math.min(d, y + h) - Math.max(bb, y)), 0);
            if (cover < best) {
              best = cover;
              spot = { v, side, x, y };
            }
          }
        }
      }
      if (!spot) {
        node.style.display = 'none';
        continue;
      }
      const cls = `${base}${ERA_FIT[spot.v]}${spot.side === 'right' ? ' era-right' : ''}`;
      if (node.className !== cls) node.className = cls;
      node.style.display = '';
      node.style.transform = `translate(${Math.round(spot.x - lx)}px, ${Math.round(spot.y)}px)`;
      // names below keep clear of this one
      obstacles.push([spot.x, spot.y, spot.x + fits[spot.v][1], spot.y + fits[spot.v][2]]);
    }
  };

  /** an era name's [left, width, height] in a given form, measured once per breakpoint and font */
  const eraSize = (i: number, v: string, node: HTMLElement, base: string) => {
    const key = `${i}${v}`;
    let s = labelSize.current.get(key);
    if (!s || !s[1]) {
      const cls = node.className;
      const display = node.style.display;
      node.className = base + v;
      node.style.display = '';
      s = [node.offsetLeft, node.offsetWidth, node.offsetHeight];
      node.className = cls;
      node.style.display = display;
      labelSize.current.set(key, s);
    }
    return s;
  };

  /** far zoom: hide surname labels that would collide on screen (greedy, by priority) */
  const cullSurnames = (t: ZoomTransform) => {
    const g = surnameRef.current;
    if (!g) return;
    if (t.k > 0.42) return;
    g.style.setProperty('--k', String(t.k));
    lastK.current = t.k;
    const els = [...g.querySelectorAll<SVGGElement>('g.surname')];
    const taken: Box[] = [];
    // a surname never covers someone else's dot
    const dots: Array<{ id: string; box: Box }> = [];
    for (const n of layoutRef.current.nodes) {
      const p = posRef.current.get(n.id);
      if (!p) continue;
      const x = p.x.get() * t.k + t.x;
      const y = p.y.get() * t.k + t.y;
      dots.push({ id: n.id, box: [x - 5, y - 5, x + 5, y + 5] });
    }
    const items = els
      .map((el) => {
        const id = el.dataset.id!;
        const n = layoutRef.current.byId.get(id);
        const p = posRef.current.get(id);
        if (!n || !p) return null;
        return { el, n, box: surnameBox(n, p.x.get() * t.k + t.x, p.y.get() * t.k + t.y) };
      })
      .filter(Boolean) as Array<{ el: SVGGElement; n: LayoutNode; box: Box }>;
    items.sort((a, b) => Number(a.n.ghost) - Number(b.n.ghost) || a.n.depth - b.n.depth);
    for (const it of items) {
      const [x0, y0, x1, y1] = it.box;
      const over = ([a, b, c, d]: Box) => x0 < c && x1 > a && y0 < d && y1 > b;
      const hit = taken.some(over) || dots.some((d) => d.id !== it.n.id && over(d.box));
      it.el.style.display = hit ? 'none' : '';
      if (!hit) taken.push(it.box);
    }
    // the era names step around the surnames now showing
    positionEraLabels(t);
  };

  useEffect(() => {
    const cam = cameraRef.current;
    if (!cam) return;
    positionEraLabels(cam.current());
    const t = window.setTimeout(() => cullSurnames(cam.current()), 700);
    // zooming out stops where the whole tree fits, not at a speck
    const floor = () => {
      const svg = svgRef.current;
      if (!svg || !layout.nodes.length) return;
      const ys = layout.nodes.map((n) => n.y);
      const tall = Math.max(...ys) - Math.min(...ys) + 2 * props.cardH;
      const fit = Math.min((svg.clientWidth || window.innerWidth) / layout.width, (svg.clientHeight || window.innerHeight) / tall);
      cam.setMinZoom(Math.max(0.02, Math.min(READABLE_K, fit * 0.9)));
    };
    floor();
    window.addEventListener('resize', floor);
    return () => {
      window.clearTimeout(t);
      window.removeEventListener('resize', floor);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [layout]);

  /**
   * A highlight turned on after someone was framed: its key appears along the bottom
   * of the stone and may cover the opened person or a plate of the traced line. The
   * view slides up by just enough to clear them (no zoom change; instant under calm
   * motion), never so far that the highest of them leaves the top.
   */
  const prevLens = useRef(props.lens);
  const keyClearRef = useRef<() => void>(() => {});
  keyClearRef.current = () => {
    const cam = cameraRef.current;
    if (!cam) return;
    measureDock();
    const d = dockBox.current;
    if (!d) return;
    const t = cam.current();
    const area = openStone();
    const L = layoutRef.current;
    const m = 8;
    let need = 0;
    let top = Infinity;
    for (const id of new Set([props.selectedId, ...props.pathIds])) {
      const n = id ? L.byId.get(id) : undefined;
      if (!n) continue;
      const b = plateBox(n, t.k, t.x, t.y);
      // only plates in sight, on the open stone
      if (b[3] <= TOP || b[1] >= area.h || b[2] <= 0 || b[0] >= area.w) continue;
      top = Math.min(top, b[1]);
      if (b[0] < d[2] + m && b[2] > d[0] - m && b[3] > d[1] - m && b[1] < d[3]) need = Math.max(need, b[3] - (d[1] - m));
    }
    need = Math.min(need, top - TOP);
    if (need > 1) void cam.panBy(0, -need, 420);
  };
  useEffect(() => {
    const was = prevLens.current;
    prevLens.current = props.lens;
    if (was !== 'none' || props.lens === 'none') return;
    // once the key is laid out
    const raf = requestAnimationFrame(() => keyClearRef.current());
    return () => cancelAnimationFrame(raf);
  }, [props.lens]);

  /* ---- animated positions: new nodes grow out of their child ---- */
  const pos = posRef.current;
  const childOf = new Map<string, string>();
  for (const l of layout.links) if (!l.extra) childOf.set(l.parent, l.child);
  const firstPaint = pos.size === 0;
  for (const n of layout.nodes) {
    if (pos.has(n.id)) continue;
    // first paint: everything in place; later: newly revealed ancestors grow out of their child
    const c = firstPaint ? undefined : childOf.get(n.id);
    const cp = c ? pos.get(c) : undefined;
    pos.set(n.id, { x: motionValue(cp ? cp.x.get() : n.x), y: motionValue(cp ? cp.y.get() : n.y) });
  }
  useEffect(() => {
    const anims: Array<{ stop: () => void; finished: Promise<unknown> }> = [];
    for (const n of layout.nodes) {
      const p = pos.get(n.id)!;
      if (reducedMotion) {
        p.x.set(n.x);
        p.y.set(n.y);
      } else {
        const spring = { type: 'spring' as const, stiffness: 120, damping: 20, mass: 1 };
        if (p.x.get() !== n.x) anims.push(animate(p.x, n.x, spring));
        if (p.y.get() !== n.y) anims.push(animate(p.y, n.y, spring));
      }
    }
    // after "+N more": make room for the branch as it grows out
    const unfolded = unfoldRef.current;
    unfoldRef.current = null;
    if (unfolded) frameUnfold(unfolded);
    // the era names (and far-zoom surnames) keep clear of plates on the move, and
    // settle again where the springs come to rest: a name placed against the old
    // positions would sit on a plate that has since arrived
    const cam = cameraRef.current;
    let live = true;
    let raf = 0;
    const settle = () => {
      if (!live || !cam) return;
      positionEraLabels(cam.current());
      cullSurnames(cam.current());
    };
    if (anims.length) {
      const follow = () => {
        if (!live || !cam) return;
        positionEraLabels(cam.current());
        raf = requestAnimationFrame(follow);
      };
      raf = requestAnimationFrame(follow);
      void Promise.all(anims.map((a) => a.finished)).then(() => {
        cancelAnimationFrame(raf);
        settle();
      });
    } else settle();
    return () => {
      live = false;
      cancelAnimationFrame(raf);
      anims.forEach((a) => a.stop());
    };
  }, [layout, reducedMotion, pos]);

  /**
   * After "+N more" the person's parents grow out beneath them, often below the edge
   * of the view or under the corner dock. Slide the view by the least that shows the
   * person and that first generation whole in the open stone, clear of the dock (the
   * person kept at the top when both won't fit), and leaves no plate under the dock.
   */
  const frameUnfold = (id: string) => {
    const cam = cameraRef.current;
    const L = layoutRef.current;
    const n = L.byId.get(id);
    if (!cam || !n || n.hiddenAncestors) return;
    const t = cam.current();
    if (t.k <= 0.42) return; // far zoom: the whole branch is in sight already
    const area = openStone();
    const group = [n, ...L.links.filter((l) => l.child === id && !l.extra).map((l) => L.byId.get(l.parent)!).filter(Boolean)];
    const boxes = group.map((g) => plateBox(g, t.k, t.x, t.y));
    const bb: Box = [Math.min(...boxes.map((b) => b[0])), Math.min(...boxes.map((b) => b[1])), Math.max(...boxes.map((b) => b[2])), Math.max(...boxes.map((b) => b[3]))];
    const m = 16;
    const top = TOP + m;
    let bottom = area.h - m;
    measureDock();
    const d = dockBox.current;
    if (d && bb[0] < d[2] + m) bottom = Math.min(bottom, d[1] - m);
    let dy = 0;
    if (bb[3] - bb[1] <= bottom - top) dy = bb[3] > bottom ? bottom - bb[3] : bb[1] < top ? top - bb[1] : 0;
    else dy = top - boxes[0][1];
    let dx = 0;
    if (bb[2] - bb[0] <= area.w - 2 * m) dx = bb[2] > area.w - m ? area.w - m - bb[2] : bb[0] < m ? m - bb[0] : 0;
    // too wide (a phone): from the left edge (the father's side, names read from the
    // left) as far as the person stays whole, else the person centred
    else if (boxes[0][2] + (m - bb[0]) <= area.w - m) dx = m - bb[0];
    else dx = area.w / 2 - (boxes[0][0] + boxes[0][2]) / 2;
    const c = clearDock(t.k, t.x + dx, t.y + dy, group, area);
    dx = c.tx - t.x;
    dy = c.ty - t.y;
    if (Math.abs(dx) > 1 || Math.abs(dy) > 1) void cam.panBy(dx, dy, 700);
  };

  const worldPos = (id: string) => {
    const n = layoutRef.current.byId.get(id);
    if (!n) return null;
    return { x: n.x, y: n.y };
  };

  /**
   * The open stone: the part of the scene, in scene pixels, not covered by the
   * reading panel (wide screens) or the bottom sheet (narrow). The sheet is 64% of
   * the stage, or a 36% peek while a line is traced (see .pane.tracing in base.css),
   * or 94% when the reader has pulled it up; then the framing still sets the person
   * at the top, ready for when the sheet comes back down.
   */
  const openStone = () => {
    const svg = svgRef.current!;
    const w = svg.clientWidth || window.innerWidth;
    const h = svg.clientHeight || window.innerHeight;
    const pane = document.querySelector<HTMLElement>('.pane:not(.guide)') ?? document.querySelector<HTMLElement>('.pane');
    if (!pane) return { w, h, paneW: 0, sheetH: 0 };
    // wide screens, and short ones at any width (a phone on its side), open the panel at the side
    if (sidePanel()) {
      const paneW = pane.offsetWidth || 440;
      return { w: w - paneW, h, paneW, sheetH: 0 };
    }
    const share = pane.classList.contains('expanded') ? 0.94 : pane.classList.contains('tracing') ? 0.36 : 0.64;
    const sheetH = h * share;
    return { w, h: h - sheetH, paneW: 0, sheetH };
  };

  /** keyboard focus on a plate (or its "+N more") outside the open stone slides it into view */
  const revealRef = useRef<(el: Element) => void>(() => {});
  revealRef.current = (el: Element) => {
    const cam = cameraRef.current;
    const svg = svgRef.current;
    if (!cam || !svg) return;
    const face = el.matches('.person') ? el.querySelector('.card-bg') : el;
    let r = (face ?? el).getBoundingClientRect();
    if (!r.width) r = el.getBoundingClientRect();
    const s = svg.getBoundingClientRect();
    const a = openStone();
    const m = 24;
    const [left, right, top, bottom] = [s.left + m, s.left + a.w - m, s.top + m, s.top + a.h - m];
    // and clear of the corner dock
    const d = document.querySelector('.stage-dock')?.getBoundingClientRect();
    const floor = d && d.width && r.left < d.right + m ? Math.min(bottom, d.top - m) : bottom;
    const dx = r.left < left ? left - r.left : r.right > right ? right - r.right : 0;
    const dy = r.top < top ? top - r.top : r.bottom > floor ? floor - r.bottom : 0;
    if (dx || dy) void cam.panBy(dx, dy, 320);
  };
  const onReveal = useMemo(() => (el: Element) => revealRef.current(el), []);
  /**
   * Arrow keys walk the tree from a focused plate, as Tab does across it:
   *  - Down: their first parent drawn (further back; preferred before possible, father
   *    first), or their "+N more" when the branch is folded
   *  - Up: their child (toward the first person); from "+N more" or Fold, back to its plate
   *  - Left / Right: the nearest plate in the same generation on that side
   * The plate reached slides into the open stone, as one reached by Tab does.
   */
  const arrowRef = useRef<(id: string, key: string, from: 'plate' | 'more') => void>(() => {});
  arrowRef.current = (id, key, from) => {
    const L = layoutRef.current;
    const n = L.byId.get(id);
    const svg = svgRef.current;
    if (!n || !svg) return;
    const plate = (x: string) => svg.querySelector<SVGGElement>(`g.person[data-id="${CSS.escape(x)}"]`);
    let el: SVGGElement | null = null;
    if (from === 'more') {
      if (key === 'ArrowUp') el = plate(id);
    } else if (key === 'ArrowDown') {
      const ls = L.links.filter((l) => l.child === id);
      const first = ls.find((l) => !l.ghost && !l.extra) ?? ls.find((l) => !l.extra) ?? ls[0];
      el = first ? plate(first.parent) : svg.querySelector<SVGGElement>(`[data-for="${CSS.escape(id)}"]`);
    } else if (key === 'ArrowUp') {
      const down = L.links.find((l) => l.parent === id && !l.extra) ?? L.links.find((l) => l.parent === id);
      if (down) el = plate(down.child);
    } else if (key === 'ArrowLeft' || key === 'ArrowRight') {
      const dir = key === 'ArrowLeft' ? -1 : 1;
      let best: { id: string; d: number } | undefined;
      for (const m of L.nodes) {
        if (m.depth !== n.depth || m.id === id || (m.x - n.x) * dir <= 0) continue;
        const d = Math.abs(m.x - n.x) + Math.abs(m.y - n.y) / 2;
        if (!best || d < best.d) best = { id: m.id, d };
      }
      if (best) el = plate(best.id);
    }
    if (!el) return;
    el.focus({ preventScroll: true });
    revealRef.current(el);
  };
  const onArrow = useMemo(() => (id: string, key: string, from: 'plate' | 'more') => arrowRef.current(id, key, from), []);
  const onToggleRef = useRef(props.onToggle);
  onToggleRef.current = props.onToggle;
  /** "+N more": note who, so the view can make room for the branch once it is laid out */
  /** branches opened here with "+N more": each offers Fold to close it again */
  const [unfolded, setUnfolded] = useState<ReadonlySet<string>>(() => new Set());
  const onToggle = useMemo(
    () => (id: string, open: boolean) => {
      if (open) unfoldRef.current = id;
      setUnfolded((s) => {
        const next = new Set(s);
        if (open) next.add(id);
        else next.delete(id);
        return next;
      });
      // the control pressed goes away with the fold or unfold: keyboard focus stays
      // on the plate it belongs to rather than dropping to the page
      const had = document.activeElement;
      window.setTimeout(() => {
        if (had && had !== document.body && !had.isConnected) svgRef.current?.querySelector<SVGGElement>(`g.person[data-id="${CSS.escape(id)}"]`)?.focus({ preventScroll: true });
      }, 60);
      onToggleRef.current(id, open);
    },
    [],
  );
  // Fold shows on a branch opened with "+N more" while it is still open, and not
  // while the opened person or the traced line lies within it (folding would take
  // them off the stone)
  const foldable = useMemo(() => {
    const out = new Set<string>();
    if (!unfolded.size) return out;
    const up = new Map<string, string[]>();
    for (const l of layout.links) (up.get(l.child) ?? up.set(l.child, []).get(l.child)!).push(l.parent);
    for (const id of unfolded) {
      const n = layout.byId.get(id);
      if (!n || n.hiddenAncestors || !up.has(id)) continue;
      const seen = new Set<string>();
      const stack = [...up.get(id)!];
      let held = false;
      while (stack.length && !held) {
        const x = stack.pop()!;
        if (seen.has(x)) continue;
        seen.add(x);
        held = x === props.selectedId || props.pathIds.has(x);
        stack.push(...(up.get(x) ?? []));
      }
      if (!held) out.add(id);
    }
    return out;
  }, [unfolded, layout, props.selectedId, props.pathIds]);
  foldRef.current = foldable;
  /** the plate whose "+N more" or Fold has keyboard focus: its face above the plates wears the ring */
  const [stubFocus, setStubFocus] = useState<string | null>(null);

  /**
   * Opening someone above the sheet (narrow screens): where their plate's centre
   * goes, in scene pixels. They sit at the top of the open stone with their parents
   * beneath. Where the parents won't fit whole beneath them at reading size (the
   * sheet leaves ~330px on a portrait iPad), the person goes to the very top; and if
   * a parent's name would still be under the sheet, higher, their plate's blank top
   * margin passing under the header, so long as their own name stays in sight (it
   * heads the sheet too). The person whole comes before their parents' dates and
   * plates; their parents' names come before the person's top margin. Across, the
   * parents' names are centred where the person stays whole, the leftmost name
   * keeping its start where that costs the rightmost no more than a traced line's
   * slack.
   */
  const sheetFrame = (n: LayoutNode, k: number, area: { w: number; h: number }) => {
    const { w: cw, h: ch } = cardRef.current;
    const L = layoutRef.current;
    const parents = L.links
      .filter((l) => l.child === n.id && !l.ghost)
      .map((l) => L.byId.get(l.parent))
      .filter((p): p is LayoutNode => !!p && p.y > n.y);
    /** below a plate's top edge (world units): its whole plate, its dates, its names; and its first name line's top */
    const off = (m: LayoutNode) => {
      const t = plateText(m.person, cw, ch, m.person.tags.some((x) => badgesRef.current[x]));
      const last = t.nameY + (t.fitted.lines.length - 1) * t.LINE;
      return { plate: ch, dates: (t.dates ? last + t.DATES : last) + 5, name: last + 5, nameTop: t.nameY - 15 };
    };
    // the lowest the parents' plates, dates or names reach, below the person's plate top (scene pixels)
    const reach = (lvl: 'plate' | 'dates' | 'name') => Math.max(...parents.map((p) => (p.y - n.y) * k + off(p)[lvl] * k));
    const bottom = area.h - 4;
    let top = CLEAR_ABOVE;
    if (parents.length && top + reach('plate') > bottom) {
      // the person's whole plate (and its ×N) in sight; or only their name
      const whole = 6 + (n.person.paths > 1 ? 22 * k : 0);
      const named = 4 - off(n).nameTop * k;
      const lvl = (['plate', 'dates', 'name'] as const).find((l) => bottom - reach(l) >= whole);
      if (lvl === 'plate') top = Math.min(CLEAR_ABOVE, bottom - reach('plate'));
      else if (lvl) top = whole;
      else top = Math.max(named, bottom - reach('name'));
    }
    // across: the person's whole plate in the open stone, the parents' names centred within that
    let x = area.w / 2;
    if (parents.length) {
      const m = 4;
      const lo = (cw / 2) * k + m;
      const hi = area.w - (cw / 2) * k - m;
      let i0 = Infinity;
      let i1 = -Infinity;
      for (const p of [n, ...parents]) {
        const [a, b] = inkSpan(p);
        i0 = Math.min(i0, (p.x - n.x + a) * k);
        i1 = Math.max(i1, (p.x - n.x + b) * k);
      }
      const clamp = (v: number) => (lo <= hi ? Math.min(hi, Math.max(lo, v)) : area.w / 2);
      x = clamp(area.w / 2 - (i0 + i1) / 2);
      const cut = 4 - (x + i0);
      if (cut > 0 && x + cut + i1 - area.w <= SLACK * cw * k) x = clamp(x + cut);
    }
    return { x, y: top + (ch / 2) * k };
  };

  /** how far below a person (world units) the bottom of what focus shows with them reaches,
   *  less a plate: their lowest drawn preferred parent, and any "+N more" under them or it */
  const parentsDrop = (id: string) => {
    const L = layoutRef.current;
    const n = L.byId.get(id);
    // "+N more" (or Fold) hangs this far below a plate
    const under = (m: LayoutNode) => (m.hiddenAncestors || foldRef.current.has(m.id) ? STUB_DROP : 0);
    let drop = n ? under(n) : 0;
    for (const l of L.links) {
      if (l.child !== id || l.ghost) continue;
      const p = L.byId.get(l.parent);
      if (n && p) drop = Math.max(drop, p.y - n.y + under(p));
    }
    return drop;
  };

  useImperativeHandle(props.handleRef, () => ({
    camera: () => cameraRef.current,
    worldPos,
    home: async () => {
      const f = homeView();
      if (!f || !cameraRef.current) return;
      placed.current = true;
      await cameraRef.current.flyTo(f.x, f.y, f.k, { fx: 0.5, fy: 0.5 });
    },
    focus: async (id: string, k = 1.1, instant = false) => {
      const n = layoutRef.current.byId.get(id);
      if (!n || !cameraRef.current) return;
      placed.current = true;
      let kk = Math.max(READABLE_K, k);
      let fx = 0.5;
      let fy = 0.24;
      if (sidePanel()) {
        // a little left of centre; where the panel leaves less room (a short screen,
        // a panel of 55% of the width), centred in the open stone left of it
        const W = svgRef.current?.clientWidth || window.innerWidth;
        const open = openStone().w;
        fx = W * 0.4 + (props.cardW / 2) * kk + 16 > open ? open / 2 / W : 0.4;
        fy = 0.45;
      } else {
        const area = openStone();
        if (area.sheetH) {
          // the sheet covers the lower stage, and a person's parents are drawn below
          // them: set the person at the top of the open stone with the parents
          // beneath, easing toward reading size if that is what it takes to show them
          const drop = parentsDrop(id);
          if (drop) kk = Math.max(READABLE_K, Math.min(kk, (area.h - CLEAR_ABOVE - CLEAR_BELOW) / (drop + props.cardH)));
          const at = sheetFrame(n, kk, area);
          fx = at.x / (svgRef.current?.clientWidth || window.innerWidth);
          fy = at.y / (area.h + area.sheetH);
        }
      }
      // and clear of the corner dock (a highlight's key stays there with someone open)
      {
        const svg = svgRef.current!;
        const W = svg.clientWidth || window.innerWidth;
        const H = svg.clientHeight || window.innerHeight;
        const L = layoutRef.current;
        const keep = [n, ...L.links.filter((l) => l.child === id && !l.extra).map((l) => L.byId.get(l.parent)!).filter(Boolean)];
        const c = clearDock(kk, W * fx - n.x * kk, H * fy - n.y * kk, keep, openStone(), keep);
        fy = (c.ty + n.y * kk) / H;
      }
      if (instant) cameraRef.current.jumpTo(n.x, n.y, kk, fx, fy);
      else await cameraRef.current.flyTo(n.x, n.y, kk, { fx, fy });
    },
    fit: async (ids, opts = {}) => {
      const cam = cameraRef.current;
      const L = layoutRef.current;
      const nodesOf = (xs: string[]) => xs.map((id) => L.byId.get(id)).filter(Boolean) as LayoutNode[];
      if (!cam || !nodesOf(ids).length) return;
      placed.current = true;
      const svg = svgRef.current!;
      const W = svg.clientWidth || window.innerWidth;
      const H = svg.clientHeight || window.innerHeight;
      const area = { ...openStone() };
      // a wide dock along the bottom (a highlight's key) is the open stone's lower
      // edge for a line; the small corner key is stepped around below (clearDock)
      measureDock();
      const d = dockBox.current;
      if (d && d[1] < area.h && d[2] - d[0] > area.w * 0.3) area.h = Math.max(area.h / 2, d[1] - 8);
      const maxK = opts.maxK ?? 1.1;
      const extent = (pts: LayoutNode[]) => ({
        x0: Math.min(...pts.map((n) => n.x)) - props.cardW / 2,
        x1: Math.max(...pts.map((n) => n.x)) + props.cardW / 2,
        y0: Math.min(...pts.map((n) => n.y)) - props.cardH / 2,
        y1: Math.max(...pts.map((n) => n.y)) + props.cardH / 2,
      });
      // the whole set, centred in the open stone with `pad` world units around it
      const pad = opts.pad ?? 120;
      const all = extent(nodesOf(ids));
      let k = Math.min(maxK, area.w / (all.x1 - all.x0 + 2 * pad), area.h / (all.y1 - all.y0 + 2 * pad));
      let cx = (all.x0 + all.x1) / 2;
      let cy = (all.y0 + all.y1) / 2;
      let fy = area.h / 2 / H;
      const a = opts.anchor ? L.byId.get(opts.anchor) : undefined;
      if (k < READABLE_K && a) {
        // Too long to read whole: hold reading size and frame the person with the
        // longest run of the line around them that fits. ids run from the oldest end
        // (index 0, lowest on the stone) to the first person (highest). Among runs of
        // equal length, prefer the one reaching back, so the person sits at the top
        // with the line going on beneath them.
        k = READABLE_K;
        const i = Math.max(0, ids.indexOf(a.id));
        const wide = sidePanel();
        const side = wide ? 48 : 8;
        // on a phone the run may overhang by a little: the rightmost plate loses some
        // of its right edge, never the start of a name (names are set from the left)
        const slack = wide ? 0 : SLACK * props.cardW * k;
        const room = area.h - CLEAR_ABOVE - CLEAR_BELOW;
        const reach = (area.w / 2 - side) / k;
        const line = nodesOf(ids);
        /**
         * where a run sits: centred across; down, the spare room goes where the line
         * goes on ('on'), or the run is set at the top or the bottom of the open stone
         */
        const place = (s: number, e: number, tucked: boolean, mode: 'on' | 'top' | 'bottom' = 'on') => {
          const run = nodesOf(ids.slice(s, e + 1));
          const ex = extent(run);
          // across: centre the run; if it overhangs, let the rightmost plate take it
          // (or the leftmost, when the rightmost is the person), never the person
          let x = (ex.x0 + ex.x1) / 2;
          if ((ex.x1 - ex.x0) * k > area.w - 2 * side) {
            const rightmost = run.reduce((p, q) => (q.x > p.x ? q : p));
            x = rightmost.id !== a.id ? ex.x0 + reach : ex.x1 - reach;
          }
          x = Math.min(a.x - props.cardW / 2 + reach, Math.max(a.x + props.cardW / 2 - reach, x));
          let y = (ex.y0 + ex.y1) / 2;
          let f = (CLEAR_ABOVE + area.h - CLEAR_BELOW) / 2 / H;
          if (mode === 'top' || (mode === 'on' && (tucked || s > 0))) {
            y = ex.y0;
            f = CLEAR_ABOVE / H;
          } else if (mode === 'bottom' || e < ids.length - 1) {
            y = ex.y1;
            f = (area.h - CLEAR_BELOW) / H;
          }
          // Every plate of the line in sight is whole across, or wholly out of sight:
          // none is cut by a side edge (a phone's run may still let its rightmost plate
          // overhang a little on the right, never on the left). Slide within the room
          // the run leaves to the nearest such spot.
          const cw = props.cardW / 2;
          const allowR = wide ? 0 : slack;
          const shown = line.filter((n) => {
            const top = (n.y - props.cardH / 2 - y) * k + f * H;
            return top < area.h && top + props.cardH * k > 0;
          });
          const sx = (wx: number, cx2: number) => (wx - cx2) * k + area.w / 2;
          const cuts = (cx2: number) =>
            shown.reduce((c, n) => {
              const l = sx(n.x - cw, cx2);
              const r = sx(n.x + cw, cx2);
              return c + ((l < -0.5 && r > 0.5) || (l < area.w - 0.5 && r > area.w + allowR + 0.5) ? 1 : 0);
            }, 0);
          // the run stays wholly inside the side margins
          const lo = ex.x1 - (area.w / 2 - side + allowR) / k;
          const hi = ex.x0 + (area.w / 2 - side) / k;
          if (lo <= hi) {
            const half = area.w / 2 / k;
            const xs = [x, lo, hi];
            for (const n of shown) xs.push(n.x - cw + half, n.x + cw - half - allowR / k, n.x + cw + half, n.x - cw - half);
            let bestX = x;
            let bestCuts = cuts(x);
            for (const c of xs) {
              const cc = Math.min(hi, Math.max(lo, c));
              const n = cuts(cc);
              if (n < bestCuts || (n === bestCuts && Math.abs(cc - x) < Math.abs(bestX - x))) {
                bestCuts = n;
                bestX = cc;
              }
            }
            x = bestX;
          }
          return { cx: x, cy: y, fy: f, cuts: cuts(x) };
        };
        // The longest run that fits, reaching back first, set so the spare room shows
        // the line going on; but no plate of the line in sight may be cut by a side
        // edge, so where that one is, the same run set at the top or the bottom of the
        // open stone (the cut plate then out of sight), else the next shorter run;
        // failing all, the longest run with the fewest cut.
        let best: ReturnType<typeof place> | undefined;
        let fallback: ReturnType<typeof place> | undefined;
        for (let n = ids.length; n >= 1 && !best; n--) {
          for (let s = Math.max(0, i - n + 1); s <= i && s + n <= ids.length && !best; s++) {
            const pts = nodesOf(ids.slice(s, s + n));
            if (pts.length < n) continue;
            const ex = extent(pts);
            if ((ex.x1 - ex.x0) * k > area.w - 2 * side + slack) continue;
            const tall = (ex.y1 - ex.y0) * k;
            const tries: Array<ReturnType<typeof place>> = [];
            if (tall <= room) for (const mode of ['on', 'top', 'bottom'] as const) tries.push(place(s, s + n - 1, false, mode));
            // or the bottom plate tucked a little under the sheet's edge, its name and
            // dates still showing, as the line runs on beneath it
            else if (area.sheetH && s !== i && tall - TUCK * props.cardH * k <= area.h - CLEAR_ABOVE) tries.push(place(s, s + n - 1, true));
            for (const at of tries) {
              if (!fallback || at.cuts < fallback.cuts) fallback = at;
              if (!at.cuts) {
                best = at;
                break;
              }
            }
          }
        }
        // nothing fits (the sheet pulled up): the person alone, set at the top
        const chosen = best ?? fallback ?? place(i, i, true);
        cx = chosen.cx;
        cy = chosen.cy;
        fy = chosen.fy;
      }
      // and clear of the corner dock (a highlight's key stays there while a line is traced)
      {
        const shown = nodesOf(ids).filter((n) => {
          const top = (n.y - props.cardH / 2 - cy) * k + fy * H;
          return top >= 0 && top + props.cardH * k <= area.h;
        });
        const c = clearDock(k, area.w / 2 - cx * k, fy * H - cy * k, shown, area, nodesOf(ids));
        fy = (c.ty + cy * k) / H;
      }
      await cam.flyTo(cx, cy, k, { fx: area.w / 2 / W, fy, duration: opts.duration });
    },
    screenPos: (id: string) => {
      const n = layoutRef.current.byId.get(id);
      const cam = cameraRef.current;
      if (!n || !cam) return null;
      const t = cam.current();
      const p = pos.get(id);
      const r = svgRef.current!.getBoundingClientRect();
      return { x: r.left + (p ? p.x.get() : n.x) * t.k + t.x, y: r.top + (p ? p.y.get() : n.y) * t.k + t.y, k: t.k };
    },
  }));

  const span = { x0: layout.minX - 60000, w: layout.width + 120000 };
  const mistBands = layout.bands.filter((b) => b.era.mist);
  // one note per alternate parent set where it leaves the preferred tree, placed
  // along its link at the first spot that covers no plate (or not at all)
  const altNotes = useMemo(() => {
    const cw = props.cardW / 2;
    const ch = props.cardH / 2;
    const taken: Array<[number, number, number, number]> = layout.nodes.map((n) => [n.x - cw - 6, n.y - ch - 16, n.x + cw + 6, n.y + ch + (n.hiddenAncestors ? 50 : 6)]);
    const out: Array<{ id: string; x: number; y: number }> = [];
    const seen = new Set<string>();
    for (const l of layout.links) {
      if (!l.ghost || l.extra || seen.has(l.child)) continue;
      const c = layout.byId.get(l.child);
      const p = layout.byId.get(l.parent);
      if (!c || c.ghost || !p) continue;
      seen.add(l.child);
      const y0 = c.y + ch;
      const y1 = p.y - ch;
      const my = (y0 + y1) / 2;
      for (const t of [0.5, 0.38, 0.62, 0.26, 0.74]) {
        const u = 1 - t;
        // the link's own cubic (see linkPath): (cx,y0) (cx,my) (px,my) (px,y1)
        const x = (u * u * u + 3 * u * u * t) * c.x + (3 * u * t * t + t * t * t) * p.x;
        const y = u * u * u * y0 + 3 * u * u * t * my + 3 * u * t * t * my + t * t * t * y1;
        const box: [number, number, number, number] = [x - 88, y - 15, x + 88, y + 13];
        if (taken.some(([a, b, cc, d]) => box[0] < cc && box[2] > a && box[1] < d && box[3] > b)) continue;
        taken.push(box);
        out.push({ id: l.id, x, y });
        break;
      }
    }
    return out;
  }, [layout, props.cardW, props.cardH]);
  altNotesRef.current = altNotes;
  return (
    <div ref={wrapRef} className={`scene lens-${props.lens}`}>
      <svg
        ref={svgRef}
        className="scene-svg"
        role="group"
        aria-label="Family tree"
        onClick={(e) => {
          // bare stone: the strata cover the whole svg, so a tap there lands on them
          // (a drag never ends in a click: the zoom behaviour swallows it)
          if (e.target === svgRef.current || (e.target as Element).closest?.('.strata')) props.onBackground();
        }}
      >
        <defs>
          <linearGradient id="mist-grad" x1="0" x2="0" y1="0" y2="1">
            <stop offset="0" stopColor="var(--mist)" stopOpacity="0" />
            <stop offset="0.35" stopColor="var(--mist)" stopOpacity="0.16" />
            <stop offset="1" stopColor="var(--mist)" stopOpacity="0.42" />
          </linearGradient>
          {/* the weathered face at the top of each layer */}
          <linearGradient id="face-grad" x1="0" x2="0" y1="0" y2="1">
            <stop offset="0" stopColor="#fff" stopOpacity="0.05" />
            <stop offset="0.45" stopColor="#fff" stopOpacity="0" />
            <stop offset="1" stopColor="#000" stopOpacity="0.12" />
          </linearGradient>
          {/* cleavage: long, nearly level hairlines split into the slate */}
          <pattern id="cleave" patternUnits="userSpaceOnUse" width="1400" height="300">
            <g className="grain">
              <path d="M0,22 C220,16 420,30 700,24 S1180,14 1400,22" strokeOpacity=".05" strokeWidth="1.2" />
              <path d="M0,71 C300,77 520,64 860,70 S1220,80 1400,71" strokeOpacity=".035" />
              <path d="M120,118 C360,112 610,124 980,116" strokeOpacity=".05" />
              <path d="M0,166 C260,172 640,158 1000,166 S1300,172 1400,166" strokeOpacity=".04" strokeWidth="1.4" />
              <path d="M480,203 C700,199 900,209 1260,201" strokeOpacity=".045" />
              <path d="M0,251 C340,246 700,258 1040,250 S1300,246 1400,251" strokeOpacity=".035" />
              <path d="M60,282 C200,280 330,285 520,281" strokeOpacity=".05" />
            </g>
          </pattern>
        </defs>
        <g ref={gRef}>
          <g className="strata" aria-hidden="true">
            <rect x={span.x0} width={span.w} y={-8000} height={8000} style={{ fill: 'var(--stratum-0)' }} />
            {layout.bands.map((b) => (
              <rect key={b.era.id} x={span.x0} width={span.w} y={b.y0} height={b.y1 - b.y0 + (b.index === nBands - 1 ? 6000 : 0)} className={`stratum stratum-${b.index}`} style={{ fill: `var(--stratum-${stratumOf(b.index)})` }} />
            ))}
            {layout.bands.map((b) => (
              <rect key={`f-${b.era.id}`} x={span.x0} width={span.w} y={b.y0} height={b.y1 - b.y0} fill="url(#face-grad)" />
            ))}
            <rect className="grain" x={span.x0} width={span.w} y={-8000} height={layout.height + 16000} fill="url(#cleave)" />
            {layout.bands.map((b) =>
              b.index ? (
                <g key={`l-${b.era.id}`}>
                  <line x1={span.x0} x2={span.x0 + span.w} y1={b.y0} y2={b.y0} className="stratum-edge" />
                  <line x1={span.x0} x2={span.x0 + span.w} y1={b.y0 + 2} y2={b.y0 + 2} className="stratum-edge-hi" />
                </g>
              ) : null,
            )}
            {mistBands.map((b) => (
              <rect key={`m-${b.era.id}`} className="mist" x={span.x0} width={span.w} y={b.y0 - 200} height={b.y1 - b.y0 + 6200} fill="url(#mist-grad)" />
            ))}
          </g>
          <g className="links" aria-hidden="true">
            {layout.links.map((l) => (
              <LinkPath key={l.id} link={l} pos={pos} cardH={props.cardH} onHover={props.onHover} inPath={props.pathIds.has(l.child) && props.pathIds.has(l.parent)} />
            ))}
          </g>
          {props.pathIds.size > 1 && (
            <g className="path-glow" aria-hidden="true">
              {layout.links
                .filter((l) => props.pathIds.has(l.child) && props.pathIds.has(l.parent))
                .map((l) => (
                  <LinkPath key={`g-${l.id}`} link={l} pos={pos} cardH={props.cardH} glow />
                ))}
            </g>
          )}
          <g className="surnames" ref={surnameRef} aria-hidden="true">
            {layout.nodes
              .filter((n) => familyName(n.person) && (!childOf.get(n.id) || familyName(data.people.get(childOf.get(n.id)!)) !== familyName(n.person)))
              .map((n) => (
                <SurnameLabel key={`s-${n.id}`} node={n} pos={pos.get(n.id)!} />
              ))}
          </g>
          {/* the people, grouped by era for assistive tech: "The railway years, group" */}
          <g className="nodes">
            {layout.bands.map((b) => {
              const here = layout.nodes.filter((n) => n.eraIndex === b.index);
              if (!here.length) return null;
              return (
                <g key={b.era.id} className="era-group" role="group" aria-label={b.era.label}>
                  {here.map((n) => (
                    <PersonNode
                      key={n.id}
                      node={n}
                      pos={pos.get(n.id)!}
                      cardW={props.cardW}
                      cardH={props.cardH}
                      era={b.era.label}
                      selected={props.selectedId === n.id}
                      hovered={props.hoverId === n.id}
                      inPath={props.pathIds.has(n.id)}
                      isRoot={n.id === data.b.meta.rootId}
                      thumb={n.person.mediaIds.length ? data.media.get(n.person.mediaIds[0])?.thumb : undefined}
                      badges={data.b.meta.badges}
                      onSelect={props.onSelect}
                      onHover={props.onHover}
                      onToggle={onToggle}
                      onReveal={onReveal}
                      onArrow={onArrow}
                      foldable={foldable.has(n.id)}
                      onStubFocus={setStubFocus}
                    />
                  ))}
                </g>
              );
            })}
          </g>
          {/* each plate's name says "a possible parent"; the notes are for the eye */}
          <g className="alt-notes" aria-hidden="true">
            {altNotes.map((a) => (
              <g key={`a-${a.id}`} className="alt-note" transform={`translate(${a.x},${a.y})`}>
                <rect x={-84} y={-13} width={168} height={24} rx={12} />
                <text textAnchor="middle" dy="4.5">other possible parents</text>
              </g>
            ))}
          </g>
          {/* "+N more" and Fold, above every plate (the buttons themselves are with their plates) */}
          <g className="stub-layer" aria-hidden="true">
            {layout.nodes
              .filter((n) => n.hiddenAncestors > 0 || foldable.has(n.id))
              .map((n) => (
                <StubFace
                  key={`st-${n.id}`}
                  node={n}
                  pos={pos.get(n.id)!}
                  cardW={props.cardW}
                  cardH={props.cardH}
                  fold={!n.hiddenAncestors}
                  focused={stubFocus === n.id}
                  badged={n.person.tags.some((t) => data.b.meta.badges[t])}
                  onToggle={onToggle}
                />
              ))}
          </g>
        </g>
      </svg>
      <div ref={eraRef} className="era-rail" aria-hidden="true">
        {/* each name on a soft backing of its own stratum, so a line running behind it passes under it */}
        {layout.bands.map((b) => (
          <div key={b.era.id} className={`era-label${b.era.mist ? ' era-mist' : ''}`} style={{ '--era-fill': `var(--stratum-${stratumOf(b.index)})` } as CSSProperties}>
            <span className="era-name">{b.era.label}</span>
            <span className="era-years">{eraYears(b.era.from, b.era.to)}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

/**
 * A plate's lettering: the name fitted between words, the dates beneath, the block
 * centred on the plate. Shared by the plate and by framings that keep its ink clear.
 */
function plateText(p: BundlePerson, w: number, h: number, badged = false) {
  // a lone surname standing in for an unknown first name reads as "[?] Lockwood"
  const name = p.placeholder && !p.surname && !/^(unknown|mrs)/i.test(p.name) ? `[?] ${p.name}` : p.name;
  const dates = shortSpan(p);
  // a person known only from family tradition or legend says so on the plate: at the
  // end of the dates line where it fits (and no society dots sit there), else in the
  // top-right corner, with the first name line kept clear of it
  const told = p.tier === 'legend' ? 'legend' : p.tier === 'tradition' ? 'tradition' : '';
  const toldW = told ? measureText(told, 'italic 400 16px') : 0;
  const toldOnDates = !!told && !badged && !!dates && measureText(dates, '400 16.5px') + 12 + toldW <= w - 28;
  const corner = (p.conflicts ? 20 : 0) + (told && !toldOnDates ? toldW + 10 : 0);
  // the disagreement mark sits in the top-right corner of the face; names keep clear of it
  const fitted = fitName(name, w - 28, w - 28 - corner, h >= 96 ? 3 : 2);
  // the block of name lines (LINE apart) and dates (DATES below) sits centred on the plate
  const LINE = 23;
  const DATES = 25;
  const block = (fitted.lines.length - 1) * LINE + (dates ? DATES : 0);
  // centre the inked box: ~14.5px of cap height above the first baseline, ~4.5px of descent below the last
  const nameY = Math.round(h / 2 - block / 2 + 5);
  const toldAt = !told ? null : toldOnDates ? { x: w - 14, y: nameY + block } : { x: w - 12 - (p.conflicts ? 24 : 0), y: 21 };
  return { fitted, dates, LINE, DATES, nameY, told, toldAt, inkTop: Math.min(nameY - 15, toldAt ? toldAt.y - 13 : Infinity), inkBottom: nameY + block + 5 };
}

let measureCtx: CanvasRenderingContext2D | null | undefined;
const measured = new Map<string, number>();
/** a run of plate lettering's width in the text face (canvas, cached) */
function measureText(text: string, font: string): number {
  const key = `${font}|${text}`;
  const hit = measured.get(key);
  if (hit !== undefined) return hit;
  if (measureCtx === undefined) measureCtx = typeof document !== 'undefined' ? document.createElement('canvas').getContext('2d') : null;
  const face = (typeof document !== 'undefined' && getComputedStyle(document.documentElement).getPropertyValue('--font-text').trim()) || 'sans-serif';
  let wd = text.length * 8.5;
  if (measureCtx) {
    measureCtx.font = `${font} ${face}`;
    wd = measureCtx.measureText(text).width;
  }
  measured.set(key, wd);
  return wd;
}

/**
 * What a plate says to assistive tech: everything its face shows, in words.
 * "Clara Penrose, grandmother, 1934 – 2011, The railway years, sources disagree"
 */
export function spokenName(p: BundlePerson, ghost: boolean, era?: string): string {
  // "c. 1150 – ?" is read as "about 1150, death unknown"
  const dates = shortSpan(p).replace(/^c\. /, 'about ').replace(/ – \?$/, ', death unknown');
  const relation = p.relation && p.relation !== 'root' ? p.relation : '';
  // a plate drawn as another possible parent is never stated as certain
  const kin = ghost ? (relation ? `possibly the ${relation}` : 'a possible ancestor') : relation;
  const told = p.tier === 'legend' ? 'legend' : p.tier === 'tradition' ? 'family tradition' : '';
  return [
    p.name,
    kin,
    dates,
    era,
    // the era may already be called "Legend"
    told && told !== era?.toLowerCase() ? told : '',
    p.conflicts ? 'sources disagree' : '',
    p.paths > 1 ? `reached by ${p.paths} lines` : '',
  ]
    .filter(Boolean)
    .join(', ');
}

/** a generational suffix is not a family name: "Jr." or "III" never labels a branch */
const SUFFIX = /^(?:jr|sr|jnr|snr|junior|senior)\.?$/i;
const NUMERAL = /^(?:II|III|IV|V|VI|VII|VIII)$/;
const isSuffix = (w: string) => SUFFIX.test(w) || NUMERAL.test(w);

/** The family name to show at far zoom: the surname without "Jr.", "Sr.", "III" and the like. */
export function familyName(p?: { name: string; surname?: string }): string | undefined {
  if (!p?.surname) return undefined;
  const kept = p.surname.split(/[\s,]+/).filter((w) => w && !isSuffix(w));
  if (kept.length) return kept.join(' ');
  // the surname field held only the suffix: take the last real word of the full name
  const words = p.name.split(/[\s,]+/).filter((w) => w && !isSuffix(w));
  return words.length > 1 ? words[words.length - 1] : undefined;
}

export function eraYears(from?: number, to?: number) {
  const f = (y: number) => (y < 0 ? `${-y} BC` : String(y));
  // one convention for every span: a spaced en dash, as in "1850 – 1900" and "1940 – now"
  if (from !== undefined && to !== undefined) return `${f(from)} – ${f(to)}`;
  if (from !== undefined) return `${f(from)} – now`;
  if (to !== undefined) return `before ${f(to)}`;
  return '';
}

const LinkPath = memo(function LinkPath(props: {
  link: LayoutLink;
  pos: Map<string, Pos>;
  cardH: number;
  inPath?: boolean;
  glow?: boolean;
  onHover?: (id: string | undefined, link?: LayoutLink) => void;
}) {
  const { link, pos } = props;
  const c = pos.get(link.child)!;
  const p = pos.get(link.parent)!;
  const fallback = useMotionValue(0);
  const d = useTransform([c?.x ?? fallback, c?.y ?? fallback, p?.x ?? fallback, p?.y ?? fallback], ([cx, cy, px, py]: number[]) => linkPath(cx, cy, px, py, props.cardH));
  if (!c || !p) return null;
  const cls = [
    'link',
    `tier-${link.tier}`,
    link.ghost ? 'ghost' : '',
    link.extra ? 'extra' : '',
    link.rel.status !== 'preferred' ? `status-${link.rel.status}` : '',
    link.rel.qualifier !== 'biological' ? `q-${link.rel.qualifier}` : '',
    props.inPath ? 'in-path' : '',
    props.glow ? 'glow' : '',
  ].join(' ');
  return (
    <g className="link-wrap">
      <motion.path d={d} className={cls} pathLength={props.glow ? 1 : undefined} />
      {!props.glow && props.onHover && (
        <motion.path d={d} className="link-hit" onPointerEnter={() => props.onHover!(undefined, link)} onPointerLeave={() => props.onHover!(undefined)} />
      )}
    </g>
  );
});

const SurnameLabel = memo(function SurnameLabel({ node, pos }: { node: LayoutNode; pos: Pos }) {
  return (
    <motion.g style={{ x: pos.x, y: pos.y }} className={`surname${node.ghost ? ' ghost' : ''}`} data-id={node.id}>
      {/* above its dot, not on it: the baseline sits 0.62em up, so the letters clear the dot */}
      <text className="surname-text" textAnchor="middle" dy="-0.62em">
        {familyName(node.person)}
      </text>
    </motion.g>
  );
});

const ARROWS = new Set(['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight']);

const PersonNode = memo(function PersonNode(props: {
  node: LayoutNode;
  pos: Pos;
  cardW: number;
  cardH: number;
  /** the era the person lived in, read out with their name */
  era: string;
  selected: boolean;
  hovered: boolean;
  inPath: boolean;
  isRoot: boolean;
  thumb?: string;
  badges: Record<string, { label: string; short?: string; color?: string }>;
  onSelect: (id: string) => void;
  onHover: (id: string | undefined) => void;
  onToggle: (id: string, open: boolean) => void;
  onReveal: (el: Element) => void;
  /** an arrow key on this plate (or its "+N more"): see arrowRef in Scene */
  onArrow: (id: string, key: string, from: 'plate' | 'more') => void;
  /** a branch opened here with "+N more": offer Fold beneath the plate */
  foldable: boolean;
  /** keyboard focus on this plate's "+N more" or Fold (its face, drawn above, shows it), or null */
  onStubFocus: (id: string | null) => void;
}) {
  const { node, pos, cardW: w, cardH: h } = props;
  const p = node.person;
  const badgeTags = p.tags.filter((t) => props.badges[t]);
  const cls = [
    'person',
    `tier-${p.tier}`,
    node.ghost ? 'ghost' : '',
    p.living ? 'living' : '',
    p.placeholder ? 'placeholder' : '',
    props.selected ? 'selected' : '',
    props.hovered ? 'hovered' : '',
    props.inPath ? 'in-path' : '',
    props.isRoot ? 'root' : '',
    p.hasDocuments ? 'has-docs' : 'no-docs',
    badgeTags.length ? 'has-badges' : 'no-badges',
    p.conflicts ? 'has-conflict' : '',
    node.clamped ? 'clamped' : '',
  ].join(' ');
  const { fitted, dates, LINE, DATES, nameY, told, toldAt } = plateText(p, w, h, badgeTags.length > 0);
  // the plate and its "+N more" are sibling buttons in one positioned group: a
  // button inside a button reads as one control, and its keys reach both
  return (
    <motion.g style={{ x: pos.x, y: pos.y }} className="pnode">
      <g
        className={cls}
        data-id={node.id}
        onPointerEnter={() => props.onHover(node.id)}
        onPointerLeave={() => props.onHover(undefined)}
        onClick={(e) => {
          e.stopPropagation();
          props.onSelect(node.id);
        }}
        role="button"
        tabIndex={0}
        aria-label={spokenName(p, node.ghost, props.era)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            props.onSelect(node.id);
          } else if (ARROWS.has(e.key)) {
            e.preventDefault();
            props.onArrow(node.id, e.key, 'plate');
          }
        }}
        onFocus={(e) => {
          // only for focus the reader moved with Tab: a tap focuses too, and a closing
          // panel hands focus back to its plate, and neither should move the view
          if (performance.now() - tabbedAt < 600 && (e.target as Element).matches(':focus-visible')) props.onReveal(e.target as Element);
        }}
      >
        <g className="lift">
          <circle className="dot" r={9} />
          <g className="card" transform={`translate(${-w / 2},${-h / 2})`}>
            {/* "you are here" on a traced line: a gold setting around the opened plate (stone.css) */}
            <rect className="card-ring" x={-7} y={-7} width={w + 14} height={h + 14} rx={11} />
            {/* keyboard focus: a Cut Stone ring outside the plate, clear of the gold edges */}
            <rect className="card-focus" x={-6} y={-6} width={w + 12} height={h + 12} rx={10} />
            {/* a soft, offset shadow from two stacked shapes: no per-card filters */}
            <rect className="card-shadow" x={-1} y={2} width={w + 2} height={h + 3} rx={8} opacity={0.22} />
            <rect className="card-shadow" x={0} y={2} width={w} height={h} rx={6} opacity={0.32} />
            <rect className="card-bg" width={w} height={h} rx={6} />
            <line className="card-hi" x1={6} x2={w - 6} y1={1.2} y2={1.2} />
            {fitted.lines.map((line, i) => (
              <text key={i} className="card-name" x={14} y={nameY + i * LINE} style={{ fontSize: fitted.size }}>
                {line}
              </text>
            ))}
            {dates && (
              <text className="card-dates" x={14} y={nameY + (fitted.lines.length - 1) * LINE + DATES}>
                {dates}
              </text>
            )}
            {toldAt && (
              <text className="card-told" x={toldAt.x} y={toldAt.y} textAnchor="end">
                {told}
              </text>
            )}
            {props.thumb && (
              <g className="card-thumb" transform={`translate(${w + 6},${-4})`}>
                <rect width={54} height={h + 8} rx={4} />
                <image href={props.thumb} x={3} y={3} width={48} height={h + 2} preserveAspectRatio="xMidYMid slice" />
              </g>
            )}
            {p.paths > 1 && (() => {
              // 16px, as "+N more" and the tier word: 14.4px at the reading-size floor
              const bw = Math.max(38, Math.ceil(measureText(`×${p.paths}`, '700 16px')) + 18);
              return (
                <g className="badge-multi" transform={`translate(${w - 6 - bw / 2},${-9})`}>
                  <title>{`Reached by ${p.paths} different lines`}</title>
                  <rect x={-bw / 2} y={-13} width={bw} height={26} rx={13} />
                  <text textAnchor="middle" dy="0.36em">×{p.paths}</text>
                </g>
              );
            })()}
            {p.conflicts > 0 && (
              <g className="badge-conflict" transform={`translate(${w - 18},${p.paths > 1 ? 24 : 18})`}>
                <title>The sources disagree about this person</title>
                <path className="bg" d="M0,-9 L9,0 L0,9 L-9,0 Z" />
                <path className="mark" d="M0,-4 V1 M0,4 V4.2" />
              </g>
            )}
            {/* a mark per society, its shape by the society's place in the bundle's
                list, so members read apart without telling colours apart */}
            {badgeTags.slice(0, 3).map((t, i) => (
              <g key={t} className="badge-tag" transform={`translate(${w - 17 - i * 19},${h - 16})`}>
                <title>{props.badges[t].label}</title>
                <SocietyMarkShape index={societyIndex(props.badges, t)} color={props.badges[t].color} size={14} />
              </g>
            ))}
          </g>
        </g>
      </g>
      {/* "+N more", or Fold for a branch opened here. The button keeps its place
          after its plate (the Tab order) with its 44px hit area, drawn invisibly, so a
          later plate over the margin of that area keeps its own taps; its face is drawn
          again in the layer above every plate (StubFace), so none covers any of it */}
      {(node.hiddenAncestors > 0 || props.foldable) && (() => {
        const fold = !node.hiddenAncestors;
        const at = stubAt(node, w, h, fold);
        const hit = stubHit(node, fold);
        return (
          <g
            className={`stub stub-key${fold ? ' fold' : ''}`}
            data-for={node.id}
            transform={`translate(${at.x},${at.y})`}
            onClick={(e) => {
              e.stopPropagation();
              props.onToggle(node.id, !fold);
            }}
            onKeyDown={(e) => {
              if (ARROWS.has(e.key)) {
                e.preventDefault();
                props.onArrow(node.id, e.key, 'more');
              }
              if (e.key !== 'Enter' && e.key !== ' ') return;
              e.preventDefault();
              props.onToggle(node.id, !fold);
            }}
            onFocus={(e) => {
              const kbd = (e.target as Element).matches(':focus-visible');
              props.onStubFocus(kbd ? node.id : null);
              if (performance.now() - tabbedAt < 600 && kbd) props.onReveal(e.target as Element);
            }}
            onBlur={() => props.onStubFocus(null)}
            role="button"
            tabIndex={0}
            aria-label={fold ? `Fold away the ancestors of ${p.name}` : `Show ${node.hiddenAncestors} more ${node.hiddenAncestors === 1 ? 'ancestor' : 'ancestors'} of ${p.name}`}
          >
            {/* an invisible hit area, 44px or more tall at reading size */}
            <rect className="stub-hit" x={hit.x} y={hit.y} width={hit.w} height={hit.h} />
            <StubMark node={node} fold={fold} />
          </g>
        );
      })()}
    </motion.g>
  );
});

/** where "+N more" sits under its plate (centred, on the line to the parents it
 *  hides) or Fold (set off to the right, clear of the lines leaving the plate's
 *  bottom centre for the parents), in the plate's own coordinates */
function stubAt(node: LayoutNode, w: number, h: number, fold: boolean) {
  return { x: fold ? w / 2 - stubPill(node, true).w / 2 - 4 : 0, y: h / 2 + 18 };
}

/** the pill's size for its word, set at 16px (14.4px at the reading-size floor) */
function stubPill(node: LayoutNode, fold: boolean) {
  const word = fold ? 'Fold' : `+${node.hiddenAncestors} more`;
  return { word, w: Math.max(fold ? 64 : 92, Math.ceil(measureText(word, '600 16px')) + 28), h: 30 };
}

/** the invisible hit area around the pill: 50 tall, 44px or more at reading size */
function stubHit(node: LayoutNode, fold: boolean) {
  const pill = stubPill(node, fold);
  const w = pill.w + 44;
  return { x: -w / 2, y: -16, w, h: 50 };
}

/** the face of "+N more" or Fold: the dotted lead to the hidden parents, the pill, its word */
function StubMark({ node, fold }: { node: LayoutNode; fold: boolean }) {
  const pill = stubPill(node, fold);
  return (
    <>
      {!fold && <line y1={-18} y2={-9} />}
      <rect className="stub-pill" x={-pill.w / 2} y={-9} width={pill.w} height={pill.h} rx={pill.h / 2} />
      <text textAnchor="middle" dy="11.6">{pill.word}</text>
    </>
  );
}

/**
 * "+N more" or Fold, drawn again above every plate: a plate laid out close beneath
 * (a parent born a few decades earlier sits only a little lower) never covers any
 * part of it, and a tap anywhere on the pill reaches it. The button proper (its
 * name, focus and keys) stays after its plate; this face shows its keyboard focus.
 */
const StubFace = memo(function StubFace(props: {
  node: LayoutNode;
  pos: Pos;
  cardW: number;
  cardH: number;
  fold: boolean;
  focused: boolean;
  badged: boolean;
  onToggle: (id: string, open: boolean) => void;
}) {
  const { node, fold } = props;
  const at = stubAt(node, props.cardW, props.cardH, fold);
  return (
    <motion.g style={{ x: props.pos.x, y: props.pos.y }} className="pnode-stub">
      <g
        className={`stub stub-face${fold ? ' fold' : ''}${node.person.hasDocuments ? '' : ' no-docs'}${props.badged ? '' : ' no-badges'}${props.focused ? ' kbd' : ''}`}
        data-top-for={node.id}
        transform={`translate(${at.x},${at.y})`}
        onClick={(e) => {
          e.stopPropagation();
          props.onToggle(node.id, !fold);
        }}
      >
        <StubMark node={node} fold={fold} />
      </g>
    </motion.g>
  );
});
