/**
 * Claude-artifact budget and sandbox rules, checked against an emitted folder.
 * Fails loudly with a size report.
 */
import fs from 'node:fs';
import path from 'node:path';

export const ARTIFACT_LIMITS = {
  maxFiles: 256,
  maxTotalBytes: 64 * 1024 * 1024,
  maxIndexBytes: 16 * 1024 * 1024,
  maxDataUrisPerFile: 100,
  allowedExtensions: ['.html', '.js', '.css', '.json', '.webp', '.png', '.jpg', '.jpeg', '.gif', '.woff2', '.woff', '.svg', '.txt', '.mp3', '.wav', '.mp4', '.webm'],
  allowedHosts: ['cdnjs.cloudflare.com', 'cdn.jsdelivr.net', 'unpkg.com'],
};

type Category = 'html' | 'js' | 'css' | 'fonts' | 'data' | 'media' | 'other';

export interface BudgetFile { path: string; bytes: number; category: Category }
export interface BudgetReport {
  ok: boolean;
  files: BudgetFile[];
  totals: Record<Category, number>;
  totalBytes: number;
  violations: string[];
  warnings: string[];
}

const category = (p: string): Category => {
  const e = path.extname(p).toLowerCase();
  if (e === '.html') return 'html';
  if (e === '.js' || e === '.mjs') return 'js';
  if (e === '.css') return 'css';
  if (e === '.woff2' || e === '.woff') return 'fonts';
  if (e === '.json') return 'data';
  if (['.webp', '.png', '.jpg', '.jpeg', '.gif', '.svg', '.mp3', '.wav', '.mp4', '.webm'].includes(e)) return 'media';
  return 'other';
};

const FORBIDDEN_JS: Array<[RegExp, string]> = [
  [/\bwindow\.open\s*\(/, 'window.open()'],
  [/(?<![\w.$])alert\s*\(/, 'alert()'],
  [/(?<![\w.$])confirm\s*\(/, 'confirm()'],
  [/(?<![\w.$])prompt\s*\(/, 'prompt()'],
  [/\bpushState\s*\(/, 'history.pushState()'],
  [/\breplaceState\s*\(/, 'history.replaceState()'],
  [/\.download\s*=/, 'programmatic download (a.download =)'],
  [/["'`]#\//, '"#/" hash routes'],
];

export function checkArtifactBudget(outDir: string, limits = ARTIFACT_LIMITS): BudgetReport {
  const files: BudgetFile[] = [];
  const walk = (d: string) => {
    for (const e of fs.readdirSync(d, { withFileTypes: true })) {
      const p = path.join(d, e.name);
      if (e.isDirectory()) walk(p);
      else files.push({ path: path.relative(outDir, p).split(path.sep).join('/'), bytes: fs.statSync(p).size, category: category(p) });
    }
  };
  walk(outDir);
  files.sort((a, b) => b.bytes - a.bytes);
  const totals: Record<Category, number> = { html: 0, js: 0, css: 0, fonts: 0, data: 0, media: 0, other: 0 };
  for (const f of files) totals[f.category] += f.bytes;
  const totalBytes = files.reduce((n, f) => n + f.bytes, 0);
  const violations: string[] = [];
  const warnings: string[] = [];

  if (files.length > limits.maxFiles) violations.push(`${files.length} files (limit ${limits.maxFiles})`);
  if (totalBytes > limits.maxTotalBytes) violations.push(`total ${mb(totalBytes)} (limit ${mb(limits.maxTotalBytes)})`);
  const index = files.find((f) => f.path === 'index.html');
  if (!index) violations.push('index.html is missing');
  else if (index.bytes >= limits.maxIndexBytes) violations.push(`index.html is ${mb(index.bytes)} (limit ${mb(limits.maxIndexBytes)})`);

  for (const f of files) {
    const ext = path.extname(f.path).toLowerCase();
    if (!limits.allowedExtensions.includes(ext)) violations.push(`${f.path}: file type ${ext || '(none)'} not allowed (images must be JPEG/PNG/WebP)`);
    if (!['html', 'js', 'css'].includes(f.category)) continue;
    const text = fs.readFileSync(path.join(outDir, f.path), 'utf8');
    const dataUris = (text.match(/data:[a-z]+\/[a-z0-9.+-]+[;,]/gi) ?? []).length;
    if (dataUris > limits.maxDataUrisPerFile) violations.push(`${f.path}: ${dataUris} data: URIs (limit ${limits.maxDataUrisPerFile})`);
    if (f.category === 'html' || f.category === 'css') {
      const refs = [
        ...text.matchAll(/<(?:script|img|link|source|video|audio|iframe)\b[^>]*?\s(?:src|href)\s*=\s*["']((?:https?:)?\/\/[^"']+)["']/gi),
        ...text.matchAll(/url\(\s*["']?((?:https?:)?\/\/[^"')]+)["']?\s*\)/gi),
        ...text.matchAll(/@import\s+(?:url\()?["']((?:https?:)?\/\/[^"']+)["']/gi),
      ];
      for (const r of refs) {
        const host = r[1].replace(/^(https?:)?\/\//, '').split('/')[0];
        if (!limits.allowedHosts.includes(host)) violations.push(`${f.path}: external resource ${r[1]} (only ${limits.allowedHosts.join(', ')} allowed)`);
      }
      if (f.category === 'html' && /<[^>]+\sdownload(\s|=|>)/i.test(text)) violations.push(`${f.path}: <a download> is not allowed`);
    }
    if (f.category === 'js') {
      for (const [re, what] of FORBIDDEN_JS) if (re.test(text)) violations.push(`${f.path}: uses ${what}`);
      if (/\bfetch\(\s*["'`]https?:\/\//.test(text)) violations.push(`${f.path}: fetches an absolute URL`);
      if (/\blocalStorage\b/.test(text) && !/__rootlineSafeStorage/.test(text)) warnings.push(`${f.path}: touches localStorage outside the safeStorage wrapper`);
    }
  }
  return { ok: violations.length === 0, files, totals, totalBytes, violations, warnings };
}

export function mb(n: number): string {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KiB`;
  return `${(n / 1024 / 1024).toFixed(2)} MiB`;
}

export function formatBudgetReport(r: BudgetReport, limits = ARTIFACT_LIMITS, top = 12): string {
  const lines: string[] = [];
  lines.push(`Size report: ${r.files.length}/${limits.maxFiles} files, ${mb(r.totalBytes)} of ${mb(limits.maxTotalBytes)} (${mb(limits.maxTotalBytes - r.totalBytes)} headroom)`);
  lines.push('  by type: ' + Object.entries(r.totals).filter(([, v]) => v).map(([k, v]) => `${k} ${mb(v)}`).join(' · '));
  lines.push('  largest:');
  for (const f of r.files.slice(0, top)) lines.push(`    ${mb(f.bytes).padStart(10)}  ${f.path}`);
  if (r.files.length > top) lines.push(`    … ${r.files.length - top} more`);
  for (const w of r.warnings) lines.push(`  ! ${w}`);
  if (r.violations.length) {
    lines.push('', `✗ ARTIFACT BUDGET FAILED (${r.violations.length})`);
    for (const v of r.violations) lines.push(`  ✗ ${v}`);
  } else lines.push('  ✓ within artifact limits');
  return lines.join('\n');
}
