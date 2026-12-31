import { dragons } from '../cards.ts';
import { rooms } from '../engine.ts';
import type { Deck, Hill, Res } from '../types.ts';

export type Spot = { c: number; i: number };
/** Something worth showing that happened between two states of the game. Everything that moves, sparkles or sounds starts from one of these. */
export type Moment =
  | { t: 'dig'; who: number; at: Spot; cave: number }
  | { t: 'lure'; who: number; at: Spot; id: number }
  | { t: 'egg'; who: number; at: Spot | 'nest'; n: number } // n < 0: eggs paid away
  | { t: 'cache'; who: number; at: Spot; r: Res; n: number }
  | { t: 'tuck'; who: number; at: Spot; n: number }
  | { t: 'grown'; who: number; at: Spot; id: number }
  | { t: 'coin'; who: number; n: number }
  | { t: 'res'; who: number; r: Res; n: number }
  | { t: 'card'; who: number; of: Deck; n: number }
  | { t: 'walk'; who: number; c: number }
  | { t: 'guild'; who: number; from: number; to: number }
  | { t: 'marker'; who: number; row: number }
  | { t: 'pass'; who: number }
  | { t: 'goal'; round: number; points: number[] }
  | { t: 'round'; round: number }
  | { t: 'over' };

/** What changed, in the order it should be shown: the cause first, what it earned after, the table last. */
export function moments(a: Hill, b: Hill): Moment[] {
  const cause: Moment[] = [], effect: Moment[] = [], end: Moment[] = [];
  b.keepers.forEach((k, who) => {
    const o = a.keepers[who], was = rooms(o);
    if (!o) return;
    ([0, 1, 2] as const).forEach((c) => { if (b.round === a.round && k.walks[c] > o.walks[c]) cause.push({ t: 'walk', who, c }); });
    rooms(k).forEach(({ r, c, i }, n) => {
      const p = was[n].r, at = { c, i };
      if (r.cave !== null && p.cave === null) cause.push({ t: 'dig', who, at, cave: r.cave });
      if (r.dragon !== null && r.dragon !== p.dragon) cause.push({ t: 'lure', who, at, id: r.dragon });
      r.cache.forEach((v, q) => { if (v > p.cache[q]) effect.push({ t: 'cache', who, at, r: q as Res, n: v - p.cache[q] }); });
      if (r.under.length > p.under.length) effect.push({ t: 'tuck', who, at, n: r.under.length - p.under.length });
      if (r.eggs !== p.eggs) effect.push({ t: 'egg', who, at, n: r.eggs - p.eggs });
      if (r.dragon !== null && dragons[r.dragon].food !== undefined && r.bites >= 3 && p.bites < 3) effect.push({ t: 'grown', who, at, id: r.dragon });
    });
    if (k.nest !== o.nest) effect.push({ t: 'egg', who, at: 'nest', n: k.nest - o.nest });
    if (k.guild !== o.guild) effect.push({ t: 'guild', who, from: o.guild, to: k.guild });
    b.squares.forEach((q, row) => { if (q.filter((w) => w === who).length > (a.squares[row]?.filter((w) => w === who).length ?? 0)) effect.push({ t: 'marker', who, row }); });
    k.res.forEach((v, r) => { if (v !== o.res[r]) effect.push({ t: 'res', who, r: r as Res, n: v - o.res[r] }); });
    if (k.coins !== o.coins) effect.push({ t: 'coin', who, n: k.coins - o.coins });
    for (const deck of ['dragon', 'cave'] as const) { const key = deck === 'dragon' ? 'dragons' : 'caves', n = k[key].length - o[key].length; if (n > 0) effect.push({ t: 'card', who, of: deck, n }); }
    if (k.passed && !o.passed) end.push({ t: 'pass', who });
  });
  const scored = b.keepers[0].goals.length;
  if (scored > a.keepers[0].goals.length) end.push({ t: 'goal', round: scored - 1, points: b.keepers.map((k) => k.goals[scored - 1]) });
  if (b.round > a.round) end.push({ t: 'round', round: b.round });
  if (b.over && !a.over) end.push({ t: 'over' });
  return [...cause, ...effect, ...end];
}
