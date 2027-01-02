import assert from 'node:assert/strict';
import { test } from 'node:test';
import { bumped, cheer, clap, fidgets, from, Idle, into, nope, proud, ready, sitDown, sulk, sulking, waiting, watch } from './moods.ts';
import { rest, type Act, type Pose } from './pose.ts';

const flat = (p: Pose): number[] => Object.values(p).flatMap((v) => (typeof v === 'number' ? [v] : v.flatMap((l) => [l.swing, l.lift, l.splay])));
const gap = (a: Pose, b: Pose) => { const q = flat(b); return Math.max(...flat(a).map((v, i) => Math.abs(v - q[i]))); };
const seeded = (s: number) => () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 2 ** 32; };
const seats = [0, 1, 2, 3], held = seats.map(waiting);

const acts: [string, Act, Pose, Pose, number][] = [ // name, act, starts in, ends in, longest time
  ...seats.flatMap((s): [string, Act, Pose, Pose, number][] => [
    [`sitDown ${s}`, sitDown(s), rest(), waiting(s), 0.6], [`ready ${s}`, ready(waiting(s)), waiting(s), rest(), 0.7], [`nope ${s}`, nope(s), rest(), waiting(s), 0.7],
    [`sulk ${s}`, sulk(s), waiting(s), sulking(s), 1.5], [`clap ${s}`, clap(s), waiting(s), waiting(s), 1.5],
    ...[1, -1].map((side): [string, Act, Pose, Pose, number] => [`bumped ${s} ${side}`, bumped(side, waiting(s)), waiting(s), waiting(s), 0.4]),
    ...[-4, -0.8, 0, 0.5, 3].map((yaw): [string, Act, Pose, Pose, number] => [`watch ${s} ${yaw}`, watch(yaw, waiting(s)), waiting(s), waiting(s), 1.2]),
    ...Object.entries(fidgets).flatMap(([n, f]) => [1, -1].map((side): [string, Act, Pose, Pose, number] => [`${n} ${s} ${side}`, f(waiting(s), side), waiting(s), waiting(s), 1.4])),
  ]),
  ['cheer', cheer(), rest(), proud(), 2], ['into', into(proud(), rest()), proud(), rest(), 0.3],
];

test('every act starts and ends where it says, on the floor, standing still', () => {
  for (const [name, act, a, b, most] of acts) {
    assert.ok(act.time > 0 && act.time <= most, `${name} takes ${act.time}`);
    assert.ok(gap(act.at(0).pose, a) < 1e-9, `${name} start`); assert.ok(gap(act.at(1).pose, b) < 1e-9, `${name} end`);
    assert.equal(act.at(0).up, 0); assert.equal(act.at(1).up, 0);
    const e = 0.001 / act.time; assert.ok(gap(act.at(e).pose, a) < 0.006 && gap(act.at(1 - e).pose, b) < 0.006, `${name} jerks at an end`);
  }
});
test('every act is finite, stays in range and never jumps', () => {
  for (const [name, act] of acts) {
    const n = Math.round(act.time * 1000); let was = act.at(0).pose;
    for (let i = 1; i <= n; i++) {
      const m = act.at(i / n), p = m.pose; assert.ok(flat(p).every(Number.isFinite) && m.go === 0 && m.up >= 0 && m.up <= 0.5, name);
      assert.ok(gap(p, was) < 0.03, `${name} jumps by ${gap(p, was)} at ${i / n}`); was = p;
      for (const v of [p.joy, ...p.legs.map((l) => l.lift)]) assert.ok(v >= -1e-9 && v <= 1 + 1e-9, name);
      for (const v of [p.sit, p.drop]) assert.ok(v >= -1e-9 && v <= 1.06, name);
      assert.ok(Math.abs(p.squash) <= 0.3 && Math.abs(p.stretch) <= 0.3 && Math.abs(p.headYaw) <= 1.2 && p.eyes <= 1.0001 && Math.abs(p.ears) <= 1.5, name);
    }
  }
});
test('an act can begin from any pose', () => {
  const odd = cheer().at(0.3).pose, act = from(odd, ready());
  assert.ok(gap(act.at(0).pose, odd) < 1e-9); assert.ok(gap(act.at(0.5).pose, ready().at(0.5).pose) < 1e-9); assert.ok(gap(act.at(1).pose, rest()) < 1e-9);
});
test('no two seats wait alike', () => { for (const a of seats) for (const b of seats) if (a !== b) assert.ok(gap(held[a], held[b]) > 0.4); });
test('idling: one at a time, long quiet gaps, everyone in the end', () => {
  const idle = new Idle(seeded(7)), dt = 1 / 60, seen = new Set<number>(), kinds = new Set<string>(); let quiet = 0, busy = 0, now = -1, last = -1, count = 0;
  for (let t = 0; t < 1800; t += dt) {
    const m = idle.step(dt, held);
    if (!m) { quiet += dt; now = -1; continue; }
    busy += dt;
    if (now < 0) { assert.ok(quiet > 4.9 && quiet < 11.1, `quiet for ${quiet}`); assert.notEqual(m.seat, last); now = last = m.seat; quiet = 0; count++; seen.add(now); kinds.add(idle.now!.name); assert.ok(gap(m.pose, held[now]) < 1e-9); }
    assert.equal(m.seat, now); if (!idle.now) assert.ok(gap(m.pose, held[now]) < 1e-9, 'left off half way');
  }
  assert.ok(count > 100 && busy / 1800 < 0.2); assert.equal(seen.size, 4); assert.equal(kinds.size, 6);
});
test('idling leaves busy seats alone and can be stopped', () => {
  const idle = new Idle(seeded(3)), only = [null, null, waiting(2), null];
  for (let i = 0; i < 20000; i++) assert.ok((idle.step(0.05, only)?.seat ?? 2) === 2);
  for (let i = 0; i < 2000; i++) assert.equal(new Idle(seeded(i)).step(4.9, held), null);
  while (!idle.step(0.05, held)); idle.stop(); assert.equal(idle.now, null); assert.equal(idle.step(4.9, held), null);
  for (let i = 0; i < 2000; i++) assert.equal(idle.step(0.05, [null, null]), null);
});
