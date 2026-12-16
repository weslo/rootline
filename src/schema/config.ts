import { z } from 'zod';

export const Era = z.object({
  id: z.string(),
  label: z.string(),
  /** inclusive lower bound (birth year); omit for "everything earlier" */
  from: z.number().optional(),
  /** exclusive upper bound */
  to: z.number().optional(),
  /** visual treatment of the stratum */
  mist: z.boolean().optional(),
});
export type Era = z.infer<typeof Era>;

export const Palette = z.object({
  surface: z.string(),
  ink: z.string(),
  inkSoft: z.string(),
  accent: z.string(),
  accentSoft: z.string(),
  gold: z.string(),
  card: z.string(),
  cardInk: z.string(),
  /** stratum colours, top (recent) → bottom (deep) */
  strata: z.array(z.string()),
  mist: z.string(),
  documented: z.string(),
  published: z.string(),
  compiled: z.string(),
  tradition: z.string(),
  legend: z.string(),
});
export type Palette = z.infer<typeof Palette>;

export const ThemeConfig = z.object({
  palette: Palette.partial().optional(),
  fonts: z.object({ display: z.string().optional(), text: z.string().optional() }).optional(),
  eras: z.array(Era).optional(),
});
export type ThemeConfig = z.infer<typeof ThemeConfig>;

export const Badge = z.object({
  label: z.string(),
  short: z.string().optional(),
  color: z.string().optional(),
  description: z.string().optional(),
});
export type Badge = z.infer<typeof Badge>;

export const RootlineConfig = z.object({
  title: z.string(),
  subtitle: z.string().optional(),
  root: z.string(),
  /** data folder (base/, overlay/, matches.yaml); relative to the config file */
  data: z.string().default('data'),
  /** media folder; relative to the config file */
  media: z.string().default('media'),
  theme: ThemeConfig.optional(),
  badges: z.record(z.string(), Badge).default({}),
  privacy: z
    .object({
      livingYears: z.number().default(110),
      /** default audience for people who are not living */
      deceasedAudience: z.enum(['public', 'family', 'private']).default('public'),
    })
    .default({ livingYears: 110, deceasedAudience: 'public' }),
  /** text for <meta name="claude:search"> on the artifact target */
  searchDescription: z.string().optional(),
  /** a pinned "today" for reproducible builds (ISO date) */
  today: z.string().optional(),
});
export type RootlineConfig = z.infer<typeof RootlineConfig>;
export type RootlineConfigInput = z.input<typeof RootlineConfig>;

export function defineConfig(c: RootlineConfigInput): RootlineConfigInput {
  return c;
}

export const DEFAULT_ERAS: Era[] = [
  { id: 'c21', label: '21st century', from: 2000 },
  { id: 'c20', label: '20th century', from: 1900, to: 2000 },
  { id: 'c19', label: '19th century', from: 1800, to: 1900 },
  { id: 'c18', label: '18th century', from: 1700, to: 1800 },
  { id: 'c17', label: '17th century', from: 1600, to: 1700 },
  { id: 'c16', label: '16th century', from: 1500, to: 1600 },
  { id: 'late-medieval', label: 'Late medieval', from: 1300, to: 1500 },
  { id: 'medieval', label: 'Medieval', from: 1000, to: 1300 },
  { id: 'early-medieval', label: 'Early medieval', from: 500, to: 1000 },
  { id: 'legend', label: 'Legend', to: 500, mist: true },
];

export const DEFAULT_PALETTE: Palette = {
  // reading surfaces (panel, tooltips, search): polished dark stone, lettered pale
  surface: '#1a1d20',
  ink: '#e9e5dc',
  inkSoft: '#b1b8bc',
  // gold leaf: the person opened and the line to them; gold for words on dark stone,
  // and its wash behind a marked row
  accent: '#dcb862',
  accentSoft: '#3a3427',
  gold: '#d4ae55',
  // name plates: black granite set into the slate, lettered pale
  card: '#16191c',
  cardInk: '#ece8de',
  // the strata, top (recent) to bottom (deep): blue-grey slate, deep slate,
  // brownstone, granite, weathered stone into the legend mist
  strata: ['#424b53', '#3d454d', '#373f46', '#323940', '#2d3439', '#36322e', '#312e2b', '#2b2a29', '#252628', '#1f2124'],
  mist: '#8d97a0',
  // line colours on slate, strongest to weakest evidence
  documented: '#f4f2ec',
  published: '#cfd4d6',
  compiled: '#aab2b7',
  tradition: '#9aa3a8',
  legend: '#86909a',
};
