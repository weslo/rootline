/**
 * Faces: a small set of cameo busts, one for each period of history and each of
 * men, women and everyone else (sex not recorded, or neither): those have no hair
 * or headwear, only the head and the period's clothes, as the plain "a person" sign.
 * They are deliberately nonspecific: no features, only the outline of a head with
 * the hair, headwear and collar of the period, cut in three tones of stone (rel, the
 * pale relief; mid; dark). No one's real likeness is known, so no face stands for one.
 *
 * Each face is drawn on a 100-unit square centred on 0,0 and clipped to a circle,
 * and is defined once as an SVG <symbol>; every plate and far-zoom medallion uses it.
 */
import type { BundlePerson } from '../../schema/bundle';

export type FacePeriod = 'ancient' | 'medieval' | 'tudor' | 'stuart' | 'georgian' | 'victorian' | 'modern';
export type FaceSex = 'M' | 'F' | 'U';
type Tone = 'rel' | 'mid' | 'dark' | 'cut';
/** a filled path, or a stroked one ('cut': a line cut into the relief) */
type Shape = [Tone, string];

export const FACE_PERIODS: Array<{ id: FacePeriod; label: string; from?: number }> = [
  { id: 'modern', label: '1900 on', from: 1900 },
  { id: 'victorian', label: '1800s', from: 1800 },
  { id: 'georgian', label: '1700s', from: 1700 },
  { id: 'stuart', label: '1600s', from: 1600 },
  { id: 'tudor', label: '1300 to 1600', from: 1300 },
  { id: 'medieval', label: '500 to 1300', from: 500 },
  { id: 'ancient', label: 'before 500' },
];

/** the period a birth year falls in */
export function facePeriod(year: number): FacePeriod {
  return FACE_PERIODS.find((p) => p.from === undefined || year >= p.from)!.id;
}

/** a year in the middle of an era, for a face when a person's own birth year is unknown */
export const eraYear = (from?: number, to?: number) =>
  from !== undefined && to !== undefined ? (from + to) / 2 : from !== undefined ? from + 50 : to !== undefined ? to - 100 : undefined;

/** the face a person wears: their period and sex. The period is the one they lived in as a
 *  grown-up (birth year + 25), so a couple born either side of 1900 dress alike; with no
 *  birth year, the middle of their era. */
export function faceId(p: Pick<BundlePerson, 'layoutYear' | 'sex'>, eraYear?: number): string {
  const year = p.layoutYear !== undefined ? p.layoutYear + 25 : (eraYear ?? 1000);
  const sex: FaceSex = p.sex === 'M' || p.sex === 'F' ? p.sex : 'U';
  return `face-${facePeriod(year)}-${sex}`;
}

/* ---- shared parts ---- */
const SHOULDERS = 'M-54,54 L-54,40 C-47,27 -31,20 -14,18 L14,18 C31,20 47,27 54,40 L54,54 Z';
const NECK = 'M-6.5,2 L-6.5,20 C-3,23 3,23 6.5,20 L6.5,2 Z';
const HEAD = 'M0,-22 C8.5,-22 14.5,-15 14.5,-5 C14.5,6 8.5,14 0,14 C-8.5,14 -14.5,6 -14.5,-5 C-14.5,-15 -8.5,-22 0,-22 Z';
/** a face framed by a hood, veil or wimple: the oval alone */
const OVAL = 'M0,-17 C7,-17 11,-11 11,-3.5 C11,5 6.5,11 0,11 C-6.5,11 -11,5 -11,-3.5 C-11,-11 -7,-17 0,-17 Z';
const BEARD = 'M-13.6,0 C-13,10 -7,16.5 0,17.5 C7,16.5 13,10 13.6,0 C11,5 7,7.5 3.5,6 C1.5,5 -1.5,5 -3.5,6 C-7,7.5 -11,5 -13.6,0 Z';
/** a pointed beard, trimmed close at the cheeks (the 1600s) */
const POINTED_BEARD = 'M-11,4 C-9,11 -4,16 0,22 C4,16 9,11 11,4 C8,7.5 5,8 3,6.5 C1.5,5.5 -1.5,5.5 -3,6.5 C-5,8 -8,7.5 -11,4 Z';
/* Where sex isn't recorded (or is neither), the head is plain, with no hair or headwear,
   and set in the mid tone, a shadow rather than a likeness; the period shows in the
   clothes alone (a collar, a clasp, a cloak). */
const FACES: Record<`${FacePeriod}-${FaceSex}`, Shape[]> = {
  /* 1900 on: a suit and tie; a bob and a round collar; a crew neck */
  'modern-M': [
    ['dark', SHOULDERS],
    ['rel', 'M-10,18 L0,36 L10,18 Z'],
    ['dark', 'M-2.6,21 L2.6,21 L3.6,33 L0,39 L-3.6,33 Z'],
    ['rel', NECK],
    ['rel', HEAD],
    ['dark', 'M-14.6,-5 C-15.6,-18 -9,-25 0,-25 C9,-25 15.6,-19 14.6,-6 C13.6,-12 11,-15 7.5,-16 C2.5,-12.5 -6,-13.5 -10,-15.5 C-12.5,-13.5 -14,-10.5 -14.6,-5 Z'],
  ],
  'modern-F': [
    ['dark', 'M-17.5,-2 C-19.5,-21 -10,-28 0,-28 C10,-28 19.5,-21 17.5,-2 C17.5,6 19.5,12 16.5,17 L-16.5,17 C-19.5,12 -17.5,6 -17.5,-2 Z'],
    ['mid', SHOULDERS],
    ['rel', NECK],
    ['rel', 'M-12.5,18 C-10.5,25 -3.5,26 0,21.5 C3.5,26 10.5,25 12.5,18 L6.5,16.5 L0,21.5 L-6.5,16.5 Z'],
    ['rel', HEAD],
    ['dark', 'M-14.6,-5 C-15.6,-19 -7,-25.5 1,-25.5 C9.5,-25.5 15.6,-18 14.6,-5 C12.5,-13 6,-17 -1.5,-17 C-7.5,-16 -11.5,-12 -14.6,-5 Z'],
  ],
  'modern-U': [
    ['dark', SHOULDERS],
    ['rel', 'M-8.5,18 C-6.5,24.5 6.5,24.5 8.5,18 Z'],
    ['cut', 'M-9.5,19 C-7,26 7,26 9.5,19'],
    ['mid', NECK],
    ['mid', HEAD],
  ],

  /* the 1800s: whiskers, a high collar and cravat; a centre parting, the hair drawn
     back low behind the neck, a brooch at a high collar; a neckerchief */
  'victorian-M': [
    ['dark', SHOULDERS],
    ['mid', 'M-12,18 L-2,40 L0,30 L2,40 L12,18 Z'],
    ['rel', NECK],
    ['rel', 'M-7.5,14 L-4.5,22 L0,18.5 L4.5,22 L7.5,14 Z'],
    ['dark', 'M-6.5,20 L0,22.5 L6.5,20 L6.5,25.5 L0,23.5 L-6.5,25.5 Z'],
    ['rel', HEAD],
    ['dark', 'M-14.6,-4 C-15.6,-18 -9,-24.5 -1,-24.5 C9,-25 15.6,-18 14.6,-4 L13.4,6.5 C12.6,8.5 11.2,8.5 11.2,5 L11.2,-9.5 C8,-15 0,-17 -8,-14 C-10,-13 -11.2,-11 -11.2,-9 L-11.2,5 C-11.2,8.5 -12.6,8.5 -13.4,6.5 Z'],
    ['dark', 'M-6.5,5.5 C-3.5,3.2 -1,4 0,5.2 C1,4 3.5,3.2 6.5,5.5 C4.5,7.6 1.5,7.6 0,6.4 C-1.5,7.6 -4.5,7.6 -6.5,5.5 Z'],
  ],
  'victorian-F': [
    ['dark', 'M-15.5,-2 C-17,-20 -8,-26 0,-26 C8,-26 17,-20 15.5,-2 L15,15 L-15,15 Z'],
    ['mid', SHOULDERS],
    ['rel', NECK],
    ['mid', 'M-7.5,11 L7.5,11 L8.5,19.5 L-8.5,19.5 Z'],
    ['rel', 'M-2.8,22.5 a2.8,2.8 0 1,0 5.6,0 a2.8,2.8 0 1,0 -5.6,0 Z'],
    ['rel', HEAD],
    ['dark', 'M-15.2,-1 C-16.5,-18 -8,-25 0,-25 C8,-25 16.5,-18 15.2,-1 C14,1 12.6,1 12.4,-2 C12,-10 7.5,-15 0.8,-16.5 L0,-15 L-0.8,-16.5 C-7.5,-15 -12,-10 -12.4,-2 C-12.6,1 -14,1 -15.2,-1 Z'],
  ],
  'victorian-U': [
    ['dark', SHOULDERS],
    ['mid', NECK],
    ['dark', 'M-8,17 L8,17 L3,23.5 L5,32 L0,28.5 L-5,32 L-3,23.5 Z'],
    ['mid', HEAD],
  ],

  /* the 1700s: a tricorn, a wig and a lace jabot; a frilled cap and a fichu crossed at
     the breast; a cape tied with a ribbon */
  'georgian-M': [
    ['dark', SHOULDERS],
    ['rel', NECK],
    ['rel', 'M-5.5,17 L5.5,17 L4.5,22 L6.5,26 L3.5,30 L4.5,34 L0,36.5 L-4.5,34 L-3.5,30 L-6.5,26 L-4.5,22 Z'],
    ['mid', 'M-19.8,-7 a4.4,4.4 0 1,0 8.8,0 a4.4,4.4 0 1,0 -8.8,0 Z M11,-7 a4.4,4.4 0 1,0 8.8,0 a4.4,4.4 0 1,0 -8.8,0 Z M-19.8,1.5 a4.4,4.4 0 1,0 8.8,0 a4.4,4.4 0 1,0 -8.8,0 Z M11,1.5 a4.4,4.4 0 1,0 8.8,0 a4.4,4.4 0 1,0 -8.8,0 Z'],
    ['rel', HEAD],
    ['dark', 'M-28,-15.5 L0,-10 L28,-15.5 C23,-21 16,-24 14,-30 C8,-35.5 -8,-35.5 -14,-30 C-16,-24 -23,-21 -28,-15.5 Z'],
  ],
  'georgian-F': [
    ['dark', SHOULDERS],
    ['rel', NECK],
    ['rel', 'M-21,23 C-13,20 -6,20 0,30 C6,20 13,20 21,23 L15,31 C9,33 3.5,35 0,37 C-3.5,35 -9,33 -15,31 Z'],
    ['rel', HEAD],
    ['dark', 'M-13,-8.5 C-8,-14 8,-14 13,-8.5 C9.5,-11 4.5,-12 0,-12 C-4.5,-12 -9.5,-11 -13,-8.5 Z'],
    ['mid', 'M-20.5,-5 C-24,-25 -12,-33.5 0,-33.5 C12,-33.5 24,-25 20.5,-5 Q19,-2 17,-4.5 Q15.5,-8 13,-6.5 Q11,-10.5 8,-9 Q5,-12 2,-10.5 Q0,-12.5 -2,-10.5 Q-5,-12 -8,-9 Q-11,-10.5 -13,-6.5 Q-15.5,-8 -17,-4.5 Q-19,-2 -20.5,-5 Z'],
  ],
  'georgian-U': [
    ['dark', SHOULDERS],
    ['dark', 'M-40,54 C-36,32 -22,22 -9,19 L9,19 C22,22 36,32 40,54 Z'],
    ['mid', NECK],
    ['mid', 'M-8,18 L0,21.5 L8,18 L7,24.5 L0,22.5 L-7,24.5 Z M-1.5,22 L-4.5,32 L-1,30 Z M1.5,22 L4.5,32 L1,30 Z'],
    ['mid', HEAD],
  ],

  /* the 1600s: a tall brimmed hat, a pointed beard and a falling band; a linen coif and
     a broad collar; a falling band */
  'stuart-M': [
    ['dark', SHOULDERS],
    ['rel', NECK],
    ['rel', 'M-16.5,17.5 L16.5,17.5 L13.5,28 L0,24 L-13.5,28 Z'],
    ['rel', HEAD],
    ['dark', 'M-14.6,-12 L-15,4 C-14,6.5 -12.3,6.5 -12,3.5 L-12,-12 Z M14.6,-12 L15,4 C14,6.5 12.3,6.5 12,3.5 L12,-12 Z'],
    ['dark', POINTED_BEARD],
    ['dark', 'M-12.5,-15 L-10.5,-36 C-5.5,-39 5.5,-39 10.5,-36 L12.5,-15 Z'],
    ['mid', 'M-11.8,-22 L11.8,-22 L12.2,-17.5 L-12.2,-17.5 Z'],
    ['dark', 'M-27,-14.5 C-27,-19.5 27,-19.5 27,-14.5 C27,-10.5 -27,-10.5 -27,-14.5 Z'],
  ],
  'stuart-F': [
    ['dark', SHOULDERS],
    ['rel', NECK],
    ['rel', 'M-23,20.5 C-12,17 12,17 23,20.5 L18.5,31 C8,27.5 -8,27.5 -18.5,31 Z'],
    ['rel', HEAD],
    ['mid', 'M-15.5,-4 C-17,-20 -9,-26.5 0,-26.5 C9,-26.5 17,-20 15.5,-4 C15,0 13.5,1 13,-2 C12.5,-11 7,-15.5 0,-15.5 C-7,-15.5 -12.5,-11 -13,-2 C-13.5,1 -15,0 -15.5,-4 Z'],
  ],
  'stuart-U': [
    ['dark', SHOULDERS],
    ['mid', NECK],
    ['rel', 'M-15,18 L15,18 L12,27.5 L0,23.5 L-12,27.5 Z'],
    ['mid', HEAD],
  ],

  /* 1300 to 1600: a flat bonnet, a beard and a fur collar; a French hood and a square
     neckline; a gown with a fur collar and a standing collar */
  'tudor-M': [
    ['dark', SHOULDERS],
    ['mid', 'M-34,54 L-34,30 C-24,21 -13,18 -8,19.5 L-3.5,40 L-15,54 Z M34,54 L34,30 C24,21 13,18 8,19.5 L3.5,40 L15,54 Z'],
    ['rel', NECK],
    ['rel', 'M-6.5,16.5 L6.5,16.5 L5.5,21 L-5.5,21 Z'],
    ['rel', HEAD],
    ['dark', 'M-14.6,-16 L-15,0 C-14,2.5 -12.5,2.5 -12,-1 L-12,-15 Z M14.6,-16 L15,0 C14,2.5 12.5,2.5 12,-1 L12,-15 Z'],
    ['dark', BEARD],
    ['dark', 'M-23,-17.5 C-23,-25.5 -12.5,-30.5 0,-30.5 C12.5,-30.5 23,-25.5 23,-17.5 C16.5,-15.5 8.5,-15 0,-15.5 C-8.5,-15 -16.5,-15.5 -23,-17.5 Z'],
  ],
  'tudor-F': [
    ['dark', SHOULDERS],
    ['rel', 'M-11.5,19 L11.5,19 L11.5,29 L-11.5,29 Z'],
    ['rel', NECK],
    ['dark', 'M-18.5,4 C-20.5,-18.5 -12,-30.5 0,-30.5 C12,-30.5 20.5,-18.5 18.5,4 L18.5,25 L13.5,25 L13.5,0 C13.5,-12 8.5,-20.5 0,-20.5 C-8.5,-20.5 -13.5,-12 -13.5,0 L-13.5,25 L-18.5,25 Z'],
    ['rel', HEAD],
    ['dark', 'M-13.6,-5 C-14,-14 -8,-19 0,-19 C8,-19 14,-14 13.6,-5 C12,-11 7,-14.5 0,-14.5 C-7,-14.5 -12,-11 -13.6,-5 Z'],
    ['mid', 'M-15.5,0 C-16.5,-16.5 -9,-24.5 0,-24.5 C9,-24.5 16.5,-16.5 15.5,0 L13.6,0 C13.6,-13.5 8.5,-20.5 0,-20.5 C-8.5,-20.5 -13.6,-13.5 -13.6,0 Z'],
  ],
  'tudor-U': [
    ['dark', SHOULDERS],
    ['mid', 'M-30,54 L-30,30 C-22,22 -13,19 -9,19.5 L-6,34 L-14,54 Z M30,54 L30,30 C22,22 13,19 9,19.5 L6,34 L14,54 Z'],
    ['mid', NECK],
    ['mid', 'M-8.5,12 L8.5,12 L9.5,20.5 L-9.5,20.5 Z'],
    ['mid', HEAD],
  ],

  /* 500 to 1300: a bowl crop, a beard and a cloak pinned at the shoulder; a veil over a
     wimple; a cloak pinned at the shoulder */
  'medieval-M': [
    ['mid', SHOULDERS],
    ['dark', 'M-54,54 L-54,40 C-47,27 -31,20 -14,18 L-4,18 C4,26 10,38 12,54 Z'],
    ['rel', 'M-3.5,21 a3.5,3.5 0 1,0 7,0 a3.5,3.5 0 1,0 -7,0 Z'],
    ['rel', NECK],
    ['rel', HEAD],
    ['dark', BEARD],
    ['dark', 'M-15.5,-1 C-16.5,-20 -8,-26.5 0,-26.5 C8,-26.5 16.5,-20 15.5,-1 L12.8,-1 L12.8,-9.5 C8,-13 -8,-13 -12.8,-9.5 L-12.8,-1 Z'],
  ],
  'medieval-F': [
    ['dark', SHOULDERS],
    ['dark', 'M-23,54 C-25,22 -23,-9 -19,-19.5 C-15,-30.5 -6.5,-33.5 0,-33.5 C6.5,-33.5 15,-30.5 19,-19.5 C23,-9 25,22 23,54 Z'],
    ['mid', 'M-14.5,-10 C-15.5,-18.5 -8,-23.5 0,-23.5 C8,-23.5 15.5,-18.5 14.5,-10 L15.5,21 C8.5,25 -8.5,25 -15.5,21 Z'],
    ['rel', OVAL],
    ['dark', 'M-15,-14.5 C-8.5,-21 8.5,-21 15,-14.5 L15,-11 C8.5,-17.5 -8.5,-17.5 -15,-11 Z'],
  ],
  'medieval-U': [
    ['dark', SHOULDERS],
    ['dark', 'M-54,54 L-54,40 C-47,27 -31,20 -14,18 L-4,18 C4,26 10,38 12,54 Z'],
    ['rel', 'M-3.5,21 a3.5,3.5 0 1,0 7,0 a3.5,3.5 0 1,0 -7,0 Z'],
    ['mid', NECK],
    ['mid', HEAD],
  ],

  /* before 500: curls, a laurel wreath and a toga; hair bound up with a diadem; a toga
     and a fillet */
  'ancient-M': [
    ['mid', SHOULDERS],
    ['dark', 'M-31,25.5 C-14,29.5 4,37.5 16,54 L7,54 C-3,43 -17,35 -35,32.5 Z'],
    ['rel', NECK],
    ['rel', HEAD],
    ['dark', BEARD],
    ['dark', 'M-15,-3.5 C-17,-10 -15,-18 -12,-20 C-11,-25 -5,-27 -2,-25.5 C1,-28 7,-27 9,-24 C13,-24 16,-19 15,-14 C17,-10 16,-6 14.6,-3.5 C13,-12 8,-17 0,-17 C-8,-17 -13,-12 -15,-3.5 Z'],
    ['mid', 'M-16,-11.5 C-11,-19 11,-19 16,-11.5 L15,-9 C10,-15.5 -10,-15.5 -15,-9 Z'],
  ],
  'ancient-F': [
    ['mid', SHOULDERS],
    ['cut', 'M-16,20 C-8,28 -2,30 0,36 M16,20 C8,28 2,30 0,36'],
    ['rel', NECK],
    ['rel', HEAD],
    ['dark', 'M-6.5,-27.5 a6.5,6.5 0 1,0 13,0 a6.5,6.5 0 1,0 -13,0 Z'],
    ['dark', 'M-15.2,-2 C-17,-17 -9,-24 0,-24 C9,-24 17,-17 15.2,-2 C14.2,2.5 12.6,2.5 12.6,-2 C12,-10 8,-15 0,-15.5 C-8,-15 -12,-10 -12.6,-2 C-12.6,2.5 -14.2,2.5 -15.2,-2 Z'],
    ['mid', 'M-12.5,-17.5 C-6,-21.5 6,-21.5 12.5,-17.5 L11.5,-15 C5.5,-18.5 -5.5,-18.5 -11.5,-15 Z'],
  ],
  'ancient-U': [
    ['dark', SHOULDERS],
    ['dark', 'M-31,25.5 C-14,29.5 4,37.5 16,54 L7,54 C-3,43 -17,35 -35,32.5 Z'],
    ['mid', NECK],
    ['mid', HEAD],
    ['mid', 'M-14.6,-10 C-8,-15.5 8,-15.5 14.6,-10 L14.4,-7.5 C8,-13 -8,-13 -14.4,-7.5 Z'],
  ],
};

/** every face's symbol id */
export const FACE_IDS: string[] = FACE_PERIODS.flatMap((p) => (['M', 'F', 'U'] as const).map((s) => `face-${p.id}-${s}`));

/** A face in its medallion, outside the tree (the panel, a tooltip, search): an inline
 *  SVG of `size` px using the scene's symbols. `tier` dots the ring for tradition and legend. */
export function Medal({ face, size, tier, className = '' }: { face: string; size: number; tier?: string; className?: string }) {
  return (
    <svg className={`medal-icon person tier-${tier ?? 'none'} ${className}`} width={size} height={size} viewBox="-30 -30 60 60" aria-hidden="true">
      <circle className="medal-bg" r={28} />
      <use href={`#${face}`} x={-28} y={-28} width={56} height={56} />
      <circle className="medal-ring" r={28} />
    </svg>
  );
}

/** The faces, defined once for the whole tree: put inside the scene's <defs>. */
export function FaceDefs() {
  return (
    <>
      <clipPath id="face-clip">
        <circle r="50" />
      </clipPath>
      {FACE_IDS.map((id) => (
        <symbol key={id} id={id} viewBox="-50 -50 100 100" overflow="hidden">
          <g clipPath="url(#face-clip)">
            {/* the bust fills the medallion: the head a little above the centre, the
                shoulders cut off by the frame */}
            <g transform="translate(0 13) scale(1.5)">
              {FACES[id.slice(5) as keyof typeof FACES].map(([tone, d], i) => (
                <path key={i} className={`f-${tone}`} d={d} />
              ))}
            </g>
          </g>
        </symbol>
      ))}
    </>
  );
}
