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

export const IntroConfig = z.object({
  featured: z.string(),
  message: z.string(),
  submessage: z.string().optional(),
  /** where the camera descends to; default: deepest ancestor */
  descendTo: z.string().optional(),
  /** a line to light up on the way back up, deepest first or any order */
  returnAlong: z.array(z.string()).optional(),
  enabled: z.boolean().default(true),
});
export type IntroConfig = z.infer<typeof IntroConfig>;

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
  intro: IntroConfig.optional(),
  theme: ThemeConfig.optional(),
  badges: z.record(z.string(), Badge).default({}),
  /** people whose ancestor lines stay expanded */
  pinned: z.array(z.string()).default([]),
  /** generations shown before branches start collapsed */
  collapseDepth: z.number().default(8),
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
  surface: '#f3e9d6',
  ink: '#2b2118',
  inkSoft: '#6b5a48',
  accent: '#b0412e',
  accentSoft: '#e7b9a5',
  gold: '#c8963e',
  card: '#fbf5e9',
  cardInk: '#2b2118',
  strata: ['#efe2c8', '#e3cfa9', '#d2b689', '#b8946a', '#8f6c4c', '#6a4e39', '#4a3a33', '#33293a', '#241f33', '#1a1828'],
  mist: '#c9c4d8',
  documented: '#2f5d50',
  published: '#3d5a80',
  compiled: '#8a6a3b',
  tradition: '#8c5a7a',
  legend: '#7d7a99',
};
