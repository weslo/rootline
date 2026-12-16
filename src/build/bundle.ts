/**
 * Model → viewer bundle, with privacy applied for the requested audience.
 *  - living people: family audience by default, birth year only, no birth place
 *  - --audience public: everything not explicitly or by default public is dropped
 *  - review items and validator findings never leave a family build
 */
import { formatGenDate } from '../schema/gendate';
import type { Audience } from '../schema/records';
import type {
  Bundle, BundleClaim, BundleMedia, BundlePerson, BundleRelationship, BundleSource,
} from '../schema/bundle';
import { DEFAULT_ERAS, DEFAULT_PALETTE, type RootlineConfig } from '../schema/config';
import { claimTier, type Model, sourceTier } from './model';
import type { Finding } from '../validate';

export type BuildAudience = 'public' | 'family';
export type BuildTarget = 'static' | 'artifact' | 'dev';

const allowed = (a: Audience, build: BuildAudience) => (build === 'family' ? a !== 'private' : a === 'public');
const strictest = (...as: Audience[]): Audience => (as.includes('private') ? 'private' : as.includes('family') ? 'family' : 'public');

const ROMAN = /^(?:[ivxlc]+|jr|sr|i{1,3})$/i;

export function splitName(name: string): { given?: string; surname?: string } {
  const stem = name.split(',')[0].replace(/\([^)]*\)/g, ' ').replace(/["“”]/g, ' ').replace(/\b(Capt|Rev|Dr|Sir|Lt|Col|Esq|Mrs|Mr)\.?\b/g, ' ').trim();
  const tokens = stem.split(/\s+/).filter((t) => t && !ROMAN.test(t) && !/^(of|de|the|du|van|von|la|le)$/i.test(t) && !/^[?]$/.test(t));
  if (tokens.length < 2) return { given: tokens[0] };
  // a byname is no surname: "Oswy the Lantern-Bearer", "John of Gaunt", "Brannoc of the Long Ships"
  if (/\s(the|of)\s/i.test(stem)) return { given: tokens[0] };
  return { given: tokens[0], surname: tokens[tokens.length - 1] };
}

export interface MediaOutput {
  src: string;
  thumb: string;
  full?: string;
  width: number;
  height: number;
}

export interface MakeBundleOptions {
  audience: BuildAudience;
  target: BuildTarget;
  findings: Finding[];
  /** processed media by id (built separately so dev and build share it) */
  mediaOut: Map<string, MediaOutput>;
  now?: Date;
}

export function personAudience(m: Model, cfg: RootlineConfig, id: string): Audience {
  const p = m.ds.people.get(id)!;
  if (p.audience) return p.audience;
  return m.derived.get(id)?.living ? 'family' : cfg.privacy.deceasedAudience;
}

export function includedMediaIds(m: Model, cfg: RootlineConfig, audience: BuildAudience): string[] {
  const out: string[] = [];
  for (const md of m.ds.media.values()) {
    const a = md.audience ?? 'family';
    if (!allowed(a, audience)) continue;
    // media about only excluded people is dropped too
    const aboutOk = !md.about.length || md.about.some((x) => m.ds.people.has(x.id) && allowed(personAudience(m, cfg, x.id), audience));
    if (aboutOk) out.push(md.id);
  }
  return out;
}

export function makeBundle(m: Model, cfg: RootlineConfig, opts: MakeBundleOptions): Bundle {
  const { ds } = m;
  const aud = opts.audience;

  /* people */
  const pAud = new Map<string, Audience>();
  for (const id of ds.people.keys()) pAud.set(id, personAudience(m, cfg, id));
  const includedPeople = new Set([...ds.people.keys()].filter((id) => allowed(pAud.get(id)!, aud)));
  if (!includedPeople.has(m.rootId) && aud === 'public') {
    // the root is usually living; a public build is rooted at the nearest public ancestor
  }

  /* media ids first: sources may point at them */
  const mediaIdsEarly = new Set(includedMediaIds(m, cfg, aud).filter((id) => opts.mediaOut.has(id)));

  /* sources */
  const sources: BundleSource[] = [];
  const includedSources = new Set<string>();
  for (const s of ds.sources.values()) {
    if (!allowed(s.audience ?? 'public', aud)) continue;
    includedSources.add(s.id);
    sources.push({
      id: s.id, title: s.title, kind: s.kind, abbreviation: s.abbreviation, author: s.author, repository: s.repository,
      year: s.year, url: s.url, notes: s.notes, status: s.status, tier: sourceTier(s),
      media: s.media?.filter((id) => mediaIdsEarly.has(id)),
    });
  }

  /* media */
  const mediaIds = new Set(includedMediaIds(m, cfg, aud).filter((id) => opts.mediaOut.has(id)));
  const media: BundleMedia[] = [];
  for (const id of mediaIds) {
    const md = ds.media.get(id)!;
    const out = opts.mediaOut.get(id)!;
    media.push({
      id, kind: md.kind, title: md.title, date: md.date, caption: md.caption, credit: md.credit,
      src: out.src, thumb: out.thumb, full: out.full, width: out.width, height: out.height,
      transcription: md.transcription, transcriptionStatus: md.transcriptionStatus, regions: md.regions,
      about: md.about.filter((a) => includedPeople.has(a.id)),
    });
  }

  /* claims */
  const conflictingIds = new Set(m.conflicts.flatMap((c) => c.others));
  const living = (id: string) => !!m.derived.get(id)?.living;
  const claims: BundleClaim[] = [];
  const claimIdsBySubject = new Map<string, string[]>();
  for (const c of m.claims.values()) {
    const rel = m.rels.get(c.subject);
    const people = rel ? [rel.a, rel.b] : [c.subject];
    if (!people.every((p) => includedPeople.has(p))) continue;
    const a = c.audience ?? strictest(...people.map((p) => pAud.get(p)!));
    if (!allowed(a, aud)) continue;
    let date = c.date;
    let dateText = c.parsed ? formatGenDate(c.parsed) : c.date;
    let place = c.place;
    if (people.some(living)) {
      // living people: dates shown as years only; no birth place
      date = c.parsed?.year !== undefined ? String(c.parsed.year) : c.date ? undefined : undefined;
      dateText = c.parsed ? formatGenDate(c.parsed, { yearOnly: true }) : undefined;
      if (c.kind === 'birth') place = undefined;
    }
    const citations = c.citations
      .filter((x) => includedSources.has(x.sourceId))
      .map((x) => ({ ...x, mediaId: x.mediaId && mediaIds.has(x.mediaId) ? x.mediaId : undefined }));
    claims.push({
      id: c.id, subject: c.subject, kind: c.kind, date, dateText, sortKey: c.parsed?.sortKey, place, value: c.value,
      tier: c.tier, status: c.status, conflicting: conflictingIds.has(c.id) || undefined,
      note: c.note, qualifierNote: c.qualifierNote, citations,
    });
    for (const p of people) {
      if (!claimIdsBySubject.has(p)) claimIdsBySubject.set(p, []);
      claimIdsBySubject.get(p)!.push(c.id);
    }
  }
  const includedClaims = new Set(claims.map((c) => c.id));

  /* relationships */
  const relationships: BundleRelationship[] = [];
  for (const r of m.rels.values()) {
    if (!includedPeople.has(r.a) || !includedPeople.has(r.b)) continue;
    const claimIds = r.claimIds.filter((id) => includedClaims.has(id));
    relationships.push({
      id: r.id, type: r.type, a: r.a, b: r.b, qualifier: r.qualifier, status: r.status, tier: r.tier, claimIds,
      citationCount: claimIds.reduce((n, id) => n + (m.claims.get(id)?.citations.length ?? 0), 0),
    });
  }

  /* conflicts per person */
  const conflictCount = new Map<string, number>();
  for (const c of m.conflicts) {
    const rel = m.rels.get(c.subject);
    for (const p of rel ? [rel.a, rel.b] : [c.subject]) conflictCount.set(p, (conflictCount.get(p) ?? 0) + 1);
  }

  /* stories */
  const stories = [...ds.stories.values()]
    .filter((s) => allowed(s.audience ?? 'family', aud) && s.about.some((p) => includedPeople.has(p)))
    .map((s) => ({ id: s.id, about: s.about.filter((p) => includedPeople.has(p)), title: s.title, markdown: s.markdown, author: s.author }));

  /* people */
  const people: BundlePerson[] = [];
  for (const id of includedPeople) {
    const p = ds.people.get(id)!;
    const d = m.derived.get(id)!;
    const est = m.estimates.get(id);
    const pref = m.preferred.get(id) ?? {};
    const isLiving = d.living;
    const birthC = pref.birth && includedClaims.has(pref.birth.id) ? pref.birth : undefined;
    const deathC = pref.death && includedClaims.has(pref.death.id) ? pref.death : undefined;
    const { given, surname } = splitName(p.displayName);
    const ownClaimIds = claimIdsBySubject.get(id) ?? [];
    const pMedia = p.mediaIds.filter((x) => mediaIds.has(x));
    people.push({
      id, name: p.displayName, given, surname,
      otherNames: p.names.map((n) => n.value).filter((v) => v !== p.displayName),
      sex: p.sex, living: isLiving, placeholder: !!p.placeholderName, tags: p.tags,
      layoutYear: est?.year, yearEstimated: est ? est.estimated : true,
      birth: birthC?.parsed
        ? { text: formatGenDate(birthC.parsed, { yearOnly: isLiving }), year: birthC.parsed.year, place: isLiving ? undefined : birthC.place }
        : est && !isLiving ? { text: `about ${est.year}`, year: est.year, estimated: true } : undefined,
      death: deathC ? { text: deathC.parsed ? formatGenDate(deathC.parsed) : deathC.date ?? '', year: deathC.parsed?.year, place: deathC.place } : undefined,
      generation: d.generation, paths: d.paths, reach: d.reach,
      tier: d.tier,
      citationCount: ownClaimIds.reduce((n, cid) => n + (m.claims.get(cid)?.citations.length ?? 0), 0),
      claimIds: ownClaimIds,
      mediaIds: pMedia,
      storyIds: stories.filter((s) => s.about.includes(id)).map((s) => s.id),
      conflicts: conflictCount.get(id) ?? 0,
      hasDocuments: pMedia.some((x) => ds.media.get(x)?.kind === 'document') || ownClaimIds.some((cid) => m.claims.get(cid)?.citations.some((c) => c.mediaId)),
      identifiers: p.identifiers,
    });
  }

  const eras = cfg.theme?.eras ?? DEFAULT_ERAS;
  const palette = { ...DEFAULT_PALETTE, ...(cfg.theme?.palette ?? {}) };

  return {
    version: 1,
    meta: {
      title: cfg.title, subtitle: cfg.subtitle, rootId: m.rootId, audience: aud, target: opts.target,
      generatedAt: (opts.now ?? new Date()).toISOString(), eras, palette, fonts: cfg.theme?.fonts,
      badges: cfg.badges,
      counts: { people: people.length, claims: claims.length, sources: sources.length, media: media.length },
    },
    people, relationships, claims, sources, media, stories,
    review: aud === 'family' ? [...ds.review.values()].filter((r) => r.about.every((p) => !ds.people.has(p) || includedPeople.has(p))) : [],
    findings: aud === 'family'
      ? opts.findings.filter((f) => f.code !== 'load').map((f) => ({ severity: f.severity, code: f.code, subjects: f.subjects.filter((s) => includedPeople.has(s)), message: f.message }))
      : [],
  };
}

/* ------------------------------------------------------------ privacy lint */

const PATTERNS: Array<[string, RegExp]> = [
  ['email address', /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i],
  ['phone number', /(?:\+?1[ .-]?)?\(?\b\d{3}\)?[ .-]\d{3}[ .-]\d{4}\b/],
  ['street address', /\b\d{1,5}\s+(?:[A-Z][a-z]+\s+){1,3}(?:Drive|Dr\.|Street|St\.|Road|Rd\.|Avenue|Ave\.|Lane|Ln\.|Court|Boulevard|Blvd\.|Terrace|Place|Way)(?=[\s,.]|$)/],
  ['P.O. box', /\bP\.?\s?O\.?\s+Box\s+\d+/i],
];

export interface PrivacyHit { path: string; kind: string; excerpt: string }

/** Scan every string in the bundle for contact-info patterns. */
export function privacyLint(b: unknown, allow: string[] = []): PrivacyHit[] {
  const hits: PrivacyHit[] = [];
  const walk = (v: unknown, p: string) => {
    if (typeof v === 'string') {
      for (const [kind, re] of PATTERNS) {
        const mm = re.exec(v);
        if (mm && !allow.some((a) => mm[0].includes(a))) hits.push({ path: p, kind, excerpt: mm[0] });
      }
    } else if (Array.isArray(v)) v.forEach((x, i) => walk(x, `${p}[${i}]`));
    else if (v && typeof v === 'object') for (const [k, x] of Object.entries(v)) if (k !== 'generatedAt') walk(x, `${p}.${k}`);
  };
  walk(b, '$');
  return hits;
}

export { claimTier };
