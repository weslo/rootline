/**
 * Fit a person's name onto a stone plate, wrapped between words. Every plate
 * uses the same size so names read as one set. Measured with a canvas, cached.
 */
const FAMILY = getComputedStyleSafe('--font-text') || "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif";

function getComputedStyleSafe(v: string) {
  try {
    return getComputedStyle(document.documentElement).getPropertyValue(v).trim();
  } catch {
    return '';
  }
}

let ctx: CanvasRenderingContext2D | null = null;
function measure(text: string, size: number): number {
  if (!ctx) ctx = document.createElement('canvas').getContext('2d');
  if (!ctx) return text.length * size * 0.56;
  ctx.font = `650 ${size}px ${FAMILY}`;
  return ctx.measureText(text).width;
}

export interface FittedName {
  lines: string[];
  size: number;
}

const cache = new Map<string, FittedName>();
export const NAME_SIZE = 20;

/**
 * Greedy wrap between words into at most `maxLines` lines; the first line may be
 * narrower (it shares the top-right corner with the disagreement mark). Only a
 * name that still doesn't fit is shortened, on its last line.
 */
export function fitName(name: string, maxW: number, firstW = maxW, maxLines = 2): FittedName {
  const key = `${maxW}|${firstW}|${maxLines}|${name}`;
  const hit = cache.get(key);
  if (hit) return hit;
  const words = name.split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let i = 0;
  while (i < words.length && lines.length < maxLines) {
    const width = lines.length === 0 ? firstW : maxW;
    let line = words[i++];
    while (i < words.length && measure(`${line} ${words[i]}`, NAME_SIZE) <= width) line += ` ${words[i++]}`;
    lines.push(line);
  }
  if (i < words.length) lines[lines.length - 1] += ` ${words.slice(i).join(' ')}`;
  const out = { lines: lines.map((l, j) => clip(l, NAME_SIZE, j === 0 ? firstW : maxW)), size: NAME_SIZE };
  cache.set(key, out);
  return out;
}

function clip(s: string, size: number, maxW: number) {
  if (measure(s, size) <= maxW) return s;
  let t = s;
  while (t.length > 1 && measure(`${t}…`, size) > maxW) t = t.slice(0, -1);
  return `${t.trimEnd()}…`;
}
