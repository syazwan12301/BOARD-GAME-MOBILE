import assert from 'node:assert/strict';
import test from 'node:test';
import { Follow } from './follow.ts';
import { rest, type Act, type Moment, type Pose } from './pose.ts';
import { bones, BONE_FLOATS, carried, SOLES } from '../three/kitten.ts';
import { climb, facing, hop, settle, shuffle } from './walk.ts';

const flat = (p: Pose) => Object.values(p).flatMap((v) => (Array.isArray(v) ? v.flatMap((l: Pose['legs'][0]) => [l.swing, l.lift, l.splay]) : [v as number]));
const apart = (a: Pose, b: Pose) => { const q = flat(b); return Math.max(...flat(a).map((v, i) => Math.abs(v - q[i]))); };
const frames = (a: Act, n = 200): Moment[] => Array.from({ length: n + 1 }, (_, i) => a.at(i / n));
const walk = (n: number, turn = 0, rise = 0) => Array.from({ length: n }, (_, index) => hop({ first: !index, last: index === n - 1, index, turn, rise }));

test('a walk of 1 to 6 squares runs from rest to rest without a break', () => {
  for (let n = 1; n <= 6; n++) for (const turn of [0, 1.57, -1.57]) for (const rise of [0, 0.25, -0.25]) {
    const acts = [...walk(n, turn, rise), settle(turn / 3)]; let was = rest();
    for (const a of acts) { assert.ok(apart(was, a.at(0).pose) < 1e-6, `${n} squares, turn ${turn}`); was = a.at(1).pose; }
    assert.ok(apart(was, rest()) < 1e-6);
  }
});

test('each hop goes from one square to the next, forwards only, never under the floor, and lands at its end', () => {
  for (const turn of [0, 1.57]) for (const rise of [0, 0.25, -0.25]) for (const a of walk(4, turn, rise)) {
    const f = frames(a); assert.ok(Math.abs(f[0].go) < 1e-9 && Math.abs(f[200].go - 1) < 1e-9);
    f.forEach((m, i) => { assert.ok(m.up >= 0 && m.up < 0.35); if (i) assert.ok(m.go >= f[i - 1].go - 1e-6); });
    assert.ok(f[200].up < 0.03, 'down on the beat');
    for (const m of f) assert.ok(flat(m.pose).every(Number.isFinite));
  }
});

test('no part jumps between two frames', () => {
  for (const a of [...walk(3, 1.57, 0.2), settle(0.5), shuffle(), shuffle(-0.3, 0.3)]) { const f = frames(a); f.forEach((m, i) => { if (i) assert.ok(apart(m.pose, f[i - 1].pose) < 0.06); }); }
});

test('standing paws hold their ground on the real joints', () => {
  const SIZE = 1.56, out = new Float32Array(BONE_FLOATS);
  const check = (a: Act, side: number, ahead: number) => {
    const from: ([number, number] | undefined)[] = [];
    for (const m of frames(a)) {
      bones(m.pose, out);
      SOLES.forEach((sole, i) => {
        const [x, y, z] = carried(out, 14 + i, sole).map((v) => v * SIZE), at: [number, number] = [x + m.go * side, z + m.go * ahead];
        assert.ok(y + m.up > -0.03, `paw ${i} is ${y} under the floor`);
        if (y + m.up > 0.022 || m.pose.legs[i].lift > 0.1) { from[i] = undefined; return; }
        const was = from[i] ??= at, slid = Math.hypot(at[0] - was[0], at[1] - was[1]); assert.ok(slid < 0.08, `paw ${i} slid ${slid}`);
      });
    }
  };
  for (const a of walk(4)) check(a, 0, 1);
  check(walk(1)[0], 0, 1); check(shuffle(0.24), 0.24, 0); check(shuffle(-0.24, 0.26), -0.24, 0.26);
});

test('turning and climbing are done while the front paws are off the floor', () => {
  for (const f of [facing, climb]) for (const first of [true, false]) { assert.equal(f(0, first), 0); assert.equal(f(0.25, first), 0); assert.equal(f(1, first), 1); }
});

test('making room starts and ends at rest', () => {
  for (const a of [shuffle(), shuffle(-0.24), shuffle(0.24, -0.26), shuffle(0, 0), shuffle(0.5, 0.2)]) {
    const f = frames(a); assert.ok(apart(f[0].pose, rest()) < 1e-6 && apart(f[200].pose, rest()) < 1e-6); assert.ok(f[0].go === 0 && f[200].go === 1);
    f.forEach((m, i) => { if (i) assert.ok(m.go >= f[i - 1].go); });
  }
});

const run = (f: Follow, dt: number, most = 2) => { let t = 0; while (t < most) { f.step(dt, 3, 0, 0, 1.2); t += dt; if (f.still) break; } return t; };
test('the loose parts trail, then rest within about a second at any frame rate', () => {
  for (const dt of [1 / 120, 1 / 60, 1 / 30, 0.05]) {
    const f = new Follow(); let most = 0;
    for (let t = 0; t <= 0.6; t += dt) { f.step(dt, (t / 0.6) * 3, Math.abs(Math.sin(t * 16)) * 0.15, 0, (t / 0.6) * 1.2); most = Math.max(most, apart(f.apply(rest()), rest())); }
    assert.ok(most > 0.15 && most < 0.8, `${most}`); assert.ok(!f.still); assert.ok(run(f, dt) < 1.05); assert.equal(apart(f.apply(rest()), rest()), 0);
  }
});

test('the loose parts do not stir for a placement, a full turn or calm', () => {
  const f = new Follow(); f.step(0.016, 0, 0, 0, 0); f.step(0.016, 4, 0, 4, 0); assert.ok(f.still);
  f.step(0.016, 4, 0, 4, Math.PI * 2); assert.ok(f.still);
  f.step(0.016, 4.1, 0, 4, 0); assert.ok(!f.still); f.reset(); assert.ok(f.still);
  f.calm = true; f.step(0.016, 0, 0, 0, 0); f.step(0.016, 0.1, 0, 0, 1); assert.ok(f.still); assert.equal(apart(f.apply(rest()), rest()), 0);
});
