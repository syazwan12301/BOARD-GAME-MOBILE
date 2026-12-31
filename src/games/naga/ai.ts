import { caves, dragons, goals, guilds } from './cards.ts';
import { asked, choose, count, dragonAt, dug, eggsOf, filled, legal, rooms, ROUNDS, swaps, tally } from './engine.ts';
import type { Fx, Hill, Keeper, Pick } from './types.ts';

export type Level = 'easy' | 'normal' | 'hard';

/** Roughly how many points one use of an ability brings. */
function worth(fx: readonly Fx[]): number {
  let v = 0;
  for (const f of fx) switch (f.t) {
    case 'res': v += 0.75 * f.n; break;
    case 'coin': v += 1.6 * f.n; break;
    case 'card': v += (f.of === 'dragon' ? 0.75 : 0.55) * f.n; break;
    case 'guild': v += 1.25 * f.n; break;
    case 'egg': v += 1.1 * f.n; break;
    case 'cache': v += (f.free ? 1 : 0.4) * f.n; break;
    case 'tuck': v += (f.deck ? 1 : 0.5) * f.n; break;
    case 'trade': v += Math.max(0.1, worth(f.get) - 0.8) * Math.min(f.n, 1.6); break;
    case 'per': v += worth([f.get]) * 1.6; break;
    case 'all': v += worth([f.fx]) * 0.6; break;
    case 'others': v -= worth([f.fx]) * 0.3; break;
    case 'dig': v += 2; break;
    case 'lure': case 'hatch': v += 3; break;
    case 'pair': v += 1.7; break;
    case 'flip': v += 0.9; break;
  }
  return v;
}
const perWalk = dragons.map((d) => (d.when === 'walk' ? (d.bite ? 0.7 + worth(d.bite) * 0.8 : worth(d.fx)) : 0));
const perNight = dragons.map((d) => (d.when === 'round' ? worth(d.fx) : 0));

/** How good a player's position looks: points now, plus what the hill should still bring in. */
export function outlook(s: Hill, who: number, sharp: boolean): number {
  const k = s.keepers[who], t = tally(s, who), nights = s.over ? 0 : ROUNDS - s.round, later = nights - 1;
  let v = t.total - t.spare;
  // Things in hand are worth less the closer the end is.
  const use = later > 0 ? 1 : 0.45, goods = k.res.reduce((a, b) => a + b, 0);
  v += k.coins * (later > 0 || !k.passed ? 1.75 : 1) + Math.min(9, goods) * 0.72 * use + (k.res.filter(Boolean).length * 0.12) * use;
  const fit = (id: number) => { const d = dragons[id], open = d.homes.some((c) => filled(k, c) < dug(k, c)); return 0.35 + d.points * 0.05 + (open ? 0.3 : 0) + (swaps(k.res, d.cost) ? 0.45 : 0); };
  v += k.dragons.map(fit).sort((a, b) => b - a).slice(0, 7).reduce((a, b, i) => a + b * (i < 3 ? 1 : 0.5), 0) * use + Math.min(5, k.caves.length) * 0.5 * use;
  if (!nights) return v;
  const walks = later * 1.5 + (k.passed ? 0 : Math.min(1, k.coins * 0.25));
  for (let c = 0; c < 3; c++) {
    const n = filled(k, c), row = k.rooms[c].map((r) => (r.dragon === null ? 0 : perWalk[r.dragon])).reduce((a, b) => a + b, 0);
    // One walk down this cave: what the path gives as far as the dragons reach, and the dragons themselves.
    const path = 0.75 + (n > 0 ? 1.25 : 0) + (n > 1 ? 0.75 : 0) + (n > 2 ? 1.1 : 0) + (n > 3 ? 1.6 : 0);
    v += (path + row) * walks * (0.34 + 0.05 * n);
    v += Math.max(0, dug(k, c) - n) * (later > 0 ? 1.5 : 0.35);
  }
  for (const { r } of rooms(k)) {
    if (r.dragon === null) continue;
    v += perNight[r.dragon] * nights * 0.85;
    const d = dragonAt(r)!;
    if (d.grown && r.bites < 3) v += r.bites * 0.5;
  }
  // Eggs pay for digging and for walking again.
  v += Math.min(5, eggsOf(k)) * 0.25 * use;
  if (sharp) {
    // Look at the goals still to be counted, sooner ones more.
    for (let g = s.round; g < ROUNDS; g++) {
      const has = (p: Keeper) => count(p, goals[s.goals[g]].of), mine = has(k), best = Math.max(0, ...s.keepers.filter((p) => p !== k).map(has));
      v += (mine > best ? 3 : mine === best && mine ? 2.2 : mine ? 0.8 : 0) * (g === s.round ? 1 : 0.45) + Math.min(6, mine) * 0.08;
    }
    v += k.markers ? ((k.guild % 6) / 6) * 1.2 : 0;
  }
  return v;
}

/** Plays out the rest of one action the quick way. */
function finish(s: Hill, who: number, sharp: boolean, depth: number): Hill {
  let n = s;
  for (let i = 0; i < depth; i++) {
    const t = asked(n);
    if (!t || t.who !== who || t.t === 'turn') break;
    n = choose(n, quick(n, sharp), true);
  }
  return n;
}
/** How things look if `who` could go again at once and did the best thing left. */
function again(s: Hill, who: number): number {
  const now = outlook(s, who, true);
  if (s.over || s.keepers[who].passed || !s.keepers[who].coins) return now;
  const t: Hill = { ...s, turn: who, stack: [{ t: 'turn', who }] };
  let top = now;
  for (const p of legal(t)) if (p.k !== 'pass') top = Math.max(top, outlook(finish(choose(t, p, true), who, true, 6), who, true));
  return top;
}
/** The best single choice, judged only by how things look straight after it. */
function quick(s: Hill, sharp: boolean): Pick {
  const all = legal(s), t = asked(s)!;
  if (all.length === 1) return all[0];
  let best = all[0], top = -Infinity;
  for (const p of all) {
    let n = choose(s, p, true);
    // A square, a card to pay with or a yes only shows its worth a step or two later.
    for (let i = 0; i < 2; i++) { const a = asked(n); if (!a || a.who !== t.who || a.t === 'turn' || (a.t !== 'pay' && a.t !== 'spot')) break; n = choose(n, legal(n)[0], true); }
    const v = outlook(n, t.who, sharp) + pending(n, t.who);
    if (v > top) { top = v; best = p; }
  }
  return best;
}
/** Work a choice has just earned but not done yet. */
function pending(s: Hill, who: number): number {
  let v = 0;
  for (const t of s.stack) if (t.who === who) {
    if (t.t === 'fx') v += worth([t.fx]);
    else if (t.t === 'then') v += worth(t.fx);
    else if (t.t === 'marker') v += 4;
    else if (t.t === 'more') v += 0.4;
    else if (t.t === 'place') v += dragons[t.id].points * 0.8 + 1.5;
    else if (t.t === 'excavate') v += 1.4 + worth(caves[t.id].fx);
    else if (t.t === 'spot') v += 0.9;
    else if (t.t === 'offer') v += dragons[t.id].points * 0.8;
  }
  return v;
}

/** What a bot does now. */
export function decide(s: Hill, level: Level, r: () => number = Math.random): Pick {
  const all = legal(s), t = asked(s)!, sharp = level !== 'easy', who = t.who;
  if (all.length === 1) return all[0];
  if (t.t !== 'turn' && level !== 'hard') return quick(s, sharp);
  // The same dragon or cave card in two caves differ, two passes do not: score each whole action.
  let list = all;
  if (t.t === 'turn' && level === 'easy' && list.length > 14) list = [...list].sort(() => r() - 0.5).slice(0, 14).concat({ k: 'pass' });
  const fuzz = level === 'easy' ? 7 : level === 'normal' ? 0.8 : 0, k = s.keepers[who];
  let ideas = list
    // Coins left over are only worth a little, so nobody sits on a pile of them.
    .filter((p) => p.k !== 'pass' || list.length === 1 || k.coins < 3 || t.t !== 'turn' || s.round === ROUNDS - 1)
    .map((p) => { const n = finish(choose(s, p, true), who, sharp, level === 'hard' ? 14 : 8); return { p, n, v: outlook(n, who, sharp) + r() * fuzz - (p.k === 'pass' ? 0.4 : 0) }; })
    .sort((a, b) => b.v - a.v);
  if (level === 'hard' && t.t === 'turn') ideas = ideas.slice(0, 5).map((o) => ({ ...o, v: o.v * 0.4 + again(o.n, who) * 0.6 })).sort((a, b) => b.v - a.v);
  return ideas[0].p;
}
/** Guilds by name, for whoever wants to say which one a game uses. */
export const guildName = (s: Hill) => guilds[s.tile].name;
