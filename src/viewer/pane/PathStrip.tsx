import { type CSSProperties, useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { Indexed } from '../lib/data';
import { CloseIcon } from '../lib/icons';
import { bloodWord } from '../lib/kin';

/** Arrows in the house icon family: 24px grid, 1.75 stroke, round joins. */
function Arrow({ dir }: { dir: 'up' | 'down' }) {
  return (
    <svg className="icon" width={20} height={20} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.75} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={dir === 'up' ? 'M12 19V5M6 11l6-6 6 6' : 'M12 5v14M6 13l6 6 6-6'} />
    </svg>
  );
}

function Chevron({ dir }: { dir: 'left' | 'right' }) {
  return (
    <svg className="icon" width={14} height={14} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={dir === 'left' ? 'M15 5l-7 7 7 7' : 'M9 5l7 7-7 7'} />
    </svg>
  );
}

interface Props {
  data: Indexed;
  /** the line as App keeps it: its far end first, the person it was followed back from last */
  path: string[];
  currentId: string;
  reducedMotion: boolean;
  onSelect: (id: string) => void;
  /** carry the line on one generation, past its far end, to this parent, and open them */
  onExtend: (id: string) => void;
  /** put the line away; the person stays open */
  onHide: () => void;
}

/** room the count of hidden names takes at either end of the row */
const COUNT_W = 66;

/**
 * Where you are on a traced line, and a way to walk it: one generation up or
 * further back, or straight to any name along it. Each step opens that person;
 * the line stays drawn and the camera follows. At the far end the line can be
 * carried on to that person's father or mother.
 */
export function PathStrip({ data, path, currentId, reducedMotion, onSelect, onExtend, onHide }: Props) {
  const listRef = useRef<HTMLOListElement>(null);
  const navRef = useRef<HTMLElement>(null);
  const upRef = useRef<HTMLButtonElement>(null);
  // who was open when a step was pressed in the strip: if the button it was pressed
  // on is gone once the step lands (the far end has no parents to offer), focus stays
  // in the strip
  const stepped = useRef<string | null>(null);
  // how many names are scrolled out of sight at each end of the row, where the names
  // wholly in sight start and end (px from the row's left edge), and which they are
  const [hidden, setHidden] = useState({ before: 0, after: 0, from: 0, to: 0, first: 0, last: Infinity });
  /** a count just pressed (which end, and until when): if it goes once the row has
   *  moved, focus goes to the name now at that end rather than to the page */
  const paged = useRef<{ dir: number; until: number } | null>(null);
  // read top-down, as the tree is drawn: the person it starts from, then each generation back
  const line = [...path].reverse();
  const at = line.indexOf(currentId);
  const n = line.length;

  // a given name says who it is; a year tells apart two of the same name on one line
  const given = (id: string) => {
    const p = data.people.get(id);
    return p?.given || p?.name || id;
  };
  const label = (id: string) => {
    const g = given(id);
    const year = data.people.get(id)?.birth?.year;
    return year && line.some((o) => o !== id && given(o) === g) ? `${g} (${year})` : g;
  };

  /** count the names not wholly in sight at either end of the row, where a count takes
   *  COUNT_W; everything outside the names that are wholly in sight fades away */
  const measure = () => {
    const ol = listRef.current;
    const names = ol ? [...ol.querySelectorAll<HTMLElement>('.ts-name')].map((b) => [b.offsetLeft, b.offsetLeft + b.offsetWidth]) : [];
    const l = ol?.scrollLeft ?? 0;
    const w = ol?.clientWidth ?? 0;
    const cut = (gl: number, gr: number) => {
      // (offsets are whole pixels, so allow two for rounding)
      const inSight = names.filter(([a, b]) => a >= l + gl - 2 && b <= l + w - gr + 2);
      return { inSight, before: names.filter(([a]) => a < l + gl - 2).length, after: names.filter(([, b]) => b > l + w - gr + 2).length };
    };
    // first as the row sits, then with room for a count at each end that needs one
    let k = cut(0, 0);
    if (k.before || k.after) k = cut(k.before ? COUNT_W : 0, k.after ? COUNT_W : 0);
    const from = k.before && k.inSight.length ? k.inSight[0][0] - l : 0;
    const to = k.after && k.inSight.length ? k.inSight[k.inSight.length - 1][1] - l : w;
    const first = k.before && k.inSight.length ? names.indexOf(k.inSight[0]) : 0;
    const last = k.after && k.inSight.length ? names.indexOf(k.inSight[k.inSight.length - 1]) : Infinity;
    const next = { before: k.before, after: k.after, from: Math.round(from), to: Math.round(to), first, last };
    setHidden((h) =>
      h.before === next.before && h.after === next.after && h.from === next.from && h.to === next.to && h.first === next.first && h.last === next.last ? h : next,
    );
  };

  /** a count's press: about a page of names along, so the name cut at that end comes
   *  whole into sight, just clear of the count at the other end */
  const page = (dir: -1 | 1) => {
    const ol = listRef.current;
    if (!ol) return;
    const names = [...ol.querySelectorAll<HTMLElement>('.ts-name')];
    const w = ol.clientWidth;
    const max = ol.scrollWidth - w;
    const l = ol.scrollLeft;
    let left: number;
    if (dir > 0) {
      const cut = names.find((b) => b.offsetLeft + b.offsetWidth > l + w - COUNT_W + 2);
      left = cut ? cut.offsetLeft - COUNT_W : max;
    } else {
      const cut = [...names].reverse().find((b) => b.offsetLeft < l + COUNT_W - 2);
      left = cut ? cut.offsetLeft + cut.offsetWidth - (w - COUNT_W) : 0;
    }
    paged.current = { dir, until: performance.now() + 1200 };
    ol.scrollTo({ left: Math.min(max, Math.max(0, left)), behavior: reducedMotion ? 'auto' : 'smooth' });
  };
  // the count pressed has gone (the row reached its end): focus the name at that end
  useLayoutEffect(() => {
    const p = paged.current;
    if (!p) return;
    if (performance.now() > p.until) {
      paged.current = null;
      return;
    }
    const f = document.activeElement;
    if (f && f !== document.body && f.isConnected) return;
    paged.current = null;
    const names = listRef.current?.querySelectorAll<HTMLElement>('.ts-name');
    if (names?.length) names[p.dir > 0 ? Math.min(hidden.last, names.length - 1) : hidden.first]?.focus({ preventScroll: true });
  }, [hidden]);

  // keep the current name near the middle of the row as the reader walks, with the
  // first name in sight starting whole, just clear of the count (the counts follow
  // the scroll as it goes)
  useLayoutEffect(() => {
    const ol = listRef.current;
    const cur = ol?.querySelector<HTMLElement>('[aria-current]');
    if (!ol || !cur) return;
    const w = ol.clientWidth;
    const max = ol.scrollWidth - w;
    const ideal = cur.offsetLeft - (w - cur.offsetWidth) / 2;
    const fits = (x: number) => cur.offsetLeft >= x + (x > 0 ? COUNT_W : 0) && cur.offsetLeft + cur.offsetWidth <= x + w - (x < max ? COUNT_W : 0);
    let left = Math.min(max, Math.max(0, ideal));
    let best = Infinity;
    for (const b of ol.querySelectorAll<HTMLElement>('.ts-name')) {
      const x = Math.min(max, Math.max(0, b.offsetLeft - COUNT_W));
      if (fits(x) && Math.abs(x - ideal) < best) {
        best = Math.abs(x - ideal);
        left = x;
      }
    }
    ol.scrollTo({ left, behavior: reducedMotion ? 'auto' : 'smooth' });
    measure();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentId, n, reducedMotion]);

  // and recount whenever the row changes width (the panel opens, the window turns)
  const hasRow = n > 1;
  useEffect(() => {
    const ol = listRef.current;
    if (!ol || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(() => measure());
    ro.observe(ol);
    return () => ro.disconnect();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hasRow]);

  // a step that took away the button it was pressed on (the far end, with no parents
  // to offer) leaves focus on the step up rather than dropping it to the page
  useLayoutEffect(() => {
    if (!stepped.current || stepped.current === currentId) return;
    stepped.current = null;
    const f = document.activeElement;
    if (!f || f === document.body || !f.isConnected) upRef.current?.focus({ preventScroll: true });
  }, [currentId]);

  // On a narrow screen the sheet drops to a low peek while a line is traced (and a
  // short screen's side panel is low too), and the panel starts each person at its
  // top: bring the strip up into sight so the steps stay under the reader's thumb,
  // clear of the panel's sticky top (its band, handle and close: the strip's
  // scroll-margin-top). The person's name above is never left cut by the band: it
  // stays whole beneath it, or goes wholly up behind it (where the band shows it).
  // Runs after the panel's own scroll reset (a frame later), and again once the
  // sheet has finished dropping.
  useEffect(() => {
    const show = () => {
      const nav = navRef.current;
      const pane = nav?.closest<HTMLElement>('.pane');
      if (!nav || !pane) return;
      const sticky = parseFloat(getComputedStyle(nav).scrollMarginTop) || 0;
      const p = pane.getBoundingClientRect();
      const r = nav.getBoundingClientRect();
      const band = p.top + sticky;
      let by = Math.max(0, Math.min(r.bottom + 12 - p.bottom, r.top - band - 8));
      const h = pane.querySelector('.pane-head h2')?.getBoundingClientRect();
      if (h && h.top - by < band && h.bottom - by > band) {
        // the least scroll that keeps the name whole, if the strip still fits; else
        // just far enough that the name is wholly behind the band
        const keep = h.top - band;
        by = keep >= 0 && r.bottom - keep + 12 <= p.bottom ? keep : Math.ceil(h.bottom - band) + 1;
      }
      if (by) pane.scrollTop += by;
    };
    // two frames on, so the panel's reset to its top has been seen (by what watches
    // whether the name is in sight) before the strip is brought up
    let raf = requestAnimationFrame(() => {
      raf = requestAnimationFrame(show);
    });
    const t = window.setTimeout(show, 380);
    // (and whenever the sheet ends a change of height, however late it started)
    const pane = navRef.current?.closest<HTMLElement>('.pane');
    const ended = (e: TransitionEvent) => {
      if (e.target === pane && e.propertyName === 'height') show();
    };
    pane?.addEventListener('transitionend', ended);
    return () => {
      cancelAnimationFrame(raf);
      window.clearTimeout(t);
      pane?.removeEventListener('transitionend', ended);
    };
  }, [currentId]);

  if (at < 0 || n < 1) return null;
  const up = at > 0 ? line[at - 1] : undefined;
  const back = at < n - 1 ? line[at + 1] : undefined;
  const oldest = line[n - 1];
  // at the far end, the next generation: the recorded parents, father first
  const sex = (id: string) => data.people.get(id)?.sex;
  const sexRank = (id: string) => (sex(id) === 'M' ? 0 : sex(id) === 'F' ? 1 : 2);
  const parents = back
    ? []
    : (data.parentsOf.get(oldest) ?? [])
        .filter((r) => r.status === 'preferred' && data.people.has(r.a) && !path.includes(r.a))
        .sort((x, y) => sexRank(x.a) - sexRank(y.a));
  const others = !back && !parents.length && (data.parentsOf.get(oldest) ?? []).some((r) => r.status !== 'preferred');
  const role = (id: string) => (sex(id) === 'M' ? 'Father' : sex(id) === 'F' ? 'Mother' : 'Parent');
  // a parent who shares the far end's surname goes by their given name, to keep the steps short
  const parentName = (id: string) => {
    const p = data.people.get(id)!;
    return p.given && p.surname && p.surname === data.people.get(oldest)?.surname ? p.given : p.name;
  };
  // the strip goes with the line: focus moves to the panel's own Trace button (or its name)
  const hide = () => {
    const pane = navRef.current?.closest<HTMLElement>('.pane');
    onHide();
    requestAnimationFrame(() => {
      const f = document.activeElement;
      if (f && f !== document.body && f.isConnected) return;
      (pane?.querySelector<HTMLElement>('button[aria-pressed]') ?? pane?.querySelector<HTMLElement>('h2'))?.focus({ preventScroll: true });
    });
  };
  const step = (fn: () => void) => () => {
    stepped.current = currentId;
    fn();
  };
  // counted from the person the line starts from
  const start = line[0];
  const generationsBack = `${at} generation${at === 1 ? '' : 's'} back from ${label(start)}`;
  const cur = data.people.get(currentId);
  // a step along another possible parent's link is never stated as certain
  const unsure = line.slice(1, at + 1).some((id, k) => (data.parentsOf.get(line[k]) ?? []).find((r) => r.a === id)?.status !== 'preferred');
  /** what a screen reader hears at each step: who, how related, and how far back */
  const heard = !cur || n < 2
    ? ''
    : at === 0
      ? `${cur.name}, where the line starts`
      : `${cur.name}, ${unsure ? 'possibly ' : ''}${given(start)}'s ${bloodWord(at, 0, cur.sex)}, ${at} generation${at === 1 ? '' : 's'} back`;

  return (
    <nav
      ref={navRef}
      className="trace-strip"
      aria-label={n > 1 ? `The line from ${label(start)} back to ${label(oldest)}` : `A line back from ${label(start)}`}
    >
      {/* each step is said aloud: focus stays on the step pressed, so nothing else would say where it went */}
      <p className="visually-hidden" aria-live="polite">{heard}</p>
      <div className="ts-head">
        <p className="ts-where">
          {n === 1
            ? `Follow ${given(start)}'s line back, one generation at a time`
            : at === 0
              ? `Back at ${given(start)}, where the line starts`
              : generationsBack}
        </p>
        {/* the way out stays with the strip, wherever the panel has scrolled to */}
        <button className="ts-hide" onClick={hide}>
          <CloseIcon size={18} />
          Hide the line
        </button>
      </div>
      <div className="ts-steps">
        {n > 1 && (
          <button
            key="up"
            ref={upRef}
            className="pbtn ts-step"
            aria-disabled={!up}
            onClick={up ? step(() => onSelect(up)) : undefined}
            aria-label={up ? `Up the line, to ${label(up)}` : `Up the line: it starts here, with ${label(start)}`}
          >
            <Arrow dir="up" />
            Up the line
          </button>
        )}
        {/* one list either way, so the step further back keeps focus as it turns into
            the father's name at the far end */}
        {(back ? [back] : parents.map((r) => r.a)).map((id, i) =>
          back ? (
            <button key="back" className="pbtn ts-step" onClick={step(() => onSelect(id))} aria-label={`Further back, to ${label(id)}`}>
              <Arrow dir="down" />
              Further back
            </button>
          ) : (
            <button
              key={i ? `back${i}` : 'back'}
              className="pbtn ts-step ts-parent"
              onClick={step(() => onExtend(id))}
              aria-label={`Further back, to ${given(oldest)}'s ${role(id).toLowerCase()}, ${data.people.get(id)!.name}`}
            >
              <Arrow dir="down" />
              <span>
                <span className="ts-role">{role(id)}:</span> {parentName(id)}
              </span>
            </button>
          ),
        )}
      </div>
      {!back && !parents.length && (
        <p className="ts-end" role="status">
          {others ? `Only other possible parents are recorded for ${given(oldest)}.` : `No parents recorded for ${given(oldest)} yet.`}
        </p>
      )}
      {hasRow && (
        // names scrolled out of sight fade at the edge, with a count of how many
        <div
          className={`ts-row${hidden.before || hidden.after ? ' clipped' : ''}`}
          style={{ '--from': `${hidden.from}px`, '--to': `${hidden.to}px` } as CSSProperties}
        >
          <ol className="ts-names" ref={listRef} onScroll={measure}>
            {line.map((id, k) => {
              // a name faded out at an end takes no tap and no Tab: the count there brings it into sight
              const out = k < hidden.first || k > hidden.last;
              return (
                <li key={id}>
                  <button
                    className={`ts-name${out ? ' ts-out' : ''}`}
                    tabIndex={out ? -1 : undefined}
                    aria-current={k === at ? 'step' : undefined}
                    onClick={() => onSelect(id)}
                  >
                    {label(id)}
                  </button>
                </li>
              );
            })}
          </ol>
          {hidden.before > 0 && (
            <button
              className="ts-more ts-more-start"
              onClick={() => page(-1)}
              aria-label={`${hidden.before} more ${hidden.before === 1 ? 'name' : 'names'}, nearer ${label(start)}`}
            >
              <Chevron dir="left" />
              {hidden.before} more
            </button>
          )}
          {hidden.after > 0 && (
            <button
              className="ts-more ts-more-end"
              onClick={() => page(1)}
              aria-label={`${hidden.after} more ${hidden.after === 1 ? 'name' : 'names'}, further back`}
            >
              {hidden.after} more
              <Chevron dir="right" />
            </button>
          )}
        </div>
      )}
    </nav>
  );
}
