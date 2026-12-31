import { canInvite, canStart, collect, DX, DZ, gridOf, income, invite, mulberry, N, offers, perches, plan, setStep, shop, SPAN, tintAt, tops, tryStep } from './engine.ts';
import type { Card, Dir, Gift, Path, Spot, Tint, Tower } from './types.ts';

export type Skill = 'easy' | 'normal' | 'hard';
const SKILL = {
  easy: { nodes: 1500, noise: 5, bridges: 3 },
  normal: { nodes: 9000, noise: 1.2, bridges: 5 },
  hard: { nodes: 36000, noise: 0, bridges: 9 },
} as const;

const bulk = (g: Gift) => g.any + g.block + g.bridge + g.tall * 2.5;
/** Rounds left, judged by how fast goods are leaving the shelf. */
function roundsLeft(s: Tower): number {
  if (s.ending) return 0;
  const drain = s.players.reduce((n, p) => { const g = income(p); return n + bulk(g) + 2; }, 0);
  return Math.max(0.5, Math.min(14, (s.supply.block + s.supply.bridge) / drain));
}
const worth = (left: number) => 0.62 * Math.min(1, left / 3); // points a loose block or bridge will turn into

type Basket = { value: number; cards: Card[]; slots: number[] };
/** Best thing to do with each number of credits, for one flower. */
function baskets(s: Tower, tint: Tint, left: number): Basket[] {
  const open = offers(s, tint), w = worth(left), b = s.players[s.turn], out: Basket[] = Array.from({ length: 13 }, () => ({ value: 0, cards: [], slots: [] }));
  const flow = (c?: Card) => (c ? bulk(c.each) * w * Math.max(0, left - 0.5) : 0);
  for (let m = 1; m < 1 << open.length; m++) {
    const cards = open.filter((_, i) => m & (1 << i)), cost = cards.reduce((n, c) => n + c.cost, 0);
    if (cost > 12) continue;
    const now = b.slots.map((p) => flow(p.at(-1))), slots: number[] = [];
    let value = 0;
    for (const c of [...cards].sort((p, q) => flow(p) - flow(q))) {
      let at = b.slots.findIndex((p, i) => !p.length && !slots.includes(i));
      if (at < 0) at = now.indexOf(Math.min(...now));
      // First delivery lands this turn, so an income card always pays out once.
      value += c.points + (bulk(c.once) + bulk(c.each)) * w + flow(c) - now[at];
      now[at] = flow(c); slots.push(at);
    }
    const sorted = [...cards].sort((p, q) => flow(p) - flow(q));
    if (value > out[cost].value) out[cost] = { value, cards: sorted, slots };
  }
  for (let i = 1; i < out.length; i++) if (out[i - 1].value > out[i].value) out[i] = out[i - 1];
  return out;
}

export type Idea = { path: Path; value: number };
/** Look through staircases depth first, a few levels per bridge. Every start tile gets an equal share of `nodes`. */
export function think(s: Tower, skill: Skill, rand: () => number = Math.random): Idea | null {
  const { nodes, noise, bridges } = SKILL[skill];
  const g = gridOf(s), hand = s.players[s.turn].hand, left = roundsLeft(s), w = worth(left), high = tops(s), peak = Math.max(...high);
  const table = ([0, 1, 2] as Tint[]).map((t) => baskets(s, t, left));
  let reach = 0;
  const most = Math.min(bridges, hand.bridge), afford = hand.block + hand.tall * 3;
  const starts: number[] = [];
  for (let i = 0; i < N * N; i++) if (canStart(s, g, i % N, (i / N) | 0)) starts.push(i);
  for (let i = starts.length - 1; i > 0; i--) { const j = (rand() * (i + 1)) | 0; [starts[i], starts[j]] = [starts[j], starts[i]]; }

  let best: Idea | null = null, budget = 0;
  const steps: Path['steps'] = [], been = new Set<number>();
  const dig = (sx: number, sz: number, x: number, z: number, base: number, used: number, attached: boolean, feast: boolean) => {
    if (budget <= 0 || steps.length >= reach) return;
    const turn = (rand() * 4) | 0;
    for (let q = 0; q < 4; q++) {
      const d = ((q + turn) % 4) as Dir;
      const to = (z + DZ[d] * SPAN) * N + x + DX[d] * SPAN;
      if (been.has(to)) continue;
      let tried = 0;
      for (let y = base; y <= base + afford - used && tried < (reach < 3 ? 9 : 3); y++) {
        const st = tryStep(g, x, z, base, d, y);
        if (!st) continue;
        const cost = used + st.near + st.far;
        if (cost > afford) { if (st.near > afford - used) break; continue; }
        tried++; budget--;
        const on = attached || st.on, big = feast || st.near >= 5 || st.far >= 5;
        steps.push({ d, y });
        setStep(g, x, z, base, d, y, st, true);
        const ex = x + DX[d] * SPAN, ez = z + DZ[d] * SPAN, top = y + 1;
        if (on && !g[(top * N + ez) * N + ex]) {
          const t = tintAt(s.map, sx, sz), n = steps.length, credits = Math.min(12, n + (top > high[t] ? 1 : 0));
          const value = table[t][credits].value - (n + cost) * w * 0.55 + (big ? 4 : 0) + (t === 2 && s.lotongBy !== s.turn ? 1 : 0)
            + (s.guests && top > peak && s.butterflyBy !== s.turn ? 1 : 0) + (rand() - 0.5) * noise;
          if (!best || value > best.value) {
            const path = { x: sx, z: sz, steps: steps.map((v) => ({ ...v })) };
            // Block counts here ignore whether tall blocks divide evenly, so check the winner properly.
            if (!plan(s, path).fault) best = { path, value };
          }
        }
        been.add(to);
        dig(sx, sz, ex, ez, top, cost, on, big);
        been.delete(to);
        setStep(g, x, z, base, d, y, st, false);
        steps.pop();
      }
    }
  };
  const sweep = (depth: number, pool: number) => {
    reach = Math.min(depth, most);
    starts.forEach((i, k) => {
      const share = Math.ceil(pool / (starts.length - k));
      budget = share; been.clear(); been.add(i);
      dig(i % N, (i / N) | 0, i % N, (i / N) | 0, 0, 0, false, false);
      pool -= share - Math.max(0, budget);
    });
  };
  // Every short staircase first, in full, so one that fits is never missed; then the long ones.
  sweep(2, Infinity);
  if (!best) sweep(3, Infinity);
  if (most > 2) sweep(most, nodes);
  return best;
}

export function pickCards(s: Tower, skill: Skill): { cards: Card[]; slots: number[] } {
  if (!s.built) return { cards: [], slots: [] };
  const all = baskets(s, s.built.tint, skill === 'easy' ? 4 : roundsLeft(s));
  return all[Math.min(12, s.built.credits)];
}
/** How many of the free choices to take as blocks: a little over one block per bridge. */
export function pickBlocks(s: Tower): number {
  const { any: n } = s.gift, was = s.players[s.turn].hand;
  const hand = { block: was.block + s.gift.block, bridge: was.bridge + s.gift.bridge, tall: was.tall + s.gift.tall };
  const target = Math.round(((hand.block + hand.tall * 3 + hand.bridge + n) * 0.56) - hand.block - hand.tall * 3);
  return Math.max(0, n - Math.max(0, s.supply.bridge - s.gift.bridge), Math.min(n, target, Math.max(0, s.supply.block - s.gift.block)));
}
export function pickPerch(s: Tower, rand: () => number = Math.random): Spot {
  // Sit where it hurts most: high ends are the ones worth climbing from.
  return perches(s).sort((a, b) => b.y - a.y + (rand() - 0.5) * 0.1)[0];
}

/** Everything after the staircase, for a bot. */
export function finish(s: Tower, skill: Skill): Tower {
  if (s.phase === 'shop') { const b = pickCards(s, skill); s = shop(s, b.cards, b.slots); }
  return s.phase === 'collect' ? collect(s, pickBlocks(s)) : s;
}
/** What a bot does at the start of its turn: build as it is, or let the frog help if that is clearly worth his three points. */
export function decide(s: Tower, skill: Skill, rand: () => number = Math.random): { from: Tower; path: Path } | null {
  const idea = think(s, skill, rand);
  if (skill !== 'easy' && canInvite(s)) {
    const from = invite(s), helped = think(from, skill, rand);
    if (helped && helped.value - 3 > (idea?.value ?? -9)) return { from, path: helped.path };
  }
  return idea && { from: s, path: idea.path };
}
export { mulberry };
