import { animate, motion, motionValue, type MotionValue, useMotionValue, useTransform } from 'motion/react';
import { memo, useEffect, useImperativeHandle, useLayoutEffect, useRef, type Ref } from 'react';
import type { ZoomTransform } from 'd3-zoom';
import type { Indexed } from '../lib/data';
import { shortSpan, TIER_LABEL } from '../lib/data';
import { type Layout, type LayoutLink, type LayoutNode, linkPath } from '../layout/layout';
import { Atmosphere, type AtmosphereHandle } from './Atmosphere';
import { type Camera, createCamera } from './camera';

export interface SceneHandle {
  camera: () => Camera | null;
  focus: (id: string, k?: number) => Promise<void>;
  /** animate the camera so all the given people fit on screen */
  fit: (ids: string[], opts?: { duration?: number; maxK?: number; pad?: number }) => Promise<void>;
  screenPos: (id: string) => { x: number; y: number } | null;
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

const DARK_FROM = 5;
const LOD = [
  { cls: 'lod-far', max: 0.42 },
  { cls: 'lod-mid', max: 1.35 },
  { cls: 'lod-near', max: Infinity },
];
/** bottom edge of the floating top bar, measured (it wraps on narrow screens) */
const TOP_BAR = () => {
  const el = document.querySelector('.topbar');
  const r = el?.getBoundingClientRect();
  return r && r.height ? Math.round(r.bottom) + 6 : window.innerWidth > 760 ? 86 : 132;
};

export function Scene(props: Props) {
  const { layout, data, reducedMotion } = props;
  const wrapRef = useRef<HTMLDivElement>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  const gRef = useRef<SVGGElement>(null);
  const eraRef = useRef<HTMLDivElement>(null);
  const surnameRef = useRef<SVGGElement>(null);
  const atmosRef = useRef<AtmosphereHandle>(null);
  const cameraRef = useRef<Camera | null>(null);
  const lodRef = useRef('');
  const cullTimer = useRef(0);
  const lastK = useRef(1);
  const reducedRef = useRef(reducedMotion);
  reducedRef.current = reducedMotion;
  const posRef = useRef(new Map<string, Pos>());
  const layoutRef = useRef(layout);
  layoutRef.current = layout;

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
      atmosRef.current?.setTransform(t, layoutRef.current.bands, stratumOf);
      window.clearTimeout(cullTimer.current);
      cullTimer.current = window.setTimeout(() => cullSurnames(t), 90);
    };
    cameraRef.current = createCamera(svg, onTransform, () => reducedRef.current);
    const root = layoutRef.current.byId.get(data.b.meta.rootId);
    // first view: the root just below the top bar, with the sapling above it in view
    const k0 = window.innerWidth > 760 ? 0.62 : 0.5;
    const first = () => {
      const rootScreenY = TOP_BAR() + 250 * k0;
      cameraRef.current?.jumpTo(root?.x ?? 0, root?.y ?? 0, k0, 0.5, Math.min(0.5, rootScreenY / (svg.clientHeight || window.innerHeight)));
    };
    first();
    requestAnimationFrame(first);
    return () => cameraRef.current?.cancel();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /** era labels: stick to the top of the visible part of their band; hide when squeezed */
  const positionEraLabels = (t: ZoomTransform) => {
    const el = eraRef.current;
    if (!el) return;
    const kids = el.children;
    const bands = layoutRef.current.bands;
    const h = el.clientHeight || window.innerHeight;
    let lastBottom = -Infinity;
    for (let i = 0; i < bands.length && i < kids.length; i++) {
      const b = bands[i];
      const y0 = b.y0 * t.k + t.y;
      const y1 = b.y1 * t.k + t.y;
      const node = kids[i] as HTMLElement;
      const top = Math.min(Math.max(y0 + 10, TOP_BAR()), y1 - 44);
      const visible = y1 > TOP_BAR() && y0 < h && y1 - y0 > 46 && top > lastBottom;
      node.style.display = visible ? '' : 'none';
      if (!visible) continue;
      node.style.transform = `translateY(${top}px)`;
      lastBottom = top + 40;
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
        const w = (n.person.surname?.length ?? 4) * 8.6 + 8;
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
    atmosRef.current?.setTransform(cam.current(), layout.bands, stratumOf);
    const t = window.setTimeout(() => cullSurnames(cam.current()), 700);
    return () => window.clearTimeout(t);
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

  useImperativeHandle(props.handleRef, () => ({
    camera: () => cameraRef.current,
    worldPos,
    focus: async (id: string, k = 1.1) => {
      const n = layoutRef.current.byId.get(id);
      if (!n || !cameraRef.current) return;
      const wide = window.innerWidth > 900;
      await cameraRef.current.flyTo(n.x, n.y, wide ? k : Math.min(k, 0.8), { fx: wide ? 0.4 : 0.5, fy: wide ? 0.45 : 0.24 });
    },
    fit: async (ids, opts = {}) => {
      const cam = cameraRef.current;
      const pts = ids.map((id) => layoutRef.current.byId.get(id)).filter(Boolean) as LayoutNode[];
      if (!cam || !pts.length) return;
      const pad = opts.pad ?? 120;
      const x0 = Math.min(...pts.map((p) => p.x)) - props.cardW / 2 - pad;
      const x1 = Math.max(...pts.map((p) => p.x)) + props.cardW / 2 + pad;
      const y0 = Math.min(...pts.map((p) => p.y)) - props.cardH / 2 - pad;
      const y1 = Math.max(...pts.map((p) => p.y)) + props.cardH / 2 + pad;
      const svg = svgRef.current!;
      const paneW = window.innerWidth > 900 && document.querySelector('.pane') ? 440 : 0;
      const sheetH = window.innerWidth <= 900 && document.querySelector('.pane') ? svg.clientHeight * 0.64 : 0;
      const vw = svg.clientWidth - paneW;
      const vh = svg.clientHeight - TOP_BAR() - sheetH;
      const k = Math.min(opts.maxK ?? 1.1, vw / (x1 - x0), vh / (y1 - y0));
      const fx = (vw / 2) / svg.clientWidth;
      const fy = (TOP_BAR() + vh / 2) / svg.clientHeight;
      await cam.flyTo((x0 + x1) / 2, (y0 + y1) / 2, k, { fx, fy, duration: opts.duration });
    },
    screenPos: (id: string) => {
      const n = layoutRef.current.byId.get(id);
      const cam = cameraRef.current;
      if (!n || !cam) return null;
      const t = cam.current();
      const p = pos.get(id);
      return { x: (p ? p.x.get() : n.x) * t.k + t.x, y: (p ? p.y.get() : n.y) * t.k + t.y };
    },
  }));

  const span = { x0: layout.minX - 60000, w: layout.width + 120000 };
  const mistBands = layout.bands.filter((b) => b.era.mist);
  const root = layout.byId.get(data.b.meta.rootId);
  // one annotation per alternate parent set where it leaves the preferred tree
  const altStarts = new Map<string, LayoutLink>();
  for (const l of layout.links) {
    if (!l.ghost || l.extra) continue;
    const child = layout.byId.get(l.child);
    if (child && !child.ghost && !altStarts.has(l.child)) altStarts.set(l.child, l);
  }

  return (
    <div ref={wrapRef} className={`scene lens-${props.lens}`}>
      <svg ref={svgRef} className="scene-svg" onClick={(e) => e.target === svgRef.current && props.onBackground()}>
        <defs>
          <linearGradient id="mist-grad" x1="0" x2="0" y1="0" y2="1">
            <stop offset="0" stopColor="var(--mist)" stopOpacity="0" />
            <stop offset="0.3" stopColor="var(--mist)" stopOpacity="0.22" />
            <stop offset="1" stopColor="var(--mist)" stopOpacity="0.6" />
          </linearGradient>
          <linearGradient id="sky-grad" x1="0" x2="0" y1="0" y2="1">
            <stop offset="0" stopColor="var(--sky-top, #f6efe1)" />
            <stop offset="1" stopColor="var(--sky-bottom, #fbf4e6)" />
          </linearGradient>
          <radialGradient id="crown-grad" cx="50%" cy="40%" r="60%">
            <stop offset="0" stopColor="#8fae6b" />
            <stop offset="1" stopColor="#5e7f45" />
          </radialGradient>
          <filter id="glow" x="-50%" y="-50%" width="200%" height="200%">
            <feGaussianBlur stdDeviation="6" />
          </filter>
        </defs>
        <g ref={gRef}>
          <g className="strata">
            <rect x={span.x0} width={span.w} y={-8000} height={8000} fill="url(#sky-grad)" />
            {layout.bands.map((b) => (
              <rect key={b.era.id} x={span.x0} width={span.w} y={b.y0} height={b.y1 - b.y0 + (b.index === nBands - 1 ? 6000 : 0)} className={`stratum stratum-${b.index}`} style={{ fill: `var(--stratum-${stratumOf(b.index)})` }} />
            ))}
            {layout.bands.map((b) => (b.index ? <line key={`l-${b.era.id}`} x1={span.x0} x2={span.x0 + span.w} y1={b.y0} y2={b.y0} className={`stratum-edge${stratumOf(b.index) >= DARK_FROM ? ' on-dark' : ''}`} /> : null))}
            {mistBands.map((b) => (
              <g key={`m-${b.era.id}`} className="mist">
                <rect x={span.x0} width={span.w} y={b.y0 - 200} height={b.y1 - b.y0 + 6200} fill="url(#mist-grad)" />
              </g>
            ))}
            <line className="surface" x1={span.x0} x2={span.x0 + span.w} y1={0} y2={0} />
          </g>
          {root && <Sapling x={root.x} y={root.y - props.cardH / 2} />}
          <g className="links">
            {layout.links.map((l) => (
              <LinkPath key={l.id} link={l} pos={pos} cardH={props.cardH} onHover={props.onHover} inPath={props.pathIds.has(l.child) && props.pathIds.has(l.parent)} dark={stratumOf(layout.byId.get(l.parent)?.eraIndex ?? 0) >= DARK_FROM} />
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
          <g className="alt-notes">
            {[...altStarts.values()].map((l) => (
              <AltNote key={`a-${l.id}`} link={l} pos={pos} cardH={props.cardH} />
            ))}
          </g>
          <g className="surnames" ref={surnameRef}>
            {layout.nodes
              .filter((n) => n.person.surname && (!childOf.get(n.id) || data.people.get(childOf.get(n.id)!)?.surname !== n.person.surname))
              .map((n) => (
                <SurnameLabel key={`s-${n.id}`} node={n} pos={pos.get(n.id)!} dark={stratumOf(n.eraIndex) >= DARK_FROM} />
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
                dark={stratumOf(n.eraIndex) >= DARK_FROM}
                thumb={n.person.mediaIds.length ? data.media.get(n.person.mediaIds[0])?.thumb : undefined}
                badges={data.b.meta.badges}
                onSelect={props.onSelect}
                onHover={props.onHover}
                onToggle={props.onToggle}
              />
            ))}
          </g>
        </g>
      </svg>
      <Atmosphere ref={atmosRef} reducedMotion={reducedMotion} />
      <div ref={eraRef} className="era-rail" aria-hidden="true">
        {layout.bands.map((b) => (
          <div key={b.era.id} className={`era-label${b.era.mist ? ' era-mist' : ''}${stratumOf(b.index) >= DARK_FROM ? ' on-dark' : ''}`}>
            <span className="era-name">{b.era.label}</span>
            <span className="era-years">{eraYears(b.era.from, b.era.to)}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

export function eraYears(from?: number, to?: number) {
  const f = (y: number) => (y < 0 ? `${-y} BC` : String(y));
  if (from !== undefined && to !== undefined) return `${f(from)}–${f(to)}`;
  if (from !== undefined) return `${f(from)} – now`;
  if (to !== undefined) return `before ${f(to)}`;
  return '';
}

/** A young tree growing from the surface above the root person. */
const Sapling = memo(function Sapling({ x, y }: { x: number; y: number }) {
  const leaves = [
    [-46, -150, 44], [0, -178, 52], [46, -150, 44], [-26, -118, 38], [28, -116, 40], [0, -134, 46],
  ];
  const blossoms = [[-52, -160], [-10, -196], [40, -170], [58, -132], [-38, -122], [14, -150], [-20, -168], [30, -198]];
  return (
    <g className="sapling" transform={`translate(${x},${y})`} aria-hidden="true">
      <path className="trunk" d="M-7,0 C-6,-40 -5,-70 -3,-104 L3,-104 C5,-70 6,-40 7,0 Z" />
      <path className="branch" d="M-2,-80 C-14,-96 -26,-104 -38,-112" />
      <path className="branch" d="M2,-90 C14,-104 26,-110 40,-118" />
      <g className="crown">
        {leaves.map(([cx, cy, r], i) => (
          <circle key={i} cx={cx} cy={cy} r={r} />
        ))}
      </g>
      <g className="blossoms">
        {blossoms.map(([cx, cy], i) => (
          <circle key={i} cx={cx} cy={cy} r={5.5} />
        ))}
      </g>
      <path className="grass" d="M-90,-2 q10,-14 14,0 q6,-18 12,0 q8,-12 12,0 M60,-2 q8,-14 12,0 q6,-16 12,0 q8,-12 12,0" />
    </g>
  );
});

const LinkPath = memo(function LinkPath(props: {
  link: LayoutLink;
  pos: Map<string, Pos>;
  cardH: number;
  inPath?: boolean;
  glow?: boolean;
  dark?: boolean;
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
    props.dark ? 'on-dark' : '',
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

const AltNote = memo(function AltNote({ link, pos, cardH }: { link: LayoutLink; pos: Map<string, Pos>; cardH: number }) {
  const c = pos.get(link.child)!;
  const p = pos.get(link.parent)!;
  const x = useTransform([c.x, p.x], ([cx, px]: number[]) => cx + (px - cx) * 0.5);
  const y = useTransform([c.y, p.y], ([cy, py]: number[]) => cy + cardH / 2 + (py - cy - cardH) * 0.5);
  return (
    <motion.g style={{ x, y }} className="alt-note">
      <rect x={-78} y={-12} width={156} height={22} rx={11} />
      <text textAnchor="middle" dy="4">alternate parents · {TIER_LABEL[link.tier].toLowerCase()}</text>
    </motion.g>
  );
});

const SurnameLabel = memo(function SurnameLabel({ node, pos, dark }: { node: LayoutNode; pos: Pos; dark: boolean }) {
  return (
    <motion.g style={{ x: pos.x, y: pos.y }} className={`surname${node.ghost ? ' ghost' : ''}${dark ? ' on-dark' : ''}`} data-id={node.id}>
      <text className="surname-text" textAnchor="middle" dy="0.35em">
        {node.person.surname}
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
  dark: boolean;
  thumb?: string;
  badges: Record<string, { label: string; short?: string; color?: string }>;
  onSelect: (id: string) => void;
  onHover: (id: string | undefined) => void;
  onToggle: (id: string, open: boolean) => void;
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
    props.dark ? 'on-dark' : '',
  ].join(' ');
  // a lone surname standing in for an unknown first name reads as "[?] Lockwood"
  const name = p.placeholder && !p.surname && !/^(unknown|mrs)/i.test(p.name) ? `[?] ${p.name}` : p.name;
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
    >
      <g className="lift">
        <circle className="dot" r={9} />
        <g className="card" transform={`translate(${-w / 2},${-h / 2})`}>
          <rect className="card-shadow" x={2} y={3} width={w} height={h} rx={5} />
          <rect className="card-bg" width={w} height={h} rx={5} />
          <rect className="card-tier" width={4} height={h} rx={2} />
          <text className="card-name" x={12} y={23}>
            {truncate(name, 23)}
          </text>
          <text className="card-dates" x={12} y={42}>
            {shortSpan(p)}
          </text>
          {props.thumb && (
            <g className="card-thumb" transform={`translate(${w + 6},${-4})`}>
              <rect width={50} height={h + 8} rx={3} />
              <image href={props.thumb} x={3} y={3} width={44} height={h + 2} preserveAspectRatio="xMidYMid slice" />
            </g>
          )}
          {p.paths > 1 && (
            <g className="badge-multi" transform={`translate(${w - 8},${-6})`}>
              <circle r={12} />
              <text textAnchor="middle" dy="0.35em">×{p.paths}</text>
            </g>
          )}
          {p.conflicts > 0 && (
            <g className="badge-conflict" transform={`translate(${w - (p.paths > 1 ? 34 : 8)},${-6})`}>
              <title>Sources disagree about this person</title>
              <circle r={11} />
              <text textAnchor="middle" dy="0.38em">!</text>
            </g>
          )}
          {badgeTags.slice(0, 3).map((t, i) => (
            <g key={t} className="badge-tag" transform={`translate(${w - 16 - i * 22},${h - 13})`}>
              <title>{props.badges[t].label}</title>
              <circle r={8} style={{ fill: props.badges[t].color }} />
              <text textAnchor="middle" dy="0.35em">{props.badges[t].short ?? props.badges[t].label[0]}</text>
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
          role="button"
          aria-label={`Show ${node.hiddenAncestors} more ancestors`}
        >
          <line y1={-18} y2={-8} />
          <rect x={-30} y={-8} width={60} height={22} rx={11} />
          <text textAnchor="middle" dy="7">+{node.hiddenAncestors}</text>
        </g>
      )}
    </motion.g>
  );
});

function truncate(s: string, n: number) {
  return s.length > n ? `${s.slice(0, n - 1)}…` : s;
}
