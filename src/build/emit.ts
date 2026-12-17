/**
 * `rootline build`: one static folder = prebuilt viewer + bundle.json + media.
 *   --target static    Cloudflare Pages (adds _headers, robots.txt, full-res media)
 *   --target artifact  Claude artifact (budget + sandbox rules enforced)
 */
import fs from 'node:fs';
import path from 'node:path';
import pc from 'picocolors';
import type { Bundle } from '../schema/bundle';
import { DEFAULT_PALETTE, type Palette } from '../schema/config';
import type { BuildAudience } from './bundle';
import { checkArtifactBudget, formatBudgetReport } from './budget';
import { ENGINE_ROOT, type LoadedConfig } from './config-load';
import { VARIANTS } from './media';
import { runPipeline } from './pipeline';
import { summarize } from '../validate/report';

export interface BuildOptions {
  audience: BuildAudience;
  target: 'static' | 'artifact';
  out: string;
  /** rebuild the viewer with Vite even if a prebuilt copy exists */
  rebuildViewer?: boolean;
}

export const VIEWER_DIST = path.join(ENGINE_ROOT, 'dist', 'viewer');

/** The newest modification time of any file under `paths` (files or folders); 0 if none exist. */
export function newestMtime(paths: string[]): number {
  let newest = 0;
  const visit = (p: string) => {
    if (!fs.existsSync(p)) return;
    const st = fs.statSync(p);
    if (st.isDirectory()) for (const e of fs.readdirSync(p)) visit(path.join(p, e));
    else newest = Math.max(newest, st.mtimeMs);
  };
  for (const p of paths) visit(p);
  return newest;
}

/**
 * Whether the prebuilt viewer at `index` is missing or older than any of its sources. Reusing
 * a stale copy would ship last week's viewer with this week's data, so a checkout where the
 * viewer source has changed since `pnpm build:viewer` gets a fresh build.
 */
export function viewerIsStale(index: string, sources: string[]): boolean {
  if (!fs.existsSync(index)) return true;
  return newestMtime(sources) > fs.statSync(index).mtimeMs;
}

/** What the viewer build reads: the viewer, the schema it imports, and the Vite config. */
const VIEWER_SOURCES = [
  path.join(ENGINE_ROOT, 'src', 'viewer'),
  path.join(ENGINE_ROOT, 'src', 'schema'),
  path.join(ENGINE_ROOT, 'vite.config.ts'),
];

export async function ensureViewer(rebuild = false): Promise<string> {
  const index = path.join(VIEWER_DIST, 'index.html');
  const exists = fs.existsSync(index);
  if (!rebuild && !viewerIsStale(index, VIEWER_SOURCES)) return VIEWER_DIST;
  if (!rebuild && exists) console.log(pc.dim('rootline: the viewer source changed since the last viewer build; rebuilding it'));
  const { build } = await import('vite');
  await build({ configFile: path.join(ENGINE_ROOT, 'vite.config.ts'), logLevel: 'warn' });
  return VIEWER_DIST;
}

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

export function themeCss(palette: Palette, fonts?: { display?: string; text?: string }): string {
  const vars: string[] = [];
  const kebab = (k: string) => k.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`);
  for (const [k, v] of Object.entries(palette)) {
    if (k === 'strata') (v as string[]).forEach((c, i) => vars.push(`--stratum-${i}:${c}`));
    else vars.push(`--${kebab(k)}:${v}`);
  }
  if (fonts?.display) vars.push(`--font-display:${fonts.display}`);
  if (fonts?.text) vars.push(`--font-text:${fonts.text}`);
  return `:root{${vars.join(';')}}`;
}

export function headHtml(bundle: Bundle, lc: LoadedConfig, target: 'static' | 'artifact' | 'dev'): string {
  const title = esc(lc.config.title);
  const desc = esc(lc.config.subtitle ?? 'An interactive family tree where every fact shows its evidence.');
  const parts = [`<title>${title}</title>`];
  if (target === 'artifact') {
    const search =
      lc.config.searchDescription ??
      'An interactive family tree drawn as roots growing down through layers of history. Tap an ancestor to see dates, places and the documents behind each fact. Also called a pedigree chart, genealogy viewer or ancestry explorer.';
    parts.push(`<meta name="claude:search" content="${esc(search)}">`);
  }
  parts.push(`<meta name="description" content="${desc}">`);
  parts.push(`<meta name="robots" content="noindex, nofollow">`);
  parts.push(`<style id="rootline-theme">${themeCss({ ...DEFAULT_PALETTE, ...bundle.meta.palette }, bundle.meta.fonts)}</style>`);
  return parts.join('\n    ');
}

export function injectHead(indexHtml: string, head: string): string {
  const marker = /<meta name="rootline-head"[^>]*>/;
  if (!marker.test(indexHtml)) throw new Error('viewer index.html is missing the rootline-head marker');
  return indexHtml.replace(/<title>[\s\S]*?<\/title>/, '').replace(marker, head);
}

function copyDir(src: string, dst: string) {
  fs.mkdirSync(dst, { recursive: true });
  for (const e of fs.readdirSync(src, { withFileTypes: true })) {
    const s = path.join(src, e.name);
    const d = path.join(dst, e.name);
    if (e.isDirectory()) copyDir(s, d);
    else if (!e.name.endsWith('.map')) fs.copyFileSync(s, d);
  }
}

export async function buildSite(lc: LoadedConfig, opts: BuildOptions): Promise<{ ok: boolean }> {
  const out = path.resolve(opts.out);
  const log = (s: string) => process.stdout.write(`${s}\n`);
  log(pc.bold(`rootline build → ${out} (${opts.target}, audience: ${opts.audience})`));

  const viewer = await ensureViewer(opts.rebuildViewer);
  fs.rmSync(out, { recursive: true, force: true });
  copyDir(viewer, out);

  const res = await runPipeline(lc, {
    audience: opts.audience,
    target: opts.target,
    mediaOutDir: path.join(out, 'media'),
    variants: opts.target === 'artifact' ? VARIANTS.artifact : VARIANTS.static,
  });
  let ok = true;

  const s = summarize(res.findings);
  log(`  data: ${res.bundle.meta.counts.people} people, ${res.bundle.meta.counts.claims} claims, ${res.bundle.meta.counts.sources} sources, ${res.bundle.meta.counts.media} media`);
  log(`  validation: ${s.errors} errors, ${s.warnings} warnings, ${s.info} notes (run \`rootline validate\` for the report)`);
  const loadErrors = res.model.ds.loadIssues.filter((i) => i.severity === 'error');
  if (loadErrors.length) {
    ok = false;
    for (const e of loadErrors) log(pc.red(`  ✗ ${e.file}: ${e.message}`));
  }
  for (const p of res.mediaProblems) {
    ok = false;
    log(pc.red(`  ✗ ${p}`));
  }
  if (res.privacyHits.length) {
    ok = false;
    log(pc.red(`  ✗ privacy lint: ${res.privacyHits.length} contact-info pattern(s) found; refusing to publish`));
    for (const h of res.privacyHits.slice(0, 20)) log(pc.red(`    ${h.kind} at ${h.path}: "${h.excerpt}"`));
  }

  fs.writeFileSync(path.join(out, 'bundle.json'), JSON.stringify(res.bundle));
  const indexPath = path.join(out, 'index.html');
  fs.writeFileSync(indexPath, injectHead(fs.readFileSync(indexPath, 'utf8'), headHtml(res.bundle, lc, opts.target)));

  if (opts.target === 'static') {
    fs.writeFileSync(
      path.join(out, '_headers'),
      [
        '/*',
        '  X-Robots-Tag: noindex, nofollow',
        '  Referrer-Policy: no-referrer',
        '  X-Content-Type-Options: nosniff',
        "  Content-Security-Policy: default-src 'self'; img-src 'self' data: blob:; style-src 'self' 'unsafe-inline'; script-src 'self'; font-src 'self'; connect-src 'self'",
        '/bundle.json',
        '  Cache-Control: no-cache',
        '',
      ].join('\n'),
    );
    fs.writeFileSync(path.join(out, 'robots.txt'), 'User-agent: *\nDisallow: /\n');
  } else {
    const report = checkArtifactBudget(out);
    log(formatBudgetReport(report));
    if (!report.ok) ok = false;
  }

  log(ok ? pc.green('✓ build complete') : pc.red('✗ build finished with errors (see above)'));
  return { ok };
}
