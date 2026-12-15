import { useEffect, useRef, useState } from 'react';
import type { Tier } from '../../schema/records';
import type { Indexed } from '../lib/data';
import { KIND_LABEL, TIER_HELP, TIER_LABEL } from '../lib/data';
import { CloseIcon, DisagreeIcon } from '../lib/icons';
import { SocietyMark, societyOrder } from '../lib/marks';
import { currentFocus, giveFocusBack } from './focus';
import { SheetGrabber } from './SheetGrabber';

const TIERS: Tier[] = ['documented', 'published', 'compiled', 'tradition', 'legend'];
/** facts in the panel's order: born, died, married, … parents, then anything else */
const KIND_ORDER = Object.keys(KIND_LABEL);
const kindRank = (k: string) => (KIND_ORDER.includes(k) ? KIND_ORDER.indexOf(k) : KIND_ORDER.length);

/** A line as the stone draws it: the scene's own line classes (colour, width, dash) on a small
 *  swatch of slate, so the key can't drift from the tree. */
function LineSample({ cls }: { cls: string }) {
  return (
    <svg className="key-swatch" width="72" height="24" viewBox="0 0 72 24" aria-hidden="true">
      <rect width="72" height="24" rx="4" />
      <path d="M10 12H62" className={cls} />
    </svg>
  );
}

/** A plate as the stone draws it, small: the scene's own plate classes (face, edge, seat, letters)
 *  on a swatch of slate, so the key can't drift from the tree. `kind` is the plate's state class;
 *  the text is set where the scene sets a name, a date, or the corner word. */
function PlateSample({ kind, name, dates, told }: { kind: string; name?: string; dates?: string; told?: string }) {
  return (
    <svg className="key-plate" width="104" height="52" viewBox="0 0 104 52" aria-hidden="true">
      <rect className="kp-ground" width="104" height="52" rx="4" />
      <g className={`person ${kind}`} transform="translate(8 7)">
        <rect className="card-shadow" y={2} width={88} height={36} rx={6} opacity={0.32} />
        <rect className="card-bg" width={88} height={36} rx={6} />
        <line className="card-hi" x1={6} x2={82} y1={1.2} y2={1.2} />
        {name && <text className="card-name" x={9} y={24} style={{ fontSize: 15 }}>{name}</text>}
        {dates && <text className="card-dates" x={9} y={23} style={{ fontSize: 14 }}>{dates}</text>}
        {told && <text className="card-told" x={80} y={23} textAnchor="end">{told}</text>}
      </g>
    </svg>
  );
}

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
  // and the kinds of fact each source tells, in the panel's words ("Born, Married, Parents")
  const kinds = new Map<string, Set<string>>();
  for (const c of b.claims) {
    for (const x of c.citations) {
      cited.set(x.sourceId, (cited.get(x.sourceId) ?? 0) + 1);
      if (!kinds.has(x.sourceId)) kinds.set(x.sourceId, new Set());
      kinds.get(x.sourceId)!.add(c.kind);
    }
  }
  const kindsOf = (id: string) =>
    [...(kinds.get(id) ?? [])]
      .sort((x, y) => kindRank(x) - kindRank(y))
      .map((k) => KIND_LABEL[k] ?? k)
      .join(', ');
  const sources = [...b.sources].filter((s) => cited.get(s.id)).sort((x, y) => (cited.get(y.id) ?? 0) - (cited.get(x.id) ?? 0));
  const root = data.people.get(b.meta.rootId);
  const rootName = root?.given ?? root?.name ?? 'The first person';
  // a count never parts from its noun at a line break
  const n = (v: number, one: string, many: string) => `${v.toLocaleString()}\u00a0${v === 1 ? one : many}`;
  // each society by its mark, the same shape and colour as on the plates
  const societies = societyOrder(b.meta.badges).map((tag, i) => ({ tag, i, ...b.meta.badges[tag] }));
  return (
    <aside className={`pane guide${expanded ? ' expanded' : ''}`} aria-label="How to read this tree">
      {/* the band, handle and close stay at the top however far the guide is scrolled */}
      <div className="pane-top">
        <div className="pane-band">
          <svg aria-hidden="true" preserveAspectRatio="none" viewBox="0 0 440 84">
            <path d="M0,22 C140,17 280,28 440,20" stroke="#fff" strokeOpacity=".06" fill="none" />
            <path d="M0,58 C150,62 310,52 440,57" stroke="#fff" strokeOpacity=".05" fill="none" />
          </svg>
        </div>
        <SheetGrabber expanded={expanded} onExpanded={setExpanded} onClose={onClose} />
      </div>
      <div className="pane-body">
        <header className="pane-head">
          <h2 ref={headRef} tabIndex={-1}>How to read this tree</h2>
          {b.meta.subtitle && <p className="muted">{b.meta.subtitle}</p>}
          <div className="counts">
            {n(b.meta.counts.people, 'person', 'people')} · {n(b.meta.counts.claims, 'fact', 'facts')} · {n(b.meta.counts.sources, 'source', 'sources')} · {n(b.meta.counts.media, 'document', 'documents')}
          </div>
        </header>
        {/* after the heading, so Tab reaches it first from where focus starts; drawn up in the band */}
        <button className="pane-close close-btn" onClick={onClose} aria-label="Close">
          <CloseIcon />
        </button>

        <section>
          <ul className="guide-lead">
            <li>{rootName} is at the top. Further down is further back in time, and each layer of stone is a period of history.</li>
            <li>Tap a name to read about that person. Under each fact is where it comes from and how sure it is; tap the source to see more.</li>
            <li>Open a person and choose <strong>Trace the line</strong> to draw their line back to {rootName} in gold. On {rootName}, it reads <strong>Follow a line back</strong>.</li>
          </ul>
        </section>

        <section>
          <h3>Following a line</h3>
          <ul>
            <li><strong>Up the line</strong> and <strong>Further back</strong> walk along it, one person at a time.</li>
            <li><strong>Hide the line</strong> puts it away.</li>
            <li><strong>Back to {rootName}</strong> takes you back to where you started.</li>
            <li>With a keyboard, Tab moves from person to person. The down arrow goes to a parent, the up arrow to a child, left and right along the same generation. Escape closes what is open.</li>
          </ul>
        </section>

        <section id="guide-key">
          <h3>What the lines, plates and marks mean</h3>
          <h4>Lines</h4>
          <ul className="key-list">
            {TIERS.map((t) => (
              <li key={t}>
                <LineSample cls={`link tier-${t}`} />
                <span><strong>{TIER_LABEL[t]}.</strong> {TIER_HELP[t]}.</span>
              </li>
            ))}
            <li>
              <LineSample cls="link tier-compiled ghost" />
              <span><strong>Other version.</strong> A faint, dashed line leads to other possible parents. <strong>Other possible parents</strong> shows or hides them.</span>
            </li>
            <li>
              <LineSample cls="link in-path" />
              <span><strong>Gold.</strong> The line you are tracing, and the person you opened.</span>
            </li>
          </ul>
          <h4>Plates</h4>
          <ul className="key-list plates">
            <li>
              <PlateSample kind="ghost" name="Name" />
              <span><strong>Another possible parent.</strong> See-through, with a dashed edge.</span>
            </li>
            <li>
              <PlateSample kind="living" dates="born 1964" />
              <span><strong>Living.</strong> A brighter stone, and only the year of birth.</span>
            </li>
            <li>
              <PlateSample kind="placeholder" name="Unknown" />
              <span><strong>Name not recorded.</strong> A stand-in, set in italics.</span>
            </li>
            <li>
              <PlateSample kind="tier-legend" told="legend" />
              <span><strong>Tradition or legend.</strong> The plate says which, and fades toward the mist.</span>
            </li>
            <li>
              <PlateSample kind="" dates="c. 1720 – ?" />
              <span><strong>c.</strong> means about, and <strong>?</strong> means not recorded.</span>
            </li>
          </ul>
          <h4>Marks</h4>
          <ul className="key-list marks">
            <li>
              <span className="key-mark pill">+12 more</span>
              <span>More ancestors are folded away here. Tap it to open the rest of that branch; <strong>Fold</strong> closes it again.</span>
            </li>
            <li>
              <span className="key-mark pill">×2</span>
              <span>The same person is {rootName}'s ancestor along two different lines.</span>
            </li>
            <li>
              <span className="key-mark"><DisagreeIcon size={20} /></span>
              <span>The sources disagree about this person. Every version is kept.</span>
            </li>
            {societies.length > 0 && (
              <li>
                <span className="key-mark society">
                  {societies.slice(0, 3).map((x) => (
                    <SocietyMark key={x.tag} index={x.i} color={x.color} size={13} />
                  ))}
                </span>
                <span>
                  Societies, marked along the plate's lower edge:{' '}
                  {societies.map((x, k) => (
                    <span key={x.tag} className="society-name">
                      {/* the mark never parts from the first word of its name at a line break */}
                      <span className="nowrap">
                        <SocietyMark index={x.i} color={x.color} size={13} />
                        {'\u00a0'}
                        {x.label.split(' ')[0]}
                      </span>
                      {x.label.slice(x.label.split(' ')[0].length)}
                      {k < societies.length - 1 ? ', ' : '.'}
                    </span>
                  ))}
                </span>
              </li>
            )}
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
                  {s.year ? ` (${s.year})` : ''}{' '}
                  <span className="muted">
                    ·{'\u00a0'}{n(cited.get(s.id) ?? 0, 'fact', 'facts')}: {kindsOf(s.id)}
                  </span>
                </li>
              ))}
              {sources.length > 14 && <li className="muted">and {n(sources.length - 14, 'more', 'more')}</li>}
            </ul>
          </section>
        )}

        {/* the same names as the header's controls; each setting is one row, all of it clickable */}
        <section>
          <h3>Settings</h3>
          <div className="settings">
            <label className="setting">
              <input type="checkbox" checked={props.showAlternates} onChange={(e) => props.onAlternates(e.target.checked)} />
              <span className="setting-text">
                <strong>Other possible parents</strong>
                Show the parents some sources give instead, drawn faint and dashed.
              </span>
            </label>
            <label className="setting setting-pick">
              <select value={props.lens} onChange={(e) => props.onLens(e.target.value)} aria-label="Highlight">
                <option value="none">Highlight: none</option>
                <option value="confidence">Highlight: how sure</option>
                <option value="documents">Highlight: documents</option>
                <option value="badges">Highlight: societies</option>
              </select>
              <span className="setting-text">Mark people on the tree by how sure each one is, by who has documents to see, or by who belongs to a society.</span>
            </label>
            <label className="setting">
              <input type="checkbox" checked={props.calm} onChange={(e) => props.onCalm(e.target.checked)} />
              <span className="setting-text">
                <strong>Calm motion</strong>
                The view jumps instead of gliding, and names don't spring into place.
              </span>
            </label>
          </div>
        </section>
        <p className="small">Made with Rootline · updated {new Date(b.meta.generatedAt).toLocaleDateString(undefined, { year: 'numeric', month: 'long', day: 'numeric' })}</p>
      </div>
    </aside>
  );
}
