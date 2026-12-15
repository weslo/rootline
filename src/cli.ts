import fs from 'node:fs';
import path from 'node:path';
import { Command } from 'commander';
import pc from 'picocolors';
import YAML from 'yaml';
import { loadConfig } from './build/config-load';
import { buildSite } from './build/emit';
import { modelFor } from './build/pipeline';
import { formatReport, summarize } from './validate/report';
import { writeReview } from './build/review';

const program = new Command();
program.name('rootline').description('Evidence-first family tree engine').version('0.1.0');

program
  .command('validate')
  .argument('[project]', 'project folder or config file', '.')
  .option('--json <file>', 'also write findings as JSON')
  .option('--limit <n>', 'max findings per section', (v) => Number(v))
  .option('--strict', 'exit non-zero on warnings too')
  .action(async (project: string, o: { json?: string; limit?: number; strict?: boolean }) => {
    const lc = await loadConfig(project);
    const { model, findings } = modelFor(lc);
    console.log(formatReport(model, findings, { limit: o.limit, color: process.stdout.isTTY }));
    if (o.json) fs.writeFileSync(o.json, JSON.stringify(findings, null, 2));
    const s = summarize(findings);
    process.exitCode = s.main.errors > 0 || (o.strict && s.main.warnings > 0) ? 1 : 0;
  });

program
  .command('build')
  .argument('[project]', 'project folder or config file', '.')
  .option('--audience <audience>', 'family | public', 'family')
  .option('--target <target>', 'static | artifact', 'static')
  .option('--out <dir>', 'output folder', 'dist')
  .option('--rebuild-viewer', 'rebuild the viewer with Vite first')
  .action(async (project: string, o: { audience: string; target: string; out: string; rebuildViewer?: boolean }) => {
    if (!['family', 'public'].includes(o.audience)) throw new Error('--audience must be family or public');
    if (!['static', 'artifact'].includes(o.target)) throw new Error('--target must be static or artifact');
    const lc = await loadConfig(project);
    const out = path.isAbsolute(o.out) ? o.out : path.resolve(process.cwd(), o.out);
    const { ok } = await buildSite(lc, { audience: o.audience as 'family' | 'public', target: o.target as 'static' | 'artifact', out, rebuildViewer: o.rebuildViewer });
    process.exitCode = ok ? 0 : 1;
  });

program
  .command('dev')
  .argument('[project]', 'project folder or config file', '.')
  .option('--port <port>', 'port', (v) => Number(v), 5173)
  .option('--host', 'listen on the network (for testing on an iPad)')
  .option('--audience <audience>', 'family | public', 'family')
  .action(async (project: string, o: { port: number; host?: boolean; audience: 'family' | 'public' }) => {
    const { startDev } = await import('./build/dev');
    await startDev(project, o);
  });

program
  .command('match')
  .description('persist minted canonical ids for import keys into matches.yaml')
  .argument('[project]', 'project folder or config file', '.')
  .option('--write', 'write matches.yaml (otherwise just list)')
  .action(async (project: string, o: { write?: boolean }) => {
    const lc = await loadConfig(project);
    const { model } = modelFor(lc);
    const minted = model.ds.minted;
    if (!minted.size) {
      console.log('All import keys are already matched.');
      return;
    }
    const file = path.join(lc.dataDir, 'matches.yaml');
    const existing: Record<string, string[]> = fs.existsSync(file) ? (YAML.parse(fs.readFileSync(file, 'utf8')) ?? {}) : {};
    for (const [key, canon] of minted) {
      existing[canon] = [...new Set([...(existing[canon] ?? []), key])];
    }
    console.log(`${minted.size} import keys minted to ${new Set(minted.values()).size} canonical ids.`);
    if (o.write) {
      const header = '# canonical id: [import keys]\n# Ids are minted once and never change; they are also the viewer\'s #deep-links.\n# To merge two people, list both keys under one id. When a GEDCOM import\n# arrives, its keys (ged:@I1@) are added next to the chart keys.\n';
      fs.writeFileSync(file, header + YAML.stringify(existing, { lineWidth: 0, flow: false }).replace(/^(\S.*):\n((?: {2}- .*\n)+)/gm, (_m, k: string, items: string) => `${k}: [${items.trim().split('\n').map((l) => l.replace(/^\s*- /, '')).join(', ')}]\n`));
      console.log(pc.green(`wrote ${path.relative(process.cwd(), file)}`));
    }
  });

program
  .command('review')
  .description('generate REVIEW.md from review items and validator findings')
  .argument('[project]', 'project folder or config file', '.')
  .option('--out <file>', 'output file', 'REVIEW.md')
  .action(async (project: string, o: { out: string }) => {
    const lc = await loadConfig(project);
    const { model, findings } = modelFor(lc);
    const out = path.resolve(lc.projectDir, o.out);
    writeReview(model, findings, lc, out);
    console.log(pc.green(`wrote ${path.relative(process.cwd(), out)}`));
  });

program.parseAsync(process.argv).catch((e: Error) => {
  console.error(pc.red(`rootline: ${e.message}`));
  process.exitCode = 1;
});
