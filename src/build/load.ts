/**
 * Load a data folder:
 *   base/*.yaml        imported layers (keys namespaced by importer)
 *   overlay/**\/*.yaml curated layers (canonical ids)
 *   overlay/**\/*.md   stories with YAML frontmatter
 *   matches.yaml       canonical id → import keys
 * and produce one merged Dataset with canonical ids everywhere.
 */
import fs from 'node:fs';
import path from 'node:path';
import YAML from 'yaml';
import type { z } from 'zod';
import {
  type Citation, type Claim, type Dataset, type Media, type NameEntry, type Person, type Place,
  type Relationship, type ReviewItem, type Source, type Story,
} from '../schema/records';
import { parseGenDate } from '../schema/gendate';
import { CiteIn, LayerFile, MatchesFile, type ParentsIn, type PersonIn, StoryIn } from './authoring';
import {
  isImportKey, isValidCanonicalId, looksLikePlaceholder, mintPersonId, parentChildRelId, partnerRelId, UnionFind,
} from './ids';

interface LoadedFile {
  file: string; // relative path for messages
  stem: string; // used in generated claim ids
  layer: 'base' | 'overlay';
  data: LayerFile;
}

function listFiles(dir: string, exts: string[]): string[] {
  if (!fs.existsSync(dir)) return [];
  const out: string[] = [];
  const walk = (d: string) => {
    for (const e of fs.readdirSync(d, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
      const p = path.join(d, e.name);
      if (e.isDirectory()) walk(p);
      else if (exts.some((x) => e.name.toLowerCase().endsWith(x))) out.push(p);
    }
  };
  walk(dir);
  return out;
}

function formatZodError(err: z.ZodError): string {
  return err.issues
    .slice(0, 8)
    .map((i) => `${i.path.join('.') || '(root)'}: ${i.message}`)
    .join('; ');
}

function parseFrontmatter(text: string): { meta: unknown; body: string } {
  const m = /^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/.exec(text);
  if (!m) return { meta: {}, body: text };
  return { meta: YAML.parse(m[1]) ?? {}, body: m[2] };
}

export interface LoadOptions {
  /** data folder (contains base/, overlay/, matches.yaml) */
  dataDir: string;
}

export function loadDataset({ dataDir }: LoadOptions): Dataset {
  const ds: Dataset = {
    people: new Map(), relationships: new Map(), claims: new Map(), sources: new Map(), media: new Map(),
    places: new Map(), stories: new Map(), review: new Map(), loadIssues: [], keyMap: new Map(), minted: new Map(),
  };
  const issue = (file: string, message: string, severity: 'error' | 'warning' = 'error') => ds.loadIssues.push({ file, message, severity });

  /* ---------- read files ---------- */
  const files: LoadedFile[] = [];
  const storiesFromMd: Story[] = [];
  for (const layer of ['base', 'overlay'] as const) {
    const dir = path.join(dataDir, layer);
    for (const abs of listFiles(dir, ['.yaml', '.yml'])) {
      const rel = path.relative(dataDir, abs);
      let raw: unknown;
      try {
        raw = YAML.parse(fs.readFileSync(abs, 'utf8')) ?? {};
      } catch (e) {
        issue(rel, `YAML parse error: ${(e as Error).message}`);
        continue;
      }
      const parsed = LayerFile.safeParse(raw);
      if (!parsed.success) {
        issue(rel, `schema: ${formatZodError(parsed.error)}`);
        continue;
      }
      files.push({ file: rel, stem: path.basename(abs).replace(/\.ya?ml$/i, ''), layer, data: parsed.data });
    }
    if (layer === 'overlay') {
      for (const abs of listFiles(dir, ['.md'])) {
        const rel = path.relative(dataDir, abs);
        const { meta, body } = parseFrontmatter(fs.readFileSync(abs, 'utf8'));
        const s = StoryIn.safeParse({ id: path.basename(abs, '.md'), ...(meta as object), markdown: body.trim() });
        if (!s.success) issue(rel, `story frontmatter: ${formatZodError(s.error)}`);
        else storiesFromMd.push({ ...s.data, about: s.data.about });
      }
    }
  }

  /* ---------- key resolution ---------- */
  const qualify = (f: LoadedFile, id: string): string => {
    if (isImportKey(id)) return id;
    if (f.layer === 'base' && f.data.importer) return `${f.data.importer}:${id}`;
    return id;
  };

  // matches.yaml
  const matchesPath = path.join(dataDir, 'matches.yaml');
  const taken = new Set<string>();
  if (fs.existsSync(matchesPath)) {
    const parsed = MatchesFile.safeParse(YAML.parse(fs.readFileSync(matchesPath, 'utf8')) ?? {});
    if (!parsed.success) issue('matches.yaml', `schema: ${formatZodError(parsed.error)}`);
    else {
      for (const [canon, keys] of Object.entries(parsed.data)) {
        if (!isValidCanonicalId(canon)) issue('matches.yaml', `"${canon}" is not a valid canonical id ([a-z0-9-], not reserved)`);
        taken.add(canon);
        for (const k of keys ?? []) {
          const prev = ds.keyMap.get(k);
          if (prev && prev !== canon) issue('matches.yaml', `key ${k} is mapped to both ${prev} and ${canon}`);
          ds.keyMap.set(k, canon);
        }
      }
    }
  }

  // Note: canonical ids written in overlays are NOT reserved before minting.
  // An overlay entry whose id equals a minted id patches that person; that is
  // how overlays refer to imported people before matches.yaml is written.

  // gather import-key people (with sameAs groups) that need minting
  const uf = new UnionFind();
  const keyInfo = new Map<string, { name: string; year?: number }>();
  for (const f of files) {
    for (const p of f.data.people ?? []) {
      const key = qualify(f, p.id);
      if (!isImportKey(key)) continue;
      uf.find(key);
      const birth = p.facts?.find((x) => x.kind === 'birth');
      const year = parseGenDate(birth?.date)?.osYear ?? parseGenDate(birth?.date)?.year;
      if (!keyInfo.has(key) || (!keyInfo.get(key)!.name && p.name)) keyInfo.set(key, { name: p.name ?? '', year });
      for (const s of p.sameAs ?? []) uf.union(key, qualify(f, s));
    }
  }
  const groups = new Map<string, string[]>();
  for (const key of keyInfo.keys()) {
    const r = uf.find(key);
    if (!groups.has(r)) groups.set(r, []);
    groups.get(r)!.push(key);
  }
  // also include sameAs targets that have no own entry
  for (const [root, keys] of groups) {
    const mapped = keys.map((k) => ds.keyMap.get(k)).filter(Boolean) as string[];
    const distinct = [...new Set(mapped)];
    if (distinct.length > 1) {
      issue('matches.yaml', `keys ${keys.join(', ')} are marked the same person but map to ${distinct.join(' and ')}`, 'warning');
    }
    let canon = distinct[0];
    if (!canon) {
      const info = keyInfo.get(root)!;
      const fallback = root.replace(':', '-');
      canon = mintPersonId(info.name || 'person', info.year, taken, looksLikePlaceholder(info.name) ? fallback : undefined);
      for (const k of keys) ds.minted.set(k, canon);
    }
    for (const k of keys) if (!ds.keyMap.has(k)) ds.keyMap.set(k, canon);
  }

  const resolvePerson = (f: LoadedFile, raw: string, where: string): string | undefined => {
    const q = qualify(f, String(raw));
    if (isImportKey(q)) {
      const c = ds.keyMap.get(q);
      if (!c) {
        issue(f.file, `${where}: unknown person key "${q}"`);
        return undefined;
      }
      return c;
    }
    return q;
  };

  /* ---------- normalize ---------- */
  const toCitations = (f: LoadedFile, cites: Array<z.infer<typeof CiteIn>>): Citation[] =>
    cites.map((c) =>
      typeof c === 'string'
        ? { sourceId: c }
        : { sourceId: c.source, locator: c.locator === undefined ? undefined : String(c.locator), quote: c.quote, mediaId: c.media, note: c.note },
    );

  const addClaim = (f: LoadedFile, c: Claim) => {
    let id = c.id;
    let n = 2;
    while (ds.claims.has(id)) id = `${c.id}-${n++}`;
    ds.claims.set(id, { ...c, id, origin: f.file });
  };

  const ensureRel = (rel: Relationship): Relationship => {
    const existing = ds.relationships.get(rel.id);
    if (!existing) {
      ds.relationships.set(rel.id, rel);
      return rel;
    }
    // a non-default qualifier (probable, adopted, step...) wins over 'biological'
    if (existing.qualifier === 'biological' && rel.qualifier !== 'biological') existing.qualifier = rel.qualifier;
    return existing;
  };

  const ensurePerson = (id: string): Person => {
    let p = ds.people.get(id);
    if (!p) {
      p = { id, displayName: '', names: [], tags: [], mediaIds: [], keys: [] };
      ds.people.set(id, p);
    }
    return p;
  };

  const addParents = (f: LoadedFile, childRaw: string, childId: string, pin: ParentsIn, where: string) => {
    for (const role of ['father', 'mother'] as const) {
      const raw = pin[role];
      if (!raw) continue;
      const parentId = resolvePerson(f, raw, `${where} ${role}`);
      if (!parentId) continue;
      const parent = ensurePerson(parentId);
      if (!parent.sex) parent.sex = role === 'father' ? 'M' : 'F';
      const rel = ensureRel({
        id: parentChildRelId(parentId, childId),
        type: 'parent-child',
        a: parentId,
        b: childId,
        qualifier: pin.qualifier ?? 'biological',
      });
      addClaim(f, {
        id: `${f.stem}/${childRaw}/${role}:${raw}`,
        subject: rel.id,
        kind: 'parentage',
        citations: toCitations(f, pin.cite),
        confidence: pin.confidence,
        status: pin.status,
        note: pin.note,
        qualifierNote: pin.qualifierNote,
        value: role,
      });
    }
  };

  for (const f of files) {
    for (const s of f.data.sources ?? []) {
      if (ds.sources.has(s.id)) issue(f.file, `source "${s.id}" defined more than once`, 'warning');
      ds.sources.set(s.id, { ...s } as Source);
    }
    for (const pl of f.data.places ?? []) ds.places.set(pl.id, { ...pl, parts: pl.parts ?? [] } as Place);

    for (const pin of f.data.people ?? []) {
      const id = resolvePerson(f, pin.id, `person ${pin.id}`);
      if (!id) continue;
      if (!isImportKey(qualify(f, pin.id)) && !isValidCanonicalId(id)) {
        issue(f.file, `person id "${id}" is not a valid canonical id ([a-z0-9-], not reserved)`);
      }
      const p = ensurePerson(id);
      const key = qualify(f, pin.id);
      if (isImportKey(key) && !p.keys.includes(key)) p.keys.push(key);
      mergePersonFields(p, pin);

      const subjectRaw = pin.id;
      const counts = new Map<string, number>();
      for (const fact of pin.facts ?? []) {
        const n = counts.get(fact.kind) ?? 0;
        counts.set(fact.kind, n + 1);
        addClaim(f, {
          id: fact.id ?? `${f.stem}/${subjectRaw}/${fact.kind}${n ? `-${n + 1}` : ''}`,
          subject: id,
          kind: fact.kind,
          date: fact.date,
          place: fact.place,
          value: fact.value,
          citations: toCitations(f, fact.cite),
          confidence: fact.confidence,
          status: fact.status,
          note: fact.note,
          qualifierNote: fact.qualifierNote,
          audience: fact.audience,
        });
      }
      for (const m of pin.marriages ?? []) {
        const spouse = resolvePerson(f, m.spouse, `marriage of ${pin.id}`);
        if (!spouse) continue;
        ensurePerson(spouse);
        const rel = ensureRel({ id: partnerRelId(id, spouse), type: 'partner', a: [id, spouse].sort()[0], b: [id, spouse].sort()[1], qualifier: 'biological' });
        if (m.noClaim) continue;
        addClaim(f, {
          id: m.id ?? `${f.stem}/${subjectRaw}/marriage:${m.spouse}`,
          subject: rel.id,
          kind: 'marriage',
          date: m.date,
          place: m.place,
          citations: toCitations(f, m.cite),
          confidence: m.confidence,
          status: m.status,
          note: m.note,
          audience: m.audience,
        });
      }
      const parentSets = pin.parents ? (Array.isArray(pin.parents) ? pin.parents : [pin.parents]) : [];
      for (const ps of parentSets) addParents(f, subjectRaw, id, ps, `parents of ${pin.id}`);
    }

    for (const link of f.data.parents ?? []) {
      const childId = resolvePerson(f, link.child, `parents link`);
      if (!childId) continue;
      ensurePerson(childId);
      addParents(f, link.child, childId, link, `parents of ${link.child}`);
    }

    for (const c of f.data.claims ?? []) {
      const subj = c.subject.startsWith('pc:') || c.subject.startsWith('pt:') ? c.subject : resolvePerson(f, c.subject, `claim ${c.id}`);
      if (!subj) continue;
      addClaim(f, {
        id: c.id, subject: subj, kind: c.kind, date: c.date, place: c.place, value: c.value,
        citations: toCitations(f, c.cite), confidence: c.confidence, status: c.status, note: c.note,
        qualifierNote: c.qualifierNote, audience: c.audience,
      });
    }

    for (const m of f.data.media ?? []) {
      const about = (m.about ?? []).map((a) => (typeof a === 'string' ? { id: a, attribution: 'certain' as const } : { id: a.id, attribution: a.attribution ?? 'certain' }));
      const media: Media = {
        id: m.id, file: m.file, kind: m.kind, title: m.title, date: m.date, caption: m.caption, credit: m.credit,
        transcription: m.transcription, transcriptionStatus: m.transcriptionStatus ?? (m.transcription ? 'draft' : 'none'),
        regions: (m.regions ?? []).map((r) => ({ ...r, kind: r.kind ?? 'other' })),
        audience: m.audience,
        about: about.map((a) => ({ id: resolvePerson(f, a.id, `media ${m.id}`) ?? a.id, attribution: a.attribution })),
      };
      ds.media.set(m.id, media);
      for (const a of media.about) {
        const p = ds.people.get(a.id);
        if (p && !p.mediaIds.includes(m.id)) p.mediaIds.push(m.id);
      }
    }
    for (const s of f.data.stories ?? []) ds.stories.set(s.id, { ...s, about: s.about.map((a) => resolvePerson(f, a, `story ${s.id}`) ?? a) });
    for (const r of f.data.review ?? []) {
      ds.review.set(r.id, { ...r, status: r.status ?? 'open', about: r.about.map((a) => resolvePerson(f, a, `review ${r.id}`) ?? a) } as ReviewItem);
    }
  }

  // overrides are applied after every claim exists
  for (const f of files) {
    for (const o of f.data.overrides ?? []) {
      const c = ds.claims.get(o.claim);
      if (!c) {
        issue(f.file, `override targets unknown claim "${o.claim}"`);
        continue;
      }
      if (o.status) c.status = o.status;
      if (o.confidence) c.confidence = o.confidence;
      if (o.audience) c.audience = o.audience;
      if (o.note) c.note = c.note ? `${c.note} ${o.note}` : o.note;
    }
  }

  for (const s of storiesFromMd) ds.stories.set(s.id, s);

  /* ---------- reference checks ---------- */
  for (const p of ds.people.values()) {
    if (!p.displayName) {
      p.displayName = p.names[0]?.value ?? 'Unknown';
      if (!p.names.length) issue('(merged)', `person ${p.id} is referenced but never defined`, 'warning');
    }
    if (p.placeholderName === undefined) p.placeholderName = looksLikePlaceholder(p.displayName);
  }
  for (const c of ds.claims.values()) {
    for (const cit of c.citations) {
      if (!ds.sources.has(cit.sourceId)) issue(c.origin ?? '?', `claim ${c.id} cites unknown source "${cit.sourceId}"`);
      if (cit.mediaId && !ds.media.has(cit.mediaId)) issue(c.origin ?? '?', `claim ${c.id} cites unknown media "${cit.mediaId}"`);
    }
    if (!c.subject.startsWith('pc:') && !c.subject.startsWith('pt:') && !ds.people.has(c.subject)) {
      issue(c.origin ?? '?', `claim ${c.id} is about unknown person "${c.subject}"`);
    }
  }
  for (const s of ds.stories.values()) for (const a of s.about) if (!ds.people.has(a)) issue('stories', `story ${s.id} is about unknown person "${a}"`);

  return ds;
}

function mergePersonFields(p: Person, pin: PersonIn) {
  if (pin.name) {
    if (!p.displayName) p.displayName = pin.name;
    else if (p.displayName !== pin.name) p.displayName = pin.name; // later layers win
    if (!p.names.some((n) => n.value === pin.name)) p.names.push({ value: pin.name, type: 'as-recorded' });
  }
  for (const n of pin.names ?? []) {
    const entry: NameEntry = typeof n === 'string' ? { value: n } : n;
    if (!p.names.some((x) => x.value === entry.value && x.type === entry.type)) p.names.push(entry);
  }
  if (pin.sex) p.sex = pin.sex;
  if (pin.living !== undefined) p.living = pin.living;
  if (pin.audience) p.audience = pin.audience;
  if (pin.placeholder !== undefined) p.placeholderName = pin.placeholder;
  if (pin.note) p.note = p.note ? `${p.note}\n${pin.note}` : pin.note;
  for (const t of pin.tags ?? []) if (!p.tags.includes(t)) p.tags.push(t);
  for (const m of pin.media ?? []) if (!p.mediaIds.includes(m)) p.mediaIds.push(m);
  if (pin.identifiers) p.identifiers = { ...(p.identifiers ?? {}), ...pin.identifiers };
}
