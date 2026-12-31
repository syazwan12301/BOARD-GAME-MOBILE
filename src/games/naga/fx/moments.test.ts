import assert from 'node:assert/strict';
import { test } from 'node:test';
import { decide } from '../ai.ts';
import { mulberry } from '../cards.ts';
import { asked, choose, newHill } from '../engine.ts';
import { moments, type Moment } from './moments.ts';

test('a whole game shows every kind of moment, and nothing when nothing changed', () => {
  const seen = new Set<Moment['t']>();
  for (let g = 0; g < 8; g++) {
    const r = mulberry(g + 3); let s = newHill(['bot', 'bot', 'bot'], g * 7 + 1);
    assert.deepEqual(moments(s, s), []);
    while (!s.over && asked(s)) { const n = choose(s, decide(s, 'normal', r), true); for (const m of moments(s, n)) seen.add(m.t); s = n; }
  }
  for (const t of ['dig', 'lure', 'egg', 'cache', 'tuck', 'coin', 'res', 'card', 'walk', 'guild', 'marker', 'pass', 'goal', 'round', 'over'] as const) assert.ok(seen.has(t), t);
});
