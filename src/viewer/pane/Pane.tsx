import { type ReactElement, useState } from 'react';
import type { BundleClaim, BundleCitation, BundlePerson } from '../../schema/bundle';
import { type Indexed, KIND_LABEL, lifeSpan, TIER_HELP, TIER_LABEL } from '../lib/data';

interface Props {
  data: Indexed;
  person: BundlePerson;
  rootName: string;
  onClose: () => void;
  onSelect: (id: string) => void;
  onShowPath: (id: string) => void;
  onOpenMedia: (id: string, regionLabel?: string) => void;
}

export function Pane({ data, person: p, rootName, onClose, onSelect, onShowPath, onOpenMedia }: Props) {
  const [expanded, setExpanded] = useState(false);
  const claims = p.claimIds
    .map((id) => data.claims.get(id)!)
    .filter(Boolean)
    .filter((c) => c.kind !== 'parentage');
  const preferred = claims.filter((c) => c.status === 'preferred').sort(byDate);
  const contested = claims.filter((c) => c.status !== 'preferred' && (c.conflicting || c.status === 'disputed')).sort(byDate);
  // alternates that agree with the preferred claim just add their citations to it
  const agreeing = claims.filter((c) => c.status !== 'preferred' && !c.conflicting && c.status !== 'disputed');
  const corroboration = (c: BundleClaim) => agreeing.filter((a) => a.kind === c.kind).flatMap((a) => a.citations);
  const parentRels = data.parentsOf.get(p.id) ?? [];
  const childRels = data.childrenOf.get(p.id) ?? [];
  const partners = data.partnersOf.get(p.id) ?? [];
  const stories = p.storyIds.map((id) => data.stories.get(id)!).filter(Boolean);
  const media = p.mediaIds.map((id) => data.media.get(id)!).filter(Boolean);
  const badges = p.tags.filter((t) => data.b.meta.badges[t]);

  return (
    <aside className={`pane${expanded ? ' expanded' : ''}`} aria-label={`Details for ${p.name}`}>
      <button className="sheet-grabber" onClick={() => setExpanded(!expanded)} aria-label={expanded ? 'Shrink panel' : 'Expand panel'} />
      <button className="pane-close" onClick={onClose} aria-label="Close">×</button>
      <header className="pane-head">
        <div className={`tier-chip tier-${p.tier}`} title={TIER_HELP[p.tier]}>{TIER_LABEL[p.tier]}</div>
        <h2 className={p.placeholder ? 'placeholder' : ''}>{p.name}</h2>
        {p.otherNames.length > 0 && <div className="aka">also recorded as {p.otherNames.join(' · ')}</div>}
        <div className="life">{lifeSpan(p)}</div>
        {p.living && <div className="living-note">Living · shown to family only, with years but no full dates</div>}
        {p.relation && p.relation !== 'root' && (
          <div className="relation">
            {rootName}'s {p.relation}
            {p.paths > 1 && <span className="multi"> · reached by {p.paths} lines</span>}
            {p.relationNote && <div className="relation-note">{p.relationNote}</div>}
          </div>
        )}
        {badges.length > 0 && (
          <div className="badges">
            {badges.map((t) => (
              <span key={t} className="badge" style={{ background: data.b.meta.badges[t].color }}>{data.b.meta.badges[t].label}</span>
            ))}
          </div>
        )}
        <div className="pane-actions">
          {p.relation !== 'root' && <button onClick={() => onShowPath(p.id)}>Show path to {rootName}</button>}
        </div>
      </header>

      <section>
        <h3>Life, with evidence</h3>
        {preferred.length === 0 && <p className="muted">No dated facts recorded yet.</p>}
        <ol className="timeline">
          {preferred.map((c) => (
            <ClaimRow key={c.id} c={c} data={data} onOpenMedia={onOpenMedia} personId={p.id} also={corroboration(c)} />
          ))}
        </ol>
      </section>

      {(contested.length > 0 || parentRels.some((r) => r.status !== 'preferred')) && (
        <section className="conflicts">
          <h3>Other versions</h3>
          <p className="muted">Kept on purpose: sources disagree.</p>
          <ol className="timeline">
            {contested.map((c) => (
              <ClaimRow key={c.id} c={c} data={data} onOpenMedia={onOpenMedia} personId={p.id} />
            ))}
          </ol>
          {parentRels
            .filter((r) => r.status !== 'preferred')
            .map((r) => (
              <div key={r.id} className="alt-parent">
                Alternate {data.people.get(r.a)?.sex === 'F' ? 'mother' : 'father'}:{' '}
                <a onClick={() => onSelect(r.a)}>{data.people.get(r.a)?.name}</a>{' '}
                <span className={`tier-chip small tier-${r.tier}`}>{TIER_LABEL[r.tier]}</span>
              </div>
            ))}
        </section>
      )}

      <section>
        <h3>Family</h3>
        <ul className="family">
          {parentRels.map((r) => (
            <li key={r.id} className={r.status !== 'preferred' ? 'alt' : ''}>
              <span className="role">{data.people.get(r.a)?.sex === 'F' ? 'Mother' : data.people.get(r.a)?.sex === 'M' ? 'Father' : 'Parent'}{r.status !== 'preferred' ? ` · ${r.status}` : ''}{r.qualifier !== 'biological' ? ` · ${r.qualifier}` : ''}</span>
              <a onClick={() => onSelect(r.a)}>{data.people.get(r.a)?.name}</a>
              <ParentageCites rel={r.id} data={data} />
            </li>
          ))}
          {partners.map((r) => {
            const other = r.a === p.id ? r.b : r.a;
            const m = r.claimIds.map((id) => data.claims.get(id)).find((c) => c?.kind === 'marriage' && c.status === 'preferred');
            return (
              <li key={r.id}>
                <span className="role">Spouse</span>
                <a onClick={() => onSelect(other)}>{data.people.get(other)?.name}</a>
                {m && <span className="muted"> · m. {[m.dateText, m.place].filter(Boolean).join(', ')}</span>}
              </li>
            );
          })}
          {childRels.map((r) => (
            <li key={r.id} className={r.status !== 'preferred' ? 'alt' : ''}>
              <span className="role">Child</span>
              <a onClick={() => onSelect(r.b)}>{data.people.get(r.b)?.name}</a>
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
              {s.author && <div className="muted">— {s.author}</div>}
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
                <img src={m.thumb} alt={m.title} loading="lazy" />
                <span>{m.title}</span>
              </button>
            ))}
          </div>
        </section>
      )}
    </aside>
  );
}

function byDate(a: BundleClaim, b: BundleClaim) {
  return (a.sortKey ?? 99999) - (b.sortKey ?? 99999);
}

function ParentageCites({ rel, data }: { rel: string; data: Indexed }) {
  const r = data.rels.get(rel);
  if (!r) return null;
  const cites = r.claimIds.flatMap((id) => data.claims.get(id)?.citations ?? []);
  if (!cites.length) return null;
  return <span className="muted"> · {cites.length} citation{cites.length > 1 ? 's' : ''}</span>;
}

function ClaimRow({ c, data, onOpenMedia, personId, also = [] }: { c: BundleClaim; data: Indexed; personId: string; onOpenMedia: (id: string, region?: string) => void; also?: BundleCitation[] }) {
  const what = [c.dateText, c.place, c.value].filter(Boolean).join(' · ');
  let label = KIND_LABEL[c.kind] ?? c.kind;
  const rel = data.rels.get(c.subject);
  if (rel?.type === 'partner') label = 'Married';
  return (
    <li className={`claim tier-${c.tier} status-${c.status}`}>
      <div className="claim-line">
        <span className="claim-kind">{label}</span>
        <span className="claim-what">{what || '—'}</span>
        <span className={`tier-chip small tier-${c.tier}`} title={TIER_HELP[c.tier]}>{TIER_LABEL[c.tier]}</span>
      </div>
      {(c.note || c.qualifierNote) && <div className="claim-note">{[c.qualifierNote, c.note].filter(Boolean).join(' ')}</div>}
      <div className="cites">
        {c.citations.map((x, i) => (
          <CitationChip key={i} cit={x} data={data} onOpenMedia={onOpenMedia} personId={personId} />
        ))}
        {!c.citations.length && <span className="uncited">no citation</span>}
        {also.length > 0 && <span className="also">also agrees:</span>}
        {also.map((x, i) => (
          <CitationChip key={`a${i}`} cit={x} data={data} onOpenMedia={onOpenMedia} personId={personId} />
        ))}
      </div>
    </li>
  );
}

function CitationChip({ cit, data, onOpenMedia, personId }: { cit: BundleCitation; data: Indexed; onOpenMedia: (id: string, region?: string) => void; personId?: string }) {
  const [open, setOpen] = useState(false);
  const s = data.sources.get(cit.sourceId);
  // pages that reproduce this source, opened at the row that names this person
  const person = personId ? data.people.get(personId) : undefined;
  const pages = (s?.media ?? []).map((id) => data.media.get(id)!).filter(Boolean);
  const match = (title: string) => {
    const t = title.toLowerCase();
    return !!person && (t.includes(person.name.toLowerCase()) || [person.given, person.surname].every((w) => w && t.includes(w.toLowerCase())));
  };
  const pageHits = pages
    .map((m) => ({ m, region: m.regions.find((r) => match(r.label) && !/married/i.test(r.label)) ?? m.regions.find((r) => match(r.label)) }))
    .filter((h) => h.region);
  const short = s?.abbreviation ?? s?.title ?? cit.sourceId;
  return (
    <span className={`cite${open ? ' open' : ''}`}>
      <button className={`cite-chip tier-${s?.tier ?? 'compiled'}`} onClick={() => setOpen(!open)} aria-expanded={open}>
        {short.length > 34 ? `${short.slice(0, 33)}…` : short}
        {cit.locator ? <span className="loc"> {cit.locator}</span> : null}
      </button>
      {open && (
        <span className="cite-detail">
          <strong>{s?.title}</strong>
          {s?.author && <> · {s.author}</>}
          {s?.year && <> · {s.year}</>}
          {s?.repository && <span className="muted"> · {s.repository}</span>}
          {cit.locator && <span className="loc-line">Locator: {cit.locator}</span>}
          {cit.quote && <q>{cit.quote}</q>}
          {cit.note && <span className="muted">{cit.note}</span>}
          {s?.notes && <span className="muted">{s.notes}</span>}
          {cit.mediaId && data.media.get(cit.mediaId) && (
            <button className="linkish" onClick={() => onOpenMedia(cit.mediaId!)}>View document: {data.media.get(cit.mediaId)!.title}</button>
          )}
          {!cit.mediaId &&
            pageHits.map((h) => (
              <button key={h.m.id} className="linkish" onClick={() => onOpenMedia(h.m.id, h.region!.label)}>
                View the page: {h.m.title}
              </button>
            ))}
        </span>
      )}
    </span>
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
