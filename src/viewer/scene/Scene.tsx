import { animate, motion, motionValue, type MotionValue, useMotionValue, useTransform } from 'motion/react';
import { memo, useEffect, useImperativeHandle, useLayoutEffect, useMemo, useRef, type Ref } from 'react';
import type { ZoomTransform } from 'd3-zoom';
import type { Indexed } from '../lib/data';
import { shortSpan } from '../lib/data';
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
  const labelSize = useRef(new Map<number, [number, number, number]>());
  const placed = useRef(false);
  const layoutRef = useRef(layout);
  layoutRef.current = layout;
  /** the corner dock (the line key and a highlight's key) in scene pixels, kept clear by era names */
  const dockBox = useRef<[number, number, number, number] | null>(null);
  const cardRef = useRef({ w: props.cardW, h: props.cardH });
  cardRef.current = { w: props.cardW, h: props.cardH };

  /**
   * The first view: the first person near the top, with as many generations as stay
   * readable. Returns the world point for the centre of the scene and the zoom.
   */
  const homeView = () => {
    const svg = svgRef.current;
    if (!svg) return null;
    const w = svg.clientWidth || window.innerWidth;
    const h = svg.clientHeight || window.innerHeight;
    const L = layoutRef.current;
    const { w: cw, h: ch } = cardRef.current;
    const frame = (depth: number) => {
      const pts = L.nodes.filter((n) => !n.ghost && n.depth <= depth);
      if (!pts.length) return null;
      const side = w > 900 ? 40 : 14;
      const x0 = Math.min(...pts.map((p) => p.x)) - cw / 2 - side;
      const x1 = Math.max(...pts.map((p) => p.x)) + cw / 2 + side;
      // room above the first person for the era name
      const y0 = Math.min(...pts.map((p) => p.y)) - ch / 2 - 64;
      const y1 = Math.max(...pts.map((p) => p.y)) + ch / 2 + 70;
      const k = Math.min(1.05, w / (x1 - x0), h / (y1 - y0));
      return { k, cx: (x0 + x1) / 2, y0 };
    };
    // names stay at reading size (20px plates at k ≥ 0.9): show fewer generations
    // rather than shrink them
    let f = frame(2);
    if (f && f.k < READABLE_K) f = frame(1);
    if (!f) return null;
    const k = Math.min(1.1, Math.max(READABLE_K, f.k));
    // world y0 lands at the top edge of the scene
    return { x: f.cx, y: f.y0 + h / 2 / k, k };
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
    const measureDock = () => {
      dockBox.current = dock?.offsetParent && dock.offsetWidth ? [dock.offsetLeft, dock.offsetTop, dock.offsetLeft + dock.offsetWidth, dock.offsetTop + dock.offsetHeight] : null;
    };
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

  /** era labels: stick to the top of the visible part of their band; hide when squeezed */
  /**
   * Era plaques: each sits at the top of the visible part of its layer, then slides
   * down past any name plate it would cover; with no clear spot in its layer it
   * steps aside until the view moves.
   */
  const positionEraLabels = (t: ZoomTransform) => {
    const el = eraRef.current;
    if (!el) return;
    const kids = el.children;
    const L = layoutRef.current;
    const bands = L.bands;
    const h = el.clientHeight || window.innerHeight;
    // screen boxes of the name plates near the left edge, where the plaques sit
    const cards: Array<[number, number, number, number]> = [];
    if (t.k > 0.42) {
      const cw = (props.cardW / 2) * t.k;
      const ch = (props.cardH / 2) * t.k;
      for (const n of L.nodes) {
        const p = posRef.current.get(n.id);
        const x = (p ? p.x.get() : n.x) * t.k + t.x;
        const y = (p ? p.y.get() : n.y) * t.k + t.y;
        if (x - cw > 300 || x + cw < 0 || y + ch < 0 || y - ch > h) continue;
        // the ×N badge is the only mark that hangs above a plate
        cards.push([x - cw, y - ch - (n.person.paths > 1 ? 20 * t.k : 0), x + cw, y + ch + (n.hiddenAncestors ? 46 * t.k : 0)]);
      }
    }
    if (dockBox.current) cards.push(dockBox.current);
    let lastBottom = -Infinity;
    for (let i = 0; i < bands.length && i < kids.length; i++) {
      const b = bands[i];
      const y0 = b.y0 * t.k + t.y;
      const y1 = b.y1 * t.k + t.y;
      const node = kids[i] as HTMLElement;
      let size = labelSize.current.get(i);
      if (!size || !size[1]) {
        node.style.display = '';
        size = [node.offsetLeft, node.offsetWidth, node.offsetHeight];
        labelSize.current.set(i, size);
      }
      const [lx, lw, lh] = size;
      let top = Math.max(y0 + 10, TOP, lastBottom + 6);
      const last = Math.min(y1, h) - lh - 6;
      let placed = false;
      for (; top <= last; top += 10) {
        const hit = cards.find(([a, b2, c, d]) => lx < c + 4 && lx + lw > a - 4 && top < d + 4 && top + lh > b2 - 4);
        if (!hit) { placed = true; break; }
        top = hit[3] + 4 - 10; // jump below the plate it hit
      }
      node.style.display = placed ? '' : 'none';
      if (!placed) continue;
      node.style.transform = `translateY(${top}px)`;
      lastBottom = top + lh;
    }
  };


  /** far zoom: hide surname labels that would collide on screen (greedy, by priority) */
  const cullSurnames = (t: ZoomTransform) => {
    const g = surnameRef.current;
    if (!g) return;
    if (t.k > 0.42) return;
    g.style.setProperty('--k', String(t.k));
    lastK.current = t.k;
    const els = [...g.querySelectorAll<SVGGElement>('g.surname')];
    const taken: Array<[number, number, number, number]> = [];
    const items = els
      .map((el) => {
        const id = el.dataset.id!;
        const n = layoutRef.current.byId.get(id);
        const p = posRef.current.get(id);
        if (!n || !p) return null;
        const sx = p.x.get() * t.k + t.x;
        const sy = p.y.get() * t.k + t.y;
        const w = (familyName(n.person)?.length ?? 4) * 9.6 + 10;
        return { el, n, box: [sx - w / 2, sy - 11, sx + w / 2, sy + 11] as [number, number, number, number] };
      })
      .filter(Boolean) as Array<{ el: SVGGElement; n: LayoutNode; box: [number, number, number, number] }>;
    items.sort((a, b) => Number(a.n.ghost) - Number(b.n.ghost) || a.n.depth - b.n.depth);
    for (const it of items) {
      const [x0, y0, x1, y1] = it.box;
      const hit = taken.some(([a, b, c, d]) => x0 < c && x1 > a && y0 < d && y1 > b);
      it.el.style.display = hit ? 'none' : '';
      if (!hit) taken.push(it.box);
    }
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
    const anims: Array<{ stop: () => void }> = [];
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
    return () => anims.forEach((a) => a.stop());
  }, [layout, reducedMotion, pos]);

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
    if (window.innerWidth > 900) {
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

  /** how far below a person (world units) their lowest drawn preferred parent sits */
  const parentsDrop = (id: string) => {
    const L = layoutRef.current;
    const n = L.byId.get(id);
    let drop = 0;
    for (const l of L.links) {
      if (l.child !== id || l.ghost) continue;
      const p = L.byId.get(l.parent);
      if (n && p) drop = Math.max(drop, p.y - n.y);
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
      if (window.innerWidth > 900) {
        fx = 0.4;
        fy = 0.45;
      } else {
        const area = openStone();
        if (area.sheetH) {
          // the sheet covers the lower stage, and a person's parents are drawn below
          // them: set the person at the top of the open stone with the parents
          // beneath, easing toward reading size if that is what it takes to show them
          const drop = parentsDrop(id);
          if (drop) kk = Math.max(READABLE_K, Math.min(kk, (area.h - CLEAR_ABOVE - CLEAR_BELOW) / (drop + props.cardH)));
          fy = (CLEAR_ABOVE + (props.cardH / 2) * kk) / (area.h + area.sheetH);
        }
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
      const area = openStone();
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
        const wide = window.innerWidth > 900;
        const side = wide ? 48 : 8;
        // on a phone the run may overhang by a little: the rightmost plate loses some
        // of its right edge, never the start of a name (names are set from the left)
        const slack = wide ? 0 : SLACK * props.cardW * k;
        const room = area.h - CLEAR_ABOVE - CLEAR_BELOW;
        let best: { s: number; e: number; tucked: boolean } | undefined;
        for (let n = ids.length; n >= 1 && !best; n--) {
          for (let s = Math.max(0, i - n + 1); s <= i && s + n <= ids.length; s++) {
            const pts = nodesOf(ids.slice(s, s + n));
            if (pts.length < n) continue;
            const ex = extent(pts);
            if ((ex.x1 - ex.x0) * k > area.w - 2 * side + slack) continue;
            const tall = (ex.y1 - ex.y0) * k;
            if (tall <= room) best = { s, e: s + n - 1, tucked: false };
            // or the bottom plate tucked a little under the sheet's edge, its name and
            // dates still showing, as the line runs on beneath it
            else if (area.sheetH && s !== i && tall - TUCK * props.cardH * k <= area.h - CLEAR_ABOVE) best = { s, e: s + n - 1, tucked: true };
            if (best) break;
          }
        }
        // nothing fits (the sheet pulled up): the person alone, set at the top
        best ??= { s: i, e: i, tucked: true };
        const run = nodesOf(ids.slice(best.s, best.e + 1));
        const ex = extent(run);
        // across: centre the run; if it overhangs, let the rightmost plate take it
        // (or the leftmost, when the rightmost is the person), never the person
        const reach = (area.w / 2 - side) / k;
        cx = (ex.x0 + ex.x1) / 2;
        if ((ex.x1 - ex.x0) * k > area.w - 2 * side) {
          const rightmost = run.reduce((p, q) => (q.x > p.x ? q : p));
          cx = rightmost.id !== a.id ? ex.x0 + reach : ex.x1 - reach;
        }
        cx = Math.min(a.x - props.cardW / 2 + reach, Math.max(a.x + props.cardW / 2 - reach, cx));
        // down: spare room goes where the line goes on, so the next plate shows
        if (best.tucked || best.s > 0) {
          cy = ex.y0;
          fy = CLEAR_ABOVE / H;
        } else if (best.e < ids.length - 1) {
          cy = ex.y1;
          fy = (area.h - CLEAR_BELOW) / H;
        } else {
          cy = (ex.y0 + ex.y1) / 2;
          fy = (CLEAR_ABOVE + area.h - CLEAR_BELOW) / 2 / H;
        }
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
  return (
    <div ref={wrapRef} className={`scene lens-${props.lens}`}>
      <svg
        ref={svgRef}
        className="scene-svg"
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
          <g className="strata">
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
          <g className="links">
            {layout.links.map((l) => (
              <LinkPath key={l.id} link={l} pos={pos} cardH={props.cardH} onHover={props.onHover} inPath={props.pathIds.has(l.child) && props.pathIds.has(l.parent)} />
            ))}
          </g>
          {props.pathIds.size > 1 && (
            <g className="path-glow">
              {layout.links
                .filter((l) => props.pathIds.has(l.child) && props.pathIds.has(l.parent))
                .map((l) => (
                  <LinkPath key={`g-${l.id}`} link={l} pos={pos} cardH={props.cardH} glow />
                ))}
            </g>
          )}
          <g className="surnames" ref={surnameRef}>
            {layout.nodes
              .filter((n) => familyName(n.person) && (!childOf.get(n.id) || familyName(data.people.get(childOf.get(n.id)!)) !== familyName(n.person)))
              .map((n) => (
                <SurnameLabel key={`s-${n.id}`} node={n} pos={pos.get(n.id)!} />
              ))}
          </g>
          <g className="nodes">
            {layout.nodes.map((n) => (
              <PersonNode
                key={n.id}
                node={n}
                pos={pos.get(n.id)!}
                cardW={props.cardW}
                cardH={props.cardH}
                selected={props.selectedId === n.id}
                hovered={props.hoverId === n.id}
                inPath={props.pathIds.has(n.id)}
                isRoot={n.id === data.b.meta.rootId}
                thumb={n.person.mediaIds.length ? data.media.get(n.person.mediaIds[0])?.thumb : undefined}
                badges={data.b.meta.badges}
                onSelect={props.onSelect}
                onHover={props.onHover}
                onToggle={props.onToggle}
                onReveal={onReveal}
              />
            ))}
          </g>
          <g className="alt-notes">
            {altNotes.map((a) => (
              <g key={`a-${a.id}`} className="alt-note" transform={`translate(${a.x},${a.y})`}>
                <rect x={-84} y={-13} width={168} height={24} rx={12} />
                <text textAnchor="middle" dy="4.5">other possible parents</text>
              </g>
            ))}
          </g>
        </g>
      </svg>
      <div ref={eraRef} className="era-rail" aria-hidden="true">
        {layout.bands.map((b) => (
          <div key={b.era.id} className={`era-label${b.era.mist ? ' era-mist' : ''}`}>
            <span className="era-name">{b.era.label}</span>
            <span className="era-years">{eraYears(b.era.from, b.era.to)}</span>
          </div>
        ))}
      </div>
    </div>
  );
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
      <text className="surname-text" textAnchor="middle" dy="0.35em">
        {familyName(node.person)}
      </text>
    </motion.g>
  );
});

const PersonNode = memo(function PersonNode(props: {
  node: LayoutNode;
  pos: Pos;
  cardW: number;
  cardH: number;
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
  // a lone surname standing in for an unknown first name reads as "[?] Lockwood"
  const name = p.placeholder && !p.surname && !/^(unknown|mrs)/i.test(p.name) ? `[?] ${p.name}` : p.name;
  // the disagreement mark sits in the top-right corner of the face; names keep clear of it
  const fitted = fitName(name, w - 28, w - 28 - (p.conflicts ? 20 : 0), h >= 96 ? 3 : 2);
  const dates = shortSpan(p);
  // the block of name lines (LINE apart) and dates (DATES below) sits centred on the plate
  const LINE = 23;
  const DATES = 25;
  const block = (fitted.lines.length - 1) * LINE + (dates ? DATES : 0);
  // centre the inked box: ~14.5px of cap height above the first baseline, ~4.5px of descent below the last
  const nameY = Math.round(h / 2 - block / 2 + 5);
  return (
    <motion.g
      style={{ x: pos.x, y: pos.y }}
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
      aria-label={`${p.name}${p.relation && p.relation !== 'root' ? `, ${p.relation}` : ''}`}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') props.onSelect(node.id);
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
          {props.thumb && (
            <g className="card-thumb" transform={`translate(${w + 6},${-4})`}>
              <rect width={54} height={h + 8} rx={4} />
              <image href={props.thumb} x={3} y={3} width={48} height={h + 2} preserveAspectRatio="xMidYMid slice" />
            </g>
          )}
          {p.paths > 1 && (
            <g className="badge-multi" transform={`translate(${w - 22},${-8})`}>
              <title>{`Reached by ${p.paths} different lines`}</title>
              <rect x={-16} y={-11} width={32} height={22} rx={11} />
              <text textAnchor="middle" dy="0.36em">×{p.paths}</text>
            </g>
          )}
          {p.conflicts > 0 && (
            <g className="badge-conflict" transform={`translate(${w - 18},${p.paths > 1 ? 24 : 18})`}>
              <title>The sources disagree about this person</title>
              <path className="bg" d="M0,-9 L9,0 L0,9 L-9,0 Z" />
              <path className="mark" d="M0,-4 V1 M0,4 V4.2" />
            </g>
          )}
          {badgeTags.slice(0, 3).map((t, i) => (
            <g key={t} className="badge-tag" transform={`translate(${w - 16 - i * 17},${h - 15})`}>
              <title>{props.badges[t].label}</title>
              <circle r={6} style={{ fill: props.badges[t].color }} />
            </g>
          ))}
        </g>
      </g>
      {node.hiddenAncestors > 0 && (
        <g
          className="stub"
          transform={`translate(0,${h / 2 + 18})`}
          onClick={(e) => {
            e.stopPropagation();
            props.onToggle(node.id, true);
          }}
          onKeyDown={(e) => {
            if (e.key !== 'Enter' && e.key !== ' ') return;
            // the plate around it opens the person on the same keys
            e.preventDefault();
            e.stopPropagation();
            props.onToggle(node.id, true);
          }}
          role="button"
          tabIndex={0}
          aria-label={`Show ${node.hiddenAncestors} more ${node.hiddenAncestors === 1 ? 'ancestor' : 'ancestors'} of ${p.name}`}
        >
          {/* an invisible hit area: 50 tall, 44px or more at reading size */}
          <rect className="stub-hit" x={-64} y={-16} width={128} height={50} />
          <line y1={-18} y2={-8} />
          <rect className="stub-pill" x={-42} y={-8} width={84} height={26} rx={13} />
          <text textAnchor="middle" dy="10">+{node.hiddenAncestors} more</text>
        </g>
      )}
    </motion.g>
  );
});
