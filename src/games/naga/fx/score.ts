import type { Touch } from '../../../lib/feedback.ts';
import { dragons } from '../cards.ts';
import type { Seat } from '../types.ts';
import type { Moment } from './moments.ts';

/** Milliseconds from the moment something happens, for everyone who has to hit together: hill, sparks, sound and touch. */
export const TIMING = {
  dig: 120, // the rock breaks
  land: 380, // a dragon touches the ground
  gap: 110, // from one effect to the next
  end: 1600, // the last thing in a chain starts no later than this
} as const;

export type Cue =
  | 'dig' | 'landSmall' | 'landMedium' | 'landLarge' | 'sting'
  | 'egg' | 'coin' | 'meat' | 'gold' | 'crystal' | 'milk' | 'tuck' | 'grown'
  | 'step' | 'walk' | 'guild' | 'seal' | 'pass' | 'goal'
  | 'round1' | 'round2' | 'round3' | 'round4' | 'won' | 'lost'
  | 'draw' | 'play' | 'key';
/** One thing to hear, to feel, or both. `up` is in semitones. `small` may be dropped when the phone falls behind. */
export type Beat = { at: number; cue?: Cue; up: number; gain: number; touch?: Touch; small?: boolean };
/** Who is a bot, so that theirs is quieter, and whether to celebrate. Both may be left out. */
export type Table = { seats?: readonly Seat[]; won?: boolean };

/** How loud a bot's moves are beside a person's. */
export const BOT = 0.4;
/** Most effects heard in one chain. */
export const MOST = 8;
const CLOSEST = 60;
/** A five-note ladder. Everything that rings, rings on D, so each step stays in tune with the cave. */
const LADDER = [0, 2, 4, 7, 9];
const FOOD = ['meat', 'gold', 'crystal', 'milk'] as const satisfies readonly Cue[];
const LARGE: [number, Touch][] = [[-170, 'soft'], [0, 'heavy'], [90, 'medium'], [290, 'soft'], [430, 'light'], [570, 'soft']];
/** The drum of the winning tune. */
const CHEER: [number, Touch][] = [[0, 'light'], [360, 'light'], [720, 'medium'], [1080, 'medium'], [1440, 'heavy'], [1800, 'light'], [1980, 'medium'], [2160, 'heavy']];

type Gain = { cue: Cue; n: number; who: number };
function gained(m: Moment): Gain | null {
  switch (m.t) {
    case 'cache': case 'res': return { cue: FOOD[m.r], n: m.n, who: m.who };
    case 'egg': case 'coin': case 'tuck': return { cue: m.t, n: m.n, who: m.who };
    case 'card': return { cue: 'draw', n: m.n, who: m.who };
    case 'grown': return { cue: 'grown', n: 1, who: m.who };
    case 'guild': return { cue: 'guild', n: 1, who: m.who };
    case 'marker': return { cue: 'seal', n: 1, who: m.who };
    default: return null;
  }
}

/** What to play and when. The cause comes first, what it earned climbs after it, the table has the last word. */
export function score(list: readonly Moment[], { seats, won = true }: Table = {}): Beat[] {
  const out: Beat[] = [], bot = (who: number) => seats?.[who] === 'bot', level = (who: number) => (bot(who) ? BOT : 1);
  const feel = (at: number, touches: [number, Touch][]) => touches.forEach(([t, touch]) => out.push({ at: at + t, touch, up: 0, gain: 0 }));

  // More than one cause is rare (a dragon that digs). Two are plenty to hear.
  let hit = -TIMING.gap;
  list.filter((m) => m.t === 'walk' || m.t === 'dig' || m.t === 'lure').slice(0, 2).forEach((m, i) => {
    const at = i * 240, gain = level(m.who) * (i ? 0.8 : 1), mine = !bot(m.who);
    if (m.t === 'walk') { out.push({ at, cue: 'walk', up: 0, gain, touch: mine ? 'light' : undefined }); hit = Math.max(hit, at); return; }
    if (m.t === 'dig') { out.push({ at, cue: 'dig', up: 0, gain }); if (mine) feel(at + TIMING.dig, [[0, 'heavy'], [200, 'soft']]); hit = Math.max(hit, at + TIMING.dig); return; }
    const size = dragons[m.id]?.size ?? 'medium', down = at + TIMING.land;
    out.push({ at, cue: size === 'large' ? 'landLarge' : size === 'medium' ? 'landMedium' : 'landSmall', up: size === 'hatchling' ? 4 : 0, gain });
    if (size === 'large') out.push({ at: down, cue: 'sting', up: 0, gain: gain * 0.8 });
    if (mine) feel(down, size === 'large' ? LARGE : [[0, size === 'medium' ? 'heavy' : 'medium']]);
    hit = Math.max(hit, down);
  });

  // The same gain twice is one gain, said once or a few times over.
  const all = list.map(gained).filter((g) => g !== null), gains: Gain[] = [];
  for (const g of all) if (g.n > 0) { const same = gains.find((o) => o.cue === g.cue && bot(o.who) === bot(g.who)); if (same) same.n += g.n; else gains.push({ ...g }); }
  const quiet = gains.filter((g) => bot(g.who)), heard = gains.filter((g) => !bot(g.who)).concat(quiet.slice(0, gains.length > quiet.length ? 2 : 4));
  const pass = list.find((m) => m.t === 'pass'), goal = list.some((m) => m.t === 'goal'), over = list.some((m) => m.t === 'over'), round = over ? undefined : list.find((m) => m.t === 'round');
  const wait = { pass: pass ? 180 : 0, goal: goal ? 200 : 0, last: over || round ? (goal ? 500 : 200) : 0 };
  const first = hit + TIMING.gap, room = TIMING.end - wait.pass - wait.goal - wait.last - first, most = Math.max(1, Math.min(MOST, Math.floor(room / CLOSEST) + 1));
  const chain = heard.slice(0, most).map((g) => ({ ...g, times: 1 }));
  for (let more = true; more && chain.length;) { more = false; for (const g of chain) if (chain.reduce((s, c) => s + c.times, 0) < Math.min(most, 5) && g.times < Math.min(g.n, REPEAT[g.cue] ?? 1)) { g.times++; more = true; } }
  const beats = chain.flatMap((g) => Array.from({ length: g.times }, () => g)), gap = beats.length > 1 ? Math.min(TIMING.gap, room / (beats.length - 1)) : 0;
  beats.forEach((g, i) => {
    const last = i === beats.length - 1, mine = !bot(g.who);
    // Softer along the way, with the weight on the last one, so that many read as one phrase.
    out.push({ at: Math.round(first + i * gap), cue: g.cue, up: i < LADDER.length ? LADDER[i] : LADDER[LADDER.length - 1], gain: level(g.who) * (last ? 1 : Math.max(0.55, 0.9 - i * 0.07)), touch: mine && (i < 3 || last) ? (g.cue === 'seal' ? 'medium' : 'light') : undefined, small: !last });
  });

  let at = beats.length ? first + (beats.length - 1) * gap : Math.max(0, hit);
  const next = (ms: number) => (out.length ? Math.round(at += ms) : 0);
  if (pass?.t === 'pass') out.push({ at: next(wait.pass), cue: 'pass', up: 0, gain: level(pass.who), touch: bot(pass.who) ? undefined : 'soft' });
  if (goal) out.push({ at: next(wait.goal), cue: 'goal', up: 0, gain: 1, touch: 'medium' });
  if (over) { const t = next(wait.last); out.push({ at: t, cue: won ? 'won' : 'lost', up: 0, gain: 1 }); feel(t, won ? CHEER : [[0, 'soft'], [920, 'soft']]); }
  else if (round?.t === 'round') out.push({ at: next(wait.last), cue: (['round1', 'round2', 'round3', 'round4'] as const)[round.round] ?? 'round4', up: 0, gain: 1, touch: 'soft' });

  // Nothing but a price paid: a small sound going down, so the tap is still answered.
  if (!out.length && all.length) out.push({ at: 0, cue: 'tuck', up: -4, gain: 0.6 * level(all[0].who), touch: bot(all[0].who) ? undefined : 'tick' });
  return out.sort((a, b) => a.at - b.at);
}
/** Gains with enough takes to be said more than once in a row. */
const REPEAT: Partial<Record<Cue, number>> = { coin: 3, egg: 3, meat: 2, gold: 2, crystal: 2, milk: 2, draw: 2, tuck: 2 };
