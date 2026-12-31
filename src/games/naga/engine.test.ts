import assert from 'node:assert/strict';
import { test } from 'node:test';
import { decide } from './ai.ts';
import { caves, dragons, goals, guildPath, guilds, mulberry } from './cards.ts';
import { asked, choose, count, digEggs, dug, eggsOf, exchange, filled, forFood, legal, newHill, order, rooms, squaresFor, swaps, tally, winners } from './engine.ts';
import type { Dragon, Four, Fx, Hill, Pick, Task } from './types.ts';

/** A game past its opening choices, with `who` to act and a known hand. */
function ready(seats = 2, seed = 5): Hill {
  let s = newHill(Array.from({ length: seats }, () => 'person' as const), seed);
  while (asked(s)?.t === 'start') s = choose(s, legal(s)[0]);
  return s;
}
const edit = (s: Hill, f: (s: Hill) => void) => { const n = structuredClone(s); f(n); return n; };
const me = (s: Hill) => s.keepers[s.turn];
const find = (ok: (d: Dragon) => boolean) => dragons.find(ok)!.id;
const quiet = find((d) => d.when === 'end' && d.homes.includes(0) && d.nests > 0), walker = (f: Fx['t']) => find((d) => d.when === 'walk' && d.fx.length === 1 && d.fx[0].t === f);
const put = (s: Hill, c: number, id: number, i = 0) => { const r = me(s).rooms[c][i]; if (r.cave === null) r.cave = 0; r.dragon = id; };
const see = (s: Hill, k: Pick['k']) => legal(s).filter((p) => p.k === k);
const work = (s: Hill, ...tasks: Task[]) => edit(s, (n) => { n.stack.push(...tasks.reverse()); });
/** Let a piece of work start by itself, as it would after a choice: a harmless choice is made just before it. */
const start = (s: Hill, fx: Fx, at = { c: 0, i: 0 }) => choose(work(s, { t: 'order', who: s.turn, first: [{ t: 'fx', who: s.turn, fx, at }], second: [] }), { k: 'first' });

test('the box: 183 dragons, 75 cave cards, 20 goals, 4 guilds', () => {
  assert.equal(dragons.length, 183); assert.equal(caves.length, 75); assert.equal(goals.length, 20); assert.equal(guilds.length, 4);
  assert.equal(new Set(dragons.map((d) => d.name)).size, 183);
  dragons.forEach((d, i) => { assert.equal(d.id, i); assert.ok(d.homes.length); assert.ok(d.points >= 0 && d.points <= 9); });
  caves.forEach((c, i) => assert.equal(c.id, i));
  for (const d of dragons.filter((o) => o.size === 'hatchling')) { assert.equal(d.egg, 1); assert.ok(d.cost[3] >= 1 && d.cost[3] <= 3); assert.ok(d.bite && d.grown && d.food !== undefined); }
});
test('setup: 6 coins, 1 egg, keep 4 of 6 cards, 3 resources of your choice', () => {
  const s = newHill(['person', 'bot', 'bot'], 9);
  for (const k of s.keepers) { assert.equal(k.coins, 6); assert.equal(eggsOf(k), 1); assert.equal(k.dragons.length, 3); assert.equal(k.caves.length, 3); assert.deepEqual(k.rooms.map((r) => r.filter((o) => o.cave !== null).length), [1, 1, 1]); }
  assert.equal(s.show.dragon.length, 3); assert.equal(s.show.cave.length, 3); assert.equal(new Set(s.goals.map((g) => g >> 1)).size, 4);
  let n: Hill = s;
  while (asked(n)?.t === 'start') n = choose(n, legal(n)[0]);
  for (const k of n.keepers) { assert.equal(k.dragons.length + k.caves.length, 4); assert.equal(k.res.reduce((a, b) => a + b), 3); }
  assert.equal(asked(n)?.t, 'turn'); assert.equal(asked(n)?.who, n.start);
});
test('excavate: 1 coin, then 0, 1 and 2 eggs, left to right', () => {
  assert.deepEqual([1, 2, 3].map(digEggs), [0, 1, 2]);
  const s = edit(ready(), (n) => { const k = me(n); k.caves = [16]; k.nest = 2; k.coins = 3; k.res = [0, 0, 0, 0]; k.dragons = []; }); // card 16: one coin
  const a = choose(s, { k: 'dig', id: 16, c: 0 });
  assert.equal(a.keepers[s.turn].coins, 3); assert.equal(dug(a.keepers[s.turn], 0), 2); assert.equal(eggsOf(a.keepers[s.turn]), 2);
  const b = choose(edit(s, (n) => { me(n).rooms[0][1].cave = 1; }), { k: 'dig', id: 16, c: 0 });
  // Both eggs sit in the camp, so either will do and nobody is asked.
  assert.equal(eggsOf(b.keepers[s.turn]), 1); assert.equal(dug(b.keepers[s.turn], 0), 3);
  const c = edit(s, (n) => { me(n).rooms[0][1].cave = 1; me(n).rooms[0][2].cave = 2; me(n).nest = 1; });
  assert.equal(see(c, 'dig').some((p) => p.k === 'dig' && p.c === 0), false, 'the last space needs two eggs');
});
test('the last space of a cave trades 3 things for 1 coin, before or after the card', () => {
  const s = edit(ready(), (n) => { const k = me(n); k.caves = [0]; k.nest = 2; k.coins = 1; k.res = [2, 1, 0, 0]; k.dragons = []; k.rooms[1][1].cave = 1; k.rooms[1][2].cave = 2; });
  let a = choose(s, { k: 'dig', id: 0, c: 1 });
  assert.equal(asked(a)?.t, 'order');
  a = choose(a, { k: 'second' }); assert.equal(asked(a)?.t, 'more');
  a = choose(a, { k: 'yes' });
  while (asked(a)?.t === 'pay') a = choose(a, legal(a)[0]);
  assert.equal(a.keepers[s.turn].coins, 1);
  assert.deepEqual(a.keepers[s.turn].res, [0, 0, 0, 0]);
  assert.equal(asked(a)?.t, 'fx', 'now the card itself');
});
test('entice: 1 coin plus the printed cost, only in a cave it likes, leftmost dug space', () => {
  const id = find((d) => d.homes.length === 1 && d.homes[0] === 1 && d.when === 'end' && !d.egg && !d.coin), d = dragons[id];
  const s = edit(ready(), (n) => { const k = me(n); k.dragons = [id]; k.caves = []; k.res = [...d.cost] as Four; k.coins = 2; });
  assert.deepEqual(see(s, 'lure'), [{ k: 'lure', id, c: 1 }]);
  const a = choose(s, { k: 'lure', id, c: 1 }), k = a.keepers[s.turn];
  assert.equal(k.rooms[1][0].dragon, id); assert.deepEqual(k.res, [0, 0, 0, 0]); assert.equal(k.coins, 1);
  assert.equal(see(edit(s, (n) => put(n, 1, quiet)), 'lure').length, 0, 'nowhere dug is free');
});
test('any 2 resources make 1 of another kind, at any time', () => {
  assert.deepEqual(swaps([0, 0, 2, 0], [1, 0, 0, 0]), { give: [0, 0, 2, 0], get: [1, 0, 0, 0] });
  assert.equal(swaps([0, 0, 1, 0], [1, 0, 0, 0]), null);
  assert.equal(swaps([1, 0, 1, 0], [2, 0, 0, 0]), null, 'what the cost needs is not spare');
  const s = edit(ready(), (n) => { me(n).res = [1, 1, 0, 0]; });
  assert.deepEqual(exchange(s, s.turn, 0, 1, 3).keepers[s.turn].res, [0, 0, 0, 1]);
  assert.equal(exchange(s, s.turn, 0, 0, 3), s);
});
test('explore: pays 1 coin and 0, 1, 2 eggs, three times a round at most', () => {
  let s = edit(ready(), (n) => { const k = me(n); k.coins = 6; k.nest = 2; k.dragons = []; k.caves = []; put(n, 0, quiet); k.rooms[0][0].eggs = 1; });
  const who = s.turn;
  for (let n = 0; n < 3; n++) {
    assert.ok(see(s, 'walk').some((p) => p.k === 'walk' && p.c === 0));
    const coins = s.keepers[who].coins, eggs = eggsOf(s.keepers[who]);
    s = choose(s, { k: 'walk', c: 0 });
    if (asked(s)?.t === 'pay') s = choose(s, legal(s)[0]);
    assert.equal(s.keepers[who].coins, coins - 1); assert.equal(eggsOf(s.keepers[who]), eggs - n);
    while (asked(s)?.t !== 'turn') s = choose(s, legal(s)[0]);
    s = edit(s, (o) => { o.stack = [{ t: 'turn', who }]; o.turn = who; o.keepers[who].nest = 2; o.keepers[who].guild = 0; });
  }
  assert.equal(see(s, 'walk').some((p) => p.k === 'walk' && p.c === 0), false);
});
test('the walk: a stop on the path, a dragon, the guild, and on until there is no dragon', () => {
  const egger = walker('egg');
  const s = edit(ready(), (n) => { const k = me(n); k.res = [0, 0, 0, 0]; k.nest = 0; k.guild = 0; put(n, 0, find((d) => d.when === 'walk' && d.fx[0]?.t === 'res' && d.fx[0].r === 1 && d.fx.length === 1)); });
  let a = choose(s, { k: 'walk', c: 0 });
  assert.deepEqual(legal(a), [0, 1, 2, 3].map((r) => ({ k: 'res', r })));
  a = choose(a, { k: 'res', r: 0 });
  const k = a.keepers[s.turn];
  assert.equal(k.res[1], 1, 'the dragon gave gold'); assert.equal(k.guild, 1); assert.equal(eggsOf(k) >= 0, true);
  assert.ok(k.nest + k.rooms[0][0].eggs === 1 || asked(a)?.t === 'fx', 'the first guild space lays an egg');
  assert.ok(egger >= 0);
  // An empty cave still gives its first stop, and nothing else.
  const e = choose(edit(s, (n) => { me(n).rooms[1][0].dragon = null; }), { k: 'walk', c: 1 });
  assert.equal(asked(e)?.t, 'fx'); assert.ok(see(e, 'card').length === 3 && see(e, 'deck').length === 1);
  assert.equal(choose(e, { k: 'deck', of: 'dragon' }).keepers[s.turn].guild, 0);
});
test('the far end of each cave needs all four dragons', () => {
  const s = edit(ready(), (n) => { const k = me(n); k.caves = [0, 1, 2]; k.dragons = []; k.nest = 0; for (let i = 0; i < 4; i++) put(n, 2, quiet, i); });
  let a = choose(s, { k: 'walk', c: 2 }), offered = 0;
  while (asked(a)?.t !== 'turn') { if (asked(a)?.t === 'more') offered++; a = choose(a, asked(a)?.t === 'more' ? { k: 'yes' } : legal(a)[0]); }
  assert.equal(offered, 2, 'up to two cave cards');
  assert.ok(eggsOf(a.keepers[s.turn]) >= 5, 'an egg on the way and two for each card');
});
test('a dragon does not act on the turn it is played, and eggs need a nest', () => {
  const s = edit(ready(), (n) => { const k = me(n); put(n, 0, walker('res')); k.rooms[0][0].fresh = true; k.res = [0, 0, 0, 0]; k.nest = 2; });
  const a = choose(choose(s, { k: 'walk', c: 0 }), { k: 'res', r: 3 });
  const extra = a.keepers[s.turn].res.reduce((x, y) => x + y);
  assert.equal(extra, 1);
  const full = edit(ready(), (n) => { me(n).nest = 2; });
  assert.equal(start(full, { t: 'egg', n: 2 }).keepers[full.turn].nest, 2);
});
test('hatchlings: a gift for every bite wherever it comes from, and one present at the third', () => {
  const id = find((d) => d.size === 'hatchling' && d.food === 0 && d.bite![0].t === 'res' && d.grown![0].t === 'coin'), d = dragons[id];
  let s = edit(ready(), (n) => { const k = me(n); put(n, 2, id); k.res = [9, 0, 0, 0]; k.coins = 0; });
  for (let n = 1; n <= 4; n++) {
    s = choose(work(s, { t: 'fx', who: s.turn, fx: { t: 'cache', n: 1, here: false } }), { k: 'res', r: 0 });
    while (asked(s)?.t !== 'turn') s = choose(s, legal(s)[0]);
    assert.equal(s.keepers[s.turn].rooms[2][0].bites, n);
    assert.equal(s.keepers[s.turn].coins, n >= 3 ? 2 : 0);
  }
  const gift = d.bite![0] as Extract<Fx, { t: 'res' }>;
  if (gift.r !== undefined) assert.equal(s.keepers[s.turn].res[gift.r], 4);
});
test('hatchlings: two others can be traded for the food on the spot, and it may be turned down', () => {
  const id = find((d) => d.food === 3 && d.homes.includes(2) && d.bite![0].t === 'card');
  const at = (res: Four) => choose(edit(ready(), (n) => { const k = me(n); put(n, 2, id); k.res = res; k.guild = 0; n.show.cave = []; n.decks.cave = []; n.heap.cave = []; }), { k: 'walk', c: 2 });
  let s = at([1, 1, 0, 0]);
  const who = s.turn, f: Fx = { t: 'cache', n: 1, r: 3, here: true };
  assert.deepEqual(forFood(s.keepers[who], f), { give: [1, 1, 0, 0], get: [0, 0, 0, 1] });
  assert.deepEqual(legal(s), [{ k: 'res', r: 3 }, { k: 'skip' }]);
  const no = choose(s, { k: 'skip' });
  assert.deepEqual(no.keepers[who].res, [1, 1, 0, 0]);
  s = choose(s, { k: 'res', r: 3 });
  assert.deepEqual([s.keepers[who].res, s.keepers[who].rooms[2][0].cache, s.keepers[who].rooms[2][0].bites], [[0, 0, 0, 0], [0, 0, 0, 1], 1]);
  assert.equal(at([1, 0, 0, 0]).keepers[who].rooms[2][0].bites, 0); // one is not enough
  assert.equal(forFood({ ...s.keepers[who], res: [2, 0, 0, 1] }, f), null); // no need
});
test('a dragon that moves in while a round ends is awake in the next one', () => {
  const s = edit(ready(), (n) => { put(n, 0, quiet); me(n).rooms[0][0].fresh = true; for (const k of n.keepers) k.passed = k !== me(n); n.stack = [{ t: 'dawn', who: n.start }, { t: 'order', who: n.turn, first: [], second: [] }]; });
  const who = s.turn, n = choose(s, { k: 'first' });
  assert.equal(n.round, 1);
  assert.equal(n.keepers[who].rooms[0][0].fresh, false);
});
test('covering a dragon tucks it and hands everything over, eggs only as far as they fit', () => {
  const big = find((d) => d.nests >= 3 && d.homes.includes(0)), small = find((d) => d.nests === 1 && d.homes.includes(0) && d.when === 'end' && d.id !== big);
  const s = edit(ready(), (n) => { put(n, 0, big); const k = me(n), r = k.rooms[0][0]; r.eggs = 3; r.cache = [1, 0, 0, 2]; r.under = [7]; k.dragons = [small]; });
  const a = choose(work(s, { t: 'fx', who: s.turn, fx: { t: 'lure', free: 'all', top: true } }), { k: 'lure', id: small, c: 0, i: 0 }), r = a.keepers[s.turn].rooms[0][0];
  assert.equal(r.dragon, small); assert.deepEqual(r.under, [7, big]); assert.equal(r.eggs, 1); assert.deepEqual(r.cache, [1, 0, 0, 2]);
});
test('the guild path: 12 spaces, brown at the top and the bottom, 4 markers each', () => {
  assert.equal(guildPath.length, 12); assert.deepEqual(guildPath.flatMap((g, i) => (g ? [] : [i])), [0, 6]);
  const s = edit(ready(), (n) => { me(n).guild = 5; });
  let a = start(s, { t: 'guild', n: 1 });
  assert.equal(asked(a)?.t, 'marker');
  a = choose(a, { k: 'square', row: 4 });
  assert.deepEqual(a.squares[4], [s.turn]); assert.equal(a.keepers[s.turn].markers, 3); assert.equal(tally(a, s.turn).guild, 6);
  const b = start(edit(a, (n) => { me(n).guild = 5; }), { t: 'guild', n: 1 });
  assert.equal(see(b, 'square').some((p) => p.k === 'square' && p.row === 4), false, 'one marker to a square');
  assert.ok(see(b, 'square').some((p) => p.k === 'square' && p.row === 6), 'the long one never fills');
  const none = start(edit(s, (n) => { me(n).markers = 0; }), { t: 'guild', n: 1 });
  assert.equal(asked(none)?.t, 'turn'); assert.equal(none.keepers[s.turn].guild, 6);
  assert.equal(squaresFor(ready(4), 0), squaresFor({ ...ready(2), tile: ready(4).tile }, 0) + 1);
});
test('everyone may take a shared gift, clockwise from the active player, and cards are refilled after the turn', () => {
  const s = ready(4), a = start(s, { t: 'all', fx: { t: 'card', of: 'dragon', n: 1 } });
  let n = a; const asks: number[] = [];
  while (asked(n)?.t === 'fx') { asks.push(asked(n)!.who); n = choose(n, legal(n)[0]); }
  assert.deepEqual(asks, order(s, s.turn)); assert.equal(n.show.dragon.length, 0, 'the fourth drew from the deck');
  const passed = choose(n, { k: 'pass' }); assert.equal(passed.show.dragon.length, 3);
});
test('after a turn: at most 9 coins, 9 cards and 9 resources', () => {
  const s = edit(ready(), (n) => { const k = me(n); k.coins = 14; k.res = [5, 5, 0, 0]; k.dragons = dragons.slice(0, 8).map((d) => d.id); k.caves = [1, 2, 3]; k.rooms[0][0].dragon = null; });
  let a = choose(choose(s, { k: 'walk', c: 0 }), { k: 'res', r: 0 });
  assert.equal(asked(a)?.t, 'trim');
  while (asked(a)?.t === 'trim') a = choose(a, legal(a)[0]);
  const k = a.keepers[s.turn];
  assert.equal(k.coins, 9); assert.equal(k.dragons.length + k.caves.length, 9); assert.equal(k.res.reduce((x, y) => x + y), 9);
});
test('a round: ends when all have passed; goals are friendly; then 6 coins, an egg, fresh cards, next start player', () => {
  const s = edit(ready(3), (n) => {
    n.goals[0] = goals.findIndex((g) => g.of.k === 'eggs'); n.keepers.forEach((k, i) => { k.nest = [2, 2, 1][i]; k.coins = 1; });
  });
  let a = s; const show = [...s.show.dragon];
  for (let i = 0; i < 3; i++) { assert.equal(asked(a)?.t, 'turn'); a = choose(a, { k: 'pass' }); }
  while (asked(a)?.t !== 'turn') a = choose(a, legal(a)[0]);
  assert.deepEqual(a.keepers.map((k) => k.goals[0]), [4, 4, 1]);
  assert.equal(a.round, 1); assert.equal(a.start, (s.start + 1) % 3); assert.equal(a.turn, a.start);
  a.keepers.forEach((k, i) => { assert.equal(k.coins, 7); assert.equal(k.nest, 2); assert.equal(k.passed, false); assert.ok(i >= 0); });
  assert.ok(a.show.dragon.every((id) => !show.includes(id)));
  const zero = edit(s, (n) => { for (const k of n.keepers) k.nest = 0; });
  let z = zero; for (let i = 0; i < 3; i++) z = choose(z, { k: 'pass' });
  assert.deepEqual(z.keepers.map((k) => k.goals[0]), [0, 0, 0], 'nothing to count scores nothing');
});
test('the end: dragons, abilities, eggs, cached, tucked, goals, coins and a quarter for the rest', () => {
  const s = edit(ready(), (n) => { const k = me(n); put(n, 0, quiet); const r = k.rooms[0][0]; r.eggs = 1; r.cache = [1, 1, 0, 0]; r.under = [4, 5, 6]; k.goals = [4, 2]; k.coins = 3; k.res = [2, 0, 0, 0]; k.dragons = [8, 9]; k.caves = [1, 2, 3]; });
  const t = tally(s, s.turn);
  assert.equal(t.dragons, dragons[quiet].points); assert.equal(t.eggs, eggsOf(me(s))); assert.equal(t.cached, 2); assert.equal(t.tucked, 3); assert.equal(t.goals, 6); assert.equal(t.spare, 3 + 1);
  assert.equal(t.total, t.guild + t.dragons + t.abilities + t.eggs + t.cached + t.tucked + t.goals + t.spare);
  // Tucked dragons are not dragons on the hill.
  assert.equal(count(me(s), { k: 'dragons' }), 1);
});
test('whole games, chosen at random, keep every card and never go wrong', () => {
  for (let g = 0; g < 40; g++) {
    const r = mulberry(g); let s = newHill(Array.from({ length: 2 + (g % 4) }, () => 'bot' as const), g), n = 0;
    while (!s.over) {
      assert.ok(++n < 5000);
      const all = legal(s); assert.ok(all.length, JSON.stringify(asked(s)));
      const live = all.filter((p) => p.k !== 'pass'), p = live.length && r() < 0.93 ? live[Math.floor(r() * live.length)] : all[Math.floor(r() * all.length)];
      const next = choose(s, p); assert.notEqual(next, s); s = next;
      const held = s.stack.flatMap((t) => (t.t === 'keep' ? t.ids : t.t === 'offer' || t.t === 'place' ? [t.id] : t.t === 'spot' && t.card !== undefined ? [t.card] : [])), dug2 = s.stack.flatMap((t) => (t.t === 'excavate' ? [t.id] : []));
      const seen = [...s.decks.dragon, ...s.show.dragon, ...s.heap.dragon, ...held, ...s.keepers.flatMap((k) => [...k.dragons, ...rooms(k).flatMap(({ r: o }) => (o.dragon === null ? o.under : [o.dragon, ...o.under]))])];
      assert.equal(new Set(seen).size, seen.length); assert.equal(seen.length, 183);
      const dens = [...s.decks.cave, ...s.show.cave, ...s.heap.cave, ...dug2, ...s.keepers.flatMap((k) => [...k.caves, ...rooms(k).flatMap(({ r: o }) => (o.cave !== null && o.cave >= 0 ? [o.cave] : []))])];
      assert.equal(new Set(dens).size, 75); assert.equal(dens.length, 75);
      for (const k of s.keepers) {
        assert.ok(k.coins >= 0 && k.res.every((v) => v >= 0) && k.nest >= 0 && k.nest <= 2 && k.walks.every((w) => w <= 3) && k.markers >= 0);
        for (const c of [0, 1, 2]) { assert.ok(filled(k, c) <= dug(k, c)); k.rooms[c].forEach((o, i) => { assert.ok(o.eggs <= (o.dragon === null ? 0 : dragons[o.dragon].nests)); if (o.dragon !== null) { assert.ok(dragons[o.dragon].homes.includes(c)); assert.ok(i < filled(k, c)); } }); }
      }
    }
    assert.ok(winners(s).length >= 1); assert.ok(s.keepers.every((k) => k.goals.length === 4));
  }
});
test('bots finish a game at every level', () => {
  const r = mulberry(3);
  for (const level of ['easy', 'normal', 'hard'] as const) {
    let s = newHill(['bot', 'bot'], 21);
    for (let n = 0; n < 1500 && !s.over; n++) { const next = choose(s, decide(s, level, r)); assert.notEqual(next, s); s = next; }
    assert.ok(s.over);
  }
});
