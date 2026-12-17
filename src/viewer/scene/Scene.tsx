import { animate, motion, motionValue, type MotionValue, useMotionValue, useTransform } from 'motion/react';
import { flushSync } from 'react-dom';
import { type CSSProperties, memo, useDeferredValue, useEffect, useImperativeHandle, useLayoutEffect, useMemo, useRef, useState, type Ref } from 'react';
import type { ZoomTransform } from 'd3-zoom';
import type { BundlePerson } from '../../schema/bundle';
import type { Indexed } from '../lib/data';
import { shortSpan, sidePanel, TIER_RANK } from '../lib/data';
import { eraYear, FaceDefs, faceId } from '../lib/faces';
import { SocietyMarkShape, societyIndex } from '../lib/marks';
import { fitName } from '../lib/textfit';
import { type Layout, type LayoutLink, type LayoutNode, linkPath } from '../layout/layout';
import { type Camera, createCamera, MAX_K as MAX_ZOOM_K } from './camera';
import { familyWords, type FaceGroup, GROUP_FACE_R, type GroupLevel, groupLevels, groupRadius, levelAt } from './groups';

export interface SceneHandle {
  camera: () => Camera | null;
  /** fly to a person; `instant` jumps there (a link opened straight to someone) */
  focus: (id: string, k?: number, instant?: boolean) => Promise<void>;
  /** slide a person into the open stone by the least it takes, at the zoom the reader chose */
  reveal: (id: string) => void;
  /** animate the camera so all the given people fit on screen */
  fit: (ids: string[], opts?: { duration?: number; maxK?: number; pad?: number }) => Promise<void>;
  /** a person's centre in client (viewport) coordinates, with the current zoom */
  screenPos: (id: string) => { x: number; y: number; k: number } | null;
  worldPos: (id: string) => { x: number; y: number } | null;
  /** whether a person is gathered into a far-zoom group just now (and so not drawn) */
  grouped: (id: string) => boolean;
  /** zoom in (f > 1) or out about the middle of the open stone */
  zoomBy: (f: number) => void;
  /** the whole tree, all the way out */
  whole: () => void;
  /** whether the view is as far out, or as far in, as it goes */
  limits: () => { out: boolean; in: boolean };
}

interface Props {
  data: Indexed;
  layout: Layout;
  selectedId?: string;
  hoverId?: string;
  /** with someone open, the nearest line from them to the person under the pointer, drawn in gold */
  previewIds: Set<string>;
  /** with someone open, how each person is related to them: "Juniper's grandmother" */
  kin: Map<string, string>;
  lens: string;
  reducedMotion: boolean;
  cardW: number;
  cardH: number;
  onSelect: (id: string) => void;
  onHover: (id: string | undefined, link?: LayoutLink) => void;
  /** the pointer on a far-zoom group of people (undefined when it leaves) */
  onHoverGroup: (g?: GroupHover) => void;
  /** the group whose note is showing, if any */
  shownGroup?: string;
  /** How to read is open (a panel or sheet over the stone, as a person's is) */
  guideOpen?: boolean;
  onBackground: () => void;
  handleRef: Ref<SceneHandle>;
}

/** a far-zoom group under the pointer: who is in it, and where its medallion is on screen */
export interface GroupHover {
  key: string;
  members: string[];
  /** the eras it reaches, the latest first (bands are indexed from the top) */
  eras: [number, number];
  /** how the reader came to it: pointing, Tab, or a finger's first tap (whose note says a
   *  second tap zooms in) */
  via: 'pointer' | 'key' | 'touch';
  x: number;
  y: number;
  r: number;
}

type Pos = { x: MotionValue<number>; y: MotionValue<number> };
/** a screen box: left, top, right, bottom */
type Box = [number, number, number, number];
/** the forms an era name takes, widest first: name and years; the name alone; the name alone, set narrower */
const ERA_FIT = ['', ' era-compact', ' era-compact era-small'];

/** at or below this zoom the plates give way to dots */
export const FAR_K = 0.75;
const LOD = [
  { cls: 'lod-far', max: FAR_K },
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
/** the radius of a far-zoom face on screen, in pixels; below GROUP_FACE_R faces gather
 *  into groups (groups.ts) instead of shrinking further */
const DOT_PX = 20;
/** the zoom at which a lone face would drop under GROUP_FACE_R: groups form from here out */
export const groupStartK = (cardH: number) => GROUP_FACE_R / (0.45 * (cardH + 18));
/** a face's medallion: its radius on the plate, and its gap from the plate's left edge */
export const MEDAL_R = 27;
/** the medallion's centre, from the plate's left edge: set half proud of the tablet's
 *  end, as a cameo set into it */
const MEDAL_X = 18;
/** where a plate's name and dates start, from its left edge: past the medallion */
const TEXT_X = MEDAL_X + MEDAL_R + 12;
/** a plate's corner radius: a cut tablet, not a pill */
export const plateRadius = (_h: number) => 12;

/**
 * The far-zoom face at zoom k, on screen: its radius (DOT_PX, less only where people a
 * row apart, cardH + 18, the closest the layout sets anyone, would touch, ring and all;
 * never under GROUP_FACE_R, where groups take over) and the reach of its pointer target
 * (22px, a 44px target, as far as half a row allows, so neighbours' targets never overlap).
 */
function dotSize(k: number, cardH: number) {
  const row = (cardH + 18) * k;
  const r = Math.max(GROUP_FACE_R, Math.min(DOT_PX, row * 0.45));
  return { r, hit: Math.max(r, Math.min(22, row / 2)) };
}

let sizingRaf = 0;
/**
 * Size the far-zoom faces for zoom k: the scales the CSS reads (theme/base.css, "far zoom").
 * `step`: a step in a zoom already far out. It applies at once, not eased as the plates
 * drawing in to their faces are: easing every face at once on each step of a zoom costs
 * every frame for as long as it runs, and the faces already keep pace with the zoom.
 */
function sizeDots(g: SVGGElement, k: number, cardH: number, step = false) {
  const { r, hit } = dotSize(k, cardH);
  const s = (px: number) => String(px / k / MEDAL_R);
  if (step) {
    // held for the frame the new sizes are drawn in (a data attribute: React leaves it be)
    g.dataset.sizing = '';
    cancelAnimationFrame(sizingRaf);
    sizingRaf = requestAnimationFrame(() => (sizingRaf = requestAnimationFrame(() => delete g.dataset.sizing)));
  }
  g.style.setProperty('--ds', s(r));
  g.style.setProperty('--hs', s(hit));
  // the groups' medallions are drawn in screen pixels, under this scale (groups.ts): set on
  // their own layer, as a variable set higher up would restyle the whole stone each step
  g.parentElement?.querySelector<SVGGElement>(':scope > .face-groups')?.style.setProperty('--kinv', String(1 / k));
  // the ring a hovered, focused or opened face wears: 4px outside it at its hovered size
  g.style.setProperty('--rs', s(r * 1.35 + 4));
}
/** on narrow screens a framing may let a plate overhang the sides by this share of its width */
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
  const nodesRef = useRef<SVGGElement>(null);
  const cameraRef = useRef<Camera | null>(null);
  /** the stone's size, and the side panel's width, as last measured (see openStone) */
  const sizes = useRef<{ svg?: { w: number; h: number }; pane?: { el: HTMLElement; w: number }; paneRo?: ResizeObserver }>({});
  const lodRef = useRef('');
  /** as far out as the view goes: where the whole tree fits */
  const floorK = useRef(0);
  const laidOutOnce = useRef(false);
  /** the reader is looking at the whole tree (put there by "0", a refit, or a zoom that came to
   *  rest all the way out): any change to the stone or the layout keeps them there */
  const wholeView = useRef(false);
  /** works out floorK again for the open stone as it is now (set where the layout is laid out) */
  const floorRef = useRef<() => void>(() => {});
  /** the open stone, less a wide key along its foot: what a view of the whole tree must fit */
  const keyFreeStone = () => {
    const area = { ...openStone() };
    measureDock();
    const d = dockBox.current;
    if (d && d[1] < area.h && d[2] - d[0] > area.w * 0.3) area.h = Math.max(area.h / 2, d[1] - 8);
    return area;
  };
  /** the middle of the whole tree, in layout units */
  const treeMiddle = () => {
    const L = layoutRef.current;
    const xs = L.nodes.map((n) => n.x);
    const ys = L.nodes.map((n) => n.y);
    return { x: (Math.min(...xs) + Math.max(...xs)) / 2, y: (Math.min(...ys) + Math.max(...ys)) / 2 };
  };
  /** the whole tree, at the farthest zoom, in the middle of the open stone */
  const fitWhole = (duration?: number) => {
    wholeView.current = true;
    const cam = cameraRef.current;
    const svg = svgRef.current;
    if (!cam || !svg || !layoutRef.current.nodes.length) return Promise.resolve();
    const c = treeMiddle();
    const area = keyFreeStone();
    return cam.flyTo(c.x, c.y, floorK.current, { duration, fx: area.w / 2 / (svg.clientWidth || 1), fy: (TOP + (area.h - TOP) / 2) / (svg.clientHeight || 1) });
  };
  /** at the farthest zoom (or past it, where the open stone has grown), the whole tree in the
   *  middle of the open stone */
  const centreRef = useRef<(t: ZoomTransform) => void>(() => {});
  centreRef.current = (t) => {
    if (t.k > floorK.current * 1.04 || !layoutRef.current.nodes.length) return;
    if (t.k < floorK.current * 0.995) {
      void fitWhole();
      return;
    }
    const c = treeMiddle();
    const area = keyFreeStone();
    const dx = area.w / 2 - c.x * t.k - t.x;
    const dy = TOP + (area.h - TOP) / 2 - c.y * t.k - t.y;
    if (Math.abs(dx) > 2 || Math.abs(dy) > 2) void cameraRef.current?.panBy(dx, dy, 420);
  };
  /** the open stone has changed size (a panel, a sheet, the key, the window): the farthest zoom
   *  fits it again, and a view that was all the way out stays all the way out, refitted */
  const refit = () => {
    const cam = cameraRef.current;
    if (!cam) return;
    const wasOut = wholeView.current || cam.current().k <= floorK.current * 1.04;
    const before = floorK.current;
    floorRef.current();
    const t = cam.current();
    // only when the limit moved or the open stone changed size (a panel, a sheet, the key
    // wrapping, the window), or the view is past the limit: a key's count changing as the
    // reader drags must never pull the view back to the middle
    const area = keyFreeStone();
    const last = lastStone.current;
    lastStone.current = { w: area.w, h: area.h };
    const moved = Math.abs(floorK.current - before) > before * 0.005;
    const resized = !!last && (Math.abs(last.w - area.w) > 8 || Math.abs(last.h - area.h) > 8);
    if (t.k < floorK.current * 0.995 || (wasOut && (moved || resized))) void fitWhole(450);
    positionEraLabels(t);
  };
  const lastStone = useRef<{ w: number; h: number } | null>(null);
  const refitRef = useRef(refit);
  refitRef.current = refit;
  // a panel or sheet opening or closing changes the open stone
  useEffect(() => {
    const raf = requestAnimationFrame(() => {
      sizes.current.pane = undefined;
      refitRef.current();
    });
    return () => cancelAnimationFrame(raf);
  }, [props.selectedId, props.guideOpen]);
  /** when the zoom level last changed */
  const lodAt = useRef(0);
  const lastK = useRef(1);
  const reducedRef = useRef(reducedMotion);
  reducedRef.current = reducedMotion;
  const onHoverRef = useRef(props.onHover);
  onHoverRef.current = props.onHover;
  const onSelectRef = useRef(props.onSelect);
  onSelectRef.current = props.onSelect;
  const onHoverGroupRef = useRef(props.onHoverGroup);
  onHoverGroupRef.current = props.onHoverGroup;
  // the handlers each plate and line gets stay the same from one render to the next, so a
  // render for one plate (the pointer moving onto it) leaves the hundreds of others alone
  const onHover = useMemo(() => (id: string | undefined, link?: LayoutLink) => onHoverRef.current(id, link), []);
  const onSelect = useMemo(() => (id: string) => onSelectRef.current(id), []);
  // how each person is related to the one open is spoken with their name, never shown on the
  // plate: it follows a moment after the panel opens, in a render that yields to the reader
  const kin = useDeferredValue(props.kin);
  const posRef = useRef(new Map<string, Pos>());
  const labelSize = useRef(new Map<string, [number, number, number]>());
  const altNotesRef = useRef<Array<{ id: string; x: number; y: number }>>([]);
  const badgesRef = useRef(data.b.meta.badges);
  badgesRef.current = data.b.meta.badges;
  const placed = useRef(false);
  const layoutRef = useRef(layout);
  layoutRef.current = layout;
  /** the corner dock (a highlight's key) in scene pixels, kept clear by era names */
  const dockBox = useRef<[number, number, number, number] | null>(null);
  const zoomBox = useRef<[number, number, number, number] | null>(null);
  const cardRef = useRef({ w: props.cardW, h: props.cardH });
  cardRef.current = { w: props.cardW, h: props.cardH };

  /* ---- far-zoom groups (groups.ts): where faces would overlap, nearby people gather ---- */
  // every level of grouping for this layout, the person open kept out of them all
  const levels = useMemo(
    () =>
      groupLevels(
        layout.nodes.map((n) => ({ id: n.id, x: n.x, y: n.y, eraIndex: n.eraIndex })),
        {
          kTop: FAR_K,
          kReach: groupStartK(props.cardH),
          kMin: 0.02,
          // the faces' own size at each zoom, so only faces that would touch gather
          faceR: (k) => dotSize(k, props.cardH).r,
          keep: new Set(props.selectedId ? [props.selectedId] : []),
        },
      ),
    [layout, props.cardH, props.selectedId],
  );
  const levelsRef = useRef(levels);
  levelsRef.current = levels;
  /** the level drawn now (none up close) */
  const applied = useRef<GroupLevel | undefined>(undefined);
  /** while plates spring to a new layout, grouping waits for them to settle */
  const springing = useRef(false);
  /** the layer that draws the groups' medallions sets this (GroupLayer); `now` draws them in
   *  this frame (from a zoom, outside React), else with React's next render (from an effect) */
  const showGroups = useRef<(gs: FaceGroup[], now: boolean) => void>(() => {});
  /**
   * Draw a level of grouping: each grouped person's plate is hidden and their place moved to
   * their group's middle (so their lines gather at its medallion), and anyone no longer
   * grouped goes back to their own place. Done straight on the page, not by a render: it
   * happens in the middle of a zoom.
   */
  const applyGroups = (level: GroupLevel | undefined, now = false) => {
    if (level === applied.current) return;
    const svg = svgRef.current;
    if (!svg) return;
    const prev = applied.current?.of ?? new Map<string, string>();
    const next = level?.of ?? new Map<string, string>();
    const centre = new Map((level?.groups ?? []).map((g) => [g.key, g]));
    const els = new Map<string, Element>();
    for (const el of svg.querySelectorAll('g.person[data-id]')) els.set((el as SVGGElement).dataset.id!, el);
    const L = layoutRef.current;
    for (const id of new Set([...prev.keys(), ...next.keys()])) {
      const p = posRef.current.get(id);
      const key = next.get(id);
      if (key) {
        const c = centre.get(key)!;
        els.get(id)?.setAttribute('data-grouped', '');
        p?.x.set(c.x);
        p?.y.set(c.y);
      } else {
        const el = els.get(id);
        el?.removeAttribute('data-grouped');
        const n = L.byId.get(id);
        if (n && p) {
          p.x.set(n.x);
          p.y.set(n.y);
          // and drawn there in this same frame: the motion values reach the page a frame later,
          // and the face would show for one frame at its group's middle
          const pnode = el?.parentElement as SVGGElement | null | undefined;
          if (pnode?.classList.contains('pnode')) pnode.style.transform = `translateX(${n.x}px) translateY(${n.y}px)`;
        }
      }
    }
    applied.current = level;
    showGroups.current(level?.groups ?? [], now);
    onHoverGroupRef.current(undefined);
    // a note on someone just gathered into a group would name a plate no longer drawn
    if (props.hoverId && next.has(props.hoverId)) onHoverRef.current(undefined);
  };
  /** the level for where the view is now */
  const regroup = (now = false) => {
    const t = cameraRef.current?.current();
    if (!t || springing.current) return;
    applyGroups(t.k <= FAR_K ? levelAt(levelsRef.current, t.k) : undefined, now);
  };
  /**
   * Zoom in on a group, centred on its people in the open stone: as far as their plates
   * (with their names) all fit, or else just until they part (the furthest-out level at which
   * none of them is grouped); then ring them for a moment so the reader sees which they were.
   * From the keyboard, focus one of them.
   */
  const openGroup = async (members: string[], focusId?: string) => {
    const cam = cameraRef.current;
    const L = layoutRef.current;
    const nodes = members.map((m) => L.byId.get(m)).filter((n): n is LayoutNode => !!n);
    if (!cam || !nodes.length) return;
    wholeView.current = false;
    const lv = levelsRef.current;
    let k = lv[0] ? lv[0].k * 1.05 : FAR_K * 0.95;
    for (let i = lv.length - 1; i >= 0; i--) {
      if (members.every((m) => !lv[i].of.has(m))) {
        k = lv[i].k * 1.04;
        break;
      }
    }
    const xs = nodes.map((n) => n.x);
    const ys = nodes.map((n) => n.y);
    const cx = (Math.min(...xs) + Math.max(...xs)) / 2;
    const cy = (Math.min(...ys) + Math.max(...ys)) / 2;
    const svg = svgRef.current!;
    const area = keyFreeStone();
    // the zoom at which all their plates fit, names and all, if that is no further in than reading
    const { w: cw, h: ch } = cardRef.current;
    const plates = Math.min(area.w / (Math.max(...xs) - Math.min(...xs) + cw + 80), (area.h - TOP) / (Math.max(...ys) - Math.min(...ys) + ch + 80), READABLE_K);
    if (plates > FAR_K) k = plates;
    else k = Math.min(k, FAR_K * 0.98);
    placed.current = true;
    await cam.flyTo(cx, cy, k, { fx: area.w / 2 / (svg.clientWidth || 1), fy: (TOP + (area.h - TOP) / 2) / (svg.clientHeight || 1) });
    // ringed until the view next moves, however long the reader takes to look
    const els = members.map((m) => svg.querySelector<SVGGElement>(`g.person[data-id="${CSS.escape(m)}"]`)).filter((e): e is SVGGElement => !!e);
    clearFound();
    for (const el of els) el.setAttribute('data-found', '');
    found.current = els;
    if (focusId) {
      // from the keyboard: the one top left among them, with their note, as a Tab gives
      const first = [...nodes].sort((a, b) => a.y - b.y || a.x - b.x)[0];
      const el = svg.querySelector<SVGGElement>(`g.person[data-id="${CSS.escape(first?.id ?? focusId)}"]`);
      tabbedAt = performance.now();
      el?.focus({ preventScroll: true });
    }
  };
  const api = useRef<SceneHandle | null>(null);
  /** the people of the group last opened, ringed until the view next moves */
  const found = useRef<Element[]>([]);
  const clearFound = () => {
    for (const el of found.current) el.removeAttribute('data-found');
    found.current = [];
  };
  const clearFoundRef = useRef(clearFound);
  clearFoundRef.current = clearFound;

  const measureDock = () => {
    const dock = document.querySelector<HTMLElement>('.stage-dock');
    dockBox.current = dock?.offsetParent && dock.offsetWidth ? [dock.offsetLeft, dock.offsetTop, dock.offsetLeft + dock.offsetWidth, dock.offsetTop + dock.offsetHeight] : null;
    // and the zoom buttons in the other corner, which era names keep clear of too
    const zoom = document.querySelector<HTMLElement>('.zoom-ctl');
    zoomBox.current = zoom?.offsetParent && zoom.offsetWidth ? [zoom.offsetLeft, zoom.offsetTop, zoom.offsetLeft + zoom.offsetWidth, zoom.offsetTop + zoom.offsetHeight] : null;
  };

  /** a plate's screen box in a given view, at its laid-out place, with its ×N badge above */
  const plateBox = (n: LayoutNode, k: number, tx: number, ty: number): Box => {
    const { w: cw, h: ch } = cardRef.current;
    const x = n.x * k + tx;
    const y = n.y * k + ty;
    return [x - (cw / 2) * k, y - (ch / 2) * k - (n.person.paths > 1 ? 22 * k : 0), x + (cw / 2) * k, y + (ch / 2) * k];
  };

  /** where a plate's face, names and dates are, in screen pixels, in a given view */
  const inkBox = (n: LayoutNode, k: number, tx: number, ty: number): Box => {
    const { w: cw, h: ch } = cardRef.current;
    const ink = plateText(n.person, cw, ch);
    const x0 = (n.x - cw / 2) * k + tx;
    const y0 = (n.y - ch / 2) * k + ty;
    return [x0 + (MEDAL_X - MEDAL_R) * k, y0 + Math.min(ink.inkTop, ch / 2 - MEDAL_R) * k, x0 + (cw - 14) * k, y0 + Math.max(ink.inkBottom, ch / 2 + MEDAL_R) * k];
  };

  /**
   * The corner dock (a highlight's key, while one is on) is part of the frame, like
   * the header: a framing keeps plates out from under it. Given a view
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

  /** a plate's inked run across (face, names and dates), in world units from its centre */
  const inkSpan = (n: LayoutNode): [number, number] => {
    const { w: cw, h: ch } = cardRef.current;
    const t = plateText(n.person, cw, ch);
    const wide = Math.max(...t.fitted.lines.map((l) => measureText(l, `650 ${t.fitted.size}px`)), t.dates ? measureText(t.dates, `400 ${DATES_PX}px`) : 0);
    return [-cw / 2 + MEDAL_X - MEDAL_R, Math.min(cw / 2 - 14, -cw / 2 + TEXT_X + wide)];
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
        // name gives up its end, by no more than SLACK of a plate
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

  // the gold line: the nearest line between the person open and the one under the pointer
  const lit = props.previewIds;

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
        lodAt.current = performance.now();
      }
      // the dots keep their size on screen. Resize them only while they show, and only
      // when k moved noticeably: their scales sit on the people's group, and restyling
      // it on every frame would touch every plate.
      if (t.k <= FAR_K && nodesRef.current && Math.abs(t.k - lastK.current) / lastK.current > 0.06) {
        // eased only while the plates are still drawing in to their faces (.3s, base.css)
        sizeDots(nodesRef.current, t.k, cardRef.current.h, performance.now() - lodAt.current > 350);
        lastK.current = t.k;
      }
      // far out, the level of grouping for this zoom (a no-op unless it changed), drawn in this frame
      regroup(true);
      positionEraLabels(t);
    };
    // a tooltip names the plate under the pointer; once the view moves it would name
    // the wrong one, so any flight, pan or gesture puts it away
    cameraRef.current = createCamera(
      svg,
      onTransform,
      () => reducedRef.current,
      () => {
        onHoverRef.current(undefined);
        onHoverGroupRef.current(undefined);
        clearFoundRef.current();
      },
      // a zoom that comes to rest all the way out settles the tree into the middle of the
      // open stone (a drag is the reader's own placing, and is left alone)
      (t, zoomed) => {
        if (!zoomed) return;
        wholeView.current = t.k <= floorK.current * 1.04;
        centreRef.current(t);
      },
    );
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
      sizes.current.svg = undefined;
      labelSize.current.clear();
      measureDock();
      if (cameraRef.current) positionEraLabels(cameraRef.current.current());
      // a view all the way out stays all the way out, fitted to the stone as it now is
      refitRef.current();
    };
    const ro = dock && typeof ResizeObserver !== 'undefined' ? new ResizeObserver(remeasure) : null;
    if (dock) ro?.observe(dock);
    // the stone's size, kept for openStone; measured again whenever it changes
    const svgRo =
      typeof ResizeObserver !== 'undefined'
        ? new ResizeObserver(() => {
            sizes.current.svg = undefined;
            remeasure();
          })
        : null;
    svgRo?.observe(svg);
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
      svgRo?.disconnect();
      // sizes holds the pane's observer, made after this effect ran: disconnect the one there now
      // eslint-disable-next-line react-hooks/exhaustive-deps
      sizes.current.paneRo?.disconnect();
      cameraRef.current?.cancel();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /**
   * Era names. Every layer in view carries its name: at the top of the visible part
   * of the layer on the left edge if that is clear, else on the right edge, else the
   * name alone (no years), then the name alone set narrower, and only then lower in
   * the layer or in a gap between plates. Clear means clear of every plate (with its
   * ×N badge), the "other possible parents" notes, the corner dock, the
   * panel or sheet, the names already placed and, at far zoom, the dots. A layer
   * only a sliver of which is in view keeps no name.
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
    if (t.k > FAR_K) {
      const cw = (cardW / 2) * t.k;
      const ch = (cardH / 2) * t.k;
      for (const n of L.nodes) {
        const p = posRef.current.get(n.id);
        const x = (p ? p.x.get() : n.x) * t.k + t.x;
        const y = (p ? p.y.get() : n.y) * t.k + t.y;
        // the ×N badge hangs above a plate; the face stands a little proud of its left end
        const box: Box = [x - cw - (MEDAL_R - MEDAL_X) * t.k, y - ch - (n.person.paths > 1 ? 22 * t.k : 0), x + cw, y + ch];
        if (box[2] < 0 || box[0] > right || box[3] < 0 || box[1] > bottom) continue;
        obstacles.push(box);
      }
      for (const a of altNotesRef.current) obstacles.push([(a.x - 88) * t.k + t.x, (a.y - 15) * t.k + t.y, (a.x + 88) * t.k + t.x, (a.y + 13) * t.k + t.y]);
    } else {
      // far: the dots
      const r = dotSize(t.k, cardH).r;
      for (const n of L.nodes) {
        const p = posRef.current.get(n.id);
        const x = (p ? p.x.get() : n.x) * t.k + t.x;
        const y = (p ? p.y.get() : n.y) * t.k + t.y;
        if (x < -20 || x > right + 20 || y < -20 || y > bottom + 20) continue;
        obstacles.push([x - r, y - r, x + r, y + r]);
      }
      // and the groups' medallions, larger than a face
      for (const g of applied.current?.groups ?? []) {
        const gr = groupRadius(g.members.length);
        const x = g.x * t.k + t.x;
        const y = g.y * t.k + t.y;
        // the medallions fanned up and to the right behind it, and the count's pill below
        obstacles.push([x - gr - 3, y - gr * 1.4 - 3, x + gr * 1.7 + 14, y + gr * 0.74 + 15]);
      }
    }
    if (dockBox.current) obstacles.push(dockBox.current);
    if (zoomBox.current) obstacles.push(zoomBox.current);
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
      // nowhere clear: the narrowest form where it covers least, rather than no name at all,
      // but never under the key in the corner, which would hide it
      if (!spot) {
        const v = ERA_FIT.length - 1;
        const [, w, h] = fits[v];
        const dk = dockBox.current;
        let best = Infinity;
        for (const side of ['left', 'right'] as const) {
          const x = xFor(v, side);
          for (let y = lo; y <= hi - h; y += 4) {
            if (dk && x < dk[2] + 4 && x + w > dk[0] - 4 && y < dk[3] + 4 && y + h > dk[1] - 4) continue;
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

  useEffect(() => {
    const cam = cameraRef.current;
    if (!cam) return;
    positionEraLabels(cam.current());
    // a new layout (other possible parents shown, a narrower plate) can change the dots' size
    if (nodesRef.current) sizeDots(nodesRef.current, cam.current().k, props.cardH);
    lastK.current = cam.current().k;
    // zooming out stops where the whole tree fits, not at a speck
    const floor = () => {
      const svg = svgRef.current;
      if (!svg || !layout.nodes.length) return;
      const ys = layout.nodes.map((n) => n.y);
      const tall = Math.max(...ys) - Math.min(...ys) + 2 * props.cardH;
      // the whole tree fits the open stone: beside a panel, above a sheet, over the corner key
      const area = keyFreeStone();
      // and room at the edges for the faces' and groups' own size on screen (they don't scale)
      const fit = Math.min((area.w - 96) / layout.width, (area.h - TOP - 72) / tall);
      floorK.current = Math.max(0.02, Math.min(READABLE_K, fit * 0.9));
      cam.setMinZoom(floorK.current);
    };
    floorRef.current = floor;
    // a new layout (an iPad turned past 900px wide gives narrower plates): a view that was all
    // the way out stays all the way out, refitted, as on any other change to the open stone
    const wasOut = laidOutOnce.current && (wholeView.current || cam.current().k <= floorK.current * 1.04);
    floor();
    laidOutOnce.current = true;
    if (wasOut) requestAnimationFrame(() => void fitWhole(450));
    const onResize = () => refitRef.current();
    window.addEventListener('resize', onResize);
    return () => {
      window.removeEventListener('resize', onResize);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [layout]);

  /**
   * A highlight turned on after someone was framed: its key appears along the bottom
   * of the stone and may cover the opened person. The view slides up by just enough
   * to clear them (no zoom change; instant under calm motion), never so far that they
   * leave the top.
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
    for (const id of [props.selectedId]) {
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
  // the springs below settle after later renders; they call the latest of these, not the
  // copies from the render that started them (regroup reads the hover, which may have moved)
  const settleFns = useRef({ regroup, positionEraLabels });
  settleFns.current = { regroup, positionEraLabels };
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
  const laidOut = useRef(false);
  useEffect(() => {
    const anims: Array<{ stop: () => void; finished: Promise<unknown> }> = [];
    // a new layout (other possible parents shown or hidden, a narrower plate) moves the
    // plates: the view moves with the person open, or else the plate nearest the middle of
    // the stone, so the reader keeps their place instead of finding it slid away
    const cam0 = cameraRef.current;
    // (looking at the whole tree, the view refits to it instead: see the zoom limit's effect)
    if (laidOut.current && cam0 && !wholeView.current) {
      const t = cam0.current();
      const area = openStone();
      const cx = (area.w / 2 - t.x) / t.k;
      const cy = (area.h / 2 - t.y) / t.k;
      let anchor = props.selectedId && layout.byId.has(props.selectedId) ? props.selectedId : undefined;
      if (!anchor) {
        let best = Infinity;
        for (const n of layout.nodes) {
          const p = pos.get(n.id);
          if (!p || applied.current?.of.has(n.id)) continue;
          const d = (p.x.get() - cx) ** 2 + (p.y.get() - cy) ** 2;
          if (d < best) [best, anchor] = [d, n.id];
        }
      }
      const n = anchor ? layout.byId.get(anchor) : undefined;
      const p = anchor ? pos.get(anchor) : undefined;
      if (n && p) {
        const dx = (n.x - p.x.get()) * t.k;
        const dy = (n.y - p.y.get()) * t.k;
        if (Math.abs(dx) > 1 || Math.abs(dy) > 1) void cam0.panBy(-dx, -dy, reducedMotion ? 0 : 520);
      }
    }
    laidOut.current = true;
    // the groups part while the plates move; they gather again where the plates come to rest
    if (applied.current) {
      for (const el of svgRef.current?.querySelectorAll('g.person[data-grouped]') ?? []) el.removeAttribute('data-grouped');
      applied.current = undefined;
      showGroups.current([], false);
    }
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
    // the era names keep clear of plates on the move, and
    // settle again where the springs come to rest: a name placed against the old
    // positions would sit on a plate that has since arrived
    const cam = cameraRef.current;
    let live = true;
    let raf = 0;
    const settle = () => {
      if (!live || !cam) return;
      springing.current = false;
      settleFns.current.regroup();
      settleFns.current.positionEraLabels(cam.current());
    };
    springing.current = anims.length > 0;
    if (anims.length) {
      const follow = () => {
        if (!live || !cam) return;
        settleFns.current.positionEraLabels(cam.current());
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
    // the selection is read once, as the anchor for this layout change: selecting someone
    // doesn't re-run the springs
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [layout, reducedMotion, pos]);

  useEffect(() => {
    // (after the springs above have started, so a new layout waits for them) someone else open (kept out of groups) or a new layout: draw its level now, unless the
    // plates are springing to new places, which regroup once they settle
    regroup();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [levels]);

  const worldPos = (id: string) => {
    const n = layoutRef.current.byId.get(id);
    if (!n) return null;
    return { x: n.x, y: n.y };
  };

  /**
   * The open stone: the part of the scene, in scene pixels, not covered by the
   * reading panel (wide screens) or the bottom sheet (narrow). The sheet is 64% of
   * the stage, or 94% when the reader has pulled it up; then the framing still sets
   * the person at the top, ready for when the sheet comes back down.
   */
  const openStone = () => {
    // sizes kept from the last measure (see sizes): read fresh in the middle of a zoom, they
    // would make the browser lay out every name on the stone again before the frame
    const svg = svgRef.current!;
    const s = (sizes.current.svg ??= { w: svg.clientWidth || window.innerWidth, h: svg.clientHeight || window.innerHeight });
    const { w, h } = s;
    const pane = document.querySelector<HTMLElement>('.pane:not(.guide)') ?? document.querySelector<HTMLElement>('.pane');
    if (!pane) return { w, h, paneW: 0, sheetH: 0 };
    // wide screens, and short ones at any width (a phone on its side), open the panel at the side
    if (sidePanel()) {
      if (sizes.current.pane?.el !== pane) {
        sizes.current.paneRo?.disconnect();
        sizes.current.pane = { el: pane, w: pane.offsetWidth };
        // the panel's width changes only with the window, but keep up with it all the same
        if (typeof ResizeObserver !== 'undefined') {
          const ro = new ResizeObserver(() => {
            if (sizes.current.pane?.el === pane) sizes.current.pane.w = pane.offsetWidth;
          });
          ro.observe(pane);
          sizes.current.paneRo = ro;
        }
      }
      const paneW = sizes.current.pane.w || 440;
      return { w: w - paneW, h, paneW, sheetH: 0 };
    }
    const share = pane.classList.contains('expanded') ? 0.94 : 0.64;
    const sheetH = h * share;
    return { w, h: h - sheetH, paneW: 0, sheetH };
  };

  /** keyboard focus on a plate outside the open stone slides it into view */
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
   *    first)
   *  - Up: their child (toward the first person)
   *  - Left / Right: the nearest plate in the same generation on that side
   * The plate reached slides into the open stone, as one reached by Tab does.
   */
  const arrowRef = useRef<(id: string, key: string) => void>(() => {});
  arrowRef.current = (id, key) => {
    const L = layoutRef.current;
    const n = L.byId.get(id);
    const svg = svgRef.current;
    if (!n || !svg) return;
    const plate = (x: string) => svg.querySelector<SVGGElement>(`g.person[data-id="${CSS.escape(x)}"]`);
    let el: SVGGElement | null = null;
    if (key === 'ArrowDown') {
      const ls = L.links.filter((l) => l.child === id);
      const first = ls.find((l) => !l.ghost && !l.extra) ?? ls.find((l) => !l.extra) ?? ls[0];
      if (first) el = plate(first.parent);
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
    // someone gathered into a group far out: zoom in on the group until they part, then on to them
    if (el.hasAttribute('data-grouped')) {
      const key = applied.current?.of.get(el.dataset.id!);
      const g = applied.current?.groups.find((x) => x.key === key);
      if (g) void openGroup(g.members, el.dataset.id);
      return;
    }
    // counted as a Tab, so the plate's note shows once it slides into view (PersonNode onFocus)
    tabbedAt = performance.now();
    el.focus({ preventScroll: true });
  };
  const onArrow = useMemo(() => (id: string, key: string) => arrowRef.current(id, key), []);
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
   * keeping its start where that costs the rightmost no more than SLACK of a
   * plate.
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
      const t = plateText(m.person, cw, ch);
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
   *  less a plate: their lowest drawn preferred parent */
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

  useImperativeHandle(props.handleRef, () => (api.current = {
    camera: () => cameraRef.current,
    worldPos,
    grouped: (id: string) => !!applied.current?.of.has(id),
    zoomBy: (f: number) => {
      const cam = cameraRef.current;
      const svg = svgRef.current;
      if (!cam || !svg) return;
      const t = cam.current();
      const area = openStone();
      // about the plate the keyboard is on, if any; else, all the way out, the tree's middle
      // (not the empty stone beside it); else the middle of the open stone
      let sx = area.w / 2;
      let sy = TOP + (area.h - TOP) / 2;
      let wx = (sx - t.x) / t.k;
      let wy = (sy - t.y) / t.k;
      const focusedId = (document.activeElement as SVGGElement | null)?.closest?.('g.person')?.getAttribute('data-id');
      const fn = focusedId ? layoutRef.current.byId.get(focusedId) : undefined;
      if (fn) {
        [wx, wy] = [fn.x, fn.y];
        [sx, sy] = [fn.x * t.k + t.x, fn.y * t.k + t.y];
      } else if (t.k <= floorK.current * 1.04 && f > 1) {
        const c = treeMiddle();
        [wx, wy] = [c.x, c.y];
      }
      const k = Math.max(floorK.current, Math.min(MAX_ZOOM_K, t.k * f));
      wholeView.current = k <= floorK.current * 1.04;
      void cam.flyTo(wx, wy, k, { duration: 260, fx: sx / (svg.clientWidth || 1), fy: sy / (svg.clientHeight || 1) });
    },
    whole: () => void fitWhole(),
    limits: () => {
      const k = cameraRef.current?.current().k ?? 1;
      return { out: k <= floorK.current * 1.01, in: k >= MAX_ZOOM_K * 0.99 };
    },
    reveal: (id: string) => {
      const el = svgRef.current?.querySelector(`g.person[data-id="${CSS.escape(id)}"]`);
      if (el) revealRef.current(el);
    },
    focus: async (id: string, k = 1.1, instant = false) => {
      const n = layoutRef.current.byId.get(id);
      if (!n || !cameraRef.current) return;
      wholeView.current = false;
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
      wholeView.current = false;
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
      // edge; a small one is stepped around below (clearDock)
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
      const k = Math.min(maxK, area.w / (all.x1 - all.x0 + 2 * pad), area.h / (all.y1 - all.y0 + 2 * pad));
      const cx = (all.x0 + all.x1) / 2;
      const cy = (all.y0 + all.y1) / 2;
      let fy = area.h / 2 / H;
      // and clear of the corner dock (a highlight's key)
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
    const taken: Array<[number, number, number, number]> = layout.nodes.map((n) => [n.x - cw - 6, n.y - ch - 16, n.x + cw + 6, n.y + ch + 6]);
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
    // the zoom level's class is set as the view moves (onTransform), and kept here so a
    // render for anything else (a highlight coming on) never strips it
    <div ref={wrapRef} className={`scene lens-${props.lens} ${lodRef.current}`}>
      <svg
        ref={svgRef}
        className="scene-svg"
        role="group"
        aria-label="Family tree"
        onClickCapture={(e) => {
          // far out the faces are small: a tap that just misses one (on bare stone, or on one
          // of the lines that leave it) opens the nearest within 22px, a 44px target, so a
          // finger needn't land on a 12px face
          if ((e.target as Element).closest?.('.person')) return;
          const t = cameraRef.current?.current();
          if (t && t.k <= FAR_K && svgRef.current) {
            const box = svgRef.current.getBoundingClientRect();
            const px = e.clientX - box.left;
            const py = e.clientY - box.top;
            let near: string | undefined;
            let best = 22 * 22;
            for (const n of layoutRef.current.nodes) {
              // not someone gathered into a group (the group's medallion is its own target)
              if (applied.current?.of.has(n.id)) continue;
              const p = posRef.current.get(n.id);
              const dx = (p ? p.x.get() : n.x) * t.k + t.x - px;
              const dy = (p ? p.y.get() : n.y) * t.k + t.y - py;
              const d = dx * dx + dy * dy;
              if (d < best) [best, near] = [d, n.id];
            }
            if (near) {
              e.stopPropagation();
              props.onSelect(near);
            }
          }
        }}
        onClick={(e) => {
          // bare stone: the strata cover the whole svg, so a tap there lands on them
          // (a drag never ends in a click: the zoom behaviour swallows it)
          if (e.target === svgRef.current || (e.target as Element).closest?.('.strata')) props.onBackground();
        }}
      >
        <defs>
          <FaceDefs />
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
              <LinkPath key={l.id} link={l} pos={pos} cardH={props.cardH} onHover={onHover} inPath={lit.has(l.child) && lit.has(l.parent)} />
            ))}
          </g>
          {/* far out, where faces would overlap: the groups the nearby people gather into, beneath
              the people (a face never grouped, the person open, is never hidden by one) */}
          <GroupLayer
            bind={showGroups}
            data={data}
            layout={layout}
            lens={props.lens}
            lit={lit}
            toScreen={(x, y) => {
              const t = cameraRef.current?.current();
              const box = svgRef.current?.getBoundingClientRect();
              return t && box ? { x: box.left + x * t.k + t.x, y: box.top + y * t.k + t.y } : null;
            }}
            onHover={props.onHoverGroup}
            onOpen={(members, focusId) => void openGroup(members, focusId)}
            shownKey={props.shownGroup}
          />
          {/* the people, grouped by era for assistive tech: "The railway years, group" */}
          <g className="nodes" ref={nodesRef}>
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
                      face={faceId(n.person, eraYear(b.era.from, b.era.to))}
                      selected={props.selectedId === n.id}
                      hovered={props.hoverId === n.id}
                      inPath={lit.has(n.id)}
                      kin={kin.get(n.id)}
                      badges={data.b.meta.badges}
                      onSelect={onSelect}
                      onHover={onHover}
                      onReveal={onReveal}
                      onArrow={onArrow}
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
                <text textAnchor="middle" dy="5">other possible parents</text>
              </g>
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

/** a plate's dates, in tree units: 15.3px at the reading-size floor */
const DATES_PX = 17;

/**
 * A plate's lettering: the name fitted between words, the dates beneath, the block
 * centred on the plate's height, to the right of the face. Shared by the plate and by
 * framings that keep its ink clear.
 */
function plateText(p: BundlePerson, w: number, h: number) {
  // a lone surname standing in for an unknown first name reads as "[?] Lockwood"
  const name = p.placeholder && !p.surname && !/^(unknown|mrs)/i.test(p.name) ? `[?] ${p.name}` : p.name;
  const dates = shortSpan(p);
  // the disagreement mark sits in the top-right corner; the first name line keeps clear of it
  const room = w - TEXT_X - 14;
  const fitted = fitName(name, room, room - (p.conflicts ? 30 : 0), h >= 92 ? 3 : 2);
  // the block of name lines (LINE apart) and dates (DATES below) sits centred on the plate
  const LINE = 23;
  const DATES = 23;
  const block = (fitted.lines.length - 1) * LINE + (dates ? DATES : 0);
  // centre the inked box: ~14px of cap height above the first baseline, ~4.5px of descent below the last
  const nameY = Math.round(h / 2 - block / 2 + 5);
  return { fitted, dates, LINE, DATES, nameY, inkTop: nameY - 15, inkBottom: nameY + block + 5 };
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
 * What a plate says to assistive tech: everything its face shows, in words, and with
 * someone open, how this person is related to them (as the tooltip says).
 * "Clara Penrose, Juniper's grandmother, 1934 – 2011, The railway years, sources disagree"
 */
export function spokenName(p: BundlePerson, ghost: boolean, era?: string, related?: string): string {
  // "c. 1150 – ?" is read as "about 1150, death unknown"
  const dates = shortSpan(p).replace(/^c\. /, 'about ').replace(/ – \?$/, ', death unknown');
  // a plate drawn as another possible parent is never stated as certain
  const kin = related ? related.replace(/^Possibly /, 'possibly ') : ghost ? 'another possible parent' : '';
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

/** an era's span in words: "1850 – 1900", "1940 – now", "before 500" */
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
  ].join(' ');
  return (
    <g className="link-wrap">
      <motion.path d={d} className={cls} />
      {props.onHover && (
        // a finger has no hover: a tap on a line shows its note instead (App clears it on the next tap)
        <motion.path
          d={d}
          className="link-hit"
          onPointerEnter={(e) => e.pointerType !== 'touch' && props.onHover!(undefined, link)}
          onPointerLeave={(e) => e.pointerType !== 'touch' && props.onHover!(undefined)}
          onClick={(e) => {
            e.stopPropagation();
            props.onHover!(undefined, link);
          }}
        />
      )}
    </g>
  );
});

const ARROWS = new Set(['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight']);

/**
 * The far-zoom groups (groups.ts): each a stack of medallions at the middle of the people
 * it stands for, with how many. Drawn in screen pixels (under --kinv), so a group keeps its
 * size as the view zooms, as a face does. Pointing at one names who is in it (App); a
 * click, a tap, Enter or Space zooms in until they part. Its state is set straight from the
 * scene as the zoom crosses a level, so a level change renders this layer alone.
 */
const GroupLayer = memo(function GroupLayer(props: {
  bind: { current: (gs: FaceGroup[], now: boolean) => void };
  data: Indexed;
  layout: Layout;
  lens: string;
  lit: Set<string>;
  toScreen: (x: number, y: number) => { x: number; y: number } | null;
  onHover: (g?: GroupHover) => void;
  onOpen: (members: string[], focusId?: string) => void;
  /** the group whose note is showing (App): a finger's second tap on it zooms in */
  shownKey?: string;
}) {
  const [groups, setGroups] = useState<FaceGroup[]>([]);
  // from a zoom, drawn in the same frame as the people they stand for are hidden (Scene's
  // applyGroups), so no frame shows both the faces and their group
  props.bind.current = (gs, now) => (now ? flushSync(() => setGroups(gs)) : setGroups(gs));
  const { data, layout } = props;
  /** the group a finger tapped once (its note shows); a second tap zooms in */
  const tapped = useRef<string | null>(null);
  const touch = useRef(false);
  const marked = (id: string) => {
    const p = data.people.get(id);
    if (!p) return false;
    if (props.lens === 'documents') return p.hasDocuments;
    if (props.lens === 'badges') return p.tags.some((t) => data.b.meta.badges[t]);
    return false;
  };
  const hover = (g: FaceGroup, r: number, via: GroupHover['via']) => {
    const at = props.toScreen(g.x, g.y);
    if (at) props.onHover({ key: g.key, members: g.members, eras: g.eras, x: at.x, y: at.y, r: r + 6, via });
  };
  return (
    <g className="face-groups">
      {groups.map((g) => {
        const n = g.members.length;
        const r = groupRadius(n);
        const people = g.members.map((m) => data.people.get(m)).filter((p): p is BundlePerson => !!p);
        const band = layout.bands[g.eraIndex]?.era;
        // the face of the period most of them lived in, with no hair or hat: these people, then
        const periods = new Map<string, number>();
        for (const p of people) {
          const f = faceId(p, band ? eraYear(band.from, band.to) : undefined).replace(/-[MFU]$/, '');
          periods.set(f, (periods.get(f) ?? 0) + 1);
        }
        const face = `${[...periods.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? 'face-medieval'}-U`;
        const lensMarks = props.lens === 'documents' || props.lens === 'badges';
        const nMarked = lensMarks ? g.members.filter(marked).length : 0;
        // under "how sure", the ring of the tier most of them are known by (the surer, on a tie)
        const byTier = new Map<string, number>();
        for (const p of people) byTier.set(p.tier, (byTier.get(p.tier) ?? 0) + 1);
        const tier = [...byTier.entries()].sort((a, b) => b[1] - a[1] || TIER_RANK[a[0] as keyof typeof TIER_RANK] - TIER_RANK[b[0] as keyof typeof TIER_RANK])[0]?.[0] ?? 'compiled';
        const nGhosts = g.members.filter((m) => layoutGhost(data, m)).length;
        // all of them known only from tradition or legend: the dotted ring their own faces wear
        const told = people.every((p) => p.tier === 'tradition' || p.tier === 'legend');
        const cls = [
          'face-group',
          `tier-${tier}`,
          // the full Ink ring when most of them are marked; the Ink-edged count alone for a few
          nMarked * 2 >= n ? 'marked' : nMarked ? 'some-marked' : '',
          g.members.some((m) => props.lit.has(m)) ? 'in-path' : '',
          nGhosts === n ? 'ghost' : nGhosts ? 'some-ghosts' : '',
          told ? 'told' : '',
        ].join(' ');
        const families = familyWords(people.map((p) => p.surname ?? ''));
        // how many, or under a highlight how many of them it marks: "3/8"
        const count = nMarked ? `${nMarked}/${n}` : String(n);
        const pillW = 14 + 9.4 * count.length;
        return (
          <g
            key={g.key}
            className={cls}
            transform={`translate(${g.x},${g.y})`}
            role="button"
            tabIndex={0}
            aria-label={`${n} people${n <= 3 ? `: ${people.map((p) => p.name).join('; ')}` : families ? `, ${families}` : ''}, ${eraSpan(layout, g.eras)}${nMarked ? `, ${nMarked} marked` : ''}. Zoom in to see them`}
            onPointerDown={(e) => (touch.current = e.pointerType === 'touch')}
            onPointerEnter={(e) => e.pointerType !== 'touch' && hover(g, r, 'pointer')}
            onPointerLeave={(e) => {
              if (e.pointerType === 'touch') return;
              tapped.current = null;
              props.onHover(undefined);
            }}
            onFocus={(e) => (e.target as Element).matches(':focus-visible') && hover(g, r, 'key')}
            onBlur={() => props.onHover(undefined)}
            onClick={(e) => {
              e.stopPropagation();
              // a finger can't point: the first tap shows who is in it, the second zooms in
              if (touch.current && (tapped.current !== g.key || props.shownKey !== g.key)) {
                tapped.current = g.key;
                hover(g, r, 'touch');
                return;
              }
              tapped.current = null;
              props.onHover(undefined);
              props.onOpen(g.members);
            }}
            onKeyDown={(e) => {
              if (e.key !== 'Enter' && e.key !== ' ') return;
              e.preventDefault();
              props.onHover(undefined);
              props.onOpen(g.members, g.members[0]);
            }}
          >
            <g className="fg-body">
              {/* a wider target than the medallion, for a finger */}
              <circle className="fg-hit" r={Math.max(22, r + 4)} />
              {/* grows a little under the pointer, as a hovered face does */}
              <g className="fg-lift">
              {/* more medallions behind, fanned up and to the right, a shade lighter so each reads
                  as its own: several people here (one behind for two) */}
              {n > 2 && <circle className="fg-back" cx={r * 0.8} cy={-r * 0.6} r={r * 0.82} />}
              <circle className="fg-back" cx={r * 0.42} cy={-r * 0.34} r={r * 0.9} />
              <circle className="fg-well" r={r} />
              <use href={`#${face}`} x={-r} y={-r} width={2 * r} height={2 * r} />
              <circle className="fg-disc" r={r} />
              {/* how many, on a pill at its foot, as "×2" sits on a plate */}
              {/* the count at its lower right, clear of the face's shoulders */}
              <g className="fg-pill" transform={`translate(${r * 0.72},${r * 0.74})`}>
                <rect x={-pillW / 2} y={-12} width={pillW} height={24} rx={12} />
                <text textAnchor="middle" dy="0.36em">{count}</text>
              </g>
              {/* keyboard focus: its own ring, outside everything, which no gold can take over */}
              <circle className="fg-focus" r={r + 6} />
              </g>
            </g>
          </g>
        );
      })}
    </g>
  );
});
/** the era a group keeps to, or the earliest and latest it reaches: "Medieval to Tudor & Stuart England" */
export function eraSpan(layout: Layout, [lo, hi]: [number, number]): string {
  const name = (i: number) => layout.bands[i]?.era.label ?? '';
  // "The harbour boom to the railway years": a "The" or "Our" after "to" is lower case
  return lo === hi ? name(lo) : `${name(hi)} to ${name(lo).replace(/^(The|Our) /, (w) => w.toLowerCase())}`;
}
/** whether a person is drawn only as another possible parent (every place they appear is a ghost) */
function layoutGhost(data: Indexed, id: string) {
  return data.people.get(id)?.reach === 'alternate';
}


const PersonNode = memo(function PersonNode(props: {
  node: LayoutNode;
  pos: Pos;
  cardW: number;
  cardH: number;
  /** the era the person lived in, read out with their name */
  era: string;
  /** their face's symbol id (lib/faces.tsx) */
  face: string;
  selected: boolean;
  hovered: boolean;
  inPath: boolean;
  /** how they are related to the person open, if anyone is */
  kin?: string;
  badges: Record<string, { label: string; short?: string; color?: string }>;
  onSelect: (id: string) => void;
  onHover: (id: string | undefined) => void;
  onReveal: (el: Element) => void;
  /** an arrow key on this plate: see arrowRef in Scene */
  onArrow: (id: string, key: string) => void;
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
    p.hasDocuments ? 'has-docs' : 'no-docs',
    badgeTags.length ? 'has-badges' : 'no-badges',
    p.conflicts ? 'has-conflict' : '',
    node.clamped ? 'clamped' : '',
  ].join(' ');
  const { fitted, dates, LINE, DATES, nameY } = plateText(p, w, h);
  const rx = plateRadius(h);
  return (
    <motion.g style={{ x: pos.x, y: pos.y }} className="pnode">
      <g
        className={cls}
        data-id={node.id}
        // a finger has no hover: App previews a tapped person instead (see onSelect there)
        onPointerEnter={(e) => e.pointerType !== 'touch' && props.onHover(node.id)}
        onPointerLeave={(e) => e.pointerType !== 'touch' && props.onHover(undefined)}
        onClick={(e) => {
          e.stopPropagation();
          props.onSelect(node.id);
        }}
        role="button"
        tabIndex={0}
        aria-label={spokenName(p, node.ghost, props.era, props.kin)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            props.onSelect(node.id);
          } else if (ARROWS.has(e.key)) {
            e.preventDefault();
            props.onArrow(node.id, e.key);
          }
        }}
        onFocus={(e) => {
          // only for focus the reader moved with Tab: a tap focuses too, and a closing
          // panel hands focus back to its plate, and neither should move the view
          if (performance.now() - tabbedAt < 600 && (e.target as Element).matches(':focus-visible')) {
            props.onReveal(e.target as Element);
            // and the keyboard gets the tooltip a pointer would, once the plate has slid into view
            window.setTimeout(() => props.onHover(node.id), 340);
          }
        }}
        onBlur={() => props.onHover(undefined)}
      >
        <g className="lift">
          {/* far zoom: the plate gives way to the face alone; a wider pointer target
              around it, and the ring it wears when hovered, focused or opened (base.css, "far zoom") */}
          <circle className="dot-hit" r={MEDAL_R} />
          <circle className="dot-ring" r={MEDAL_R} />
          <g className="card" transform={`translate(${-w / 2},${-h / 2})`}>
            {/* keyboard focus: a Cut Stone ring outside the plate, clear of the gold edges */}
            <rect className="card-focus" x={-6} y={-6} width={w + 12} height={h + 12} rx={rx + 6} />
            {/* a soft, offset shadow from two stacked shapes: no per-card filters */}
            <rect className="card-shadow" x={-1} y={2} width={w + 2} height={h + 3} rx={rx + 1} opacity={0.3} />
            <rect className="card-shadow" x={0} y={2} width={w} height={h} rx={rx} opacity={0.4} />
            <rect className="card-bg" width={w} height={h} rx={rx} />
            {/* a fine light along the top edge, where polished granite catches it */}
            <line className="card-hi" x1={rx} x2={w - rx} y1={1.2} y2={1.2} />
            {fitted.lines.map((line, i) => (
              <text key={i} className="card-name" x={TEXT_X} y={nameY + i * LINE} style={{ fontSize: fitted.size }}>
                {line}
              </text>
            ))}
            {dates && (
              <text className="card-dates" x={TEXT_X} y={nameY + (fitted.lines.length - 1) * LINE + DATES}>
                {dates}
              </text>
            )}
            {p.paths > 1 && (() => {
              // 16px, as the dates: 14.4px at the reading-size floor
              const bw = Math.max(38, Math.ceil(measureText(`×${p.paths}`, '700 16px')) + 18);
              return (
                <g className="badge-multi" transform={`translate(${w - rx * 0.6 - bw / 2},${-9})`}>
                  <rect x={-bw / 2} y={-13} width={bw} height={26} rx={13} />
                  <text textAnchor="middle" dy="0.36em">×{p.paths}</text>
                </g>
              );
            })()}
            {p.conflicts > 0 && (
              <g className="badge-conflict" transform={`translate(${w - 24},${nameY - 7})`}>
                <path className="bg" d="M0,-10 L10,0 L0,10 L-10,0 Z" />
                <path className="mark" d="M0,-4.5 V1.2 M0,4.6 V4.8" />
              </g>
            )}
            {/* a mark per society, its shape by the society's place in the bundle's
                list, so members read apart without telling colours apart */}
            {badgeTags.slice(0, 3).map((t, i) => (
              <g key={t} className="badge-tag" transform={`translate(${w - 24 - i * 21},${h - 19})`}>
                <SocietyMarkShape index={societyIndex(props.badges, t)} color={props.badges[t].color} size={16} />
              </g>
            ))}
          </g>
          {/* the face, in its medallion at the plate's left end; far out it moves to the
              person's centre and stays when the plate goes (base.css, "the face") */}
          <g className="medal" style={{ '--mx': `${-w / 2 + MEDAL_X}px` } as CSSProperties}>
            <circle className="medal-bg" r={MEDAL_R} />
            <use href={`#${props.face}`} x={-MEDAL_R} y={-MEDAL_R} width={2 * MEDAL_R} height={2 * MEDAL_R} />
            <circle className="medal-ring" r={MEDAL_R} />
          </g>
        </g>
      </g>
    </motion.g>
  );
});

