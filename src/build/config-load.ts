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

/**
 * The engine's own folder: the nearest folder above `from` holding the rootline package.json.
 * Walked up rather than counted, since this code runs from src/build/ (from source) and from
 * dist/ (bundled, where it sits one folder higher): counting two folders up from dist/ landed
 * outside the engine, and a site's config could not load.
 */
export function findEngineRoot(from: string): string {
  for (let dir = path.resolve(from); ; dir = path.dirname(dir)) {
    const pkg = path.join(dir, 'package.json');
    if (fs.existsSync(pkg)) {
      try {
        if (JSON.parse(fs.readFileSync(pkg, 'utf8')).name === 'rootline') return dir;
      } catch {
        /* not a package.json we can read: keep looking */
      }
    }
    if (path.dirname(dir) === dir) throw new Error(`rootline: can't find the engine's package.json above ${from}`);
  }
}

export const ENGINE_ROOT = findEngineRoot(path.dirname(fileURLToPath(import.meta.url)));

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
