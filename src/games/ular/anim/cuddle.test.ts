import assert from 'node:assert/strict';
import { test } from 'node:test';
import { heap, lying, refuse, wash } from './cuddle.ts';
import type { Pose } from './pose.ts';

const flat = (p: Pose) => [...Object.entries(p).flatMap(([k, v]) => (k === 'legs' ? [] : [v as number])), ...p.legs.flatMap((l) => [l.swing, l.lift, l.splay])];
const apart = (a: Pose, b: Pose) => Math.max(...flat(a).map((v, i) => Math.abs(v - flat(b)[i])));

test('a washing starts and ends as they lay, and never jumps', () => {
  for (const many of [2, 3, 4]) {
    const held = Array.from({ length: many }, (_, k) => lying(k)), w = wash(held);
    w.acts.forEach((act, k) => {
      assert.ok(apart(act.at(0).pose, held[k]) < 1e-9 && apart(act.at(1).pose, held[k]) < 1e-9, `${k} of ${many}`);
      const n = Math.round(w.time * 60); for (let i = 1; i <= n; i++) { const p = act.at(i / n).pose; assert.ok(flat(p).every(Number.isFinite)); assert.ok(apart(p, act.at((i - 1) / n).pose) < 0.2, `${k} of ${many} at ${i}`); }
    });
  }
});
test('the second washes, the third never does, the fourth washes only when there are four', () => {
  const licks = (many: number, k: number) => { const w = wash(Array.from({ length: many }, (_, i) => lying(i))); let n = 0, out = false; for (let t = 0; t < w.time; t += 0.01) { const on = w.tongue(k, t) > 0.5; if (on && !out) n++; out = on; } return n; };
  assert.deepEqual([0, 1, 2, 3].map((k) => licks(4, k)), [0, 4, 0, 3]);
  assert.equal(wash([lying(0), lying(1)]).hearts.length, 1);
});
test('each lies higher than the one before', () => { for (let k = 1; k < heap.length; k++) assert.ok(heap[k].y > heap[k - 1].y); });
test('a refusal ends where it began', () => { const b = lying(1), a = refuse(b); assert.ok(apart(a.at(1).pose, b) < 1e-9); });
