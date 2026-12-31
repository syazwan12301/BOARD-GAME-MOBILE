import assert from 'node:assert/strict';
import { test } from 'node:test';
import { decide, finish, mulberry, pickPerch } from './ai.ts';
import { build, canInvite, collect, FAVOUR, gridOf, income, invite, leaveLotong, MAPS, N, newTower, offers, perches, plan, rest, score, seatLotong, shop, tintAt, tops, winners } from './engine.ts';
import type { Card, Goods, Path, Tower } from './types.ts';

const rich: Goods = { block: 30, bridge: 20, tall: 4 };
const fresh = (hand?: Goods, n = 2, guests = false): Tower => {
  const s = newTower(Array(n).fill('person'), guests, 0, 1);
  return hand ? { ...s, players: s.players.map((p) => ({ ...p, hand: { ...hand } })) } : s;
};
// The starter staircase climbs from the gold hole (9, 12) to (9, 9), then turns right to (12, 9) with a gold pot on level 2.
const onto: Path = { x: 9, z: 6, steps: [{ d: 1, y: 2 }] }; // lands on the corner at (9, 9), two blocks up
const first: Path = { x: 6, z: 12, steps: [{ d: 0, y: 1 }] }; // one block, then onto the foot at (9, 12)

test('the grounds: 8 by 8, all three colours well spread, the first staircase on gold', () => {
  for (const [i, m] of MAPS.entries()) {
    assert.ok(m.length === 8 && m.every((r) => r.length === 8 && /^[LDG]+$/.test(r)));
    for (const c of 'LDG') assert.ok(m.join('').split(c).length - 1 >= 18, `map ${i} ${c}`);
    assert.equal(tintAt(i, 9, 12), 2);
  }
});
test('starting hands and the starter staircase', () => {
  const s = newTower(['person', 'bot', 'bot', 'bot'], false, 0, 3);
  assert.deepEqual(s.players.map((p) => [p.hand.bridge, p.hand.block, p.hand.tall]), [[2, 0, 0], [2, 1, 0], [2, 2, 0], [2, 2, 0]]);
  assert.equal(s.pieces.length, 4);
  assert.deepEqual(tops(s), [-1, -1, 2]);
});
test('a staircase must join the tower', () => {
  const s = fresh(rich);
  assert.equal(plan(s, { x: 0, z: 0, steps: [{ d: 0, y: 0 }] }).fault, 'loose');
  assert.equal(plan(s, first).fault, null);
});
test('it must start on an empty plate', () => {
  const s = fresh(rich);
  assert.equal(plan(s, { x: 9, z: 12, steps: [{ d: 3, y: 1 }] }).fault, 'start');
  assert.equal(plan(s, { x: 1, z: 0, steps: [{ d: 0, y: 0 }] }).fault, 'start');
});
test('every bridge is higher than the last, and never doubles back', () => {
  const s = fresh(rich);
  assert.equal(plan(s, { x: 6, z: 12, steps: [{ d: 0, y: 1 }, { d: 1, y: 1 }] }).fault, 'blocked');
  assert.equal(plan(s, { x: 6, z: 12, steps: [{ d: 0, y: 1 }, { d: 2, y: 2 }] }).fault, 'turn');
  assert.equal(plan(s, { x: 6, z: 12, steps: [{ d: 0, y: 1 }, { d: 1, y: 2 }] }).fault, null);
});
test('both feet are fully supported and paid for', () => {
  const s = fresh({ block: 1, bridge: 2, tall: 0 }), p = plan(s, first);
  assert.deepEqual(p.cost, { block: 1, bridge: 1, tall: 0 });
  assert.equal(plan(s, { ...first, steps: [{ d: 0, y: 1 }, { d: 1, y: 2 }] }).fault, 'hand');
});
test('no piece stands on the middle of a bridge', () => {
  let s = fresh(rich);
  s = { ...s, pieces: [...s.pieces, { k: 'bridge', x: 3, z: 3, y: 0, d: 0, c: 0, by: -1 }] };
  const g = gridOf(s);
  assert.equal(g[3 * N + 4], 3);
  assert.equal(plan(s, { x: 0, z: 3, steps: [{ d: 0, y: 1 }] }).fault, null);
});
test('a tall block does the work of three', () => {
  const s = fresh({ block: 0, bridge: 1, tall: 1 });
  const p = plan(s, { x: 12, z: 6, steps: [{ d: 1, y: 3 }] }); // up onto the gold flower
  assert.equal(p.fault, null);
  assert.deepEqual(p.cost, { block: 0, bridge: 1, tall: 1 });
});
test('credits: one per bridge, one more for the highest flower of its kind', () => {
  let s = build(fresh(rich), first);
  assert.equal(s.built?.tint, tintAt(0, 6, 12));
  assert.equal(s.built?.credits, 2);
  s = { ...s, phase: 'build', built: null };
  const twin = Object.assign({}, onto);
  assert.equal(tops(s)[tintAt(0, 6, 12)], 2);
  const again = build(s, twin);
  assert.equal(again.built?.credits, 1 + (3 > tops(s)[tintAt(0, 9, 6)] ? 1 : 0));
});
test('five blocks in one stack earn a feast card, bridges do not count', () => {
  const s = fresh(rich);
  assert.equal(plan(s, { x: 6, z: 12, steps: [{ d: 0, y: 4 }] }).feast, false);
  assert.equal(plan(s, { x: 6, z: 12, steps: [{ d: 0, y: 5 }] }).feast, true);
  let t = build(s, { x: 6, z: 12, steps: [{ d: 0, y: 5 }] });
  t = collect(shop(t, [], []), 0);
  assert.equal(t.players[0].feasts, 1);
  assert.equal(score(t, 0), FAVOUR.feast);
});
const card = (o: Partial<Card>): Card => ({ id: 900, tint: null, cost: 1, points: 1, once: { any: 2, block: 0, bridge: 0, tall: 0 }, each: { any: 0, block: 0, bridge: 1, tall: 1 }, ...o });
test('cards match the flower or are any-colour, and cannot cost more than the credits', () => {
  const s = build(fresh(rich), first), t = s.built!.tint;
  assert.ok(offers(s, t).every((c) => c.tint === null || c.tint === t));
  assert.throws(() => shop(s, [offers(s, t)[5]], [0]), /credits/);
  assert.throws(() => shop(s, [card({})], [0]), /offer/);
});
test('a new card pays its one-time goods and its first regular delivery at once', () => {
  let s = build(fresh(rich), first); const c = card({});
  s = shop({ ...s, piles: s.piles.map((p, i) => (i ? p : [c, ...p])) }, [c], [0]);
  assert.deepEqual(s.gift, { any: 2, block: 2, bridge: 1 + 1, tall: 1 });
  assert.notEqual(s.piles[0][0].id, c.id);
});
test('a covered card stops delivering but keeps its points', () => {
  const s = fresh(), b = { ...s.players[0], slots: [[card({ points: 4 }), card({ points: 1, each: { any: 0, block: 0, bridge: 0, tall: 0 } })], [], [], []] };
  assert.deepEqual(income(b), { any: 0, block: 2, bridge: 1, tall: 0 });
  assert.equal(score({ ...s, players: [b, s.players[1]] }, 0), 5);
});
test('the 67 cards: any-ground ones never deliver twice, regular goods are never a free choice', () => {
  const all = fresh().piles.flat();
  assert.equal(all.length, 67);
  assert.ok(all.every((c) => c.each.any === 0 && (c.tint !== null || c.each.block + c.each.bridge + c.each.tall === 0)));
});
test('a gold pot may seat Lotong, who blocks that end', () => {
  const gold = { x: 3, z: 12, steps: [{ d: 0 as const, y: 0 }, { d: 0 as const, y: 1 }] };
  assert.equal(tintAt(0, 3, 12), 2);
  const s = collect(shop(build(fresh(rich), gold), [], []), 0);
  assert.equal(s.phase, 'lotong');
  const spot = perches(s)[0], sat = seatLotong(s, spot);
  assert.equal(sat.turn, 1); assert.equal(score(sat, 0), 2);
  assert.equal(gridOf(sat)[(spot.y * N + spot.z) * N + spot.x], 5);
  const left = leaveLotong(s);
  assert.equal(left.turn, 1); assert.equal(left.lotongBy, -1); assert.equal(score(left, 0), 0);
});
test('the frog lends a tall block for this very turn, then costs three; the butterfly wants the highest sprout', () => {
  let s = fresh({ block: 2, bridge: 1, tall: 0 }, 2, true); const path: Path = { x: 6, z: 12, steps: [{ d: 0, y: 5 }] };
  assert.equal(plan(s, path).fault, 'hand');
  s = invite(fresh({ block: 7, bridge: 1, tall: 0 }, 2, true));
  assert.equal(canInvite(s), false);
  s = build(s, path);
  assert.equal(s.butterflyBy, 0);
  s = collect(shop(s, [], []), 0);
  assert.equal(s.frogBy, 0); assert.ok(s.frog);
  assert.equal(score(s, 0), 4 + 2 - 3);
  assert.equal(canInvite({ ...s, turn: 0 }), false); assert.equal(canInvite(s), true);
});
test('running short ends the game once the round is done', () => {
  let s = { ...fresh(undefined, 3), supply: { block: 2, bridge: 80, tall: 16 } };
  s = collect(rest(s), 0);
  assert.equal(s.ending, false); assert.equal(s.players[0].hand.block, 2);
  s = collect(rest(s), 0);
  assert.equal(s.ending, true); assert.equal(s.phase, 'build');
  s = collect(rest(s), 0);
  assert.equal(s.phase, 'over');
});
test('Lotong breaks a tie, otherwise it is shared', () => {
  const s = fresh(), p = { ...s.players[0], slots: [[card({ points: 2 })], [], [], []] };
  assert.deepEqual(winners({ ...s, players: [p, p] }), [0, 1]);
  assert.deepEqual(winners({ ...s, players: [{ ...p, slots: [[card({ points: 4 })], [], [], []] }, p], lotongBy: 1 }), [1]);
});
test('bots play whole games by the rules', () => {
  for (const seed of [1, 2, 3]) {
    const r = mulberry(seed); let s = newTower(['bot', 'bot', 'bot'], true, seed, seed);
    while (s.phase !== 'over') {
      const i = decide(s, seed === 2 ? 'normal' : 'easy', r);
      s = finish(i ? build(i.from, i.path) : rest(s), 'normal');
      if (s.phase === 'lotong') s = seatLotong(s, pickPerch(s, r));
      assert.ok(s.players.every((p) => p.hand.block >= 0 && p.hand.bridge >= 0 && p.hand.tall >= 0) && s.round < 40);
    }
    // Nothing overlaps: filling the grid piece by piece uses exactly the volume of the pieces.
    const vol = s.pieces.reduce((n, p) => n + (p.k === 'bridge' ? 4 : p.k === 'tall' ? 3 : 1), 0);
    assert.equal(gridOf({ ...s, lotong: null, frog: null, butterfly: null }).reduce((n, v) => n + (v ? 1 : 0), 0), vol);
  }
});
