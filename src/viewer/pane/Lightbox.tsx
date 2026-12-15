import { useEffect, useRef, useState } from 'react';
import type { BundleMedia } from '../../schema/bundle';
import { CloseIcon, ZoomIcon } from '../lib/icons';
import { currentFocus, giveFocusBack } from './focus';

/** Document viewer: the page beside its transcription; pointing at a line outlines it on the page. */
export function Lightbox({ media, onClose, initialRegion }: { media: BundleMedia; onClose: () => void; initialRegion?: string }) {
  const [active, setActive] = useState<string | undefined>(initialRegion);
  const [showRegions, setShowRegions] = useState(true);
  const [zoom, setZoom] = useState(false);
  const closeRef = useRef<HTMLButtonElement>(null);
  // focus moves into the viewer on open, and back to what opened it (the source or thumbnail) on close
  useEffect(() => {
    const opener = currentFocus();
    closeRef.current?.focus();
    return () => giveFocusBack(opener);
  }, []);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);
  const lines = media.regions.filter((r) => r.kind === 'line');
  const others = media.regions.filter((r) => r.kind !== 'line');
  return (
    <div className="lightbox" role="dialog" aria-modal="true" aria-label={media.title} onClick={onClose}>
      <div className="lightbox-inner" onClick={(e) => e.stopPropagation()}>
        <button ref={closeRef} className="pane-close" onClick={onClose} aria-label="Close the document">
          <CloseIcon />
        </button>
        <div className={`lb-image${zoom ? ' zoomed' : ''}`}>
          <button className="lb-zoom" onClick={() => setZoom(!zoom)} aria-pressed={zoom}>
            <ZoomIcon size={18} /> {zoom ? 'Fit to window' : 'Zoom in'}
          </button>
          <div className="lb-frame" style={{ aspectRatio: `${media.width} / ${media.height}` }} onDoubleClick={() => setZoom(!zoom)}>
            <img src={media.full ?? media.src} alt={media.title} />
            {showRegions &&
              media.regions.map((r) => (
                <div
                  key={r.label}
                  className={`region region-${r.kind}${active === r.label ? ' active' : ''}`}
                  style={{ left: `${r.bbox[0] * 100}%`, top: `${r.bbox[1] * 100}%`, width: `${r.bbox[2] * 100}%`, height: `${r.bbox[3] * 100}%` }}
                  onPointerEnter={() => setActive(r.label)}
                  onPointerLeave={() => setActive(undefined)}
                  title={r.text ?? r.label}
                />
              ))}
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
              <div className="tx-head">
                Transcription <span className="muted">· {media.transcriptionStatus === 'draft' ? 'draft, not yet checked' : media.transcriptionStatus}</span>
              </div>
              {lines.length > 0
                ? lines.map((r) => (
                    <p key={r.label} className={`tx-line${active === r.label ? ' active' : ''}`} onPointerEnter={() => setActive(r.label)} onPointerLeave={() => setActive(undefined)}>
                      {r.text}
                    </p>
                  ))
                : media.transcription!.split('\n').map((l, i) => <p key={i} className="tx-line">{l}</p>)}
            </div>
          )}
          {others.length > 0 && (
            <ul className="regions-list">
              {others.map((r) => (
                <li key={r.label} className={active === r.label ? 'active' : ''} onPointerEnter={() => setActive(r.label)} onPointerLeave={() => setActive(undefined)}>
                  <strong>{r.label}</strong>
                  {r.text ? `: ${r.text}` : ''}
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}
