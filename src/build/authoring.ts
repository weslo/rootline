/**
 * The on-disk authoring format for layer files (YAML). Friendlier than the
 * normalized records: facts, marriages and parents can be written inline on
 * a person, and citations can be a bare source id.
 */
import { z } from 'zod';
import { Audience, ClaimKind, ClaimStatus, RelQualifier, Sex, SourceKind, Tier, BBox } from '../schema/records';

export const CiteIn = z.union([
  z.string(),
  z
    .object({
      source: z.string(),
      locator: z.union([z.string(), z.number()]).optional(),
      quote: z.string().optional(),
      media: z.string().optional(),
      note: z.string().optional(),
    })
    .strict(),
]);
export type CiteIn = z.infer<typeof CiteIn>;

const IdIn = z.union([z.string(), z.number()]).transform((v) => String(v));

const DateIn = z.union([z.string(), z.number()]).transform((v) => String(v));

export const FactIn = z
  .object({
    id: z.string().optional(),
    kind: ClaimKind,
    date: DateIn.optional(),
    place: z.string().optional(),
    value: z.string().optional(),
    status: ClaimStatus.optional(),
    confidence: Tier.optional(),
    note: z.string().optional(),
    qualifierNote: z.string().optional(),
    audience: Audience.optional(),
    cite: z.array(CiteIn).default([]),
  })
  .strict();
export type FactIn = z.infer<typeof FactIn>;

export const MarriageIn = z
  .object({
    id: z.string().optional(),
    spouse: IdIn,
    date: DateIn.optional(),
    place: z.string().optional(),
    status: ClaimStatus.optional(),
    confidence: Tier.optional(),
    note: z.string().optional(),
    audience: Audience.optional(),
    cite: z.array(CiteIn).default([]),
    /** record the partnership without a marriage claim */
    noClaim: z.boolean().optional(),
  })
  .strict();

export const ParentsIn = z
  .object({
    father: IdIn.optional(),
    mother: IdIn.optional(),
    qualifier: RelQualifier.optional(),
    status: ClaimStatus.optional(),
    confidence: Tier.optional(),
    note: z.string().optional(),
    qualifierNote: z.string().optional(),
    cite: z.array(CiteIn).default([]),
  })
  .strict();
export type ParentsIn = z.infer<typeof ParentsIn>;

export const PersonIn = z
  .object({
    id: z.union([z.string(), z.number()]).transform((v) => String(v)),
    name: z.string().optional(),
    names: z
      .array(
        z.union([
          z.string(),
          z.object({ value: z.string(), type: z.enum(['birth', 'married', 'alias', 'title', 'as-recorded']).optional(), note: z.string().optional() }).strict(),
        ]),
      )
      .optional(),
    sex: Sex.optional(),
    living: z.boolean().optional(),
    audience: Audience.optional(),
    tags: z.array(z.string()).optional(),
    media: z.array(z.string()).optional(),
    identifiers: z.record(z.string(), z.union([z.string(), z.number()]).transform((v) => String(v))).optional(),
    placeholder: z.boolean().optional(),
    note: z.string().optional(),
    sameAs: z.array(z.union([z.string(), z.number()]).transform((v) => String(v))).optional(),
    facts: z.array(FactIn).optional(),
    marriages: z.array(MarriageIn).optional(),
    parents: z.union([ParentsIn, z.array(ParentsIn)]).optional(),
  })
  .strict();
export type PersonIn = z.infer<typeof PersonIn>;

export const ParentLinkIn = ParentsIn.extend({ child: z.union([z.string(), z.number()]).transform((v) => String(v)) }).strict();

export const ClaimIn = z
  .object({
    id: z.string(),
    subject: IdIn,
    kind: ClaimKind,
    date: DateIn.optional(),
    place: z.string().optional(),
    value: z.string().optional(),
    status: ClaimStatus.optional(),
    confidence: Tier.optional(),
    note: z.string().optional(),
    qualifierNote: z.string().optional(),
    audience: Audience.optional(),
    cite: z.array(CiteIn).default([]),
  })
  .strict();

export const OverrideIn = z
  .object({
    claim: z.string(),
    status: ClaimStatus.optional(),
    confidence: Tier.optional(),
    note: z.string().optional(),
    audience: Audience.optional(),
  })
  .strict();

export const SourceIn = z
  .object({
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
    tier: Tier.optional(),
    audience: Audience.optional(),
    media: z.array(z.string()).optional(),
  })
  .strict();

export const MediaIn = z
  .object({
    id: z.string(),
    file: z.string(),
    kind: z.enum(['document', 'photo', 'portrait', 'audio']),
    title: z.string(),
    date: DateIn.optional(),
    caption: z.string().optional(),
    credit: z.string().optional(),
    transcription: z.string().optional(),
    transcriptionStatus: z.enum(['none', 'draft', 'reviewed']).optional(),
    regions: z
      .array(
        z
          .object({
            id: z.string().optional(),
            label: z.string(),
            kind: z.enum(['line', 'signature', 'caption', 'seal', 'other']).optional(),
            text: z.string().optional(),
            bbox: BBox,
          })
          .strict(),
      )
      .optional(),
    audience: Audience.optional(),
    about: z
      .array(
        z.union([
          z.string(),
          z.object({ id: z.string(), attribution: z.enum(['certain', 'biological', 'adopted', 'step', 'probable', 'unknown']).optional() }).strict(),
        ]),
      )
      .optional(),
  })
  .strict();

export const StoryIn = z
  .object({
    id: z.string(),
    title: z.string(),
    about: z.array(z.string()).default([]),
    markdown: z.string(),
    author: z.string().optional(),
    audience: Audience.optional(),
  })
  .strict();

export const PlaceIn = z
  .object({
    id: z.string(),
    name: z.string(),
    parts: z.array(z.string()).optional(),
    lat: z.number().optional(),
    lng: z.number().optional(),
  })
  .strict();

export const ReviewIn = z
  .object({
    id: z.string(),
    about: z.array(z.string()).default([]),
    kind: z.enum(['judgment', 'transcription', 'attribution', 'conflict', 'validator', 'privacy']),
    text: z.string(),
    status: z.enum(['open', 'answered']).optional(),
    answer: z.string().optional(),
  })
  .strict();

export const LayerFile = z
  .object({
    /** namespace for bare person ids in base layers, e.g. "chart" */
    importer: z.string().optional(),
    description: z.string().optional(),
    sources: z.array(SourceIn).optional(),
    places: z.array(PlaceIn).optional(),
    people: z.array(PersonIn).optional(),
    parents: z.array(ParentLinkIn).optional(),
    claims: z.array(ClaimIn).optional(),
    overrides: z.array(OverrideIn).optional(),
    media: z.array(MediaIn).optional(),
    stories: z.array(StoryIn).optional(),
    review: z.array(ReviewIn).optional(),
  })
  .strict();
export type LayerFile = z.infer<typeof LayerFile>;

/** matches.yaml: canonical id → import keys */
export const MatchesFile = z.record(z.string(), z.array(z.union([z.string(), z.number()]).transform((v) => String(v))).nullable());
