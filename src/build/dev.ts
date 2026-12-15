/**
 * `rootline dev`: the viewer's Vite dev server, fed by a live bundle built
 * from the project's data folder. Data, media or config edits rebuild the
 * bundle and push a `rootline:data` event; the viewer refetches in place.
 */
import fs from 'node:fs';
import path from 'node:path';
import chokidar from 'chokidar';
import pc from 'picocolors';
import type { Plugin, ViteDevServer } from 'vite';
import { ENGINE_ROOT, type LoadedConfig, loadConfig } from './config-load';
import { headHtml, injectHead } from './emit';
import { VARIANTS } from './media';
import { runPipeline, type PipelineResult } from './pipeline';
import { formatReport, summarize } from '../validate/report';

export async function startDev(projectPath: string, opts: { port?: number; host?: boolean; audience?: 'family' | 'public' }) {
  let lc: LoadedConfig = await loadConfig(projectPath);
  const cacheDir = path.join(lc.projectDir, '.rootline-cache', 'media');
  let current: PipelineResult | undefined;
  let building: Promise<void> | undefined;

  const rebuild = async (reason: string) => {
    const t0 = Date.now();
    try {
      lc = await loadConfig(lc.configPath);
      current = await runPipeline(lc, { audience: opts.audience ?? 'family', target: 'dev', mediaOutDir: cacheDir, variants: VARIANTS.dev });
      const s = summarize(current.findings);
      const errs = current.model.ds.loadIssues.filter((i) => i.severity === 'error');
      console.log(
        `${pc.dim(new Date().toLocaleTimeString())} ${pc.cyan('rootline')} bundle rebuilt (${reason}) in ${Date.now() - t0} ms — ` +
          `${current.bundle.meta.counts.people} people, ${pc.red(`${s.errors} errors`)}, ${pc.yellow(`${s.warnings} warnings`)}`,
      );
      for (const e of errs) console.log(pc.red(`  ✗ ${e.file}: ${e.message}`));
      for (const p of current.mediaProblems) console.log(pc.red(`  ✗ ${p}`));
      for (const h of current.privacyHits) console.log(pc.red(`  ✗ privacy: ${h.kind} at ${h.path}`));
    } catch (e) {
      console.log(pc.red(`rootline: rebuild failed: ${(e as Error).message}`));
    }
  };
  building = rebuild('start');
  await building;
  if (current && process.env.ROOTLINE_VERBOSE) console.log(formatReport(current.model, current.findings, { limit: 20 }));

  const plugin: Plugin = {
    name: 'rootline-data',
    configureServer(server: ViteDevServer) {
      server.middlewares.use(async (req, res, next) => {
        const url = (req.url ?? '').split('?')[0];
        if (url === '/bundle.json') {
          await building;
          res.setHeader('content-type', 'application/json');
          res.setHeader('cache-control', 'no-store');
          res.end(JSON.stringify(current?.bundle ?? null));
          return;
        }
        if (url.startsWith('/media/')) {
          const file = path.join(cacheDir, path.basename(decodeURIComponent(url)));
          if (fs.existsSync(file)) {
            res.setHeader('content-type', 'image/webp');
            fs.createReadStream(file).pipe(res);
            return;
          }
        }
        next();
      });
      // Watch the data folder, the config and only the media files the data references
      // (the media folder may be the whole project, with node_modules and build output).
      const IGNORED = /(^|[\/])(node_modules|dist|out|\.rootline-cache|\.git|\.wrangler)([\/]|$)/;
      const mediaFiles = () =>
        current ? [...current.model.ds.media.values()].map((m) => path.resolve(lc.mediaDir, m.file)).filter((f) => fs.existsSync(f)) : [];
      const watcher = chokidar.watch([lc.dataDir, lc.configPath, ...mediaFiles()], { ignoreInitial: true, ignored: (p: string) => IGNORED.test(p) });
      let timer: NodeJS.Timeout | undefined;
      watcher.on('all', (_evt, file) => {
        clearTimeout(timer);
        timer = setTimeout(() => {
          building = rebuild(path.relative(lc.projectDir, file)).then(() => {
            watcher.add(mediaFiles());
            server.ws.send({ type: 'custom', event: 'rootline:data' });
          });
        }, 120);
      });
      watcher.on('error', (e) => console.log(pc.yellow(`rootline: file watcher: ${(e as Error).message}`)));
      // Viewer code hot-reloads through Vite; build code (schema, loader, validator)
      // is loaded once, so say clearly when a restart is needed.
      const engineWatch = chokidar.watch(['schema', 'build', 'validate'].map((d) => path.join(ENGINE_ROOT, 'src', d)), { ignoreInitial: true });
      engineWatch.on('change', (file) => {
        console.log(pc.yellow(`rootline: engine build code changed (${path.relative(ENGINE_ROOT, file)}); restart \`rootline dev\` to use it.`));
        server.ws.send({ type: 'custom', event: 'rootline:engine-stale' });
      });
    },
    transformIndexHtml(html) {
      return current ? injectHead(html, headHtml(current.bundle, lc, 'dev')) : html;
    },
  };

  const { createServer } = await import('vite');
  const server = await createServer({
    configFile: path.join(ENGINE_ROOT, 'vite.config.ts'),
    plugins: [plugin],
    server: { port: opts.port ?? 5173, host: opts.host ? true : undefined, strictPort: false },
    logLevel: 'info',
  });
  await server.listen();
  server.printUrls();
  return server;
}
