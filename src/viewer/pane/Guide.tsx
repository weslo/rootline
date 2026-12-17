import { type CSSProperties, useEffect, useRef, useState } from 'react';
import type { Tier } from '../../schema/records';
import type { Indexed } from '../lib/data';
import { KIND_LABEL, TIER_HELP, TIER_LABEL } from '../lib/data';
import { CloseIcon, DisagreeIcon } from '../lib/icons';
import { SocietyMark, societyOrder } from '../lib/marks';
import { currentFocus, giveFocusBack } from './focus';
import { SheetGrabber } from './SheetGrabber';
import { LIKELIEST } from '../ViewOptions';

const TIERS: Tier[] = ['documented', 'published', 'compiled', 'tradition', 'legend'];
/** facts in the panel's order: born, died, married, … parents, then anything else */
const KIND_ORDER = Object.keys(KIND_LABEL);
const kindRank = (k: string) => (KIND_ORDER.includes(k) ? KIND_ORDER.indexOf(k) : KIND_ORDER.length);

/** A line as the stone draws it: the scene's own line classes (colour, width, dash) on a small
 *  swatch of slate, so the key can't drift from the tree. */
export function LineSample({ cls }: { cls: string }) {
  return (
    <svg className="key-swatch" width="72" height="24" viewBox="0 0 72 24" aria-hidden="true">
      <rect width="72" height="24" rx="4" />
      <path d="M10 12H62" className={cls} />
    </svg>
  );
}

/** A plate as the stone draws it, small: the scene's own plate classes (face, edge, seat, letters,
 *  the face in its medallion) on a swatch of slate, so the key can't drift from the tree. `kind`
 *  is the plate's state class; the text is set where the scene sets a name or a date. */
function PlateSample({ kind, face = 'face-modern-U', name, dates }: { kind: string; face?: string; name?: string; dates?: string }) {
  return (
    <svg className="key-plate" width="124" height="52" viewBox="0 0 124 52" aria-hidden="true">
      <rect className="kp-ground" width="124" height="52" rx="4" />
      <g className={`person ${kind}`} transform="translate(6 8)">
        <rect className="card-shadow" y={2} width={112} height={36} rx={7} opacity={0.4} />
        <rect className="card-bg" width={112} height={36} rx={7} />
        <g transform="translate(18 18) scale(0.52)">
          <g className="medal" style={{ '--mx': '0px' } as CSSProperties}>
            <circle className="medal-bg" r={27} />
            <use href={`#${face}`} x={-27} y={-27} width={54} height={54} />
            <circle className="medal-ring" r={27} />
          </g>
        </g>
        {name && <text className="card-name" x={38} y={23.5} style={{ fontSize: 14 }}>{name}</text>}
        {dates && <text className="card-dates" x={38} y={23.5} style={{ fontSize: 14 }}>{dates}</text>}
      </g>
    </svg>
  );
}

/** A far-zoom group as the stone draws it (Scene's GroupLayer, base.css): a face of its time in
 *  front of more medallions, and how many on a pill at its foot. */
function GroupSample() {
  const r = 15;
  return (
    <svg className="key-plate" width="124" height="52" viewBox="0 0 124 52" aria-hidden="true">
      <rect className="kp-ground" width="124" height="52" rx="4" />
      <g className="face-group" transform="translate(62 24)">
        <g className="fg-body">
          <circle className="fg-back" cx={r * 0.8} cy={-r * 0.6} r={r * 0.82} />
          <circle className="fg-back" cx={r * 0.42} cy={-r * 0.34} r={r * 0.9} />
          <circle className="fg-well" r={r} />
          <use href="#face-victorian-U" x={-r} y={-r} width={2 * r} height={2 * r} />
          <circle className="fg-disc" r={r} />
          <g className="fg-pill" transform={`translate(${r * 0.72},${r * 0.74})`}>
            <rect x={-16.4} y={-12} width={32.8} height={24} rx={12} />
            <text textAnchor="middle" dy="0.36em">12</text>
          </g>
        </g>
      </g>
    </svg>
  );
}

/** How to read the tree and where it comes from. Its settings are all in the header's Options. */
export function Guide(props: {
  data: Indexed;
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
            <li>Each person's parents are drawn beneath them, so further down is further back in time. Each layer of stone is a period of history.</li>
            <li>Drag to move around; pinch or scroll to zoom, or use the buttons in the corner. Far out, each person is their face; further out still, where faces would crowd, nearby people gather into a stack with how many. Point at or tap one to see who, and tap again to zoom in.</li>
            <li>Tap a name to read about that person. Under each fact is where it comes from and how sure it is; tap the source to see more.</li>
            <li>With someone open, point at anyone else (on a touch screen, tap them once) to see the nearest line between the two of them in gold, and how they are related. Tap again to open them.</li>
            <li>Point at or tap a line to see what kind of line it is. Options, at the top, can highlight people, show only the likeliest parents, and calm the motion.</li>
          </ul>
        </section>

        <section id="guide-key">
          <h3>What the lines, plates and marks mean</h3>
          <h4>Lines</h4>
          <p>The line from each person down to their parents shows how sure that link is. The line up to their child shows how sure their place in the tree is: that is what How sure, under Options, highlights.</p>
          <ul className="key-list">
            {TIERS.map((t) => (
              <li key={t}>
                <LineSample cls={`link tier-${t}`} />
                <span><strong>{TIER_LABEL[t]}.</strong> {TIER_HELP[t]}.</span>
              </li>
            ))}
            <li>
              <LineSample cls="link tier-compiled ghost" />
              <span><strong>Other version.</strong> A faint, dashed line leads to other possible parents. <strong>{LIKELIEST.label}</strong>, under Options, hides them.</span>
            </li>
            <li>
              <LineSample cls="link in-path" />
              <span><strong>Gold.</strong> The person you opened, and the nearest line from them to anyone you point at.</span>
            </li>
          </ul>
          <h4>Plates</h4>
          <ul className="key-list plates">
            <li>
              <PlateSample kind="" face="face-georgian-F" />
              <span><strong>Faces.</strong> Not likenesses: each shows only when someone lived, and whether they were a man or a woman. A plain head, with no hair or hat, means that isn't recorded.</span>
            </li>
            <li>
              <PlateSample kind="ghost" name="Name" />
              <span><strong>Another possible parent.</strong> See-through, with a dashed edge.</span>
            </li>
            <li>
              <GroupSample />
              <span><strong>A group.</strong> Far out, people drawn close together gather into one stack: a plain face of their time stands for them all, and the number is how many. Point at it or tap it for who they are; under a highlight the number says how many it marks (3/8), and on the gold line it wears the gold ring. A dotted ring means they are known only from tradition or legend; dashed medallions behind, that some are other possible parents.</span>
            </li>
            <li>
              <PlateSample kind="living" face="face-modern-F" dates="born 1964" />
              <span><strong>Living.</strong> Only the year of birth is shown.</span>
            </li>
            <li>
              <PlateSample kind="placeholder" name="Unknown" />
              <span><strong>Name not recorded.</strong> A stand-in, set in italics.</span>
            </li>
            <li>
              <PlateSample kind="tier-legend" face="face-ancient-M" />
              <span><strong>Tradition or legend.</strong> The plate thins toward the stone behind it, and the ring round the face is dotted, as the line to them is.</span>
            </li>
            <li>
              <PlateSample kind="" face="face-georgian-M" dates="c. 1720–?" />
              <span><strong>c.</strong> means about, and <strong>?</strong> means not recorded.</span>
            </li>
          </ul>
          <h4>Marks</h4>
          <ul className="key-list marks">
            <li>
              <span className="key-mark pill">×2</span>
              <span>Two different lines of the tree lead to the same person.</span>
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

        <section>
          <h3>With a keyboard</h3>
          <p>Tab moves from person to person. The down arrow goes to a parent, the up arrow to a child, left and right along the same generation. + and − zoom in and out, and 0 shows the whole tree. Far out, Enter on a group zooms in to its people. / goes to the search, and Escape closes what is open.</p>
        </section>
        <p className="small">Made with Rootline · updated {new Date(b.meta.generatedAt).toLocaleDateString(undefined, { year: 'numeric', month: 'long', day: 'numeric' })}</p>
      </div>
    </aside>
  );
}
