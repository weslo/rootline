import { type CSSProperties, type ReactNode, type RefObject, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import type { Bundle, BundlePerson } from '../schema/bundle';
import { computeLayout, DEFAULT_LAYOUT, type LayoutLink, linesFrom } from './layout/layout';
import { indexBundle, type Indexed, lifeSpan, shortSpan, sidePanel, TIER_HELP, TIER_LABEL } from './lib/data';
import { eraYear, faceId, Medal } from './lib/faces';
import { kinship } from './lib/kin';
import { BookIcon, ChevronIcon, MinusIcon, OakMark, PlusIcon, SearchIcon, WholeIcon } from './lib/icons';
import { loadBundle } from './lib/loadBundle';
import { SocietyMark, societyIndex } from './lib/marks';
import { setHash, useHash } from './lib/router';
import { safeStorage } from './lib/safeStorage';
import { hasYear, matchReason, peopleSearch } from './lib/search';
import { Lightbox } from './pane/Lightbox';
import { Pane, TierLine } from './pane/Pane';
import { eraSpan, FAR_K, type GroupHover, Scene, type SceneHandle } from './scene/Scene';
import { familyWords } from './scene/groups';
import { Guide, LineSample } from './pane/Guide';
import { LIKELIEST, ParentsNote, ViewOptions } from './ViewOptions';

/** Name plates, a face at the left end: a pill on big screens; below 900px narrower
 *  and taller (three lines of name), so more of the family fits an iPad at reading size. */
const PLATE = { wide: { w: 260, h: 80 }, narrow: { w: 248, h: 96 } };

/** whether a media query matches, kept current: one query list per query, read as an external
 *  store, so a render between a resize and the query's change event can never lose it (an
 *  iPad turned past 900px wide once kept its narrow plates) */
function useMediaQuery(query: string) {
  const q = useMemo(() => (typeof window !== 'undefined' ? window.matchMedia(query) : undefined), [query]);
  return useSyncExternalStore(
    (on) => {
      q?.addEventListener('change', on);
      return () => q?.removeEventListener('change', on);
    },
    () => !!q?.matches,
    () => false,
  );
}

const usePrefersReducedMotion = () => useMediaQuery('(prefers-reduced-motion: reduce)');

export function App() {
  const [bundle, setBundle] = useState<Bundle | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [bytes, setBytes] = useState(0);

  const load = useCallback(() => {
    loadBundle(setBytes)
      .then((b) => setBundle(b))
      .catch((e: Error) => setError(e.message));
  }, []);
  useEffect(load, [load]);
  const [stale, setStale] = useState(false);
  useEffect(() => {
    // dev server: data files changed → refetch in place
    if (import.meta.hot) {
      import.meta.hot.on('rootline:data', load);
      import.meta.hot.on('rootline:engine-stale', () => setStale(true));
    }
  }, [load]);

  if (error)
    return (
      <div className="boot error" role="alert">
        <div className="boot-error">
          <p>The family tree didn't load. Check the internet connection, then try again.</p>
          <button className="pbtn" onClick={() => { setError(null); setBytes(0); load(); }}>Try again</button>
          <details>
            <summary>Technical details</summary>
            <code>{error}</code>
          </details>
        </div>
      </div>
    );
  if (!bundle) return <div className="boot">Loading the family{bytes ? ` · ${Math.round(bytes / 1024)} KB` : ''}</div>;
  return (
    <>
      <Viewer bundle={bundle} />
      {stale && <div className="dev-stale">Engine build code changed: restart <code>rootline dev</code> to see it.</div>}
    </>
  );
}

/** Who a highlight marks: people with documents, or members of a society ("how sure"
 *  shades everyone, so it marks no one in particular). */
function lensMarks(lens: string, b: Bundle): ((p: BundlePerson) => boolean) | null {
  if (lens === 'documents') return (p) => p.hasDocuments;
  if (lens === 'badges') return (p) => p.tags.some((t) => b.meta.badges[t]);
  return null;
}

/** a highlight in a word or two, as the header's menu names it */
const LENS_WORD: Record<string, string> = { confidence: 'how sure', documents: 'documents', badges: 'societies' };

/** Where the people a highlight marks are: how many there are, and how many of them
 *  are in view (not under the panel or the key itself). */
interface LensSeen {
  total: number;
  inView: number;
  /** of those in view, how many are inside a far-zoom group's medallion */
  grouped: number;
}

/** A key's swatch: a small plate with its face set proud of the left end and a stroke for the
 *  name, drawn in the highlight's own fills and rings; far out, where the plates have drawn in
 *  to their faces, the face alone (chrome.css). */
function Swatch({ kind }: { kind: string }) {
  return (
    // narrowed to its face (chrome.css), it keeps its scale and its left end: the face
    <svg className={`sw-plate sw-${kind}`} width="52" height="22" viewBox="0 0 52 22" preserveAspectRatio="xMinYMid slice" aria-hidden="true">
      <rect className="sw-r" x="6" y="4" width="45" height="15" rx="2.5" />
      {/* the name and the dates */}
      <line className="sw-name" x1="22" x2="43" y1="9" y2="9" />
      <line className="sw-dates" x1="22" x2="34" y1="14" y2="14" />
      {/* the medallion, set proud of the end, with a head and shoulders in it */}
      <circle className="sw-ring" cx="10" cy="11" r="8.5" />
      <g className="sw-face">
        <circle cx="10" cy="9" r="2.9" />
        <path d="M5.2 17.6c.6-2.9 2.6-4.4 4.8-4.4s4.2 1.5 4.8 4.4a8.5 8.5 0 0 1-9.6 0z" />
      </g>
    </svg>
  );
}

/**
 * While a highlight is on: what it shows, in plain words, how many people it marks
 * and how many of them are in view, a way to bring them into view, and a way to stop.
 * One row along the foot of the stone, docked in its corner, so it covers as little
 * of the tree as it can.
 */
function LensKey({ lens, badges, seen, onShow, onStop }: {
  lens: string;
  badges: Bundle['meta']['badges'];
  seen?: LensSeen;
  onShow: () => void;
  onStop: () => void;
}) {
  const people = (n: number) => `${n} ${n === 1 ? 'person' : 'people'}`;
  const where = !seen || !seen.total ? '' : seen.inView === seen.total ? (seen.total === 1 ? 'in view' : 'all in view') : seen.inView ? `${seen.inView} in view` : 'none in view';
  // far out, some of them may be in view only inside a group's medallion: say so
  const inGroups = seen?.grouped ? `, ${seen.grouped === seen.inView && seen.inView > 1 ? 'all' : seen.grouped} in groups` : '';
  return (
    <section className={`lens-key lens-key-${lens}`} aria-label="What the highlight shows">
      <p className="lk-title">
        {lens === 'confidence' && 'How sure each person’s place in the tree is'}
        {lens === 'documents' && 'People with documents'}
        {lens === 'badges' && 'Society members'}
      </p>
      <ul>
        {lens === 'confidence' &&
          // each swatch is a small plate whose face ring is drawn as the stone draws it under this highlight
          (['documented', 'published', 'compiled', 'tradition', 'legend'] as const).map((t) => (
            <li key={t}>
              <Swatch kind={t} />
              {TIER_LABEL[t]}
            </li>
          ))}
        {lens === 'documents' && (
          <>
            <li><Swatch kind="marked" />Has documents</li>
            <li><Swatch kind="faded" />None yet</li>
          </>
        )}
        {lens === 'badges' && (
          <>
            <li><Swatch kind="marked" />A member</li>
            {/* each society by its own shape, as the plates mark them, not by colour alone */}
            {Object.entries(badges).map(([tag, b]) => (
              <li key={tag}><SocietyMark index={societyIndex(badges, tag)} color={b.color} size={14} />{b.label}</li>
            ))}
          </>
        )}
      </ul>
      {seen && (
        <p className="lk-count">
          {/* read out once, as the highlight comes on; how many are in view changes with every
              step of a pan, and is there to see, not to be heard each time */}
          <span role="status">
            {seen.total
              ? people(seen.total)
              : lens === 'documents'
                ? 'No one has a document to see yet'
                : 'No one is marked as a society member yet'}
          </span>
          {seen.total ? <span aria-hidden="true"> · {where}{inGroups}</span> : null}
        </p>
      )}
      {seen && seen.total > 0 && seen.inView < seen.total && (
        <button className="lk-show" onClick={onShow}>
          {seen.inView ? 'Show more' : 'Show them'}
        </button>
      )}
      <button className="lens-stop" onClick={onStop}>Stop<span className="lk-wide"> highlighting</span></button>
    </section>
  );
}

/**
 * A note about what the pointer is on: centred above it (`top`) or below it (`below`),
 * on the side asked for (`prefer`) where there is room, and always wholly inside the
 * window. `side` sets it beside the point instead, right of it where there is room:
 * a line's note sits off the line rather than on it.
 */
function Tooltip({ x, top, below, prefer = 'above', side: besidePoint, reach = 18, avoid, children }: {
  x: number;
  top: number;
  below: number;
  prefer?: 'above' | 'below';
  side?: boolean;
  /** how far either side of x the thing pointed at reaches, for a note set beside it */
  reach?: number;
  /** a box on screen the note never covers: the plate of the person open */
  avoid?: { left: number; top: number; right: number; bottom: number };
  children: ReactNode;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [at, setAt] = useState<{ left: number; top: number; caret: string; cx: number } | null>(null);
  // measured after every render, since the note's own size changes with its text; setAt keeps
  // the same object when nothing moved, so this settles after one pass
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const m = 8;
    const gap = 12;
    const w = el.offsetWidth;
    const h = el.offsetHeight;
    // the open stone: left of a side panel or above a sheet, which a note never covers
    const panel = document.querySelector('.pane')?.getBoundingClientRect();
    const side = sidePanel();
    const W = panel && side ? panel.left : window.innerWidth;
    const H = panel && !side ? panel.top : window.innerHeight;
    // nor the header: a note's top edge stays below it
    const T = (document.querySelector('.topbar')?.getBoundingClientRect().bottom ?? 0) + m;
    // nor the highlight's key, docked in the corner
    const dock = document.querySelector('.stage-dock');
    const d = dock?.childElementCount ? dock.getBoundingClientRect() : null;
    const onDock = (n: { left: number; top: number }) => !!d && d.width > 0 && n.left < d.right && n.left + w > d.left && n.top + h > d.top && n.top < d.bottom;
    const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
    type At = { left: number; top: number; caret: string; cx: number };
    const besideAt = (onRight: boolean): At | null => {
      const left = onRight ? x + reach + gap : x - reach - gap - w;
      if (left < m || left + w > W - m) return null;
      return { left, top: clamp((top + below) / 2 - h / 2, T, H - m - h), caret: onRight ? 'left' : 'right', cx: 0 };
    };
    const beside = (): At => besideAt(true) ?? besideAt(false) ?? { left: m, top: clamp((top + below) / 2 - h / 2, T, H - m - h), caret: 'right', cx: 0 };
    const centred = (where: 'above' | 'below'): At | null => {
      if (where === 'above' ? top - gap - h < T : below + gap + h > H - m) return null;
      const left = clamp(x - w / 2, m, W - m - w);
      return { left, top: where === 'above' ? top - gap - h : below + gap, caret: where === 'above' ? 'down' : 'up', cx: clamp(x - left, 14, w - 14) };
    };
    const onAvoid = (n: At) => !!avoid && n.left < avoid.right && n.left + w > avoid.left && n.top < avoid.bottom && n.top + h > avoid.top;
    let next: At;
    if (besidePoint) next = beside();
    else {
      // the side asked for (away from the person open), else beside the plate, else the other
      // side: the first that covers neither the person open nor the key, else the first that
      // spares the person open, else whatever fits
      const tries = [centred(prefer), besideAt(true), besideAt(false), centred(prefer === 'above' ? 'below' : 'above')].filter((n): n is At => !!n);
      // and, where the person open sits right next to this one, above or below but slid
      // sideways clear of their plate, the caret still at the one pointed at
      if (avoid) {
        for (const n of [...tries]) {
          if (n.caret !== 'down' && n.caret !== 'up') continue;
          for (const left of [avoid.right + 8, avoid.left - 8 - w]) {
            if (left >= m && left + w <= W - m) tries.push({ ...n, left, cx: clamp(x - left, 14, w - 14) });
          }
        }
      }
      next = tries.find((n) => !onAvoid(n) && !onDock(n)) ?? tries.find((n) => !onAvoid(n)) ?? tries[0] ?? beside();
    }
    // and failing that, just clear of the key's top
    if (d && onDock(next)) next = { ...next, top: Math.max(T, d.top - m - h) };
    setAt((a) => (a && a.left === next.left && a.top === next.top && a.caret === next.caret && a.cx === next.cx ? a : next));
  });
  return (
    <div
      ref={ref}
      className={`tooltip caret-${at?.caret ?? 'down'}`}
      style={{ left: at?.left ?? -9999, top: at?.top ?? 0, transform: 'none', '--cx': `${at?.cx ?? 0}px` } as CSSProperties}
    >
      {children}
    </div>
  );
}

/** A far-zoom group's tooltip: how many, which families, when, a few of the names, and what
 *  a highlight marks among them. */
function GroupTip({ g, data, era, lens, nearest }: {
  g: GroupHover;
  data: Indexed;
  era: string;
  lens: string;
  /** with someone open: the one in the group nearest them, and how they are related */
  nearest?: { id: string; kin: string };
}) {
  const all = g.members.map((id) => data.people.get(id)).filter((p): p is BundlePerson => !!p);
  const isMarked = (p: BundlePerson) => (lens === 'documents' ? p.hasDocuments : lens === 'badges' ? p.tags.some((t) => data.b.meta.badges[t]) : false);
  // the names worth reading first: whoever a highlight marks (the nearest is named above)
  const people = all.filter((p) => p.id !== nearest?.id).sort((a, b) => Number(isMarked(b)) - Number(isMarked(a)));
  // recorded surnames only: "Edward III, King of England" has none, and is no England; and
  // for three or fewer, the names say it already
  const families = all.length > 3 ? familyWords(all.map((p) => p.surname ?? '')) : '';
  const names = people.slice(0, 3).map((p) => p.name);
  const more = people.length - names.length;
  const marked = all.filter(isMarked).length;
  const ghosts = all.filter((p) => p.reach === 'alternate').length;
  const tiers = (['documented', 'published', 'compiled', 'tradition', 'legend'] as const)
    .map((t) => [t, all.filter((p) => p.tier === t).length] as const)
    .filter(([, n]) => n);
  return (
    <>
      <div className="t-name">
        {all.length} people
        {marked > 0 && <span className="t-of"> · {lens === 'documents' ? `${marked} with documents` : `${marked} in a society`}</span>}
      </div>
      {lens === 'confidence' && <div className="t-sub">{tiers.map(([t, n]) => `${n} ${TIER_LABEL[t].toLowerCase()}`).join(' · ')}</div>}
      <div className="t-sub">{era}</div>
      {families && <div className="t-sub">{families.charAt(0).toUpperCase() + families.slice(1)}</div>}
      {nearest && <div className="t-kin kinship">{nearest.kin}: {data.people.get(nearest.id)?.name}</div>}
      {/* names set apart by a dot, for names with commas in them ("Eda, Daughter of the River") */}
      {names.length > 0 && <div className="t-meta">{nearest ? 'With ' : ''}{names.join(' · ')}{more > 0 ? ` · and ${more} more` : ''}</div>}
      {marked > 0 && marked <= 3 && <div className="t-meta">{lens === 'documents' ? 'With documents' : 'In a society'}: {all.filter(isMarked).map((p) => p.name).join(' · ')}</div>}
      {ghosts > 0 && (
        <div className="t-meta">
          {ghosts === all.length ? 'All other possible parents' : `Other possible ${ghosts === 1 ? 'parent' : 'parents'}: ${all.filter((p) => p.reach === 'alternate').slice(0, 3).map((p) => p.name).join(' · ')}`}
        </div>
      )}
      <div className="t-tap">{g.via === 'touch' ? 'Tap again to zoom in' : g.via === 'key' ? 'Enter to zoom in' : 'Click to zoom in'}</div>
    </>
  );
}

/**
 * The zoom buttons, in the stage's lower right: in, out, and the whole tree, each a 44px
 * target with its name for a screen reader; a button that can go no further says so by
 * dimming. The same as "+", "-" and "0" on a keyboard.
 */
function ZoomControls({ scene }: { scene: RefObject<SceneHandle | null> }) {
  const [at, setAt] = useState({ out: false, in: false });
  useEffect(() => {
    let raf = 0;
    let off: (() => void) | undefined;
    const read = () => {
      raf = 0;
      const l = scene.current?.limits();
      if (l) setAt((a) => (a.out === l.out && a.in === l.in ? a : l));
    };
    const soon = () => {
      if (!raf) raf = requestAnimationFrame(read);
    };
    // the camera is made once the stone is laid out: watch it from the first frame it is there
    const hook = () => {
      const cam = scene.current?.camera();
      if (!cam) return void (raf = requestAnimationFrame(hook));
      off = cam.watch(soon);
      read();
    };
    hook();
    return () => {
      off?.();
      cancelAnimationFrame(raf);
    };
  }, [scene]);
  return (
    <div className="zoom-ctl" role="group" aria-label="Zoom">
      <button className="zbtn" aria-label="Zoom in" aria-disabled={at.in} onClick={() => scene.current?.zoomBy(1.6)}>
        <PlusIcon />
      </button>
      <button className="zbtn" aria-label="Zoom out" aria-disabled={at.out} onClick={() => scene.current?.zoomBy(1 / 1.6)}>
        <MinusIcon />
      </button>
      <button className="zbtn" aria-label="Show the whole tree" aria-disabled={at.out} onClick={() => scene.current?.whole()}>
        <WholeIcon />
      </button>
    </div>
  );
}

/** A line's tooltip: the line as the key draws it, its kind and what that means, and whom it joins. */
function LineTip({ link, data }: { link: LayoutLink; data: Indexed }) {
  const parent = data.people.get(link.parent);
  const child = data.people.get(link.child);
  const role = parent?.sex === 'F' ? 'mother' : parent?.sex === 'M' ? 'father' : 'parent';
  return (
    <>
      {/* whom it joins, then what kind of line it is (the one heading) and what that means */}
      <p className="t-joins">
        {parent?.name}, {link.rel.status !== 'preferred' ? 'possibly the ' : ''}
        {role}{link.rel.qualifier !== 'biological' ? ` (${link.rel.qualifier})` : ''} of {child?.name}
      </p>
      <div className="t-line">
        <LineSample cls={`link tier-${link.tier}${link.ghost ? ' ghost' : ''}`} />
        <span className="t-line-kind">{TIER_LABEL[link.tier]}{link.ghost ? ', another version' : ''}</span>
      </div>
      <p className="t-help">
        {TIER_HELP[link.tier]}.{link.ghost ? ' A faint, dashed line leads to other possible parents.' : ''}
      </p>
    </>
  );
}

function Viewer({ bundle }: { bundle: Bundle }) {
  const data: Indexed = useMemo(() => indexBundle(bundle), [bundle]);
  const prefersReduced = usePrefersReducedMotion();
  const [calm, setCalm] = useState(() => safeStorage.get('calm') === 'on');
  const [guideOpen, setGuideOpen] = useState(false);
  const narrow = useMediaQuery('(max-width: 900px)');
  // a thin screen (not a short one): the header is one row, and search folds out below it
  const thinHeader = useMediaQuery('(max-width: 900px) and (min-height: 501px)');
  const [searchShown, setSearchShown] = useState(false);
  const { w: CARD_W, h: CARD_H } = narrow ? PLATE.narrow : PLATE.wide;
  const reducedMotion = prefersReduced || calm;
  const hash = useHash();
  const selectedId = data.people.has(hash) ? hash : undefined;
  // every possible parent is drawn unless the reader asks for the likeliest only, and only for
  // this visit: a tree handed on to the next reader is never left with people missing
  const [likeliestOnly, setLikeliestOnly] = useState(() => safeStorage.sessionGet('likeliest-only') === 'on');
  const showAlternates = !likeliestOnly;
  const [hover, setHover] = useState<{ id?: string; link?: LayoutLink }>({});
  // far out, the group of people under the pointer (Scene's GroupLayer)
  const [hoverGroup, setHoverGroup] = useState<GroupHover | undefined>();
  // the highlight lasts for the visit, as "Likeliest parents only" does
  const [lens, setLens] = useState(() => safeStorage.sessionGet('lens') ?? 'none');
  useEffect(() => safeStorage.sessionSet('lens', lens), [lens]);
  // on a sheet, the highlight's key opened from the chip on its band (closed again with a new
  // highlight or a new person)
  const [chipKey, setChipKey] = useState(false);
  useEffect(() => setChipKey(false), [lens, selectedId]);
  const [lensSeen, setLensSeen] = useState<LensSeen | undefined>();
  const [mediaOpen, setMediaOpen] = useState<{ id: string; region?: string } | null>(null);
  const [query, setQuery] = useState('');
  // the results drop closes when the reader taps or tabs away (the query stays) and
  // opens again when they come back to the field
  const [resultsOpen, setResultsOpen] = useState(false);
  // a link to someone who isn't in the tree (stale or mistyped): say so, at the search,
  // naming the link ('' when there is none)
  const [notFound, setNotFound] = useState('');
  const searchRef = useRef<HTMLDivElement>(null);
  const searchBtnRef = useRef<HTMLButtonElement>(null);
  // the search folded out: the field takes the keyboard; a stale link's note shows it too
  useEffect(() => {
    if (searchShown && thinHeader) inputRef.current?.focus();
  }, [searchShown, thinHeader]);
  useEffect(() => {
    if (notFound) setSearchShown(true);
  }, [notFound]);
  const inputRef = useRef<HTMLInputElement>(null);
  const sceneRef = useRef<SceneHandle>(null);
  const treeEnd = useRef<HTMLSpanElement>(null);
  const focusedOnce = useRef(false);
  const openedWith = useRef(selectedId);
  const pointer = useRef({ x: 0, y: 0 });
  /** the kind of pointer that last touched the page: on a touch screen a tap on bare
   *  stone is far more often a stray thumb than a wish to close the panel */
  const lastPointer = useRef('');
  useEffect(() => {
    const on = (e: PointerEvent) => {
      lastPointer.current = e.pointerType;
    };
    window.addEventListener('pointerdown', on, true);
    return () => window.removeEventListener('pointerdown', on, true);
  }, []);
  // from anywhere but a field: "/" goes to the search, as on most sites with one; "+" and "-"
  // zoom in and out; "0" shows the whole tree
  useEffect(() => {
    const on = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const t = e.target;
      if (t instanceof Element && t.closest('input, textarea, select, [contenteditable="true"], .lightbox')) return;
      if (e.key === '/') {
        setSearchShown(true);
        inputRef.current?.focus();
      }
      else if (e.key === '+' || e.key === '=') sceneRef.current?.zoomBy(1.5);
      else if (e.key === '-' || e.key === '_') sceneRef.current?.zoomBy(1 / 1.5);
      else if (e.key === '0') sceneRef.current?.whole();
      else return;
      e.preventDefault();
    };
    document.addEventListener('keydown', on);
    return () => document.removeEventListener('keydown', on);
  }, []);
  /** the person a finger last tapped to preview (see onSelect on the Scene) */
  const tapped = useRef<string | null>(null);
  /** the person just opened from the tree itself: the view keeps the reader's zoom */
  const fromTree = useRef<string | null>(null);

  useEffect(() => safeStorage.sessionSet('likeliest-only', likeliestOnly ? 'on' : 'off'), [likeliestOnly]);
  // the people drawn only as other possible parents, whom "Likeliest parents only" leaves out
  const alternateCount = useMemo(() => bundle.people.filter((p) => p.reach === 'alternate').length, [bundle]);

  const layout = useMemo(
    () =>
      computeLayout(bundle, {
        ...DEFAULT_LAYOUT,
        cardW: CARD_W,
        cardH: CARD_H,
        showAlternates,
      }),
    [bundle, showAlternates, CARD_W, CARD_H],
  );
  // with someone open, every nearest line from them: the pointer on anyone else draws
  // theirs in gold, and the tooltip, search and each plate's name say how they are related
  const lineFrom = useMemo(() => (selectedId ? linesFrom(layout, selectedId) : undefined), [layout, selectedId]);
  // pointing at a group far out: the one in it nearest the person open (the fewest links)
  const groupNearest = useMemo(() => {
    if (!selectedId || !hoverGroup || !lineFrom) return undefined;
    let best: { id: string; n: number } | undefined;
    for (const m of hoverGroup.members) {
      const l = lineFrom(m);
      if (l && (!best || l.ids.length < best.n)) best = { id: m, n: l.ids.length };
    }
    return best?.id;
  }, [selectedId, hoverGroup, lineFrom]);
  const previewTo = hover.id ?? groupNearest;
  const previewIds = useMemo(
    () => new Set(selectedId && previewTo && previewTo !== selectedId ? (lineFrom?.(previewTo)?.ids ?? []) : []),
    [lineFrom, selectedId, previewTo],
  );
  const kin = useMemo(() => {
    const m = new Map<string, string>();
    if (lineFrom) for (const n of layout.nodes) m.set(n.id, kinship(lineFrom(n.id), data));
    return m;
  }, [lineFrom, layout, data]);

  // select from the URL hash → fly there
  useEffect(() => {
    if (selectedId) {
      const instant = !focusedOnce.current && selectedId === openedWith.current;
      focusedOnce.current = true;
      // opened from the tree: no flight and no zoom, only a slide where the panel
      // (or the sheet) would cover them
      const tree = fromTree.current === selectedId;
      fromTree.current = null;
      if (tree) {
        const t = setTimeout(() => sceneRef.current?.reveal(selectedId), 60);
        return () => clearTimeout(t);
      }
      // after the first-view framing has run (it waits a frame), then land or fly
      const t = setTimeout(() => void sceneRef.current?.focus(selectedId, 1.05, instant), instant ? 40 : 60);
      return () => clearTimeout(t);
    }
  }, [selectedId]);

  // names from the start of a word, places, and years as years (see lib/search.ts)
  const search = useMemo(() => peopleSearch(bundle.people), [bundle]);
  const found = query.trim() ? search(query) : [];
  // the nearest eight, then all of them on asking (the list scrolls within the drop)
  const [allFor, setAllFor] = useState<string | null>(null);
  const results = allFor === query ? found : found.slice(0, 8);
  const moreFound = found.length - results.length;
  // a combobox: the arrow keys move through the people found (and "Show all"), Enter
  // opens the one marked, Escape closes the list. The mark belongs to its query.
  const listOpen = resultsOpen && !!query.trim() && results.length > 0;
  const nOptions = results.length + (moreFound > 0 ? 1 : 0);
  const [activeAt, setActiveAt] = useState({ q: '', i: -1 });
  const active = listOpen && activeAt.q === query ? Math.min(activeAt.i, nOptions - 1) : -1;
  const setActive = (i: number) => setActiveAt({ q: query, i });
  useEffect(() => {
    if (active >= 0) document.getElementById(`search-opt-${active}`)?.scrollIntoView({ block: 'nearest' });
  }, [active]);
  const pick = (id: string) => {
    select(id);
    setQuery('');
    setResultsOpen(false);
    // on a thin screen the search folds away again once it has found someone
    setSearchShown(false);
    // someone already open: no panel opens to take focus, so put the keyboard away here
    if (id === selectedId) inputRef.current?.blur();
  };
  // how many were found, said politely once the typing pauses
  const said = !query.trim() ? '' : found.length ? `${found.length} ${found.length === 1 ? 'person' : 'people'} found` : 'No one matches';
  const [heard, setHeard] = useState('');
  useEffect(() => {
    const t = window.setTimeout(() => setHeard(said), 600);
    return () => window.clearTimeout(t);
  }, [said]);

  useEffect(() => {
    if (!resultsOpen) return;
    const down = (e: PointerEvent) => {
      if (searchRef.current?.contains(e.target as Node)) return;
      setResultsOpen(false);
      setNotFound('');
    };
    document.addEventListener('pointerdown', down, true);
    return () => document.removeEventListener('pointerdown', down, true);
  }, [resultsOpen]);

  useEffect(() => {
    const check = () => {
      let id = '';
      try {
        id = decodeURIComponent(window.location.hash.replace(/^#/, ''));
      } catch {
        id = window.location.hash.replace(/^#/, '');
      }
      const missing = !!id && !data.people.has(id);
      setNotFound(missing ? id : '');
      if (missing) {
        setResultsOpen(true);
        inputRef.current?.focus({ preventScroll: true });
      }
    };
    check();
    window.addEventListener('hashchange', check);
    return () => window.removeEventListener('hashchange', check);
  }, [data]);

  /** open someone (or close the panel, with '') */
  const go = (id: string) => setHash(id);
  const select = (id: string) => {
    // the tooltip belongs to the plate the pointer was on, not to where the view goes next
    setHover({});
    go(id);
  };
  // the people the highlight marks, and how many of them are in view as the view moves
  const marks = useMemo(() => {
    const is = lensMarks(lens, bundle);
    return is ? bundle.people.filter(is).map((p) => p.id) : null;
  }, [lens, bundle]);
  const layoutRef = useRef(layout);
  layoutRef.current = layout;
  /** a marked person's plate is in view: most of it on the open stone, clear of the
   *  panel and of the key itself */
  const plate = useRef({ w: CARD_W, h: CARD_H });
  plate.current = { w: CARD_W, h: CARD_H };
  const inView = useCallback((id: string) => {
    const n = layoutRef.current.byId.get(id);
    // someone inside a far-zoom group is where its medallion is (the scene moves them to it)
    const at = n && !n.ghost ? sceneRef.current?.screenPos(id) : null;
    const svg = document.querySelector('svg.scene-svg')?.getBoundingClientRect();
    if (!at || !svg) return false;
    const pane = document.querySelector('.pane')?.getBoundingClientRect();
    const side = sidePanel();
    const right = pane && side ? pane.left : svg.right;
    const bottom = pane && !side ? pane.top : svg.bottom;
    const key = document.querySelector('.stage-dock')?.getBoundingClientRect();
    if (key && key.width && at.x > key.left && at.x < key.right && at.y > key.top && at.y < key.bottom) return false;
    // in view when the middle of their plate (or their face, far out) is on the open stone
    return at.x > svg.left && at.x < right && at.y > svg.top && at.y < bottom;
  }, []);
  // who "Show them" has brought into view since the highlight came on, so each press
  // moves on to people not yet shown
  const shownMarks = useRef(new Set<string>());
  useEffect(() => shownMarks.current.clear(), [lens]);
  useEffect(() => {
    if (!marks) return setLensSeen(undefined);
    let raf = 0;
    const count = () => {
      raf = 0;
      const seenIds = marks.filter(inView);
      const next = { total: marks.length, inView: seenIds.length, grouped: seenIds.filter((id) => sceneRef.current?.grouped(id)).length };
      setLensSeen((s) => (s && s.total === next.total && s.inView === next.inView && s.grouped === next.grouped ? s : next));
    };
    const soon = () => {
      if (!raf) raf = requestAnimationFrame(count);
    };
    // after the layout has settled, then whenever the view moves
    const t = window.setTimeout(soon, 400);
    soon();
    const off = sceneRef.current?.camera()?.watch(soon);
    window.addEventListener('resize', soon);
    return () => {
      off?.();
      cancelAnimationFrame(raf);
      window.clearTimeout(t);
      window.removeEventListener('resize', soon);
    };
  }, [marks, layout, selectedId, guideOpen, inView]);
  /** bring the marked people into view, a group at a time from the top: frame the
   *  highest one not yet in view with those nearest it, as many as fit at reading
   *  size clear of the key */
  const showMarks = () => {
    if (!marks?.length) return;
    const L = layoutRef.current;
    const at = (id: string) => L.byId.get(id)!;
    const drawn = marks.filter((id) => L.byId.has(id) && !at(id).ghost);
    const unseen = drawn.filter((id) => !inView(id)).sort((a, b) => at(a).y - at(b).y || at(a).x - at(b).x);
    // start from someone not yet shown; once everyone has been, start again
    let fresh = unseen.filter((id) => !shownMarks.current.has(id));
    if (!fresh.length) {
      shownMarks.current.clear();
      fresh = unseen;
    }
    const first = fresh[0];
    const svg = document.querySelector('svg.scene-svg')?.getBoundingClientRect();
    if (!first || !svg) return;
    // the open stone at reading size, less the key's height above and below so the
    // group, centred, stays clear of it
    const pane = document.querySelector('.pane')?.getBoundingClientRect();
    const dock = document.querySelector('.stage-dock')?.getBoundingClientRect();
    const side = sidePanel();
    const w = (pane && side ? pane.left - svg.left : svg.width) / 0.9 - 120;
    const h = ((pane && !side ? pane.top : svg.bottom) - svg.top - 2 * (dock?.height ?? 0)) / 0.9 - 80;
    const near = [...drawn].sort((a, b) => Math.hypot(at(a).x - at(first).x, at(a).y - at(first).y) - Math.hypot(at(b).x - at(first).x, at(b).y - at(first).y));
    const group: string[] = [];
    for (const id of near) {
      const xs = [...group, id].map((g) => at(g).x);
      const ys = [...group, id].map((g) => at(g).y);
      if (Math.max(...xs) - Math.min(...xs) + CARD_W <= w && Math.max(...ys) - Math.min(...ys) + CARD_H <= h) group.push(id);
    }
    for (const id of group.length ? group : [first]) shownMarks.current.add(id);
    void sceneRef.current?.fit(group.length ? group : [first], { maxK: 0.95, pad: 60 });
  };
  const nBands = layout.bands.length;
  /** a person's face, from their birth year or their era's (lib/faces.tsx) */
  const faceOf = (p: BundlePerson) => {
    const n = layout.byId.get(p.id);
    const era = n ? layout.bands[n.eraIndex]?.era : undefined;
    return faceId(p, era ? eraYear(era.from, era.to) : undefined);
  };
  const eraOf = (id: string) => {
    const n = layout.byId.get(id);
    // someone not drawn just now (another possible parent, under "Likeliest parents only"):
    // the layer their years fall in
    const y = data.people.get(id)?.layoutYear;
    const band = n
      ? layout.bands[n.eraIndex]
      : y === undefined
        ? undefined
        : layout.bands.find((b) => (b.era.from === undefined || y >= b.era.from) && (b.era.to === undefined || y < b.era.to));
    if (!band) return undefined;
    return { label: band.era.label, from: band.era.from, to: band.era.to, stratum: nBands <= 1 ? 0 : Math.round((band.index * 9) / (nBands - 1)) };
  };
  // a tap preview belongs to the person open when it was made
  useEffect(() => {
    tapped.current = null;
  }, [selectedId]);
  // a tooltip names the plate it was opened over, where it was: once the plates move
  // (other possible parents shown or hidden) or the view does, it would point at the wrong place
  useEffect(() => setHover((h) => (h.id || h.link ? {} : h)), [layout]);
  useEffect(() => {
    const off = sceneRef.current?.camera()?.watch(() => setHover((h) => (h.id || h.link ? {} : h)));
    return () => off?.();
  }, []);
  const hovered = hover.id ? data.people.get(hover.id) : undefined;
  const hp = hover.id ? sceneRef.current?.screenPos(hover.id) : null;
  // the tooltip clears the hovered plate, or far out the ring of the hovered dot
  const tipReach = hp ? (hp.k <= FAR_K ? 18 : (CARD_H / 2) * hp.k) : 0;

  // the count keeps to its noun (a no-break space): never "2" at a line's end and "sources" below
  const tierCount = (n: number) => `${n}\u00a0source${n === 1 ? '' : 's'}`;
  /** how many different sources tell of a person (not how many times they are cited) */
  const sourcesOf = (p: BundlePerson) => new Set(p.claimIds.flatMap((id) => data.claims.get(id)?.citations.map((c) => c.sourceId) ?? [])).size;
  // with someone open, a person's note goes on the side away from them, off the gold line
  const sp = selectedId && hover.id && hover.id !== selectedId ? sceneRef.current?.screenPos(selectedId) : null;
  const tipSide: 'above' | 'below' = sp && hp && sp.y < hp.y ? 'below' : 'above';
  // the person open's plate (or face, far out), which a note for anyone else never covers
  const openBox = sp
    ? sp.k <= FAR_K
      ? { left: sp.x - 24, right: sp.x + 24, top: sp.y - 24, bottom: sp.y + 24 }
      : { left: sp.x - (CARD_W / 2) * sp.k - 14 * sp.k, right: sp.x + (CARD_W / 2) * sp.k, top: sp.y - (CARD_H / 2) * sp.k, bottom: sp.y + (CARD_H / 2) * sp.k }
    : undefined;
  // up close the plate already shows the face, name and dates: the note says only the rest
  const far = !!hp && hp.k <= FAR_K;
  const places = hovered ? [hovered.birth?.place && `born in ${hovered.birth.place}`, hovered.death?.place && `died in ${hovered.death.place}`].filter(Boolean).join(', ') : '';
  return (
    <div
      className={`app${selectedId || guideOpen ? ' has-pane' : ''}${guideOpen ? ' guide-open' : ''}${reducedMotion ? ' reduce-motion' : ''}`}
      onPointerMove={(e) => {
        pointer.current = { x: e.clientX, y: e.clientY };
      }}
      onPointerDown={(e) => {
        pointer.current = { x: e.clientX, y: e.clientY };
      }}
    >
      <header className={`topbar${searchShown ? ' search-open' : ''}`}>
        <div className="brand">
          <OakMark />
          <h1 className="brand-title">{bundle.meta.title}</h1>
        </div>
        <div
          className="search"
          id="site-search"
          role="search"
          ref={searchRef}
          onBlur={(e) => {
            // tabbing out of the field and its results closes them; a tap elsewhere is
            // handled on pointerdown (Safari gives a tapped button no focus to check)
            if (e.relatedTarget && !e.currentTarget.contains(e.relatedTarget as Node)) setResultsOpen(false);
          }}
        >
          <label className="search-field">
            <SearchIcon />
            <input
              ref={inputRef}
              type="search"
              role="combobox"
              aria-expanded={listOpen}
              aria-controls={listOpen ? 'search-results' : undefined}
              aria-autocomplete="list"
              aria-activedescendant={active >= 0 ? `search-opt-${active}` : undefined}
              placeholder={narrow ? 'Name, place or year' : 'Find a person, place or year'}
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setResultsOpen(true);
                setNotFound('');
              }}
              onFocus={() => setResultsOpen(true)}
              onClick={() => setResultsOpen(true)}
              onKeyDown={(e) => {
                if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
                  if (!query.trim()) return;
                  e.preventDefault();
                  if (!listOpen) {
                    setResultsOpen(true);
                    setActive(0);
                  } else setActive(e.key === 'ArrowDown' ? Math.min(nOptions - 1, active + 1) : Math.max(-1, active - 1));
                }
                if (e.key === 'Escape') {
                  // first the list, then the words (a search field would clear them at once), then,
                  // on a thin screen, the folded-out search itself, back to its button
                  if (resultsOpen && (query.trim() || notFound)) {
                    e.preventDefault();
                    setResultsOpen(false);
                  } else if (query) setQuery('');
                  else if (thinHeader && searchShown) {
                    setSearchShown(false);
                    searchBtnRef.current?.focus();
                  }
                  setNotFound('');
                }
                if (e.key === 'Enter' && query.trim() && results.length) {
                  e.preventDefault();
                  if (active === results.length) setAllFor(query);
                  else pick(results[Math.max(0, active)].id);
                }
              }}
              aria-label="Find a person, place or year"
            />
          </label>
          {listOpen && (
            // a press on the list keeps the field's focus (and the arrow keys working)
            <ul className="results" role="listbox" id="search-results" aria-label="People found" onMouseDown={(e) => e.preventDefault()}>
              {results.map((p, i) => (
                <li key={p.id} id={`search-opt-${i}`} role="option" aria-selected={i === active} className={i === active ? 'active' : undefined} onClick={() => pick(p.id)}>
                  <Medal face={faceOf(p)} size={36} tier={p.tier} className="r-face" />
                  <span className="r-text">
                    <span className="r-name">{p.name}</span>
                    {/* and why they turned up, when the name doesn't say: "born in Harrowmere", "alive in 1881" */}
                    <span className="r-meta">{[shortSpan(p), matchReason(p, query), layout.byId.has(p.id) ? '' : 'not drawn just now'].filter(Boolean).join(' · ')}</span>
                    {kin.get(p.id) && <span className="r-kin kinship">{kin.get(p.id)}</span>}
                  </span>
                </li>
              ))}
              {moreFound > 0 && (
                <li
                  id={`search-opt-${results.length}`}
                  role="option"
                  aria-selected={active === results.length}
                  className={`r-more${active === results.length ? ' active' : ''}`}
                  onClick={() => setAllFor(query)}
                >
                  <span className="r-text">
                    <span className="r-name">Show all {found.length}</span>
                    <span className="r-meta">or narrow it down: {hasYear(query) ? 'add a name' : 'add a first name or a year'}</span>
                  </span>
                </li>
              )}
            </ul>
          )}
          {resultsOpen && query.trim() && results.length === 0 && (
            <div className="results">
              <p className="r-none">No one matches “{query.trim()}”. Try a surname, a town or a year.</p>
            </div>
          )}
          <p className="visually-hidden" role="status">{heard}</p>
          {resultsOpen && notFound && !query.trim() && (
            <div className="results">
              <p className="r-none r-note" role="status">
                We couldn't find anyone at “#{notFound.length > 60 ? `${notFound.slice(0, 57)}…` : notFound}”. Type their name above to search for them.
              </p>
            </div>
          )}
        </div>
        <div className="controls">
          {/* a thin screen: search folds out below the header from this button */}
          <button
            ref={searchBtnRef}
            className={`hbtn search-btn${searchShown ? ' pressed' : ''}`}
            aria-expanded={searchShown}
            aria-controls="site-search"
            aria-label="Search"
            onClick={() => setSearchShown((v) => !v)}
          >
            <SearchIcon />
          </button>
          <ViewOptions
            lens={lens}
            onLens={setLens}
            likeliestOnly={likeliestOnly}
            onLikeliestOnly={setLikeliestOnly}
            calm={calm}
            onCalm={(v) => {
              setCalm(v);
              safeStorage.set('calm', v ? 'on' : 'off');
            }}
            closeOnChoice={!!(selectedId || guideOpen) && !sidePanel()}
          />
          <button className="hbtn guide-btn" aria-pressed={guideOpen} onClick={() => setGuideOpen(!guideOpen)}>
            <BookIcon /><span className="label">How to read</span>
          </button>
        </div>
      </header>

      {/* the tree has a plate for everyone: a keyboard can step past them all, to the
          panel when one is open, or past the end of the tree */}
      <button
        className="skip-tree"
        onClick={() => (document.querySelector<HTMLElement>('.pane:not(.guide) h2') ?? document.querySelector<HTMLElement>('.pane h2') ?? treeEnd.current)?.focus()}
      >
        Skip the tree
      </button>
      <main className="stage">
        {/* a highlight's key, docked in the corner like the header: the scene keeps era names
            and focused plates clear of it. Before the tree in reading order, so it isn't the last Tab stop */}
        <div className="stage-dock">
          {lens !== 'none' && <LensKey lens={lens} badges={bundle.meta.badges} seen={lensSeen} onShow={showMarks} onStop={() => setLens('none')} />}
          {likeliestOnly && alternateCount > 0 && <ParentsNote hidden={alternateCount} onShowAll={() => setLikeliestOnly(false)} />}
        </div>
        {/* on a bottom sheet the corner dock is hidden: while someone is open, a chip on the
            sheet's band says what is highlighted (or how many are hidden), and only its
            underlined word acts, so a tap on the label never undoes anything */}
        {selectedId && !guideOpen && lens !== 'none' && (
          <div className="lens-chip">
            {/* the label opens the highlight's key above the sheet, which covers its corner */}
            <button className="lc-what lc-open" aria-expanded={chipKey} onClick={() => setChipKey(!chipKey)}>
              <span className="lc-long">Highlight: </span>
              <span className="lc-word">{LENS_WORD[lens]}</span>
              <ChevronIcon size={14} />
            </button>
            {/* while the key is open it has its own Stop: one is enough */}
            {!chipKey && <button className="lc-stop" onClick={() => setLens('none')} aria-label={`Stop highlighting ${LENS_WORD[lens] ?? ''}`}>Stop</button>}
          </div>
        )}
        {selectedId && !guideOpen && lens !== 'none' && chipKey && (
          <div className="chip-key">
            <LensKey lens={lens} badges={bundle.meta.badges} seen={lensSeen} onShow={showMarks} onStop={() => setLens('none')} />
          </div>
        )}
        {selectedId && !guideOpen && lens === 'none' && likeliestOnly && alternateCount > 0 && (
          <div className="lens-chip">
            <span className="lc-what">
              <span className="lc-long">{LIKELIEST.label} · </span>
              {alternateCount} hidden
            </span>
            <button className="lc-stop" onClick={() => setLikeliestOnly(false)} aria-label={`Show all ${alternateCount} hidden`}>Show<span className="lc-long"> all</span></button>
          </div>
        )}

        <Scene
          data={data}
          layout={layout}
          selectedId={selectedId}
          hoverId={hover.id}
          previewIds={previewIds}
          kin={kin}
          lens={lens}
          reducedMotion={reducedMotion}
          cardW={CARD_W}
          cardH={CARD_H}
          onSelect={(id) => {
            // a finger can't point: with someone open, the first tap on anyone else shows the
            // gold line and how they are related (as pointing does), the second opens them
            const touch = lastPointer.current ? lastPointer.current !== 'mouse' : window.matchMedia('(pointer: coarse)').matches;
            if (touch && selectedId && id !== selectedId && tapped.current !== id) {
              tapped.current = id;
              setHover({ id });
              return;
            }
            tapped.current = null;
            fromTree.current = id;
            select(id);
          }}
          onHover={(id, link) => setHover((h) => (h.id === id && h.link === link ? h : { id, link }))}
          onHoverGroup={setHoverGroup}
          shownGroup={hoverGroup?.key}
          guideOpen={guideOpen}
          onBackground={() => {
            // a stray tap must never cost the reader their place: on a touch screen bare
            // stone closes nothing; with a mouse it closes the panel
            const touch = lastPointer.current ? lastPointer.current !== 'mouse' : window.matchMedia('(pointer: coarse)').matches;
            // a tap on bare stone puts away a tapped preview, and nothing more
            tapped.current = null;
            setHover((h) => (h.id || h.link ? {} : h));
            setHoverGroup(undefined);
            if (touch || !selectedId) return;
            go('');
          }}
          handleRef={sceneRef}
        />
        <ZoomControls scene={sceneRef} />

        {selectedId && data.people.get(selectedId) && (
          <Pane
            data={data}
            person={data.people.get(selectedId)!}
            era={eraOf(selectedId)}
            // someone drawn only as another possible parent, left off the tree for now
            onShowHidden={likeliestOnly && !layout.byId.has(selectedId) ? () => setLikeliestOnly(false) : undefined}
            onClose={() => go('')}
            onSelect={select}
            onOpenMedia={(id, region) => setMediaOpen({ id, region })}
          />
        )}
        {guideOpen && (
          <Guide data={data} onClose={() => setGuideOpen(false)} />
        )}
      </main>
      <span ref={treeEnd} tabIndex={-1} className="visually-hidden">End of the tree</span>

      {hovered && hp && (
        <Tooltip x={hp.x} top={hp.y - tipReach} below={hp.y + tipReach} prefer={tipSide} reach={far ? 18 : (CARD_W / 2) * hp.k} avoid={openBox}>
          {far ? (
            <div className="t-head">
              <Medal face={faceOf(hovered)} size={44} tier={hovered.tier} />
              <div>
                <div className="t-name">{hovered.name}</div>
                {lifeSpan(hovered) && <div className="t-sub">{lifeSpan(hovered)}</div>}
              </div>
            </div>
          ) : (
            lifeSpan(hovered) !== shortSpan(hovered) && <div className="t-sub">{lifeSpan(hovered)}</div>
          )}
          {kin.get(hovered.id) && <div className="t-kin kinship">{kin.get(hovered.id)}</div>}
          {places && <div className="t-meta">{places.charAt(0).toUpperCase() + places.slice(1)}</div>}
          {/* how sure their place in the tree is: the line their plate's link is drawn in, and
              the word (their facts, in the panel, each say how sure they are themselves) */}
          <div className="t-how">
            Place in the tree: <span className={`how tier-${hovered.tier}`}><TierLine />{TIER_LABEL[hovered.tier]}</span>
          </div>
          {/* and, apart from it, what tells of them at all */}
          <div className="t-meta">
            Told by {tierCount(sourcesOf(hovered))}
            {hovered.conflicts ? <> · <span className="nowrap">the sources disagree</span></> : ''}
          </div>
          {/* under "documents", what there is to see */}
          {lens === 'documents' && hovered.mediaIds.length > 0 && (
            <div className="t-meta">{hovered.mediaIds.length === 1 ? '1 document to see' : `${hovered.mediaIds.length} documents to see`}</div>
          )}
          {/* the societies, each by the mark the plate carries for it */}
          {hovered.tags.some((t) => bundle.meta.badges[t]) && (
            <div className="t-meta t-societies">
              {hovered.tags.filter((t) => bundle.meta.badges[t]).map((t) => (
                <span key={t} className="t-society">
                  <SocietyMark index={societyIndex(bundle.meta.badges, t)} color={bundle.meta.badges[t].color} size={12} />
                  {bundle.meta.badges[t].label}
                </span>
              ))}
            </div>
          )}
          {tapped.current === hovered.id && <div className="t-tap">Tap again to open</div>}
        </Tooltip>
      )}
      {hoverGroup && !hover.id && (
        <Tooltip x={hoverGroup.x} top={hoverGroup.y - hoverGroup.r} below={hoverGroup.y + hoverGroup.r} prefer={tipSide} reach={hoverGroup.r} avoid={openBox}>
          <GroupTip
            g={hoverGroup}
            data={data}
            era={eraSpan(layout, hoverGroup.eras)}
            lens={lens}
            nearest={groupNearest && kin.get(groupNearest) ? { id: groupNearest, kin: kin.get(groupNearest)! } : undefined}
          />
        </Tooltip>
      )}
      {hover.link && !hover.id && (
        // a line says what kind of line it is, as How to read does, and who it joins
        <Tooltip x={pointer.current.x} top={pointer.current.y} below={pointer.current.y} side>
          <LineTip link={hover.link} data={data} />
        </Tooltip>
      )}

      {mediaOpen && data.media.get(mediaOpen.id) && (
        <Lightbox media={data.media.get(mediaOpen.id)!} initialRegion={mediaOpen.region} onClose={() => setMediaOpen(null)} />
      )}
    </div>
  );
}
