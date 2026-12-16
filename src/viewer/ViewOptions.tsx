import { useEffect, useId, useRef, useState } from 'react';
import { ChevronIcon, SlidersIcon } from './lib/icons';

/** The highlights, as the Options menu and How to read name them. */
export const LENSES = [
  { value: 'none', label: 'None' },
  { value: 'confidence', label: 'How sure', hint: 'How sure each person’s place in the tree is' },
  { value: 'documents', label: 'Documents', hint: 'Who has a document to see' },
  { value: 'badges', label: 'Societies', hint: 'Who belongs to a lineage society' },
] as const;

/** The setting that hides every parent but the likeliest, as the Options menu and How to read name it. */
export const LIKELIEST = {
  label: 'Likeliest parents only',
  hint: 'Hide the parents some sources give instead, and the ancestors behind them',
};

/** Calm motion, as the Options menu names it: a preference kept on the device, unlike the two above */
export const CALM = {
  label: 'Calm motion',
  hint: 'The view jumps instead of gliding, and names don’t spring into place',
};

/** what the Options button says is on, read out with its name */
function stateWords(lens: string, likeliestOnly: boolean) {
  const l = LENSES.find((x) => x.value === lens);
  return [lens !== 'none' && l ? `highlight: ${l.label.toLowerCase()}` : '', likeliestOnly ? 'likeliest parents only' : ''].filter(Boolean).join(', ');
}

/**
 * The view's options in one menu from the header: what to highlight, and whether to
 * show only the likeliest parents. It stays open while the reader tries each one, so
 * the tree changes behind it, and closes with Escape, a click elsewhere, or Tab past it.
 */
export function ViewOptions({ lens, onLens, likeliestOnly, onLikeliestOnly, calm, onCalm, closeOnChoice }: {
  lens: string;
  onLens: (lens: string) => void;
  likeliestOnly: boolean;
  onLikeliestOnly: (on: boolean) => void;
  calm: boolean;
  onCalm: (on: boolean) => void;
  /** where the menu would cover all the tree there is to see (above a sheet), it closes
   *  on each choice so the reader sees what it did */
  closeOnChoice?: boolean;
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
  // set apart from how the tree first draws: a mark on the button, and its state in its name
  // (Calm motion is said too, though the tree draws the same: the next reader may wonder)
  const state = stateWords(lens, likeliestOnly);
  const spoken = [state, calm ? 'calm motion' : ''].filter(Boolean).join(', ');
  return (
    <div
      className="opts"
      ref={wrap}
      onBlur={(e) => {
        if (open && e.relatedTarget && !wrap.current?.contains(e.relatedTarget as Node)) setOpen(false);
      }}
    >
      <button
        ref={btn}
        className={`hbtn opts-btn${state ? ' changed' : ''}`}
        aria-expanded={open}
        aria-controls={id}
        aria-label={spoken ? `Options, ${spoken}` : undefined}
        onClick={() => setOpen(!open)}
      >
        <SlidersIcon /><span className="label">Options</span>
        <span className={`opts-on${state ? '' : ' off'}`} aria-hidden="true" />
        <ChevronIcon size={16} />
      </button>
      <div id={id} className="opts-panel" hidden={!open}>
        <OptionFields
          idBase={id}
          lens={lens}
          onLens={(l) => {
            onLens(l);
            if (closeOnChoice) setOpen(false);
          }}
          likeliestOnly={likeliestOnly}
          onLikeliestOnly={(on) => {
            onLikeliestOnly(on);
            if (closeOnChoice) setOpen(false);
          }}
          calm={calm}
          onCalm={onCalm}
        />
      </div>
    </div>
  );
}

/** The options themselves, in three groups: what to highlight, which parents, and motion. */
function OptionFields({ idBase, lens, onLens, likeliestOnly, onLikeliestOnly, calm, onCalm }: {
  idBase: string;
  lens: string;
  onLens: (lens: string) => void;
  likeliestOnly: boolean;
  onLikeliestOnly: (on: boolean) => void;
  calm: boolean;
  onCalm: (on: boolean) => void;
}) {
  return (
    <>
      <fieldset className="opts-group">
        <legend>Highlight</legend>
        {LENSES.map((l) => (
          <label key={l.value} className="opt">
            <input
              type="radio"
              name={`${idBase}-lens`}
              value={l.value}
              checked={lens === l.value}
              onChange={() => onLens(l.value)}
              aria-describedby={'hint' in l ? `${idBase}-${l.value}` : undefined}
            />
            <span className="opt-text">
              <span className="opt-label">{l.label}</span>
              {'hint' in l && <span className="opt-hint" id={`${idBase}-${l.value}`}>{l.hint}</span>}
            </span>
          </label>
        ))}
      </fieldset>
      <fieldset className="opts-group">
        <legend>Parents</legend>
        <label className="opt">
          <input type="checkbox" checked={likeliestOnly} onChange={(e) => onLikeliestOnly(e.target.checked)} aria-describedby={`${idBase}-likeliest`} />
          <span className="opt-text">
            <span className="opt-label">{LIKELIEST.label}</span>
            <span className="opt-hint" id={`${idBase}-likeliest`}>{LIKELIEST.hint}</span>
          </span>
        </label>
      </fieldset>
      <fieldset className="opts-group">
        <legend>Motion</legend>
        <label className="opt">
          <input type="checkbox" checked={calm} onChange={(e) => onCalm(e.target.checked)} aria-describedby={`${idBase}-calm`} />
          <span className="opt-text">
            <span className="opt-label">{CALM.label}</span>
            <span className="opt-hint" id={`${idBase}-calm`}>{CALM.hint}</span>
          </span>
        </label>
      </fieldset>
    </>
  );
}

/**
 * While only the likeliest parents are drawn, a line in the corner dock says so, how many
 * people that leaves out, and brings them back: a tree with people missing never looks whole.
 */
export function ParentsNote({ hidden, onShowAll }: { hidden: number; onShowAll: () => void }) {
  return (
    <section className="lens-key parents-key" aria-label="Likeliest parents only">
      <p className="lk-title">{LIKELIEST.label}</p>
      <p className="lk-count">
        {hidden}
        <span className="lk-wide">{hidden === 1 ? ' person' : ' people'}</span> hidden
      </p>
      <button className="lk-show" onClick={onShowAll}>Show all</button>
    </section>
  );
}
