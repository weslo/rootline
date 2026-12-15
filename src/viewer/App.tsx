import Fuse from 'fuse.js';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { Bundle } from '../schema/bundle';
import { computeLayout, DEFAULT_LAYOUT, type LayoutLink, pathToRoot } from './layout/layout';
import { indexBundle, type Indexed, lifeSpan, shortSpan, TIER_LABEL } from './lib/data';
import { loadBundle } from './lib/loadBundle';
import { setHash, useHash } from './lib/router';
import { safeStorage } from './lib/safeStorage';
import { Lightbox } from './pane/Lightbox';
import { Pane } from './pane/Pane';
import { Scene, type SceneHandle } from './scene/Scene';
import { Intro } from './intro/Intro';
import { About } from './pane/About';

const CARD_W = 172;
const CARD_H = 58;

function usePrefersReducedMotion() {
  const q = typeof window !== 'undefined' ? window.matchMedia('(prefers-reduced-motion: reduce)') : undefined;
  const [v, setV] = useState(!!q?.matches);
  useEffect(() => {
    if (!q) return;
    const on = () => setV(q.matches);
    q.addEventListener('change', on);
    return () => q.removeEventListener('change', on);
  }, [q]);
  return v;
}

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

  if (error) return <div className="boot error">Could not load the tree: {error}</div>;
  if (!bundle) return <div className="boot">Loading the roots… {bytes ? `${Math.round(bytes / 1024)} KB` : ''}</div>;
  return (
    <>
      <Viewer bundle={bundle} />
      {stale && <div className="dev-stale">Engine build code changed: restart <code>rootline dev</code> to see it.</div>}
    </>
  );
}

function Viewer({ bundle }: { bundle: Bundle }) {
  const data: Indexed = useMemo(() => indexBundle(bundle), [bundle]);
  const prefersReduced = usePrefersReducedMotion();
  const [calm, setCalm] = useState(() => safeStorage.get('calm') === 'on');
  const [sound, setSound] = useState(() => safeStorage.get('sound') === 'on');
  const [aboutOpen, setAboutOpen] = useState(false);
  const reducedMotion = prefersReduced || calm;
  const hash = useHash();
  const selectedId = data.people.has(hash) ? hash : undefined;
  const [showAlternates, setShowAlternates] = useState(() => safeStorage.getJSON('alternates', true));
  const [expanded, setExpanded] = useState<Set<string>>(() => new Set());
  const [collapsed, setCollapsed] = useState<Set<string>>(() => new Set());
  const [hover, setHover] = useState<{ id?: string; link?: LayoutLink }>({});
  const [pathIds, setPathIds] = useState<Set<string>>(new Set());
  const [lens, setLens] = useState('none');
  const [mediaOpen, setMediaOpen] = useState<{ id: string; region?: string } | null>(null);
  const [query, setQuery] = useState('');
  const sceneRef = useRef<SceneHandle>(null);
  const pointer = useRef({ x: 0, y: 0 });
  const introEnabled = !!bundle.meta.intro && bundle.meta.intro.enabled !== false && data.people.has(bundle.meta.intro.featured);
  const [introOn, setIntroOn] = useState(() => introEnabled && (hash === 'intro' || safeStorage.get('intro-seen') !== 'yes'));
  const [introPins, setIntroPins] = useState<string[]>([]);
  useEffect(() => {
    if (hash === 'intro' && introEnabled) setIntroOn(true);
  }, [hash, introEnabled]);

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
        pinned: [...bundle.meta.pinned, ...introPins, ...(selectedId ? [selectedId] : [])],
      }),
    [bundle, showAlternates, expanded, collapsed, selectedId, introPins],
  );

  // select from the URL hash → fly there
  useEffect(() => {
    if (selectedId) {
      const t = setTimeout(() => sceneRef.current?.focus(selectedId, 1.05), 60);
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
  const results = query.trim() ? fuse.search(query.trim(), { limit: 8 }) : [];

  const select = (id: string) => {
    setHash(id);
    setPathIds(new Set());
  };
  const showPath = (id: string) => {
    const p = pathToRoot(bundle, id);
    setPathIds(new Set(p));
    // let the glow start drawing, then frame the whole line
    window.setTimeout(() => void sceneRef.current?.fit(p, { maxK: 0.95, duration: 1800 }), 80);
  };
  const root = data.people.get(bundle.meta.rootId);
  const hovered = hover.id ? data.people.get(hover.id) : undefined;
  const hp = hover.id ? sceneRef.current?.screenPos(hover.id) : null;

  return (
    <div
      className={`app${selectedId ? ' has-pane' : ''}${introOn ? ' intro-active' : ''}${reducedMotion ? ' reduce-motion' : ''}`}
      onPointerMove={(e) => {
        pointer.current = { x: e.clientX, y: e.clientY };
      }}
    >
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
        onSelect={select}
        onHover={(id, link) => setHover({ id, link })}
        onToggle={(id, open) => {
          setExpanded((s) => {
            const n = new Set(s);
            if (open) n.add(id);
            else n.delete(id);
            return n;
          });
          if (open) setCollapsed((s) => { const n = new Set(s); n.delete(id); return n; });
        }}
        onBackground={() => {
          setPathIds(new Set());
          if (selectedId) setHash('');
        }}
        handleRef={sceneRef}
      />

      <header className="topbar">
        <div className="brand">
          <h1>{bundle.meta.title}</h1>
          {bundle.meta.subtitle && <p>{bundle.meta.subtitle}</p>}
        </div>
        <div className="search">
          <input
            type="search"
            placeholder="Find a name, place or year"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            aria-label="Search the tree"
          />
          {results.length > 0 && (
            <ul className="results">
              {results.map((r) => {
                const p = data.people.get(r.item.id)!;
                return (
                  <li key={p.id}>
                    <button onClick={() => { select(p.id); setQuery(''); }}>
                      <strong>{p.name}</strong> <span className="muted">{shortSpan(p)}{p.relation && p.relation !== 'root' ? ` · ${p.relation}` : ''}</span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
        <div className="controls">
          <label className="toggle">
            <input type="checkbox" checked={showAlternates} onChange={(e) => setShowAlternates(e.target.checked)} />
            Alternate lines
          </label>
          <select value={lens} onChange={(e) => setLens(e.target.value)} aria-label="Lens">
            <option value="none">No lens</option>
            <option value="confidence">Confidence</option>
            <option value="documents">Has documents</option>
            <option value="badges">Society badges</option>
          </select>
          <button
            onClick={() => {
              setPathIds(new Set());
              if (root) sceneRef.current?.focus(root.id, 0.85);
            }}
          >
            Home
          </button>
          {introEnabled && (
            <button onClick={() => { setHash('intro'); setIntroOn(true); }} title="Play the intro again">
              Intro
            </button>
          )}
          <button onClick={() => setAboutOpen(true)} aria-label="About this tree and settings">
            About
          </button>
        </div>
      </header>

      <Legend />

      {hovered && hp && (
        <div className="tooltip" style={{ left: hp.x, top: hp.y - CARD_H }}>
          <strong>{hovered.name}</strong>
          <div>{lifeSpan(hovered)}</div>
          {(hovered.birth?.place || hovered.death?.place) && <div className="muted">{[hovered.birth?.place, hovered.death?.place].filter(Boolean).join(' → ')}</div>}
          {hovered.relation && hovered.relation !== 'root' && <div>{root?.given ?? root?.name}'s {hovered.relation}</div>}
          <div className="tt-meta">
            <span className={`tier-chip small tier-${hovered.tier}`}>{TIER_LABEL[hovered.tier]}</span> {hovered.citationCount} citation{hovered.citationCount === 1 ? '' : 's'}
            {hovered.conflicts ? <span className="warn"> · {hovered.conflicts} conflict{hovered.conflicts > 1 ? 's' : ''}</span> : null}
          </div>
        </div>
      )}
      {hover.link && !hover.id && (
        <div className="tooltip" style={{ left: pointer.current.x, top: pointer.current.y - 10 }}>
          <strong>{data.people.get(hover.link.parent)?.name}</strong> → {data.people.get(hover.link.child)?.name}
          <div>
            {hover.link.rel.status !== 'preferred' ? `${hover.link.rel.status} parentage` : 'parentage'}
            {hover.link.rel.qualifier !== 'biological' ? ` (${hover.link.rel.qualifier})` : ''}
          </div>
          <div className="tt-meta">
            <span className={`tier-chip small tier-${hover.link.tier}`}>{TIER_LABEL[hover.link.tier]}</span> {hover.link.rel.citationCount} citation{hover.link.rel.citationCount === 1 ? '' : 's'}
          </div>
          {hover.link.rel.claimIds.slice(0, 3).map((cid) => {
            const c = data.claims.get(cid);
            return c?.citations.slice(0, 2).map((x, i) => (
              <div key={`${cid}-${i}`} className="muted">{data.sources.get(x.sourceId)?.abbreviation ?? data.sources.get(x.sourceId)?.title}{x.locator ? ` ${x.locator}` : ''}</div>
            ));
          })}
        </div>
      )}

      {selectedId && data.people.get(selectedId) && (
        <Pane
          data={data}
          person={data.people.get(selectedId)!}
          rootName={root?.given ?? root?.name ?? ''}
          onClose={() => setHash('')}
          onSelect={select}
          onShowPath={showPath}
          onOpenMedia={(id, region) => setMediaOpen({ id, region })}
        />
      )}
      {introOn && (
        <Intro
          bundle={bundle}
          layout={layout}
          sceneRef={sceneRef}
          reducedMotion={reducedMotion}
          showAlternates={showAlternates}
          onPins={setIntroPins}
          onPath={(ids) => setPathIds(new Set(ids))}
          onDone={() => {
            safeStorage.set('intro-seen', 'yes');
            setIntroOn(false);
            setPathIds(new Set());
            if (hash === 'intro') setHash('');
          }}
        />
      )}
      {aboutOpen && (
        <About
          data={data}
          calm={calm}
          onCalm={(v) => { setCalm(v); safeStorage.set('calm', v ? 'on' : 'off'); }}
          sound={sound}
          onSound={(v) => { setSound(v); safeStorage.set('sound', v ? 'on' : 'off'); }}
          onClose={() => setAboutOpen(false)}
        />
      )}
      {mediaOpen && data.media.get(mediaOpen.id) && (
        <Lightbox media={data.media.get(mediaOpen.id)!} initialRegion={mediaOpen.region} onClose={() => setMediaOpen(null)} />
      )}
    </div>
  );
}

function Legend() {
  const tiers = ['documented', 'published', 'compiled', 'tradition', 'legend'] as const;
  return (
    <div className="legend" aria-label="Line styles">
      {tiers.map((t) => (
        <span key={t} className="legend-item">
          <svg width="34" height="10"><line x1="2" x2="32" y1="5" y2="5" className={`link tier-${t}`} /></svg>
          {TIER_LABEL[t]}
        </span>
      ))}
      <span className="legend-item">
        <svg width="34" height="10"><line x1="2" x2="32" y1="5" y2="5" className="link tier-compiled ghost" /></svg>
        Alternate
      </span>
    </div>
  );
}
