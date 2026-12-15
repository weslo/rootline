import { useEffect } from 'react';
import type { Indexed } from '../lib/data';
import { TIER_HELP, TIER_LABEL } from '../lib/data';
import type { Tier } from '../../schema/records';

const TIERS: Tier[] = ['documented', 'published', 'compiled', 'tradition', 'legend'];

/** How to read the tree, where it comes from, and a couple of personal settings. */
export function About(props: {
  data: Indexed;
  calm: boolean;
  onCalm: (v: boolean) => void;
  sound: boolean;
  onSound: (v: boolean) => void;
  onClose: () => void;
}) {
  const { data } = props;
  const b = data.b;
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && props.onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [props]);
  const cited = new Map<string, number>();
  for (const c of b.claims) for (const x of c.citations) cited.set(x.sourceId, (cited.get(x.sourceId) ?? 0) + 1);
  const sources = [...b.sources].filter((s) => cited.get(s.id)).sort((x, y) => (cited.get(y.id) ?? 0) - (cited.get(x.id) ?? 0));
  const root = data.people.get(b.meta.rootId);
  const open = b.review.filter((r) => r.status === 'open').length;
  return (
    <div className="lightbox about" role="dialog" aria-label="About this tree" onClick={props.onClose}>
      <div className="about-inner" onClick={(e) => e.stopPropagation()}>
        <button className="pane-close" onClick={props.onClose} aria-label="Close">×</button>
        <h2>{b.meta.title}</h2>
        {b.meta.subtitle && <p className="muted">{b.meta.subtitle}</p>}
        <p className="about-counts">
          {b.meta.counts.people} people · {b.meta.counts.claims} recorded facts · {b.meta.counts.sources} sources · {b.meta.counts.media} documents
          {open ? ` · ${open} open questions` : ''}
        </p>

        <h3>How to read it</h3>
        <ul className="about-list">
          <li>{root?.given ?? 'The root person'} is at the top. Ancestors grow down like roots, and the bands are periods of history: the further down, the longer ago.</li>
          <li>Tap anyone to see each fact with the source behind it. Tap a source to see the page reference, the quote, or the document itself.</li>
          <li><strong>+N</strong> under a card means more ancestors are folded away: tap it to open them.</li>
          <li><strong>×2</strong> means the same ancestor is reached by two different lines (cousins married).</li>
          <li><strong className="warn">!</strong> means the sources disagree about this person; every version is kept and shown.</li>
          <li>Faded red branches are <em>alternate</em> parents: a version the sources support less well. “Alternate lines” hides or shows them.</li>
        </ul>

        <h3>How sure is each line?</h3>
        <ul className="about-tiers">
          {TIERS.map((t) => (
            <li key={t}>
              <svg width="40" height="10" aria-hidden="true"><line x1="2" x2="38" y1="5" y2="5" className={`link tier-${t}`} /></svg>
              <strong>{TIER_LABEL[t]}</strong> · {TIER_HELP[t]}
            </li>
          ))}
        </ul>

        <h3>Where it comes from</h3>
        <ul className="about-sources">
          {sources.slice(0, 14).map((s) => (
            <li key={s.id}>
              {s.title}
              {s.author ? `, ${s.author}` : ''}
              {s.year ? ` (${s.year})` : ''} <span className="muted">· cited {cited.get(s.id)}×</span>
            </li>
          ))}
          {sources.length > 14 && <li className="muted">… and {sources.length - 14} more</li>}
        </ul>

        <h3>Settings</h3>
        <label className="toggle">
          <input type="checkbox" checked={props.calm} onChange={(e) => props.onCalm(e.target.checked)} />
          Calm motion (no flying camera, springs or drifting specks)
        </label>
        <label className="toggle">
          <input type="checkbox" checked={props.sound} onChange={(e) => props.onSound(e.target.checked)} />
          Sound during the intro
        </label>
        <p className="muted small">Made with Rootline · built {new Date(b.meta.generatedAt).toLocaleDateString(undefined, { year: 'numeric', month: 'long', day: 'numeric' })}</p>
      </div>
    </div>
  );
}
