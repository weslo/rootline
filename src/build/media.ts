/**
 * Media pipeline: auto-orient (EXIF), resize, WebP, thumbnails, content hash.
 * Region bboxes are fractions of the auto-oriented image, so resizing never
 * moves them.
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';
import type { Media } from '../schema/records';
import type { MediaOutput } from './bundle';

export interface MediaVariants {
  display: number; // max long edge
  thumb: number;
  full?: number; // omitted on the artifact target
  quality: number;
}

export const VARIANTS = {
  static: { display: 2000, thumb: 420, full: 3300, quality: 80 },
  artifact: { display: 2000, thumb: 420, quality: 76 },
  dev: { display: 2000, thumb: 420, quality: 75 },
} satisfies Record<string, MediaVariants>;

const ALLOWED_INPUT = /\.(jpe?g|png|webp|tiff?|gif)$/i;

export async function processMedia(
  items: Media[],
  mediaDir: string,
  outDir: string,
  variants: MediaVariants,
  urlPrefix = 'media/',
): Promise<{ out: Map<string, MediaOutput>; problems: string[] }> {
  fs.mkdirSync(outDir, { recursive: true });
  const out = new Map<string, MediaOutput>();
  const problems: string[] = [];
  await Promise.all(
    items.map(async (m) => {
      const src = path.resolve(mediaDir, m.file);
      if (!fs.existsSync(src)) {
        problems.push(`media ${m.id}: file not found (${m.file})`);
        return;
      }
      if (!ALLOWED_INPUT.test(src)) {
        problems.push(`media ${m.id}: unsupported file type (${m.file})`);
        return;
      }
      const buf = fs.readFileSync(src);
      const hash = crypto.createHash('sha1').update(buf).update(JSON.stringify(variants)).digest('hex').slice(0, 10);
      const base = `${m.id}.${hash}`;
      const meta = await sharp(buf).rotate().metadata();
      // dimensions after auto-orient
      const oriented = meta.orientation && meta.orientation >= 5 ? { w: meta.height!, h: meta.width! } : { w: meta.width!, h: meta.height! };
      const scale = Math.min(1, variants.display / Math.max(oriented.w, oriented.h));
      const width = Math.round(oriented.w * scale);
      const height = Math.round(oriented.h * scale);
      const write = async (name: string, edge: number) => {
        const file = path.join(outDir, name);
        if (!fs.existsSync(file)) {
          await sharp(buf).rotate().resize({ width: edge, height: edge, fit: 'inside', withoutEnlargement: true }).webp({ quality: variants.quality }).toFile(file);
        }
        return `${urlPrefix}${name}`;
      };
      const o: MediaOutput = {
        src: await write(`${base}.d.webp`, variants.display),
        thumb: await write(`${base}.t.webp`, variants.thumb),
        width,
        height,
      };
      if (variants.full) o.full = await write(`${base}.f.webp`, variants.full);
      out.set(m.id, o);
    }),
  );
  return { out, problems };
}
