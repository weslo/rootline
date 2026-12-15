/**
 * Fit a person's name onto a stone plate: one line when it fits, otherwise two
 * lines broken between words, and only then shortened with an ellipsis. Every
 * plate uses the same size so names read as one set. Measured with a canvas,
 * cached per name.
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
export const NAME_SIZE = 17.5;

export function fitName(name: string, maxW: number): FittedName {
  const key = `${maxW}|${name}`;
  const hit = cache.get(key);
  if (hit) return hit;
  let out: FittedName;
  if (measure(name, NAME_SIZE) <= maxW) out = { lines: [name], size: NAME_SIZE };
  else {
    const words = name.split(/\s+/);
    // the longest first line that fits; the rest goes on line two
    let i = words.length - 1;
    while (i > 1 && measure(words.slice(0, i).join(' '), NAME_SIZE) > maxW) i--;
    const a = words.slice(0, i).join(' ');
    const b = words.slice(i).join(' ');
    out = { lines: [clip(a, NAME_SIZE, maxW), clip(b, NAME_SIZE, maxW)].filter(Boolean), size: NAME_SIZE };
  }
  cache.set(key, out);
  return out;
}

function clip(s: string, size: number, maxW: number) {
  if (measure(s, size) <= maxW) return s;
  let t = s;
  while (t.length > 1 && measure(`${t}…`, size) > maxW) t = t.slice(0, -1);
  return `${t.trimEnd()}…`;
}
