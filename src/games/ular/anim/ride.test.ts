import assert from 'node:assert/strict';
import { test } from 'node:test';
import { climb, notice } from './ladder.ts';
import { rest, type Act, type Pose } from './pose.ts';
import { dismount, fright, mount, slide } from './slide.ts';

const flat = ({ legs, ...p }: Pose) => [...Object.values(p), ...legs.flatMap((l) => [l.swing, l.lift, l.splay])];
const near = (a: Pose, b: Pose, what: string, by = 1e-9) => { const q = flat(b); flat(a).forEach((v, i) => assert.ok(Math.abs(v - q[i]) <= by, `${what}: number ${i} goes from ${v} to ${q[i]}`)); };
const ladders = Array.from({ length: 52 }, (_, i) => 1.4 + i * 0.1), snakes = Array.from({ length: 33 }, (_, i) => 1 + i * 0.25);
const N = 1500, QUICK = 40;
/** Finite, in range, never backwards, and without a jump: no number changes faster than QUICK a second. */
function sound(act: Act, what: string) {
  let was = act.at(0);
  for (let i = 0; i <= N; i++) {
    const m = act.at(i / N);
    assert.ok([m.go, m.up, ...flat(m.pose)].every(Number.isFinite), what);
    assert.ok(m.go >= was.go - 1e-9 && m.go >= 0 && m.go <= 1 + 1e-9, `${what}: go ${was.go} to ${m.go}`);
    assert.ok(m.up >= -1e-9 && m.up < 0.15, `${what}: up ${m.up}`);
    const { drop, sit, joy, ears, legs } = m.pose;
    for (const v of [drop, sit, joy, ...legs.map((l) => l.lift)]) assert.ok(v >= -1e-9 && v <= 1 + 1e-9, `${what}: ${v} at ${i / N}`);
    assert.ok(Math.abs(ears) <= 1 + 1e-9, `${what}: ears ${ears}`);
    near(was.pose, m.pose, `${what} at ${i / N}`, (act.time / N) * QUICK); was = m;
  }
  assert.ok(Math.abs(act.at(0).up) < 1e-9 && Math.abs(act.at(1).up) < 1e-9, what);
}
const asAct = (long: number, curve: (k: number) => number): Act => { const s = slide(long); return { time: s.time, at: (k) => ({ go: s.go(k), up: 0, pose: s.pose(k, curve(k)) }) }; };

test('every movement is finite and smooth, whatever the length', () => {
  for (const [what, act] of Object.entries({ notice: notice(), fright: fright(), mount: mount(), dismount: dismount() })) sound(act, what);
  for (const long of ladders) sound(climb(long).act, `climb ${long}`);
  for (const long of snakes) for (const c of [-9, 1]) sound(asAct(long, (k) => c * Math.cos(k * 4)), `slide ${long} bend ${c}`);
});
test('each one starts as the one before it ends', () => {
  near(notice().at(0).pose, rest(), 'into notice'); near(fright().at(0).pose, rest(), 'into fright');
  near(fright().at(1).pose, mount().at(0).pose, 'fright to mount');
  for (const long of ladders) { const { act } = climb(long); near(notice().at(1).pose, act.at(0).pose, 'notice to climb'); near(act.at(1).pose, rest(), 'after climb'); }
  for (const long of snakes) for (const c of [-3, 0, 3]) { near(mount().at(1).pose, slide(long).pose(0, c), 'mount to slide'); near(slide(long).pose(1, c), dismount().at(0).pose, 'slide to dismount'); }
  near(dismount().at(1).pose, rest(), 'after dismount');
});
test('travel runs from 0 to 1', () => {
  for (const act of [mount(), dismount(), ...ladders.map((l) => climb(l).act), ...snakes.map((l) => asAct(l, () => 0))]) { assert.ok(Math.abs(act.at(0).go) < 1e-9); assert.ok(Math.abs(act.at(1).go - 1) < 1e-9); }
});
test('rungs come in order and are never a rattle', () => {
  for (const long of ladders) {
    const { act, rungs } = climb(long);
    assert.ok(rungs.length >= 3 && rungs.length <= 11);
    rungs.forEach((k, i) => assert.ok(k > 0 && k < 1 && (k - (i ? rungs[i - 1] : 0)) * act.time >= 0.09, `${long}: ${k}`));
  }
});
test('no slower than the turn can bear', () => {
  assert.ok(notice().time <= 0.24); assert.ok(fright().time >= 0.3 && fright().time <= 0.35); assert.equal(mount().time, 0.16); assert.ok(dismount().time <= 0.35);
  assert.ok(climb(6.5).act.time <= 13 * 0.125 * 1.15); assert.equal(slide(9).time, 1.7); assert.equal(slide(1).time, 0.6);
});
