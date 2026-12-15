/**
 * Validator: pure rules over a resolved Model. Reports, never fixes.
 */
import { formatGenDate, type GenDate } from '../schema/gendate';
import { nameStem } from '../build/ids';
import type { Model, ResolvedClaim, ResolvedRel } from '../build/model';

export type Severity = 'error' | 'warning' | 'info';

export interface Finding {
  severity: Severity;
  code: string;
  subjects: string[];
  message: string;
  evidence?: string[];
  /** true when every subject is pre-1500 or legend-tier: folded into the appendix */
  deep?: boolean;
}

export interface ValidateOptions {
  /** findings about people born before this year go to the appendix */
  deepBefore?: number;
}

const yr = (d?: GenDate) => d?.year;
const key = (d?: GenDate) => d?.sortKey;

export function validate(m: Model, opts: ValidateOptions = {}): Finding[] {
  const out: Finding[] = [];
  const { ds } = m;
  const name = (id: string) => ds.people.get(id)?.displayName ?? id;
  const deepBefore = opts.deepBefore ?? 1500;
  const isDeep = (ids: string[]) =>
    ids.every((id) => {
      const e = m.estimates.get(id);
      return (e && e.year < deepBefore) || m.derived.get(id)?.tier === 'legend';
    });
  const add = (f: Finding) => out.push({ ...f, deep: f.deep ?? isDeep(f.subjects) });
  const birth = (id: string) => m.preferred.get(id)?.birth;
  const death = (id: string) => m.preferred.get(id)?.death;
  const thisYear = m.today.getFullYear();

  /* load issues */
  for (const i of ds.loadIssues) {
    add({ severity: i.severity, code: 'load', subjects: [], message: `${i.file}: ${i.message}`, deep: false });
  }

  /* per-claim checks: parse errors, future dates, uncited */
  for (const c of m.claims.values()) {
    const subj = subjectsOf(m, c);
    if (c.date && c.parsed?.parseError) {
      add({ severity: 'warning', code: 'date-parse', subjects: subj, message: `${label(m, c)}: ${c.parsed.parseError}`, evidence: [c.id] });
    }
    if (c.date && c.parsed && c.parsed.qualifier === 'unknown' && !c.parsed.parseError) {
      add({ severity: 'warning', code: 'date-parse', subjects: subj, message: `${label(m, c)}: could not read date "${c.date}"`, evidence: [c.id] });
    }
    if (c.parsed?.year !== undefined && c.parsed.year > thisYear) {
      // a disputed claim is a typo already recognised and kept on purpose as recorded
      const known = c.status === 'disputed';
      add({
        severity: known ? 'info' : 'error', code: 'future-date', subjects: subj,
        message: `${label(m, c)}: date "${c.date}" is in the future (${known ? 'disputed, kept as recorded' : 'typo?'})`,
        evidence: [c.id],
      });
    }
    if (c.tier !== 'legend' && c.citations.length === 0) {
      add({ severity: 'warning', code: 'uncited', subjects: subj, message: `${label(m, c)} has no citation`, evidence: [c.id] });
    }
  }

  /* died before born (every death/burial claim; non-preferred ones are warnings) */
  const marriagesOf = (id: string) =>
    (m.partnerRels.get(id) ?? []).flatMap((r) => r.claimIds.map((cid) => m.claims.get(cid)!)).filter((c) => c?.kind === 'marriage' && c.status === 'preferred' && c.parsed?.year !== undefined);
  for (const c of m.claims.values()) {
    if ((c.kind !== 'death' && c.kind !== 'burial') || c.parsed?.year === undefined || m.rels.has(c.subject)) continue;
    const id = c.subject;
    const b = birth(id);
    const pref = c.status === 'preferred';
    const tag = pref ? '' : ` [${c.status} claim]`;
    if (b?.parsed?.year !== undefined && b.id !== c.id && key(c.parsed)! < key(b.parsed)! && yr(c.parsed)! <= yr(b.parsed)!) {
      add({
        severity: pref ? 'error' : 'warning', code: 'death-before-birth', subjects: [id],
        message: `${name(id)} died (${c.date}) before being born (${b.date})${tag}`, evidence: [b.id, c.id],
      });
    }
    for (const mc of marriagesOf(id)) {
      if (c.parsed.year < mc.parsed!.year!) {
        add({
          severity: pref ? 'error' : 'warning', code: 'death-before-marriage', subjects: [id],
          message: `${name(id)} died (${c.date}) before their marriage (${mc.date})${tag}`, evidence: [c.id, mc.id],
        });
      }
    }
  }

  /* marriages: too young, after death */
  for (const r of m.rels.values()) {
    if (r.type !== 'partner') continue;
    for (const cid of r.claimIds) {
      const c = m.claims.get(cid)!;
      if (c.kind !== 'marriage' || c.parsed?.year === undefined) continue;
      const pref = c.status === 'preferred';
      const tag = pref ? '' : ` [${c.status} claim]`;
      for (const pid of [r.a, r.b]) {
        const b = birth(pid);
        const d = death(pid);
        if (b?.parsed?.year !== undefined) {
          const age = c.parsed.year - b.parsed.year;
          if (age < 12) {
            add({
              severity: age < 0 && pref ? 'error' : 'warning', code: 'married-young', subjects: [pid],
              message: `${name(pid)} married ${name(pid === r.a ? r.b : r.a)} (${c.date}) at about age ${age} (born ${b.date})${tag}`,
              evidence: [c.id, b.id],
            });
          }
        }
        if (d?.parsed?.year !== undefined && key(c.parsed)! > key(d.parsed)! + (d.parsed.precision === 'day' ? 0 : 1)) {
          add({
            severity: pref ? 'error' : 'warning', code: 'married-after-death', subjects: [pid],
            message: `${name(pid)} married (${c.date}) after their death (${d.date})${tag}`, evidence: [c.id, d.id],
          });
        }
      }
    }
  }

  /* parent ages + posthumous births */
  for (const r of m.rels.values()) {
    if (r.type !== 'parent-child' || r.status === 'disputed') continue;
    const pb = birth(r.a)?.parsed;
    const cb = birth(r.b)?.parsed;
    const tag = r.status === 'alternate' ? ' (alternate parentage)' : '';
    const sex = ds.people.get(r.a)?.sex;
    if (pb?.year !== undefined && cb?.year !== undefined) {
      const gap = cb.year - pb.year;
      const role = sex === 'F' ? 'mother' : sex === 'M' ? 'father' : 'parent';
      const msg = (what: string) => `${name(r.a)} (b. ${formatGenDate(pb)}) would be ${what} at the birth of ${name(r.b)} (b. ${formatGenDate(cb)})${tag}`;
      if (gap < 0) add({ severity: 'error', code: 'parent-younger', subjects: [r.b, r.a], message: msg(`born ${-gap} years after their child`), evidence: [r.id] });
      else if (gap < 13) add({ severity: 'warning', code: 'parent-too-young', subjects: [r.b, r.a], message: msg(`${role} at ${gap}`), evidence: [r.id] });
      else if (sex === 'F' && gap > 55) add({ severity: 'warning', code: 'mother-too-old', subjects: [r.b, r.a], message: msg(`a mother at ${gap}`), evidence: [r.id] });
      else if (gap > 70) add({ severity: 'warning', code: 'parent-too-old', subjects: [r.b, r.a], message: msg(`${role} at ${gap}`), evidence: [r.id] });
    }
    const pd = death(r.a)?.parsed;
    if (pd?.year !== undefined && cb?.year !== undefined) {
      const margin = sex === 'F' ? 0 : 1;
      const late = (key(cb)! - key(pd)!);
      const yearsLate = cb.year - pd.year;
      if (late > margin && yearsLate > (sex === 'F' ? 0 : 1)) {
        add({
          severity: sex === 'F' ? 'error' : 'warning', code: 'born-after-parent-death', subjects: [r.b, r.a],
          message: `${name(r.b)} (b. ${formatGenDate(cb)}) was born ${yearsLate} year(s) after ${sex === 'F' ? 'their mother' : 'their father'} ${name(r.a)} died (${formatGenDate(pd)})${tag}`,
          evidence: [r.id],
        });
      }
    }
  }

  /* impossible estimates */
  for (const [id, e] of m.estimates) {
    if (e.infeasible) {
      add({
        severity: 'warning', code: 'estimate-infeasible', subjects: [id],
        message: `${name(id)} has no birth date, and no birth year fits their relatives (needs ≥ ${e.lo} and ≤ ${e.hi}); generations may be missing or misattached`,
      });
    }
  }

  /* cycles */
  for (const cycle of findCycles(m)) {
    add({ severity: 'error', code: 'cycle', subjects: cycle, message: `ancestry loop: ${cycle.map(name).join(' → ')}`, deep: false });
  }

  /* duplicates */
  for (const [a, b, why] of findDuplicates(m)) {
    add({ severity: 'warning', code: 'possible-duplicate', subjects: [a, b], message: `${name(a)} and ${name(b)} may be the same person (${why})` });
  }

  /* name variants: near-identical recorded names for one person (Maria / Marie) */
  for (const [id, list] of m.claimsBySubject) {
    if (m.rels.has(id)) continue;
    const names = [...new Set(list.filter((c) => c.kind === 'name' && c.value).map((c) => c.value!.trim()))];
    for (let i = 0; i < names.length; i++) {
      for (let j = i + 1; j < names.length; j++) {
        const dist = levenshtein(names[i].toLowerCase(), names[j].toLowerCase());
        if (dist > 0 && dist <= 3) {
          add({ severity: 'info', code: 'name-variant', subjects: [id], message: `${name(id)} is recorded as “${names[i]}” and as “${names[j]}”` });
        }
      }
    }
  }

  /* conflicts (reported, not errors) */
  for (const c of m.conflicts) {
    const subjects = c.kind === 'parentage' ? [c.subject] : subjectsOfId(m, c.subject);
    add({
      severity: 'info', code: c.kind === 'parentage' ? 'conflict-parentage' : 'conflict',
      subjects, message: `${subjects.map(name).join(' & ')} — ${c.summary}`, evidence: [...c.preferred, ...c.others],
    });
  }

  return out;
}

function subjectsOfId(m: Model, subject: string): string[] {
  const r = m.rels.get(subject);
  if (r) return r.type === 'parent-child' ? [r.b, r.a] : [r.a, r.b];
  return [subject];
}

function subjectsOf(m: Model, c: ResolvedClaim): string[] {
  return subjectsOfId(m, c.subject);
}

function label(m: Model, c: ResolvedClaim): string {
  const n = (id: string) => m.ds.people.get(id)?.displayName ?? id;
  const r = m.rels.get(c.subject);
  if (r?.type === 'parent-child') return `parentage ${n(r.a)} → ${n(r.b)}`;
  if (r?.type === 'partner') return `marriage ${n(r.a)} & ${n(r.b)}`;
  return `${c.kind} of ${n(c.subject)}`;
}

function findCycles(m: Model): string[][] {
  const color = new Map<string, 0 | 1 | 2>();
  const stack: string[] = [];
  const cycles: string[][] = [];
  const visit = (id: string) => {
    color.set(id, 1);
    stack.push(id);
    for (const r of m.parentRels.get(id) ?? []) {
      const c = color.get(r.a) ?? 0;
      if (c === 1) cycles.push(stack.slice(stack.indexOf(r.a)).concat(r.a));
      else if (c === 0) visit(r.a);
    }
    stack.pop();
    color.set(id, 2);
  };
  for (const id of m.ds.people.keys()) if (!color.get(id)) visit(id);
  return cycles;
}

function findDuplicates(m: Model): Array<[string, string, string]> {
  const byStem = new Map<string, string[]>();
  for (const p of m.ds.people.values()) {
    if (p.placeholderName) continue;
    const stem = nameStem(p.displayName);
    if (!stem.includes('-')) continue; // single given names ("Mary") are too common to match on
    if (!byStem.has(stem)) byStem.set(stem, []);
    byStem.get(stem)!.push(p.id);
  }
  const out: Array<[string, string, string]> = [];
  const parentsOf = (id: string) => new Set((m.parentRels.get(id) ?? []).map((r: ResolvedRel) => r.a));
  const childrenOf = (id: string) => new Set((m.childRels.get(id) ?? []).map((r: ResolvedRel) => r.b));
  for (const ids of byStem.values()) {
    for (let i = 0; i < ids.length; i++) {
      for (let j = i + 1; j < ids.length; j++) {
        const [a, b] = [ids[i], ids[j]];
        // parent/child pairs that share a name (Ezra Vey & Ezra Vey Jr.) are not duplicates
        if ((m.parentRels.get(a) ?? []).some((r) => r.a === b) || (m.parentRels.get(b) ?? []).some((r) => r.a === a)) continue;
        const ya = m.preferred.get(a)?.birth?.parsed?.year;
        const yb = m.preferred.get(b)?.birth?.parsed?.year;
        // same-generation overlap only: a shared parent or a shared child (a grandfather and
        // grandson who share a name also share a relative, but in different roles)
        const shared = [...parentsOf(a)].filter((x) => parentsOf(b).has(x)).concat([...childrenOf(a)].filter((x) => childrenOf(b).has(x)));
        if (ya !== undefined && yb !== undefined && Math.abs(ya - yb) <= 2) out.push([a, b, `same name, born ${ya}${ya !== yb ? `/${yb}` : ''}`]);
        else if (shared.length) out.push([a, b, `same name and a shared relative`]);
      }
    }
  }
  return out;
}

function levenshtein(a: string, b: string): number {
  const dp = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]);
  for (let j = 1; j <= b.length; j++) dp[0][j] = j;
  for (let i = 1; i <= a.length; i++) {
    for (let j = 1; j <= b.length; j++) {
      dp[i][j] = Math.min(dp[i - 1][j] + 1, dp[i][j - 1] + 1, dp[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
  }
  return dp[a.length][b.length];
}
