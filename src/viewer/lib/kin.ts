import type { Line } from '../layout/layout';
import type { Indexed } from './data';

/**
 * How someone is related to the person open, in words, read off the nearest line
 * between them: "Juniper's great-grandfather", "Edmund's son's wife's father".
 *
 * The line is a run of steps to a parent or to a child. Each place it goes down to a
 * child and straight back up to that child's other parent is a marriage; between
 * marriages, a run up to an ancestor and back down is a blood tie (parent, sibling,
 * aunt, cousin…). Common in-law ties get their own word.
 */

const ORD = (n: number) => {
  const s = ['th', 'st', 'nd', 'rd'];
  const v = n % 100;
  return `${n}${s[(v - 20) % 10] || s[v] || s[0]}`;
};
const pick = (sex: string | undefined, m: string, f: string, n: string) => (sex === 'M' ? m : sex === 'F' ? f : n);
/** "", "great-", "2nd great-", "3rd great-"… */
const greats = (n: number) => (n <= 0 ? '' : n === 1 ? 'great-' : `${ORD(n)} great-`);
const TIMES = ['', 'once', 'twice', 'three times'];

/** a blood tie: `up` generations back to the shared ancestor, then `down` to the person */
export function bloodWord(up: number, down: number, sex?: string): string {
  if (!down) return up === 1 ? pick(sex, 'father', 'mother', 'parent') : `${greats(up - 2)}${pick(sex, 'grandfather', 'grandmother', 'grandparent')}`;
  if (!up) return down === 1 ? pick(sex, 'son', 'daughter', 'child') : `${greats(down - 2)}${pick(sex, 'grandson', 'granddaughter', 'grandchild')}`;
  if (up === 1 && down === 1) return pick(sex, 'brother', 'sister', 'sibling');
  if (down === 1) return `${greats(up - 2)}${pick(sex, 'uncle', 'aunt', 'aunt or uncle')}`;
  if (up === 1) return `${greats(down - 2)}${pick(sex, 'nephew', 'niece', 'niece or nephew')}`;
  const removed = Math.abs(up - down);
  return `${ORD(Math.min(up, down) - 1)} cousin${removed ? ` ${TIMES[removed] ?? `${removed} times`} removed` : ''}`;
}

type Hop = { kind: 'blood'; up: number; down: number; to: string } | { kind: 'marriage'; from: string; to: string };

/** the line as blood ties and marriages */
export function hops(line: Line): Hop[] {
  const out: Hop[] = [];
  let up = 0;
  let down = 0;
  for (let i = 0; i < line.back.length; i++) {
    if (!line.back[i]) down++;
    else if (!down) up++;
    else {
      // down to a child and back up to their other parent: the two are a couple
      down--;
      if (up || down) out.push({ kind: 'blood', up, down, to: line.ids[i - 1] });
      out.push({ kind: 'marriage', from: line.ids[i - 1], to: line.ids[i + 1] });
      up = down = 0;
    }
  }
  if (up || down) out.push({ kind: 'blood', up, down, to: line.ids[line.ids.length - 1] });
  return out;
}

/** "great-grandfather", "son's wife's father": who the line's far end is to its near end */
export function kinWords(line: Line, data: Indexed): string {
  const sex = (id: string) => data.people.get(id)?.sex;
  const married = (a: string, b: string) => (data.partnersOf.get(a) ?? []).some((r) => r.a === b || r.b === b);
  const hs = hops(line);
  const words: string[] = [];
  for (let k = 0; k < hs.length; k++) {
    const h = hs[k];
    const next = hs[k + 1];
    if (h.kind === 'marriage') {
      // a spouse's parent or sibling
      if (next?.kind === 'blood' && next.up === 1 && next.down <= 1) {
        words.push(next.down ? pick(sex(next.to), 'brother-in-law', 'sister-in-law', 'sibling-in-law') : pick(sex(next.to), 'father-in-law', 'mother-in-law', 'parent-in-law'));
        k++;
      } else words.push(married(h.from, h.to) ? pick(sex(h.to), 'husband', 'wife', 'spouse') : 'partner');
      continue;
    }
    // a child's or sibling's spouse, or a parent's
    const close = (h.up === 1 && h.down <= 1) || (h.up === 0 && h.down === 1);
    if (next?.kind === 'marriage' && close) {
      const to = sex(next.to);
      words.push(
        h.down === 0
          ? pick(to, 'stepfather', 'stepmother', 'step-parent')
          : h.up === 0
            ? pick(to, 'son-in-law', 'daughter-in-law', 'child-in-law')
            : pick(to, 'brother-in-law', 'sister-in-law', 'sibling-in-law'),
      );
      k++;
      continue;
    }
    words.push(bloodWord(h.up, h.down, sex(h.to)));
  }
  // past two steps, or two with a far generation ("3rd great-grandson's wife"), the chain is
  // harder to follow than to be told plainly
  const far = words.some((w) => /\d(st|nd|rd|th) great-/.test(w));
  return words.length > 2 || (words.length > 1 && far) ? 'relative by marriage' : words.join("'s ");
}

/** "Juniper's great-grandfather", or "Possibly …" when the line runs through other
 *  possible parents; empty for the person themself or someone no line reaches */
export function kinship(line: Line | undefined, data: Indexed): string {
  if (!line || line.ids.length < 2) return '';
  const from = data.people.get(line.ids[0]);
  const who = from?.given || from?.name || '';
  return `${line.ghost.some(Boolean) ? 'Possibly ' : ''}${who}'s ${kinWords(line, data)}`;
}
