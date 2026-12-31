import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { bytes } from './bytes.ts';

test('bytes reads base64 of every length', () => {
  for (let n = 0; n < 70; n++) {
    const a = Uint8Array.from({ length: n }, (_, i) => (i * 73 + n * 31) % 256);
    assert.deepEqual([...bytes(Buffer.from(a).toString('base64'))], [...a]);
  }
});
test('bytes reads every baked mesh', () => {
  for (const g of ['kucing', 'tangga', 'naga']) {
    const raw = JSON.parse(readFileSync(new URL(`../games/${g}/three/meshes.json`, import.meta.url), 'utf8')) as Record<string, { v: string; i: string }>;
    for (const m of Object.values(raw)) for (const s of [m.v, m.i]) assert.ok(Buffer.from(s, 'base64').equals(bytes(s)));
  }
});
