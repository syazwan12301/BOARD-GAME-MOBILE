import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { rest, type Pose } from '../anim/pose.ts';
import { BONE_FLOATS, bones, BONES, carried, loadKitten, SOLES, STRIDE, type Baked } from './kitten.ts';

const kitten = loadKitten(JSON.parse(readFileSync(new URL('./kitten.json', import.meta.url), 'utf8')) as Baked), view = new DataView(kitten.v.buffer), many = kitten.v.length / STRIDE;
const skin = Array.from({ length: many }, (_, i) => {
  const o = i * STRIDE, short = (k: number) => view.getInt16(o + k * 2, true);
  return { p: [short(0) / 16384, short(1) / 16384, short(2) / 16384] as [number, number, number], bone: [...kitten.v.subarray(o + 16, o + 20)], weight: [...kitten.v.subarray(o + 20, o + 24)], hair: short(7) > 30000 };
});
let seed = 7; const random = (a: number, b: number) => { seed = (seed * 48271) % 2147483647; return a + (seed / 2147483647) * (b - a); };
/** Any pose with four paws down. */
const planted = (): Pose => ({
  drop: random(0, 1), sit: random(0, 1), pitch: random(-0.5, 0.5), roll: random(-0.4, 0.4), arch: random(-0.9, 0.9), bend: random(-0.7, 0.7), stretch: random(-0.3, 0.3), squash: random(-0.3, 0.3),
  legs: rest().legs.map(() => ({ swing: random(-0.55, 0.55), lift: 0, splay: random(-0.4, 0.5) })) as Pose['legs'],
  headYaw: random(-1, 1), headPitch: random(-0.6, 0.6), headTilt: random(-0.5, 0.5), tailSway: random(-1, 1), tailLift: random(-1, 1), tailCurl: random(-1, 1), ears: random(-1, 1), eyes: random(-1, 1), joy: random(0, 1),
});
const out = new Float32Array(BONE_FLOATS);
const place = ({ p, bone, weight }: (typeof skin)[number]) => { const q = [0, 0, 0]; bone.forEach((b, k) => { if (weight[k]) carried(out, b, p).forEach((v, i) => { q[i] += (v * weight[k]) / 255; }); }); return q; };

test('at rest every bone is where it was sculpted', () => {
  bones(rest(), out);
  out.forEach((v, i) => assert.ok(Math.abs(v - [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0][i % 12]) < 1e-6, `${BONES[Math.floor(i / 12)]} ${i % 12}: ${v}`));
});
test('weights add up and indices are in range', () => {
  for (const { bone, weight } of skin) { assert.equal(weight.reduce((a, b) => a + b), 255); assert.ok(bone.every((b) => b < BONES.length)); }
  const index = new Uint16Array(kitten.i.buffer); assert.equal(index.length, kitten.count); assert.ok(index.every((i) => i < many)); assert.ok(many <= 9629);
});
test('standing paws stay on the floor whatever the body does', () => {
  for (let n = 0; n < 4000; n++) { bones(planted(), out); SOLES.forEach((s, i) => assert.ok(Math.abs(carried(out, 14 + i, s)[1]) < 0.01)); }
});
test('the skin presses only a little into the floor, which the shader then flattens', () => {
  let low = 0;
  for (let n = 0; n < 150; n++) { const pose = planted(); bones(pose, out); for (const s of skin) if (!s.hair && s.bone[0] < 18) low = Math.min(low, place(s)[1]); }
  assert.ok(low > -0.05, `${low}`);
});
test('no pose, however wild, breaks a number', () => {
  for (let n = 0; n < 4000; n++) {
    const p = planted(); for (const k of ['pitch', 'roll', 'arch', 'bend', 'headYaw', 'tailLift'] as const) p[k] *= 9; for (const l of p.legs) { l.swing *= 7; l.lift = random(-0.5, 1.5); l.splay *= 5; }
    bones(p, out); assert.ok(out.every((v) => Number.isFinite(v) && Math.abs(v) < 20));
  }
  const p = rest(); p.drop = 1; p.legs.forEach((l) => { l.lift = 1; l.swing = Math.PI / 2; l.splay = Math.PI / 2; }); bones(p, out); assert.ok(out.every(Number.isFinite));
});
test('a little more of anything moves the skin only a little', () => {
  const probe = skin.filter((_, i) => i % 40 === 0), step = (p: Pose, k: keyof Omit<Pose, 'legs'>) => { bones(p, out); const a = probe.map(place); p[k] += 0.002; bones(p, out); const far = Math.max(...probe.map((s, i) => Math.hypot(...place(s).map((v, q) => v - a[i][q])))); p[k] -= 0.002; return far; };
  for (let n = 0; n < 60; n++) { const p = planted(); p.legs[n % 4].lift = random(0, 1); for (const k of ['drop', 'sit', 'pitch', 'roll', 'arch', 'bend', 'stretch', 'squash'] as const) assert.ok(step(p, k) < 0.008, `${k} jumps ${step(p, k)}`); }
});
test('toes belong to their paw alone, so a folding leg cannot pull them into spikes', () => {
  const toes = skin.filter(({ p }) => p[1] < 0.06 && (p[2] > 0.17 || (p[2] < -0.1 && p[2] > -0.135)));
  assert.ok(toes.length > 50); for (const { bone, weight } of toes) assert.ok(weight.reduce((a, w, i) => a + (bone[i] >= 14 && bone[i] < 18 ? w : 0), 0) > 240);
});
