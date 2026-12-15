import Fuse from 'fuse.js';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { Bundle } from '../schema/bundle';
import { computeLayout, DEFAULT_LAYOUT, type LayoutLink, pathToRoot } from './layout/layout';
import { indexBundle, type Indexed, lifeSpan, shortSpan, TIER_LABEL } from './lib/data';
import { BookIcon, OakMark, SearchIcon, TopIcon } from './lib/icons';
import { loadBundle } from './lib/loadBundle';
import { setHash, useHash } from './lib/router';
import { safeStorage } from './lib/safeStorage';
import { Lightbox } from './pane/Lightbox';
import { Pane } from './pane/Pane';
import { PathStrip } from './pane/PathStrip';
import { Scene, type SceneHandle } from './scene/Scene';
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

/** While a highlight is on, what it shows, in plain words, and a way to stop it. */
function LensKey({ lens, badges, onStop }: { lens: string; badges: Bundle['meta']['badges']; onStop: () => void }) {
  const societies = Object.values(badges);
  return (
    <section className={`lens-key lens-key-${lens}`} aria-label="What the highlight shows">
      {lens === 'confidence' && (
        <>
          <p className="lk-title">How sure each person is</p>
          <ul>
            <li><i className="sw sw-documented" />Documented</li>
            <li><i className="sw sw-published" />Published</li>
            <li><i className="sw sw-compiled" />Compiled</li>
            <li><i className="sw sw-tradition" />Family story or legend</li>
          </ul>
        </>
      )}
      {lens === 'documents' && (
        <>
          <p className="lk-title">People with documents</p>
          <ul>
            <li><i className="sw sw-marked" />Has a document to see</li>
            <li><i className="sw sw-faded" />No document yet</li>
          </ul>
        </>
      )}
      {lens === 'badges' && (
        <>
          <p className="lk-title">Society members</p>
          <ul>
            <li><i className="sw sw-marked" />A member of a society</li>
            {societies.map((b) => (
              <li key={b.label}><i className="lk-dot" style={{ background: b.color ?? 'var(--cut-dim)' }} />{b.label}</li>
            ))}
          </ul>
        </>
      )}
      <button className="lens-stop" onClick={onStop}>Stop highlighting</button>
    </section>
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
  const [mediaOpen, setMediaOpen] = useState<{ id: string; region?: string } | null>(null);
  const [query, setQuery] = useState('');
  // the results drop closes when the reader taps or tabs away (the query stays) and
  // opens again when they come back to the field
  const [resultsOpen, setResultsOpen] = useState(false);
  // a link to someone who isn't in the tree (stale or mistyped): say so, at the search
  const [notFound, setNotFound] = useState(false);
  const searchRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const sceneRef = useRef<SceneHandle>(null);
  const focusedOnce = useRef(false);
  /** the view "Back to …" last flew to along a traced line ('flying' on the way), so
   *  a second press, with the view still there, goes on to the first view */
  const topView = useRef<string | null>(null);
  const openedWith = useRef(selectedId);
  const pointer = useRef({ x: 0, y: 0 });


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

  // whoever is opened stays unfolded, with the line down to the first person
  useEffect(() => {
    if (selectedId) setExpanded((s) => withAll(s, lineDown(data, selectedId)));
  }, [selectedId, data]);

  // the gold line stays while the reader moves along it; opening someone off the
  // line (or closing the panel) puts it away
  useEffect(() => {
    if (path.length && (!selectedId || !path.includes(selectedId))) setPath([]);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedId]);

  // select from the URL hash → fly there
  useEffect(() => {
    topView.current = null;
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

  const fuse = useMemo(
    () =>
      new Fuse(
        bundle.people.map((p) => ({
          id: p.id, name: p.name, other: p.otherNames.join(' '),
          places: [p.birth?.place, p.death?.place].filter(Boolean).join(' '),
          years: [p.birth?.year, p.death?.year].filter(Boolean).join(' '),
        })),
        { keys: [{ name: 'name', weight: 3 }, 'other', 'places', 'years'], threshold: 0.34, ignoreLocation: true },
      ),
    [bundle],
  );
  const found = query.trim() ? fuse.search(query.trim()) : [];
  const results = found.slice(0, 8);
  const moreFound = found.length - results.length;

  useEffect(() => {
    if (!resultsOpen) return;
    const down = (e: PointerEvent) => {
      if (searchRef.current?.contains(e.target as Node)) return;
      setResultsOpen(false);
      setNotFound(false);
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
        id = window.location.hash;
      }
      const missing = !!id && !data.people.has(id);
      setNotFound(missing);
      if (missing) {
        setResultsOpen(true);
        inputRef.current?.focus({ preventScroll: true });
      }
    };
    check();
    window.addEventListener('hashchange', check);
    return () => window.removeEventListener('hashchange', check);
  }, [data]);

  // opening someone on the traced line keeps the line; anyone else puts it away (see above)
  const select = (id: string) => {
    // the tooltip belongs to the plate the pointer was on, not to where the view goes next
    setHover({});
    setHash(id);
  };
  const rootId = bundle.meta.rootId;
  // a line runs from the first person back; the first person alone starts one of their own
  const pathShown = !!selectedId && path.includes(selectedId) && (path.length > 1 || path[0] === rootId);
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
  /** put the line away, and on narrow screens bring the person back above the sheet
   *  as it rises to its reading height */
  const hideLine = () => {
    setPath([]);
    if (narrow && selectedId) window.setTimeout(() => void sceneRef.current?.focus(selectedId, 1.05), 80);
  };
  const showPath = (id: string) => {
    // the Trace button is a toggle
    if (id === selectedId && pathShown) return hideLine();
    const p = pathToRoot(bundle, id);
    setPath(p);
    // let the glow start drawing, then frame the whole line; the first person on their
    // own is framed with their parents beneath, where the line will go
    window.setTimeout(() => {
      if (p.length > 1) void sceneRef.current?.fit(p, { maxK: 0.95, duration: 1800, anchor: id });
      else void sceneRef.current?.focus(id, 1.05);
    }, 80);
  };
  const root = data.people.get(bundle.meta.rootId);
  const nBands = layout.bands.length;
  const eraOf = (id: string) => {
    const n = layout.byId.get(id);
    const band = n ? layout.bands[n.eraIndex] : undefined;
    if (!band) return undefined;
    return { label: band.era.label, from: band.era.from, to: band.era.to, stratum: nBands <= 1 ? 0 : Math.round((band.index * 9) / (nBands - 1)) };
  };
  const hovered = hover.id ? data.people.get(hover.id) : undefined;
  const hp = hover.id ? sceneRef.current?.screenPos(hover.id) : null;

  const root_ = root;
  const tierCount = (n: number) => `${n} source${n === 1 ? '' : 's'}`;
  return (
    <div
      className={`app${selectedId || guideOpen ? ' has-pane' : ''}${reducedMotion ? ' reduce-motion' : ''}`}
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
              placeholder={narrow ? 'Find a name or place' : 'Find a person, place or year'}
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setResultsOpen(true);
                setNotFound(false);
              }}
              onFocus={() => setResultsOpen(true)}
              onClick={() => setResultsOpen(true)}
              onKeyDown={(e) => {
                if (e.key === 'Escape') { setQuery(''); setNotFound(false); }
                if (e.key === 'Enter' && results[0]) { select(results[0].item.id); setQuery(''); setResultsOpen(false); }
              }}
              aria-label="Find a person, place or year"
            />
          </label>
          {resultsOpen && query.trim() && (
            <ul className="results">
              {results.map((r) => {
                const p = data.people.get(r.item.id)!;
                return (
                  <li key={p.id}>
                    <button onClick={() => { select(p.id); setQuery(''); setResultsOpen(false); }}>
                      <span className="r-name">{p.name}</span>
                      <span className="r-meta">{[shortSpan(p), p.relation && p.relation !== 'root' ? `${root_?.given ?? root_?.name}'s ${p.relation}` : ''].filter(Boolean).join(' · ')}</span>
                    </button>
                  </li>
                );
              })}
              {results.length === 0 && <li className="r-none">No one matches “{query.trim()}”. Try a surname, a town or a year.</li>}
              {moreFound > 0 && <li className="r-none r-more">and {moreFound} more: add a first name or a year</li>}
            </ul>
          )}
          {resultsOpen && notFound && !query.trim() && (
            <div className="results">
              <p className="r-none r-note" role="status">We couldn't find that person. Try searching for them.</p>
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
              const view = () => {
                const t = sceneRef.current?.camera()?.current();
                return t ? `${t.x.toFixed(1)} ${t.y.toFixed(1)} ${t.k.toFixed(4)}` : '';
              };
              if (root && pathShown) {
                // while a line is traced, the first press flies to the first person's end
                // of it; a second, from there, goes on to the first view. Both keep the
                // gold and the open panel.
                if (topView.current && (topView.current === 'flying' || topView.current === view())) {
                  topView.current = null;
                  void sceneRef.current?.home();
                  return;
                }
                topView.current = 'flying';
                void sceneRef.current?.fit(path, { maxK: 0.95, anchor: root.id }).then(() => {
                  if (topView.current === 'flying') topView.current = view();
                });
                return;
              }
              // otherwise back to the first view, with unfolded branches folded away again
              setPath([]);
              if (selectedId) setHash('');
              setExpanded(new Set());
              setCollapsed(new Set());
              window.setTimeout(() => void sceneRef.current?.home(), 60);
            }}
            aria-label={`Back to ${root?.given ?? root?.name ?? 'the top'}`}
          >
            {/* on a phone, just the name beside the arrow */}
            <TopIcon /><span className="label"><span className="top-to">Back to </span>{root?.given ?? root?.name ?? 'the top'}</span>
          </button>
          <button className="hbtn guide-btn" aria-pressed={guideOpen} onClick={() => { setGuideAtKey(false); setGuideOpen(!guideOpen); }}>
            <BookIcon /><span className="label">How to read</span>
          </button>
        </div>
      </header>

      <div className="stage">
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
              setExpanded((s) => { const n = new Set(s); n.delete(id); return n; });
            }
          }}
          onBackground={() => {
            setPath([]);
            if (selectedId) setHash('');
          }}
          handleRef={sceneRef}
        />

        {/* docked in the corner, like the header: the scene keeps era names and focused plates clear of it */}
        <div className="stage-dock">
          {lens !== 'none' && <LensKey lens={lens} badges={bundle.meta.badges} onStop={() => setLens('none')} />}
          <button className="key-btn" onClick={() => { setGuideAtKey(true); setGuideOpen(true); }}>
            <svg width="26" height="10" aria-hidden="true"><line x1="1" x2="25" y1="5" y2="5" /></svg>
            What the lines mean
          </button>
        </div>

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
            onClose={() => setHash('')}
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
      </div>

      {hovered && hp && (
        <div className="tooltip" style={{ left: hp.x, top: hp.y - (CARD_H / 2) * hp.k }}>
          <div className="t-name">{hovered.name}</div>
          {lifeSpan(hovered) && <div>{lifeSpan(hovered)}</div>}
          {(hovered.birth?.place || hovered.death?.place) && <div className="t-meta">{[hovered.birth?.place, hovered.death?.place].filter(Boolean).join(' → ')}</div>}
          {hovered.relation && hovered.relation !== 'root' && <div className="t-meta">{root?.given ?? root?.name}'s {hovered.relation}</div>}
          <div className="t-how">
            {TIER_LABEL[hovered.tier]} · {tierCount(hovered.citationCount)}
            {hovered.conflicts ? ' · sources disagree' : ''}
          </div>
        </div>
      )}
      {hover.link && !hover.id && (
        <div className="tooltip" style={{ left: pointer.current.x, top: pointer.current.y - 10 }}>
          <div className="t-name">{data.people.get(hover.link.parent)?.name}</div>
          <div className="t-meta">
            {hover.link.rel.status !== 'preferred' ? 'possibly the' : 'the'}{' '}
            {data.people.get(hover.link.parent)?.sex === 'F' ? 'mother' : data.people.get(hover.link.parent)?.sex === 'M' ? 'father' : 'parent'}
            {hover.link.rel.qualifier !== 'biological' ? ` (${hover.link.rel.qualifier})` : ''} of {data.people.get(hover.link.child)?.name}
          </div>
          <div className="t-how">{TIER_LABEL[hover.link.tier]} · {tierCount(hover.link.rel.citationCount)}</div>
        </div>
      )}

      {mediaOpen && data.media.get(mediaOpen.id) && (
        <Lightbox media={data.media.get(mediaOpen.id)!} initialRegion={mediaOpen.region} onClose={() => setMediaOpen(null)} />
      )}
    </div>
  );
}
