/**
 * Society marks: each society (a badge in the bundle) draws as its own shape, so
 * members read apart without telling colours apart. The shape comes from the
 * society's order in `bundle.meta.badges`: a circle, a square, a hexagon, a
 * triangle, and from the fifth on the same four inside a ring. Each is filled with
 * the society's configured colour and outlined in Cut Stone, which keeps it clear
 * on the dark granite and on the slate alike. (No diamond: that is "sources disagree".)
 *
 *   <SocietyMark index={societyIndex(badges, tag)} color={badge.color} />   (HTML: an inline svg)
 *   <SocietyMarkShape index={i} color={c} size={14} />                       (inside an svg, centred on 0,0)
 */

/** The shapes in order; a society's mark is SHAPES[index % 4], ringed from index 4 on. */
export const SHAPES = ['circle', 'square', 'hexagon', 'triangle'] as const;
export type SocietyShape = (typeof SHAPES)[number];

/** the societies in the order their marks are dealt: the order of `bundle.meta.badges` */
export function societyOrder(badges: Record<string, unknown>): string[] {
  return Object.keys(badges);
}

/** a society's place in that order (its mark), or -1 when the tag is not a society */
export function societyIndex(badges: Record<string, unknown>, tag: string): number {
  return societyOrder(badges).indexOf(tag);
}

/** the shape and whether it is ringed, for a society's place in the order */
export function societyShape(index: number): { shape: SocietyShape; ring: boolean } {
  const i = Math.max(0, index);
  return { shape: SHAPES[i % SHAPES.length], ring: i >= SHAPES.length };
}

/** a society without a configured colour still draws, in Dim Cut */
const FALLBACK = 'var(--cut-dim)';
/** the light stone outline */
const OUTLINE = 'var(--cut)';

/** the shape's outline path, fitted in a box `s` wide centred on 0,0 (circles are drawn as circles) */
function shapePath(shape: SocietyShape, s: number): string {
  const r = s / 2;
  if (shape === 'square') {
    // a square looks larger than a circle of the same width: set it a little smaller
    const a = r * 0.82;
    return `M${-a},${-a}H${a}V${a}H${-a}Z`;
  }
  if (shape === 'hexagon') {
    const a = r * 1.02;
    const pts = [0, 1, 2, 3, 4, 5].map((i) => {
      const t = (Math.PI / 3) * i + Math.PI / 6;
      return `${(a * Math.cos(t)).toFixed(2)},${(a * Math.sin(t)).toFixed(2)}`;
    });
    return `M${pts.join('L')}Z`;
  }
  // triangle, point up, its centre of area on 0,0 so it sits level with its neighbours
  const hgt = r * 1.85;
  const half = r * 1.05;
  const top = (-hgt * 2) / 3;
  const base = hgt / 3;
  return `M0,${top}L${half},${base}L${-half},${base}Z`;
}

/**
 * A society's mark for use inside an svg, centred on 0,0 and `size` across (12 by
 * default). Styled by presentation attributes, so CSS may restyle `.society-mark`.
 */
export function SocietyMarkShape({ index, color, size = 12, outline = OUTLINE, title }: {
  index: number;
  color?: string;
  size?: number;
  /** the light stone edge by default */
  outline?: string;
  /** a name for the mark when it is the only thing saying which society */
  title?: string;
}) {
  const { shape, ring } = societyShape(index);
  const fill = color || FALLBACK;
  const sw = Math.max(1, size * 0.09);
  // ringed: the shape drawn smaller, inside a ring in the society's colour
  const inner = ring ? size * 0.56 : size;
  // the society's colour goes in a style, which page CSS (say, a rule for every
  // circle in a plate) can't override; the outline stays an attribute that it can
  const body =
    shape === 'circle' ? (
      <circle className="sm-shape" r={inner / 2} style={{ fill }} stroke={outline} strokeWidth={sw} />
    ) : (
      <path className="sm-shape" d={shapePath(shape, inner)} style={{ fill }} stroke={outline} strokeWidth={sw} strokeLinejoin="round" />
    );
  return (
    <g className={`society-mark sm-${shape}${ring ? ' sm-ring' : ''}`}>
      {title && <title>{title}</title>}
      {ring && (
        <>
          {/* the ring: the society's colour between two light edges */}
          <circle className="sm-ring-edge" r={size / 2 - sw / 2} fill="none" stroke={outline} strokeWidth={size * 0.2 + sw} />
          <circle className="sm-ring-band" r={size / 2 - sw / 2} fill="none" style={{ stroke: fill }} strokeWidth={size * 0.2 - sw} />
        </>
      )}
      {body}
    </g>
  );
}

/**
 * A society's mark as an inline svg for HTML (the highlight's key, the panel's badge
 * list): `size` pixels square, hidden from assistive tech unless given a `title`
 * (the society's name usually sits beside it in words).
 */
export function SocietyMark({ index, color, size = 14, outline, title, className }: {
  index: number;
  color?: string;
  size?: number;
  outline?: string;
  title?: string;
  className?: string;
}) {
  // room for the outline, and for the hexagon's points, past the nominal size
  const box = size * 1.24;
  return (
    <svg
      className={`society-mark-icon${className ? ` ${className}` : ''}`}
      width={box}
      height={box}
      viewBox={`${-box / 2} ${-box / 2} ${box} ${box}`}
      aria-hidden={title ? undefined : true}
      role={title ? 'img' : undefined}
      style={{ flex: 'none', overflow: 'visible' }}
    >
      <SocietyMarkShape index={index} color={color} size={size} outline={outline} title={title} />
    </svg>
  );
}
