import { type KeyboardEvent as ReactKeyboardEvent, useEffect, useRef, useState } from 'react';
import type { BundleMedia } from '../../schema/bundle';
import { CloseIcon, ZoomIcon } from '../lib/icons';
import { currentFocus, giveFocusBack } from './focus';

/** Document viewer: the page beside its transcription. Pointing at a line, or tapping it (on the
 *  page or in the transcription), marks the same line in both; a tap holds it until tapped again. */
export function Lightbox({ media, onClose, initialRegion }: { media: BundleMedia; onClose: () => void; initialRegion?: string }) {
  const [held, setHeld] = useState<string | undefined>(initialRegion);
  const [pointed, setPointed] = useState<string | undefined>();
  const active = pointed ?? held;
  const toggle = (label: string) => setHeld((h) => (h === label ? undefined : label));
  // hover previews a line for a mouse; a tap leaves no hover behind, so touch only holds
  const point = (label?: string) => (e: { pointerType: string }) => e.pointerType === 'mouse' && setPointed(label);
  const [showRegions, setShowRegions] = useState(true);
  const [zoom, setZoom] = useState(false);
  const closeRef = useRef<HTMLButtonElement>(null);
  const dialogRef = useRef<HTMLDivElement>(null);
  const innerRef = useRef<HTMLDivElement>(null);
  const imageRef = useRef<HTMLDivElement>(null);
  // A line marked from the transcription (or the cited line on open) is brought into the middle of
  // the page's view when it isn't all in sight: zoomed in, or a tall page on a small screen. A line
  // wider than the view shows from its start.
  useEffect(() => {
    const box = imageRef.current;
    const el = held ? box?.querySelector<HTMLElement>(`.region[data-label="${CSS.escape(held)}"]`) : null;
    if (!box || !el) return;
    const b = box.getBoundingClientRect();
    const r = el.getBoundingClientRect();
    const x = r.left - b.left;
    const y = r.top - b.top;
    if (x >= 0 && y >= 0 && x + r.width <= box.clientWidth && y + r.height <= box.clientHeight) return;
    const to = (at: number, size: number, view: number) => (size > view - 24 ? at - 12 : at - (view - size) / 2);
    const calm = matchMedia('(prefers-reduced-motion: reduce)').matches || !!box.closest('.reduce-motion');
    box.scrollTo({ left: to(box.scrollLeft + x, r.width, box.clientWidth), top: to(box.scrollTop + y, r.height, box.clientHeight), behavior: calm ? 'auto' : 'smooth' });
  }, [held, zoom]);
  // While the viewer is open the rest of the page is inert (no focus, taps or screen reader), and
  // focus moves into it; on close the page comes back and focus returns to what opened it (the
  // source or thumbnail)
  useEffect(() => {
    const opener = currentFocus();
    const made: Element[] = [];
    for (let n: Element | null = dialogRef.current; n?.parentElement && n !== document.body; n = n.parentElement) {
      for (const sib of n.parentElement.children) {
        if (sib === n || sib.hasAttribute('inert') || sib instanceof HTMLScriptElement) continue;
        sib.setAttribute('inert', '');
        made.push(sib);
      }
    }
    closeRef.current?.focus();
    return () => {
      for (const el of made) el.removeAttribute('inert');
      giveFocusBack(opener);
    };
  }, []);
  // Tab past the last control comes round to the first, and Shift+Tab the other way
  const loopFocus = (e: ReactKeyboardEvent) => {
    if (e.key !== 'Tab' || !innerRef.current) return;
    const items = [...innerRef.current.querySelectorAll<HTMLElement>('button, input, select, textarea, a[href], [tabindex]:not([tabindex="-1"])')].filter(
      (el) => !el.matches(':disabled') && el.getClientRects().length > 0,
    );
    if (!items.length) return;
    const first = items[0];
    const last = items[items.length - 1];
    const at = document.activeElement;
    if (e.shiftKey && (at === first || !innerRef.current.contains(at))) {
      e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && (at === last || !innerRef.current.contains(at))) {
      e.preventDefault();
      first.focus();
    }
  };
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);
  const lines = media.regions.filter((r) => r.kind === 'line');
  const others = media.regions.filter((r) => r.kind !== 'line');
  return (
    <div ref={dialogRef} className="lightbox" role="dialog" aria-modal="true" aria-label={media.title} onClick={onClose} onKeyDown={loopFocus}>
      <div ref={innerRef} className="lightbox-inner" onClick={(e) => e.stopPropagation()}>
        {/* the page with its tools above it (nothing laid over the page); on a narrow screen this
            stays pinned at the top while the transcription scrolls beneath, so a line tapped
            there is always marked in view */}
        <div className="lb-media">
          <div className="lb-tools">
            <button ref={closeRef} className="close-btn lb-close" onClick={onClose} aria-label="Close the document">
              <CloseIcon />
            </button>
            <button className="pbtn lb-zoom" onClick={() => setZoom(!zoom)} aria-pressed={zoom}>
              <ZoomIcon size={18} /> {zoom ? 'Fit to window' : 'Zoom in'}
            </button>
          </div>
          <div ref={imageRef} className={`lb-image${zoom ? ' zoomed' : ''}`}>
            <div className={`lb-frame${showRegions ? ' outlined' : ''}`} style={{ aspectRatio: `${media.width} / ${media.height}` }} onDoubleClick={() => setZoom(!zoom)}>
              <img src={media.full ?? media.src} alt={media.title} />
              {media.regions.map((r) => (
                <div
                  key={r.label}
                  data-label={r.label}
                  className={`region region-${r.kind}${active === r.label ? ' active' : ''}`}
                  style={{ left: `${r.bbox[0] * 100}%`, top: `${r.bbox[1] * 100}%`, width: `${r.bbox[2] * 100}%`, height: `${r.bbox[3] * 100}%` }}
                  onPointerEnter={point(r.label)}
                  onPointerLeave={point(undefined)}
                  onClick={() => toggle(r.label)}
                  title={r.text ?? r.label}
                />
              ))}
            </div>
          </div>
        </div>
        <div className="lb-text">
          <h3>{media.title}</h3>
          {media.date && <div className="muted">{media.date}</div>}
          {media.caption && <p>{media.caption}</p>}
          {media.credit && <p className="muted">{media.credit}</p>}
          {media.regions.length > 0 && (
            <label className="toggle">
              <input type="checkbox" checked={showRegions} onChange={(e) => setShowRegions(e.target.checked)} /> Outline the transcribed lines on the page
            </label>
          )}
          {(lines.length > 0 || media.transcription) && (
            <div className="transcription">
              {/* a draft says so at its head, plainly, before a word of it is read */}
              <div className="tx-head">
                <span className="tx-title">Transcription</span>
                {media.transcriptionStatus === 'draft' && (
                  <>
                    <span className="tx-tag">Draft</span>
                    <span className="tx-why">Not yet checked against the page.</span>
                  </>
                )}
                {media.transcriptionStatus === 'reviewed' && <span className="tx-why">Checked against the page.</span>}
              </div>
              {lines.length > 0
                ? lines.map((r) => (
                    <button
                      key={r.label}
                      className={`tx-line${active === r.label ? ' active' : ''}`}
                      aria-pressed={held === r.label}
                      onPointerEnter={point(r.label)}
                      onPointerLeave={point(undefined)}
                      onClick={() => toggle(r.label)}
                    >
                      {r.text}
                    </button>
                  ))
                : media.transcription!.split('\n').map((l, i) => <p key={i} className="tx-line">{l}</p>)}
            </div>
          )}
          {others.length > 0 && (
            <ul className="regions-list">
              {others.map((r) => (
                <li key={r.label}>
                  <button
                    className={`region-item${active === r.label ? ' active' : ''}`}
                    aria-pressed={held === r.label}
                    onPointerEnter={point(r.label)}
                    onPointerLeave={point(undefined)}
                    onClick={() => toggle(r.label)}
                  >
                    <strong>{r.label}</strong>
                    {r.text ? `: ${r.text}` : ''}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}
