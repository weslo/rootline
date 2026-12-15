import { useEffect, useLayoutEffect, useRef } from 'react';
import type { Indexed } from '../lib/data';
import { CloseIcon } from '../lib/icons';

/** Arrows in the house icon family: 24px grid, 1.75 stroke, round joins. */
function Arrow({ dir }: { dir: 'up' | 'down' }) {
  return (
    <svg className="icon" width={20} height={20} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.75} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={dir === 'up' ? 'M12 19V5M6 11l6-6 6 6' : 'M12 5v14M6 13l6 6 6-6'} />
    </svg>
  );
}

interface Props {
  data: Indexed;
  /** the traced line as App keeps it: the person it was traced from first, the first person last */
  path: string[];
  currentId: string;
  rootName: string;
  reducedMotion: boolean;
  onSelect: (id: string) => void;
  /** carry the line on one generation, past its far end, to this parent, and open them */
  onExtend: (id: string) => void;
  /** put the line away; the person stays open */
  onHide: () => void;
}

/**
 * Where you are on a traced line, and a way to walk it: one generation up or
 * further back, or straight to any name along it. Each step opens that person;
 * the line stays drawn and the camera follows. At the far end the line can be
 * carried on to that person's father or mother.
 */
export function PathStrip({ data, path, currentId, rootName, reducedMotion, onSelect, onExtend, onHide }: Props) {
  const listRef = useRef<HTMLOListElement>(null);
  const navRef = useRef<HTMLElement>(null);
  const upRef = useRef<HTMLButtonElement>(null);
  // who was open when a step was pressed in the strip: if the button it was pressed
  // on is gone once the step lands (the far end has no parents to offer), focus stays
  // in the strip
  const stepped = useRef<string | null>(null);
  // read top-down, as the tree is drawn: the first person, then each generation back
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

  // keep the current name in the middle of the row as the reader walks
  useLayoutEffect(() => {
    const ol = listRef.current;
    const el = ol?.querySelector<HTMLElement>('[aria-current]');
    if (!ol || !el) return;
    const left = el.offsetLeft - (ol.clientWidth - el.offsetWidth) / 2;
    ol.scrollTo({ left: Math.max(0, left), behavior: reducedMotion ? 'auto' : 'smooth' });
  }, [currentId, reducedMotion]);

  // a step that took away the button it was pressed on (the far end, with no parents
  // to offer) leaves focus on the step up rather than dropping it to the page
  useLayoutEffect(() => {
    if (!stepped.current || stepped.current === currentId) return;
    stepped.current = null;
    const f = document.activeElement;
    if (!f || f === document.body || !f.isConnected) upRef.current?.focus({ preventScroll: true });
  }, [currentId]);

  // On a narrow screen the sheet drops to a low peek while a line is traced, and the
  // panel starts each person at its top: bring the strip up into the peek so the
  // steps stay under the reader's thumb, clear of the panel's sticky top (its band,
  // handle and close: the strip's scroll-margin-top). Runs after the panel's own
  // scroll reset (a frame later), and again once the sheet has finished dropping.
  useEffect(() => {
    const show = () => {
      const nav = navRef.current;
      const pane = nav?.closest<HTMLElement>('.pane');
      if (!nav || !pane || window.innerWidth > 900) return;
      const sticky = parseFloat(getComputedStyle(nav).scrollMarginTop) || 0;
      const p = pane.getBoundingClientRect();
      const r = nav.getBoundingClientRect();
      const over = r.bottom + 12 - p.bottom;
      if (over > 0) pane.scrollTop += Math.min(over, r.top - p.top - sticky - 8);
    };
    const raf = requestAnimationFrame(show);
    const t = window.setTimeout(show, 380);
    return () => {
      cancelAnimationFrame(raf);
      window.clearTimeout(t);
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

  return (
    <nav
      ref={navRef}
      className="trace-strip"
      aria-label={n > 1 ? `The line from ${rootName} back to ${label(oldest)}` : `A line back from ${rootName}`}
    >
      <div className="ts-head">
        <p className="ts-where">
          {n === 1
            ? `Follow ${rootName}'s line back, one generation at a time`
            : at === 0
              ? `${rootName} is at the top of this line of ${n} generations`
              : `Generation ${at + 1} of ${n} on the line to ${rootName}`}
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
            aria-label={up ? `Up the line, to ${label(up)}` : `Up the line: ${rootName} is at the top`}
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
                <span className="ts-role">{role(id)}:</span> {data.people.get(id)!.name}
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
      {n > 1 && (
        <ol className="ts-names" ref={listRef}>
          {line.map((id, k) => (
            <li key={id}>
              <button className="ts-name" aria-current={k === at ? 'step' : undefined} onClick={() => onSelect(id)}>
                {label(id)}
              </button>
            </li>
          ))}
        </ol>
      )}
    </nav>
  );
}
