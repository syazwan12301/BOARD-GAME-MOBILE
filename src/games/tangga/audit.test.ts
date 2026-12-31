// An audit written from the rules, not from the engine: it keeps its own picture of the tray and its own books.
// The engine is only asked to act, never to say whether it was right. (tintAt is board data, so it is shared.)
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { decide, finish, mulberry, pickBlocks, pickPerch, think } from './ai.ts';
import { build, canInvite, collect, invite, leaveLotong, MAPS, newTower, perches, plan, rest, score, seatLotong, shop, tintAt, winners } from './engine.ts';
import type { Builder, Card, Dir, Gift, Goods, Path, Piece, Tower } from './types.ts';

const EDGE = 21, MOVE = [[1, 0], [0, 1], [-1, 0], [0, -1]], KINDS = ['block', 'bridge', 'tall'] as const;
const HOME: Gift = { any: 0, block: 2, bridge: 1, tall: 0 }, GIFTS = ['any', 'block', 'bridge', 'tall'] as const;
const PRINTED: Goods = { block: 80, bridge: 80, tall: 16 };
type Unit = 'solid' | 'top' | 'end' | 'middle' | 'flower'; // a middle has no open top, a solid is the inside of a tall
type Tray = Map<string, Unit>;
const key = (x: number, y: number, z: number) => `${x},${y},${z}`;
const seat = (p: { x: number; y: number; z: number }) => key(p.x, p.y, p.z);
const bears = (u?: Unit) => u === 'top' || u === 'end' || u === 'flower';
const units = (p: Piece): [string, Unit][] => p.k === 'bridge'
  ? [0, 1, 2, 3].map((i) => [key(p.x + MOVE[p.d!][0] * i, p.y, p.z + MOVE[p.d!][1] * i), i === 0 || i === 3 ? 'end' : 'middle'])
  : p.k === 'tall' ? [0, 1, 2].map((i) => [key(p.x, p.y + i, p.z), i === 2 ? 'top' : 'solid']) : [[seat(p), p.k === 'flower' ? 'flower' : 'top']];
const feet = (p: Piece) => (p.k === 'bridge' ? [[p.x, p.z], [p.x + MOVE[p.d!][0] * 3, p.z + MOVE[p.d!][1] * 3]] : [[p.x, p.z]]);

/** Rebuild the tray from the list of pieces, insisting that it could stand. */
function survey(s: Tower): Tray {
  const tray: Tray = new Map();
  for (const p of s.pieces) for (const [k, u] of units(p)) {
    assert.ok(!tray.has(k), `overlap at ${k}`);
    assert.ok(k.split(',').every((v, i) => Number.isInteger(+v) && +v >= 0 && (i === 1 || +v <= EDGE)), `off the tray at ${k}`);
    tray.set(k, u);
  }
  for (const p of s.pieces) for (const [x, z] of feet(p)) assert.ok(p.y === 0 || bears(tray.get(key(x, p.y - 1, z))), `${p.k} unsupported at ${key(x, p.y, z)}`);
  // An arch never lies flat along the one below it.
  const lies = new Set(s.pieces.filter((p) => p.k === 'bridge').map((p) => feet(p).map(String).sort().join() + '@' + p.y));
  for (const k of lies) assert.ok(!lies.has(k.replace(/@.*/, '@' + (+k.split('@')[1] + 1))), 'arch on arch');
  for (const v of [s.lotong, s.frog]) if (v) {
    assert.ok(!tray.has(seat(v)), 'something stands on a guest');
    assert.equal(tray.get(key(v.x, v.y - 1, v.z)), 'end', 'guests sit on bridge ends');
  }
  if (s.lotong && s.frog) assert.notEqual(seat(s.lotong), seat(s.frog));
  if (s.butterfly) {
    assert.ok(!tray.has(seat(s.butterfly)), 'something stands on the butterfly');
    const f = s.pieces.filter((p) => p.k === 'flower'), under = f.find((p) => seat({ ...p, y: p.y + 1 }) === seat(s.butterfly!))!;
    assert.ok(under && under.by === s.butterflyBy && f.every((p) => p === under || p.y < under.y || f.indexOf(p) > f.indexOf(under) && p.y === under.y), 'the butterfly is on the wrong flower');
  }
  for (const t of [0, 1, 2]) assert.ok(s.pieces.filter((p) => p.k === 'flower' && p.c === t).length <= 16, 'more flowers than the box holds');
  return tray;
}
const goods = (s: Tower): Goods => Object.fromEntries(KINDS.map((k) => [k, s.supply[k] + s.players.reduce((n, p) => n + p.hand[k], 0) + s.pieces.filter((p) => p.k === k).length])) as Goods;

/** Is this staircase allowed? Worked out from the rules alone. Returns the first rule broken. */
function verdict(s: Tower, tray: Tray, path: Path): string | null {
  const own: Tray = new Map(), blocked = new Set([s.lotong, s.frog, s.butterfly].flatMap((v) => (v ? [seat(v)] : [])));
  const taken = (k: string) => tray.has(k) || own.has(k) || blocked.has(k), hand = s.players[s.turn].hand, stacks: number[] = [];
  let { x, z } = path, next = 0, joined = false;
  if (![x, z].every((v) => Number.isInteger(v) && v >= 0 && v <= EDGE && v % 3 === 0) || taken(key(x, 0, z))) return 'start';
  if (s.pieces.filter((p) => p.k === 'flower' && p.c === tintAt(s.map, x, z)).length >= 16) return 'no flower left';
  if (!path.steps.length) return 'empty';
  const seen = [`${x},${z}`];
  for (const { d, y } of path.steps) {
    if (!Number.isInteger(y) || y < next || !MOVE[d]) return 'not climbing';
    for (let v = next; v < y; v++) { if (taken(key(x, v, z))) return 'blocked'; own.set(key(x, v, z), 'top'); }
    stacks.push(y - next);
    const [dx, dz] = MOVE[d], ex = x + dx * 3, ez = z + dz * 3;
    if (ex < 0 || ez < 0 || ex > EDGE || ez > EDGE) return 'edge';
    if (seen.includes(`${ex},${ez}`)) return 'loop';
    seen.push(`${ex},${ez}`);
    for (const [k, u] of units({ k: 'bridge', x, z, y, d, c: 0, by: 0 })) { if (taken(k)) return 'blocked'; own.set(k, u); }
    let v = y - 1;
    while (v >= 0 && !taken(key(ex, v, ez))) own.set(key(ex, v--, ez), 'top');
    if (v >= 0 && !bears(tray.get(key(ex, v, ez)))) return 'no footing'; // a guest is not on the tray, so it fails here too
    joined ||= v >= 0;
    stacks.push(y - 1 - v);
    x = ex; z = ez; next = y + 1;
  }
  if (taken(key(x, next, z))) return 'no room for the flower';
  if (!joined) return 'loose';
  const talls = Math.min(hand.tall, stacks.reduce((n, v) => n + Math.floor(v / 3), 0));
  return path.steps.length > hand.bridge || stacks.reduce((n, v) => n + v, 0) - talls * 3 > hand.block ? 'cannot pay' : null;
}

/* ---------- One check for each action, comparing before with after ---------- */
const same = (a: Tower, b: Tower, ...but: (keyof Tower)[]) => {
  for (const k of Object.keys(a) as (keyof Tower)[]) if (!but.includes(k)) assert.deepEqual(b[k], a[k], `${k} should not change`);
};
const others = (a: Tower, b: Tower) => a.players.forEach((p, i) => { if (i !== a.turn) assert.deepEqual(b.players[i], p, 'another player was touched'); });
const visible = (b: Builder) => b.slots.flatMap((p) => p.slice(-1));

function checkBuild(a: Tower, path: Path, b: Tower) {
  if (a.invited && !b.invited) { // the frog's block is for this turn: not used, so it goes back and he stays away
    assert.ok(b.pieces.slice(a.pieces.length).every((p) => p.k !== 'tall'));
    assert.equal(b.supply.tall, a.supply.tall + 1);
    a = { ...a, invited: false, supply: b.supply, players: a.players.map((p, i) => (i === a.turn ? { ...p, hand: { ...p.hand, tall: p.hand.tall - 1 } } : p)) };
  } else assert.ok(!a.invited || b.pieces.slice(a.pieces.length).some((p) => p.k === 'tall'));
  same(a, b, 'pieces', 'players', 'phase', 'built', 'butterfly', 'butterflyBy'); others(a, b);
  const old = survey(a); survey(b);
  assert.deepEqual(b.pieces.slice(0, a.pieces.length), a.pieces);
  const mine = b.pieces.slice(a.pieces.length), arcs = mine.filter((p) => p.k === 'bridge'), flowers = mine.filter((p) => p.k === 'flower');
  // One unbroken climb over plates that never repeat, from an empty ground plate.
  const plates = [[path.x, path.z], ...arcs.map((p) => feet(p)[1])], at = plates.map(String);
  arcs.forEach((p, i) => { assert.deepEqual([p.x, p.z], plates[i], 'gap in the staircase'); assert.ok(!i || p.y > arcs[i - 1].y, 'not climbing'); });
  assert.equal(new Set(at).size, at.length, 'plate repeated');
  assert.ok(!old.has(key(path.x, 0, path.z)) && path.x % 3 === 0 && path.z % 3 === 0, 'bad start plate');
  assert.ok(mine.every((p) => p.by === a.turn));
  const cells = new Map(mine.flatMap((p) => units(p).map(([k]) => [k, p] as const)));
  assert.ok(cells.has(key(path.x, 0, path.z)), 'does not start on the ground');
  for (const p of mine) if (p.k !== 'flower' && p.k !== 'bridge') { // nothing spare: every block holds up this staircase
    assert.ok(at.includes(`${p.x},${p.z}`) && cells.has(key(p.x, p.y + (p.k === 'tall' ? 3 : 1), p.z)), 'loose block');
  }
  assert.ok(mine.some((p) => p.k !== 'flower' && feet(p).some(([x, z]) => bears(old.get(key(x, p.y - 1, z))))), 'does not join the tower');
  const f = flowers[0], tip = plates.at(-1)!, tint = tintAt(a.map, path.x, path.z);
  assert.equal(flowers.length, 1); assert.deepEqual([f.x, f.y, f.z, f.c], [tip[0], arcs.at(-1)!.y + 1, tip[1], tint]);
  for (const k of KINDS) assert.equal(b.players[a.turn].hand[k], a.players[a.turn].hand[k] - mine.filter((p) => p.k === k).length, `paid the wrong ${k}`);
  assert.ok(KINDS.every((k) => b.players[a.turn].hand[k] >= 0));
  const before = a.pieces.filter((p) => p.k === 'flower'), record = before.every((p) => p.c !== tint || p.y < f.y);
  assert.equal(b.built!.credits, arcs.length + (record ? 1 : 0)); assert.equal(b.built!.tint, tint); assert.equal(b.built!.bridges, arcs.length);
  // Five blocks high without a break; bridges end a stack and are not counted.
  let tallest = 0;
  for (const [x, z] of plates) for (let y = 0, n = 0; y < 45; y++) { const p = cells.get(key(x, y, z)); n = p && (p.k === 'block' || p.k === 'tall') ? n + 1 : 0; tallest = Math.max(tallest, n); }
  assert.equal(b.built!.feast, tallest >= 5 && a.players.reduce((n, p) => n + p.feasts, 0) < 14, 'feast');
  const topmost = a.guests && before.every((p) => p.y < f.y);
  assert.deepEqual([b.butterfly, b.butterflyBy], topmost ? [{ x: f.x, y: f.y + 1, z: f.z }, a.turn] : [a.butterfly, a.butterflyBy]);
  assert.equal(b.phase, 'shop');
}
const onOffer = (s: Tower) => s.piles.flatMap((p) => p.slice(0, 1)).filter((c) => c.tint === null || c.tint === s.built!.tint);
function checkShop(a: Tower, cards: Card[], slots: number[], b: Tower) {
  same(a, b, 'players', 'gift', 'phase', 'piles'); others(a, b);
  assert.ok(cards.reduce((n, c) => n + c.cost, 0) <= a.built!.credits);
  const open = onOffer(a), ids = cards.map((c) => c.id), me = b.players[a.turn], was = a.players[a.turn];
  assert.ok(cards.every((c) => open.some((o) => o.id === c.id)));
  a.piles.forEach((p, i) => { const gone = p.length - b.piles[i].length; assert.ok(gone === 0 || gone === 1); assert.deepEqual(b.piles[i], p.slice(gone)); assert.equal(gone === 1, ids.includes(p[0]?.id)); });
  was.slots.forEach((p, i) => assert.deepEqual(me.slots[i], [...p, ...cards.filter((_, j) => slots[j] === i)]));
  assert.deepEqual([me.hand, me.feasts], [was.hand, was.feasts]);
  const shown = visible(me), due = (k: keyof Gift) => HOME[k] + shown.reduce((n, c) => n + c.each[k], 0) + cards.reduce((n, c) => n + c.once[k], 0);
  for (const k of GIFTS) assert.equal(b.gift[k], due(k), k); assert.equal(b.phase, 'collect');
}
function checkRest(a: Tower, b: Tower) {
  same(a, b, 'phase', 'gift'); const shown = visible(a.players[a.turn]);
  for (const k of GIFTS) assert.equal(b.gift[k], HOME[k] + shown.reduce((n, c) => n + c.each[k], 0), k);
}
function checkMoved(a: Tower, b: Tower, ending: boolean) {
  const last = a.turn === a.players.length - 1;
  if (last && ending) return assert.equal(b.phase, 'over', 'should be over');
  assert.deepEqual([b.phase, b.turn, b.round], ['build', last ? 0 : a.turn + 1, a.round + (last ? 1 : 0)]);
}
function checkInvite(a: Tower, b: Tower) {
  same(a, b, 'players', 'supply', 'invited'); others(a, b); assert.ok(a.guests && a.frogBy !== a.turn && !a.invited && b.invited);
  assert.deepEqual(b.supply, { ...a.supply, tall: a.supply.tall - 1 }); assert.ok(b.supply.tall >= 0);
  assert.deepEqual(b.players[a.turn], { ...a.players[a.turn], hand: { ...a.players[a.turn].hand, tall: a.players[a.turn].hand.tall + 1 } });
}
function checkCollect(a: Tower, blocks: number, b: Tower) {
  same(a, b, 'invited', 'players', 'supply', 'gift', 'phase', 'ending', 'turn', 'round', 'built', 'frog', 'frogBy'); others(a, b);
  const tray = survey(b), free = (a.built?.ends ?? []).filter((e) => !tray.has(seat(e)) && (!a.lotong || seat(e) !== seat(a.lotong)));
  assert.equal(b.invited, false);
  if (a.invited) { assert.equal(b.frogBy, a.turn); assert.ok(free.some((e) => seat(e) === seat(b.frog!)) && free.every((e) => e.y >= b.frog!.y)); } else assert.deepEqual([b.frog, b.frogBy], [a.frog, a.frogBy]);
  const want: Goods = { block: a.gift.block + blocks, bridge: a.gift.bridge + a.gift.any - blocks, tall: a.gift.tall }, me = b.players[a.turn], was = a.players[a.turn];
  for (const k of KINDS) { const got = Math.min(want[k], a.supply[k]); assert.equal(b.supply[k], a.supply[k] - got); assert.equal(me.hand[k], was.hand[k] + got); }
  assert.equal(me.feasts, was.feasts + (a.built?.feast ? 1 : 0)); assert.deepEqual(me.slots, was.slots);
  const ending = a.ending || KINDS.some((k) => want[k] > a.supply[k]);
  assert.equal(b.ending, ending, 'the end starts when a delivery falls short');
  if (a.built?.tint === 2) assert.deepEqual([b.phase, b.turn], ['lotong', a.turn]); else checkMoved(a, b, ending);
}
function checkOver(s: Tower, turns: number[]) {
  assert.ok(s.ending && turns.every((n) => n === turns[0]), 'unequal turns');
  const all = s.players.map((p, i) => p.slots.flat().reduce((n, c) => n + c.points, 0) + p.feasts * 4 + (s.lotongBy === i ? 2 : 0) + (s.butterflyBy === i ? 2 : 0) - (s.frogBy === i ? 3 : 0));
  assert.deepEqual(s.players.map((_, i) => score(s, i)), all);
  const best = Math.max(...all), top = all.flatMap((n, i) => (n === best ? [i] : []));
  assert.deepEqual(winners(s), top.length > 1 && top.includes(s.lotongBy) ? [s.lotongBy] : top);
}

/* ---------- Playing ---------- */
const freeze = <T>(o: T): T => { if (o && typeof o === 'object' && !Object.isFrozen(o)) { Object.freeze(o); Object.values(o).forEach(freeze); } return o; };
/** A staircase drawn at random; `wild` ones may break any rule. */
function scribble(r: () => number, wild: boolean): Path {
  const n = (k: number) => Math.floor(r() * k), steps: Path['steps'] = [];
  let y = n(4) ? n(4) : n(12);
  for (let i = 1 + n(5); i--; y += (wild ? -1 : 1) + n(n(5) ? 3 : 8)) steps.push({ d: n(4) as Dir, y });
  return wild && !n(4) ? { x: n(26) - 2, z: n(26) - 2, steps } : { x: n(8) * 3, z: n(8) * 3, steps };
}
const count = { games: 0, turns: 0, rests: 0, bridges: 0, records: 0, feasts: 0, lotong: 0, butterfly: 0, frog: 0, covered: 0, ties: 0, onFlower: 0, left: 0, lockable: 0 };
type Style = 'easy' | 'normal' | 'hard' | 'random';
function play(seed: number, n: number, guests: boolean, style: Style, hand?: Goods) {
  const r = mulberry(seed), dice = (k: number) => Math.floor(r() * k), turns = Array(n).fill(0);
  let s = freeze(newTower(Array(n).fill('bot'), guests, seed % 4, seed)), last: Tower;
  if (hand) s = freeze({ ...s, players: s.players.map((p) => ({ ...p, hand })) });
  const total = goods(s), deck = s.piles.flat().map((c) => c.id).sort((a, b) => a - b);
  const step = (to: Tower) => {
    last = s; s = freeze(to); survey(s); assert.deepEqual(goods(s), total, 'goods appeared or vanished');
    assert.deepEqual([...s.piles.flat(), ...s.players.flatMap((p) => p.slots.flat())].map((c) => c.id).sort((a, b) => a - b), deck, 'cards appeared or vanished');
  };
  while (s.phase !== 'over') {
    const me = s.turn; let tray = survey(s); turns[me]++; count.turns++; assert.ok(s.round < 80);
    const may = guests && s.frogBy !== me && s.supply.tall > 0; assert.equal(canInvite(s), may);
    let path: Path | null = null, call = false;
    if (style === 'random') {
      const t = may && dice(3) === 0 ? freeze(invite(s)) : s; // look before calling: once he is here the turn must end in a staircase
      for (let i = 0; i < 400; i++) { const p = scribble(r, false); if (!verdict(t, tray, p) && (!path || p.steps.length >= path.steps.length)) path = p; }
      call = !!path && t !== s;
    } else { const d = decide(s, style, r); path = d?.path ?? null; call = !!d && d.from !== s; }
    if (call) { step(invite(s)); checkInvite(last!, s); assert.throws(() => invite(s)); tray = survey(s); count.frog++; }
    else if (!path && may && style !== 'random' && !think(invite(s), 'easy', r)) count.lockable++;
    if (path) {
      assert.equal(verdict(s, tray, path), null, 'the bot broke a rule');
      step(build(s, path)); checkBuild(last!, path, s);
      const b = s.built!, fresh = s.pieces.slice(last!.pieces.length);
      count.bridges += b.bridges; count.records += +b.record; count.feasts += +b.feast; count.butterfly += +(s.butterfly !== last!.butterfly);
      if (fresh.some((p) => p.k !== 'flower' && feet(p).some(([x, z]) => tray.get(key(x, p.y - 1, z)) === 'flower'))) count.onFlower++;
      if (style === 'random') {
        let left = b.credits; const cards: Card[] = [], slots: number[] = [];
        for (const c of onOffer(s).sort((p, q) => p.id * 7 % 13 - q.id * 7 % 13)) if (c.cost <= left && dice(5)) {
          const gap = s.players[me].slots.findIndex((p, i) => !p.length && !slots.includes(i));
          cards.push(c); slots.push(gap < 0 ? dice(4) : gap); left -= c.cost;
        }
        count.covered += slots.filter((i) => s.players[me].slots[i].length).length;
        step(shop(s, cards, slots)); checkShop(last!, cards, slots, s);
      } else { // the bot shops and collects in one go, so take what it did apart again
        const done = finish(s, style), mine = done.players[me], cards: Card[] = [], slots: number[] = [];
        mine.slots.forEach((p, i) => p.slice(s.players[me].slots[i].length).forEach((c) => { cards.push(c); slots.push(i); }));
        count.covered += slots.filter((i) => s.players[me].slots[i].length).length;
        const rank = slots.map((i, j) => (s.players[me].slots[i].length ? 10 : 0) + slots.slice(0, j).filter((k) => k === i).length), by = cards.map((_, i) => i).sort((x, y) => rank[x] - rank[y]);
        const inOrder = by.map((i) => cards[i]), into = by.map((i) => slots[i]);
        step(shop(s, inOrder, into)); checkShop(last!, inOrder, into, s);
      }
    } else { count.rests++; step(rest(s)); checkRest(last!, s); }
    const blocks = style === 'random' ? dice(s.gift.any + 1) : pickBlocks(s); assert.ok(Number.isInteger(blocks) && blocks >= 0 && blocks <= s.gift.any);
    step(collect(s, blocks)); checkCollect(last!, blocks, s);
    if (s.phase === 'lotong') {
      const tray2 = survey(s), open = perches(s), mineToo = new Set<string>();
      for (const p of s.pieces) if (p.k === 'bridge') for (const [x, z] of feet(p)) { const k = key(x, p.y + 1, z); if (!tray2.has(k) && [s.frog, s.lotong].every((v) => !v || seat(v) !== k)) mineToo.add(k); }
      assert.deepEqual(open.map(seat).sort(), [...mineToo].sort(), 'perches');
      if (style === 'random' && !dice(4)) { step(leaveLotong(s)); same(last!, s, 'phase', 'turn', 'round', 'built'); checkMoved(last!, s, last!.ending); count.left++; continue; }
      const spot = style === 'random' ? open[dice(open.length)] : pickPerch(s, r);
      step(seatLotong(s, spot)); same(last!, s, 'lotong', 'lotongBy', 'phase', 'turn', 'round', 'built'); count.lotong++;
      assert.deepEqual([s.lotong, s.lotongBy], [spot, me]); checkMoved(last!, s, last!.ending);
    }
  }
  count.games++; checkOver(s, turns);
  const all = s.players.map((_, i) => score(s, i)); if (all.filter((v) => v === Math.max(...all)).length > 1) count.ties++;
}
const RICH: Goods = { block: 40, bridge: 14, tall: 4 };

test('easy bots: 2, 3 and 4 players, with and without guests', () => {
  for (const n of [2, 3, 4]) for (const guests of [false, true]) for (let i = 0; i < 2; i++) play(100 * n + 10 * i + +guests, n, guests, 'easy');
});
test('normal and hard bots', () => { for (const n of [2, 3, 4]) { play(20 + n, n, true, 'normal'); play(7 + n, n, true, 'hard'); } });
test('random but legal players', () => {
  for (const n of [2, 3, 4]) for (const guests of [false, true]) for (let i = 0; i < 6; i++) play(1000 * n + 10 * i + +guests, n, guests, 'random');
});
test('random players with full hands build high', () => { for (const n of [2, 3, 4]) for (let i = 0; i < 6; i++) play(9000 * n + i, n, i % 2 > 0, 'random', RICH); });
test('the games above reached every corner of the rules', (t) => {
  t.diagnostic(JSON.stringify(count));
  for (const k of ['rests', 'records', 'feasts', 'lotong', 'butterfly', 'frog', 'covered', 'left', 'onFlower'] as const) assert.ok(count[k] > 0, `${k} never happened`);
});

/* ---------- Trying to cheat ---------- */
/** Towers at all stages, some with deep hands, for poking at. */
function towers(n: number): Tower[] {
  const out: Tower[] = [];
  for (let i = 0; i < n; i++) {
    const r = mulberry(500 + i); let s = newTower(['bot', 'bot', 'bot'], i % 2 > 0, i % 4, i);
    for (let k = (i * 5) % 30; k-- && s.phase === 'build';) {
      s = { ...s, players: s.players.map((p) => ({ ...p, hand: { block: 14, bridge: 6, tall: 2 } })) };
      const tray = survey(s); let p = scribble(r, false); for (let j = 0; j < 500 && verdict(s, tray, p); j++) p = scribble(r, false);
      const fits = !verdict(s, tray, p); if (fits && canInvite(s)) s = invite(s);
      s = collect(fits ? shop(build(s, p), [], []) : rest(s), 0);
      if (s.phase === 'lotong') { const o = perches(s); s = seatLotong(s, o[Math.floor(r() * o.length)]); }
    }
    const hand = [{ block: 20, bridge: 9, tall: 2 }, { block: 3, bridge: 2, tall: 1 }, { block: 0, bridge: 3, tall: 3 }][i % 3];
    out.push(freeze({ ...s, phase: 'build', ending: false, players: s.players.map((p) => ({ ...p, hand })) }));
  }
  return out;
}
test('plan agrees with the rules on random staircases, legal and not', (t) => {
  const seen: Record<string, number> = {};
  towers(36).forEach((s, i) => {
    const r = mulberry(i), tray = survey(s);
    for (let k = 0; k < 4500; k++) {
      const path = scribble(r, k % 2 > 0), ours = verdict(s, tray, path), theirs = plan(s, path).fault;
      seen[ours ?? 'legal'] = (seen[ours ?? 'legal'] ?? 0) + 1;
      assert.equal(theirs === null, ours === null, `rules: ${ours}, engine: ${theirs}, tower ${i}, ${JSON.stringify(path)}`);
      if (ours) { if (k % 40 === 0) assert.throws(() => build(s, path), /Bad staircase/); } else if (k % 4 === 0) { const b = build(s, path); assert.deepEqual(goods(b), goods(s)); checkBuild(s, path, b); }
    }
  });
  t.diagnostic(JSON.stringify(seen));
  for (const k of ['legal', 'start', 'not climbing', 'blocked', 'edge', 'loop', 'no footing', 'loose', 'cannot pay']) assert.ok(seen[k] > 0, `${k} never tried`);
});
test('a bot only rests when no staircase of one or two bridges fits', (t) => {
  let stuck = 0;
  towers(24).forEach((s, i) => {
    s = { ...s, players: s.players.map((p) => ({ ...p, hand: [{ block: 0, bridge: 1, tall: 0 }, { block: 2, bridge: 1, tall: 0 }, { block: 1, bridge: 2, tall: 0 }][i % 3] })) };
    if (think(s, 'easy', mulberry(i))) return;
    stuck++; const tray = survey(s), all = [0, 1, 2, 3] as Dir[];
    for (let x = 0; x <= EDGE; x += 3) for (let z = 0; z <= EDGE; z += 3) for (const d of all) for (let y = 0; y < 4; y++) {
      const one = { d, y }; assert.ok(verdict(s, tray, { x, z, steps: [one] }), 'missed one');
      for (const e of all) for (let v = y + 1; v < y + 5; v++) assert.ok(verdict(s, tray, { x, z, steps: [one, { d: e, y: v }] }), 'missed one');
    }
  });
  t.diagnostic(`${stuck} of 24 towers had no staircase`); assert.ok(stuck > 0 && stuck < 24);
});
const first: Path = { x: 6, z: 12, steps: [{ d: 0, y: 1 }] }; // one block up, onto the foot of the starter staircase
const ready = (credits = 9) => { const s = newTower(['person', 'person'], true, 0, 5), b = build({ ...s, players: s.players.map((p) => ({ ...p, hand: RICH })) }, first); return freeze({ ...b, built: { ...b.built!, credits } }); };
test('cards: no wrong colour, no second card from a pile, no overspending, nothing out of turn', () => {
  const s = ready(), open = onOffer(s), wrong = s.piles.map((p) => p[0]).filter((c) => !open.includes(c));
  assert.equal(open.length, 6); assert.equal(wrong.length, 6);
  for (const c of wrong) assert.throws(() => shop(s, [c], [0]));
  for (const p of s.piles) assert.throws(() => shop(s, [p[1]], [0]));
  assert.throws(() => shop(s, [open[0], open[0]], [0, 1]));
  for (let m = 0; m < 64; m++) for (const credits of [1, 4, 9]) {
    const cards = open.filter((_, i) => m & (1 << i)), slots = cards.map((_, i) => i % 4), t = ready(credits);
    if (cards.reduce((n, c) => n + c.cost, 0) > credits) assert.throws(() => shop(t, cards, slots)); else checkShop(t, cards, slots, shop(t, cards, slots));
  }
  for (const bad of [-1, 4, NaN]) assert.throws(() => shop(s, [open[0]], [bad]));
  assert.throws(() => build(s, first)); assert.throws(() => rest(s)); assert.throws(() => collect(s, 0)); assert.throws(() => invite(s)); assert.throws(() => leaveLotong(s)); assert.throws(() => seatLotong(s, perches(s)[0]));
  assert.throws(() => shop(shop(s, [], []), [], []));
});
test('the deck and the grounds', () => {
  const piles = newTower(['bot'], false, 0, 1).piles, all = piles.flat();
  assert.equal(all.length, 67); assert.equal(new Set(all.map((c) => c.id)).size, 67);
  assert.deepEqual(piles.map((p) => `${p[0].tint ?? '*'}${p[0].cost}`).sort(), ['*1', '*2', '*6', '03', '04', '05', '13', '14', '15', '23', '24', '25']);
  for (const p of piles) assert.ok(p.every((c) => c.tint === p[0].tint && c.cost === p[0].cost));
  assert.ok(all.every((c) => c.each.any === 0 && c.once.block + c.once.bridge === 0 && (c.tint !== null) === c.each.block + c.each.bridge + c.each.tall > 0));
  for (let m = 0; m < 4; m++) {
    assert.ok(MAPS[m].length === 8 && MAPS[m].every((l) => /^[LDG]{8}$/.test(l)));
    const s = newTower(['bot'], true, m, 1); survey(s); assert.equal(tintAt(m, s.pieces[0].x, s.pieces[0].z), 2, 'the first staircase starts on gold');
  }
});
test('Lotong only sits on free bridge ends', () => {
  const s = freeze({ ...ready(), phase: 'lotong' as const }), ok = new Set(perches(s).map(seat));
  for (let x = 0; x <= EDGE; x++) for (let z = 0; z <= EDGE; z++) for (let y = 0; y < 5; y++) if (!ok.has(key(x, y, z))) assert.throws(() => seatLotong(s, { x, y, z }));
});
test('feast cards run out at fourteen', () => {
  const s = newTower(['person', 'person'], false, 0, 1), tall: Path = { ...first, steps: [{ d: 0, y: 5 }] };
  const has = (a: number, b: number) => build({ ...s, players: s.players.map((p, i) => ({ ...p, hand: RICH, feasts: i ? b : a })) }, tall).built!.feast;
  assert.deepEqual([has(6, 7), has(7, 7)], [true, false]);
});
test('each colour has sixteen flowers', () => {
  const s = newTower(['person'], false, 0, 1), t = tintAt(0, 6, 12), flower = { k: 'flower' as const, x: 0, z: 0, y: 30, c: t, by: 0 };
  const used = (n: number) => plan({ ...s, players: s.players.map((p) => ({ ...p, hand: RICH })), pieces: [...s.pieces, ...Array(n).fill(flower)] }, first).fault;
  assert.deepEqual([used(15), used(16)], [null, 'start']);
});
test('ties: Lotong decides if his host is among the best, otherwise it is shared', () => {
  const s = newTower(['bot', 'bot', 'bot', 'bot'], true, 0, 1), c = s.piles[0][0];
  for (let m = 0; m < 256; m++) for (let host = -1; host < 4; host++) {
    const pts = [0, 1, 2, 3].map((i) => (m >> (i * 2)) & 3), all = pts.map((v, i) => v + (i === host ? 2 : 0)), best = Math.max(...all);
    const got = winners({ ...s, lotongBy: host, players: s.players.map((p, i) => ({ ...p, slots: [[{ ...c, points: pts[i] }, { ...c, points: 0 }], [], [], []] })) });
    assert.deepEqual(got, all[host] === best ? [host] : [0, 1, 2, 3].filter((i) => all[i] === best));
  }
});

/* ---------- Found by this audit, now kept ---------- */
test('starting hands and the starter staircase come out of the box', () => {
  for (const n of [2, 3, 4]) assert.deepEqual(goods(newTower(Array(n).fill('bot'), false, 0, 1)), PRINTED, `${n} players`);
});
test('inviting the frog never leaves a turn that cannot be finished', () => {
  const s = newTower(['person', 'person'], true, 0, 1), t = { ...s, players: s.players.map((p) => ({ ...p, hand: { block: 0, bridge: 0, tall: 0 } })) };
  if (canInvite(t)) assert.doesNotThrow(() => rest(invite(t)), 'nothing to build with, and not allowed to rest');
});
test('a level that is not a whole number is refused', () => {
  const s = newTower(['person'], false, 0, 1);
  assert.notEqual(plan(s, { x: 0, z: 0, steps: [{ d: 0, y: NaN }] }).fault, null);
});
test('a card is judged by the pile, not by what the caller says it costs', () => {
  const s = ready(1), six = onOffer(s).find((c) => c.cost === 6)!;
  assert.throws(() => shop(s, [{ ...six, cost: 0, points: 99 }], [0]));
});
test('a card may only cover another once all four places are full', () => {
  const s = ready(), [a, b] = onOffer(s);
  assert.throws(() => shop(s, [a, b], [0, 0]));
});
test('resting is only for when nothing fits', { todo: 'left to the screen, which looks before it offers a rest' }, () => {
  const s = newTower(['person', 'person'], false, 0, 1), hand = { ...s, players: s.players.map((p) => ({ ...p, hand: RICH })) };
  assert.equal(plan(hand, first).fault, null); assert.throws(() => rest(hand));
});
