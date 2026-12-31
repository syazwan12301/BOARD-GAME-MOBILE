import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as nodeModule from 'node:module';
import { afterEach, beforeEach, mock, test } from 'node:test';
import { decide } from '../ai.ts';
import { dragons, mulberry } from '../cards.ts';
import { asked, choose, newHill } from '../engine.ts';
import { moments, type Moment } from './moments.ts';
import { BOT, MOST, score, TIMING } from './score.ts';

// The phone, as far as sound.ts can tell. Files become their own names; the sounds the whole app shares are not counted.
type Call = { at: number; what: string; volume: number; rate: number };
const world = { calls: [] as Call[], touches: [] as [number, string][], live: new Set<string>(), most: 0, app: (_: string) => {}, broken: false };
class FakePlayer {
  volume = 1; rate = 1; loop = false; shouldCorrectPitch = true; playing = false; gone = false; source: string;
  constructor(source: string) { if (world.broken) throw new Error('no audio here'); this.source = source; if (source !== 'app') world.live.add(source); world.most = Math.max(world.most, world.live.size); }
  log(what: string) { assert.ok(!this.gone, `${what} after release`); world.calls.push({ at: Date.now(), what: `${what} ${this.source}`, volume: this.volume, rate: this.rate }); }
  play() { this.log('play'); this.playing = true; } pause() { this.log('pause'); this.playing = false; }
  setPlaybackRate(r: number) { this.rate = r; } async seekTo() {}
  release() { this.gone = true; world.live.delete(this.source); }
}
const done = async () => {};
Object.assign(globalThis, {
  require: (path: string) => (path.includes('/naga/') ? path.split('/').at(-1)!.split('.')[0] : 'app'),
  fakes: {
    'expo-audio': { createAudioPlayer: (s: string) => new FakePlayer(s), setAudioModeAsync: done },
    'expo-haptics': { ImpactFeedbackStyle: { Soft: 'soft', Light: 'light', Medium: 'medium', Heavy: 'heavy' }, NotificationFeedbackType: {}, AndroidHaptics: {}, selectionAsync: done, notificationAsync: done, impactAsync: async (s: string) => { world.touches.push([Date.now(), s]); }, performAndroidHapticsAsync: done },
    'react-native': { Platform: { OS: 'ios' }, AppState: { currentState: 'active', addEventListener: (_: string, f: (s: string) => void) => { world.app = f; return { remove() {} }; } } },
  },
});
const NAMES: Record<string, string[]> = { 'expo-audio': ['createAudioPlayer', 'setAudioModeAsync'], 'expo-haptics': ['ImpactFeedbackStyle', 'NotificationFeedbackType', 'AndroidHaptics', 'selectionAsync', 'notificationAsync', 'impactAsync', 'performAndroidHapticsAsync'], 'react-native': ['Platform', 'AppState'] };
type Hooks = { registerHooks(h: { resolve(s: string, c: unknown, next: (s: string, c: unknown) => unknown): unknown }): void };
(nodeModule as unknown as Hooks).registerHooks({
  resolve(s, c, next) { return NAMES[s] ? { url: `data:text/javascript,${encodeURIComponent(NAMES[s].map((n) => `export const ${n}=globalThis.fakes['${s}'].${n};`).join(''))}`, shortCircuit: true } : next(s, c); },
});
const { ambience, CLIPS, playCue, playMoments, PLAYERS, releaseSounds } = await import('./sound.ts');
const { setHapticsOn, setSoundOn } = await import('../../../lib/feedback.ts');

const sized = (size: string) => dragons.find((d) => d.size === size)!.id, at = { c: 0, i: 0 };
const lure = (size: string, who = 0): Moment => ({ t: 'lure', who, at, id: sized(size) });
const ten: Moment[] = [lure('large'), { t: 'egg', who: 0, at, n: 2 }, { t: 'cache', who: 0, at, r: 0, n: 1 }, { t: 'tuck', who: 0, at, n: 1 }, { t: 'grown', who: 0, at, id: 1 }, { t: 'guild', who: 0, from: 0, to: 1 }, { t: 'marker', who: 0, row: 1 }, { t: 'res', who: 0, r: 1, n: 1 }, { t: 'res', who: 0, r: 2, n: 1 }, { t: 'res', who: 0, r: 3, n: 1 }, { t: 'coin', who: 0, n: 3 }];
const plays = () => world.calls.filter((c) => c.what.startsWith('play '));

beforeEach(() => { mock.timers.enable({ apis: ['setTimeout', 'setInterval', 'Date'], now: 1_000_000 }); setSoundOn(true); setHapticsOn(true); });
afterEach(() => { releaseSounds(); assert.equal(world.live.size, 0, 'everything is let go'); mock.timers.reset(); Object.assign(world, { calls: [], touches: [], most: 0, broken: false }); });

test('cause first, effects after the hit, in order', () => {
  const s = score([lure('small'), { t: 'egg', who: 0, at, n: 1 }, { t: 'coin', who: 0, n: 1 }]).filter((b) => b.cue);
  assert.deepEqual(s.map((b) => [b.cue, b.at]), [['landSmall', 0], ['egg', TIMING.land + TIMING.gap], ['coin', TIMING.land + 2 * TIMING.gap]]);
  assert.ok(s[2].up > s[1].up, 'it climbs');
  assert.deepEqual(score([{ t: 'dig', who: 0, at, cave: 1 }, { t: 'coin', who: 0, n: 1 }]).filter((b) => b.cue).map((b) => b.at), [0, TIMING.dig + TIMING.gap]);
});

test('ten effects are a phrase: capped, climbing, inside the time', () => {
  const s = score([...ten, { t: 'pass', who: 0 }, { t: 'goal', round: 0, points: [1] }, { t: 'round', round: 1 }]).filter((b) => b.cue), end = s.slice(-3), chain = s.slice(2, -3);
  assert.deepEqual(end.map((b) => b.cue), ['pass', 'goal', 'round2']);
  assert.ok(chain.length <= MOST && s.at(-1)!.at <= TIMING.end);
  for (let i = 1; i < chain.length; i++) assert.ok(chain[i].up >= chain[i - 1].up && chain[i].at - chain[i - 1].at >= 55);
  const plain = score(ten).filter((b) => b.cue); assert.ok(plain.length <= MOST + 2 && plain.at(-1)!.at <= TIMING.end);
  assert.ok(chain.slice(0, -1).every((b) => b.gain < 1) && chain.at(-1)!.gain === 1);
});

test('whole games stay inside the limits', () => {
  for (let g = 0; g < 4; g++) {
    const r = mulberry(g + 3); let s = newHill(['person', 'bot', 'bot'], g * 7 + 1);
    while (!s.over && asked(s)) {
      const n = choose(s, decide(s, 'normal', r), true), m = moments(s, n), beats = score(m, { seats: n.keepers.map((k) => k.seat) }).filter((b) => b.cue);
      assert.ok(beats.every((b) => b.at >= 0 && b.at <= TIMING.end) && beats.length <= MOST + 6);
      if (m.length) assert.ok(beats.length, JSON.stringify(m));
      s = n;
    }
  }
});

test('a new call cancels what has not sounded, and lets the rest ring', () => {
  playMoments(ten); mock.timers.tick(500);
  const before = plays().map((c) => c.what); assert.deepEqual(before, ['play landLarge1', 'play sting', 'play egg1']);
  playMoments([{ t: 'coin', who: 0, n: 1 }]); mock.timers.tick(5000);
  assert.deepEqual(plays().slice(3).map((c) => c.what), ['play coin1']);
});

test('sound and touch land together', () => {
  playMoments([lure('large')]); mock.timers.tick(TIMING.land);
  assert.equal(plays().at(-1)!.what, 'play sting'); assert.deepEqual(world.touches.at(-1), [1_000_000 + TIMING.land, 'heavy']);
  assert.ok(world.touches.length > 1);
});

test('bots are quieter and cannot be felt', () => {
  playMoments([{ t: 'coin', who: 1, n: 1 }], { seats: ['person', 'bot'] }); playMoments([{ t: 'coin', who: 0, n: 1 }], { seats: ['person', 'bot'] });
  const [bot, me] = plays(); assert.ok(Math.abs(bot.volume / me.volume - BOT) < 1e-9); assert.equal(world.touches.length, 1);
});

test('takes change, players stay few and rewind in time', async () => {
  for (let i = 0; i < 60; i++) { for (const cue of Object.keys(CLIPS) as (keyof typeof CLIPS)[]) { playCue(cue); mock.timers.tick(CLIPS[cue].ms + 300); await null; } }
  assert.ok(world.most <= PLAYERS, `${world.most} players`);
  const coins = plays().filter((c) => c.what.includes('coin')); assert.ok(coins.every((c, i) => !i || c.what !== coins[i - 1].what));
});

test('the switches are obeyed at once', () => {
  playMoments(ten); mock.timers.tick(400); const n = plays().length; setSoundOn(false); setHapticsOn(false); const t = world.touches.length;
  mock.timers.tick(3000); assert.equal(plays().length, n); assert.equal(world.touches.length, t);
  playMoments(ten); mock.timers.tick(3000); assert.equal(plays().length, n);
});

test('the background crosses over, stops when away, comes back, and fades out', () => {
  const hours = () => [...world.live].filter((s) => ['dawn', 'day', 'dusk', 'night'].includes(s));
  ambience(0); mock.timers.tick(4000); assert.deepEqual(hours(), ['dawn']);
  ambience(1); mock.timers.tick(1000); assert.deepEqual(hours(), ['dawn', 'day']); mock.timers.tick(3000); assert.deepEqual(hours(), ['day']);
  world.app('background'); assert.deepEqual(hours(), []); mock.timers.tick(5000); assert.deepEqual(hours(), []);
  world.app('active'); mock.timers.tick(100); assert.deepEqual(hours(), ['day']);
  setSoundOn(false); mock.timers.tick(500); assert.deepEqual(hours(), []); setSoundOn(true); mock.timers.tick(100); assert.deepEqual(hours(), ['day']);
  ambience(null); mock.timers.tick(4000); assert.deepEqual(hours(), []);
});

test('nothing is ever thrown', () => { world.broken = true; playMoments(ten); ambience(2); playCue('key'); mock.timers.tick(5000); });

test('the lengths in the table are those of the files', () => {
  for (const { takes, ms } of Object.values(CLIPS)) for (const t of takes as unknown as string[]) {
    const b = readFileSync(new URL(`../../../../assets/sounds/naga/${t}.m4a`, import.meta.url)), i = b.indexOf('mvhd') + 4, real = b.readUInt32BE(i + 16) / b.readUInt32BE(i + 12) * 1000;
    assert.ok(Math.abs(real - ms) < 60, `${t}: ${real}`);
  }
});
