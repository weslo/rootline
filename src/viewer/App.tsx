import { type ReactNode, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { Bundle, BundlePerson } from '../schema/bundle';
import { computeLayout, DEFAULT_LAYOUT, type LayoutLink, pathToRoot } from './layout/layout';
import { indexBundle, type Indexed, lifeSpan, shortSpan, sidePanel, TIER_LABEL } from './lib/data';
import { BookIcon, OakMark, SearchIcon, TopIcon } from './lib/icons';
import { loadBundle } from './lib/loadBundle';
import { SocietyMark, societyIndex } from './lib/marks';
import { setHash, useHash } from './lib/router';
import { safeStorage } from './lib/safeStorage';
import { hasYear, matchReason, peopleSearch } from './lib/search';
import { Lightbox } from './pane/Lightbox';
import { Pane } from './pane/Pane';
import { PathStrip } from './pane/PathStrip';
import { FAR_K, Scene, type SceneHandle } from './scene/Scene';
import { Guide } from './pane/Guide';

/** Name plates: wide and short on big screens; narrower and taller below 900px,
 *  so the first person and two generations fit an iPad at full reading size. */
const PLATE = { wide: { w: 236, h: 92 }, narrow: { w: 192, h: 118 } };

function useMediaQuery(query: string) {
  const q = typeof window !== 'undefined' ? window.matchMedia(query) : undefined;
  const [v, setV] = useState(!!q?.matches);
  useEffect(() => {
    if (!q) return;
    const on = () => setV(q.matches);
    q.addEventListener('change', on);
    return () => q.removeEventListener('change', on);
  }, [q]);
  return v;
}

const usePrefersReducedMotion = () => useMediaQuery('(prefers-reduced-motion: reduce)');

/** A person and everyone between them and the first person: kept open so they stay drawn. */
function lineDown(data: Indexed, id: string): string[] {
  const out = new Set([id]);
  const stack = [id];
  while (stack.length) {
    for (const r of data.childrenOf.get(stack.pop()!) ?? []) {
      if (!out.has(r.b)) {
        out.add(r.b);
        stack.push(r.b);
      }
    }
  }
  return [...out];
}

/** A person and every ancestor above them, by any line: "+N more" opens all N. */
function branchUp(data: Indexed, id: string): string[] {
  const out = new Set([id]);
  const stack = [id];
  while (stack.length) {
    for (const r of data.parentsOf.get(stack.pop()!) ?? []) {
      if (!out.has(r.a)) {
        out.add(r.a);
        stack.push(r.a);
      }
    }
  }
  return [...out];
}

/** the set with `ids` added, or the same set when it already holds them all */
const withAll = (s: Set<string>, ids: string[]) => (ids.every((x) => s.has(x)) ? s : new Set([...s, ...ids]));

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
}

/**
 * While a highlight is on: what it shows, in plain words, how many people it marks
 * and how many of them are in view, a way to bring them into view, and a way to stop.
 * One row along the foot of the stone beside the key to the lines, where there is
 * room for it, so it covers as little of the tree as it can.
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
  return (
    <section className={`lens-key lens-key-${lens}`} aria-label="What the highlight shows">
      <p className="lk-title">
        {lens === 'confidence' && 'How sure each person is'}
        {lens === 'documents' && 'People with documents'}
        {lens === 'badges' && 'Society members'}
      </p>
      <ul>
        {lens === 'confidence' &&
          // each swatch is a small plate with the same edge as the stone draws under this highlight
          (['documented', 'published', 'compiled', 'tradition', 'legend'] as const).map((t) => (
            <li key={t}>
              <svg className="sw-plate" width="30" height="19" aria-hidden="true">
                <rect className={`sw-r sw-${t}`} x="2" y="2" width="26" height="15" rx="3" />
              </svg>
              {TIER_LABEL[t]}
            </li>
          ))}
        {lens === 'documents' && (
          <>
            <li><i className="sw sw-marked" />Has documents</li>
            <li><i className="sw sw-faded" />None yet</li>
          </>
        )}
        {lens === 'badges' && (
          <>
            <li><i className="sw sw-marked" />A member</li>
            {/* each society by its own shape, as the plates mark them, not by colour alone */}
            {Object.entries(badges).map(([tag, b]) => (
              <li key={tag}><SocietyMark index={societyIndex(badges, tag)} color={b.color} size={14} />{b.label}</li>
            ))}
          </>
        )}
      </ul>
      {seen && (
        <p className="lk-count" role="status">
          {seen.total
            ? `${people(seen.total)} · ${where}`
            : lens === 'documents'
              ? 'No one has a document to see yet'
              : 'No one is marked as a society member yet'}
        </p>
      )}
      {seen && seen.total > 0 && seen.inView < seen.total && (
        <button className="lk-show" onClick={onShow}>
          {seen.inView ? 'Show the others' : 'Show them'}
        </button>
      )}
      <button className="lens-stop" onClick={onStop}>Stop highlighting</button>
    </section>
  );
}

/**
 * A note about what the pointer is on: centred above it (`top`), or below it (`below`)
 * when there is no room above, and always wholly inside the window.
 */
function Tooltip({ x, top, below, children }: { x: number; top: number; below: number; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const [fit, setFit] = useState({ dx: 0, flip: false });
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const m = 8;
    const w = el.offsetWidth;
    const h = el.offsetHeight;
    const left = x - w / 2;
    const dx = left < m ? m - left : left + w > window.innerWidth - m ? window.innerWidth - m - (left + w) : 0;
    const flip = top - 12 - h < m && below + 12 + h <= window.innerHeight - m;
    setFit((f) => (f.dx === dx && f.flip === flip ? f : { dx, flip }));
  });
  return (
    <div
      ref={ref}
      className="tooltip"
      style={{ left: x + fit.dx, top: fit.flip ? below : top, transform: fit.flip ? 'translate(-50%, 12px)' : undefined }}
    >
      {children}
    </div>
  );
}

function Viewer({ bundle }: { bundle: Bundle }) {
  const data: Indexed = useMemo(() => indexBundle(bundle), [bundle]);
  const prefersReduced = usePrefersReducedMotion();
  const [calm, setCalm] = useState(() => safeStorage.get('calm') === 'on');
  const [guideOpen, setGuideOpen] = useState(false);
  const [guideAtKey, setGuideAtKey] = useState(false);
  const narrow = useMediaQuery('(max-width: 900px)');
  const { w: CARD_W, h: CARD_H } = narrow ? PLATE.narrow : PLATE.wide;
  const reducedMotion = prefersReduced || calm;
  const hash = useHash();
  const selectedId = data.people.has(hash) ? hash : undefined;
  const [showAlternates, setShowAlternates] = useState(() => safeStorage.getJSON('alternates', true));
  // branches unfolded this session: by "+N more", and by opening someone, so their
  // parents stay drawn after the panel closes (the tree doesn't reflow on close)
  const [expanded, setExpanded] = useState<Set<string>>(() => new Set(selectedId ? lineDown(data, selectedId) : []));
  const [collapsed, setCollapsed] = useState<Set<string>>(() => new Set());
  const [hover, setHover] = useState<{ id?: string; link?: LayoutLink }>({});
  /** the traced line, in order: the person it was traced from (or the furthest it has been
   *  carried back to), then each child down to the first person; the first person alone
   *  when they start a line of their own */
  const [path, setPath] = useState<string[]>([]);
  const pathIds = useMemo(() => new Set(path), [path]);
  const pathRef = useRef(path);
  pathRef.current = path;
  const [lens, setLens] = useState('none');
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
  /** the visit the viewer itself last asked for: any other change of person came from
   *  the browser's Back or Forward (or a link) */
  const ownVisit = useRef<string | null>(null);
  /** the line each person was last open on this session, with the trace it belongs to */
  const lineSeen = useRef(new Map<string, { line: string[]; token: number }>());
  /** which trace the line belongs to; a new one for each Trace, kept as it is carried back */
  const lineToken = useRef(0);
  /** traces the reader put away with Hide the line: Back doesn't bring those back */
  const putAway = useRef(new Set<number>());

  useEffect(() => safeStorage.set('alternates', JSON.stringify(showAlternates)), [showAlternates]);

  const layout = useMemo(
    () =>
      computeLayout(bundle, {
        ...DEFAULT_LAYOUT,
        cardW: CARD_W,
        cardH: CARD_H,
        showAlternates,
        expanded,
        collapsed,
        collapseDepth: bundle.meta.collapseDepth,
        pinned: bundle.meta.pinned,
      }),
    [bundle, showAlternates, expanded, collapsed, CARD_W, CARD_H],
  );

  // whoever is opened stays unfolded, with the line down to the first person (even
  // through a branch the reader folded away)
  useEffect(() => {
    if (!selectedId) return;
    const down = lineDown(data, selectedId);
    setExpanded((s) => withAll(s, down));
    setCollapsed((s) => (down.some((x) => s.has(x)) ? new Set([...s].filter((x) => !down.includes(x))) : s));
  }, [selectedId, data]);

  // the gold line stays while the reader moves along it; opening someone off the
  // line (or closing the panel) puts it away. Back or Forward to someone who was on a
  // line (a visit the viewer didn't make itself) brings that line back, gold and
  // strip, unless the reader put it away with Hide the line.
  useEffect(() => {
    const ours = ownVisit.current === (selectedId ?? '');
    ownVisit.current = null;
    if (selectedId && path.includes(selectedId)) return;
    const seen = !ours && selectedId ? lineSeen.current.get(selectedId) : undefined;
    if (seen && !putAway.current.has(seen.token) && seen.line.every((x) => data.people.has(x))) {
      lineToken.current = seen.token;
      // the whole line drawn again, from its far end down to the first person
      const down = lineDown(data, seen.line[0]);
      setExpanded((s) => withAll(s, down));
      setCollapsed((s) => (down.some((x) => s.has(x)) ? new Set([...s].filter((x) => !down.includes(x))) : s));
      setPath(seen.line);
    } else if (path.length) setPath([]);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedId]);

  // select from the URL hash → fly there
  useEffect(() => {
    if (selectedId) {
      const instant = !focusedOnce.current && selectedId === openedWith.current;
      focusedOnce.current = true;
      // after the first-view framing has run (it waits a frame), then land or fly;
      // a step along a traced line frames that person and the line beneath them
      const t = setTimeout(() => {
        const line = pathRef.current;
        if (line.length > 1 && line.includes(selectedId)) void sceneRef.current?.fit(line, { maxK: 0.95, anchor: selectedId });
        else void sceneRef.current?.focus(selectedId, 1.05, instant);
      }, instant ? 40 : 60);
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

  /** open someone (or close the panel, with ''), as the viewer's own visit */
  const go = (id: string) => {
    ownVisit.current = id;
    setHash(id);
  };
  // opening someone on the traced line keeps the line; anyone else puts it away (see above)
  const select = (id: string) => {
    // the tooltip belongs to the plate the pointer was on, not to where the view goes next
    setHover({});
    go(id);
  };
  const rootId = bundle.meta.rootId;
  // a line runs from the first person back; the first person alone starts one of their own
  const pathShown = !!selectedId && path.includes(selectedId) && (path.length > 1 || path[0] === rootId);
  // remember the line each person is open on, for Back and Forward (see above)
  useEffect(() => {
    if (pathShown && selectedId) lineSeen.current.set(selectedId, { line: path, token: lineToken.current });
  }, [pathShown, selectedId, path]);
  /** carry the line one generation further back, to a parent of its far end, and open them */
  const extend = (id: string) => {
    setPath((p) => (p.length && !p.includes(id) ? [id, ...p] : p));
    select(id);
  };
  /** a parent of the line's far end, drawn on the stone: opening them carries the line on */
  const nextBack = (id: string) =>
    pathShown && !path.includes(id) && layout.byId.has(id) && (data.parentsOf.get(path[0]) ?? []).some((r) => r.a === id);
  // from the tree or the panel, opening the next generation past the far end walks the line on
  const open = (id: string) => (nextBack(id) ? extend(id) : select(id));
  /** put the line away, and with a bottom sheet bring the person back above it
   *  as it rises to its reading height */
  const hideLine = () => {
    putAway.current.add(lineToken.current);
    setPath([]);
    if (!sidePanel() && selectedId) window.setTimeout(() => void sceneRef.current?.focus(selectedId, 1.05), 80);
  };
  const showPath = (id: string) => {
    // the Trace button is a toggle
    if (id === selectedId && pathShown) return hideLine();
    const p = pathToRoot(bundle, id);
    lineToken.current += 1;
    setPath(p);
    // let the glow start drawing, then frame the whole line; the first person on their
    // own is framed with their parents beneath, where the line will go
    window.setTimeout(() => {
      if (p.length > 1) void sceneRef.current?.fit(p, { maxK: 0.95, duration: 1800, anchor: id });
      else void sceneRef.current?.focus(id, 1.05);
    }, 80);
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
    const at = n && !n.ghost ? sceneRef.current?.screenPos(id) : null;
    const svg = document.querySelector('svg.scene-svg')?.getBoundingClientRect();
    if (!at || !svg) return false;
    const pane = document.querySelector('.pane')?.getBoundingClientRect();
    const side = sidePanel();
    const right = pane && side ? pane.left : svg.right;
    const bottom = pane && !side ? pane.top : svg.bottom;
    const key = document.querySelector('.stage-dock')?.getBoundingClientRect();
    if (key && key.width && at.x > key.left && at.x < key.right && at.y > key.top && at.y < key.bottom) return false;
    // allow a fifth of the plate past an edge
    const dx = 0.3 * plate.current.w * at.k;
    const dy = 0.3 * plate.current.h * at.k;
    return at.x - dx > svg.left && at.x + dx < right && at.y - dy > svg.top && at.y + dy < bottom;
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
      const next = { total: marks.length, inView: marks.filter(inView).length };
      setLensSeen((s) => (s && s.total === next.total && s.inView === next.inView ? s : next));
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
  /** bring the marked people into view, a group at a time from the top: unfold any
   *  that are folded away, then frame the highest one not yet in view with those
   *  nearest it, as many as fit at reading size clear of the key */
  const showMarks = () => {
    if (!marks?.length) return;
    const folded = marks.filter((id) => !layout.byId.has(id));
    if (folded.length) setExpanded((s) => withAll(s, folded.flatMap((id) => lineDown(data, id))));
    window.setTimeout(() => {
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
    }, folded.length ? 160 : 0);
  };
  const root = data.people.get(bundle.meta.rootId);
  const nBands = layout.bands.length;
  const eraOf = (id: string) => {
    const n = layout.byId.get(id);
    const band = n ? layout.bands[n.eraIndex] : undefined;
    if (!band) return undefined;
    return { label: band.era.label, from: band.era.from, to: band.era.to, stratum: nBands <= 1 ? 0 : Math.round((band.index * 9) / (nBands - 1)) };
  };
  // a tooltip names the plate it was opened over, where it was: once the plates move
  // (a branch unfolds) or the view does, it would point at the wrong place
  useEffect(() => setHover((h) => (h.id || h.link ? {} : h)), [layout]);
  useEffect(() => {
    const off = sceneRef.current?.camera()?.watch(() => setHover((h) => (h.id || h.link ? {} : h)));
    return () => off?.();
  }, []);
  const hovered = hover.id ? data.people.get(hover.id) : undefined;
  const hp = hover.id ? sceneRef.current?.screenPos(hover.id) : null;
  // the tooltip clears the hovered plate, or far out the ring of the hovered dot
  const tipReach = hp ? (hp.k <= FAR_K ? 18 : (CARD_H / 2) * hp.k) : 0;

  /** "Juniper's 3rd great-grandfather"; "possibly …" for someone reached only through
   *  other possible parents */
  const relationOf = (p: BundlePerson) =>
    p.relation && p.relation !== 'root' ? `${p.reach === 'alternate' ? 'possibly ' : ''}${root?.given ?? root?.name}'s ${p.relation}` : '';
  const openKey = () => {
    setGuideAtKey(true);
    setGuideOpen(true);
  };
  const tierCount = (n: number) => `${n} source${n === 1 ? '' : 's'}`;
  return (
    <div
      className={`app${selectedId || guideOpen ? ' has-pane' : ''}${guideOpen ? ' guide-open' : ''}${reducedMotion ? ' reduce-motion' : ''}`}
      onPointerMove={(e) => {
        pointer.current = { x: e.clientX, y: e.clientY };
      }}
    >
      <header className="topbar">
        <div className="brand">
          <OakMark />
          <h1 className="brand-title">{bundle.meta.title}</h1>
        </div>
        <div
          className="search"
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
                  // first the list, then the words (a search field would clear them at once)
                  if (resultsOpen && (query.trim() || notFound)) {
                    e.preventDefault();
                    setResultsOpen(false);
                  } else setQuery('');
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
                  <span className="r-name">{p.name}</span>
                  {/* and why they turned up, when the name doesn't say: "born in Harrowmere", "alive in 1881" */}
                  <span className="r-meta">{[shortSpan(p), relationOf(p), matchReason(p, query)].filter(Boolean).join(' · ')}</span>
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
                  <span className="r-name">Show all {found.length}</span>
                  <span className="r-meta">or narrow it down: {hasYear(query) ? 'add a name' : 'add a first name or a year'}</span>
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
          <button className="hbtn wide-only alt-toggle" aria-pressed={showAlternates} onClick={() => setShowAlternates(!showAlternates)} title="Show or hide other possible parents">
            <span>Other possible parents</span>
          </button>
          <span className="hselect wide-only">
            <select value={lens} onChange={(e) => setLens(e.target.value)} aria-label="Highlight">
              <option value="none">Highlight: none</option>
              <option value="confidence">Highlight: how sure</option>
              <option value="documents">Highlight: documents</option>
              <option value="badges">Highlight: societies</option>
            </select>
          </span>
          <button
            className="hbtn top-btn"
            onClick={() => {
              // one press, one meaning: the view flies back to the first person. With a
              // line traced they are opened on it, so the view (the line's top end), the
              // panel and the strip ("Back at …") all agree and the gold stays; otherwise
              // the panel and any unfolded branches stay as they are.
              if (root && pathShown && path.includes(root.id)) {
                if (selectedId !== root.id) return select(root.id);
                void (path.length > 1 ? sceneRef.current?.fit(path, { maxK: 0.95, anchor: root.id }) : sceneRef.current?.focus(root.id, 1.05));
                return;
              }
              void sceneRef.current?.home();
            }}
          >
            {/* on a phone "Top", which can't be taken for a person's name; said in full */}
            <TopIcon />
            <span className="label">
              <span className="top-long">Back to {root?.given ?? root?.name ?? 'the top'}</span>
              <span className="top-short">Top<span className="visually-hidden">: back to {root?.given ?? root?.name ?? 'the top'}</span></span>
            </span>
          </button>
          <button className="hbtn guide-btn" aria-pressed={guideOpen} onClick={() => { setGuideAtKey(false); setGuideOpen(!guideOpen); }}>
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
        {/* docked in the corner, like the header: the scene keeps era names and focused plates
            clear of it. Before the tree in reading order, so the key isn't the last Tab stop */}
        <div className="stage-dock">
          <button className="key-btn" onClick={openKey}>
            <svg width="26" height="10" aria-hidden="true"><line x1="1" x2="25" y1="5" y2="5" /></svg>
            What the lines mean
          </button>
          {lens !== 'none' && <LensKey lens={lens} badges={bundle.meta.badges} seen={lensSeen} onShow={showMarks} onStop={() => setLens('none')} />}
        </div>
        {/* on a wide screen, with someone open, the key moves up onto the panel's slate
            band, clear of the plates the panel's framing sets in the corner */}
        {selectedId && !guideOpen && (
          <button className="key-btn key-btn-band" onClick={openKey} aria-label="What the lines mean">
            <svg width="26" height="10" aria-hidden="true"><line x1="1" x2="25" y1="5" y2="5" /></svg>
            {/* once the person's name shows in the band, the key there is its line alone */}
            <span className="key-words">What the lines mean</span>
          </button>
        )}
        {/* on a bottom sheet the highlight's key is hidden with the corner it docks in: while
            someone is open, a chip on the sheet's band says what is highlighted and stops it */}
        {selectedId && !guideOpen && lens !== 'none' && (
          <button className="lens-chip" onClick={() => setLens('none')} aria-label={`Highlight: ${LENS_WORD[lens] ?? ''}. Stop it`}>
            <span className="lc-what">
              <span className="lc-long">Highlight: </span>
              {LENS_WORD[lens]}
            </span>
            <span className="lc-stop">Stop</span>
          </button>
        )}

        <Scene
          data={data}
          layout={layout}
          selectedId={selectedId}
          hoverId={hover.id}
          pathIds={pathIds}
          lens={lens}
          reducedMotion={reducedMotion}
          cardW={CARD_W}
          cardH={CARD_H}
          onSelect={open}
          onHover={(id, link) => setHover((h) => (h.id === id && h.link === link ? h : { id, link }))}
          onToggle={(id, open) => {
            if (open) {
              // "+N more" opens the whole folded branch, so the count is what appears
              const branch = branchUp(data, id);
              setExpanded((s) => withAll(s, branch));
              setCollapsed((s) => (branch.some((x) => s.has(x)) ? new Set([...s].filter((x) => !branch.includes(x))) : s));
            } else {
              // folding a branch back: it closes to its "+N more" whatever its depth;
              // the person open in it, or a line running through it, is put away too
              const above = branchUp(data, id).filter((x) => x !== id);
              if (selectedId && above.includes(selectedId)) {
                setPath([]);
                go('');
              } else if (path.some((x) => above.includes(x))) setPath([]);
              setExpanded((s) => { const n = new Set(s); n.delete(id); return n; });
              setCollapsed((s) => (s.has(id) ? s : new Set([...s, id])));
            }
          }}
          onBackground={() => {
            // a stray tap must never cost the reader their place: on a touch screen bare
            // stone closes nothing, and with a mouse it closes the panel but never while a
            // line is traced (only Hide the line puts a line away)
            const touch = lastPointer.current ? lastPointer.current !== 'mouse' : window.matchMedia('(pointer: coarse)').matches;
            if (touch || pathShown || !selectedId) return;
            go('');
          }}
          handleRef={sceneRef}
        />

        {selectedId && data.people.get(selectedId) && (
          <Pane
            data={data}
            person={data.people.get(selectedId)!}
            era={eraOf(selectedId)}
            rootName={root?.given ?? root?.name ?? ''}
            pathShown={pathShown}
            traceStrip={
              <PathStrip
                data={data}
                path={path}
                currentId={selectedId}
                rootName={root?.given ?? root?.name ?? ''}
                reducedMotion={reducedMotion}
                onSelect={select}
                onExtend={extend}
                onHide={hideLine}
              />
            }
            onClose={() => go('')}
            onSelect={open}
            onShowPath={showPath}
            onOpenMedia={(id, region) => setMediaOpen({ id, region })}
          />
        )}
        {guideOpen && (
          <Guide
            data={data}
            showAlternates={showAlternates}
            onAlternates={setShowAlternates}
            lens={lens}
            onLens={setLens}
            calm={calm}
            atKey={guideAtKey}
            onCalm={(v) => { setCalm(v); safeStorage.set('calm', v ? 'on' : 'off'); }}
            onClose={() => setGuideOpen(false)}
          />
        )}
      </main>
      <span ref={treeEnd} tabIndex={-1} className="visually-hidden">End of the tree</span>

      {hovered && hp && (
        <Tooltip x={hp.x} top={hp.y - tipReach} below={hp.y + tipReach}>
          <div className="t-name">{hovered.name}</div>
          {lifeSpan(hovered) && <div>{lifeSpan(hovered)}</div>}
          {(hovered.birth?.place || hovered.death?.place) && <div className="t-meta">{[hovered.birth?.place, hovered.death?.place].filter(Boolean).join(' → ')}</div>}
          {relationOf(hovered) && <div className="t-meta">{relationOf(hovered)}</div>}
          <div className="t-how">
            {TIER_LABEL[hovered.tier]} · {tierCount(hovered.citationCount)}
            {hovered.conflicts ? ' · sources disagree' : ''}
          </div>
        </Tooltip>
      )}
      {hover.link && !hover.id && (
        <Tooltip x={pointer.current.x} top={pointer.current.y - 10} below={pointer.current.y + 10}>
          <div className="t-name">{data.people.get(hover.link.parent)?.name}</div>
          <div className="t-meta">
            {hover.link.rel.status !== 'preferred' ? 'possibly the' : 'the'}{' '}
            {data.people.get(hover.link.parent)?.sex === 'F' ? 'mother' : data.people.get(hover.link.parent)?.sex === 'M' ? 'father' : 'parent'}
            {hover.link.rel.qualifier !== 'biological' ? ` (${hover.link.rel.qualifier})` : ''} of {data.people.get(hover.link.child)?.name}
          </div>
          <div className="t-how">{TIER_LABEL[hover.link.tier]} · {tierCount(hover.link.rel.citationCount)}</div>
        </Tooltip>
      )}

      {mediaOpen && data.media.get(mediaOpen.id) && (
        <Lightbox media={data.media.get(mediaOpen.id)!} initialRegion={mediaOpen.region} onClose={() => setMediaOpen(null)} />
      )}
    </div>
  );
}
