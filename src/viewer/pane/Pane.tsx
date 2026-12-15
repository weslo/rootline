import { type ReactElement, type ReactNode, type RefObject, useEffect, useRef, useState } from 'react';
import type { BundleCitation, BundleClaim, BundlePerson, BundleRelationship } from '../../schema/bundle';
import type { Tier } from '../../schema/records';
import { citedRegion, type Indexed, KIND_LABEL, lifeSpan, TIER_HELP, TIER_LABEL, TIER_RANK } from '../lib/data';
import { CloseIcon, DisagreeIcon, PageIcon, TraceIcon } from '../lib/icons';
import { SocietyMark, societyIndex } from '../lib/marks';
import { currentFocus, giveFocusBack } from './focus';
import { SheetGrabber } from './SheetGrabber';

export interface PaneEra {
  label: string;
  from?: number;
  to?: number;
  stratum: number;
}

interface Props {
  data: Indexed;
  person: BundlePerson;
  era?: PaneEra;
  rootName: string;
  pathShown: boolean;
  /** the traced line, walkable step by step; shown under the Trace button while a line is drawn */
  traceStrip?: ReactNode;
  onClose: () => void;
  onSelect: (id: string) => void;
  onShowPath: (id: string) => void;
  onOpenMedia: (id: string, regionLabel?: string) => void;
}

/** The reading panel: who this person was, each fact with its source underneath. */
export function Pane({ data, person: p, era, rootName, pathShown, traceStrip, onClose, onSelect, onShowPath, onOpenMedia }: Props) {
  const [expanded, setExpanded] = useState(false);
  const paneRef = useRef<HTMLElement>(null);
  const headRef = useRef<HTMLHeadingElement>(null);
  const titled = useBandTitle(paneRef, headRef, p.id);
  const opener = useRef<HTMLElement | SVGElement | null>(null);
  const close = useRef(onClose);
  close.current = onClose;
  // when the panel closes, focus goes back to whatever opened it
  useEffect(() => () => giveFocusBack(opener.current), []);
  // a new person: start at the top and move focus to their name, unless focus is already in the
  // panel and still there (a step along the traced line keeps its place)
  useEffect(() => {
    const pane = paneRef.current;
    if (!pane) return;
    pane.scrollTop = 0;
    const from = currentFocus();
    if (from && pane.contains(from)) return;
    if (from) opener.current = from;
    headRef.current?.focus({ preventScroll: true });
  }, [p.id]);
  // Escape closes the panel; the document viewer and How to read sit above it and close first
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || e.defaultPrevented) return;
      if (document.querySelector('.lightbox, .pane.guide')) return;
      if (e.target instanceof Element && e.target.closest('.search')) return; // Escape there clears the search
      close.current();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);
  const claims = p.claimIds
    .map((id) => data.claims.get(id)!)
    .filter(Boolean)
    .filter((c) => c.kind !== 'parentage');
  const preferred = claims.filter((c) => c.status === 'preferred').sort(byDate);
  const contested = claims.filter((c) => c.status !== 'preferred' && (c.conflicting || c.status === 'disputed')).sort(byDate);
  // alternates that agree with the preferred claim just add their sources to it, each with how
  // sure its own claim is
  const agreeing = claims.filter((c) => c.status !== 'preferred' && !c.conflicting && c.status !== 'disputed');
  const corroboration = (c: BundleClaim) => agreeing.filter((a) => a.kind === c.kind && a.subject === c.subject).flatMap(citesOfClaim);
  const citesOf = (c: BundleClaim): Cite[] => [...citesOfClaim(c), ...corroboration(c)];
  // a source every fact cites (with no page, quote or note of its own) is said once, above the
  // list, instead of under every fact
  const bare = ({ x }: Cite) => !x.locator && !x.quote && !x.note && !x.mediaId;
  const shared =
    preferred.length > 1
      ? [...new Set(citesOf(preferred[0]).filter(bare).map(({ x }) => x.sourceId))].filter((id) =>
          preferred.every((c) => citesOf(c).some((k) => k.x.sourceId === id && bare(k))),
        )
      : [];
  const ownCites = (c: BundleClaim) => citesOf(c).filter((k) => !(bare(k) && shared.includes(k.x.sourceId)));
  // how sure the shared sources are on their own: a fact told only by them says so when it is less sure
  const sharedTiers = shared.map((id) => data.sources.get(id)?.tier);
  const parentRels = data.parentsOf.get(p.id) ?? [];
  const childRels = data.childrenOf.get(p.id) ?? [];
  const partners = data.partnersOf.get(p.id) ?? [];
  // each disagreeing version sits directly under the preferred fact it contests (same kind and
  // subject, nearest in date); a version with nothing to contest goes under Other versions
  const versionsOf = new Map<string, BundleClaim[]>();
  const unmatched: BundleClaim[] = [];
  for (const v of contested) {
    const same = preferred.filter((c) => c.kind === v.kind && c.subject === v.subject);
    if (!same.length) {
      unmatched.push(v);
      continue;
    }
    const gap = (c: BundleClaim) => Math.abs((c.sortKey ?? 0) - (v.sortKey ?? 0));
    const near = same.reduce((a, b) => (gap(b) < gap(a) ? b : a));
    versionsOf.set(near.id, [...(versionsOf.get(near.id) ?? []), v]);
  }
  const stories = p.storyIds.map((id) => data.stories.get(id)!).filter(Boolean);
  const media = p.mediaIds.map((id) => data.media.get(id)!).filter(Boolean);
  const badges = p.tags.filter((t) => data.b.meta.badges[t]);
  const role = (id: string) => (data.people.get(id)?.sex === 'F' ? 'Mother' : data.people.get(id)?.sex === 'M' ? 'Father' : 'Parent');
  const spouseRole = (id: string) => (data.people.get(id)?.sex === 'F' ? 'Wife' : data.people.get(id)?.sex === 'M' ? 'Husband' : 'Spouse');
  const parents = parentRows(parentRels, role);
  const isRoot = p.id === data.b.meta.rootId;
  const name = (id: string) => (
    <button className="namebtn" onClick={() => onSelect(id)}>{data.people.get(id)?.name ?? id}</button>
  );

  return (
    <aside ref={paneRef} className={`pane${expanded ? ' expanded' : ''}${pathShown ? ' tracing' : ''}${titled ? ' titled' : ''}`} aria-label={p.name}>
      {/* the band, handle and close stay at the top however far the panel is scrolled; once the
          name has scrolled up under the band, the band says it (the heading stays the one read out) */}
      <div className="pane-top">
        <EraBand era={era} />
        <p className={`pane-title${p.placeholder ? ' placeholder' : ''}`} aria-hidden="true">{p.name}</p>
        <SheetGrabber expanded={expanded} onExpanded={setExpanded} onClose={onClose} />
      </div>
      <div className="pane-body">
        <header className="pane-head">
          <h2 ref={headRef} tabIndex={-1} className={p.placeholder ? 'placeholder' : ''}>{p.name}</h2>
          {p.otherNames.length > 0 && <div className="aka">Also written {p.otherNames.join(', ')}</div>}
          {(lifeSpan(p) || era) && (
            <div className="life">
              {lifeSpan(p)}
              {era && <span className="era-note">{lifeSpan(p) ? ' · ' : ''}{era.label}</span>}
            </div>
          )}
          {p.relation && p.relation !== 'root' && (
            <div className="relation">
              {p.reach === 'alternate' ? 'Possibly ' : ''}{rootName}'s {p.relation}
              {p.paths > 1 && <span className="relation-note"> · along {p.paths}{'\u00a0'}different lines</span>}
              {p.relationNote && <div className="relation-note">{p.relationNote}</div>}
            </div>
          )}
          {p.living && (
            <div className="living-note">
              Living, so dates show only the year and the birthplace is left out.
              {data.b.meta.audience === 'family' ? ' Only family can see this.' : ''}
            </div>
          )}
          {badges.length > 0 && (
            <div className="badges">
              {badges.map((t) => (
                <span key={t} className="badge">
                  {/* the society's mark, the same shape and colour as on the plate */}
                  <SocietyMark index={societyIndex(data.b.meta.badges, t)} color={data.b.meta.badges[t].color} size={13} />
                  {data.b.meta.badges[t].label}
                </span>
              ))}
            </div>
          )}
        </header>
        {/* after the name, so Tab reaches it first from where focus starts; drawn up in the band */}
        <button className="pane-close close-btn" onClick={onClose} aria-label="Close">
          <CloseIcon />
        </button>
        {/* while a line is drawn, the strip carries its own Hide the line */}
        {(isRoot || p.relation) && !pathShown && (
          <div className="pane-actions">
            <button className={`pbtn${pathShown ? ' on' : ''}`} onClick={() => onShowPath(p.id)} aria-pressed={pathShown}>
              <TraceIcon />
              {pathShown ? 'Hide the line' : isRoot ? 'Follow a line back' : `Trace the line to ${rootName}`}
            </button>
          </div>
        )}
        {pathShown && traceStrip}

        <section>
          <h3>Life</h3>
          {preferred.length === 0 && <p className="muted">No dates or places are recorded for this person yet.</p>}
          {shared.length > 0 && (
            <div className="shared-sources">
              <p className="lede">Every fact below is in {shared.length === 1 ? 'this source' : 'these sources'}:</p>
              <ul className="sources">
                {shared.map((id) => (
                  <Source key={id} cit={{ sourceId: id }} tier={data.sources.get(id)?.tier ?? preferred[0].tier} data={data} onOpenMedia={onOpenMedia} personId={p.id} />
                ))}
              </ul>
            </div>
          )}
          <ol className="facts">
            {preferred.map((c) => (
              <Fact key={c.id} c={c} cites={ownCites(c)} sharedOnly={shared.length > 0} sharedTiers={sharedTiers} data={data} onOpenMedia={onOpenMedia} onSelect={onSelect} personId={p.id} versions={versionsOf.get(c.id)} />
            ))}
          </ol>
        </section>

        {unmatched.length > 0 && (
          <section>
            <h3>Other versions</h3>
            <p className="lede">The sources disagree here. Every version is kept.</p>
            <ol className="facts">
              {unmatched.map((c) => (
                <Fact key={c.id} c={c} cites={citesOfClaim(c)} data={data} onOpenMedia={onOpenMedia} onSelect={onSelect} personId={p.id} disagree />
              ))}
            </ol>
          </section>
        )}

        <section>
          <h3>Family</h3>
          <ul className="family">
            {/* each parent with the evidence for the link; another possible parent sits directly
                under the one it would replace */}
            {parents.map(({ role: r, rels: [main, ...others] }) => (
              <li key={main.id} className={`kin${main.status !== 'preferred' ? ' alt' : ''}`}>
                <div className="fact-line">
                  <span className="role">{main.status === 'preferred' ? r : `${r} (possibly)`}</span>
                  <span className="who">
                    {name(main.a)}
                    {main.status === 'disputed' && ' (disputed)'}
                    {main.qualifier !== 'biological' && <small>{main.qualifier}</small>}
                  </span>
                </div>
                <RelEvidence rel={main} data={data} personId={p.id} onOpenMedia={onOpenMedia} />
                {others.map((o) => (
                  <div key={o.id} className="kin-alt">
                    <p className="kin-alt-what">
                      or possibly: {name(o.a)}
                      {o.status === 'disputed' && ' (disputed)'}
                      {o.qualifier !== 'biological' && <small>{o.qualifier}</small>}
                    </p>
                    <RelEvidence rel={o} data={data} personId={p.id} onOpenMedia={onOpenMedia} />
                  </div>
                ))}
              </li>
            ))}
            {partners.map((r) => {
              // the marriage itself (date, place, sources) is told once, under Life, with the spouse named
              const other = r.a === p.id ? r.b : r.a;
              return (
                <li key={r.id}>
                  <div className="fact-line">
                    <span className="role">{spouseRole(other)}</span>
                    <span className="who">{name(other)}</span>
                  </div>
                </li>
              );
            })}
            {childRels.map((r) => (
              <li key={r.id} className={r.status !== 'preferred' ? 'alt' : ''}>
                <div className="fact-line">
                  <span className="role">{r.status !== 'preferred' ? 'Child (possibly)' : 'Child'}</span>
                  <span className="who">{name(r.b)}</span>
                </div>
              </li>
            ))}
          </ul>
        </section>

        {stories.length > 0 && (
          <section>
            <h3>Stories</h3>
            {stories.map((s) => (
              <article key={s.id} className="story">
                <h4>{s.title}</h4>
                <Markdown text={s.markdown} />
                {s.author && <div className="by">Told by {s.author}</div>}
              </article>
            ))}
          </section>
        )}

        {media.length > 0 && (
          <section>
            <h3>Documents</h3>
            <div className="gallery">
              {media.map((m) => (
                <button key={m.id} className="thumb" onClick={() => onOpenMedia(m.id)}>
                  <img src={m.thumb} alt="" loading="lazy" />
                  <span>{m.title}</span>
                </button>
              ))}
            </div>
          </section>
        )}
      </div>
    </aside>
  );
}

/**
 * Whether the person's name has scrolled up out of sight under the panel's sticky band, so the
 * band should say it. The band's own furniture is left clear: what the stage sets on the band's
 * left (the key to the lines, a highlight's chip) and the close on its right are measured into
 * --title-l and --title-r on the panel, which place the name between them.
 */
function useBandTitle(paneRef: RefObject<HTMLElement | null>, headRef: RefObject<HTMLElement | null>, personId: string) {
  const [titled, setTitled] = useState(false);
  const measure = useRef(() => {});
  const reobserve = useRef(() => {});
  useEffect(() => {
    const pane = paneRef.current;
    const head = headRef.current;
    const top = pane?.querySelector<HTMLElement>('.pane-top');
    if (!pane || !head || !top || typeof IntersectionObserver === 'undefined') return;
    let io: IntersectionObserver | undefined;
    let bandH = -1;
    const watch = () => {
      const h = top.offsetHeight;
      if (h === bandH) return;
      bandH = h;
      io?.disconnect();
      // the panel less its band: the name counts as gone once all of it is under the band
      io = new IntersectionObserver(
        ([e]) => setTitled(!e.isIntersecting && e.boundingClientRect.top < (e.rootBounds?.top ?? 0)),
        { root: pane, rootMargin: `-${h}px 0px 0px 0px` },
      );
      io.observe(head);
    };
    // observing again makes the observer report the name's current state afresh
    reobserve.current = () => {
      io?.unobserve(head);
      io?.observe(head);
    };
    const room = () => {
      const band = top.getBoundingClientRect();
      if (!band.width) return;
      let left = 0;
      for (const el of pane.parentElement?.children ?? []) {
        if (el === pane || el.matches('.pane, .scene')) continue;
        const r = el.getBoundingClientRect();
        // anything else on the stage that sits over the band's left half
        if (r.width && r.left < band.left + band.width / 2 && r.right > band.left) left = Math.max(left, r.right - band.left);
      }
      const close = pane.querySelector('.pane-close')?.getBoundingClientRect();
      pane.style.setProperty('--title-l', left ? `${Math.ceil(left + 14)}px` : '');
      pane.style.setProperty('--title-r', close?.width ? `${Math.ceil(band.right - close.left + 10)}px` : '');
    };
    measure.current = room;
    const onResize = () => {
      watch();
      room();
    };
    // the stage's band furniture comes and goes (a highlight turned on, How to read closed) and
    // may change its width (a shorter label while the name shows)
    const ro = typeof ResizeObserver === 'undefined' ? undefined : new ResizeObserver(room);
    const furniture = () => {
      ro?.disconnect();
      for (const el of pane.parentElement?.children ?? []) if (el !== pane && !el.matches('.pane, .scene')) ro?.observe(el);
      room();
    };
    watch();
    furniture();
    const mo = new MutationObserver(furniture);
    if (pane.parentElement) mo.observe(pane.parentElement, { childList: true });
    window.addEventListener('resize', onResize);
    return () => {
      io?.disconnect();
      ro?.disconnect();
      mo.disconnect();
      window.removeEventListener('resize', onResize);
    };
  }, [paneRef, headRef]);
  // a new person starts at the top, name in view; the panel may reset its scroll and come back
  // down within one frame (a step along a traced line), which the observer would never see as a
  // change, so it is asked to report afresh
  useEffect(() => {
    setTitled(false);
    reobserve.current();
  }, [personId]);
  // measure again as the name appears: the furniture may have moved since
  useEffect(() => {
    if (titled) measure.current();
  }, [titled]);
  return titled;
}

/** The head of the panel: a plain sample of the person's layer of stone. */
function EraBand({ era }: { era?: PaneEra }) {
  return (
    <div className="pane-band" style={{ background: era ? `var(--stratum-${era.stratum})` : undefined }}>
      <svg aria-hidden="true" preserveAspectRatio="none" viewBox="0 0 440 84">
        <path d="M0,18 C120,14 260,24 440,17" stroke="#fff" strokeOpacity=".06" fill="none" />
        <path d="M0,47 C160,52 300,41 440,48" stroke="#fff" strokeOpacity=".045" fill="none" />
        <path d="M60,70 C200,67 330,74 440,69" stroke="#fff" strokeOpacity=".05" fill="none" />
        <rect width="440" height="84" fill="url(#face-grad)" />
        <line x1="0" x2="440" y1="83.5" y2="83.5" stroke="#000" strokeOpacity=".35" />
      </svg>
    </div>
  );
}

/** A source as one claim cites it, with how sure that claim is. */
interface Cite {
  x: BundleCitation;
  tier: Tier;
}
const citesOfClaim = (c: BundleClaim): Cite[] => c.citations.map((x) => ({ x, tier: c.tier }));

function byDate(a: BundleClaim, b: BundleClaim) {
  return (a.sortKey ?? 99999) - (b.sortKey ?? 99999);
}

/** One row per parent: the preferred parent first, then any other possible parent for the same
 *  place (same role, and the same kind of parent where there is one). A possible parent with no
 *  preferred one to stand beside gets a row of its own. */
function parentRows(rels: BundleRelationship[], role: (id: string) => string) {
  const rows: Array<{ role: string; rels: BundleRelationship[] }> = [];
  for (const r of rels.filter((x) => x.status === 'preferred')) rows.push({ role: role(r.a), rels: [r] });
  for (const r of rels.filter((x) => x.status !== 'preferred')) {
    const same = rows.filter((row) => row.role === role(r.a));
    const row = same.find((x) => x.rels[0].qualifier === r.qualifier) ?? same[0];
    if (row) row.rels.push(r);
    else rows.push({ role: role(r.a), rels: [r] });
  }
  return rows;
}

/** Why a parent is a parent: each source for the link, surest first, with how sure the claim is
 *  (the same tier the line on the stone is drawn in). */
function RelEvidence({ rel, data, personId, onOpenMedia }: { rel: BundleRelationship; data: Indexed; personId: string; onOpenMedia: (id: string, region?: string) => void }) {
  const claims = rel.claimIds
    .map((id) => data.claims.get(id))
    .filter((c): c is BundleClaim => !!c)
    .sort((a, b) => TIER_RANK[a.tier] - TIER_RANK[b.tier]);
  const cites = claims.flatMap((c) => c.citations.map((x) => ({ c, x })));
  const notes = claims.flatMap((c) => [c.qualifierNote, c.note]).filter(Boolean);
  return (
    <>
      {notes.length > 0 && <div className="fact-note">{notes.join(' ')}</div>}
      <ul className="sources">
        {cites.map(({ c, x }, i) => (
          <Source key={i} cit={x} tier={c.tier} data={data} onOpenMedia={onOpenMedia} personId={personId} />
        ))}
        {!cites.length && <NoSource tier={rel.tier} />}
      </ul>
    </>
  );
}

function TierLine() {
  return (
    <svg width="22" height="8" aria-hidden="true">
      <line x1="1" x2="21" y1="4" y2="4" />
    </svg>
  );
}

/** How sure a source is: the line it would draw on the stone, and the word. */
function TierTag({ tier }: { tier: Tier }) {
  return (
    <span className={`how tier-${tier}`} title={`${TIER_HELP[tier]}.`}>
      <TierLine />
      {TIER_LABEL[tier]}
    </span>
  );
}

function NoSource({ tier }: { tier: Tier }) {
  return (
    <li className="source no-source">
      <TierTag tier={tier} />
      <span className="uncited">No source recorded</span>
    </li>
  );
}

/** How a disagreeing version is introduced, by how sure its evidence is; tradition and legend
 *  keep their tier words, as the key, the plates and the tags under each fact say them. */
const SAYS: Record<Tier, string> = {
  documented: 'Another record says',
  published: 'A published account says',
  compiled: 'A family tree says',
  tradition: 'Family tradition says',
  legend: 'A legend says',
};

/** The fact in words; a value that opens with its own label ("Arrived · Arrived on the brig…")
 *  drops the repeated word ("Arrived · 1714, Port…, on the brig…"). */
function factText(c: BundleClaim, label: string): string {
  const lead = new RegExp(`^${label.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s+(?=\\S)`, 'i');
  const value = c.value?.replace(lead, '');
  return [c.dateText, c.place, value].filter(Boolean).join(', ');
}

function Fact({ c, cites, sharedOnly, sharedTiers = [], data, onOpenMedia, onSelect, personId, versions = [], disagree }: {
  c: BundleClaim;
  /** the sources to list under this fact, each with how sure its claim is */
  cites: Cite[];
  /** a source shared by every fact is already named above the list */
  sharedOnly?: boolean;
  /** how sure those shared sources are on their own */
  sharedTiers?: Array<Tier | undefined>;
  data: Indexed;
  personId: string;
  onOpenMedia: (id: string, region?: string) => void;
  onSelect: (id: string) => void;
  versions?: BundleClaim[];
  disagree?: boolean;
}) {
  let label = KIND_LABEL[c.kind] ?? c.kind;
  // a marriage names the spouse, so it is told in one place
  const rel = data.rels.get(c.subject);
  const spouse = rel?.type === 'partner' ? (rel.a === personId ? rel.b : rel.a) : undefined;
  if (rel?.type === 'partner') label = 'Married';
  const what = factText(c, label);
  return (
    <li className={`fact${disagree ? ' disagree' : ''}`}>
      <div className="fact-line">
        <span className="fact-kind">{label}</span>
        <span className="fact-what">
          {spouse && data.people.get(spouse) && (
            <>
              <button className="namebtn" onClick={() => onSelect(spouse)}>{data.people.get(spouse)!.name}</button>
              {what ? ', ' : ''}
            </>
          )}
          {what || (spouse ? '' : 'Recorded, with no date or place')}
        </span>
      </div>
      {(c.note || c.qualifierNote) && <div className="fact-note">{[c.qualifierNote, c.note].filter(Boolean).join(' ')}</div>}
      {(cites.length > 0 || !sharedOnly) && (
        <ul className="sources">
          {cites.map(({ x, tier }, i) => (
            <Source key={i} cit={x} tier={tier} data={data} onOpenMedia={onOpenMedia} personId={personId} />
          ))}
          {!cites.length && <NoSource tier={c.tier} />}
        </ul>
      )}
      {/* told only by the source above, but held less sure (or surer) than that source on its own */}
      {!cites.length && sharedOnly && !sharedTiers.includes(c.tier) && (
        <ul className="sources">
          <li className="source no-source">
            <TierTag tier={c.tier} />
            <span className="uncited">From the source above</span>
          </li>
        </ul>
      )}
      {versions.length > 0 && (
        <div className="versions">
          <p className="versions-lede">
            <DisagreeIcon size={18} />
            The sources disagree here. Every version is kept.
          </p>
          {versions.map((v) => (
            <div key={v.id} className="version">
              <p className="version-what">
                {SAYS[v.tier]} {factText(v, label) || 'something different'}
                {v.status === 'disputed' ? ' (disputed)' : ''}
              </p>
              {(v.note || v.qualifierNote) && <div className="fact-note">{[v.qualifierNote, v.note].filter(Boolean).join(' ')}</div>}
              <ul className="sources">
                {v.citations.map((x, i) => (
                  <Source key={i} cit={x} tier={v.tier} data={data} onOpenMedia={onOpenMedia} personId={personId} />
                ))}
                {!v.citations.length && <NoSource tier={v.tier} />}
              </ul>
            </div>
          ))}
        </div>
      )}
    </li>
  );
}

/** One source under a fact, in plain words; tap it (the whole row, how sure and all) for the
 *  reference, quote and page. */
function Source({ cit, tier, data, onOpenMedia, personId }: {
  cit: BundleCitation;
  /** how sure the claim is, which the stone draws (a parent link drawn as legend stays
   *  "Legend" though the family file that tells it is "Compiled"); the source's own tier is
   *  said in its details when it differs */
  tier: Tier;
  data: Indexed;
  onOpenMedia: (id: string, region?: string) => void;
  personId?: string;
}) {
  const [open, setOpen] = useState(false);
  const s = data.sources.get(cit.sourceId);
  // the cited page opens held on the cited line; other pages of the source are offered when
  // a line on them names this person, and open there
  const person = personId ? data.people.get(personId) : undefined;
  const cited = cit.mediaId ? data.media.get(cit.mediaId) : undefined;
  const pageHits = cited
    ? [{ m: cited, region: citedRegion(cited, cit, person) }]
    : (s?.media ?? [])
        .map((id) => data.media.get(id)!)
        .filter(Boolean)
        .map((m) => ({ m, region: citedRegion(m, cit, person) }))
        .filter((h) => h.region);
  const t = tier;
  const own = s?.tier;
  const detail = [s?.author, s?.year, s?.repository].filter(Boolean).join(' · ');
  return (
    <li className="source">
      <button className="source-btn" onClick={() => setOpen(!open)} aria-expanded={open}>
        <TierTag tier={t} />
        <span className="s-text">
          <span className="s-title">{s?.title ?? cit.sourceId}</span>
          {cit.locator ? <span className="s-loc">, {cit.locator}</span> : null}
        </span>
      </button>
      {open && (
        <div className="source-detail">
          <strong>{TIER_LABEL[t]}.</strong>
          <span className="muted">{TIER_HELP[t]}.</span>
          {own && own !== t && (
            <span className="muted">
              The source on its own: {TIER_LABEL[own]}, {TIER_HELP[own].charAt(0).toLowerCase() + TIER_HELP[own].slice(1)}.
            </span>
          )}
          {detail && <span>{detail}</span>}
          {cit.quote && <q>{cit.quote}</q>}
          {cit.note && <span className="muted">{cit.note}</span>}
          {s?.notes && <span className="muted">{s.notes}</span>}
          {pageHits.map((h) => (
            <button key={h.m.id} className="linkbtn" onClick={() => onOpenMedia(h.m.id, h.region)}>
              <PageIcon size={18} /> See the document: {h.m.title}
            </button>
          ))}
        </div>
      )}
    </li>
  );
}

/** Minimal, safe markdown: paragraphs, **bold**, *italic*. Text only, never HTML. */
export function Markdown({ text }: { text: string }) {
  const paras = text.split(/\n{2,}/);
  return (
    <>
      {paras.map((para, i) => (
        <p key={i}>{inline(para.replace(/\n/g, ' '))}</p>
      ))}
    </>
  );
}

function inline(s: string) {
  const parts: Array<string | ReactElement> = [];
  const re = /(\*\*[^*]+\*\*|\*[^*]+\*)/g;
  let last = 0;
  let m: RegExpExecArray | null;
  let k = 0;
  while ((m = re.exec(s))) {
    if (m.index > last) parts.push(s.slice(last, m.index));
    const t = m[0];
    parts.push(t.startsWith('**') ? <strong key={k++}>{t.slice(2, -2)}</strong> : <em key={k++}>{t.slice(1, -1)}</em>);
    last = m.index + t.length;
  }
  if (last < s.length) parts.push(s.slice(last));
  return parts;
}
