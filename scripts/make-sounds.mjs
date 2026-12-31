// Synthesises every sound effect in the app from scratch. No dependencies, no samples.
//   node scripts/make-sounds.mjs
// Noise is seeded, so the same script always writes byte-identical files.
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const RATE = 44100;
const PEAK = 10 ** (-6 / 20);
const TAU = Math.PI * 2;
const OUT = join(dirname(fileURLToPath(import.meta.url)), '..', 'assets', 'sounds');

const buffer = (seconds) => new Float64Array(Math.round(seconds * RATE));
const lerp = (a, b, t) => a + (b - a) * t;
const clamp01 = (x) => Math.min(1, Math.max(0, x));
const smooth = (x) => { const t = clamp01(x); return t * t * (3 - 2 * t); };
/** Exponential glide from a to b, t in 0..1. */
const glide = (a, b, t) => a * (b / a) ** clamp01(t);
/** Quick smooth attack, then exponential decay with time constant `decay`. */
const pluck = (t, attack, decay) =>
  t < attack ? smooth(t / attack) : Math.exp(-(t - attack) / decay);

/** mulberry32, mapped to -1..1 */
function noise(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return (((t ^ (t >>> 14)) >>> 0) / 4294967296) * 2 - 1;
  };
}

/** State-variable band-pass whose centre can move every sample. Unity gain at the centre. */
function bandpass() {
  let a = 0;
  let b = 0;
  return (x, freq, q) => {
    const g = Math.tan((Math.PI * freq) / RATE);
    const k = 1 / q;
    const v1 = (a + g * (x - b)) / (1 + g * (g + k));
    const v2 = b + g * v1;
    a = 2 * v1 - a;
    b = 2 * v2 - b;
    return v1 * k;
  };
}

/** Add `length` seconds of fn(t) into `out` from time `at`, with safety fades on both ends. */
function add(out, at, length, fn) {
  const start = Math.round(at * RATE);
  const n = Math.min(Math.round(length * RATE), out.length - start);
  for (let i = 0; i < n; i++) {
    const t = i / RATE;
    out[start + i] += fn(t) * smooth(t / 0.001) * smooth((n - 1 - i) / RATE / 0.01);
  }
}

/** A sine whose pitch follows freq(t). */
function tone(out, at, length, freq, amp, harmonic2 = 0) {
  let phase = 0;
  add(out, at, length, (t) => {
    phase += (TAU * freq(t)) / RATE;
    return amp(t) * (Math.sin(phase) + harmonic2 * Math.sin(2 * phase));
  });
}

function splash(out, at, length, seed, freq, q, amp) {
  const rnd = noise(seed);
  const filter = bandpass();
  add(out, at, length, (t) => filter(rnd(), freq(t), q) * amp(t));
}

/** A small meow: closed "mi", mouth opens to "a", closes on "ow". */
function meow(out, at, length, { pitch = 1, gain = 1, seed = 7 } = {}) {
  const rnd = noise(seed);
  const [f1, f2, f3] = [bandpass(), bandpass(), bandpass()];
  let phase = 0;
  add(out, at, length, (t) => {
    const p = t / length;
    const open = smooth(p / 0.38) * (1 - smooth((p - 0.55) / 0.45));
    const f0 = pitch * (lerp(560, 760, smooth(p / 0.35)) - 270 * smooth((p - 0.45) / 0.55)) * (1 + 0.012 * Math.sin(TAU * 7 * t));
    phase = (phase + f0 / RATE) % 1;
    const source = Math.sin(Math.PI * phase) ** 8 - 0.273 + rnd() * 0.03;
    const back = smooth((p - 0.5) / 0.5); // the "ow" pulls the second formant down
    const voice = 1.1 * f1(source, lerp(620, 1150, open), 3.5)
      + lerp(0.9, 1.1, open) * f2(source, lerp(2700, 1900, open) - 1000 * back, 5)
      + 0.35 * f3(source, 4100, 7) * (1 - back * 0.7);
    return voice * smooth(p / 0.1) * (1 - smooth((p - 0.7) / 0.3)) * gain * 3;
  });
}

function marimba(out, at, freq, gain, decay = 0.17) {
  tone(out, at, decay * 5, () => freq, (t) => gain * pluck(t, 0.002, decay));
  tone(out, at, 0.15, () => freq * 3.98, (t) => gain * 0.22 * pluck(t, 0.001, 0.03));
  splash(out, at, 0.02, Math.round(freq), () => 1800, 1.5, (t) => gain * 0.18 * pluck(t, 0.001, 0.004));
}

const sounds = {
  drop() {
    const out = buffer(0.18);
    splash(out, 0, 0.03, 11, () => 2600, 1.2, (t) => 0.3 * pluck(t, 0.001, 0.006));
    tone(out, 0, 0.12, (t) => glide(1150, 430, t / 0.055), (t) => pluck(t, 0.002, 0.03), 0.12);
    tone(out, 0.075, 0.1, (t) => glide(1000, 640, t / 0.05), (t) => 0.32 * pluck(t, 0.003, 0.02));
    return out;
  },
  dropBig() {
    const out = buffer(0.32);
    splash(out, 0, 0.16, 21, (t) => glide(1900, 700, t / 0.12), 1, (t) => 0.7 * pluck(t, 0.003, 0.03));
    tone(out, 0, 0.26, (t) => glide(620, 185, t / 0.11), (t) => pluck(t, 0.003, 0.06), 0.35);
    tone(out, 0.12, 0.13, (t) => glide(720, 420, t / 0.07), (t) => 0.35 * pluck(t, 0.004, 0.028));
    tone(out, 0.2, 0.1, (t) => glide(980, 650, t / 0.05), (t) => 0.2 * pluck(t, 0.003, 0.02));
    return out;
  },
  push() {
    const out = buffer(0.1);
    splash(out, 0, 0.1, 31, (t) => glide(700, 1700, t / 0.08), 2.2, (t) => 0.9 * smooth(t / 0.02) * (1 - smooth(t / 0.095)));
    tone(out, 0.012, 0.06, (t) => glide(420, 620, t / 0.05), (t) => 0.4 * pluck(t, 0.004, 0.016));
    return out;
  },
  fall() {
    const out = buffer(0.34);
    tone(out, 0, 0.2, (t) => glide(1250, 480, t / 0.19) * (1 + 0.012 * Math.sin(TAU * 24 * t)),
      (t) => 0.5 * smooth(t / 0.015) * (1 - 0.5 * smooth(t / 0.2)), 0.08);
    splash(out, 0.19, 0.07, 41, () => 2000, 1.2, (t) => 0.4 * pluck(t, 0.002, 0.013));
    tone(out, 0.19, 0.15, (t) => glide(900, 340, t / 0.06), (t) => pluck(t, 0.003, 0.034), 0.1);
    return out;
  },
  grow() {
    const out = buffer(0.62);
    // Bubbles chirp upwards here: things are getting bigger.
    [523.25, 659.25, 880].forEach((f, i) =>
      tone(out, i * 0.095, 0.15, (t) => glide(f * 0.8, f * 1.06, t / 0.07), (t) => (0.6 + i * 0.08) * pluck(t, 0.004, 0.038), 0.1));
    meow(out, 0.3, 0.32, { pitch: 1.12, gain: 1, seed: 51 });
    return out;
  },
  meow() {
    const out = buffer(0.46);
    meow(out, 0, 0.45, { seed: 61 });
    return out;
  },
  win() {
    const out = buffer(1.45);
    // Original phrase: a hop down, a skip, then a leap up to the meow.
    const melody = [[0, 783.99], [0.13, 659.25], [0.26, 880], [0.45, 783.99], [0.58, 987.77], [0.76, 1174.66]];
    for (const [at, f] of melody) marimba(out, at, f, 0.7);
    for (const [at, f] of [[0, 392], [0.26, 440], [0.45, 493.88], [0.76, 587.33]]) marimba(out, at, f, 0.32, 0.2);
    meow(out, 1.02, 0.42, { pitch: 1.05, gain: 0.9, seed: 71 });
    return out;
  },
  lose() {
    const out = buffer(0.82);
    marimba(out, 0, 587.33, 0.5, 0.12);
    marimba(out, 0.17, 493.88, 0.5, 0.12);
    tone(out, 0.34, 0.47, (t) => glide(440, 311, (t - 0.06) / 0.36) * (1 + 0.012 * Math.sin(TAU * 6 * t)),
      (t) => 0.55 * smooth(t / 0.012) * (1 - smooth(t / 0.46)), 0.15);
    return out;
  },
  tap() {
    const out = buffer(0.045);
    tone(out, 0, 0.045, (t) => glide(1500, 950, t / 0.015), (t) => pluck(t, 0.001, 0.008));
    return out;
  },

  // Tangga Lotong. `block` and `bridge` may repeat every 75 ms, so both die away quickly.
  block() {
    const out = buffer(0.15);
    // Low puff of crumb under a round, slightly springy body.
    splash(out, 0, 0.05, 81, () => 850, 1, (t) => 0.45 * pluck(t, 0.003, 0.009));
    tone(out, 0, 0.14, (t) => glide(780, 440, t / 0.04), (t) => pluck(t, 0.004, 0.024), 0.15);
    return out;
  },
  bridge() {
    const out = buffer(0.14);
    // Two feet: the second lands a touch lower and softer.
    for (const [at, f, gain, seed] of [[0, 1320, 1, 91], [0.05, 1130, 0.8, 92]]) {
      splash(out, at, 0.03, seed, () => 3600, 1.1, (t) => 0.55 * gain * pluck(t, 0.001, 0.004));
      tone(out, at, 0.08, (t) => glide(f * 1.12, f, t / 0.008), (t) => gain * pluck(t, 0.0015, 0.011));
      tone(out, at, 0.04, () => f * 2.63, (t) => 0.3 * gain * pluck(t, 0.001, 0.005));
    }
    return out;
  },
  bloom() {
    const out = buffer(0.56);
    // An open fifth, then one step up. A quiet lower octave keeps it warm.
    [440, 659.25, 739.99].forEach((f, i) => {
      const at = i * 0.085;
      const decay = 0.07 + i * 0.015;
      tone(out, at, 0.56 - at, () => f, (t) => (0.6 + i * 0.08) * pluck(t, 0.006, decay), 0.14);
      tone(out, at, 0.56 - at, () => f / 2, (t) => 0.16 * pluck(t, 0.008, decay));
      tone(out, at, 0.08, () => f * 3.01, (t) => 0.07 * pluck(t, 0.003, 0.018));
    });
    return out;
  },
  hop() {
    const out = buffer(0.24);
    // "hoo-up": dips, swoops up, and lets go just past the top.
    const pitch = (t) => 430 - 50 * smooth(t / 0.05) + 440 * smooth((t - 0.05) / 0.11) - 90 * smooth((t - 0.17) / 0.06);
    const shape = (t) => smooth(t / 0.018) * lerp(0.7, 1, smooth((t - 0.04) / 0.1)) * (1 - smooth((t - 0.15) / 0.08));
    tone(out, 0, 0.235, pitch, shape, 0.22);
    splash(out, 0, 0.235, 101, (t) => pitch(t) * 1.5, 2, (t) => 0.16 * shape(t));
    return out;
  },
  card() {
    const out = buffer(0.12);
    // The edge slides past the finger, then the card snaps flat.
    splash(out, 0, 0.055, 111, (t) => glide(1700, 4200, t / 0.05), 1.3, (t) => 0.5 * smooth(t / 0.03) * (1 - smooth((t - 0.035) / 0.02)));
    splash(out, 0.045, 0.07, 112, (t) => glide(3400, 1500, t / 0.03), 0.9, (t) => pluck(t, 0.0015, 0.009));
    tone(out, 0.045, 0.05, (t) => glide(700, 480, t / 0.02), (t) => 0.22 * pluck(t, 0.002, 0.01));
    return out;
  },
  goods() {
    const out = buffer(0.46);
    // Uneven times and unrelated pitches, so it reads as a tumble and not a tune.
    const items = [[0, 910, 0.75], [0.062, 640, 0.9], [0.104, 1130, 0.6], [0.171, 760, 1], [0.209, 1010, 0.55], [0.284, 570, 0.7]];
    items.forEach(([at, f, gain], i) => {
      splash(out, at, 0.04, 121 + i, () => 1700, 1.1, (t) => 0.4 * gain * pluck(t, 0.0015, 0.006));
      tone(out, at, 0.13, (t) => glide(f * 1.2, f, t / 0.02), (t) => gain * pluck(t, 0.002, 0.017), 0.1);
    });
    // Woven basket rustling underneath.
    splash(out, 0, 0.45, 131, () => 2300, 0.8, (t) => 0.13 * smooth(t / 0.04) * (1 - smooth((t - 0.2) / 0.24)));
    return out;
  },
};

function finish(samples) {
  // One-pole high-pass at 60 Hz: clears DC and rumble no phone speaker can play.
  const r = Math.exp((-TAU * 60) / RATE);
  let px = 0;
  let py = 0;
  const n = samples.length;
  for (let i = 0; i < n; i++) {
    const x = samples[i];
    py = x - px + r * py;
    px = x;
    samples[i] = py * smooth(i / RATE / 0.001) * smooth((n - 1 - i) / RATE / 0.008);
  }
  const peak = samples.reduce((m, x) => Math.max(m, Math.abs(x)), 0);
  if (!(peak > 0) || !Number.isFinite(peak)) throw new Error('silent or invalid signal');
  return samples.map((x) => (x / peak) * PEAK);
}

function wav(samples) {
  const bytes = samples.length * 2;
  const file = Buffer.alloc(44 + bytes);
  file.write('RIFF', 0);
  file.writeUInt32LE(36 + bytes, 4);
  file.write('WAVEfmt ', 8);
  file.writeUInt32LE(16, 16);
  file.writeUInt16LE(1, 20); // PCM
  file.writeUInt16LE(1, 22); // mono
  file.writeUInt32LE(RATE, 24);
  file.writeUInt32LE(RATE * 2, 28);
  file.writeUInt16LE(2, 32);
  file.writeUInt16LE(16, 34);
  file.write('data', 36);
  file.writeUInt32LE(bytes, 40);
  samples.forEach((x, i) => file.writeInt16LE(Math.round(x * 32767), 44 + i * 2));
  return file;
}

mkdirSync(OUT, { recursive: true });
for (const [name, make] of Object.entries(sounds)) {
  const samples = finish(make());
  writeFileSync(join(OUT, `${name}.wav`), wav(samples));
  console.log(`${name}.wav  ${Math.round((samples.length / RATE) * 1000)} ms`);
}
