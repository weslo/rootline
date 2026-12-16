import { useEffect, useId, useRef, useState } from 'react';
import { ChevronIcon, SlidersIcon } from './lib/icons';

/** The highlights, as the Options menu and How to read name them. */
export const LENSES = [
  { value: 'none', label: 'None' },
  { value: 'confidence', label: 'How sure', hint: 'how well each person is known' },
  { value: 'documents', label: 'Documents', hint: 'who has a document to see' },
  { value: 'badges', label: 'Societies', hint: 'who belongs to a lineage society' },
] as const;

/** The setting that hides every parent but the likeliest, as the Options menu and How to read name it. */
export const LIKELIEST = {
  label: 'Likeliest parents only',
  hint: 'Hide the parents some sources give instead, and the ancestors behind them.',
};

/**
 * The view's options in one menu from the header: what to highlight, and whether to
 * show only the likeliest parents. It stays open while the reader tries each one, so
 * the tree changes behind it, and closes with Escape, a click elsewhere, or Tab past it.
 */
export function ViewOptions({ lens, onLens, likeliestOnly, onLikeliestOnly }: {
  lens: string;
  onLens: (lens: string) => void;
  likeliestOnly: boolean;
  onLikeliestOnly: (on: boolean) => void;
}) {
  const [open, setOpen] = useState(false);
  const wrap = useRef<HTMLDivElement>(null);
  const btn = useRef<HTMLButtonElement>(null);
  const id = useId();
  useEffect(() => {
    if (!open) return;
    const away = (e: PointerEvent) => {
      if (!wrap.current?.contains(e.target as Node)) setOpen(false);
    };
    const key = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      e.stopPropagation();
      setOpen(false);
      btn.current?.focus();
    };
    document.addEventListener('pointerdown', away, true);
    document.addEventListener('keydown', key, true);
    return () => {
      document.removeEventListener('pointerdown', away, true);
      document.removeEventListener('keydown', key, true);
    };
  }, [open]);
  // set apart from how the tree first draws: the button says so, as a pressed button would
  const changed = lens !== 'none' || likeliestOnly;
  return (
    <div
      className="opts"
      ref={wrap}
      onBlur={(e) => {
        if (open && e.relatedTarget && !wrap.current?.contains(e.relatedTarget as Node)) setOpen(false);
      }}
    >
      <button ref={btn} className={`hbtn opts-btn${changed ? ' changed' : ''}`} aria-expanded={open} aria-controls={id} onClick={() => setOpen(!open)}>
        <SlidersIcon /><span className="label">Options</span><ChevronIcon size={16} />
      </button>
      <div id={id} className="opts-panel" hidden={!open}>
        <fieldset className="opts-group">
          <legend>Highlight</legend>
          {LENSES.map((l) => (
            <label key={l.value} className="opt">
              <input type="radio" name={`${id}-lens`} value={l.value} checked={lens === l.value} onChange={() => onLens(l.value)} />
              <span className="opt-text">
                <span className="opt-label">{l.label}</span>
                {'hint' in l && <span className="opt-hint">{l.hint}</span>}
              </span>
            </label>
          ))}
        </fieldset>
        <label className="opt opt-check">
          <input type="checkbox" checked={likeliestOnly} onChange={(e) => onLikeliestOnly(e.target.checked)} />
          <span className="opt-text">
            <span className="opt-label">{LIKELIEST.label}</span>
            <span className="opt-hint">{LIKELIEST.hint}</span>
          </span>
        </label>
      </div>
    </div>
  );
}
