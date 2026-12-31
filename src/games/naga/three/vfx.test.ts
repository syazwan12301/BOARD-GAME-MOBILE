import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { GL } from '../../../three/SceneView';
import { Vfx, type Burst, type Camera } from './vfx.ts';

/** A graphics chip that says yes to everything and counts what it is asked to draw. */
function fake() {
  const seen = { draws: 0, most: 0, blend: false, depth: true, vao: null as unknown, program: null as unknown, missing: 0 };
  const own: Record<string, unknown> = {
    drawingBufferWidth: 100, drawingBufferHeight: 100, getShaderParameter: () => true, getProgramParameter: () => true, getUniformLocation: (_p: unknown, n: string) => (n === 'uGlow' ? null : { n }),
    drawArraysInstanced: (_m: number, _f: number, _c: number, n: number) => { seen.draws++; seen.most = Math.max(seen.most, n); }, drawElements: () => { seen.draws++; },
    enable: (k: string) => { if (k === 'BLEND') seen.blend = true; }, disable: (k: string) => { if (k === 'BLEND') seen.blend = false; }, depthMask: (v: boolean) => { seen.depth = v; }, bindVertexArray: (v: unknown) => { seen.vao = v; }, useProgram: (v: unknown) => { seen.program = v; },
    uniform1f: (at: unknown) => { if (!at) seen.missing++; },
  };
  const gl = new Proxy(own, { get: (o, k: string) => (k in o ? o[k] : /^[A-Z_0-9]+$/.test(k) ? k : () => ({})) }) as unknown as GL;
  return { gl, seen };
}
const all: Burst[] = ['dust', 'rubble', 'landing', 'spark', 'egg', 'coin', 'meat', 'gold', 'crystal', 'milk', 'tuck', 'grown', 'guild', 'fire', 'step', 'ring', 'win'];
const cam: Camera = { vp: new Float32Array(16), eye: [0, 9, 9], right: [1, 0, 0], up: [0, 0.7, -0.7], w: 100, h: 100 };

for (const dt of [1 / 60, 1 / 30, 0.1]) test(`every effect ends by itself at dt ${dt.toFixed(3)}`, () => {
  for (const what of all) for (const to of [undefined, [2, 1, 0] as [number, number, number]]) {
    const v = new Vfx(fake().gl, () => 0); v.emit(what, [0, 0, 0], { to }); assert.ok(v.busy(), what);
    let t = 0; while (v.busy() && t < 5) { v.step(dt); v.solid(cam); v.draw(cam, false); t += dt; }
    assert.ok(t < 3.6, `${what} lasts ${t}`);
  }
});
test('however much is asked for, the pools hold', () => {
  const { gl, seen } = fake(), v = new Vfx(gl); v.ambient({ round: 1, caves: [[true], [true], [true]] });
  for (let i = 0; i < 240; i++) {
    v.emit(all[i % all.length], [i % 5, 0, 0], { to: i % 3 ? [1, 1, 1] : undefined }); v.step(1 / 60); seen.draws = 0; v.solid(cam); v.draw(cam, false); v.draw(cam, true);
    const n = v.count(); assert.ok(n.particles <= 456 && n.decals <= 24 && n.trails <= 16 && n.pieces <= 64); assert.ok(seen.draws <= 12, `${seen.draws} draws`); assert.ok(seen.most <= 500);
  }
  for (let i = 0; i < 300; i++) v.step(1 / 60);
  assert.equal(v.busy(), false);
});
test('calm throws nothing and still answers, also in the very step it is turned on', () => {
  const v = new Vfx(fake().gl); v.emit('win', [0, 0, 0]); v.step(0.3); v.calm = true;
  for (const what of all) { v.emit(what, [0, 0, 0], { to: [1, 0, 0] }); assert.ok(v.busy(), what); v.step(1 / 60); const n = v.count(); assert.equal(n.pieces + n.trails, 0); assert.ok(n.particles >= 1); }
  for (let i = 0; i < 90; i++) v.step(1 / 60);
  assert.equal(v.busy(), false);
});
test('the air of the place does not keep the scene awake, and a wait does', () => {
  const v = new Vfx(fake().gl); v.ambient({ round: 3, caves: [[true], [true], [true]] }); v.step(1); assert.equal(v.busy(), false);
  v.emit('step', [0, 0, 0], { delay: 0.2 }); assert.ok(v.busy()); assert.equal(v.count().particles, 0); for (let i = 0; i < 14; i++) v.step(1 / 60); assert.ok(v.count().particles > 0);
});
test('it leaves the graphics state as it said it would', () => {
  const { gl, seen } = fake(), v = new Vfx(gl), program = {} as WebGLProgram; v.host = { program, texture: null, blend: true };
  v.emit('coin', [0, 0, 0]); v.step(0.05); for (const run of [() => v.solid(cam), () => v.draw(cam, false), () => v.draw(cam, true)]) { run(); assert.equal(seen.program, program); assert.ok(seen.blend); assert.ok(seen.depth); assert.equal(seen.vao, null); }
  assert.equal(seen.missing, 0); v.dispose(); assert.equal(v.busy(), false);
});
test('the same calls give the same picture', () => {
  const run = () => { const v = new Vfx(fake().gl); for (const w of all) v.emit(w, [0, 0, 0]); for (let i = 0; i < 20; i++) v.step(1 / 60); return JSON.stringify([v.count(), Array.from((v as unknown as { p: { d: Float32Array } }).p.d)]); };
  assert.equal(run(), run());
});
