/**
 * Generates the demo family's placeholder documents: aged paper, ruled
 * "handwriting" scribbles and signatures drawn as paths. Clearly marked as
 * fictional placeholders; the scribble lines line up with the regions in
 * examples/demo-family/data/overlay/records.yaml.
 */
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const here = path.dirname(fileURLToPath(import.meta.url));
const outDir = path.join(here, '..', 'examples', 'demo-family', 'media');

let seed = 7;
const rnd = () => {
  seed = (seed * 16807) % 2147483647;
  return seed / 2147483647;
};

function scribble(x: number, y: number, w: number, h: number, slant = 0.25): string {
  // a run of looping strokes that reads as cursive at a glance
  let d = `M ${x} ${y + h * 0.6}`;
  let cx = x;
  while (cx < x + w) {
    const step = 6 + rnd() * 10;
    const up = y + h * (0.1 + rnd() * 0.3);
    const down = y + h * (0.65 + rnd() * 0.15);
    d += ` C ${cx + step * slant} ${up}, ${cx + step * 0.8} ${up}, ${cx + step} ${down}`;
    cx += step;
    if (rnd() < 0.12) {
      cx += 8 + rnd() * 10; // word gap
      d += ` M ${cx} ${y + h * 0.6}`;
    }
  }
  return d;
}

function doc(opts: { w: number; h: number; title: string; lines: Array<[number, number, number, number]>; sigs: Array<[number, number, number, number]>; tint: string }) {
  const { w, h } = opts;
  const stains = Array.from({ length: 6 }, () => `<circle cx="${rnd() * w}" cy="${rnd() * h}" r="${40 + rnd() * 160}" fill="#8a6a3b" opacity="${0.03 + rnd() * 0.05}"/>`).join('');
  const lines = opts.lines.map(([x, y, lw, lh]) => `<path d="${scribble(x * w, y * h, lw * w, lh * h)}" fill="none" stroke="#3b2a1e" stroke-width="2.2" stroke-linecap="round" opacity="0.85"/>`).join('');
  const sigs = opts.sigs.map(([x, y, sw, sh]) => `<path d="${scribble(x * w, y * h, sw * w, sh * h, 0.7)}" fill="none" stroke="#24180f" stroke-width="3.2" stroke-linecap="round"/>`).join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">
  <defs>
    <radialGradient id="g" cx="50%" cy="45%" r="75%"><stop offset="0" stop-color="${opts.tint}"/><stop offset="1" stop-color="#c9a974"/></radialGradient>
  </defs>
  <rect width="${w}" height="${h}" fill="url(#g)"/>
  ${stains}
  <rect x="18" y="18" width="${w - 36}" height="${h - 36}" fill="none" stroke="#7a5c3a" stroke-width="2" opacity="0.4"/>
  <text x="${w / 2}" y="${h * 0.12}" text-anchor="middle" font-family="Georgia, serif" font-size="${w * 0.032}" fill="#4a3624" opacity="0.8">${opts.title}</text>
  ${lines}
  ${sigs}
  <text x="${w / 2}" y="${h - 34}" text-anchor="middle" font-family="Helvetica, Arial, sans-serif" font-size="${w * 0.018}" fill="#5a4630" opacity="0.7">ROOTLINE DEMO · FICTIONAL PLACEHOLDER DOCUMENT</text>
</svg>`;
}

const DOCS = [
  {
    file: 'baptism-ezra-1881.png', w: 1400, h: 1000, tint: '#efe0bf', title: 'Baptisms · St. Brennow · 1881',
    lines: [[0.1, 0.30, 0.8, 0.08], [0.1, 0.40, 0.8, 0.08], [0.1, 0.50, 0.55, 0.08]] as Array<[number, number, number, number]>,
    sigs: [[0.55, 0.62, 0.32, 0.1]] as Array<[number, number, number, number]>,
  },
  {
    file: 'obadiah-letter-1731.png', w: 1100, h: 1400, tint: '#f1e4c6', title: 'Port Sennick, the 9th of May 1731',
    lines: [[0.1, 0.22, 0.8, 0.08], [0.1, 0.34, 0.8, 0.08], [0.1, 0.46, 0.8, 0.08], [0.1, 0.58, 0.6, 0.08]] as Array<[number, number, number, number]>,
    sigs: [[0.5, 0.7, 0.4, 0.12]] as Array<[number, number, number, number]>,
  },
  {
    file: 'marriage-walter-hester-1924.png', w: 1400, h: 1000, tint: '#f4ead5', title: 'Certificate of Marriage · Harrowmere · 1924',
    lines: [[0.12, 0.28, 0.76, 0.07], [0.12, 0.38, 0.76, 0.07], [0.12, 0.48, 0.5, 0.07]] as Array<[number, number, number, number]>,
    sigs: [[0.1, 0.66, 0.36, 0.1], [0.54, 0.66, 0.36, 0.1]] as Array<[number, number, number, number]>,
  },
];

for (const d of DOCS) {
  await sharp(Buffer.from(doc(d))).png({ compressionLevel: 9 }).toFile(path.join(outDir, d.file));
  console.log('wrote', d.file);
}
