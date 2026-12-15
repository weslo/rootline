import { z } from 'zod';

/* ------------------------------------------------------------------ enums */

export const AUDIENCES = ['public', 'family', 'private'] as const;
export const Audience = z.enum(AUDIENCES);
export type Audience = z.infer<typeof Audience>;

/** Confidence tiers, strongest first. */
export const TIERS = ['documented', 'published', 'compiled', 'tradition', 'legend'] as const;
export const Tier = z.enum(TIERS);
export type Tier = z.infer<typeof Tier>;
export const tierRank = (t: Tier) => TIERS.indexOf(t); // 0 = strongest

export const CLAIM_KINDS = [
  'birth', 'death', 'marriage', 'burial', 'residence', 'name', 'occupation',
  'office', 'military', 'immigration', 'parentage', 'other',
] as const;
export const ClaimKind = z.enum(CLAIM_KINDS);
export type ClaimKind = z.infer<typeof ClaimKind>;

export const ClaimStatus = z.enum(['preferred', 'alternate', 'disputed']);
export type ClaimStatus = z.infer<typeof ClaimStatus>;

export const SOURCE_KINDS = [
  'original-record', 'vital-record', 'published-genealogy', 'journal',
  'lineage-application', 'compiled-tree', 'family-summary', 'tradition', 'legend',
] as const;
export const SourceKind = z.enum(SOURCE_KINDS);
export type SourceKind = z.infer<typeof SourceKind>;

export const RelQualifier = z.enum(['biological', 'adopted', 'step', 'probable', 'unknown']);
export type RelQualifier = z.infer<typeof RelQualifier>;

export const Sex = z.enum(['M', 'F', 'U']);
export type Sex = z.infer<typeof Sex>;

/* --------------------------------------------------------------- records */

export const NameEntry = z.object({
  value: z.string(),
  type: z.enum(['birth', 'married', 'alias', 'title', 'as-recorded']).optional(),
  note: z.string().optional(),
});
export type NameEntry = z.infer<typeof NameEntry>;

export const Person = z.object({
  id: z.string(),
  displayName: z.string(),
  names: z.array(NameEntry).default([]),
  sex: Sex.optional(),
  living: z.boolean().optional(),
  audience: Audience.optional(),
  tags: z.array(z.string()).default([]),
  mediaIds: z.array(z.string()).default([]),
  identifiers: z.record(z.string(), z.string()).optional(),
  placeholderName: z.boolean().optional(),
  note: z.string().optional(),
  /** import keys that were mapped onto this canonical id */
  keys: z.array(z.string()).default([]),
});
export type Person = z.infer<typeof Person>;

export const Relationship = z.object({
  id: z.string(),
  type: z.enum(['parent-child', 'partner']),
  /** parent-child: a = parent, b = child. partner: a/b sorted. */
  a: z.string(),
  b: z.string(),
  qualifier: RelQualifier.default('biological'),
});
export type Relationship = z.infer<typeof Relationship>;

export const Citation = z.object({
  sourceId: z.string(),
  locator: z.string().optional(),
  quote: z.string().optional(),
  mediaId: z.string().optional(),
  note: z.string().optional(),
});
export type Citation = z.infer<typeof Citation>;

export const Claim = z.object({
  id: z.string(),
  subject: z.string(),
  kind: ClaimKind,
  date: z.string().optional(),
  place: z.string().optional(),
  value: z.string().optional(),
  citations: z.array(Citation).default([]),
  /** explicit tier; otherwise derived from the best citation's source */
  confidence: Tier.optional(),
  status: ClaimStatus.optional(),
  note: z.string().optional(),
  /** e.g. a reviewer's margin note: "Weak – 'probable'" */
  qualifierNote: z.string().optional(),
  audience: Audience.optional(),
  /** where it came from: layer file, for reports */
  origin: z.string().optional(),
});
export type Claim = z.infer<typeof Claim>;

export const Source = z.object({
  id: z.string(),
  title: z.string(),
  kind: SourceKind,
  abbreviation: z.string().optional(),
  author: z.string().optional(),
  repository: z.string().optional(),
  year: z.union([z.string(), z.number()]).optional(),
  url: z.string().optional(),
  notes: z.string().optional(),
  status: z.enum(['draft', 'approved']).optional(),
  /** override the tier this source confers */
  tier: Tier.optional(),
  audience: Audience.optional(),
  /** media items that reproduce this source (e.g. scanned pages) */
  media: z.array(z.string()).optional(),
});
export type Source = z.infer<typeof Source>;

/** bbox as fractions of the (auto-oriented) image: [x, y, w, h] in 0..1 */
export const BBox = z.tuple([z.number(), z.number(), z.number(), z.number()]);
export type BBox = z.infer<typeof BBox>;

export const MediaRegion = z.object({
  id: z.string().optional(),
  label: z.string(),
  kind: z.enum(['line', 'signature', 'caption', 'seal', 'other']).default('other'),
  text: z.string().optional(),
  bbox: BBox,
});
export type MediaRegion = z.infer<typeof MediaRegion>;

export const Media = z.object({
  id: z.string(),
  file: z.string(),
  kind: z.enum(['document', 'photo', 'portrait', 'audio']),
  title: z.string(),
  date: z.string().optional(),
  caption: z.string().optional(),
  credit: z.string().optional(),
  transcription: z.string().optional(),
  transcriptionStatus: z.enum(['none', 'draft', 'reviewed']).default('none'),
  regions: z.array(MediaRegion).default([]),
  audience: Audience.optional(),
  /** people this item is about; with a confidence for the attribution */
  about: z.array(z.object({ id: z.string(), attribution: RelQualifier.or(z.literal('certain')).default('certain') })).default([]),
});
export type Media = z.infer<typeof Media>;

export const Place = z.object({
  id: z.string(),
  name: z.string(),
  parts: z.array(z.string()).default([]),
  lat: z.number().optional(),
  lng: z.number().optional(),
});
export type Place = z.infer<typeof Place>;

export const Story = z.object({
  id: z.string(),
  about: z.array(z.string()).default([]),
  title: z.string(),
  markdown: z.string(),
  author: z.string().optional(),
  audience: Audience.optional(),
});
export type Story = z.infer<typeof Story>;

export const ReviewItem = z.object({
  id: z.string(),
  about: z.array(z.string()).default([]),
  kind: z.enum(['judgment', 'transcription', 'attribution', 'conflict', 'validator', 'privacy']),
  text: z.string(),
  status: z.enum(['open', 'answered']).default('open'),
  answer: z.string().optional(),
});
export type ReviewItem = z.infer<typeof ReviewItem>;

/** The normalized, merged dataset (before resolution). */
export interface Dataset {
  people: Map<string, Person>;
  relationships: Map<string, Relationship>;
  claims: Map<string, Claim>;
  sources: Map<string, Source>;
  media: Map<string, Media>;
  places: Map<string, Place>;
  stories: Map<string, Story>;
  review: Map<string, ReviewItem>;
  /** problems found while loading (bad references, schema errors) */
  loadIssues: Array<{ file: string; message: string; severity: 'error' | 'warning' }>;
  /** import key → canonical id */
  keyMap: Map<string, string>;
  /** keys minted during this load (not yet in matches.yaml) */
  minted: Map<string, string>;
}
