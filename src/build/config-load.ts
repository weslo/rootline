import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createJiti } from 'jiti';
import YAML from 'yaml';
import { RootlineConfig } from '../schema/config';

export interface LoadedConfig {
  config: RootlineConfig;
  /** folder holding the config file */
  projectDir: string;
  configPath: string;
  dataDir: string;
  mediaDir: string;
}

const CANDIDATES = ['rootline.config.ts', 'rootline.config.mts', 'rootline.config.js', 'rootline.config.mjs', 'rootline.config.yaml', 'rootline.config.yml'];

export const ENGINE_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');

export async function loadConfig(projectOrConfig: string): Promise<LoadedConfig> {
  const abs = path.resolve(projectOrConfig);
  let configPath = abs;
  if (fs.existsSync(abs) && fs.statSync(abs).isDirectory()) {
    const found = CANDIDATES.map((c) => path.join(abs, c)).find((p) => fs.existsSync(p));
    if (!found) throw new Error(`No rootline.config.* found in ${abs}`);
    configPath = found;
  }
  let raw: unknown;
  if (/\.ya?ml$/.test(configPath)) raw = YAML.parse(fs.readFileSync(configPath, 'utf8'));
  else {
    const jiti = createJiti(import.meta.url, {
      alias: { rootline: path.join(ENGINE_ROOT, 'src', 'index.ts') },
      moduleCache: false,
      fsCache: false,
    });
    raw = await jiti.import(configPath, { default: true });
  }
  const parsed = RootlineConfig.safeParse(raw);
  if (!parsed.success) {
    throw new Error(`Invalid config ${configPath}:\n${parsed.error.issues.map((i) => `  ${i.path.join('.')}: ${i.message}`).join('\n')}`);
  }
  const projectDir = path.dirname(configPath);
  return {
    config: parsed.data,
    projectDir,
    configPath,
    dataDir: path.resolve(projectDir, parsed.data.data),
    mediaDir: path.resolve(projectDir, parsed.data.media),
  };
}
