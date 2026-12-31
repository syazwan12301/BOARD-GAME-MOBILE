import assert from 'node:assert/strict';
import { test } from 'node:test';
import { axes, Grip, onGround, onScreen, Orbit, viewProjection, type Board3D } from './orbit.ts';

const W = 390, H = 500, TAN: [number, number] = [0.15 * (W / H), 0.15];
/** A bare camera over the ground, like the ones in the two games. */
function board() {
  const view = new Orbit(0.9, 5), vp = new Float32Array(16);
  let look = axes(0, 0.9), eye: [number, number, number] = [0, 0, 0];
  const reframe = () => {
    look = axes(view.yaw, 0.9 + view.tilt); const d = 40 / view.zoom;
    eye = [view.x - look.fwd[0] * d, -look.fwd[1] * d, view.z - look.fwd[2] * d];
    viewProjection(vp, eye, look, TAN, 1, 100);
  };
  reframe();
  return { view, reframe, matrix: () => Array.from(vp), pick: (u: number, v: number) => onGround(u, v, eye, look, TAN) } satisfies Board3D;
}
const at = (b: Board3D, x: number, z: number) => { const s = onScreen(b.matrix(), x, 0, z); return { x: s.u * W, y: s.v * H }; };
const near = (a: { x: number; y: number }, b: { x: number; y: number }, by = 0.5) => assert.ok(Math.hypot(a.x - b.x, a.y - b.y) < by, `${a.x},${a.y} vs ${b.x},${b.y}`);

test('pick undoes onScreen from any angle', () => {
  const b = board();
  for (const [yaw, tilt, zoom] of [[0, 0, 1], [2, -0.3, 2], [-1, 0.5, 0.8]]) {
    Object.assign(b.view, { yaw, tilt, zoom, x: 1, z: -2 }); b.reframe();
    const s = onScreen(b.matrix(), 1.5, 0, -2.5), p = b.pick(s.u, s.v);
    assert.ok(Math.abs(p.x - 1.5) < 1e-3 && Math.abs(p.z + 2.5) < 1e-3);
  }
});
test('one finger turns: the near edge follows it', () => {
  const b = board(), g = new Grip(), before = at(b, 0, 3);
  g.start([{ x: 100, y: 300 }]); g.move(b, [{ x: 140, y: 300 }], W, H);
  assert.ok(at(b, 0, 3).x > before.x + 5); assert.equal(b.view.zoom, 1); assert.equal(b.view.x, 0);
});
test('two fingers pinch, twist and carry with the ground under them', () => {
  const b = board(), g = new Grip();
  const f0 = [{ x: 150, y: 250 }, { x: 250, y: 260 }], u = b.pick(200 / W, 255 / H);
  g.start(f0);
  let f = f0;
  for (let i = 1; i <= 20; i++) { // gap doubles, 60 degree clockwise twist, middle slides by (40, -30)
    const a = Math.atan2(10, 100) + (i / 20) * (Math.PI / 3), r = (Math.hypot(100, 10) / 2) * (1 + i / 20), mx = 200 + 2 * i, my = 255 - 1.5 * i;
    f = [{ x: mx - Math.cos(a) * r, y: my - Math.sin(a) * r }, { x: mx + Math.cos(a) * r, y: my + Math.sin(a) * r }];
    g.move(b, f, W, H);
  }
  assert.ok(Math.abs(b.view.zoom - 2) < 0.01); assert.ok(Math.abs(b.view.yaw - Math.PI / 3) < 0.01);
  near(at(b, u.x, u.z), { x: 240, y: 225 });
});
test('a clockwise twist spins the board clockwise', () => {
  const b = board(), g = new Grip(), before = at(b, 0, 3);
  g.start([{ x: 145, y: 250 }, { x: 245, y: 250 }]); g.move(b, [{ x: 150, y: 230 }, { x: 240, y: 270 }], W, H);
  assert.ok(at(b, 0, 3).x < before.x);
});
test('adding or lifting a finger never makes the board jump', () => {
  const b = board(), g = new Grip();
  g.start([{ x: 100, y: 300 }]); g.move(b, [{ x: 120, y: 300 }], W, H);
  const m = b.matrix();
  g.move(b, [{ x: 120, y: 300 }, { x: 300, y: 100 }], W, H); assert.deepEqual(b.matrix(), m);
  g.move(b, [{ x: 300, y: 100 }], W, H); g.move(b, [{ x: 330, y: 160 }], W, H); assert.deepEqual(b.matrix(), m);
});
test('limits hold, and home returns to the exact start', () => {
  const b = board(), start = b.matrix(), { view } = b;
  view.scale(99); view.slide(99, -99); view.turn(20, 9); b.reframe();
  assert.equal(view.zoom, 4); assert.equal(view.x, 5); assert.equal(view.z, -5); assert.ok(0.9 + view.tilt <= 1.5); assert.ok(view.moved);
  view.turn(0, -9); assert.ok(0.9 + view.tilt >= 0.5);
  view.home(); assert.ok(!view.moved);
  for (let i = 0; i < 120; i++) { view.step(1 / 60); b.reframe(); }
  assert.deepEqual(b.matrix(), start); assert.ok(view.landed()); assert.ok(!view.landed());
});
