import { useEffect, useLayoutEffect, useRef } from 'react';
import type { Indexed } from '../lib/data';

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
}

/**
 * Where you are on a traced line, and a way to walk it: one generation up or
 * further back, or straight to any name along it. Each step opens that person;
 * the line stays drawn and the camera follows.
 */
export function PathStrip({ data, path, currentId, rootName, reducedMotion, onSelect }: Props) {
  const listRef = useRef<HTMLOListElement>(null);
  const navRef = useRef<HTMLElement>(null);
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

  if (at < 0 || n < 2) return null;
  const up = at > 0 ? line[at - 1] : undefined;
  const back = at < n - 1 ? line[at + 1] : undefined;
  const oldest = line[n - 1];

  return (
    <nav ref={navRef} className="trace-strip" aria-label={`The line from ${rootName} back to ${label(oldest)}`}>
      <p className="ts-where">
        {at === 0 ? `${rootName} is at the top of this line of ${n} generations` : `Generation ${at + 1} of ${n} on the line to ${rootName}`}
      </p>
      <div className="ts-steps">
        <button className="pbtn ts-step" disabled={!up} onClick={() => up && onSelect(up)} aria-label={up ? `Up the line, to ${label(up)}` : 'Up the line'}>
          <Arrow dir="up" />
          Up the line
        </button>
        <button className="pbtn ts-step" disabled={!back} onClick={() => back && onSelect(back)} aria-label={back ? `Further back, to ${label(back)}` : 'Further back'}>
          <Arrow dir="down" />
          Further back
        </button>
      </div>
      <ol className="ts-names" ref={listRef}>
        {line.map((id, k) => (
          <li key={id}>
            <button className="ts-name" aria-current={k === at ? 'step' : undefined} onClick={() => onSelect(id)}>
              {label(id)}
            </button>
          </li>
        ))}
      </ol>
    </nav>
  );
}
