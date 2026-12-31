import assert from 'node:assert/strict';
import { test } from 'node:test';
import { build, STRIDE } from './meshes.ts';
import { Pieces, PIECES, shapes, type Shape } from './physics.ts';

const heap = (p: Pieces, shape: Shape, life = 9) => { for (let i = 0; i < 12; i++) p.toss(shape, 0.12 + 0.02 * (i % 5), i * 0.1, 0.3, 0, Math.sin(i * 2.3) * 2, 3 + (i % 4), Math.cos(i * 1.7) * 2, i * 1.9 - 9, i % 5, 8 - i, life, 0, i, i * 2); };

for (const dt of [1 / 60, 1 / 30, 0.1]) for (const shape of shapes) test(`${shape} comes to rest on the ground at dt ${dt.toFixed(3)}`, () => {
  const p = new Pieces(); heap(p, shape); let high = 0;
  for (let t = 0; t < 4; t += dt) {
    p.step(dt);
    for (let i = 0; i < 12; i++) { assert.ok(p.lowest(i) > -0.012, `sank to ${p.lowest(i)}`); high = Math.max(high, p.pos[i * 3 + 1]); assert.ok(Math.hypot(p.pos[i * 3], p.pos[i * 3 + 2]) < 6, 'flew off'); }
  }
  assert.ok(high < 2, `went up to ${high}`);
  for (let i = 0; i < 12; i++) { assert.equal(p.on[i], 2, `piece ${i} still moves`); assert.ok(Math.abs(p.lowest(i)) < 0.02, `rests at ${p.lowest(i)}`); }
});
test('a coin ends up lying flat, not on its edge', () => {
  const p = new Pieces(); heap(p, 'coin'); for (let t = 0; t < 4; t += 1 / 60) p.step(1 / 60);
  let flat = 0; for (let i = 0; i < 12; i++) if (p.pos[i * 3 + 1] < p.size[i] * 0.2) flat++;
  assert.ok(flat >= 11, `${flat} of 12`);
});
test('the same steps give the same picture, and the frame rate hardly matters', () => {
  const run = (dt: number, n: number) => { const p = new Pieces(); heap(p, 'chunk'); for (let i = 0; i < n; i++) p.step(dt); return p; };
  assert.deepEqual(run(1 / 60, 90).pos, run(1 / 60, 90).pos);
  const a = run(1 / 60, 120), b = run(1 / 30, 60); for (let i = 0; i < 36; i++) assert.ok(Math.abs(a.pos[i] - b.pos[i]) < 0.02);
});
test('pieces fall off a ledge and do not climb a wall', () => {
  const p = new Pieces(); p.ground((x) => (x < -1 ? 2 : x < 1 ? 1 : 0));
  const off = p.toss('coin', 0.15, 0.6, 1.4, 0, 2.5, 1, 0, 3, 0, 5, 9, 1), wall = p.toss('chunk', 0.15, -0.5, 1.4, 0, -3, 1, 0, 3, 0, 5, 9, 1);
  for (let t = 0; t < 3; t += 1 / 60) p.step(1 / 60);
  assert.ok(Math.abs(p.lowest(off)) < 0.02); assert.ok(p.pos[wall * 3] > -1.1); assert.ok(Math.abs(p.lowest(wall) - 1) < 0.02);
});
test('there is never more than the pool holds, and all of it goes', () => {
  const p = new Pieces(); let made = 0;
  for (let i = 0; i < 200; i++) if (p.toss('egg', 0.1, 0, 1, 0, 0, 0, 0, 0, 0, 0, 1, 0) >= 0) made++;
  assert.equal(made, PIECES); assert.equal(p.live, PIECES);
  for (let i = 0; i < 70; i++) p.step(1 / 60);
  assert.equal(p.live, 0); assert.ok(p.on.every((v) => v === 0));
});
test('a piece on an arc arrives where it was sent', () => {
  const p = new Pieces(), i = p.fly('egg', 0.2, 0, 0, 0, 3, 1, -2, 1.2, 0.5, 0.1, 4, 2);
  p.step(0.05); assert.equal(p.scale(i), 0);
  for (let t = 0.05; t < 0.585; t += 1 / 60) p.step(1 / 60);
  assert.ok(Math.hypot(p.pos[i * 3] - 3, p.pos[i * 3 + 1] - 1, p.pos[i * 3 + 2] + 2) < 0.35);
  for (let k = 0; k < 5; k++) p.step(1 / 60);
  assert.equal(p.live, 0);
});
test('meshes are whole and fit the bodies that carry them', () => {
  for (const s of shapes) { const v = build[s](); assert.equal(v.length % (STRIDE * 3), 0); assert.ok(v.length / STRIDE / 3 <= 260); assert.ok(v.every(Number.isFinite)); }
});
