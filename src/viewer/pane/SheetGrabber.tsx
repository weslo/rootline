import { type PointerEvent as ReactPointerEvent, useRef } from 'react';

/** Sheet heights as a share of the stage; they match base.css (.pane, .pane.tracing, .pane.expanded). */
const LOW = 0.64;
const PEEK = 0.36;
const HIGH = 0.94;

interface Drag {
  id: number;
  y0: number;
  h0: number;
  stage: number;
  low: number;
  moved: boolean;
  lastY: number;
  lastT: number;
  /** px per ms, positive = downward */
  v: number;
}

const reduceMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches || !!document.querySelector('.reduce-motion');

/** The bottom sheet's handle on narrow screens. Tap it to make the panel taller or smaller; drag it
 *  to move between those two heights; drag it well down to close the panel. */
export function SheetGrabber({ expanded, onExpanded, onClose }: { expanded: boolean; onExpanded: (v: boolean) => void; onClose: () => void }) {
  const drag = useRef<Drag | null>(null);
  const swallowClick = useRef(false);
  const sheetOf = (el: Element) => el.closest<HTMLElement>('.pane');

  const end = (e: ReactPointerEvent<HTMLButtonElement>, cancelled: boolean) => {
    const d = drag.current;
    if (!d || d.id !== e.pointerId) return;
    drag.current = null;
    const sheet = sheetOf(e.currentTarget);
    if (!sheet || !d.moved) return;
    swallowClick.current = true;
    const h = sheet.getBoundingClientRect().height;
    // hand the height back to the stylesheet; its transition carries the sheet to the chosen height
    sheet.classList.remove('dragging');
    sheet.style.height = '';
    if (cancelled) return;
    if (e.timeStamp - d.lastT > 120) d.v = 0; // held still before letting go: no flick
    const low = d.low * d.stage;
    const high = HIGH * d.stage;
    // a flick moves one step from where the drag began (tall → low → closed); a slow drag settles
    // at the nearer height, or closes when let go well below the low one
    const flick = Math.abs(d.v) > 0.5 ? Math.sign(d.v) : 0;
    const shut = flick > 0 ? !expanded : flick < 0 ? false : h < low * 0.62;
    if (shut) {
      if (reduceMotion()) onClose();
      else {
        sheet.style.height = '0px';
        window.setTimeout(onClose, 220);
      }
      return;
    }
    const up = flick !== 0 ? flick < 0 : Math.abs(h - high) < Math.abs(h - low);
    if (up !== expanded) onExpanded(up);
  };

  return (
    <button
      className="sheet-grabber"
      aria-label={expanded ? 'Make the panel smaller' : 'Make the panel taller'}
      onClick={() => {
        if (swallowClick.current) {
          swallowClick.current = false;
          return;
        }
        onExpanded(!expanded);
      }}
      onPointerDown={(e) => {
        if (e.button !== 0) return;
        const sheet = sheetOf(e.currentTarget);
        const stage = sheet?.offsetParent as HTMLElement | null;
        if (!sheet || !stage) return;
        swallowClick.current = false;
        try {
          e.currentTarget.setPointerCapture(e.pointerId);
        } catch {
          // a pointer that is already gone; the drag still follows its events
        }
        drag.current = {
          id: e.pointerId, y0: e.clientY, h0: sheet.getBoundingClientRect().height, stage: stage.clientHeight,
          low: sheet.classList.contains('tracing') ? PEEK : LOW, moved: false, lastY: e.clientY, lastT: e.timeStamp, v: 0,
        };
      }}
      onPointerMove={(e) => {
        const d = drag.current;
        if (!d || d.id !== e.pointerId) return;
        const dy = e.clientY - d.y0;
        if (!d.moved && Math.abs(dy) < 6) return;
        const sheet = sheetOf(e.currentTarget);
        if (!sheet) return;
        if (!d.moved) {
          d.moved = true;
          sheet.classList.add('dragging');
        }
        const dt = e.timeStamp - d.lastT;
        if (dt > 0) d.v = 0.7 * ((e.clientY - d.lastY) / dt) + 0.3 * d.v;
        d.lastY = e.clientY;
        d.lastT = e.timeStamp;
        sheet.style.height = `${Math.max(0, Math.min(HIGH * d.stage, d.h0 - dy))}px`;
      }}
      onPointerUp={(e) => end(e, false)}
      onPointerCancel={(e) => end(e, true)}
    />
  );
}
