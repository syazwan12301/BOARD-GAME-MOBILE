// Synthesises every sound of Gua Naga from scratch: struck stone and metal, plucked strings, breath, throats, a cave.
//   node scripts/make-naga-sounds.mjs [name ...]      writes assets/sounds/naga/*.m4a (needs ffmpeg for the AAC)
//   node scripts/make-naga-sounds.mjs --check [dir]   measures the finished files, and draws spectrograms into dir
// No samples and no dependencies. Noise is seeded, so the same script and the same ffmpeg always write the same files.
import { Buffer } from 'node:buffer';
import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const RATE = 44100, TAU = Math.PI * 2;
const SOUNDS = join(dirname(fileURLToPath(import.meta.url)), '..', 'assets', 'sounds'), OUT = join(SOUNDS, 'naga');
/** When the hit falls inside a file, in seconds. `TIMING` in fx/sound.ts says the same in milliseconds. */
const DIG = 0.12, LAND = 0.38;
/** Loops are whole AAC frames, so nothing has to be padded where they join. */
const LOOP = 1024 * 1723;

// ---- small tools
const clamp01 = (x) => Math.min(1, Math.max(0, x));
const smooth = (x) => { const t = clamp01(x); return t * t * (3 - 2 * t); };
const lerp = (a, b, t) => a + (b - a) * t;
const glide = (a, b, t) => a * (b / a) ** clamp01(t);
const pluck = (t, attack, decay) => (t < attack ? smooth(t / attack) : Math.exp(-(t - attack) / decay));
/** Rises over `a`, falls over `b`, over a whole length `d`. */
const swell = (t, d, a, b) => smooth(t / a) * smooth((d - t) / b);
const db = (x) => 20 * Math.log10(Math.max(x, 1e-9)), amp = (d) => 10 ** (d / 20);
const STEP = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
const note = (s) => 440 * 2 ** ((STEP[s[0]] + (s[1] === '#' ? 1 : 0) + 12 * Number(s.at(-1)) - 57) / 12);

/** mulberry32, 0..1 */
function dice(seed) {
  let s = seed >>> 0;
  return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const hiss = (seed) => { const r = dice(seed); return () => r() * 2 - 1; };
const between = (r, a, b) => a + (b - a) * r();

/** State-variable filter. Its pitch may move every sample. */
class Filter {
  a = 0; b = 0; f = -1; g = 0; lp = 0; bp = 0; hp = 0;
  run(x, f, q) {
    if (f !== this.f) { this.f = f; this.g = Math.tan(Math.PI * Math.min(f, RATE * 0.45) / RATE); }
    const g = this.g, k = 1 / q, v1 = (this.a + g * (x - this.b)) / (1 + g * (g + k)), v2 = this.b + g * v1;
    this.a = 2 * v1 - this.a; this.b = 2 * v2 - this.b;
    this.lp = v2; this.bp = v1 * k; this.hp = x - k * v1 - v2;
    return this;
  }
}

// ---- stereo tracks
const track = (seconds) => { const n = Math.round(seconds * RATE); return { l: new Float64Array(n), r: new Float64Array(n), n }; };
const loopTrack = () => ({ l: new Float64Array(LOOP), r: new Float64Array(LOOP), n: LOOP, loop: true });
/** Writes fn(t) into a track. Loops wrap around, so a tail that runs over the end is already there at the start. */
function add(tr, at, length, fn, gain = 1, pan = 0) {
  const start = Math.round(at * RATE), n = Math.round(length * RATE), a = (pan + 1) * Math.PI / 4, L = Math.cos(a) * gain * Math.SQRT2, R = Math.sin(a) * gain * Math.SQRT2;
  for (let i = 0; i < n; i++) {
    let j = start + i;
    if (tr.loop) j = ((j % tr.n) + tr.n) % tr.n; else if (j < 0) { fn(i / RATE); continue; } else if (j >= tr.n) break;
    const v = fn(i / RATE) * Math.min(1, i / 24) * smooth((n - 1 - i) / 300);
    tr.l[j] += v * L; tr.r[j] += v * R;
  }
}
const pour = (to, from, gain = 1) => { for (let i = 0; i < Math.min(to.n, from.n); i++) { to.l[i] += from.l[i] * gain; to.r[i] += from.r[i] * gain; } return to; };

// ---- the cave: a made-up echo, folded over the dry sound
function fft(re, im, back) {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) { let b = n >> 1; for (; j & b; b >>= 1) j ^= b; j ^= b; if (i < j) { [re[i], re[j]] = [re[j], re[i]]; [im[i], im[j]] = [im[j], im[i]]; } }
  for (let len = 2; len <= n; len <<= 1) {
    const h = len >> 1, w = (back ? TAU : -TAU) / len, c = new Float64Array(h), s = new Float64Array(h);
    for (let k = 0; k < h; k++) { c[k] = Math.cos(w * k); s[k] = Math.sin(w * k); }
    for (let i = 0; i < n; i += len) for (let k = 0; k < h; k++) {
      const p = i + k, q = p + h, xr = re[q] * c[k] - im[q] * s[k], xi = re[q] * s[k] + im[q] * c[k];
      re[q] = re[p] - xr; im[q] = im[p] - xi; re[p] += xr; im[p] += xi;
    }
  }
  if (back) for (let i = 0; i < n; i++) { re[i] /= n; im[i] /= n; }
}
function convolve(x, h) {
  let n = 1; while (n < x.length + h.length) n <<= 1;
  const a = new Float64Array(n), b = new Float64Array(n), c = new Float64Array(n), d = new Float64Array(n);
  a.set(x); c.set(h); fft(a, b); fft(c, d);
  for (let i = 0; i < n; i++) { const r = a[i] * c[i] - b[i] * d[i]; b[i] = a[i] * d[i] + b[i] * c[i]; a[i] = r; }
  fft(a, b, true);
  return a;
}
const rooms = new Map();
/** Walls close by first, then a tail that loses its high end sooner than its low end. */
function room(size) {
  if (rooms.has(size)) return rooms.get(size);
  const n = Math.round((size * 1.25 + 0.1) * RATE), out = [];
  for (const ear of [0, 1]) {
    const h = new Float64Array(n), w = hiss(900 + ear), r = dice(910 + ear), lo = new Filter(), hi = new Filter(), air = new Filter();
    for (let i = 0; i < n; i++) {
      const t = i / RATE - 0.014; w();
      const x = w(), low = lo.run(x, 320, 0.7).lp, high = hi.run(x, 2100, 0.7).hp, mid = x - low - high;
      if (t > 0) h[i] = air.run((low * 1.5 * Math.exp(-6.9 * t / size) + mid * Math.exp(-6.9 * t / (size * 0.72)) + high * 0.55 * Math.exp(-6.9 * t / (size * 0.33))) * smooth(t / 0.03), 6500, 0.7).lp;
    }
    for (let k = 0; k < 9; k++) { const at = Math.round((0.009 + 0.011 * k * between(r, 0.7, 1.3) * (0.7 + size * 0.3)) * RATE), g = (r() < 0.5 ? -1 : 1) * 5 * 0.8 ** k; for (let i = 0; i < 40; i++) h[at + i] += g * Math.exp(-i / 9) / 9; }
    let e = 0; for (const v of h) e += v * v;
    const s = 1 / Math.sqrt(e); for (let i = 0; i < n; i++) h[i] *= s;
    out.push(h);
  }
  rooms.set(size, out); return out;
}
/** The dry track plus its echo. */
function cave(tr, size, wet, dry = 1) {
  const h = room(size), out = { ...tr, l: new Float64Array(tr.n), r: new Float64Array(tr.n) };
  ['l', 'r'].forEach((side, ear) => {
    const y = convolve(tr[side], h[ear]);
    for (let i = 0; i < tr.n; i++) out[side][i] = tr[side][i] * dry;
    for (let i = 0; i < Math.min(y.length, tr.n + h[ear].length); i++) { if (i < tr.n) out[side][i] += y[i] * wet; else if (tr.loop) out[side][i % tr.n] += y[i] * wet; }
  });
  return out;
}

// ---- things that make a noise
/** A struck body: a handful of ringing modes [ratio, seconds, loudness] and the tick of the strike. */
function strike(tr, at, f, modes, gain, { pan = 0, tick = 0.3, tickAt = 3000, seed = 1, attack = 0.0012 } = {}) {
  const w = hiss(seed), n = new Filter(), long = Math.max(...modes.map((m) => m[1])) * 6;
  add(tr, at, Math.min(long, tr.n / RATE), (t) => {
    let s = 0;
    for (const [k, d, a] of modes) { const p = f * k; if (p < 17000 && t < d * 7) s += a * Math.sin(TAU * p * t) * Math.exp(-t / d); }
    return s * smooth(t / attack) + (t < 0.05 ? n.run(w(), tickAt, 0.9).bp * tick * Math.exp(-t / 0.004) : 0);
  }, gain, pan);
}
const STONE = [[1, 0.03, 1], [1.47, 0.022, 0.7], [2.09, 0.016, 0.55], [2.76, 0.012, 0.4], [3.9, 0.008, 0.3], [5.3, 0.005, 0.2]];
const POT = [[1, 0.42, 1], [1.52, 0.2, 0.42], [2.01, 0.3, 0.22], [3.46, 0.1, 0.2], [3.92, 0.06, 0.14], [5.8, 0.025, 0.08]]; // a small knobbed gong
const GONG = [[0.5, 1.6, 0.5], [1, 1.5, 1], [1.006, 1.4, 0.6], [1.49, 0.8, 0.4], [2.01, 0.9, 0.35], [2.63, 0.4, 0.25], [3.42, 0.25, 0.18], [4.6, 0.12, 0.1]];
const GLASS = [[1, 0.5, 1], [2.003, 0.3, 0.3], [2.76, 0.22, 0.32], [5.4, 0.09, 0.16], [8.93, 0.03, 0.07]];
const stone = (tr, at, f, gain, o = {}) => strike(tr, at, f, STONE.map(([k, d, a]) => [k * (1 + ((o.seed ?? 1) * k * 7.31 % 1 - 0.5) * 0.12), d * (o.long ?? 1), a]), gain, { tick: 0.7, tickAt: 2200, ...o });
/** Many small stones, thick at first and thinning out. */
function debris(tr, at, length, count, seed, gain, [lo, hi] = [500, 2600]) {
  const r = dice(seed);
  for (let i = 0; i < count; i++) { const p = r() ** 1.9; stone(tr, at + p * length, glide(lo, hi, r()), gain * between(r, 0.25, 1) * (1 - p * 0.75), { pan: between(r, -0.8, 0.8), seed: seed * 31 + i, long: between(r, 0.5, 1.3) }); }
}
/** Dry tearing: thousands of tiny snaps. */
function crackle(tr, at, length, seed, f, gain, rate = 900, pan = 0) {
  const r = dice(seed), n = new Filter(), m = new Filter();
  add(tr, at, length, (t) => { const go = (1 - t / length) ** 2, x = r() < rate * go / RATE ? between(r, -1, 1) * 9 : 0; return n.run(x, f, 1.4).bp + m.run(x, f * 0.37, 1.6).bp; }, gain, pan);
}
/** Earth moving. Driven a little, so a phone speaker still hears its overtones. */
function rumble(tr, at, length, seed, f, gain, shape, drive = 2.5) {
  for (const side of [-1, 1]) { const w = hiss(seed + side), a = new Filter(), b = new Filter(), wob = new Filter(); add(tr, at, length, (t) => { const x = w(); const low = a.run(x, f, 0.8).lp * 6; return Math.tanh(low * drive * (0.7 + 6 * Math.abs(wob.run(x, 9, 0.7).lp))) * shape(t) * 0.5 + b.run(x, f * 3.4, 0.8).bp * 0.16 * shape(t); }, gain, side * 0.7); }
}
/** A large drum: the skin drops in pitch, the shell answers. */
function drum(tr, at, f, gain, decay = 0.22, seed = 5) {
  let p = 0, q = 0; const w = hiss(seed), n = new Filter();
  add(tr, at, decay * 6, (t) => { const k = f * (1 + 0.9 * Math.exp(-t / 0.022)); p += TAU * k / RATE; q += TAU * k * 1.59 / RATE; return Math.tanh((Math.sin(p) * pluck(t, 0.002, decay) + 0.4 * Math.sin(q) * pluck(t, 0.002, decay * 0.45)) * 2.1) * 0.7 + n.run(w(), 900, 0.8).bp * 0.9 * pluck(t, 0.001, 0.016); }, gain);
}
/** Air pushed by something: `f` and `shape` say how it moves past. */
function air(tr, at, length, seed, f, q, shape, gain, pan = () => 0) {
  const w = hiss(seed), a = new Filter(), b = new Filter(), L = [], n = Math.round(length * RATE);
  for (let i = 0; i < n; i++) { const t = i / RATE, x = w(), k = f(t); L.push((a.run(x, k, q).bp + 0.35 * b.run(x, k * 2.3, q).bp) * shape(t)); }
  for (const side of [0, 1]) add(tr, at, length, (t) => { const p = (pan(t) + 1) * Math.PI / 4; return L[Math.min(n - 1, Math.round(t * RATE))] * (side ? Math.sin(p) : Math.cos(p)); }, gain * Math.SQRT1_2, side * 2 - 1);
}
/** One beat of leather wings: a soft clap of air, lower and slower for larger dragons. */
function flap(tr, at, big, seed, gain, pan = 0) {
  const d = lerp(0.13, 0.3, big);
  air(tr, at, d, seed, (t) => glide(lerp(900, 420, big), lerp(420, 150, big), t / d), 0.9, (t) => swell(t, d, d * 0.3, d * 0.6), gain * 2.2, () => pan);
  air(tr, at + d * 0.22, d * 0.5, seed + 1, () => lerp(2100, 1100, big), 0.8, (t) => pluck(t, 0.006, d * 0.12), gain * 0.55, () => pan);
}
/** A throat: puffs of air with a ragged beat, shaped by a mouth that opens and shuts. `tract` 1 is about a dog, 2 much larger. */
function voice(tr, at, length, { f0, tract, open, shape, rough = 0.3, breath = 0.2, width = 0.05, drive = 2, seed = 1, gain = 1, pan = 0 }) {
  const w = hiss(seed), r = dice(seed + 1), F = [0, 1, 2, 3].map(() => new Filter()), dc = new Filter(), body = new Filter();
  const shut = [330, 900, 2200, 3300], wide = [760, 1350, 2700, 3900], loud = [1, 0.75, 0.42, 0.22], q = [4, 5.5, 7, 7];
  let ph = 0, beat = 0, hit = 1, wander = 0;
  add(tr, at, length, (t) => {
    wander += (w() * 0.03 - wander) * 0.002;
    ph += f0(t) * (1 + wander * 8 * rough) / RATE;
    if (ph >= 1) { ph -= 1; beat++; hit = (beat % 2 ? 1 - rough * 0.75 : 1) * between(r, 1 - rough * 0.55, 1); }
    const puff = Math.exp(-(((ph - 0.5) / width) ** 2)) * hit, x = dc.run(puff + w() * breath * (0.35 + puff), 45, 0.7).hp, o = open(t);
    let s = body.run(x, 210 / tract, 1.2).bp * 0.5;
    for (let k = 0; k < 4; k++) s += F[k].run(x, lerp(shut[k], wide[k], o) / tract, q[k]).bp * loud[k] * (k > 1 ? 0.4 + 0.6 * o : 1);
    return Math.tanh(s * drive) * shape(t);
  }, gain, pan);
}

// ---- instruments
const pot = (tr, at, n, gain, pan = 0, long = 1) => strike(tr, at, typeof n === 'string' ? note(n) : n, POT.map(([k, d, a]) => [k, d * long, a]), gain, { pan, tick: 0.12, tickAt: 1800, seed: 77, attack: 0.002 });
const gong = (tr, at, n, gain, pan = 0, long = 1) => strike(tr, at, note(n), GONG.map(([k, d, a]) => [k, d * long, a]), gain, { pan, tick: 0.1, tickAt: 700, seed: 78, attack: 0.008 });
const glass = (tr, at, n, gain, pan = 0, long = 1) => strike(tr, at, typeof n === 'string' ? note(n) : n, GLASS.map(([k, d, a]) => [k, d * long, a]), gain, { pan, tick: 0.12, tickAt: 6000, seed: 79 });
/** A plucked string: a burst running round a loop that slowly dulls it. */
function string(tr, at, n, gain, pan = 0, { long = 1, bright = 0.5, seed = 3 } = {}) {
  const f = note(n), size = RATE / f - 0.5, len = Math.ceil(size) + 2, d = new Float64Array(len), w = hiss(seed + Math.round(f)), soft = new Filter();
  for (let i = 0; i < Math.floor(size); i++) d[i] = soft.run(w(), 1200 + 5200 * bright, 0.7).lp;
  const nip = Math.floor(size * 0.18), e = Float64Array.from(d); for (let i = 0; i < size; i++) d[i] -= e[(i + nip) % Math.floor(size)] * 0.7;
  const keep = 0.001 ** (1 / (f * 2.6 * long)), whole = Math.floor(size), part = size - whole; let k = whole, last = 0; const box = new Filter(), box2 = new Filter();
  add(tr, at, Math.min(2.6 * long, 5), (t) => {
    const a = d[(k - whole + len) % len], b = d[(k - whole - 1 + len) % len], x = a * (1 - part) + b * part, y = (x + last) * 0.5 * keep; last = x; d[k % len] = y; k++;
    return (x + box.run(x, 240, 1.5).bp * 0.6 + box2.run(x, 520, 2).bp * 0.4) * smooth(t / 0.001);
  }, gain * 1.6, pan);
}
/** A bamboo flute: mostly one tone, with the breath that makes it. */
function flute(tr, at, n, length, gain, pan = 0, from = null) {
  const f = note(n), g = from ? note(from) : f * 0.975, w = hiss(Math.round(f) + 11), a = new Filter(), b = new Filter(); let p = 0;
  add(tr, at, length, (t) => {
    const k = glide(g, f, t / 0.07) * (1 + 0.0065 * smooth((t - 0.22) / 0.3) * Math.sin(TAU * 5.1 * t)), e = swell(t, length, 0.06, Math.min(0.35, length * 0.5)); p += TAU * k / RATE;
    const x = w(); return (Math.sin(p) + 0.2 * e * Math.sin(2 * p) + 0.09 * e * Math.sin(3 * p) + a.run(x, k, 7).bp * 0.5 + b.run(x, 3100, 0.8).bp * 0.05) * e;
  }, gain, pan);
}
/** Many quiet throats far away, singing "oh". Slow in, slow out. */
function choir(tr, at, n, length, gain, { rise = 0.5, fall = 0.8, top = 2600, voices = 4, seed = 1 } = {}) {
  const f = note(n), r = dice(seed + Math.round(f)), vowel = (h) => 1 / (1 + ((h - 420) / 260) ** 2) + 0.5 / (1 + ((h - 820) / 260) ** 2) + 0.1 / (1 + ((h - 2500) / 500) ** 2) + 0.05;
  for (let v = 0; v < voices; v++) {
    const off = 2 ** (between(r, -9, 9) / 1200), rate = between(r, 3.6, 5.4), turn = r() * TAU, H = []; for (let h = 1; h * f < top && h < 24; h++) H.push([h, vowel(h * f) / h ** 0.6, r() * TAU]);
    let p = 0;
    add(tr, at, length, (t) => { p += TAU * f * off * (1 + 0.003 * Math.sin(TAU * rate * t + turn)) / RATE; let s = 0; for (const [h, a, o] of H) s += a * Math.sin(p * h + o); return s * swell(t, length, rise, fall); }, gain / voices, voices > 1 ? lerp(-0.8, 0.8, v / (voices - 1)) : 0);
  }
}
/** A low horn that brightens as it is blown harder. */
function horn(tr, at, n, length, gain, pan = 0, rise = 0.06) {
  const f = note(n); for (const off of [0.9975, 1.0025]) { let p = 0; add(tr, at, length, (t) => { const e = swell(t, length, rise, length * 0.55), k = 0.85 - 0.55 * e; p += TAU * f * off / RATE; let s = 0; for (let h = 1; h < 15 && h * f < 6000; h++) s += Math.exp(-(h - 1) * k * 0.62) * Math.sin(p * h); return s * e; }, gain * 0.5, pan + (off > 1 ? 0.3 : -0.3)); }
}
/** A drop into still water: the bubble rings and rises. */
const drip = (tr, at, f, gain, pan) => { let p = 0; add(tr, at, 0.16, (t) => { p += TAU * f * (1 + 0.55 * smooth(t / 0.06)) / RATE; return Math.sin(p) * pluck(t, 0.002, 0.028); }, gain, pan); };

// ---- the moments. Each is [seconds, loudness, make]
const all = {};
const make = (name, seconds, loud, fn) => { all[name] = { seconds, loud, fn }; };

[[1, 61, 150], [2, 131, 128]].forEach(([v, seed, low]) => make(`dig${v}`, 1.35, -15, (s) => {
  const tr = track(s);
  // Strain, the break, the slab going over, and small stones finding their place.
  crackle(tr, 0.01, 0.13, seed, 1500, 0.5, 500, -0.2);
  rumble(tr, 0, 0.9, seed + 1, low, 0.5, (t) => (t < DIG ? 0.25 * smooth(t / DIG) : pluck(t - DIG, 0.004, 0.17)));
  crackle(tr, DIG, 0.24, seed + 2, 2300, 1.1, 2600, 0.1);
  drum(tr, DIG, low * 0.62, 0.75, 0.13, seed);
  stone(tr, DIG, 310 * (low / 140), 1.1, { seed, long: 2.2 }); stone(tr, DIG + 0.006, 520, 0.7, { seed: seed + 5, long: 1.6, pan: 0.3 });
  stone(tr, DIG + (v === 1 ? 0.21 : 0.17), 260, 0.75, { seed: seed + 6, long: 2, pan: -0.35 }); stone(tr, DIG + (v === 1 ? 0.33 : 0.36), 340, 0.42, { seed: seed + 7, long: 1.6, pan: 0.4 });
  debris(tr, DIG + 0.02, 0.8, 42, seed + 3, 0.42);
  return cave(tr, 1.3, 0.32);
}));

const landing = (name, seconds, loud, big, seed, call) => make(name, seconds, loud, (s) => {
  const tr = track(s), hit = lerp(0.35, 1, big);
  // Down past the ear, one hard beat of the wings to stop, then the weight.
  air(tr, 0, LAND + 0.05, seed, (t) => glide(lerp(1500, 520, big), lerp(520, 170, big), t / LAND), 1.1, (t) => smooth(t / LAND) ** 1.6 * (1 - smooth((t - LAND) / 0.04)), lerp(0.7, 1.2, big), (t) => lerp(seed % 2 ? 0.7 : -0.7, 0, t / LAND));
  if (big > 0.4) flap(tr, 0.03, big, seed + 2, 0.5 * hit, -0.2);
  flap(tr, LAND - lerp(0.1, 0.17, big), big, seed + 4, 0.95 * hit, 0.15);
  drum(tr, LAND, lerp(150, 62, big), lerp(0.45, 0.8, big), lerp(0.05, 0.2, big), seed);
  stone(tr, LAND, lerp(620, 210, big), lerp(0.5, 1, big), { seed, long: lerp(1, 2.4, big) }); stone(tr, LAND + 0.004, lerp(900, 470, big), lerp(0.2, 1, big), { seed: seed + 9, long: lerp(1, 2.6, big), pan: 0.25 });
  if (big > 0.8) { rumble(tr, LAND, 1.1, seed + 6, 120, 0.55, (t) => pluck(t, 0.01, 0.26)); drum(tr, LAND + 0.13, 74, 0.5, 0.13, seed + 1); }
  debris(tr, LAND + 0.03, lerp(0.25, 0.7, big), Math.round(lerp(6, 30, big)), seed + 7, lerp(0.13, 0.34, big));
  call(tr, LAND + lerp(0.1, 0.3, big), seed + 20);
  return cave(tr, lerp(1, 2, big), lerp(0.24, 0.42, big));
});
// Small ones chirp, middling ones growl like something rolling over, large ones you feel first.
landing('landSmall1', 1.05, -17, 0.05, 201, (tr, at, seed) => {
  voice(tr, at, 0.13, { f0: (t) => glide(620, 1150, t / 0.09), tract: 0.62, open: (t) => smooth(t / 0.07), shape: (t) => swell(t, 0.13, 0.015, 0.06), rough: 0.05, breath: 0.12, width: 0.16, seed, gain: 0.5 });
  voice(tr, at + 0.17, 0.24, { f0: (t) => (980 + 330 * Math.sin(Math.PI * clamp01(t / 0.24))) * (1 + 0.045 * Math.sin(TAU * 27 * t)), tract: 0.62, open: (t) => 0.4 + 0.6 * Math.sin(Math.PI * clamp01(t / 0.24)), shape: (t) => swell(t, 0.24, 0.02, 0.13), rough: 0.05, breath: 0.12, width: 0.16, seed: seed + 1, gain: 0.6 });
});
landing('landSmall2', 1.05, -17, 0.05, 212, (tr, at, seed) => {
  voice(tr, at, 0.34, { f0: (t) => (t < 0.16 ? glide(880, 640, t / 0.16) : glide(640, 1020, (t - 0.16) / 0.13)) * (1 + 0.03 * Math.sin(TAU * 33 * t)), tract: 0.68, open: (t) => (t < 0.16 ? 0.8 - 0.5 * smooth(t / 0.16) : smooth((t - 0.15) / 0.12)), shape: (t) => swell(t, 0.34, 0.02, 0.1) * (1 - 0.6 * Math.exp(-(((t - 0.165) / 0.02) ** 2))), rough: 0.06, breath: 0.16, width: 0.15, seed, gain: 0.6 });
});
landing('landMedium1', 1.45, -15.5, 0.5, 301, (tr, at, seed) => {
  voice(tr, at, 0.6, { f0: (t) => lerp(118, 158, Math.sin(Math.PI * clamp01(t / 0.5))) * (1 + 0.07 * Math.sin(TAU * 23 * t)), tract: 1.12, open: (t) => 0.15 + 0.75 * Math.sin(Math.PI * clamp01(t / 0.55)), shape: (t) => swell(t, 0.6, 0.05, 0.3), rough: 0.5, breath: 0.3, width: 0.06, drive: 3.6, seed, gain: 0.85 });
});
landing('landMedium2', 1.45, -15.5, 0.5, 316, (tr, at, seed) => {
  // A rolled "brr", then the question at the end.
  voice(tr, at, 0.55, { f0: (t) => 132 + 95 * smooth((t - 0.28) / 0.2), tract: 1.05, open: (t) => 0.1 + 0.8 * smooth((t - 0.22) / 0.15), shape: (t) => swell(t, 0.55, 0.04, 0.16) * (1 - 0.65 * (1 - smooth((t - 0.26) / 0.08)) * (0.5 + 0.5 * Math.sin(TAU * 25 * t))), rough: 0.35, breath: 0.25, width: 0.07, drive: 3.4, seed, gain: 0.85 });
});
landing('landLarge1', 2.5, -13, 1, 401, (tr, at, seed) => {
  voice(tr, at, 1.35, { f0: (t) => 46 + 30 * Math.sin(Math.PI * clamp01(t / 1.1) ** 0.8), tract: 1.75, open: (t) => 0.1 + 0.9 * Math.sin(Math.PI * clamp01(t / 1.2)), shape: (t) => swell(t, 1.35, 0.14, 0.8), rough: 0.62, breath: 0.42, width: 0.035, drive: 6.5, seed, gain: 0.85 });
  voice(tr, at + 0.03, 1.2, { f0: (t) => 94 + 58 * Math.sin(Math.PI * clamp01(t / 1)), tract: 1.45, open: (t) => 0.2 + 0.8 * Math.sin(Math.PI * clamp01(t / 1.1)), shape: (t) => swell(t, 1.2, 0.2, 0.7), rough: 0.7, breath: 0.5, width: 0.05, drive: 6, seed: seed + 3, gain: 0.5, pan: 0.25 });
});
landing('landLarge2', 2.5, -13, 1, 418, (tr, at, seed) => {
  // Two breaths: a warning, then the answer.
  voice(tr, at, 0.42, { f0: () => 58, tract: 1.8, open: () => 0.15, shape: (t) => swell(t, 0.42, 0.06, 0.2), rough: 0.6, breath: 0.4, width: 0.035, drive: 6, seed, gain: 0.65 });
  voice(tr, at + 0.4, 1.1, { f0: (t) => glide(86, 47, t / 1), tract: 1.65, open: (t) => 1 - 0.8 * smooth(t / 0.9), shape: (t) => swell(t, 1.1, 0.05, 0.75), rough: 0.66, breath: 0.48, width: 0.035, drive: 6.5, seed: seed + 2, gain: 0.9 });
});

// Gains. Whatever rings, rings on D, so the ladder in fx/sound.ts can walk it up in tune.
[1, 2, 3].forEach((v) => make(`egg${v}`, 0.6, -19, (s) => {
  const tr = track(s), f = note('D5');
  strike(tr, 0, f * [1, 1, 1.004][v - 1], [[1, 0.055, 1], [2.3, 0.02, 0.3], [3.7, 0.01, 0.2]], 0.9, { tick: 0.35, tickAt: 1500 + v * 250, seed: 500 + v });
  strike(tr, [0.085, 0.07, 0.1][v - 1], f * 1.5, [[1, 0.035, 0.5], [2.4, 0.015, 0.2]], 0.55, { tick: 0.2, tickAt: 1900, seed: 510 + v, pan: v - 2 });
  glass(tr, 0.05, v === 2 ? 'A6' : 'D6', 0.13, 0.3, 0.7); air(tr, 0.02, 0.3, 520 + v, () => 3400, 0.8, (t) => pluck(t, 0.03, 0.06), 0.12);
  return cave(tr, 1, 0.22);
}));
[1, 2, 3].forEach((v) => make(`coin${v}`, 0.6, -19, (s) => {
  const tr = track(s), f = note('D6'), ring = [[1, 0.16, 0.7], [1.004, 0.13, 0.4], [1.5, 0.1, 0.5], [2.74, 0.12, 0.5], [3.61, 0.06, 0.3], [5.2, 0.035, 0.22]];
  // A hammered disc: struck, then the second face kisses it.
  strike(tr, 0, f, ring, 0.6, { tick: 0.4, tickAt: 5200, seed: 540 + v, pan: -0.15 });
  strike(tr, [0.052, 0.066, 0.045][v - 1], f * [1.5, 1.335, 2][v - 1], ring.map(([k, d, a]) => [k, d * 0.6, a]), 0.4, { tick: 0.4, tickAt: 6000, seed: 550 + v, pan: 0.25 });
  if (v === 3) strike(tr, 0.1, f * 1.5, ring.map(([k, d, a]) => [k, d * 0.4, a]), 0.2, { tick: 0.3, tickAt: 6000, seed: 561, pan: 0.4 });
  stone(tr, 0, 700, 0.18, { seed: 565 + v });
  return cave(tr, 1, 0.16);
}));
[1, 2].forEach((v) => make(`meat${v}`, 0.45, -19, (s) => {
  const tr = track(s); let p = 0;
  // Soft and heavy, dropped on a board.
  air(tr, 0, 0.12, 570 + v, (t) => glide(900, 300, t / 0.1), 0.9, (t) => pluck(t, 0.004, 0.028), 1.6);
  add(tr, 0, 0.25, (t) => { p += TAU * glide(260, 146.8, t / 0.05) / RATE; return Math.tanh(Math.sin(p) * 2) * pluck(t, 0.003, 0.05); }, 0.7);
  strike(tr, 0.012, 293.7, [[1, 0.05, 0.7], [2, 0.05, 0.8], [2.7, 0.035, 0.7], [4.4, 0.016, 0.4]], 0.9, { tick: 0.3, tickAt: 1100, seed: 575 + v });
  crackle(tr, 0.03 + v * 0.02, 0.09, 580 + v, 1300, 0.22, 700, 0.2);
  return cave(tr, 0.8, 0.14);
}));
[1, 2].forEach((v) => make(`gold${v}`, 0.85, -18, (s) => {
  const tr = track(s), r = dice(600 + v);
  // A nugget rolling in a dish: heavy knock, then a shimmer that settles on D.
  stone(tr, 0, 430, 0.5, { seed: 600 + v, long: 1.5 });
  pot(tr, 0, 'D5', 0.6, 0, 0.8); pot(tr, 0.004, 'D6', 0.25, 0.2, 0.6);
  for (let i = 0; i < 11; i++) { const at = 0.05 + 0.42 * (1 - (1 - i / 11) ** 1.5); strike(tr, at, note(['D7', 'A6', 'E7', 'F#7'][Math.floor(r() * 4)]), [[1, 0.05, 1], [1.41, 0.03, 0.5], [2.3, 0.014, 0.3]], 0.13 * (1 - i / 14), { tick: 0.4, tickAt: 6000, seed: 610 + i, pan: between(r, -0.7, 0.7) }); }
  return cave(tr, 1.2, 0.22);
}));
[1, 2].forEach((v) => make(`crystal${v}`, 1.1, -19, (s) => {
  const tr = track(s), row = v === 1 ? ['D6', 'A6', 'E7'] : ['A5', 'D6', 'A6'];
  row.forEach((n, i) => glass(tr, i * 0.038, n, [0.55, 0.42, 0.26][i], (i - 1) * 0.6, 0.75));
  crackle(tr, 0, 0.05, 620 + v, 6200, 0.16, 1500); air(tr, 0.03, 0.5, 625 + v, (t) => glide(5200, 8200, t / 0.4), 3, (t) => swell(t, 0.5, 0.05, 0.4), 0.1);
  return cave(tr, 1.7, 0.36);
}));
[1, 2].forEach((v) => make(`milk${v}`, 0.6, -19, (s) => {
  const tr = track(s), r = dice(640 + v); let p = 0;
  // Poured into a jug: bubbles whose pitch climbs as it fills.
  for (let i = 0; i < 9; i++) { const f = glide(294, 587, i / 8) * between(r, 0.93, 1.07); p = 0; let q = 0; add(tr, i * 0.034 * between(r, 0.8, 1.2), 0.12, (t) => { q += TAU * f * (1 + 0.5 * smooth(t / 0.05)) / RATE; return Math.sin(q) * pluck(t, 0.004, 0.022); }, 0.5 * between(r, 0.5, 1), between(r, -0.4, 0.4)); }
  air(tr, 0, 0.36, 650 + v, (t) => glide(700, 1500, t / 0.3), 1.5, (t) => swell(t, 0.36, 0.05, 0.2), 0.32);
  strike(tr, 0.31, note(v === 1 ? 'D5' : 'D5') , [[1, 0.09, 1], [2.6, 0.03, 0.2]], 0.4 + p, { tick: 0.1, tickAt: 1500, seed: 655 + v, attack: 0.004 });
  return cave(tr, 0.9, 0.18);
}));
[1, 2].forEach((v) => make(`tuck${v}`, 0.42, -21, (s) => {
  const tr = track(s);
  // Card under card: a long slide and a soft stop.
  air(tr, 0, 0.17, 660 + v, (t) => glide(1500, v === 1 ? 3600 : 3000, t / 0.15), 1.2, (t) => swell(t, 0.17, 0.09, 0.05), 0.8, (t) => lerp(-0.5, 0.2, t / 0.17));
  air(tr, 0.15, 0.07, 665 + v, () => 900, 0.8, (t) => pluck(t, 0.002, 0.014), 1.1); strike(tr, 0.152, 293.7, [[1, 0.035, 1], [2.2, 0.018, 0.4]], 0.4, { tick: 0.2, tickAt: 1200, seed: 670 + v });
  return cave(tr, 0.8, 0.12);
}));
make('grown', 1.7, -16.5, (s) => {
  const tr = track(s);
  // The third bite: a stretch, the voice drops from chirp to dragon, and three notes open up.
  air(tr, 0, 0.4, 680, (t) => glide(350, 1500, t / 0.35), 1.2, (t) => smooth(t / 0.33) ** 2 * (1 - smooth((t - 0.34) / 0.05)), 0.6);
  voice(tr, 0.02, 0.62, { f0: (t) => glide(820, 215, t / 0.45), tract: 0.8, open: (t) => 0.2 + 0.8 * Math.sin(Math.PI * clamp01(t / 0.6)), shape: (t) => swell(t, 0.62, 0.03, 0.25), rough: 0.25, breath: 0.2, width: 0.1, drive: 2.2, seed: 681, gain: 0.42 });
  ['D4', 'A4', 'D5', 'F#5'].forEach((n, i) => { string(tr, 0.36 + i * 0.075, n, 0.5, (i - 1.5) * 0.4, { long: 0.7 }); pot(tr, 0.36 + i * 0.075, n, 0.26, (1.5 - i) * 0.4); });
  choir(tr, 0.34, 'D4', 1.1, 0.3, { rise: 0.15 }); flap(tr, 0.38, 0.3, 690, 0.4);
  return cave(tr, 1.6, 0.34);
});

[1, 2, 3].forEach((v) => make(`step${v}`, 0.3, -23, (s) => { const tr = track(s); footstep(tr, 0, v, 1); return cave(tr, 1, 0.2); }));
/** A small boot on rock: heel, grit, toe. */
function footstep(tr, at, v, gain, pan = 0) {
  stone(tr, at, [330, 295, 360][v - 1], gain * 0.8, { seed: 700 + v, long: 0.8, tick: 0.5, tickAt: 1500, pan });
  crackle(tr, at + 0.012, 0.07, 710 + v, 2600, gain * 0.3, 1500, pan); stone(tr, at + [0.062, 0.07, 0.056][v - 1], [520, 470, 560][v - 1], gain * 0.35, { seed: 720 + v, long: 0.5, pan });
}
make('walk', 1.05, -21, (s) => { const tr = track(s); [0, 0.21, 0.41, 0.63].forEach((at, i) => footstep(tr, at, i % 3 + 1, 1 - i * 0.12, lerp(-0.45, 0.45, i / 3))); return cave(tr, 1.2, 0.24); });
[['guild1', ['D5', 'A5']], ['guild2', ['A4', 'D5']]].forEach(([name, [a, b]]) => make(name, 1.15, -18, (s) => { const tr = track(s); pot(tr, 0, a, 0.7, -0.25, 1.1); pot(tr, 0.12, b, 0.75, 0.25, 1.3); gong(tr, 0.12, 'D3', 0.16, 0, 0.35); return cave(tr, 1.6, 0.3); }));
make('seal', 0.95, -16.5, (s) => {
  const tr = track(s);
  // A stamp comes down into warm wax, and the hall takes note.
  air(tr, 0, 0.07, 740, (t) => glide(600, 1400, t / 0.06), 1, (t) => smooth(t / 0.05) * (1 - smooth((t - 0.05) / 0.02)), 0.4);
  drum(tr, 0.06, 105, 0.5, 0.07, 741); stone(tr, 0.06, 240, 0.8, { seed: 742, long: 1.6 }); stone(tr, 0.063, 560, 0.7, { seed: 745, long: 1.8 }); strike(tr, 0.062, 440, [[1, 0.05, 1], [2.1, 0.03, 0.5], [3.7, 0.012, 0.3]], 0.4, { tick: 0.4, tickAt: 1700, seed: 743 });
  crackle(tr, 0.09, 0.14, 744, 1000, 0.3, 900); pot(tr, 0.13, 'D5', 0.28, 0.2); pot(tr, 0.13, 'A5', 0.16, -0.2);
  return cave(tr, 1.4, 0.26);
});
make('pass', 1.1, -21, (s) => {
  const tr = track(s);
  // Pack down, a breath out, one low string.
  air(tr, 0, 0.5, 750, (t) => glide(1100, 380, t / 0.45), 1, (t) => swell(t, 0.5, 0.1, 0.35), 0.5); stone(tr, 0.05, 280, 0.35, { seed: 751 });
  string(tr, 0.12, 'A3', 0.55, -0.2, { long: 0.5, bright: 0.25 }); string(tr, 0.3, 'D3', 0.6, 0.2, { long: 0.6, bright: 0.2 });
  return cave(tr, 1.4, 0.28);
});
make('goal', 1.5, -16, (s) => {
  const tr = track(s);
  [['D5', 0], ['E5', 0.1], ['A5', 0.2], ['D6', 0.34]].forEach(([n, at], i) => { pot(tr, at, n, 0.55 + i * 0.06, (i - 1.5) * 0.4, 1.1); string(tr, at, n.replace(/\d/, (d) => d - 1), 0.4, (1.5 - i) * 0.4, { long: 0.6 }); });
  gong(tr, 0.34, 'D3', 0.35, 0, 0.55); choir(tr, 0.3, 'A4', 1.05, 0.22, { rise: 0.12 }); choir(tr, 0.3, 'F#4', 1.05, 0.2, { rise: 0.12 }); drum(tr, 0.34, 80, 0.35, 0.12);
  return cave(tr, 1.7, 0.3);
});

// The hours. One small tune seen in four lights: it climbs, stands, comes down, and sleeps.
make('round1', 3, -18, (s) => {
  const tr = track(s);
  choir(tr, 0, 'D4', 2.7, 0.22, { rise: 1.1, fall: 1.2 }); choir(tr, 0.4, 'A4', 2.4, 0.18, { rise: 1, fall: 1.2 });
  flute(tr, 0.1, 'A4', 0.42, 0.34, -0.2); flute(tr, 0.5, 'B4', 0.22, 0.32, -0.2, 'A4'); flute(tr, 0.72, 'D5', 0.5, 0.36, -0.2, 'B4'); flute(tr, 1.22, 'F#5', 1.3, 0.34, -0.2, 'D5');
  [['D3', 0.1], ['A3', 0.42], ['D4', 0.74], ['E4', 1.22], ['A4', 1.4]].forEach(([n, at], i) => string(tr, at, n, 0.34, 0.15 * i, { bright: 0.35 }));
  [0.95, 1.05, 1.62, 1.7, 1.8].forEach((at, i) => bird(tr, at, 3300 + 240 * (i % 3), 0.05, 0.7));
  return cave(tr, 2.2, 0.42);
});
make('round2', 2.7, -16, (s) => {
  const tr = track(s);
  drum(tr, 0, 88, 0.55, 0.18); gong(tr, 0, 'D3', 0.4);
  [['A4', 0], ['D5', 0.16], ['E5', 0.32], ['F#5', 0.48], ['A5', 0.8]].forEach(([n, at], i) => { pot(tr, at, n, 0.5, (i - 2) * 0.25); string(tr, at, n, 0.42, (2 - i) * 0.25, { bright: 0.7 }); });
  ['D3', 'A3', 'F#4'].forEach((n, i) => horn(tr, 0.78, n, 1.6, 0.13, (i - 1) * 0.5, 0.12)); drum(tr, 0.8, 88, 0.5, 0.2); choir(tr, 0.7, 'D4', 1.8, 0.28, { rise: 0.25, fall: 1.1 });
  return cave(tr, 1.9, 0.32);
});
make('round3', 3, -17.5, (s) => {
  const tr = track(s);
  gong(tr, 0, 'B3', 0.24, 0, 0.8); gong(tr, 0, 'B2', 0.13, 0, 1); choir(tr, 0, 'B3', 2.8, 0.26, { rise: 0.7, fall: 1.4 }); choir(tr, 0.2, 'F#4', 2.6, 0.2, { rise: 0.8, fall: 1.4 });
  [['F#5', 0.06, 0.5], ['E5', 0.56, 0.26], ['D5', 0.82, 0.3], ['B4', 1.14, 1.3]].forEach(([n, at, d], i, a) => flute(tr, at, n, d, 0.46, 0.2, i ? a[i - 1][0] : null));
  [['F#4', 0.06], ['B4', 0.3], ['D5', 0.82], ['F#4', 1.14], ['B4', 1.5]].forEach(([n, at], i) => string(tr, at, n, 0.36, -0.12 * i, { bright: 0.35 }));
  return cave(tr, 2.3, 0.42);
});
make('round4', 3.2, -18, (s) => {
  const tr = track(s);
  gong(tr, 0, 'D3', 0.3, 0, 1.2); gong(tr, 0.02, 'A3', 0.2, 0.2, 1); gong(tr, 0, 'D2', 0.16, 0, 1); drum(tr, 0, 60, 0.2, 0.2);
  choir(tr, 0.1, 'B3', 2.9, 0.24, { rise: 0.9, fall: 1.6 }); choir(tr, 0.3, 'D4', 2.7, 0.2, { rise: 0.9, fall: 1.6 });
  [['F#5', 0.35], ['B5', 0.95], ['A5', 1.15], ['E5', 1.75]].forEach(([n, at], i) => glass(tr, at, n, 0.42, i % 2 ? 0.5 : -0.5, 1)); string(tr, 0.35, 'B3', 0.32, 0, { bright: 0.2 }); string(tr, 1.75, 'E3', 0.3, 0, { bright: 0.2 });
  return cave(tr, 2.6, 0.5);
});
make('sting', 1.9, -14.5, (s) => {
  const tr = track(s);
  // Laid under a large landing: horns on an open fifth, one bright note above, and gone.
  drum(tr, 0, 66, 0.6, 0.24, 760); drum(tr, 0.16, 66, 0.45, 0.16, 761); gong(tr, 0, 'D3', 0.3, 0, 0.9); gong(tr, 0, 'D2', 0.2, 0, 0.9);
  horn(tr, 0.01, 'D3', 1.3, 0.3, -0.4); horn(tr, 0.01, 'A3', 1.3, 0.24, 0.4); horn(tr, 0.16, 'D4', 1.3, 0.24, 0, 0.09); horn(tr, 0.32, 'E4', 1.2, 0.18, 0.3, 0.1);
  choir(tr, 0.02, 'D4', 1.7, 0.4, { rise: 0.18, fall: 1 }); choir(tr, 0.1, 'A4', 1.6, 0.26, { rise: 0.2, fall: 1 });
  return cave(tr, 2.2, 0.36);
});
make('won', 4.2, -14, (s) => {
  const tr = track(s), tune = [['D5', 0], ['E5', 0.18], ['A5', 0.36], ['F#5', 0.72], ['A5', 0.9], ['B5', 1.08], ['D6', 1.44]];
  tune.forEach(([n, at], i) => { pot(tr, at, n, 0.46, (i % 3 - 1) * 0.4, 1.2); string(tr, at, n.replace(/\d/, (d) => d - 1), 0.5, (1 - i % 3) * 0.4, { bright: 0.7 }); });
  [[0, 'D3', 'A3'], [0.72, 'B2', 'F#3'], [1.08, 'G2', 'D3']].forEach(([at, a, b]) => { horn(tr, at, a, 0.75, 0.17, -0.4); horn(tr, at, b, 0.75, 0.14, 0.4); drum(tr, at, 80, 0.6, 0.16); });
  // The last chord holds, and the hill joins in.
  ['D3', 'A3', 'D4', 'F#4'].forEach((n, i) => horn(tr, 1.44, n, 2, 0.17, (i - 1.5) * 0.4, 0.05)); ['D4', 'F#4', 'A4', 'D5'].forEach((n) => choir(tr, 1.4, n, 2.6, 0.24, { rise: 0.14, fall: 1.7 }));
  drum(tr, 1.44, 62, 1, 0.28); drum(tr, 1.8, 80, 0.4, 0.14); drum(tr, 1.98, 80, 0.5, 0.14); drum(tr, 2.16, 62, 0.8, 0.26); gong(tr, 1.44, 'D3', 0.5, 0, 1.2);
  ['A6', 'D7', 'E7', 'A7'].forEach((n, i) => glass(tr, 1.5 + i * 0.09, n, 0.11, (i - 1.5) * 0.5));
  voice(tr, 1.95, 0.42, { f0: (t) => (900 + 300 * Math.sin(Math.PI * clamp01(t / 0.4))) * (1 + 0.04 * Math.sin(TAU * 27 * t)), tract: 0.62, open: (t) => Math.sin(Math.PI * clamp01(t / 0.42)), shape: (t) => swell(t, 0.42, 0.03, 0.2), rough: 0.05, breath: 0.1, width: 0.16, seed: 771, gain: 0.3, pan: 0.5 });
  return cave(tr, 2, 0.3);
});
make('lost', 3, -18, (s) => {
  const tr = track(s);
  // Not a scolding: the fire burns low, and the last note still looks up.
  [['A4', 0], ['F#4', 0.26], ['E4', 0.52], ['B3', 0.92]].forEach(([n, at], i) => string(tr, at, n, 0.55, (i % 2 ? 0.3 : -0.3), { bright: 0.3 })); string(tr, 0.92, 'G3', 0.4, 0, { bright: 0.2 }); string(tr, 1.35, 'D4', 0.36, 0.2, { bright: 0.25 }); string(tr, 1.35, 'A3', 0.3, -0.2, { bright: 0.2 });
  choir(tr, 0.7, 'G3', 1.9, 0.24, { rise: 0.6, fall: 1.1 }); choir(tr, 0.9, 'D4', 1.8, 0.2, { rise: 0.6, fall: 1.1 }); flute(tr, 1.35, 'A4', 1.1, 0.2, 0.2, 'G4');
  return cave(tr, 2.1, 0.4);
});
[1, 2].forEach((v) => make(`draw${v}`, 0.28, -22, (s) => {
  const tr = track(s);
  air(tr, 0, 0.09, 780 + v, (t) => glide(1500, 4600 - v * 500, t / 0.08), 1.1, (t) => swell(t, 0.09, 0.05, 0.025), 0.9, (t) => lerp(0.4, -0.2, t / 0.09)); air(tr, 0.075, 0.06, 785 + v, (t) => glide(3200, 1600, t / 0.03), 0.9, (t) => pluck(t, 0.0015, 0.008), 1.2);
  return cave(tr, 0.8, 0.1);
}));
[1, 2].forEach((v) => make(`play${v}`, 0.42, -19, (s) => {
  const tr = track(s);
  // Thick card laid down with a palm.
  air(tr, 0, 0.08, 790 + v, (t) => glide(900, 2300, t / 0.07), 1, (t) => swell(t, 0.08, 0.05, 0.02), 0.6); air(tr, 0.07, 0.09, 795 + v, (t) => glide(2100, 700, t / 0.04), 0.8, (t) => pluck(t, 0.0015, 0.014), 1.6);
  drum(tr, 0.07, 165 + v * 12, 0.35, 0.035, 797); stone(tr, 0.07, 400 + v * 30, 0.3, { seed: 798 + v }); return cave(tr, 0.9, 0.16);
}));
[1, 2].forEach((v) => make(`key${v}`, 0.12, -27, (s) => { const tr = track(s); strike(tr, 0, v === 1 ? 880 : 830, [[1, 0.012, 1], [2.4, 0.008, 0.5], [4.1, 0.004, 0.3]], 0.8, { tick: 0.5, tickAt: 2600, seed: 800 + v }); return tr; }));
/** Far-off birds at the cave mouth: a short falling or rising whistle. */
function bird(tr, at, f, gain, pan) { let p = 0; add(tr, at, 0.09, (t) => { p += TAU * f * (1 + 0.16 * Math.sin(Math.PI * t / 0.09) + 0.03 * Math.sin(TAU * 45 * t)) / RATE; return Math.sin(p) * swell(t, 0.09, 0.02, 0.04); }, gain, pan); }

// ---- the air of the cave. Everything here is periodic over the loop: noise, gusts, echoes.
/** Endless filtered noise: the same noise runs through the filters twice and the second lap is kept, so the end already leads into the start. */
function wind(tr, seed, f, q, shape, gain, kind = 'bp') {
  for (const side of ['l', 'r']) {
    const r = hiss(seed + (side === 'r' ? 1 : 0)), x = Float64Array.from({ length: LOOP }, r), a = new Filter(), b = new Filter(), late = side === 'r' ? 0.013 : 0;
    for (let lap = 0; lap < 2; lap++) for (let i = 0; i < LOOP; i++) { const u = i / LOOP, y = b.run(a.run(x[i], f(u + late), q)[kind], 5000, 0.7).lp; if (lap) tr[side][i] += y * shape(u + late) * gain; }
  }
}
/** Slow gusts out of whole turns per loop, and a lull at the seam so that even a player that stumbles there stumbles in near silence. */
const gust = (a, b, c) => (u) => (0.55 + 0.2 * Math.sin(TAU * (2 * u + a)) + 0.15 * Math.sin(TAU * (3 * u + b)) + 0.1 * Math.sin(TAU * (7 * u + c))) * lull(u);
const lull = (u) => { const v = ((u % 1) + 1) % 1, d = Math.min(v, 1 - v) * LOOP / RATE; return 1 - 0.6 * Math.exp(-((d / 1.4) ** 2)); };
const hour = (name, loud, fn) => { all[name] = { loop: true, loud, fn }; };
function base(seed, { tone = 260, windAt = 420, windGain = 1, drips = 7, dripAt = [900, 1900], wings = [] }) {
  const dry = loopTrack(), far = loopTrack(), r = dice(seed);
  wind(dry, seed, () => tone, 0.7, (u) => 0.8 * lull(u), 0.5, 'lp');
  wind(dry, seed + 10, (u) => windAt * (1 + 0.35 * Math.sin(TAU * (2 * u + 0.1)) + 0.18 * Math.sin(TAU * (5 * u + 0.4))), 2.4, gust(0.6, 0.2, 0.5), 0.34 * windGain);
  wind(dry, seed + 20, () => 2400, 0.6, gust(0.1, 0.7, 0.3), 0.03 * windGain, 'bp');
  for (let i = 0; i < drips; i++) { const at = 2 + (36 / drips) * (i + between(r, 0, 0.8)), f = glide(dripAt[0], dripAt[1], r()), pan = between(r, -0.9, 0.9), g = between(r, 0.12, 0.34); drip(far, at, f, g, pan); if (r() < 0.4) drip(far, at + between(r, 0.16, 0.3), f * 1.12, g * 0.5, pan); }
  // Something large turns over in the dark, a long way off.
  for (const [at, beats, pan] of wings) for (let k = 0; k < beats; k++) flap(far, at + k * 0.62, 0.95, seed + 40 + k, 0.34 * Math.sin(Math.PI * (k + 1) / (beats + 1)), pan * (1 - 2 * k / beats));
  return { dry, far };
}
const pad = (tr, list, gain) => list.forEach(([n, at, length], i) => choir(tr, at, n, length, gain, { rise: length * 0.45, fall: length * 0.5, top: 1300, voices: 3, seed: i }));
const settle = ({ dry, far }, size) => pour(cave(far, size, 0.75, 0.25), dry);
hour('dawn', -35, () => {
  const b = base(1001, { tone: 300, windAt: 520, windGain: 0.9, drips: 8, wings: [[24.5, 5, 0.7]] });
  pad(b.far, [['D4', 2.5, 11], ['A4', 4, 10], ['E4', 13.5, 11], ['A3', 14, 11], ['B4', 15.5, 9], ['D4', 26, 11], ['F#4', 27, 10]], 0.17);
  [['A4', 6, 1.2], ['B4', 7.1, 0.5], ['D5', 7.6, 1.8], ['F#5', 29.5, 1], ['E5', 30.4, 2]].forEach(([n, at, d]) => flute(b.far, at, n, d, 0.07, -0.3));
  const r = dice(1009); [10.5, 19, 21.6, 33.5].forEach((at, i) => { for (let k = 0; k < 3 + i % 2; k++) bird(b.far, at + k * between(r, 0.12, 0.2), between(r, 2900, 3900), 0.045, i % 2 ? 0.8 : -0.8); });
  return settle(b, 2.4);
});
hour('day', -34, () => {
  const b = base(1101, { tone: 340, windAt: 640, windGain: 1.15, drips: 6, dripAt: [1100, 2200], wings: [[17, 6, -0.8]] });
  pad(b.far, [['D4', 2, 10], ['F#4', 3, 9], ['G4', 12, 10], ['B3', 12.5, 10], ['A3', 22.5, 9], ['E4', 23, 9], ['D4', 30.5, 7.5], ['A4', 30.5, 7]], 0.15);
  [['A5', 5.2], ['F#5', 5.8], ['D5', 7], ['E5', 14.8], ['B4', 16], ['A4', 25.2], ['D5', 25.8], ['E5', 27], ['F#5', 33.2]].forEach(([n, at], i) => string(b.far, at, n, 0.085, i % 2 ? 0.4 : -0.4, { bright: 0.3 }));
  const r = dice(1109); [9.6, 20.5, 29].forEach((at) => { for (let k = 0; k < 4; k++) bird(b.far, at + k * 0.15, between(r, 3100, 4300), 0.035, 0.7); });
  return settle(b, 2);
});
/** Crickets: a fine pulsing thread, thinner in the lull. */
function crickets(tr, f, gain, pan, turn) { const beats = 41 * 3; add(tr, 0, LOOP / RATE, (t) => { const u = t * RATE / LOOP, p = (u * beats + turn) % 1; return p < 0.45 ? Math.sin(TAU * Math.round(f * LOOP / RATE) * u) * Math.sin(Math.PI * p / 0.45) * Math.max(0, Math.sin(TAU * p * 7)) * gust(turn, 0.3, 0.8)(u) : 0; }, gain, pan); }
hour('dusk', -35, () => {
  const b = base(1201, { tone: 260, windAt: 400, windGain: 1, drips: 7, wings: [[8.5, 5, 0.8], [27, 4, -0.6]] });
  pad(b.far, [['B3', 2, 12], ['F#4', 3.5, 10], ['G3', 13, 11], ['D4', 14, 10], ['E4', 23, 9], ['B3', 24, 9], ['F#4', 30.5, 8], ['A3', 31, 7.5]], 0.18);
  [['F#4', 6.5, 1.3], ['E4', 7.7, 0.6], ['D4', 8.3, 2], ['B4', 18, 1.2], ['A4', 19.1, 2.2]].forEach(([n, at, d]) => flute(b.far, at, n, d, 0.07, 0.3));
  crickets(b.far, 4100, 0.016, -0.8, 0.2); crickets(b.far, 3650, 0.012, 0.9, 0.65);
  return settle(b, 2.6);
});
hour('night', -36, () => {
  const b = base(1301, { tone: 210, windAt: 300, windGain: 0.9, drips: 10, dripAt: [750, 1700], wings: [[20, 5, -0.9]] });
  pad(b.far, [['D3', 1.8, 13], ['B3', 3, 11], ['F#4', 5, 8], ['A3', 14.5, 12], ['E4', 16, 9], ['G3', 26, 11], ['D4', 27, 10]], 0.2);
  [['B5', 9], ['F#5', 9.7], ['E6', 17.6], ['A5', 23.5], ['D6', 24.1], ['B5', 32.5]].forEach(([n, at], i) => glass(b.far, at, n, 0.06, i % 2 ? 0.7 : -0.7, 1.4));
  crickets(b.far, 3300, 0.012, 0.8, 0.1); [11.5, 12.1].forEach((at) => flute(b.far, at, 'D4', 0.42, 0.05, -0.7, 'E4'));
  return settle(b, 3);
});

// ---- finishing
/** Loudness the way the ear weighs it: K-weighted, in dB. `win` seconds and `peak`, or the whole file. */
function loudness(l, r, win = 0.1, floor = 38) {
  const sum = new Float64Array(l.length);
  for (const x of [l, r]) { const shelf = new Filter(), cut = new Filter(); for (let i = 0; i < x.length; i++) { const s = shelf.run(x[i], 1682, 0.7071), y = cut.run(s.lp + 1.585 * s.hp + Math.sqrt(1.585) * s.bp, floor, floor > 38 ? 0.7071 : 0.5).hp; sum[i] = sum[i] + y * y / 2; } }
  const n = Math.round(win * RATE), hop = n >> 2; let best = 0, total = 0;
  for (const v of sum) total += v;
  for (let i = 0; i < Math.max(1, sum.length - n + hop); i += hop) { let e = 0; for (let k = i; k < Math.min(sum.length, i + n); k++) e += sum[k]; best = Math.max(best, e / n); }
  return { peak: 10 * Math.log10(best + 1e-12), whole: 10 * Math.log10(total / sum.length + 1e-12) };
}
const WARM = { landLarge: 1.1, landMedium: 0.7, dig: 0.3, meat: 0.8, seal: 0.8 };
/** Music gives up some of its low end instead, or a phone would spend its whole level on notes it cannot play. */
const THIN = { sting: 0.4, won: 0.4, round2: 0.5, round3: 0.3, round4: 0.3, goal: 0.6 };
const TOP = amp(-3.2), KNEE = 0.42;
const soft = (x) => { const a = Math.abs(x); return a < KNEE ? x : Math.sign(x) * (KNEE + (TOP - KNEE) * Math.tanh((a - KNEE) / (TOP - KNEE))); };
/** Gives the lowest notes overtones, so that a phone, which cannot play them, still lets the ear fill them in. */
function warm(tr, much) {
  for (const x of [tr.l, tr.r]) { const a = new Filter(), b = new Filter(), c = new Filter(); let top = 0; for (const v of x) top = Math.max(top, Math.abs(v)); for (let i = 0; i < x.length; i++) { const low = a.run(x[i], 210, 0.7).lp / top; x[i] += c.run(b.run(Math.tanh(low * 5) + 0.6 * Math.abs(Math.tanh(low * 4)), 330, 0.7).hp, 1500, 0.7).lp * top * much; } }
}
function finish(tr, { loop, loud }, name) {
  const w = Object.entries(WARM).find(([k]) => name.startsWith(k)); if (w) warm(tr, w[1]);
  if (THIN[name]) for (const x of [tr.l, tr.r]) { const f = new Filter(); for (let i = 0; i < x.length; i++) x[i] -= (1 - THIN[name]) * f.run(x[i], 280, 0.6).lp; }
  for (const x of [tr.l, tr.r]) { const f = new Filter(); if (loop) for (const v of x) f.run(v, 45, 0.7071); for (let i = 0; i < x.length; i++) x[i] = f.run(x[i], loop ? 45 : 50, 0.7071).hp; }
  if (!loop) for (let i = 0; i < tr.n; i++) { const e = smooth(i / 20) * smooth((tr.n - 1 - i) / Math.min(tr.n * 0.3, 0.35 * RATE)); tr.l[i] *= e; tr.r[i] *= e; }
  // The limiter eats a little of a loud hit, so go round again until the level is right.
  const l0 = tr.l.slice(), r0 = tr.r.slice(); let g = 1;
  for (let k = 0; k < 5; k++) { for (let i = 0; i < tr.n; i++) { tr.l[i] = soft(l0[i] * g); tr.r[i] = soft(r0[i] * g); } const m = loudness(tr.l, tr.r); g *= amp(loud - (loop ? m.whole : m.peak)); }
  for (const v of tr.l) if (!Number.isFinite(v)) throw new Error('broken signal');
  return tr;
}
/** Loops are encoded with a little of their own end before them and of their start after them, so the codec is already running when it reaches the join. */
const BEFORE = 2048, AFTER = 1024, PRIMING = 1024;
function write(name, tr, loop) {
  const file = join(OUT, `${name}.m4a`);
  if (!loop) return encode(file, tr, 0, tr.n);
  // The codec rounds the two sides of the join differently. The loop may start anywhere in its lull: try a few places and keep the smoothest.
  let best = [Infinity, 0];
  const attempt = (turn) => { encode(file, tr, turn - BEFORE, tr.n + BEFORE + AFTER); trim(file, PRIMING + BEFORE, tr.n); };
  for (let turn = 0; turn < 9000; turn += 1130) {
    attempt(turn); const d = decode(file); let off = 0;
    for (const side of ['l', 'r']) { const e = (i) => d[side][(i + tr.n) % tr.n] - tr[side][(i + turn + tr.n) % tr.n]; off = Math.max(off, Math.abs(e(0) - e(-1)), Math.abs(e(1) - e(0) - e(-1) + e(-2))); }
    if (off < best[0]) best = [off, turn];
  }
  attempt(best[1]); console.log(`${name}: the codec shifts the join by ${db(best[0]).toFixed(0)} dB`);
}
function encode(file, tr, from, count) {
  const raw = Buffer.alloc(count * 8); for (let i = 0; i < count; i++) { const j = (i + from + tr.n) % tr.n; raw.writeFloatLE(tr.l[j], i * 8); raw.writeFloatLE(tr.r[j], i * 8 + 4); }
  execFileSync('ffmpeg', ['-v', 'error', '-y', '-f', 'f32le', '-ar', RATE, '-ac', 2, '-i', '-', '-c:a', 'aac', '-b:a', '112k', '-aac_pns', 0, '-aac_is', 0, '-fflags', '+bitexact', '-flags:a', '+bitexact', '-map_metadata', -1, '-movie_timescale', RATE, '-movflags', '+faststart', file], { input: raw });
}
/** Tells the player, in the file's edit list, to play exactly `length` samples from `start`. Players allow at most four frames to be skipped this way. */
function trim(file, start, length) {
  const b = readFileSync(file), at = (box) => { const i = b.indexOf(box); if (i < 0 || b[i + 4]) throw new Error(`no plain ${box} box`); return i + 4; }, e = at('elst');
  if (b.readUInt32BE(e + 4) !== 1 || b.readInt32BE(e + 12) !== PRIMING) throw new Error('unexpected edit list');
  b.writeUInt32BE(length, e + 8); b.writeInt32BE(start, e + 12); b.writeUInt32BE(length, at('mvhd') + 16); b.writeUInt32BE(length, at('tkhd') + 20);
  writeFileSync(file, b);
}

// ---- measuring what a player will really get: the finished files, decoded again
function decode(file) {
  const raw = execFileSync('ffmpeg', ['-v', 'error', '-i', file, '-f', 'f32le', '-ar', RATE, ...(file.endsWith('.wav') ? ['-af', 'pan=stereo|c0=c0|c1=c0'] : ['-ac', 2]), '-'], { maxBuffer: 1 << 28 }), n = raw.length / 8, l = new Float64Array(n), r = new Float64Array(n);
  for (let i = 0; i < n; i++) { l[i] = raw.readFloatLE(i * 8); r[i] = raw.readFloatLE(i * 8 + 4); }
  return { l, r, n };
}
function spectrum(x, at, size) { const re = new Float64Array(size), im = new Float64Array(size); for (let i = 0; i < size; i++) re[i] = x[(at + i + x.length) % x.length] * (0.5 - 0.5 * Math.cos(TAU * i / size)); fft(re, im); return Array.from({ length: size / 2 }, (_, k) => Math.hypot(re[k], im[k])); }
function measure(file, loop) {
  const { l, r, n } = decode(file), m = l.map((v, i) => (v + r[i]) / 2), size = 2048; let peak = 0, clip = 0, at = 0, mean = 0, low = 0, total = 0, moment = 0;
  for (let i = 0; i < n; i++) { const v = Math.max(Math.abs(l[i]), Math.abs(r[i])); if (v > peak) { peak = v; at = i; } if (v >= 0.999) clip++; mean += m[i]; }
  for (let i = 0; i + size <= Math.max(size, n); i += loop ? size * 16 : size / 2) spectrum(m, i, size).forEach((a, k) => { const e = a * a; total += e; moment += e * k * RATE / size; if (k * RATE / size < 250) low += e; });
  // The outline in steps of 2 ms, and how long it takes to climb from a tenth of the peak to nine tenths.
  const step = 88, line = []; for (let i = 0; i < n; i += step) { let v = 0; for (let k = i; k < Math.min(n, i + step); k++) v = Math.max(v, Math.abs(l[k]), Math.abs(r[k])); line.push(v); }
  const high = line.findIndex((v) => v >= peak * 0.9); let rise = high; while (rise > 0 && line[rise - 1] > peak * 0.1) rise--;
  const L = loudness(l, r), small = loudness(l, r, 0.1, 400);
  return { l, r, n, peak: db(peak), clip, dc: mean / n, loud: loop ? L.whole : L.peak, centroid: moment / total, low: low / total, attack: (high - rise) * step / RATE * 1000, phone: loop ? small.whole : small.peak, hit: at / RATE * 1000 };
}
/** The join, compared with 300 other places in the quiet second and a half on either side: the step between samples, its bend, the change of colour across it, and the level around it. */
function seam({ l, r, n }) {
  const out = {};
  for (const [side, x] of [['l', l], ['r', r]]) {
    const g = (i) => x[(i + n) % n], jump = (i) => Math.abs(g(i) - g(i - 1)), bend = (i) => Math.abs(g(i + 1) - 3 * g(i) + 3 * g(i - 1) - g(i - 2)), rank = (f, v) => { let c = 0, t = 0; for (let i = -66150; i <= 66150; i += 441) if (Math.abs(i) > 2048) { t++; if (f(i) >= v) c++; } return c / t; };
    const flux = (i) => { const a = spectrum(x, i - 1024, 1024), b = spectrum(x, i, 1024); let s = 0, t = 0; a.forEach((v, k) => { if (k > 1) { s += Math.abs(v - b[k]); t += v + b[k]; } }); return s / t; };
    const around = (i, w) => { let e = 0; for (let k = i - w; k < i + w; k++) e += g(k) ** 2; return Math.sqrt(e / (2 * w)); };
    let j = 0, d = 0; for (let i = -64; i < 64; i++) { j = Math.max(j, jump(i)); d = Math.max(d, bend(i)); }
    const top = (f) => (i) => { let v = 0; for (let k = -64; k < 64; k++) v = Math.max(v, f(i + k)); return v; };
    out[side] = { jump: j, jumpRank: rank(top(jump), j), bendRank: rank(top(bend), d), fluxRank: rank(flux, flux(0)), level: db(around(0, 2205)), rms: db(around(n / 2, n / 2)) };
  }
  return out;
}
function check(dir) {
  const pad = (s, w) => String(s).padStart(w), row = (name, m, kb) => console.log(name.padEnd(13), pad(Math.round(m.n / RATE * 1000), 6), pad(m.peak.toFixed(1), 6), pad(m.loud.toFixed(1), 6), pad(m.phone.toFixed(1), 6), pad(Math.round(m.centroid), 6), pad(`${Math.round(m.low * 100)}%`, 5), pad(m.attack.toFixed(0), 7), pad(Math.round(m.hit), 6), pad(m.clip, 4), pad(m.dc.toExponential(0), 7), pad(kb.toFixed(1), 7));
  const head = () => console.log('file              ms   peak   loud  phone centre  <250  attack   hitAt clip      dc      kB');
  let total = 0, bad = 0; const names = readdirSync(OUT).filter((f) => f.endsWith('.m4a')).sort();
  console.log('Existing sounds, for level. loud: loudest 100 ms, K-weighted. phone: the same without what a phone speaker cannot play (under 400 Hz)'); head();
  for (const f of readdirSync(SOUNDS).filter((x) => x.endsWith('.wav')).sort()) row(f, measure(join(SOUNDS, f)), statSync(join(SOUNDS, f)).size / 1024);
  console.log('\nGua Naga. For loops, loud is the whole file'); head();
  const joins = [];
  for (const f of names) {
    const name = f.slice(0, -4), loop = !!all[name]?.loop, m = measure(join(OUT, f), loop), kb = statSync(join(OUT, f)).size / 1024; total += kb; row(name, m, kb);
    if (m.clip || Math.abs(m.dc) > 0.001 || m.peak > -1 || !all[name] || Math.abs(m.loud - all[name].loud) > 1.5) { bad++; console.log('  ^ look at this one'); }
    if (loop) joins.push([name, m.n, seam(m)]);
    if (dir) execFileSync('ffmpeg', ['-v', 'error', '-y', '-i', join(OUT, f), '-lavfi', `aresample=44100,showspectrumpic=s=${loop ? '1400x320' : '420x256'}:mode=combined:scale=log:fscale=log:start=40:stop=16000:drange=${loop ? 90 : 75}:legend=0,drawtext=text=${name}:x=6:y=6:fontcolor=white:fontsize=18`, join(dir, `${name}.png`)]);
  }
  console.log(`\nThe joins. A rank says how many of 300 places close by are at least as rough: 0 would be a click, wanted above 0.02.`);
  for (const [name, n, s] of joins) for (const side of ['l', 'r']) { const j = s[side]; if (n !== LOOP || Math.min(j.jumpRank, j.bendRank, j.fluxRank) < 0.02) { bad++; console.log('  look at this one:'); } console.log(name.padEnd(7), side, `samples ${n} of ${LOOP}  largest step ${j.jump.toFixed(5)}  ranks: step ${j.jumpRank.toFixed(2)} bend ${j.bendRank.toFixed(2)} colour ${j.fluxRank.toFixed(2)}  level at the join ${j.level.toFixed(1)} dB, whole loop ${j.rms.toFixed(1)} dB`); }
  console.log(`\n${names.length} files, ${(total / 1024).toFixed(2)} MB${bad ? `, ${bad} to look at` : ', nothing out of line'}`);
  if (bad || total > 4096) process.exitCode = 1;
}

const args = process.argv.slice(2);
if (args[0] === '--check') { if (args[1]) mkdirSync(args[1], { recursive: true }); check(args[1]); }
else {
  mkdirSync(OUT, { recursive: true });
  for (const [name, a] of Object.entries(all)) if (!args.length || args.includes(name)) { const t = Date.now(); write(name, finish(a.fn(a.seconds), a, name), a.loop); console.log(name.padEnd(12), `${Date.now() - t} ms to make`); }
}
