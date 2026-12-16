/** A contact sheet of every face, at plate and far-zoom sizes: tsx scripts/faces-sheet.tsx out.html */
import { renderToStaticMarkup } from 'react-dom/server';
import { FaceDefs, FACE_PERIODS } from '../src/viewer/lib/faces';
import { readFileSync, writeFileSync } from 'node:fs';

// the viewer's own tokens and face rules, so the sheet shows what ships
const css = readFileSync(new URL('../src/viewer/theme/base.css', import.meta.url), 'utf8');
const root = css.slice(css.indexOf(':root {'), css.indexOf('}', css.indexOf(':root {')) + 1);
const faceRules = css.split('\n').filter((l) => /^\.(f-|medal-bg|medal-ring)/.test(l)).join('\n');

const defs = renderToStaticMarkup(<svg width="0" height="0" style={{ position: 'absolute' }}><defs><FaceDefs /></defs></svg>);
const medal = (id: string, r: number) =>
  `<svg width="${2 * r + 4}" height="${2 * r + 4}" viewBox="${-r - 2} ${-r - 2} ${2 * r + 4} ${2 * r + 4}"><circle class="medal-bg" r="${r}"/><use href="#${id}" x="${-r}" y="${-r}" width="${2 * r}" height="${2 * r}"/><circle class="medal-ring" r="${r}"/></svg>`;
const names: Record<string, string[]> = { M: ['Tobias Ashdown', 'born 1964'], F: ['Clara Penrose', '1934 – 2011'], U: ['Rowan Quayle', 'c. 1720 – ?'] };
const plate = (id: string, sex: string) =>
  `<div class="plate">${medal(id, 27)}<div><div class="n">${names[sex][0]}</div><div class="d">${names[sex][1]}</div></div></div>`;
let rows = '';
for (const p of FACE_PERIODS) {
  rows += `<tr><th>${p.label}</th>`;
  for (const s of ['M', 'F', 'U']) {
    const id = `face-${p.id}-${s}`;
    rows += `<td><div class="cell">${medal(id, 44)}${medal(id, 22)}${medal(id, 11)}${medal(id, 7)}</div>${plate(id, s)}</td>`;
  }
  rows += '</tr>';
}
const html = `<!doctype html><meta charset=utf-8><title>faces</title><style>
${root}
${faceRules}
body{margin:0;padding:24px;background:#323940;font:15px -apple-system,sans-serif;color:#e6e2d8}
table{border-collapse:separate;border-spacing:14px}
th{font-weight:500;text-align:right;color:#c2c8cb;width:110px}
td{background:#2d3439;padding:12px;border-radius:10px}
.cell{display:flex;align-items:center;gap:10px;margin-bottom:10px}
.plate{position:relative;display:flex;align-items:center;gap:12px;width:260px;height:80px;box-sizing:border-box;padding:0 14px 0 0;margin-left:10px;border-radius:12px;background:var(--card);border:1.5px solid var(--plate-edge)}
.plate svg{margin-left:-11px}
.n{font-weight:650;font-size:20px;color:var(--card-ink)}.d{font-size:17px;color:var(--ink-soft)}
</style>${defs}<table>${rows}</table>`;
const out = process.argv[2] ?? 'faces.html';
writeFileSync(out, html);
console.log(`wrote ${out}`);
