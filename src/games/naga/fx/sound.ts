import { createAudioPlayer, type AudioPlayer } from 'expo-audio';
import { AppState, Platform } from 'react-native';
import { buzz, initFeedback, isSoundOn, onSoundSwitch, type Touch } from '../../../lib/feedback.ts';
import type { Moment } from './moments.ts';
import { BOT, score, type Beat, type Cue, type Table } from './score.ts';

export { TIMING, type Cue, type Table } from './score.ts';

/** Every take of every sound, made by scripts/make-naga-sounds.mjs. `ms` is the length of the longest one. */
export const CLIPS: Record<Cue, { takes: number[]; ms: number; gain: number }> = {
  dig: { takes: [require('../../../../assets/sounds/naga/dig1.m4a'), require('../../../../assets/sounds/naga/dig2.m4a')], ms: 1350, gain: 0.95 },
  landSmall: { takes: [require('../../../../assets/sounds/naga/landSmall1.m4a'), require('../../../../assets/sounds/naga/landSmall2.m4a')], ms: 1050, gain: 0.9 },
  landMedium: { takes: [require('../../../../assets/sounds/naga/landMedium1.m4a'), require('../../../../assets/sounds/naga/landMedium2.m4a')], ms: 1450, gain: 0.95 },
  landLarge: { takes: [require('../../../../assets/sounds/naga/landLarge1.m4a'), require('../../../../assets/sounds/naga/landLarge2.m4a')], ms: 2500, gain: 1 },
  sting: { takes: [require('../../../../assets/sounds/naga/sting.m4a')], ms: 1900, gain: 0.8 },
  egg: { takes: [require('../../../../assets/sounds/naga/egg1.m4a'), require('../../../../assets/sounds/naga/egg2.m4a'), require('../../../../assets/sounds/naga/egg3.m4a')], ms: 600, gain: 0.85 },
  coin: { takes: [require('../../../../assets/sounds/naga/coin1.m4a'), require('../../../../assets/sounds/naga/coin2.m4a'), require('../../../../assets/sounds/naga/coin3.m4a')], ms: 600, gain: 0.75 },
  meat: { takes: [require('../../../../assets/sounds/naga/meat1.m4a'), require('../../../../assets/sounds/naga/meat2.m4a')], ms: 450, gain: 1 },
  gold: { takes: [require('../../../../assets/sounds/naga/gold1.m4a'), require('../../../../assets/sounds/naga/gold2.m4a')], ms: 850, gain: 0.8 },
  crystal: { takes: [require('../../../../assets/sounds/naga/crystal1.m4a'), require('../../../../assets/sounds/naga/crystal2.m4a')], ms: 1100, gain: 0.75 },
  milk: { takes: [require('../../../../assets/sounds/naga/milk1.m4a'), require('../../../../assets/sounds/naga/milk2.m4a')], ms: 600, gain: 0.85 },
  tuck: { takes: [require('../../../../assets/sounds/naga/tuck1.m4a'), require('../../../../assets/sounds/naga/tuck2.m4a')], ms: 420, gain: 0.9 },
  grown: { takes: [require('../../../../assets/sounds/naga/grown.m4a')], ms: 1700, gain: 0.95 },
  step: { takes: [require('../../../../assets/sounds/naga/step1.m4a'), require('../../../../assets/sounds/naga/step2.m4a'), require('../../../../assets/sounds/naga/step3.m4a')], ms: 300, gain: 0.9 },
  walk: { takes: [require('../../../../assets/sounds/naga/walk.m4a')], ms: 1050, gain: 0.9 },
  guild: { takes: [require('../../../../assets/sounds/naga/guild1.m4a'), require('../../../../assets/sounds/naga/guild2.m4a')], ms: 1150, gain: 0.85 },
  seal: { takes: [require('../../../../assets/sounds/naga/seal.m4a')], ms: 950, gain: 0.95 },
  pass: { takes: [require('../../../../assets/sounds/naga/pass.m4a')], ms: 1100, gain: 0.9 },
  goal: { takes: [require('../../../../assets/sounds/naga/goal.m4a')], ms: 1500, gain: 0.85 },
  round1: { takes: [require('../../../../assets/sounds/naga/round1.m4a')], ms: 3000, gain: 0.9 },
  round2: { takes: [require('../../../../assets/sounds/naga/round2.m4a')], ms: 2700, gain: 0.85 },
  round3: { takes: [require('../../../../assets/sounds/naga/round3.m4a')], ms: 3000, gain: 0.9 },
  round4: { takes: [require('../../../../assets/sounds/naga/round4.m4a')], ms: 3200, gain: 0.9 },
  won: { takes: [require('../../../../assets/sounds/naga/won.m4a')], ms: 4200, gain: 0.95 },
  lost: { takes: [require('../../../../assets/sounds/naga/lost.m4a')], ms: 3000, gain: 0.9 },
  draw: { takes: [require('../../../../assets/sounds/naga/draw1.m4a'), require('../../../../assets/sounds/naga/draw2.m4a')], ms: 280, gain: 0.85 },
  play: { takes: [require('../../../../assets/sounds/naga/play1.m4a'), require('../../../../assets/sounds/naga/play2.m4a')], ms: 420, gain: 0.85 },
  key: { takes: [require('../../../../assets/sounds/naga/key1.m4a'), require('../../../../assets/sounds/naga/key2.m4a')], ms: 120, gain: 0.7 },
};
const HOURS = [require('../../../../assets/sounds/naga/dawn.m4a'), require('../../../../assets/sounds/naga/day.m4a'), require('../../../../assets/sounds/naga/dusk.m4a'), require('../../../../assets/sounds/naga/night.m4a')] as number[];

/** What a turn needs at once. Everything else is opened when it is first wanted, a moment before it sounds. */
const READY: [Cue, number][] = [['key', 0], ['draw', 0], ['play', 0], ['step', 0], ['dig', 0], ['walk', 0], ['coin', 0], ['egg', 0], ['landSmall', 0], ['landMedium', 0]];
/** Players kept open at most, apart from the background. The one unused for longest makes room. */
export const PLAYERS = 18;
const HUSH = 0.85, FADE = 2600, QUICK = 350, TICK = 50, LATE = 300;

type Voice = { player: AudioPlayer; clean: boolean; until: number; waiting: number; rate: number; rewind?: ReturnType<typeof setTimeout> };
type Hour = { player: AudioPlayer; gain: number };
type Waiting = { timer: ReturnType<typeof setTimeout>; voice?: Voice };

const voices = new Map<string, Voice>(), take = new Map<Cue, number>(), hours = new Map<number, Hour>();
const waiting = new Set<Waiting>(), opening = new Set<ReturnType<typeof setTimeout>>();
let off: (() => void) | null = null; // set while the sounds are loaded
let wanted: number | null = null, away = false, fader: ReturnType<typeof setInterval> | null = null;

const ignore = () => {};
const guard = (fn: () => void) => { try { fn(); } catch { /* a sound must never break the game */ } };
const open = (source: number) => createAudioPlayer(source, { updateInterval: 10_000, keepAudioSessionActive: true });
function level(player: AudioPlayer, v: number) {
  // iOS browsers ignore volume, and expo-audio warns about every try.
  if (Platform.OS === 'web' && /iPad|iPhone|iPod/.test(globalThis.navigator?.userAgent ?? '')) return;
  player.volume = Math.min(1, Math.max(0, v));
}
function shut(player: AudioPlayer) { guard(() => player.pause()); guard(() => player.release()); }

// ---- effects
/** Back to the start and still, ready to answer at once next time. Pause first: Android would start again by itself. */
function rewind(v: Voice) { v.player.pause(); v.clean = true; return v.player.seekTo(0, 0, 0); }
function voice(cue: Cue, n: number): Voice {
  const key = `${cue}${n}`, now = Date.now(); let v = voices.get(key);
  if (v) voices.delete(key);
  else {
    for (const [k, o] of voices) { if (voices.size < PLAYERS) break; if (o.until < now && !o.waiting) { clearTimeout(o.rewind); shut(o.player); voices.delete(k); } }
    v = { player: open(CLIPS[cue].takes[n]), clean: true, until: 0, waiting: 0, rate: 1 };
  }
  voices.set(key, v); // last in the map is the last one used
  return v;
}
/** The next take, never the same one twice in a row where there is a choice. */
function pick(cue: Cue): Voice { const n = ((take.get(cue) ?? -1) + 1) % CLIPS[cue].takes.length; take.set(cue, n); return voice(cue, n); }
function sound(v: Voice, cue: Cue, gain: number, up: number) {
  const { player } = v, ms = CLIPS[cue].ms, rate = Math.min(2, 2 ** (up / 12));
  level(player, gain * CLIPS[cue].gain);
  // Like a record turned faster: higher and shorter, without the smear of a pitch corrector.
  if (rate !== v.rate) { player.shouldCorrectPitch = false; player.setPlaybackRate(rate); v.rate = rate; }
  if (v.clean) player.play();
  else { const back = rewind(v); if (Platform.OS === 'web') { back.catch(ignore); player.play(); } else back.then(() => player.play()).catch(ignore); }
  v.clean = false; v.until = Date.now() + ms / rate + 200;
  clearTimeout(v.rewind); v.rewind = setTimeout(() => guard(() => { rewind(v).catch(ignore); }), ms / rate + 200);
}
/** Forget what has not sounded yet. What is sounding rings out. */
function cancel() { for (const w of waiting) { clearTimeout(w.timer); if (w.voice) w.voice.waiting--; } waiting.clear(); }
function perform(beats: Beat[]) {
  const start = Date.now(), loud = isSoundOn();
  for (const b of beats) guard(() => {
    const v = b.cue && loud ? pick(b.cue) : undefined, strike = () => { guard(() => { if (v && b.cue) sound(v, b.cue, b.gain, b.up); }); if (b.touch) buzz(b.touch); };
    if (b.at <= 0) return strike();
    const w: Waiting = { voice: v, timer: setTimeout(() => { waiting.delete(w); if (v) v.waiting--; if (!(b.small && Date.now() - start - b.at > LATE)) strike(); }, b.at) };
    if (v) v.waiting++;
    waiting.add(w);
  });
}

// ---- the background
function fade() {
  guard(() => {
    const target = off && !away && isSoundOn() ? wanted : null;
    if (target !== null && !hours.has(target)) { const player = open(HOURS[target]); player.loop = true; level(player, 0); player.play(); hours.set(target, { player, gain: 0 }); }
    for (const [n, h] of hours) {
      h.gain = Math.min(1, Math.max(0, h.gain + (n === target ? TICK / FADE : -TICK / (isSoundOn() ? FADE : QUICK))));
      if (h.gain === 0 && n !== target) { shut(h.player); hours.delete(n); } else level(h.player, HUSH * Math.sin(h.gain * Math.PI / 2)); // even loudness while two cross
    }
    if ([...hours].every(([n, h]) => n === target && h.gain === 1) && fader) { clearInterval(fader); fader = null; }
  });
}
function settle() { fader ??= setInterval(fade, TICK); }
function silence() { if (fader) clearInterval(fader); fader = null; for (const h of hours.values()) shut(h.player); hours.clear(); }

// ---- for the game
function warmUp() { READY.forEach(([cue, n], i) => { const t = setTimeout(() => { opening.delete(t); if (isSoundOn()) guard(() => { voice(cue, n); }); }, 40 * i); opening.add(t); }); }
/** Opens the sounds of a turn, one by one so that nothing stutters. Call it when the game opens. The first sound does it too. */
export function loadSounds(): void {
  if (off) return;
  guard(() => {
    away = AppState.currentState === 'background';
    const state = AppState.addEventListener('change', (s) => guard(() => {
      if (s === 'background') { away = true; cancel(); silence(); } else if (s === 'active' && away) { away = false; settle(); }
    }));
    const unwatch = onSoundSwitch((on) => guard(() => { if (on) warmUp(); else cancel(); settle(); }));
    off = () => { state.remove(); unwatch(); };
    initFeedback().catch(ignore);
    warmUp();
  });
}
/** Lets everything go. Call it when the game closes. */
export function releaseSounds(): void {
  guard(() => off?.()); off = null; wanted = null;
  guard(cancel); opening.forEach(clearTimeout); opening.clear();
  for (const v of voices.values()) { clearTimeout(v.rewind); shut(v.player); }
  voices.clear(); take.clear(); guard(silence);
}
/** Sound and touch for what just happened, timed to the hits on the hill. Pass `seats` so that bots are quieter, and `won` for the end of the game. */
export function playMoments(list: Moment[], table?: Table): void {
  if (!list.length) return;
  guard(() => { loadSounds(); cancel(); if (!away) perform(score(list, table)); });
}
/** One sound by itself, for the table around the hill: a key, a card, a footstep, the hour on the title. Leaves a running chain alone. */
export function playCue(cue: Cue, { quiet = false, touch }: { quiet?: boolean; touch?: Touch } = {}): void {
  guard(() => { loadSounds(); if (!away) perform([{ at: 0, cue, up: 0, gain: quiet ? BOT : 1, touch }]); });
}
/** The cave's quiet background for a round (0 to 3), or null to fade it out. */
export function ambience(round: number | null): void {
  if (round === null && !off) return;
  guard(() => { loadSounds(); wanted = round === null || !Number.isFinite(round) ? null : Math.min(3, Math.max(0, Math.floor(round))); settle(); });
}
