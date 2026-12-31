import type { Builder, Built, Card, Dir, Gift, Goods, Path, Piece, Seat, Spot, Tint, Tower } from './types.ts';

// A bridge covers 4 cells: a foot, two in the middle, a foot. Its feet are therefore SPAN = 3 cells apart, so
// everything joined to the tower stands on every third cell. Those cells are the plates, PLATES x PLATES of
// them: a staircase started anywhere else could never meet the tower.
export const SPAN = 3, PLATES = 8, N = SPAN * (PLATES - 1) + 1, H = 40;
export const DX = [1, 0, -1, 0], DZ = [0, 1, 0, -1];
/** Printed on everyone's shelf: this much arrives every turn, cards or no cards. */
export const HOME_GIFT: Gift = { any: 0, block: 2, bridge: 1, tall: 0 };
export const FLOWERS_EACH = 16, FEASTS = 14;

// Four grounds to build on: L light green, D dark green, G gold. The first staircase always starts on the gold
// hole in the middle (column 4, row 5).
export const MAPS: readonly (readonly string[])[] = [
  ['LLDDDGGG', 'LLLDDDGG', 'GLLLDDLL', 'GGDDDLLL', 'GGDGDDLG', 'DDLLGGLG', 'DDDLLGGD', 'DGGLLLDD'],
  ['GGLLLLDD', 'GDDLLDDD', 'DDDGGDDL', 'DLLGGLLL', 'LLLGLLGG', 'LGGDDLGG', 'GGDDDDDG', 'GLLLDDLL'],
  ['DDDGGLLL', 'DGGGLLLD', 'LLGDDLDD', 'LLLDDDDG', 'GLLGDGGG', 'GGDDLLGG', 'GDDLLLLD', 'DDGGLLDD'],
  ['LGGDDGGL', 'LLGDDGLL', 'DLLLLLLD', 'DDLDDLDD', 'GDDGGDDG', 'GGLLLLGG', 'DGLLDDGL', 'DDGGDDLL'],
];
export const tintAt = (map: number, x: number, z: number) => 'LDG'.indexOf(MAPS[map][z / SPAN][x / SPAN]) as Tint;
export const isPlate = (x: number, z: number) => x % SPAN === 0 && z % SPAN === 0;
export const inside = (x: number, z: number) => x >= 0 && z >= 0 && x < N && z < N;

/* ---------- What fills each unit of space ---------- */
const BLOCK = 1, END = 2, MIDDLE = 3, FLOWER = 4, GUEST = 5; // nothing can stand on MIDDLE or GUEST
export type Grid = Uint8Array;
const at = (x: number, y: number, z: number) => (y * N + z) * N + x;

function put(g: Grid, p: Piece) {
  if (p.k === 'bridge') for (let i = 0; i <= SPAN; i++) g[at(p.x + DX[p.d!] * i, p.y, p.z + DZ[p.d!] * i)] = i % SPAN ? MIDDLE : END;
  else for (let i = 0; i < (p.k === 'tall' ? 3 : 1); i++) g[at(p.x, p.y + i, p.z)] = p.k === 'flower' ? FLOWER : BLOCK;
}
export function gridOf(s: Pick<Tower, 'pieces' | 'lotong' | 'frog' | 'butterfly'>): Grid {
  const g = new Uint8Array(N * N * H);
  for (const p of s.pieces) put(g, p);
  for (const v of [s.lotong, s.frog, s.butterfly]) if (v) g[at(v.x, v.y, v.z)] = GUEST;
  return g;
}

/** Blocks needed under level `y` here, or -1 if whatever is below cannot carry them. `on` = they stand on something already built. */
function fill(g: Grid, x: number, z: number, y: number): { n: number; on: boolean } | null {
  let n = 0, v = y - 1;
  while (v >= 0 && g[at(x, v, z)] === 0) { n++; v--; }
  if (v < 0) return { n, on: false };
  const t = g[at(x, v, z)];
  return t === MIDDLE || t === GUEST ? null : { n, on: true };
}

export type Step = { near: number; far: number; on: boolean };
/** Can a bridge leave (x,z), where the next free level is `base`, along `d`, with its feet on level `y`? */
export function tryStep(g: Grid, x: number, z: number, base: number, d: Dir, y: number): Step | null {
  const ex = x + DX[d] * SPAN, ez = z + DZ[d] * SPAN;
  if (!inside(ex, ez) || !Number.isInteger(y) || y < base || y > H - 3) return null;
  for (let v = base; v <= y; v++) if (g[at(x, v, z)]) return null;
  for (let i = 1; i <= SPAN; i++) if (g[at(x + DX[d] * i, y, z + DZ[d] * i)]) return null;
  const f = fill(g, ex, ez, y);
  return f && { near: y - base, far: f.n, on: f.on };
}
const run = (g: Grid, x: number, z: number, from: number, n: number, v: number) => { for (let i = 0; i < n; i++) g[at(x, from + i, z)] = v; };
export function setStep(g: Grid, x: number, z: number, base: number, d: Dir, y: number, st: Step, on: boolean) {
  const ex = x + DX[d] * SPAN, ez = z + DZ[d] * SPAN;
  run(g, x, z, base, st.near, on ? BLOCK : 0);
  run(g, ex, ez, y - st.far, st.far, on ? BLOCK : 0);
  for (let i = 0; i <= SPAN; i++) g[at(x + DX[d] * i, y, z + DZ[d] * i)] = on ? (i % SPAN ? MIDDLE : END) : 0;
}

/** Tall blocks first, since each saves three. Null if the hand cannot cover it. */
export function spend(runs: number[], bridges: number, hand: Goods): Goods | null {
  let tall = 0, block = 0;
  for (const r of runs) { const t = Math.min((r / 3) | 0, hand.tall - tall); tall += t; block += r - t * 3; }
  return block <= hand.block && bridges <= hand.bridge ? { block, bridge: bridges, tall } : null;
}

export type Fault = 'start' | 'blocked' | 'hand' | 'turn' | 'empty' | 'loose' | 'flower';
export type Plan = { fault: Fault | null; pieces: Piece[]; cost: Goods; end: Spot; attached: boolean; feast: boolean; ends: Spot[]; runs: number[] };

export const tops = (s: Pick<Tower, 'pieces'>): [number, number, number] => {
  const t: [number, number, number] = [-1, -1, -1];
  for (const p of s.pieces) if (p.k === 'flower') t[p.c] = Math.max(t[p.c], p.y);
  return t;
};
const flowersLeft = (s: Tower, t: Tint) => FLOWERS_EACH - s.pieces.reduce((n, p) => n + (p.k === 'flower' && p.c === t ? 1 : 0), 0);
export const canStart = (s: Tower, g: Grid, x: number, z: number) => inside(x, z) && isPlate(x, z) && g[at(x, 0, z)] === 0 && flowersLeft(s, tintAt(s.map, x, z)) > 0;

/** Lay a path out piece by piece. `fault` says what is wrong with it as it stands. */
export function plan(s: Tower, path: Path): Plan {
  const g = gridOf(s), hand = s.players[s.turn].hand, by = s.turn;
  const pieces: Piece[] = [], runs: number[] = [], ends: Spot[] = [];
  let x = path.x, z = path.z, base = 0, attached = false, feast = false, fault: Fault | null = null, tallLeft = path.save ? 0 : hand.tall;
  const been = new Set([z * N + x]);
  if (!canStart(s, g, x, z)) fault = 'start';
  const stack = (cx: number, cz: number, from: number, n: number) => {
    if (!n) return;
    runs.push(n); if (n >= 5) feast = true;
    let v = from, left = n;
    while (left >= 3 && tallLeft > 0) { pieces.push({ k: 'tall', x: cx, z: cz, y: v, c: (cx + cz) % 3, by }); v += 3; left -= 3; tallLeft--; }
    while (left--) { pieces.push({ k: 'block', x: cx, z: cz, y: v, c: (cx * 2 + cz + v) % 4, by }); v++; }
  };
  for (const { d, y } of path.steps) {
    if (fault) break;
    // Straight on or a right angle. Never back, and never round in a loop onto itself.
    const to = (z + DZ[d] * SPAN) * N + x + DX[d] * SPAN;
    if (been.has(to)) { fault = 'turn'; break; }
    been.add(to);
    const st = tryStep(g, x, z, base, d, y);
    if (!st) { fault = 'blocked'; break; }
    stack(x, z, base, st.near);
    setStep(g, x, z, base, d, y, st, true);
    pieces.push({ k: 'bridge', x, z, y, d, c: 0, by });
    ends.push({ x, z, y: y + 1 });
    x += DX[d] * SPAN; z += DZ[d] * SPAN;
    stack(x, z, y - st.far, st.far);
    attached ||= st.on && !ownBelow(pieces, x, z, y - st.far - 1);
    ends.push({ x, z, y: y + 1 });
    base = y + 1;
  }
  const bridges = path.steps.length, cost = spend(runs, bridges, path.save ? { ...hand, tall: 0 } : hand);
  const end = { x, z, y: base };
  if (!fault && !cost) fault = 'hand';
  if (!fault && !bridges) fault = 'empty';
  if (!fault && !attached) fault = 'loose';
  if (!fault && g[at(x, base, z)]) fault = 'flower';
  return { fault, pieces, cost: cost ?? { block: 0, bridge: bridges, tall: 0 }, end, attached, feast, ends, runs };
}
const ownBelow = (ps: Piece[], x: number, z: number, y: number) => ps.some((p) => p.k === 'bridge'
  ? p.y === y && ((p.x === x && p.z === z) || (p.x + DX[p.d!] * SPAN === x && p.z + DZ[p.d!] * SPAN === z))
  : p.x === x && p.z === z && y >= p.y && y < p.y + (p.k === 'tall' ? 3 : 1));

/** The lowest `count` levels a bridge could sit on when leaving here. */
export function levels(g: Grid, x: number, z: number, base: number, d: Dir, max: number): number[] {
  const out: number[] = [];
  for (let y = base; y <= base + max; y++) if (tryStep(g, x, z, base, d, y)) out.push(y);
  return out;
}

/* ---------- Order cards ---------- */
const g0 = (any = 0, tall = 0, block = 0, bridge = 0): Gift => ({ any, tall, block, bridge });
export const addGifts = (a: Gift, b: Gift) => g0(a.any + b.any, a.tall + b.tall, a.block + b.block, a.bridge + b.bridge);
type Spec = [points: number, once: Gift, each: Gift];
const each = (block: number, bridge: number, tall = 0) => g0(0, tall, block, bridge);
/** Any-flower cards deliver once and never again. */
const ANY: Record<number, Spec[]> = {
  1: [[1, g0(1), g0()], [0, g0(2), g0()], [0, g0(0, 1), g0()], [1, g0(1), g0()]],
  2: [[1, g0(2), g0()], [2, g0(1), g0()], [1, g0(0, 1), g0()], [0, g0(3), g0()]],
  6: [[10, g0(), g0()], [9, g0(1), g0()], [10, g0(), g0()], [9, g0(0, 1), g0()], [8, g0(3), g0()], [10, g0(), g0()]],
};
/** Each ground has its own habit: light green brings arches, dark green blocks, gold both, and now and then a tall one. */
const TINTED: Record<Tint, Record<number, Spec[]>> = {
  0: {
    3: [[2, g0(1), each(0, 1)], [1, g0(1), each(1, 1)], [2, g0(), each(1, 1)], [1, g0(), each(0, 2)], [2, g0(2), each(1, 0)]],
    4: [[3, g0(1), each(0, 2)], [3, g0(), each(1, 2)], [2, g0(2), each(1, 2)], [3, g0(2), each(1, 1)], [2, g0(0, 1), each(0, 2)]],
    5: [[6, g0(), each(1, 1)], [5, g0(1), each(0, 2)], [6, g0(1), each(0, 1)], [5, g0(), each(1, 2)], [6, g0(0, 1), each(0, 1)]],
  },
  1: {
    3: [[1, g0(1), each(1, 1)], [2, g0(1), each(1, 0)], [2, g0(), each(2, 0)], [1, g0(), each(3, 0)], [2, g0(0, 1), each(1, 0)]],
    4: [[3, g0(), each(3, 0)], [2, g0(0, 1), each(0, 2)], [3, g0(1), each(2, 0)], [2, g0(1), each(2, 1)], [3, g0(0, 1), each(1, 0)]],
    5: [[6, g0(0, 1), each(2, 0)], [6, g0(), each(1, 1)], [5, g0(1), each(2, 1)], [6, g0(2), each(1, 0)], [5, g0(), each(3, 0)]],
  },
  2: {
    3: [[1, g0(1), each(2, 1)], [2, g0(1), each(1, 0)], [1, g0(0, 1), each(1, 0)], [2, g0(), each(1, 1)], [1, g0(), each(2, 1)]],
    4: [[2, g0(0, 1), each(0, 2)], [3, g0(), each(1, 1)], [2, g0(), each(2, 2)], [2, g0(1), each(1, 2)], [3, g0(0, 1), each(0, 1)]],
    5: [[5, g0(), each(0, 0, 1)], [6, g0(1), each(0, 1)], [5, g0(), each(2, 1)], [6, g0(0, 1), each(1, 0)], [5, g0(1), each(1, 1)]],
  },
};
/** Twelve piles: any-colour 1, 2 and 6, then 3, 4 and 5 for each flower. */
export const pileOf = (tint: Tint | null, cost: number) => (tint === null ? [1, 2, 6].indexOf(cost) : 3 + tint * 3 + cost - 3);
function deck(rand: () => number): Card[][] {
  let id = 0;
  const pile = (tint: Tint | null, cost: number, copies: number) => {
    const cards = Array.from({ length: copies }, () => (tint === null ? ANY[cost] : TINTED[tint][cost])).flat().map(([points, once, every]) => ({ id: id++, tint, cost, points, once, each: every }));
    for (let i = cards.length - 1; i > 0; i--) { const j = (rand() * (i + 1)) | 0; [cards[i], cards[j]] = [cards[j], cards[i]]; }
    return cards;
  };
  const out = [pile(null, 1, 2), pile(null, 2, 2), pile(null, 6, 1)]; // 67 cards with the nine below
  for (const t of [0, 1, 2] as Tint[]) for (const c of [3, 4, 5]) out.push(pile(t, c, 1));
  return out;
}
export const mulberry = (a: number) => () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };

/* ---------- Turns ---------- */
const STARTS: Goods[] = [{ bridge: 2, block: 0, tall: 0 }, { bridge: 2, block: 1, tall: 0 }, { bridge: 2, block: 2, tall: 0 }, { bridge: 2, block: 2, tall: 0 }];

export function newTower(seats: Seat[], guests = false, map = 0, seed = (Math.random() * 2 ** 31) | 0): Tower {
  const m = SPAN * (PLATES >> 1), x = m - SPAN; // up from the gold hole, round a corner, and up again
  return {
    pieces: [
      { k: 'bridge', x, z: m, y: 0, d: 3, c: 1, by: -1 }, { k: 'block', x: m, z: x, y: 0, c: 2, by: -1 },
      { k: 'bridge', x, z: x, y: 1, d: 0, c: 0, by: -1 }, { k: 'flower', x: m, z: x, y: 2, c: 2, by: -1 },
    ],
    players: seats.map((seat, i): Builder => ({ seat, hand: { ...STARTS[i] }, slots: [[], [], [], []], feasts: 0 })),
    map, piles: deck(mulberry(seed)), 
    // The first staircase and the starting hands come out of the same tray.
    supply: seats.reduce((n, _, i) => ({ block: n.block - STARTS[i].block, bridge: n.bridge - STARTS[i].bridge, tall: 16 }), { block: 80 - 1, bridge: 80 - 2, tall: 16 }),
    turn: 0, round: 1, phase: 'build', built: null, gift: g0(), lotong: null, lotongBy: -1,
    guests, butterfly: null, butterflyBy: -1, frog: null, frogBy: -1, invited: false, ending: false,
  };
}
const edit = (s: Tower, by: number, f: (b: Builder) => Builder) => s.players.map((p, i) => (i === by ? f(p) : p));

/** Steps 1 to 3: build, crown it with the start tile's flower, count credits. */
export function build(s: Tower, path: Path): Tower {
  if (s.phase !== 'build') throw new Error('Not building');
  const p = plan(s, path);
  if (p.fault) throw new Error(`Bad staircase: ${p.fault}`);
  if (s.invited && !p.cost.tall) s = uninvite(s); // his block was for this turn only
  const tint = tintAt(s.map, path.x, path.z), high = tops(s), record = p.end.y > high[tint];
  const flower: Piece = { k: 'flower', ...p.end, c: tint, by: s.turn };
  const built: Built = { credits: path.steps.length + (record ? 1 : 0), tint, feast: p.feast && s.players.reduce((n, b) => n + b.feasts, 0) < FEASTS, ends: p.ends, bridges: path.steps.length, record };
  const next: Tower = {
    ...s, pieces: [...s.pieces, ...p.pieces, flower], phase: 'shop', built,
    players: edit(s, s.turn, (b) => ({ ...b, hand: { block: b.hand.block - p.cost.block, bridge: b.hand.bridge - p.cost.bridge, tall: b.hand.tall - p.cost.tall } })),
  };
  // The butterfly only cares about the single highest flower on the tray.
  if (s.guests && p.end.y > Math.max(...high)) { next.butterfly = { ...p.end, y: p.end.y + 1 }; next.butterflyBy = s.turn; }
  return next;
}
/** Nothing fits: take the usual delivery and wait for the next round. */
export function rest(s: Tower): Tower {
  if (s.phase !== 'build') throw new Error('Not building');
  if (s.invited) s = uninvite(s);
  return { ...s, phase: 'collect', built: null, gift: income(s.players[s.turn]) };
}
export function income(b: Builder): Gift {
  return b.slots.reduce((g, pile) => { const c = pile.at(-1); return c ? addGifts(g, c.each) : g; }, HOME_GIFT);
}
/** Top cards that may be taken now: this flower's piles and the any-colour ones. */
export const offers = (s: Tower, tint: Tint): Card[] =>
  [pileOf(null, 1), pileOf(null, 2), pileOf(tint, 3), pileOf(tint, 4), pileOf(tint, 5), pileOf(null, 6)].map((i) => s.piles[i][0]).filter(Boolean);

/** Where the next card may go. */
export const places = (piles: Card[][]) => { const free = [0, 1, 2, 3].filter((i) => !piles[i].length); return free.length ? free : [0, 1, 2, 3]; };

/** Steps 4 to 6. `slots[i]` is where card i goes. Free places fill up first; only then does a card cover another. */
export function shop(s: Tower, cards: Card[], slots: number[]): Tower {
  if (s.phase !== 'shop' || !s.built) throw new Error('Shop is shut');
  const open = offers(s, s.built.tint);
  cards = cards.map((c, i) => {
    const o = open.find((x) => x.id === c.id);
    if (!o || cards.findIndex((x) => x.id === c.id) !== i) throw new Error('Card is not on offer');
    return o;
  });
  if (cards.reduce((n, c) => n + c.cost, 0) > s.built.credits) throw new Error('Not enough credits');
  const players = edit(s, s.turn, (b) => {
    const piles = b.slots.map((p) => [...p]);
    cards.forEach((c, i) => {
      if (!places(piles).includes(slots[i])) throw new Error('A place is still free');
      piles[slots[i]].push(c);
    });
    return { ...b, slots: piles };
  });
  const gift = cards.reduce((g, c) => addGifts(g, c.once), income(players[s.turn]));
  return { ...s, players, gift, phase: 'collect', piles: s.piles.map((p) => (cards.some((c) => c.id === p[0]?.id) ? p.slice(1) : p)) };
}

/** The frog lends a tall block to build with this turn. Not again while you still have him. */
export const canInvite = (s: Tower) => s.guests && s.phase === 'build' && !s.invited && s.frogBy !== s.turn && s.supply.tall > 0;
export function invite(s: Tower): Tower {
  if (!canInvite(s)) throw new Error('the frog is not coming');
  return { ...s, invited: true, supply: { ...s.supply, tall: s.supply.tall - 1 }, players: edit(s, s.turn, (b) => ({ ...b, hand: { ...b.hand, tall: b.hand.tall + 1 } })) };
}
const uninvite = (s: Tower): Tower => ({ ...s, invited: false, supply: { ...s.supply, tall: s.supply.tall + 1 }, players: edit(s, s.turn, (b) => ({ ...b, hand: { ...b.hand, tall: b.hand.tall - 1 } })) });
/** Lowest free bridge end on the staircase just built: where the frog sits down. */
function frogSeat(s: Tower): Spot | null {
  if (!s.built) return null;
  const g = gridOf(s);
  return [...s.built.ends].sort((a, b) => a.y - b.y).find((e) => !g[at(e.x, e.y, e.z)]) ?? null;
}
/** Free bridge ends anywhere: where Lotong may sit, which stops anyone building there. */
export function perches(s: Tower): Spot[] {
  const g = gridOf({ ...s, lotong: null }), out: Spot[] = [], seen = new Set<number>();
  for (const p of s.pieces) if (p.k === 'bridge') for (const i of [0, SPAN]) {
    const x = p.x + DX[p.d!] * i, z = p.z + DZ[p.d!] * i, k = at(x, p.y + 1, z);
    const here = s.lotong && s.lotong.x === x && s.lotong.z === z && s.lotong.y === p.y + 1; // moving means moving
    if (!g[k] && !seen.has(k) && !here) { seen.add(k); out.push({ x, z, y: p.y + 1 }); }
  }
  return out;
}

/** Steps 5 to 8: take the goods (`blocks` of the free choices as blocks, the rest as bridges), feast card, the frog's seat. */
export function collect(s: Tower, blocks: number): Tower {
  if (s.phase !== 'collect') throw new Error('Nothing to collect');
  const picked = Math.max(0, Math.min(Math.round(blocks) || 0, s.gift.any));
  const want: Goods = { block: s.gift.block + picked, bridge: s.gift.bridge + s.gift.any - picked, tall: s.gift.tall };
  const got: Goods = { block: Math.min(want.block, s.supply.block), bridge: Math.min(want.bridge, s.supply.bridge), tall: Math.min(want.tall, s.supply.tall) };
  const supply = { block: s.supply.block - got.block, bridge: s.supply.bridge - got.bridge, tall: s.supply.tall - got.tall };
  const short = (['block', 'bridge', 'tall'] as const).some((k) => got[k] < want[k]);
  const next: Tower = {
    ...s, supply, gift: g0(), ending: s.ending || short,
    players: edit(s, s.turn, (b) => ({
      ...b, feasts: b.feasts + (s.built?.feast ? 1 : 0),
      hand: { block: b.hand.block + got.block, bridge: b.hand.bridge + got.bridge, tall: b.hand.tall + got.tall },
    })),
  };
  if (s.invited) { next.frog = frogSeat({ ...next, frog: null }) ?? s.frog; next.frogBy = s.turn; next.invited = false; }
  if (s.built?.tint === 2 && perches(next).length) return { ...next, phase: 'lotong' };
  return pass(next);
}
/** Or let him stay where he is, and his favour with him. */
export function leaveLotong(s: Tower): Tower {
  if (s.phase !== 'lotong') throw new Error('Lotong is staying put');
  return pass(s);
}
/** A gold flower brings Lotong over, along with his favour. */
export function seatLotong(s: Tower, spot: Spot): Tower {
  if (s.phase !== 'lotong') throw new Error('Lotong is staying put');
  if (!perches(s).some((p) => p.x === spot.x && p.z === spot.z && p.y === spot.y)) throw new Error('No perch there');
  return pass({ ...s, lotong: spot, lotongBy: s.turn });
}
function pass(s: Tower): Tower {
  const turn = (s.turn + 1) % s.players.length, wrap = turn === 0;
  // Once supplies run short everyone still gets the same number of turns.
  if (wrap && s.ending) return { ...s, phase: 'over', built: null };
  return { ...s, turn, round: s.round + (wrap ? 1 : 0), phase: 'build', built: null };
}

export const FAVOUR = { lotong: 2, butterfly: 2, frog: -3, feast: 4 } as const;
export function score(s: Tower, i: number): number {
  const b = s.players[i];
  return b.slots.flat().reduce((n, c) => n + c.points, 0) + b.feasts * FAVOUR.feast
    + (s.lotongBy === i ? FAVOUR.lotong : 0) + (s.butterflyBy === i ? FAVOUR.butterfly : 0) + (s.frogBy === i ? FAVOUR.frog : 0);
}
/** Most rambutans wins. On a tie Lotong's host takes it, otherwise it is shared. */
export function winners(s: Tower): number[] {
  const all = s.players.map((_, i) => score(s, i)), best = Math.max(...all);
  const top = all.flatMap((n, i) => (n === best ? [i] : []));
  return top.length > 1 && top.includes(s.lotongBy) ? [s.lotongBy] : top;
}
