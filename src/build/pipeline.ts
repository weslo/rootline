import { loadDataset } from './load';
import { type Model, resolveModel } from './model';
import { validate, type Finding } from '../validate';
import { type BuildAudience, type BuildTarget, includedMediaIds, makeBundle, privacyLint, type PrivacyHit } from './bundle';
import { processMedia, type MediaVariants } from './media';
import type { LoadedConfig } from './config-load';
import type { Bundle } from '../schema/bundle';

export interface PipelineResult {
  model: Model;
  findings: Finding[];
  bundle: Bundle;
  mediaProblems: string[];
  privacyHits: PrivacyHit[];
}

export function modelFor(lc: LoadedConfig): { model: Model; findings: Finding[] } {
  const ds = loadDataset({ dataDir: lc.dataDir });
  const model = resolveModel(ds, {
    rootId: lc.config.root,
    livingYears: lc.config.privacy.livingYears,
    today: lc.config.today ? new Date(lc.config.today) : new Date(),
  });
  if (!ds.people.has(lc.config.root)) {
    ds.loadIssues.push({ file: lc.configPath, message: `root person "${lc.config.root}" does not exist`, severity: 'error' });
  }
  return { model, findings: validate(model) };
}

export async function runPipeline(
  lc: LoadedConfig,
  opts: { audience: BuildAudience; target: BuildTarget; mediaOutDir: string; variants: MediaVariants; urlPrefix?: string },
): Promise<PipelineResult> {
  const { model, findings } = modelFor(lc);
  const ids = includedMediaIds(model, lc.config, opts.audience);
  const { out, problems } = await processMedia(
    ids.map((id) => model.ds.media.get(id)!),
    lc.mediaDir,
    opts.mediaOutDir,
    opts.variants,
    opts.urlPrefix ?? 'media/',
  );
  const bundle = makeBundle(model, lc.config, { audience: opts.audience, target: opts.target, findings, mediaOut: out });
  return { model, findings, bundle, mediaProblems: problems, privacyHits: privacyLint(bundle) };
}
