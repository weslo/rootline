import pc from 'picocolors';
import type { Model } from '../build/model';
import type { Finding, Severity } from './index';

const ORDER: Severity[] = ['error', 'warning', 'info'];
const ICON: Record<Severity, string> = { error: '✗', warning: '!', info: '·' };

export interface ReportOptions {
  color?: boolean;
  /** max findings printed per section before summarising */
  limit?: number;
}

export function summarize(findings: Finding[]) {
  const count = (s: Severity, deep?: boolean) => findings.filter((f) => f.severity === s && (deep === undefined || !!f.deep === deep)).length;
  return {
    errors: count('error'), warnings: count('warning'), info: count('info'),
    main: { errors: count('error', false), warnings: count('warning', false), info: count('info', false) },
    deep: { errors: count('error', true), warnings: count('warning', true), info: count('info', true) },
  };
}

/** Readable terminal report: severity → person, deep (pre-1500/legend) findings folded into an appendix. */
export function formatReport(m: Model, findings: Finding[], opts: ReportOptions = {}): string {
  const c = opts.color === false ? pc.createColors(false) : pc;
  const sevColor = { error: c.red, warning: c.yellow, info: c.dim } as const;
  const name = (id: string) => m.ds.people.get(id)?.displayName ?? id;
  const lines: string[] = [];
  const s = summarize(findings);
  lines.push(c.bold(`Rootline validation — ${m.ds.people.size} people, ${m.claims.size} claims, ${m.ds.sources.size} sources`));
  lines.push(`${c.red(`${s.errors} errors`)}, ${c.yellow(`${s.warnings} warnings`)}, ${c.dim(`${s.info} notes`)} (${s.deep.errors + s.deep.warnings + s.deep.info} in the pre-1500/legend appendix)`);

  const section = (title: string, list: Finding[]) => {
    if (!list.length) return;
    lines.push('', c.bold(c.underline(title)));
    for (const sev of ORDER) {
      const group = list.filter((f) => f.severity === sev);
      if (!group.length) continue;
      lines.push('', sevColor[sev](c.bold(`${sev.toUpperCase()}S (${group.length})`)));
      // group by first subject
      const byPerson = new Map<string, Finding[]>();
      for (const f of group) {
        const k = f.subjects[0] ?? '';
        if (!byPerson.has(k)) byPerson.set(k, []);
        byPerson.get(k)!.push(f);
      }
      let printed = 0;
      const limit = opts.limit ?? Infinity;
      for (const [pid, fs] of [...byPerson].sort((a, b) => name(a[0]).localeCompare(name(b[0])))) {
        if (printed >= limit) {
          lines.push(c.dim(`  … ${group.length - printed} more`));
          break;
        }
        lines.push(`  ${pid ? c.bold(name(pid)) + c.dim(` (${pid})`) : c.bold('(data files)')}`);
        for (const f of fs) {
          lines.push(`    ${sevColor[sev](ICON[sev])} ${c.dim(`[${f.code}]`)} ${f.message}`);
          printed++;
        }
      }
    }
  };
  section('Findings', findings.filter((f) => !f.deep));
  section('Appendix: pre-1500 and legend-tier findings', findings.filter((f) => f.deep));
  return lines.join('\n');
}
