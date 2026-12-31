import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { kinds } from '../cards.ts';
import { ACTS, hingesOf, rigGlsl } from './rig.ts';

type Packed = { v: string; i: string; r: string };
const text = readFileSync(new URL('./meshes.json', import.meta.url), 'utf8'), meshes = JSON.parse(text) as Record<string, Packed>;
const open = ({ v, i, r }: Packed) => {
  const at = (s: string) => { const b = Buffer.from(s, 'base64'); return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength); };
  return { v: new Int16Array(at(v)), i: new Uint16Array(at(i)), r: new Int8Array(at(r)) };
};
const dragons = kinds.map((k) => k.name.toLowerCase()), figures = [...dragons, 'explorer'];

test('every mesh has bones for every vertex, whole triangles and real normals', () => {
  for (const [name, m] of Object.entries(meshes)) {
    const { v, i, r } = open(m), n = v.length / 8;
    assert.equal(r.length, n * 4, name); assert.equal(i.length % 3, 0, name);
    assert.ok(i.every((k) => k < n), `${name}: an index past the end`);
    for (let k = 0; k < n; k++) { const l = Math.hypot(v[k * 8 + 4], v[k * 8 + 5], v[k * 8 + 6]) / 32767; assert.ok(l > 0.98 && l < 1.02, `${name}: normal ${k} is ${l} long`); }
  }
});
test('the figures keep to their budget', () => {
  assert.ok(text.length < 3_000_000, `${text.length} bytes`);
  for (const name of figures) assert.ok(open(meshes[name]).i.length / 3 < 9000, name);
});
test('nothing but the hill is below the floor, and a dragon fits its space', () => {
  for (const [name, m] of Object.entries(meshes)) {
    if (name === 'hill') continue;
    const { v } = open(m);
    for (let k = 0; k < v.length; k += 8) { assert.ok(v[k + 1] >= 0, `${name}: y ${v[k + 1]}`); if (dragons.includes(name)) assert.ok(Math.abs(v[k] / 32767) * 16 < 1.15, `${name}: too wide`); }
  }
});
test('figures have a head, eyes that blink, a jaw and their own hinges', () => {
  for (const name of figures) {
    const { r } = open(meshes[name]); let head = false, eye = false, jaw = false;
    for (let k = 0; k < r.length; k += 4) { if (r[k + 2] === 127) { head = true; if (r[k + 3] === 127) eye = true; } if (r[k + 2] < 0) jaw = true; }
    assert.ok(head && eye, name); if (name !== 'explorer') assert.ok(jaw, name);
    assert.ok(hingesOf(name).every(([u, ...at]) => rigGlsl.includes(u) && at.some((c) => c !== 0)), name);
  }
  assert.equal(new Set(Object.values(ACTS).map((a) => a.id)).size, 6);
});
