/**
 * The JSON bundle the viewer loads. Produced by `rootline build`/`dev`.
 * Everything here has already passed privacy filtering for its audience.
 */
import type { Badge, Era, IntroConfig, Palette } from './config';
import type { ClaimKind, ClaimStatus, MediaRegion, ReviewItem, Sex, SourceKind, Tier } from './records';

export interface BundleDate {
  /** display text, e.g. "c. 1761/62", "9 Dec 1924", "1951" */
  text: string;
  year?: number;
  estimated?: boolean;
  place?: string;
}

export interface BundlePerson {
  id: string;
  name: string;
  /** e.g. "Rufus" for compact cards */
  given?: string;
  surname?: string;
  otherNames: string[];
  sex?: Sex;
  living: boolean;
  placeholder: boolean;
  tags: string[];
  /** birth year used for layout (claimed or estimated) */
  layoutYear?: number;
  yearEstimated: boolean;
  birth?: BundleDate;
  death?: BundleDate;
  /** shortest generation distance from root via preferred parents (root = 0) */
  generation?: number;
  /** number of distinct preferred-line paths from root (pedigree collapse) */
  paths: number;
  /** tree = on the preferred tree; alternate = only via alternate parentage; detached */
  reach: 'tree' | 'alternate' | 'detached';
  /** "9th great-grandfather" */
  relation?: string;
  /** e.g. "via the alternate parents of Cora Fenwick" */
  relationNote?: string;
  /** tier of the parentage link that connects them to the tree */
  tier: Tier;
  citationCount: number;
  claimIds: string[];
  mediaIds: string[];
  storyIds: string[];
  conflicts: number;
  hasDocuments: boolean;
  identifiers?: Record<string, string>;
}

export interface BundleRelationship {
  id: string;
  type: 'parent-child' | 'partner';
  a: string;
  b: string;
  qualifier: string;
  status: ClaimStatus;
  tier: Tier;
  claimIds: string[];
  citationCount: number;
}

export interface BundleCitation {
  sourceId: string;
  locator?: string;
  quote?: string;
  mediaId?: string;
  note?: string;
}

export interface BundleClaim {
  id: string;
  subject: string;
  kind: ClaimKind;
  date?: string;
  dateText?: string;
  sortKey?: number;
  place?: string;
  value?: string;
  tier: Tier;
  status: ClaimStatus;
  /** a non-preferred claim that disagrees with the preferred one */
  conflicting?: boolean;
  note?: string;
  qualifierNote?: string;
  citations: BundleCitation[];
}

export interface BundleSource {
  id: string;
  title: string;
  kind: SourceKind;
  abbreviation?: string;
  author?: string;
  repository?: string;
  year?: string | number;
  url?: string;
  notes?: string;
  status?: 'draft' | 'approved';
  tier: Tier;
  media?: string[];
}

export interface BundleMedia {
  id: string;
  kind: 'document' | 'photo' | 'portrait' | 'audio';
  title: string;
  date?: string;
  caption?: string;
  credit?: string;
  /** relative URLs */
  src: string;
  thumb: string;
  full?: string;
  width: number;
  height: number;
  transcription?: string;
  transcriptionStatus: 'none' | 'draft' | 'reviewed';
  regions: MediaRegion[];
  about: Array<{ id: string; attribution: string }>;
}

export interface BundleStory {
  id: string;
  about: string[];
  title: string;
  markdown: string;
  author?: string;
}

export interface BundleFinding {
  severity: 'error' | 'warning' | 'info';
  code: string;
  subjects: string[];
  message: string;
}

export interface Bundle {
  version: 1;
  meta: {
    title: string;
    subtitle?: string;
    rootId: string;
    audience: 'public' | 'family';
    target: 'static' | 'artifact' | 'dev';
    generatedAt: string;
    eras: Era[];
    palette: Palette;
    fonts?: { display?: string; text?: string };
    intro?: IntroConfig;
    badges: Record<string, Badge>;
    pinned: string[];
    collapseDepth: number;
    counts: { people: number; claims: number; sources: number; media: number };
  };
  people: BundlePerson[];
  relationships: BundleRelationship[];
  claims: BundleClaim[];
  sources: BundleSource[];
  media: BundleMedia[];
  stories: BundleStory[];
  review: ReviewItem[];
  findings: BundleFinding[];
}
