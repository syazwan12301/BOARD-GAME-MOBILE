import assert from 'node:assert/strict';
import test from 'node:test';
import { LADDERS, landing, SNAKES, spot } from './board.ts';
import { newRace, roll } from './engine.ts';
import type { Race } from './types';

const at = (squares: number[], over: Partial<Race> = {}): Race => ({ ...newRace(squares.map(() => 'person')), at: squares, phase: 'play', ...over });

test('the board: 9 ladders up, 10 snakes down, no square does two things', () => {
  assert.equal(LADDERS.length, 9); assert.equal(SNAKES.length, 10);
  assert.ok(LADDERS.every(([a, b]) => b > a)); assert.ok(SNAKES.every(([a, b]) => b < a));
  const ends = [...LADDERS, ...SNAKES].flat();
  assert.equal(new Set(ends).size, ends.length);
  assert.ok([...LADDERS, ...SNAKES].every(([, b]) => landing(b) === b));
});
test('squares run right, then left, going up', () => {
  assert.deepEqual(spot(1), { x: -4.5, z: 4.5 }); assert.deepEqual(spot(10), { x: 4.5, z: 4.5 });
  assert.deepEqual(spot(11), { x: 4.5, z: 3.5 }); assert.deepEqual(spot(20), { x: -4.5, z: 3.5 });
  assert.deepEqual(spot(100), { x: -4.5, z: -4.5 });
});
test('highest roll starts, and only the tied roll again', () => {
  let s = newRace(['person', 'bot', 'bot']);
  s = roll(roll(roll(s, 2), 5), 5);
  assert.equal(s.phase, 'order'); assert.deepEqual(s.order.left, [1, 2]); assert.equal(s.turn, 1);
  s = roll(roll(s, 1), 4);
  assert.equal(s.phase, 'play'); assert.equal(s.turn, 2); assert.deepEqual(s.at, [0, 0, 0]);
  assert.equal(roll(s, 2).turn, 0);
});
test('the rulebook examples: 5 from the start, ladder 9 to 31, snake 49 to 11', () => {
  assert.equal(roll(at([0, 0]), 5).at[0], 5);
  const up = roll(at([5, 0]), 4); assert.equal(up.at[0], 31); assert.equal(up.last?.kind, 'ladder');
  const down = roll(at([44, 0]), 5); assert.equal(down.at[0], 11); assert.equal(down.last?.kind, 'snake');
});
test('the wrong end of a ladder or snake does nothing, and pawns may share', () => {
  assert.equal(roll(at([36, 38]), 2).at[0], 38);
  assert.equal(roll(at([10, 0]), 1).at[0], 11);
});
test('100 needs the exact count, or the ladder on 80', () => {
  const stay = roll(at([97, 0]), 5); assert.equal(stay.at[0], 97); assert.equal(stay.last?.kind, 'stay'); assert.equal(stay.turn, 1);
  for (const [from, n] of [[97, 3], [76, 4]]) { const won = roll(at([from, 0]), n); assert.equal(won.at[0], 100); assert.equal(won.phase, 'over'); assert.equal(won.turn, 0); assert.equal(roll(won, 3), won); }
});
test('a six passes the die by the book, and rolls again only with the house rule', () => {
  assert.equal(roll(at([10, 0]), 6).turn, 1);
  assert.equal(roll(at([11, 0], { sixes: true }), 6).turn, 0);
  assert.equal(roll(at([11, 0], { sixes: true }), 5).turn, 1);
});
test('every race ends', () => {
  let seed = 7; const rnd = () => 1 + ((seed = (seed * 48271) % 2147483647) % 6);
  for (let g = 0; g < 300; g++) { let s = newRace(['bot', 'bot', 'bot', 'bot'], g % 2 === 0), n = 0; while (s.phase !== 'over' && n++ < 5000) s = roll(s, rnd()); assert.equal(s.phase, 'over'); assert.equal(s.at.filter((v) => v === 100).length, 1); }
});
