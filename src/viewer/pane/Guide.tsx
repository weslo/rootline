import { useEffect, useRef, useState } from 'react';
import type { Tier } from '../../schema/records';
import type { Indexed } from '../lib/data';
import { TIER_HELP, TIER_LABEL } from '../lib/data';
import { CloseIcon, DisagreeIcon } from '../lib/icons';
import { currentFocus, giveFocusBack } from './focus';

const TIERS: Tier[] = ['documented', 'published', 'compiled', 'tradition', 'legend'];

/** How to read the tree, where it comes from, and the view settings. */
export function Guide(props: {
  data: Indexed;
  showAlternates: boolean;
  onAlternates: (v: boolean) => void;
  lens: string;
  onLens: (v: string) => void;
  calm: boolean;
  /** open scrolled to the line key */
  atKey?: boolean;
  onCalm: (v: boolean) => void;
  onClose: () => void;
}) {
  const { data, onClose } = props;
  const [expanded, setExpanded] = useState(false);
  const headRef = useRef<HTMLHeadingElement>(null);
  // focus moves to the heading on open, and back to what opened the guide when it closes
  useEffect(() => {
    const opener = currentFocus();
    headRef.current?.focus({ preventScroll: true });
    return () => giveFocusBack(opener);
  }, []);
  useEffect(() => {
    if (props.atKey) document.getElementById('guide-key')?.scrollIntoView({ block: 'start' });
  }, [props.atKey]);
  const b = data.b;
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || e.defaultPrevented || document.querySelector('.lightbox')) return;
      if (e.target instanceof Element && e.target.closest('.search')) return;
      onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);
  const cited = new Map<string, number>();
  for (const c of b.claims) for (const x of c.citations) cited.set(x.sourceId, (cited.get(x.sourceId) ?? 0) + 1);
  const sources = [...b.sources].filter((s) => cited.get(s.id)).sort((x, y) => (cited.get(y.id) ?? 0) - (cited.get(x.id) ?? 0));
  const root = data.people.get(b.meta.rootId);
  const rootName = root?.given ?? root?.name ?? 'The first person';
  const n = (v: number, one: string, many: string) => `${v.toLocaleString()} ${v === 1 ? one : many}`;
  return (
    <aside className={`pane guide${expanded ? ' expanded' : ''}`} aria-label="How to read this tree">
      <button className="sheet-grabber" onClick={() => setExpanded(!expanded)} aria-label={expanded ? 'Make the panel smaller' : 'Make the panel taller'} />
      <button className="pane-close" onClick={onClose} aria-label="Close">
        <CloseIcon />
      </button>
      <div className="pane-band">
        <svg aria-hidden="true" preserveAspectRatio="none" viewBox="0 0 440 84">
          <path d="M0,22 C140,17 280,28 440,20" stroke="#fff" strokeOpacity=".06" fill="none" />
          <path d="M0,58 C150,62 310,52 440,57" stroke="#fff" strokeOpacity=".05" fill="none" />
        </svg>
      </div>
      <div className="pane-body">
        <header className="pane-head">
          <h2 ref={headRef} tabIndex={-1}>How to read this tree</h2>
          {b.meta.subtitle && <p className="muted">{b.meta.subtitle}</p>}
          <div className="counts">
            {n(b.meta.counts.people, 'person', 'people')} · {n(b.meta.counts.claims, 'fact', 'facts')} · {n(b.meta.counts.sources, 'source', 'sources')} · {n(b.meta.counts.media, 'document', 'documents')}
          </div>
        </header>

        <section>
          <ul>
            <li>{rootName} is at the top. Each name further down is a generation further back, and each layer of stone is a period of history.</li>
            <li>Tap a name to read about that person. Under each fact is the source it comes from; tap the source for where to find it, a quote, and the document itself when there is one.</li>
            <li><strong>+12 more</strong> under a name means more ancestors are folded away. Tap it to open them.</li>
            <li><strong>×2</strong> means the same person is {rootName}'s ancestor along two different lines.</li>
            <li><span className="glyph"><DisagreeIcon size={17} /></span> on a name means the sources disagree about that person. Every version is kept.</li>
            <li>Small coloured dots in the corner of a name are society memberships. Open the person to see their names.</li>
            <li>Faint, dashed branches are other possible parents. <strong>Other versions</strong> shows or hides them.</li>
            <li>Open a person and choose <strong>Trace the line</strong> to draw their line back to {rootName} in gold.</li>
          </ul>
        </section>

        <section id="guide-key">
          <h3>What the lines mean</h3>
          <ul className="key-list">
            {TIERS.map((t) => (
              <li key={t} className={`tier-${t}`}>
                <svg width="44" height="10" aria-hidden="true"><line x1="2" x2="42" y1="5" y2="5" /></svg>
                <span><strong>{TIER_LABEL[t]}.</strong> {TIER_HELP[t]}.</span>
              </li>
            ))}
            <li className="tier-compiled other">
              <svg width="44" height="10" aria-hidden="true"><line x1="2" x2="42" y1="5" y2="5" /></svg>
              <span><strong>Other version.</strong> A faint, dashed line leads to other possible parents.</span>
            </li>
            <li className="tier-gold">
              <svg width="44" height="10" aria-hidden="true"><line x1="2" x2="42" y1="5" y2="5" /></svg>
              <span><strong>Gold.</strong> The line you are tracing, and the person you opened.</span>
            </li>
          </ul>
        </section>

        {sources.length > 0 && (
          <section>
            <h3>Where it comes from</h3>
            <ul className="sources-list">
              {sources.slice(0, 14).map((s) => (
                <li key={s.id}>
                  {s.title}
                  {s.author ? `, ${s.author}` : ''}
                  {s.year ? ` (${s.year})` : ''} <span className="muted">· {n(cited.get(s.id) ?? 0, 'fact', 'facts')}</span>
                </li>
              ))}
              {sources.length > 14 && <li className="muted">and {sources.length - 14} more</li>}
            </ul>
          </section>
        )}

        <section>
          <h3>Settings</h3>
          <label className="toggle">
            <input type="checkbox" checked={props.showAlternates} onChange={(e) => props.onAlternates(e.target.checked)} />
            Show other versions: other possible parents, drawn faint and dashed
          </label>
          <label className="setting-row">
            Highlight
            <select value={props.lens} onChange={(e) => props.onLens(e.target.value)}>
              <option value="none">Nothing</option>
              <option value="confidence">How sure each person is</option>
              <option value="documents">People with documents</option>
              <option value="badges">Society members</option>
            </select>
          </label>
          <label className="toggle">
            <input type="checkbox" checked={props.calm} onChange={(e) => props.onCalm(e.target.checked)} />
            Calm motion: the view jumps instead of gliding, and names don't spring into place
          </label>
        </section>
        <p className="small">Made with Rootline · updated {new Date(b.meta.generatedAt).toLocaleDateString(undefined, { year: 'numeric', month: 'long', day: 'numeric' })}</p>
      </div>
    </aside>
  );
}
