// The twelve dragons and the explorer. A cave space is 2.3 wide; everyone stands on y = 0 and faces +z, chin up, because the board is seen from above.
import { cap, ell, smax, smin } from '../sdf.mjs';
import { Clay, DARK, GLOW, HORN, MOUTH, TONGUE, TRIM, WHITE, add, along, clamp, cross, curve, dot, flip, limb, mix, spin, step01, sub, touch, tube, unit } from './clay.mjs';

const len = (x, y, z = 0) => Math.sqrt(x * x + y * y + z * z), up = [0, 1, 0], front = [0, 0, 1], side = [1, 0, 0];

/**
 * A head: skull, muzzle, jaw, cheeks, brows, lids and a mouth that can open. Sizes are in heads, `at` is the middle of the skull.
 * `eye`: az and el say where it sits (degrees), top and low how far the lids are open, tilt lowers the inner (+) or outer (-) end of the lid.
 */
export function skull({ at, s = 1, pitch = 0.18, yaw = 0, roll = 0, wide = 1, tall = 1, snout = 1, muz = 1, mh = 1, jaw = 1, chin = 1, cheek = 1, nose = 1, brow = 1, smile = 0.07, open = 0, grin = 62, shadow = false, eye = {} }) {
  const E = { az: 40, el: 10, r: 0.115, sink: 0.42, top: 46, low: 52, tilt: 0, out: 0.45, high: 0.24, ...eye }, corner = 0.06;
  const out = ([x, y, z]) => { [y, z] = spin([y, z], -pitch); [z, x] = spin([z, x], yaw); [x, y] = spin([x, y], roll); return [x, y, z]; };
  const back = ([x, y, z]) => { [x, y] = spin([x, y], -roll); [z, x] = spin([z, x], -yaw); [y, z] = spin([y, z], pitch); return [x, y, z]; };
  const L = (q) => add(at, out(q), s), local = (p) => back(sub(p, at).map((v) => v / s)), dirOut = out;
  const tip = 0.40 * snout, my = -0.1;
  const plain = ([x, y, z]) => {
    const m = Math.abs(x); let d = ell(m, y, z, 0.25 * wide, 0.225 * tall, 0.25);
    d = smin(d, ell(m, y + 0.055, z - 0.16 * snout, 0.15 * muz, 0.1 * mh, 0.23 * snout), 0.09);
    d = smin(d, ell(m, y + 0.045, z - 0.29 * snout, 0.105 * muz, 0.075 * mh, 0.1), 0.05);
    d = smin(d, ell(m, y + 0.155, z - 0.12 * snout, 0.13 * jaw, 0.068 * chin, 0.2 * snout), 0.04);
    d = smin(d, ell(m - 0.15 * wide, y + 0.07, z - 0.05, 0.1 * cheek, 0.095 * cheek, 0.115), 0.06);
    return smin(d, ell(m - 0.058 * muz, y - 0.012 * mh, z - 0.325 * snout, 0.042 * nose, 0.036 * nose, 0.048), 0.035);
  };
  const rad = Math.PI / 180, dir = [Math.sin(E.az * rad) * Math.cos(E.el * rad), Math.sin(E.el * rad), Math.cos(E.az * rad) * Math.cos(E.el * rad)];
  const C = add(touch(plain, dir.map((v) => v * 0.7), [0, 0, 0]), dir, -E.r * E.sink), gaze = unit([Math.sin(E.az * rad) * E.out, E.high, 1]), gs = unit(cross(up, gaze)), gu = cross(gaze, gs);
  const tilted = add(gu.map((v) => v * Math.cos(E.tilt)), gs, Math.sin(E.tilt)), nTop = add(tilted.map((v) => v * Math.cos(E.top * rad)), gaze, -Math.sin(E.top * rad)), nLow = add(gu.map((v) => -v * Math.cos(E.low * rad)), gaze, -Math.sin(E.low * rad));
  const ballAt = (q, k) => { const v = sub(q, C), a = dot(v, gs), b = dot(v, gu), c = dot(v, gaze); return ell(a, b, c, E.r * k, E.r * k * 1.13, E.r * k); };
  const lids = (q) => { let d = smax(ballAt(q, 1.16 + 0.07 * brow), -dot(sub(q, C), nTop), 0.012); d = Math.min(d, smax(ballAt(q, 1.14), -dot(sub(q, C), nLow), 0.01)); return d; };
  // The mouth runs round the muzzle: `t` is 0 at the front and 1 in the corners, which turn up.
  const round = (x, z) => clamp(Math.atan2(Math.abs(x), z - corner) / (grin * rad), 0, 1.3), line = (t) => my + smile * t * t, gap = (t) => [open * Math.max(0, 1 - t ** 2.2), 0.0125 * (1.15 - 0.5 * t ** 3)];
  const mouth = ([x, y, z]) => { const t = round(x, z), l = line(t), [o, h] = gap(t); return Math.max(l - h - o - y, y - l - h, (t - 1) * 0.16, corner - z); };
  const hole = ([x, y, z]) => ell(Math.abs(x) - 0.062 * muz, y - 0.014 * mh, z - 0.367 * snout, 0.017 * nose, 0.013 * nose, 0.03);
  const f0 = (q) => { const m = flip(q); let d = smin(plain(m), lids(m), 0.02); const g = mouth(m); d = smax(d, -Math.max(g, -(d + 0.02 + open * 0.45)), 0.012); return smax(d, -hole(m), 0.006); };
  const f = (p) => { const o = len(...sub(p, at)); return o > 0.85 * s ? o - 0.55 * s : f0(local(p)) * s; };
  const cuts = [[(p) => mouth(flip(local(p))) - 0.004, MOUTH], [(p) => hole(local(p)) - 0.004, MOUTH]];
  if (shadow) cuts.unshift([(p) => { const q = flip(local(p)); return Math.max(ballAt(q, 1.33), -dot(sub(q, C), nTop) - 0.004); }, TRIM]);
  /** How far a place on the head belongs to the lower jaw. */
  const jawed = (p) => { const q = local(p), t = round(q[0], q[2]); return q[1] < line(Math.min(t, 1)) - gap(t)[0] * 0.5 && q[1] > -0.34 && plain(q) < 0.05 ? step01(1.25, 0.7, t) : 0; };
  const finish = (c, { tooth = 0, fang = 0.62 } = {}) => {
    for (const k of [1, -1]) { const m = ([x, y, z]) => [x * k, y, z]; c.eye(L(m(C)), E.r * s, dirOut(m(gaze)), E); }
    if (tooth) for (const k of [1, -1]) { const a = grin * rad * fang, y = line(fang) + 0.012, d = [Math.sin(a), 0, Math.cos(a)], q = add(touch(plain, add([0, y, corner], d, 0.6), [0, y, corner]), d, -0.012), b = (h, o = 0) => { const v = add(q, d, o); return L([k * v[0], y - h, v[2]]); }; c.sweep([b(-0.012), b(tooth * 0.5, 0.01), b(tooth, 0.002)], [0.026 * s, 0.021 * s, 0.002], [0.022 * s, 0.018 * s, 0.002], { up: dirOut(front), sides: 6, rings: 3, paint: HORN, bone: () => [0, 0, 1, 0] }); }
    return c;
  };
  return { f, cuts, L, local, dir: dirOut, finish, jawed, at, s, tip, hinge: L([0, my + smile * 0.6, 0.02]) };
}
/** The bones of a dragon as a function of place. `neck` and `tail` are chains, `chest` is where the breath is, `arms` lifts the hands. */
const bones = ({ neck, tail, tailWide = 0.2, chest, head, arms }) => (p) => {
  let z = 0, y = 0, w = 0;
  if (neck) { const a = along(p, neck), near = head ? 1 - step01(0.3 * head.s, 0.62 * head.s, len(...sub(p, head.at))) : 0; z = Math.max(step01(0.04, 1, a.t) * step01(0.42, 0.24, a.d), near); }
  if (tail) { const a = along(p, tail); y = a.t ** 1.15 * step01(tailWide + 0.12, tailWide, a.d) * (1 - z); }
  if (chest) { const [c, r] = chest; w = Math.exp(-(((p[0] - c[0]) / r[0]) ** 2) - ((p[1] - c[1]) / r[1]) ** 2 - ((p[2] - c[2]) / r[2]) ** 2) * (1 - z) * (1 - y); }
  if (arms) { const a = along(flip(p), arms.at); const k = a.t * step01(arms.r + 0.05, arms.r, a.d); if (k > 0.02) w = w * (1 - k) - k; }
  if (head && z > 0.9) { const j = head.jawed(p); if (j > 0.01) { z = -j; w = 0; } }
  return [0, y, z, w];
};
/** A foot with three round toes. `r` is its size. */
const foot = (m, [x, z], r, turn = 0.15) => { const [Z, X] = spin([m[2] - z, m[0] - x], -turn); let d = ell(X, m[1] - r * 0.45, Z, r * 0.95, r * 0.72, r * 1.1); for (const t of [-0.62, 0, 0.62]) d = smin(d, ell(X - t * r, m[1] - r * 0.36, Z - r * (1.05 - 0.22 * Math.abs(t)), r * 0.36, r * 0.38, r * 0.46), 0.02); return d; };
const claws = (c, [x, z], r, turn = 0.15) => { for (const k of [1, -1]) for (const t of [-0.62, 0, 0.62]) { const P = (y, f) => { const [Z, X] = spin([r * (1.05 - 0.22 * Math.abs(t)) + f * r, t * r * (1 + f * 0.1)], turn); return [k * (x + X), y * r, z + Z]; }; c.sweep([P(0.46, 0.2), P(0.44, 0.5), P(0.08, 0.76)], [r * 0.3, r * 0.25, 0.002], [r * 0.27, r * 0.21, 0.002], { sides: 5, rings: 3, paint: HORN, bone: () => [0, 0, 0, 0] }); } };
/** Tapered stripes that run down from the spine. Each is [z on the spine, slant, width, length]. */
const stripes = (list, top, wobble = 0) => (p) => { let g = 9; for (const [z, lean, w, l] of list) { const x = Math.abs(p[0]), t = clamp(x / l); g = Math.min(g, Math.abs(p[2] - z - lean * x - wobble * Math.sin(x * 9)) - w * (1 - t ** 1.6)); } return Math.max(g, top - p[1]); };
const belly = (z, wide, top, low = -1) => (p) => { const x = Math.abs(p[0]); return Math.max(x - wide * (1 - 0.35 * step01(top - 0.35, top, p[1])), z + 0.28 * (x / wide) ** 2 * wide - p[2], p[1] - top, low - p[1]); };
const faceCare = (h) => (p) => { const q = h.local(p); return q[2] > 0 && len(...q) < 0.5 ? 9 : len(...q) < 0.42 ? 3 : 1; };
/** Lines across a belly, like the plates of a snake. `t` counts them. */
const scutes = (g, t, wide = 0.12) => [(p) => Math.max(g(p) + 0.012, (Math.abs(((t(p) % 1) + 1) % 1 - 0.5) - wide / 2) * 0.12), 0.2];
/** A pointed plate standing on the back: from `o` along `d`, its face to the side. */
const plate = (c, o, d, h, wide, { thick = 0.03, lean = 0.25, paint = TRIM, bone = o, face = side, keel = 0.35, tip = 0.0 } = {}) => { const e = unit(add(d, [0, 0, -1], lean)), P = (t, k = 0) => add(add(o, e, h * t), [0, 0, -1], k * h); c.sweep([P(-0.18), P(0.35, -0.04), P(0.75, 0.02), P(1, 0.13)], [wide * 0.75, wide, wide * 0.62, tip + 0.003], [thick, thick, thick * 0.65, 0.002], { up: face, sides: 8, rings: 6, paint, bone, keel }); };

export const kinds = {
  /** Hillback: a walking mountain. Three peaks across its back, a broad head carried low between pillars of legs, and horns as wide as it is long. */
  hillback() {
    const h = skull({ at: [0, 0.68, 0.56], s: 1.08, pitch: 0.4, roll: 0.05, wide: 1.2, tall: 0.92, snout: 0.86, muz: 1.5, mh: 1.0, jaw: 1.6, chin: 1.25, cheek: 1.1, nose: 1.3, brow: 1.9, smile: 0.045, grin: 54, eye: { r: 0.094, az: 48, el: 19, top: 44, tilt: 0.12 } });
    const tail = [[0, 0.5, -0.56], [0.14, 0.32, -0.8], [0.4, 0.18, -0.86], [0.64, 0.16, -0.68]], trunk = tube(tail, [0.27, 0.19, 0.12, 0.05]), neck = tube([[0, 0.62, 0.1], [0, 0.66, 0.34], h.at], [0.34, 0.27, 0.2]);
    const f = (p) => { const m = flip(p); let d = ell(p[0], p[1] - 0.6, p[2] + 0.2, 0.46, 0.4, 0.5); d = smin(d, ell(p[0], p[1] - 0.82, p[2] + 0.14, 0.36, 0.34, 0.34), 0.16); d = smin(d, neck(p), 0.1);
      d = smin(d, limb(m, [[0.34, 0.56, 0.08], [0.45, 0.3, 0.16], [0.45, 0.1, 0.2]], [0.2, 0.16, 0.145]), 0.06); d = smin(d, foot(m, [0.45, 0.22], 0.155), 0.05); d = smin(d, limb(m, [[0.32, 0.46, -0.46], [0.42, 0.24, -0.46], [0.41, 0.09, -0.44]], [0.21, 0.15, 0.125]), 0.06); d = smin(d, foot(m, [0.41, -0.4], 0.13), 0.05);
      d = smin(d, trunk(p), 0.1); return smin(d, h.f(p), 0.06); };
    const c = new Clay(), B = belly(0.1, 0.22, 0.6); c.body = f; c.field = bones({ neck: [[0, 0.64, 0.18], [0, 0.66, 0.36], h.at], tail, tailWide: 0.24, chest: [[0, 0.62, -0.2], [0.5, 0.45, 0.5]], head: h });
    c.skin(f, [-0.68, -0.05, -1.05], [0.82, 1.25, 1.1], 0.02, 3700, { care: faceCare(h), focus: { at: h.at, r: 0.36 * h.s }, cuts: [[B, 0.46], scutes(B, (p) => p[1] * 8), [stripes([[-0.02, -0.2, 0.05, 0.42], [-0.24, -0.15, 0.055, 0.45], [-0.46, -0.1, 0.055, 0.42]], 0.42), TRIM], ...h.cuts] });
    h.finish(c); claws(c, [0.45, 0.22], 0.155); claws(c, [0.41, -0.4], 0.13);
    for (const k of [1, -1]) c.sweep([h.L([k * 0.17, -0.17, 0.2]), h.L([k * 0.21, -0.1, 0.235]), h.L([k * 0.2, -0.02, 0.24])], [0.04, 0.033, 0.003], [0.04, 0.033, 0.003], { sides: 9, rings: 5, paint: HORN, bone: () => [0, 0, -0.75, 0] });
    c.both([h.L([0.12, 0.13, -0.06]), h.L([0.38, 0.14, -0.1]), h.L([0.64, 0.14, -0.08]), h.L([0.82, 0.3, -0.02]), h.L([0.8, 0.52, 0.02])], [0.105, 0.09, 0.075, 0.05, 0.004], [0.1, 0.086, 0.072, 0.048, 0.004], { sides: 12, rings: 13, paint: [[0.4, TRIM], [1, HORN]], bone: h.at });
    // The peaks face the front, like a range of hills: the tall one behind, lower ones before it and beside it.
    const peak = (o, d, l, w, t = 0.075) => plate(c, o, unit(d), l, w, { thick: t, lean: 0.12, face: front, keel: 0.55, paint: [[0.66, TRIM], [1, 0.36]] });
    peak([0, 1.0, -0.34], [0, 1, 0], 0.54, 0.26, 0.1); peak([0, 1.06, -0.04], [0, 1, 0], 0.3, 0.17); peak([0.05, 0.72, -0.72], [0, 1, 0], 0.3, 0.16);
    for (const k of [1, -1]) { peak([k * 0.28, 0.9, -0.24], [k * 0.42, 1, 0], 0.44, 0.19, 0.085); peak([k * 0.4, 0.72, -0.4], [k * 0.85, 1, 0], 0.32, 0.15); peak([k * 0.2, 0.96, 0.08], [k * 0.4, 1, 0.1], 0.2, 0.11, 0.05); }
    c.wing([0.42, 0.66, -0.08], { elbow: [0.1, 0.06, -0.12], wrist: [0.17, 0.12, -0.2], tips: [[0.24, 0.12, -0.52], [0.24, -0.08, -0.46], [0.18, -0.2, -0.34]], hip: [0.02, -0.16, -0.18] }, { bone: 0.022, long: 4, seg: 4, claw: 0 });
    return { c, hinge: { wing: [0.42, 0.66, -0.08], neck: [0, 0.66, 0.2], tail: tail[0], jaw: h.hinge } };
  },
  /** Serpent: a river dragon rising from its own coils, antlers, whiskers and a mane like water weed. */
  serpent() {
    const h = skull({ at: [0, 1.28, 0.36], s: 1.06, pitch: 0.3, roll: -0.05, wide: 0.98, snout: 1.12, muz: 0.98, jaw: 0.95, nose: 1.4, brow: 1.6, smile: 0.07, grin: 74, eye: { r: 0.108, az: 42, el: 16, top: 46, tilt: 0.16 }, shadow: true });
    const pts = [[0.62, 0.1, 0.46], [0.78, 0.13, 0.2], [0.72, 0.16, -0.2], [0.34, 0.18, -0.5], [-0.18, 0.2, -0.5], [-0.58, 0.21, -0.2], [-0.5, 0.21, 0.22], [-0.08, 0.23, 0.4], [0.34, 0.32, 0.24], [0.4, 0.46, -0.1], [0.12, 0.6, -0.3], [-0.12, 0.78, -0.2], [-0.1, 0.97, -0.02], [0, 1.14, 0.14], [0, 1.26, 0.3]], r = [0.04, 0.09, 0.14, 0.175, 0.2, 0.21, 0.215, 0.215, 0.21, 0.205, 0.195, 0.18, 0.165, 0.155, 0.14];
    const N = 46, line = Array.from({ length: N + 1 }, (_, i) => curve(pts, i / N)), fat = line.map((_, i) => curve(r, i / N));
    const near = (p) => { const a = along(p, line); return { ...a, r: curve(fat, a.t) }; };
    const coil = (p) => limb(p, line, fat, 0.012);
    /** Which side of the body is the belly: below in the coils, in front on the neck. */
    const under = (p) => { const a = near(p), c = curve(line, a.t), e = unit(sub(curve(line, Math.min(1, a.t + 0.02)), curve(line, a.t - 0.02))), t = step01(0.62, 0.76, a.t), v0 = [0.1 * t, -1 + 0.5 * t, 1.2 * t], v = unit(add(v0, e, -dot(v0, e))); return { t: a.t, k: dot(unit(sub(p, c)), v) }; };
    const f = (p) => { let d = coil(p); const m = flip(p); d = smin(d, limb(m, [[0.1, 0.9, 0.0], [0.27, 0.78, 0.14], [0.26, 0.74, 0.3]], [0.085, 0.06, 0.05]), 0.04); d = smin(d, ell(m[0] - 0.26, m[1] - 0.73, m[2] - 0.35, 0.07, 0.05, 0.075), 0.03); return smin(d, h.f(p), 0.05); };
    const c = new Clay(), up3 = line.slice(33); c.body = f;
    c.field = (p) => { const a = near(p), hd = 1 - step01(0.3, 0.55, len(...sub(p, h.at))); let z = Math.max(step01(0.74, 0.97, a.t), hd); const y = clamp((0.3 - a.t) / 0.3) ** 1.3 * (1 - z) * step01(0.3, 0.2, a.d); let w = 0.8 * step01(0.3, 0.6, a.t) * step01(0.95, 0.75, a.t) * (1 - z); const j = hd > 0.5 ? h.jawed(p) : 0; if (j > 0.01) { z = -j; w = 0; } return [0, y, z, w]; };
    const bel = (p) => { const b = under(p); return Math.max((0.38 + 0.6 * step01(0.72, 0.62, b.t) - b.k) * 0.15, b.t - 0.985, (near(p).d - near(p).r - 0.035) * 2); };
    c.skin(f, [-0.88, -0.05, -0.85], [1.0, 1.75, 1.05], 0.02, 4300, { care: faceCare(h), focus: { at: h.at, r: 0.36 * h.s }, cuts: [[bel, 0.46], scutes(bel, (p) => under(p).t * 44, 0.16), [(p) => { const a = near(p); if (a.t > 0.96) return 1; const c0 = curve(line, a.t), s = Math.abs(((a.t * 15) % 1) - 0.5); return Math.max(0.55 - dot(unit(sub(p, c0)), unit([0, 1, -0.9 * step01(0.66, 0.84, a.t)])), (s - 0.16) * 0.5); }, TRIM], ...h.cuts] });
    h.finish(c, { tooth: 0.055, fang: 0.8 });
    // Antlers with one branch.
    c.both([h.L([0.1, 0.18, -0.04]), h.L([0.17, 0.33, -0.14]), h.L([0.27, 0.42, -0.24]), h.L([0.3, 0.58, -0.28])], [0.045, 0.036, 0.028, 0.003], [0.045, 0.036, 0.028, 0.003], { sides: 9, rings: 12, paint: HORN, bone: h.at });
    c.both([h.L([0.2, 0.36, -0.17]), h.L([0.17, 0.47, -0.2]), h.L([0.13, 0.55, -0.26])], [0.028, 0.022, 0.003], [0.028, 0.022, 0.003], { sides: 8, rings: 6, paint: HORN, bone: h.at });
    // Whiskers.
    const whisk = (p) => { const q = h.local(p); return [Math.sign(p[0]) * clamp((len(q[0], q[1], q[2] - 0.35) - 0.12) * 1.4), 0, 1, 0]; };
    c.both([h.L([0.08, -0.045, 0.34]), h.L([0.2, -0.09, 0.42]), h.L([0.36, -0.12, 0.38]), h.L([0.48, -0.03, 0.34]), h.L([0.53, 0.1, 0.3])], [0.026, 0.02, 0.016, 0.011, 0.002], [0.026, 0.02, 0.016, 0.011, 0.002], { sides: 6, rings: 9, bone: whisk });
    // The mane: long tongues of weed from the cheeks and all down the neck.
    const lock = (o, d, l, w, b) => c.sweep([add(o, d, -0.03), add(add(o, d, l * 0.45), up, l * 0.1), add(add(o, d, l), up, l * 0.34)], [w * 0.7, w, 0.003], [0.03, 0.026, 0.002], { up: Math.abs(d[0]) > 0.6 ? front : side, sides: 7, rings: 6, keel: 0.4, bone: b, paint: [[0.7, TRIM], [1, 0.3]] });
    for (const k of [1, -1]) for (const [q, d, l, w] of [[[0.2, 0.06, -0.08], [0.9, 0.35, -0.55], 0.3, 0.06], [[0.2, -0.05, -0.06], [0.95, -0.05, -0.5], 0.27, 0.055], [[0.17, -0.14, -0.06], [0.8, -0.4, -0.5], 0.2, 0.045]]) lock(h.L([k * q[0], q[1], q[2]]), unit([k * d[0], d[1], d[2]]), l, w, (p) => [k * clamp(len(...sub(p, h.L([k * 0.2, 0, -0.06]))) * 2.4), 0, 1, 0]);
    for (const [t, l] of [[0.985, 0.26], [0.94, 0.3], [0.89, 0.28], [0.835, 0.25], [0.78, 0.22], [0.72, 0.2], [0.65, 0.2], [0.57, 0.2], [0.48, 0.21], [0.4, 0.21], [0.32, 0.2], [0.24, 0.18], [0.16, 0.15]]) { const o = curve(line, t), k = step01(0.62, 0.86, t), d = unit([0, 1 - 0.55 * k, -0.2 - 0.9 * k]), g = curve(fat, t); const e = unit(sub(curve(line, Math.min(1, t + 0.02)), curve(line, t - 0.02))); const n = unit(sub(d, e.map((v) => v * dot(d, e)))), s = add(o, n, g * 0.85), P = (q, w) => add(add(s, n, l * q), e, -l * w); c.sweep([P(-0.2, 0), P(0.45, 0.12), P(0.95, 0.65)], [l * 0.34, l * 0.4, 0.003], [0.024, 0.02, 0.002], { up: cross(e, n), sides: 6, rings: 5, keel: 0.3, bone: o }); }
    // A fan at the end of the tail, and little claws.
    for (const a of [-0.65, 0, 0.65]) { const o = pts[0], d = unit([-0.55 + a * 0.7, 0.45 + 0.25 * (1 - Math.abs(a)), 0.7 + a * 0.35]); c.sweep([add(o, d, -0.04), add(o, d, 0.16), add(add(o, d, 0.33), up, 0.05)], [0.03, 0.075, 0.003], [0.02, 0.018, 0.002], { up, sides: 7, rings: 6, keel: 0.4, paint: [[0.7, TRIM], [1, 0.3]], bone: () => [0, 1, 0, 0] }); }
    for (const k of [1, -1]) for (const t of [-1, 0, 1]) c.sweep([[k * (0.26 + t * 0.04), 0.73, 0.39], [k * (0.26 + t * 0.055), 0.72, 0.45], [k * (0.26 + t * 0.06), 0.68, 0.48]], [0.024, 0.02, 0.002], [0.022, 0.018, 0.002], { sides: 5, rings: 3, paint: HORN, bone: [k * 0.26, 0.73, 0.35] });
    return { c, hinge: { wing: h.L([0.18, 0, 0.0]), neck: curve(line, 0.78), tail: curve(line, 0.3), jaw: h.hinge } };
  },
  /** Cliffwing: a deep chest on two legs under enormous wings, long swept horns, a proud beak of a nose. */
  cliffwing() {
    const h = skull({ at: [0, 1.22, 0.28], s: 1.04, pitch: 0.32, roll: 0.04, wide: 0.96, snout: 1.12, muz: 0.9, jaw: 0.9, nose: 0.9, brow: 1.9, smile: 0.06, grin: 74, eye: { r: 0.106, az: 42, el: 15, top: 42, tilt: 0.24 }, shadow: true });
    const tail = [[0, 0.42, -0.16], [-0.06, 0.24, -0.42], [-0.3, 0.12, -0.6], [-0.6, 0.14, -0.52], [-0.76, 0.26, -0.32]], trunk = tube(tail, [0.18, 0.13, 0.085, 0.055, 0.03]), spine = [[0, 0.72, 0.02], [0, 0.94, -0.02], [0, 1.1, 0.06], [0, 1.22, 0.22]], neck = tube(spine, [0.24, 0.165, 0.135, 0.13]);
    const f = (p) => { const m = flip(p); let d = ell(p[0], p[1] - 0.7, p[2] - 0.02, 0.27, 0.27, 0.27); d = smin(d, ell(p[0], p[1] - 0.44, p[2] + 0.06, 0.2, 0.22, 0.2), 0.1); d = smin(d, neck(p), 0.08);
      d = smin(d, ell(m[0] - 0.2, m[1] - 0.4, m[2], 0.14, 0.19, 0.18), 0.05); d = smin(d, limb(m, [[0.22, 0.34, 0.08], [0.27, 0.2, -0.05], [0.27, 0.08, 0.04]], [0.11, 0.07, 0.065]), 0.03); d = smin(d, foot(m, [0.27, 0.1], 0.115, 0.3), 0.04);
      d = smin(d, trunk(p), 0.08); return smin(d, h.f(p), 0.05); };
    const c = new Clay(); c.body = f; c.field = bones({ neck: [[0, 0.86, 0], [0, 1.06, 0.03], h.at], tail, tailWide: 0.16, chest: [[0, 0.7, 0.05], [0.3, 0.26, 0.32]], head: h });
    c.skin(f, [-0.95, -0.05, -0.78], [0.5, 1.62, 0.95], 0.02, 3600, { care: faceCare(h), focus: { at: h.at, r: 0.36 * h.s }, cuts: [[belly(0.07, 0.17, 1.07, 0.26), 0.46], scutes(belly(0.07, 0.17, 1.07, 0.26), (p) => p[1] * 9.5 - 1.2 * Math.abs(p[0])), [(p) => Math.max(0.2 + 0.05 * Math.sin(Math.atan2(p[2] - 0.05, Math.abs(p[0]) - 0.27) * 3) - 0.0 - (0.3 - p[1]), p[1] - 0.16), TRIM], ...h.cuts] });
    h.finish(c, { tooth: 0.05, fang: 0.85 }); claws(c, [0.27, 0.1], 0.115, 0.3);
    c.both([h.L([0.11, 0.16, -0.05]), h.L([0.17, 0.27, -0.24]), h.L([0.23, 0.3, -0.46]), h.L([0.24, 0.42, -0.66])], [0.062, 0.052, 0.036, 0.003], [0.062, 0.052, 0.036, 0.003], { sides: 11, rings: 22, ribs: 7, paint: [[0.22, TRIM], [1, HORN]], bone: h.at });
    c.both([h.L([0.2, -0.04, -0.08]), h.L([0.3, 0.0, -0.22]), h.L([0.34, 0.08, -0.34])], [0.04, 0.032, 0.003], [0.03, 0.024, 0.003], { sides: 6, rings: 5, bone: h.at });
    for (const [y, z, s] of [[1.4, 0.14, 0.12], [1.27, 0.0, 0.15], [1.12, -0.1, 0.17], [0.97, -0.17, 0.18], [0.82, -0.22, 0.17], [0.66, -0.23, 0.15], [0.5, -0.27, 0.13], [0.36, -0.42, 0.1]]) plate(c, [z < -0.3 ? -0.03 : 0, y - 0.02, z], unit([0, 0.7, -1]), s, s * 0.36, { thick: 0.02, lean: 0.1 });
    // A blade at the end of the tail.
    for (const k of [1, 0, -1]) c.sweep([[-0.74, 0.24, -0.34], [-0.79 - k * 0.06, 0.32 + k * 0.05, -0.26], [-0.82 - k * 0.13, 0.42 + (k ? k * 0.04 : 0.08), -0.16]], [0.035, 0.07, 0.003], [0.03, 0.03, 0.002], { up: front, sides: 7, rings: 6, keel: 0.4, bone: () => [0, 1, 0, 0] });
    c.wing([0.19, 0.88, -0.06], { elbow: [0.22, 0.14, -0.14], wrist: [0.32, 0.48, -0.08], tips: [[0.58, 0.94, -0.06], [0.72, 0.5, -0.06], [0.68, 0.06, -0.06], [0.5, -0.24, -0.08]], hip: [0.0, -0.36, -0.12] }, { bone: 0.036, sag: 0.13, bite: 0.22, long: 7, seg: 6 });
    return { c, hinge: { wing: [0.19, 0.88, -0.06], neck: [0, 0.92, 0], tail: tail[0], jaw: h.hinge } };
  },
  /** Puffdrake: nearly all belly and cheek, wings far too small, very pleased with itself. */
  puffdrake() {
    const h = skull({ at: [0, 0.76, 0.12], s: 1.12, pitch: 0.3, roll: -0.05, wide: 1.34, tall: 0.98, snout: 0.68, muz: 1.3, jaw: 1.4, chin: 1.1, cheek: 1.45, nose: 1, brow: 1, smile: 0.06, open: 0.05, grin: 42, eye: { r: 0.114, az: 46, el: 17, top: 58, low: 40, tilt: -0.05, out: 0.35 } });
    const tail = [[0, 0.26, -0.3], [0.2, 0.15, -0.5], [0.42, 0.17, -0.48], [0.5, 0.3, -0.36]], trunk = tube(tail, [0.17, 0.11, 0.075, 0.03]);
    const f = (p) => { const m = flip(p); let d = ell(p[0], p[1] - 0.42, p[2] - 0.0, 0.55, 0.39, 0.46); d = smin(d, limb(m, [[0.24, 0.2, 0.16], [0.27, 0.1, 0.32]], [0.14, 0.095]), 0.05); d = smin(d, foot(m, [0.27, 0.34], 0.115, 0.25), 0.04); d = smin(d, trunk(p), 0.09); d = smin(d, limb(m, [[0.44, 0.5, 0.16], [0.6, 0.5, 0.24], [0.68, 0.58, 0.32]], [0.09, 0.065, 0.058]), 0.035); return smin(d, h.f(p), 0.1); };
    const arms = { at: [[0.48, 0.5, 0.18], [0.6, 0.5, 0.24], [0.69, 0.59, 0.33]], r: 0.09 };
    const c = new Clay(); c.body = f; c.field = bones({ neck: [[0, 0.5, 0], [0, 0.62, 0.06], h.at], tail, tailWide: 0.15, chest: [[0, 0.4, 0.06], [0.5, 0.34, 0.5]], head: h, arms });
    const spots = [[0.3, 0.62, -0.27, 0.075], [-0.24, 0.7, -0.29, 0.09], [0.02, 0.5, -0.41, 0.1], [-0.38, 0.42, -0.2, 0.08], [0.4, 0.34, -0.14, 0.07], [-0.3, 0.26, -0.3, 0.06], [0.17, 0.98, -0.02, 0.055], [-0.2, 0.96, 0.0, 0.045], [-0.05, 0.99, -0.06, 0.06]];
    c.skin(f, [-0.8, -0.05, -0.76], [0.8, 1.12, 0.86], 0.02, 3700, { care: faceCare(h), focus: { at: h.at, r: 0.36 * h.s }, cuts: [[(p) => ell(p[0], p[1] - 0.33, p[2] - 0.36, 0.34, 0.27, 0.32), 0.46], [(p) => Math.min(...spots.map(([x, y, z, r]) => len(p[0] - x, p[1] - y, p[2] - z) - r * 1.15)), TRIM], ...h.cuts] });
    h.finish(c, { tooth: 0.05, fang: 0.62 }); claws(c, [0.27, 0.34], 0.115, 0.25);
    c.both([h.L([0.15, 0.17, -0.02]), h.L([0.22, 0.27, -0.04]), h.L([0.23, 0.36, -0.01])], [0.055, 0.042, 0.004], [0.055, 0.042, 0.004], { sides: 10, rings: 8, paint: [[0.35, TRIM], [1, HORN]], bone: h.at });
    for (const [y, z, s] of [[0.98, 0.0, 0.17], [0.88, -0.2, 0.2], [0.7, -0.36, 0.18], [0.5, -0.44, 0.15]]) plate(c, [0, y - 0.03, z], unit([0, 1, -0.8]), s, s * 0.52, { thick: 0.035, keel: 0.1 });
    c.wing([0.36, 0.72, -0.2], { elbow: [0.03, 0.08, -0.02], wrist: [0.06, 0.2, -0.02], tips: [[0.13, 0.42, -0.02], [0.27, 0.27, -0.05], [0.26, 0.06, -0.06]], hip: [0.0, -0.08, -0.08] }, { bone: 0.02, long: 4, seg: 4, claw: 0 });
    return { c, hinge: { wing: [0.36, 0.72, -0.2], neck: [0, 0.52, -0.02], tail: tail[0], jaw: h.hinge } };
  },
  /** Shellback: an old one under a dome of stone plates, its long neck swung out to one side to see who is there. */
  shellback() {
    const h = skull({ at: [0.71, 1.18, 0.24], s: 0.92, pitch: 0.3, yaw: -0.18, roll: 0.12, wide: 1.0, tall: 0.95, snout: 0.86, muz: 0.95, mh: 1.15, jaw: 0.95, cheek: 1.0, nose: 0.6, brow: 1.8, smile: 0.05, grin: 52, eye: { r: 0.108, az: 45, el: 16, top: 24, tilt: -0.1 }, shadow: true });
    const throat = [[0, 0.36, 0.34], [0.28, 0.4, 0.62], [0.62, 0.56, 0.62], [0.78, 0.84, 0.42], h.at];
    const tail = [[-0.1, 0.28, -0.56], [-0.32, 0.16, -0.78], [-0.62, 0.12, -0.76], [-0.84, 0.18, -0.6]], trunk = tube(tail, [0.18, 0.12, 0.075, 0.025]), neck = tube(throat, [0.2, 0.17, 0.145, 0.13, 0.13]);
    const f = (p) => { const m = flip(p); let d = ell(p[0] + 0.05, p[1] - 0.33, p[2] + 0.12, 0.5, 0.19, 0.54); d = smin(d, neck(p), 0.06);
      for (const [x, z] of [[0.46, 0.24], [0.47, -0.42]]) { d = smin(d, limb(m, [[x - 0.12, 0.3, z - 0.04], [x + 0.06, 0.12, z + 0.02]], [0.15, 0.12]), 0.05); d = smin(d, foot(m, [x + 0.09, z + 0.06], 0.13, 0.6), 0.04); } d = smin(d, trunk(p), 0.06); return smin(d, h.f(p), 0.05); };
    // The shell: seven plates in the round, each a low cone with a flat top, over a rim of pointed scutes.
    const O = [-0.08, 0.3, -0.18], tops = [[0, 1, 0.05], [0.85, 0.75, 0.42], [-0.85, 0.75, 0.42], [0.85, 0.72, -0.5], [-0.85, 0.72, -0.5], [0, 0.62, 0.95], [0, 0.6, -1]].map(unit);
    const cell = (p) => { const u = unit([(p[0] - O[0]) / 0.58, (p[1] - O[1]) / 0.6, (p[2] - O[2]) / 0.6]), k = tops.map((t) => dot(t, u)).sort((a, b) => b - a); return { edge: k[0] - k[1], mid: k[0] }; };
    const dome = (p) => { const e = ell(p[0] - O[0], p[1] - O[1], p[2] - O[2], 0.58, 0.6, 0.6); if (Math.abs(e) > 0.16) return smax(e, 0.42 - p[1], 0.03); const { edge, mid } = cell(p); return smax(e - 0.085 * step01(0, 0.16, edge) - 0.055 * step01(0.93, 0.955, mid), 0.42 - p[1], 0.03) * 0.8; };
    const rim = (p) => { const x = p[0] - O[0], z = p[2] - O[2], a = Math.atan2(x, z), r = len(x / 0.6, z / 0.62), w = 0.13 * (1 - Math.abs((((a * 13) / Math.PI / 2) % 1 + 1) % 1 - 0.5) * 2); return smax(Math.abs(r - 1.02) * 0.62 - 0.05 - (r > 1 ? w : 0.03), Math.abs(p[1] - 0.41 + 0.16 * (r - 1)) - 0.045, 0.025) * 0.7; };
    const c = new Clay(), pale = throat.slice(0, 4).map((q, k) => add(q, [[0, -0.05, 0.13], [0.03, -0.06, 0.12], [0.04, -0.02, 0.1], [0, -0.02, 0.1]][k])), B = (p) => (p[1] > 0.95 ? 1 : limb(p, pale, [0.13, 0.12, 0.1, 0.09], 0.02));
    c.body = (p) => Math.min(f(p), dome(p)); c.field = bones({ neck: throat, tail, tailWide: 0.16, chest: [[0, 0.5, -0.12], [0.7, 0.5, 0.7]], head: h });
    const wild = c.field; c.field = (p) => { const q = wild(p); if (p[2] < 0.36 && p[1] < 0.6 && p[0] < 0.5) q[2] = Math.min(Math.max(q[2], 0), 0.02); if (p[1] < 0.3) q[2] = Math.max(0, q[2]) * step01(0.16, 0.3, p[1]); return q; };
    c.skin(f, [-0.92, -0.05, -1.05], [1.04, 1.5, 0.9], 0.02, 3500, { care: faceCare(h), focus: { at: h.at, r: 0.34 * h.s }, cuts: [[B, 0.46], scutes(B, (p) => along(p, throat).t * 13, 0.16), ...h.cuts] });
    const shellBones = (p) => [0, 0, 0, 0.55 * step01(0.3, 0.7, p[1])];
    c.skin(dome, [-0.8, 0.36, -0.94], [0.64, 1.08, 0.6], 0.018, 1700, { paint: TRIM, bone: shellBones, cuts: [[(p) => 0.927 - cell(p).mid, 0.19], [(p) => 0.965 - cell(p).mid, 0.26]] });
    c.skin(rim, [-0.94, 0.3, -1.02], [0.8, 0.54, 0.66], 0.018, 900, { paint: 0.12, bone: () => [0, 0, 0, 0.1] });
    h.finish(c); claws(c, [0.55, 0.3], 0.13, 0.6); claws(c, [0.56, -0.36], 0.13, 0.6);
    for (const k of [1, -1]) c.sweep([h.L([k * 0.13, 0.15, -0.05]), h.L([k * 0.22, 0.24, -0.14]), h.L([k * 0.26, 0.38, -0.16])], [0.062, 0.046, 0.004], [0.062, 0.046, 0.004], { sides: 11, rings: 7, paint: [[0.3, TRIM], [1, HORN]], bone: () => [0, 0, 1, 0] });
    c.sweep([h.L([0, 0.02, 0.33]), h.L([0, 0.08, 0.37]), h.L([0, 0.16, 0.36])], [0.044, 0.034, 0.003], [0.044, 0.034, 0.003], { sides: 9, rings: 5, paint: HORN, bone: h.at });
    return { c, hinge: { wing: h.at, neck: throat[1], tail: tail[0], jaw: h.hinge } };
  },
  /** Ruffneck: slim and vain, a collar of two fans that opens behind the head. */
  ruffneck() {
    const h = skull({ at: [0, 1.02, 0.4], s: 1.06, pitch: 0.32, roll: -0.06, wide: 1, snout: 0.95, muz: 0.92, jaw: 0.95, cheek: 1.05, nose: 0.9, brow: 1.4, smile: 0.07, grin: 66, eye: { r: 0.115, az: 41, el: 15, top: 48, tilt: 0.06 }, shadow: true });
    const tail = [[0, 0.4, -0.42], [0.1, 0.26, -0.66], [0.4, 0.24, -0.8], [0.72, 0.42, -0.72], [0.74, 0.74, -0.6]], trunk = tube(tail, [0.19, 0.12, 0.075, 0.05, 0.035]), neck = tube([[0, 0.5, 0.08], [0, 0.76, 0.24], h.at], [0.2, 0.14, 0.13]);
    const f = (p) => { const m = flip(p); let d = ell(p[0], p[1] - 0.46, p[2] + 0.12, 0.21, 0.21, 0.4); d = smin(d, ell(p[0], p[1] - 0.48, p[2] - 0.14, 0.2, 0.24, 0.21), 0.08); d = smin(d, neck(p), 0.08);
      d = smin(d, limb(m, [[0.17, 0.42, 0.18], [0.21, 0.24, 0.22], [0.21, 0.07, 0.26]], [0.12, 0.08, 0.07]), 0.04); d = smin(d, foot(m, [0.21, 0.29], 0.1), 0.035); d = smin(d, ell(m[0] - 0.2, m[1] - 0.36, m[2] + 0.28, 0.13, 0.19, 0.19), 0.05); d = smin(d, limb(m, [[0.24, 0.28, -0.2], [0.29, 0.18, -0.34], [0.29, 0.07, -0.26]], [0.11, 0.075, 0.065]), 0.03); d = smin(d, foot(m, [0.29, -0.2], 0.1), 0.035);
      d = smin(d, trunk(p), 0.07); return smin(d, h.f(p), 0.05); };
    const c = new Clay(); c.body = f; c.field = bones({ neck: [[0, 0.56, 0.14], [0, 0.74, 0.28], h.at], tail, tailWide: 0.16, chest: [[0, 0.46, 0], [0.34, 0.3, 0.45]], head: h });
    c.skin(f, [-0.46, -0.05, -0.95], [0.86, 1.4, 1.0], 0.02, 3700, { care: faceCare(h), focus: { at: h.at, r: 0.36 * h.s }, cuts: [[belly(0.2, 0.15, 0.8, 0.2), 0.46], [stripes([[0.02, -0.3, 0.045, 0.27], [-0.17, -0.25, 0.05, 0.3], [-0.36, -0.2, 0.05, 0.3]], 0.33), TRIM], ...h.cuts] });
    h.finish(c); claws(c, [0.21, 0.29], 0.1); claws(c, [0.29, -0.2], 0.1);
    // The collar. Each fan is a scalloped sheet with ribs, cupped forwards; the small one lies in front of the large.
    const O = add(h.L([0, -0.06, -0.12]), [0, 0, 0]);
    const fan = (R, n, a0, a1, back, r0, edge) => { const ray = (a, q) => { const x = Math.cos(a), y = Math.sin(a); return add(O, h.dir([x * q, y * q * 1.02, -back - 0.1 + 0.22 * (q / R) ** 2 * 0.6])); }, bone = (p) => { const v = sub(p, O); return [Math.sign(v[0]) * clamp(len(...v) / R) * step01(0, 0.12, Math.abs(v[0])), 0, 1, 0]; };
      for (const k of [1, -1]) { const flipA = (a) => (k > 0 ? a : Math.PI - a), size = (u) => R * (0.8 + 0.2 * Math.sin(Math.PI * clamp(0.2 + u * 0.8))), rim = (u) => size(u) * (1 - 0.16 * Math.abs(Math.sin(u * n * Math.PI)) ** 0.8);
        c.sheet((u, v) => { const x = (u * n) % 1; return add(ray(flipA(a0 + (a1 - a0) * u), r0 + (rim(u) - r0) * v), h.dir([0, 0, -1]), 0.03 * Math.sin(Math.PI * x) * v); }, n * 4, 4, { bone, bury: null, out: () => h.dir([0, 0, 1]), paint: [[0.78, (p, u, v) => 0.12 + 0.36 * v], [1, edge]] });
        for (let i = 0; i <= n; i++) { const u = i / n, a = flipA(a0 + (a1 - a0) * u); if (k < 0 && Math.abs(Math.cos(a)) < 0.02) continue; const E = size(u) * 1.09; c.sweep([ray(a, r0 * 0.8), ray(a, E * 0.55), ray(a, E)], [0.022, 0.018, 0.003], [0.026, 0.02, 0.003], { up: h.dir(front), sides: 5, rings: 5, paint: [[0.82, TRIM], [1, HORN]], bone }); } } };
    fan(0.66, 5, -0.5, Math.PI / 2, 0.06, 0.14, TRIM); fan(0.4, 4, -0.95, 1.25, -0.03, 0.14, 0.3);
    c.both([h.L([0.09, 0.17, 0.0]), h.L([0.14, 0.29, -0.02]), h.L([0.13, 0.4, 0.03])], [0.045, 0.035, 0.003], [0.045, 0.035, 0.003], { sides: 10, rings: 8, paint: [[0.3, TRIM], [1, HORN]], bone: h.at });
    for (const [y, z, s] of [[0.67, -0.02, 0.1], [0.67, -0.17, 0.12], [0.64, -0.32, 0.12], [0.54, -0.47, 0.1]]) plate(c, [0, y - 0.01, z], up, s, s * 0.55, { thick: 0.02, lean: 0.6 });
    for (const [a, l] of [[-0.75, 0.22], [0, 0.3], [0.75, 0.22]]) { const o = tail[4], d = unit([0.05 + a, 1 - Math.abs(a) * 0.35, 0.25]); c.sweep([add(o, d, -0.05), add(o, d, l * 0.55), add(o, d, l)], [0.03, 0.08, 0.003], [0.02, 0.02, 0.002], { up: front, sides: 7, rings: 6, keel: 0.4, paint: [[0.66, TRIM], [1, 0.3]], bone: () => [0, 1, 0, 0] }); }
    return { c, hinge: { wing: O, neck: [0, 0.6, 0.16], tail: tail[0], jaw: h.hinge } };
  },
  /** Ramhorn: all chest and pride. The head is held high between two great ringed horns that curl open to the front; the hindquarters are slight and the tail stands up. */
  ramhorn() {
    const h = skull({ at: [0, 1.2, 0.36], s: 0.98, pitch: 0.3, roll: 0.04, wide: 0.92, tall: 1.0, snout: 1.14, muz: 1.08, mh: 1.2, jaw: 1.0, chin: 1.2, cheek: 0.85, nose: 1.4, brow: 2.2, smile: -0.01, grin: 56, eye: { r: 0.098, az: 48, el: 17, top: 38, tilt: 0.24 } });
    const tail = [[0, 0.52, -0.46], [-0.14, 0.5, -0.7], [-0.42, 0.66, -0.78], [-0.56, 0.96, -0.7]], trunk = tube(tail, [0.14, 0.085, 0.06, 0.045]);
    const f = (p) => { const m = flip(p); let d = ell(p[0], p[1] - 0.5, p[2] + 0.26, 0.25, 0.23, 0.36); d = smin(d, ell(p[0], p[1] - 0.72, p[2] - 0.08, 0.38, 0.38, 0.31), 0.12); d = smin(d, limb(p, [[0, 0.8, 0.1], [0, 1.0, 0.2], [0, 1.16, 0.3]], [0.3, 0.23, 0.18]), 0.08);
      d = smin(d, limb(m, [[0.27, 0.62, 0.12], [0.31, 0.34, 0.16], [0.3, 0.1, 0.2]], [0.17, 0.105, 0.09]), 0.05); d = smin(d, foot(m, [0.3, 0.23], 0.12), 0.045); d = smin(d, ell(m[0] - 0.19, m[1] - 0.44, m[2] + 0.42, 0.12, 0.19, 0.17), 0.05); d = smin(d, limb(m, [[0.22, 0.34, -0.38], [0.26, 0.2, -0.5], [0.25, 0.08, -0.42]], [0.105, 0.07, 0.07]), 0.03); d = smin(d, foot(m, [0.25, -0.37], 0.1), 0.04);
      d = smin(d, trunk(p), 0.07); return smin(d, h.f(p), 0.06); };
    const c = new Clay(); c.body = f; c.field = bones({ neck: [[0, 0.84, 0.1], [0, 1.0, 0.2], h.at], tail, tailWide: 0.16, chest: [[0, 0.7, 0.05], [0.45, 0.42, 0.42]], head: h });
    c.skin(f, [-0.74, -0.05, -0.98], [0.6, 1.55, 1.0], 0.02, 3500, { care: faceCare(h), focus: { at: h.at, r: 0.36 * h.s }, cuts: [[(p) => p[1] - 0.2 - 0.04 * Math.sin(Math.atan2(p[2] % 0.7, p[0]) * 5), TRIM], [stripes([[-0.16, -0.2, 0.05, 0.26], [-0.32, -0.15, 0.05, 0.26], [-0.47, -0.1, 0.045, 0.22]], 0.45), TRIM], ...h.cuts] });
    h.finish(c); claws(c, [0.3, 0.23], 0.12); claws(c, [0.25, -0.37], 0.1);
    // One and a quarter turns of horn, open to the front, with a pale ring at every ridge.
    const N = 15, horn = [h.L([0.08, 0.06, -0.06]), ...Array.from({ length: N - 1 }, (_, i) => { const t = i / (N - 2), a = 2.45 - t * 6.9, r = 0.325 - 0.17 * t; return h.L([0.45 + 0.1 * t + Math.cos(a) * r, 0.06 + Math.sin(a) * r, -0.12 + 0.26 * t]); })], fat = horn.map((_, i) => 0.108 * (1 - i / (N - 1)) ** 0.6 + 0.003), rings = [];
    for (let k = 0; k < 9; k++) { const at = 0.13 + k * 0.085; rings.push([at, TRIM], [at + 0.02, HORN]); }
    c.both(horn, fat, fat, { up: front, sides: 11, rings: 36, ribs: 1 / 0.085, start: 0.055, paint: [...rings, [1, HORN]], bone: h.at });
    // Fur: three rows of thick tufts round the neck and down the chest.
    const tuft = (o, d, l, w, n, paint) => c.sweep([add(o, d, -0.05), add(add(o, d, l * 0.5), n, 0.03), add(o, d, l)], [w, w * 1.05, 0.003], [0.045, 0.045, 0.002], { up: n, sides: 7, rings: 5, paint });
    for (const [row, y, z, l, from] of [[0, 1.0, 0.18, 0.27, 0], [1, 0.86, 0.12, 0.29, 0.5], [2, 0.7, 0.1, 0.26, 0]]) for (let i = -4; i <= 4; i++) { const a = (i + from) * 0.42; if (Math.abs(a) > (row === 2 ? 1.0 : 1.8) || (row === 0 && Math.abs(a) < 0.4)) continue; const n = unit([Math.sin(a), 0.15, Math.cos(a)]), o0 = [0, y, z], o = touch(f, add(o0, n, 0.8), o0); if (len(...sub(o, o0)) > 0.7) continue; tuft(o, unit([Math.sin(a) * 0.6, -1, Math.cos(a) * 0.45]), l, 0.085, n, row === 1 ? 0.3 : 0.46); }
    for (const [y, z, s] of [[1.1, 0.02, 0.15], [0.96, -0.14, 0.16], [0.76, -0.32, 0.14]]) plate(c, [0, y - 0.03, z], up, s, s * 0.6, { thick: 0.03, lean: 0.7 });
    for (const a of [-0.8, 0, 0.8]) { const o = tail[3], d = unit([-0.15 + a * 0.75, 1 - Math.abs(a) * 0.3, 0.15]); c.sweep([add(o, d, -0.06), add(o, d, 0.15), add(o, d, 0.32)], [0.055, 0.085, 0.003], [0.05, 0.045, 0.002], { up: front, sides: 8, rings: 6, paint: a ? 0.3 : 0.46, bone: () => [0, 1, 0, 0] }); }
    return { c, hinge: { wing: h.at, neck: [0, 0.86, 0.1], tail: tail[0], jaw: h.hinge } };
  },
  /** Finling: a pond swimmer. Three soft gills a side, a sail, and a tail like a paddle. */
  finling() {
    const h = skull({ at: [0, 0.7, 0.26], s: 1.1, pitch: 0.32, roll: 0.07, wide: 1.2, tall: 0.94, snout: 0.74, muz: 1.35, mh: 0.92, jaw: 1.35, chin: 0.9, cheek: 1.15, nose: 0.7, brow: 0.8, smile: 0.07, open: 0.02, grin: 52, eye: { r: 0.115, az: 45, el: 17, top: 62, tilt: -0.05 } });
    const tail = [[0, 0.24, -0.3], [0.1, 0.17, -0.5], [0.26, 0.22, -0.64], [0.36, 0.4, -0.64]], trunk = tube(tail, [0.17, 0.11, 0.07, 0.05]), torso = tube([[0, 0.27, -0.22], [0, 0.31, 0.02], [0, 0.46, 0.14], [0, 0.62, 0.2]], [0.2, 0.24, 0.19, 0.16]);
    const f = (p) => { const m = flip(p); let d = torso(p); d = smin(d, limb(m, [[0.17, 0.3, 0.12], [0.27, 0.16, 0.2], [0.29, 0.06, 0.26]], [0.09, 0.065, 0.055]), 0.04); d = smin(d, foot(m, [0.3, 0.29], 0.1, 0.4), 0.03); d = smin(d, ell(m[0] - 0.19, m[1] - 0.18, m[2] + 0.2, 0.12, 0.15, 0.15), 0.05); d = smin(d, foot(m, [0.25, -0.12], 0.1, 0.5), 0.03); d = smin(d, trunk(p), 0.07); return smin(d, h.f(p), 0.06); };
    const c = new Clay(); c.body = f; c.field = bones({ neck: [[0, 0.4, 0.1], [0, 0.54, 0.18], h.at], tail, tailWide: 0.14, chest: [[0, 0.32, 0.02], [0.32, 0.26, 0.36]], head: h });
    c.skin(f, [-0.46, -0.05, -0.76], [0.5, 1.02, 0.85], 0.02, 3600, { care: faceCare(h), focus: { at: h.at, r: 0.36 * h.s }, cuts: [[belly(0.16, 0.17, 0.6, 0.02), 0.46], [(p) => Math.min(...[[0.17, 0.44, -0.2, 0.06], [-0.13, 0.48, -0.16, 0.05], [0.19, 0.3, -0.3, 0.05], [-0.2, 0.36, -0.28, 0.06], [0.12, 0.92, 0.16, 0.05], [-0.14, 0.9, 0.12, 0.06], [0.2, 0.42, 0.0, 0.045], [-0.22, 0.42, -0.04, 0.05]].map(([x, y, z, r]) => len(p[0] - x, p[1] - y, p[2] - z) - r)), TRIM], ...h.cuts] });
    h.finish(c);
    // Gills: feathery fronds, each a soft leaf with a paler end.
    for (const k of [1, -1]) for (const [y, a, l] of [[0.1, 0.85, 0.33], [0.0, 0.22, 0.38], [-0.09, -0.32, 0.29]]) { const o = h.L([k * 0.24, y, -0.08]), d = h.dir(unit([k * Math.cos(a), Math.sin(a), -0.35])), n = h.dir(up); c.sweep([add(o, d, -0.05), add(o, d, l * 0.4), add(add(o, d, l * 0.8), n, 0.03), add(add(o, d, l), n, 0.07)], [0.03, 0.06, 0.085, 0.014], [0.03, 0.026, 0.02, 0.004], { up: h.dir(front), sides: 8, rings: 7, paint: [[0.55, TRIM], [1, 0.42]], bone: (p) => [k * clamp(len(...sub(p, o)) / 0.36), 0, 1, 0] }); }
    // The sail from brow to back, and the paddle: sheets between spines.
    const sail = (ribs, bone) => { const at = (u) => { const x = u * (ribs.length - 1), i = Math.min(ribs.length - 2, Math.floor(x)); return [ribs[i], ribs[i + 1], x - i]; }; c.sheet((u, v) => { const [a, b, t] = at(u), q = mix(mix(a[0], b[0], t), mix(a[1], b[1], t), v * (1 - 0.2 * Math.sin(Math.PI * t) * v)); return q; }, (ribs.length - 1) * 4, 3, { paint: (p, u, v) => 0.1 + 0.38 * v, bone, bury: null, out: () => side }); for (const [a, b] of ribs) c.sweep([a, mix(a, b, 0.5), mix(a, b, 1.08)], [0.022, 0.016, 0.003], [0.022, 0.016, 0.003], { sides: 5, rings: 3, up: side, bone }); };
    sail([[h.L([0, 0.19, 0.1]), h.L([0, 0.3, 0.1])], [h.L([0, 0.2, -0.02]), h.L([0, 0.42, -0.06])], [h.L([0, 0.12, -0.17]), h.L([0, 0.34, -0.28])], [h.L([0, -0.03, -0.24]), h.L([0, 0.1, -0.42])]], h.at);
    sail([[[0, 0.52, -0.04], [0, 0.66, -0.14]], [[0, 0.46, -0.18], [0, 0.6, -0.31]], [[0, 0.36, -0.32], [0, 0.48, -0.44]], [[0.03, 0.25, -0.42], [0.03, 0.33, -0.53]]]);
    for (const [a, l, w] of [[-0.62, 0.32, 0.12], [0, 0.42, 0.13], [0.62, 0.32, 0.12]]) { const o = tail[3], d = unit([0.18 + Math.sin(a), Math.cos(a), 0.05]); c.sweep([add(o, d, -0.05), add(o, d, l * 0.55), add(o, d, l)], [0.04, w, 0.01], [0.035, 0.022, 0.003], { up: front, sides: 8, rings: 7, keel: 0.35, paint: [[0.62, TRIM], [1, 0.42]], bone: () => [0, 1, 0, 0] }); }
    return { c, hinge: { wing: h.L([0.24, 0, -0.08]), neck: [0, 0.42, 0.1], tail: tail[0], jaw: h.hinge } };
  },
  /** Leafling: grown rather than hatched. Leaves for wings, a collar of leaves, a sprig with one bud. */
  leafling() {
    const h = skull({ at: [0, 0.74, 0.14], s: 1.1, pitch: 0.3, roll: 0.09, wide: 1.14, snout: 0.7, muz: 1.02, jaw: 1.05, cheek: 1.25, nose: 0.7, brow: 0.7, smile: 0.05, grin: 36, eye: { r: 0.12, az: 40, el: 13, top: 62, tilt: -0.06, out: 0.38 } });
    const tail = [[0, 0.2, -0.15], [-0.12, 0.1, -0.34], [-0.34, 0.11, -0.4], [-0.47, 0.26, -0.3]], trunk = tube(tail, [0.12, 0.08, 0.055, 0.03]);
    const f = (p) => { const m = flip(p); let d = ell(p[0], p[1] - 0.29, p[2], 0.185, 0.24, 0.18); d = smin(d, limb(p, [[0, 0.42, 0.02], [0, 0.6, 0.08]], [0.14, 0.12]), 0.06); d = smin(d, foot(m, [0.15, 0.1], 0.105, 0.25), 0.05); d = smin(d, limb(m, [[0.15, 0.42, 0.08], [0.24, 0.33, 0.16], [0.21, 0.29, 0.25]], [0.06, 0.045, 0.045]), 0.025); d = smin(d, trunk(p), 0.05); return smin(d, h.f(p), 0.05); };
    const arms = { at: [[0.16, 0.41, 0.09], [0.24, 0.33, 0.16], [0.21, 0.29, 0.26]], r: 0.065 };
    const c = new Clay(); c.body = f; c.field = bones({ neck: [[0, 0.44, 0.02], [0, 0.56, 0.06], h.at], tail, tailWide: 0.11, chest: [[0, 0.3, 0.02], [0.26, 0.26, 0.26]], head: h, arms });
    c.skin(f, [-0.58, -0.05, -0.52], [0.42, 1.08, 0.66], 0.02, 3500, { care: faceCare(h), focus: { at: h.at, r: 0.36 * h.s }, cuts: [[(p) => Math.max(ell(p[0], p[1] - 0.26, p[2] - 0.17, 0.14, 0.18, 0.16), 0), 0.46], ...h.cuts] });
    h.finish(c);
    const leaf = (o, t, w, face, bone, bend = 0.12, paint = TRIM) => { const d = sub(t, o), l = len(...d), n = unit(face), P = (k, b) => add(add(o, d, k), n, b * l); const spine = [P(0, 0), P(0.3, bend * 0.8), P(0.7, bend), P(1, -bend * 0.4)], s = unit(cross(n, unit(d)));
      // A leaf is one folded sheet: a pale midrib, the blade falling away on both sides, a waved edge.
      c.sheet((u, v) => { const x = (u - 0.5) * 2, k = Math.sin(Math.PI * clamp(0.04 + 0.96 * v) ** 0.68) + 0.02 * (1 - v), wave = 1 + 0.07 * Math.sin(v * 22) * Math.abs(x) ** 3; return add(add(curve(spine, v), s, x * w * k * wave), n, -(Math.abs(x) ** 1.4) * w * 0.42 * k); }, 8, 9, { paint: (p, u, v) => paint, bone, bury: null, out: () => n });
      c.sweep(spine.map((q) => add(q, n, 0.004)), [0.022, 0.017, 0.012, 0.002], [0.014, 0.011, 0.008, 0.002], { up: n, sides: 5, rings: 7, paint: 0.2, bone });
      for (const k of [0.3, 0.5, 0.68]) for (const x of [1, -1]) { const a = add(curve(spine, k), n, 0.004), W = w * Math.sin(Math.PI * k ** 0.68), b = add(add(add(a, s, x * W * 0.55), d, 0.13), n, -W * 0.18); c.sweep([a, mix(a, b, 0.5), b], [0.008, 0.006, 0.001], [0.008, 0.006, 0.001], { up: n, sides: 4, rings: 2, paint: 0.16, bone }); } };
    const W = [0.12, 0.44, -0.12], wb = (p) => { const v = sub(flip(p), W), d = len(...v); return [Math.sign(p[0]) * clamp(0.72 * step01(0, 0.16, d) + 0.16 * d), 0, 0, 0]; };
    for (const k of [1, -1]) { leaf([k * 0.1, 0.44, -0.12], [k * 0.72, 1.08, -0.14], 0.17, [k * 0.1, -0.15, 1], wb); leaf([k * 0.1, 0.38, -0.14], [k * 0.7, 0.34, -0.1], 0.13, [k * 0.05, 0.3, 1], wb); }
    // The collar, the sprig on its head and the leaf on its tail.
    for (let i = 0; i < 7; i++) { const a = (i / 7) * Math.PI * 2 + 0.45, n = unit([Math.sin(a), 0.7, Math.cos(a)]), o = [Math.sin(a) * 0.09, 0.5, 0.045 + Math.cos(a) * 0.09]; c.sweep([o, add(o, [Math.sin(a), -0.25, Math.cos(a)], 0.11), add(o, [Math.sin(a), -0.85, Math.cos(a)], 0.17)], [0.05, 0.068, 0.003], [0.014, 0.012, 0.002], { up: n, sides: 6, rings: 4, keel: 0.4, bone: [0, 0.52, 0.05] }); }
    const top = h.L([0, 0.2, -0.02]), sb = [0, 0, 1, 0];
    for (const k of [1, -1]) leaf(top, h.L([k * 0.26, 0.42, -0.06]), 0.08, h.dir([k * -0.3, 0.5, 1]), sb, 0.16);
    c.sweep([h.L([0, 0.17, -0.02]), h.L([0.01, 0.33, -0.04]), h.L([0.05, 0.42, -0.01])], [0.022, 0.016, 0.014], [0.022, 0.016, 0.014], { sides: 6, rings: 4, bone: h.at });
    c.sweep([h.L([0.05, 0.4, -0.01]), h.L([0.07, 0.47, 0.01]), h.L([0.08, 0.56, 0.0])], [0.03, 0.062, 0.003], [0.03, 0.062, 0.003], { up: front, sides: 8, rings: 6, paint: [[0.45, TRIM], [1, 0.46]], bone: h.at });
    leaf(tail[3], [-0.56, 0.56, -0.2], 0.1, [0.2, 0.1, 1], () => [0, 1, 0, 0], 0.1);
    return { c, hinge: { wing: W, neck: [0, 0.46, 0.02], tail: tail[0], jaw: h.hinge } };
  },
  /** Thornback: a squat grump inside a burst of thorns that point every way but down. A small head, low, with a pointed nose. */
  thornback() {
    const h = skull({ at: [0, 0.44, 0.52], s: 0.9, pitch: 0.42, roll: -0.06, wide: 1.06, snout: 1.12, muz: 0.72, mh: 0.85, jaw: 0.78, cheek: 1.25, nose: 1.7, brow: 2, smile: -0.03, grin: 52, eye: { r: 0.108, az: 42, el: 16, top: 38, tilt: 0.24 } });
    const tail = [[0, 0.26, -0.44], [0.12, 0.16, -0.64], [0.32, 0.12, -0.7], [0.5, 0.16, -0.6]], trunk = tube(tail, [0.17, 0.11, 0.07, 0.03]);
    const f = (p) => { const m = flip(p); let d = ell(p[0], p[1] - 0.38, p[2] + 0.12, 0.46, 0.32, 0.46); d = smin(d, limb(p, [[0, 0.4, 0.2], h.at], [0.24, 0.18]), 0.08); for (const [x, z] of [[0.34, 0.24], [0.36, -0.34]]) { d = smin(d, limb(m, [[x, 0.22, z], [x + 0.05, 0.08, z + 0.03]], [0.12, 0.1]), 0.05); d = smin(d, foot(m, [x + 0.06, z + 0.09], 0.11, 0.35), 0.04); } d = smin(d, trunk(p), 0.08); return smin(d, h.f(p), 0.06); };
    const c = new Clay(); c.body = f; c.field = bones({ neck: [[0, 0.4, 0.2], [0, 0.42, 0.34], h.at], tail, tailWide: 0.16, chest: [[0, 0.4, -0.1], [0.55, 0.36, 0.55]], head: h });
    const O = [0, 0.32, -0.12];
    c.skin(f, [-0.62, -0.05, -0.88], [0.66, 0.8, 1.05], 0.019, 3000, { care: faceCare(h), focus: { at: h.at, r: 0.36 * h.s }, cuts: [[(p) => { const v = sub(p, O), a = Math.atan2(p[0], -v[2] + 0.0001); return Math.max(0.05 + 0.03 * Math.sin(a * 9) - v[1], v[2] - 0.34); }, TRIM], ...h.cuts] });
    h.finish(c); claws(c, [0.4, 0.33], 0.11, 0.35); claws(c, [0.42, -0.25], 0.11, 0.35);
    const thorn = (n, l, w) => { const o = touch(f, add(O, n, 1), O), d = unit(add(n, [0, 0.1, -0.2])); c.sweep([add(o, d, -0.05), add(o, d, l * 0.5), add(add(o, d, l), up, l * 0.08)], [w, w * 0.64, 0.003], [w, w * 0.64, 0.003], { sides: 8, rings: 5, paint: [[0.46, TRIM], [1, HORN]], bone: o }); };
    for (let ring = 0; ring < 5; ring++) { const z = 0.62 - ring * 0.42, n = [4, 5, 6, 5, 4][ring], w = [1.2, 1.32, 1.4, 1.3, 1.0][ring]; for (let i = 0; i < n; i++) { const a = ((i / (n - 1)) * 2 - 1) * w; thorn(unit([Math.sin(a), Math.cos(a) * 0.92, z]), [0.27, 0.4, 0.46, 0.43, 0.38][ring] * (1 - 0.12 * Math.abs(a)), 0.078); } }
    for (const [q, d, l] of [[[0, 0.19, 0.06], [0, 1, -0.4], 0.16], [[0.12, 0.17, -0.04], [0.5, 1, -0.5], 0.22], [[-0.12, 0.17, -0.04], [-0.5, 1, -0.5], 0.22], [[0.22, 0.04, -0.07], [1, 0.4, -0.5], 0.24], [[-0.22, 0.04, -0.07], [-1, 0.4, -0.5], 0.24]]) { const o = h.L(q), e = h.dir(unit(d)); c.sweep([add(o, e, -0.04), add(o, e, l * 0.5), add(o, e, l)], [0.055, 0.036, 0.003], [0.055, 0.036, 0.003], { sides: 8, rings: 5, paint: [[0.45, TRIM], [1, HORN]], bone: h.at }); }
    for (const [t, l] of [[0.25, 0.19], [0.52, 0.16], [0.8, 0.13]]) for (const k of [1, -1]) { const o = curve(tail, t), d = unit([k * 0.45, 1, -0.5]); c.sweep([add(o, d, 0.03), add(o, d, l * 0.6 + 0.03), add(o, d, l + 0.06)], [0.042, 0.027, 0.003], [0.042, 0.027, 0.003], { sides: 7, rings: 4, paint: [[0.5, TRIM], [1, HORN]], bone: o }); }
    return { c, hinge: { wing: [0, 0.4, 0], neck: [0, 0.4, 0.2], tail: tail[0], jaw: h.hinge } };
  },
  /** Peeper: just hatched, both hands on the rim of its egg, eyes too big for its head. */
  peeper() {
    const h = skull({ at: [0, 0.76, 0.04], s: 1.04, pitch: 0.26, roll: 0.08, wide: 1.16, tall: 1.02, snout: 0.62, muz: 0.95, jaw: 1.0, cheek: 1.3, nose: 0.6, brow: 0.5, smile: 0.05, open: 0.055, grin: 42, eye: { r: 0.132, az: 39, el: 11, top: 70, low: 60, tilt: -0.05, out: 0.38 } });
    const zig = (p) => { const a = Math.atan2(p[2], p[0]), t = (v, n) => Math.abs((((a + v) * n) / Math.PI) % 2 - 1); return 0.29 + 0.26 * Math.abs((((a + 7) * 4) / Math.PI) % 2 - 1) + 0.03 * t(9, 3); };
    const f = (p) => { const m = flip(p); let d = ell(p[0], p[1] - 0.4, p[2], 0.25, 0.32, 0.24); d = smin(d, limb(m, [[0.19, 0.48, 0.12], [0.3, 0.5, 0.26], [0.3, 0.42, 0.42]], [0.065, 0.055, 0.055]), 0.03); d = smin(d, ell(m[0] - 0.3, m[1] - 0.41, m[2] - 0.44, 0.07, 0.055, 0.05), 0.02); return smin(d, h.f(p), 0.06); };
    const egg = (p) => { const d = ell(p[0], p[1] - 0.56, p[2], 0.58, 0.59, 0.52); return smax(Math.abs(d + 0.022) - 0.022, (p[1] - zig(p)) * 0.8, 0.008) * 0.9; };
    const c = new Clay(); c.body = f; c.field = bones({ neck: [[0, 0.42, 0], [0, 0.54, 0.03], h.at], chest: [[0, 0.4, 0.05], [0.28, 0.24, 0.28]], head: h, arms: { at: [[0.21, 0.47, 0.13], [0.3, 0.49, 0.26], [0.3, 0.41, 0.45]], r: 0.07 } });
    c.skin(f, [-0.44, 0.1, -0.36], [0.44, 1.1, 0.64], 0.02, 3500, { care: faceCare(h), focus: { at: h.at, r: 0.36 * h.s }, cuts: [[(p) => Math.max(ell(p[0], p[1] - 0.38, p[2] - 0.2, 0.15, 0.2, 0.2), 0), 0.46], ...h.cuts] });
    c.skin(egg, [-0.64, -0.08, -0.58], [0.64, 0.64, 0.58], 0.0135, 2100, { paint: WHITE, bone: () => [0, 0, 0, 0], cuts: [[(p) => Math.min(...[[0.9, -0.3, 0.35, 0.09], [-0.75, -0.4, 0.6, 0.08], [0.1, -0.45, 1, 0.1], [-0.35, -0.1, 1, 0.06], [0.55, -0.12, 0.8, 0.055], [-1, 0.0, 0.0, 0.08], [0.5, -0.2, -0.9, 0.09], [-0.6, -0.1, -0.8, 0.07], [0.62, -0.5, 0.75, 0.05]].map(([x, y, z, r]) => { const u = unit([x, y, z]); return len(...sub(p, [u[0] * 0.57, 0.56 + u[1] * 0.58, u[2] * 0.51])) - r; })), 0.3]] });
    h.finish(c);
    c.both([h.L([0.11, 0.19, -0.02]), h.L([0.15, 0.27, -0.04]), h.L([0.14, 0.33, -0.01])], [0.045, 0.036, 0.008], [0.045, 0.036, 0.008], { sides: 10, rings: 8, paint: [[0.4, TRIM], [1, HORN]], bone: h.at });
    for (const [q, l] of [[[0, 0.22, 0.03], 0.12], [[0, 0.2, -0.1], 0.13], [[0, 0.1, -0.2], 0.12]]) { const o = h.L(q), d = h.dir(unit([0, q[1], q[2] * 0.9])); c.sweep([add(o, d, -0.03), add(o, d, l * 0.5), add(add(o, d, l), [0, 0, -1], 0.04)], [0.05, 0.05, 0.004], [0.026, 0.02, 0.002], { up: side, sides: 7, rings: 5, bone: h.at }); }
    for (const k of [1, -1]) { const o = h.L([k * 0.27, 0.0, -0.06]), d = h.dir(unit([k, 0.35, -0.35])); c.sweep([add(o, d, -0.04), add(o, d, 0.15), add(add(o, d, 0.32), up, 0.05)], [0.04, 0.09, 0.004], [0.02, 0.018, 0.002], { up: h.dir(front), sides: 7, rings: 6, keel: 0.3, paint: [[0.65, TRIM], [1, 0.3]], bone: (p) => [k * clamp(len(...sub(p, o)) * 3), 0, 1, 0] }); }
    // One bit of shell that fell on its head.
    const chip = h.L([-0.1, 0.24, 0.05]); c.skin((p) => { const v = sub(p, h.L([0, 0, 0])), d = len(...v) - 0.315, a = Math.atan2(p[2] - chip[2], p[0] - chip[0]); return smax(Math.abs(d) - 0.016, len(...sub(p, chip)) - 0.1 - 0.025 * Math.abs(((a * 3) / Math.PI) % 2 - 1), 0.006); }, add(chip, [-0.18, -0.16, -0.18]), add(chip, [0.18, 0.12, 0.18]), 0.012, 220, { paint: WHITE, bone: h.at });
    return { c, hinge: { wing: h.L([0.27, 0, -0.06]), neck: [0, 0.46, 0], tail: [0, 0.3, 0], jaw: h.hinge } };
  },
  /** Wiggler: a hatchling serpent wearing the top of its egg, tail up, tongue out. */
  wiggler() {
    const h = skull({ at: [-0.04, 0.78, 0.12], s: 1.02, pitch: 0.3, roll: -0.09, wide: 1.18, tall: 0.96, snout: 0.68, muz: 1.1, jaw: 1.1, cheek: 1.3, nose: 0.7, brow: 0.5, smile: 0.065, open: 0.03, grin: 48, eye: { r: 0.12, az: 41, el: 12, top: 62, low: 50, tilt: -0.06, out: 0.38 } });
    const pts = [[0.72, 0.66, -0.26], [0.6, 0.4, -0.3], [0.5, 0.13, -0.34], [0.08, 0.12, -0.46], [-0.42, 0.13, -0.28], [-0.46, 0.14, 0.14], [-0.02, 0.15, 0.36], [0.34, 0.17, 0.16], [0.2, 0.32, -0.1], [-0.02, 0.5, -0.06], [-0.04, 0.74, 0.08]], r = [0.022, 0.055, 0.09, 0.115, 0.13, 0.138, 0.142, 0.14, 0.13, 0.12, 0.12], N = 34, line = Array.from({ length: N + 1 }, (_, i) => curve(pts, i / N)), fat = line.map((_, i) => curve(r, i / N));
    const under = (p) => { const a = along(p, line), c0 = curve(line, a.t), e = unit(sub(curve(line, Math.min(1, a.t + 0.02)), curve(line, a.t - 0.02))), t = step01(0.62, 0.78, a.t), v0 = [0, -1 + 0.5 * t, 1.2 * t]; return { t: a.t, k: dot(unit(sub(p, c0)), unit(add(v0, e, -dot(v0, e)))) }; }, bel = (p) => { const b = under(p); return Math.max((0.35 + 0.7 * step01(0.74, 0.62, b.t) - b.k) * 0.15, b.t - 0.95); };
    const f = (p) => { const d = limb(p, line, fat, 0.012); return smin(d, h.f(p), 0.05); };
    const c = new Clay(); c.body = f;
    c.field = (p) => { const a = along(p, line), hd = 1 - step01(0.32, 0.56, len(...sub(p, h.at))); let z = Math.max(step01(0.7, 0.95, a.t), hd), w = 0.7 * step01(0.2, 0.5, a.t) * (1 - z); const y = clamp((0.32 - a.t) / 0.32) ** 1.3 * (1 - z), j = hd > 0.5 ? h.jawed(p) : 0; if (j > 0.01) { z = -j; w = 0; } return [0, y, z, w]; };
    c.skin(f, [-0.66, -0.05, -0.64], [0.84, 1.1, 0.72], 0.02, 3600, { care: faceCare(h), focus: { at: h.at, r: 0.36 * h.s }, cuts: [[bel, 0.46], scutes(bel, (p) => under(p).t * 28, 0.16), [(p) => { const a = along(p, line); if (a.t > 0.9 || a.t < 0.03) return 1; const c0 = curve(line, a.t); return Math.max(0.45 - dot(unit(sub(p, c0)), unit([0, 1, -0.6 * step01(0.6, 0.86, a.t)])), (Math.abs(((a.t * 11) % 1) - 0.5) - 0.2) * 0.4); }, TRIM], ...h.cuts] });
    h.finish(c);
    // The cap of shell, set at a tilt.
    const O = h.L([0.0, 0.1, -0.03]), n = h.dir(unit([0.1, 1, -0.28])), sx = unit(cross(n, front)), sz = cross(sx, n);
    c.skin((p) => { const v = sub(p, O), x = dot(v, sx), y = dot(v, n), z = dot(v, sz), a = Math.atan2(z, x); return smax(Math.abs(ell(x, y, z, 0.3, 0.33, 0.3) + 0.018) - 0.02, 0.1 + 0.06 * Math.abs((((a + 7) * 5) / Math.PI) % 2 - 1) - y, 0.007) * 0.9; }, add(O, [-0.36, -0.05, -0.38]), add(O, [0.36, 0.38, 0.36]), 0.0135, 1500, { paint: WHITE, bone: h.at, cuts: [[(p) => Math.min(...[[0.4, 0.8, 0.5, 0.07], [-0.5, 0.7, 0.5, 0.06], [-0.1, 1, 0.1, 0.075], [0.7, 0.6, -0.3, 0.06], [-0.6, 0.7, -0.4, 0.07], [0.1, 0.6, -0.8, 0.07], [0.0, 0.62, 0.85, 0.045]].map(([x, y, z, q]) => { const u = unit([x, y, z]), v = sub(p, O); return len(dot(v, sx) - u[0] * 0.3, dot(v, n) - u[1] * 0.33, dot(v, sz) - u[2] * 0.3) - q; })), 0.3]] });
    for (const k of [1, -1]) { const o = h.L([k * 0.27, -0.03, -0.06]), d = h.dir(unit([k, 0.25, -0.3])); c.sweep([add(o, d, -0.04), add(o, d, 0.1), add(add(o, d, 0.2), up, 0.02)], [0.035, 0.07, 0.004], [0.02, 0.018, 0.002], { up: h.dir(front), sides: 7, rings: 6, keel: 0.3, paint: [[0.65, TRIM], [1, 0.3]], bone: (p) => [k * clamp(len(...sub(p, o)) * 4.4), 0, 1, 0] }); }
    // Tongue, forked at the end.
    const tb = () => [0, 0, -0.8, 0]; c.sweep([h.L([0, -0.125, 0.2]), h.L([0, -0.13, 0.3]), h.L([0.0, -0.18, 0.37])], [0.032, 0.03, 0.022], [0.01, 0.009, 0.007], { sides: 6, rings: 4, paint: TONGUE, bone: tb });
    for (const [a, l] of [[-0.7, 0.16], [0.7, 0.16], [0, 0.22]]) { const o = pts[0], d = unit([0.1 + a, 1, -0.05]); c.sweep([add(o, d, -0.04), add(o, d, l * 0.5), add(o, d, l)], [0.022, 0.055, 0.003], [0.018, 0.016, 0.002], { up: front, sides: 6, rings: 5, paint: [[0.6, TRIM], [1, 0.3]], bone: () => [0, 1, 0, 0] }); }
    return { c, hinge: { wing: h.L([0.27, -0.03, -0.06]), neck: curve(line, 0.76), tail: curve(line, 0.32), jaw: h.hinge } };
  },
};

/** The explorer: a small cat in a hooded cloak, with a staff, a lamp and a rolled map. */
export const explorer = () => {
  const O = [0, 0.66, 0.02], tail = [[0, 0.14, -0.2], [-0.14, 0.08, -0.32], [-0.32, 0.12, -0.3], [-0.38, 0.26, -0.24]];
  const cloak = (p) => { const a = Math.atan2(p[2], p[0]), r = len(p[0], p[2] - 0.0), y = clamp(p[1] / 0.5), wide = 0.29 - 0.17 * y ** 0.75 + 0.014 * Math.cos(a * 9) * (1 - y); let d = smax((r - wide) * 0.82, p[1] - 0.5, 0.06); d = smax(d, 0.045 + 0.018 * Math.cos(a * 9) - p[1], 0.02); return d; };
  const hood = (p) => { const m = flip(p); let d = ell(p[0], p[1] - O[1], p[2] - O[2] + 0.015, 0.235, 0.21, 0.225); d = smin(d, limb(m, [[0.13, 0.8, 0.0], [0.2, 0.98, -0.02]], [0.09, 0.016]), 0.03); d = smin(d, limb(p, [[0, 0.72, -0.16], [0, 0.72, -0.27]], [0.1, 0.03]), 0.05); return smax(d, -ell(p[0], p[1] - 0.64, p[2] - 0.25, 0.196, 0.165, 0.15), 0.02); };
  const face = (p) => { let d = ell(p[0], p[1] - 0.64, p[2] - 0.035, 0.2, 0.17, 0.18); const m = flip(p); d = smin(d, ell(m[0] - 0.034, p[1] - 0.59, p[2] - 0.2, 0.045, 0.034, 0.035), 0.02); return d; };
  const hands = (p) => { const m = flip(p); let d = limb(m, [[0.16, 0.36, 0.1], [0.245, 0.33, 0.165]], [0.045, 0.052]); d = Math.min(d, ell(m[0] - 0.09, m[1] - 0.04, m[2] - 0.13, 0.07, 0.05, 0.1)); return smin(d, limb(p, tail, [0.05, 0.05, 0.045, 0.035]), 0.02); };
  const c = new Clay(); c.body = (p) => Math.min(cloak(p), hood(p));
  c.field = (p) => { const z = step01(0.42, 0.56, p[1]), t = along(p, tail), y = p[2] < -0.16 && t.d < 0.08 ? t.t : 0; return [0, y, z, 0.35 * step01(0.05, 0.3, p[1]) * (1 - z) * (1 - y)]; };
  c.skin(cloak, [-0.34, -0.02, -0.34], [0.34, 0.54, 0.34], 0.013, 1000, { paint: TRIM, cuts: [[(p) => p[1] - 0.095 - 0.018 * Math.cos(Math.atan2(p[2], p[0]) * 9), 0.3]] });
  c.skin(hood, [-0.3, 0.4, -0.34], [0.3, 1.0, 0.3], 0.013, 1300, { paint: TRIM, care: (p) => (p[2] > 0.1 ? 3 : 1), cuts: [[(p) => ell(p[0], p[1] - 0.64, p[2] - 0.25, 0.216, 0.185, 0.15), 0.3], [(p) => { const m = flip(p); return Math.max(cap(m, [0.14, 0.81, 0.07], [0.197, 0.94, 0.0], 0.058, 0.01), -p[2]); }, 0.3]] });
  c.skin(face, [-0.22, 0.45, -0.1], [0.22, 0.83, 0.26], 0.012, 700, { cuts: [[(p) => Math.max(ell(p[0], p[1] - 0.585, p[2] - 0.2, 0.1, 0.055, 0.09), 0), 0.46], [(p) => { const x = Math.abs(p[0]); return Math.max(Math.abs(((p[0] / 0.05) % 1 + 1.5) % 1 - 0.5) * 0.05 - 0.012, x - 0.085, 0.725 + x * 0.35 - p[1], -p[2]); }, TRIM]] });
  c.skin(hands, [-0.46, -0.03, -0.42], [0.34, 0.48, 0.26], 0.013, 700, {});
  for (const k of [1, -1]) c.eye([k * 0.088, 0.645, 0.158], 0.058, [k * 0.18, 0.12, 1], { tall: 1.2, iris: 1.05 });
  c.sweep([[0, 0.612, 0.222], [0, 0.606, 0.246]], [0.02, 0.004], [0.014, 0.003], { sides: 6, rings: 2, paint: DARK });
  for (const k of [1, -1]) c.sweep([[k * 0.002, 0.592, 0.242], [k * 0.028, 0.573, 0.242], [k * 0.058, 0.587, 0.225]], [0.006, 0.0065, 0.003], [0.006, 0.0065, 0.003], { up: front, sides: 5, rings: 5, paint: MOUTH });
  // Scarf, staff with a crook, the lamp that hangs from it, and the map on its back.
  c.sheet((u, v) => { const a = u * Math.PI * 2, b = v * Math.PI * 2, r = 0.14 + 0.04 * Math.cos(b); return [Math.cos(a) * r, 0.47 + 0.035 * Math.sin(b) + 0.012 * Math.sin(a * 2), 0.02 + Math.sin(a) * r]; }, 14, 6, { paint: 0.4, wrap: true, bury: null, bone: () => [0, 0, 0, 0.2], out: (p) => { const a = Math.atan2(p[2] - 0.02, p[0]); return sub(p, [Math.cos(a) * 0.15, 0.47, 0.02 + Math.sin(a) * 0.15]); } });
  const still = () => [0, 0, 0, 0], X = 0.27, Z = 0.17; c.sweep([[X, 0, Z], [X, 0.5, Z], [X, 0.98, Z], [X + 0.03, 1.08, Z], [X + 0.11, 1.08, Z + 0.02], [X + 0.12, 1.01, Z + 0.03]], [0.022, 0.022, 0.024, 0.024, 0.02, 0.012], [0.022, 0.022, 0.024, 0.024, 0.02, 0.012], { up: front, sides: 6, rings: 14, paint: DARK, bone: still });
  const l = [X + 0.12, 0.88, Z + 0.03], barrel = (r0, r1, y0, y1, paint) => c.sweep([add(l, up, y0), add(l, up, (y0 + y1) / 2), add(l, up, y1)], [r0, (r0 + r1) / 2 + 0.004, r1], [r0, (r0 + r1) / 2 + 0.004, r1], { up: front, sides: 6, rings: 3, paint, bone: still });
  barrel(0.05, 0.042, -0.055, 0.045, GLOW); barrel(0.002, 0.06, -0.075, -0.066, DARK); barrel(0.06, 0.05, -0.066, -0.05, DARK); barrel(0.062, 0.002, 0.04, 0.1, DARK); barrel(0.008, 0.008, 0.08, 0.14, DARK);
  c.sweep([[-0.17, 0.3, -0.2], [0.17, 0.46, -0.2]], [0.045, 0.045], [0.045, 0.045], { sides: 8, rings: 2, paint: 0.46 }); for (const s of [0, 1]) c.sweep([[-0.17 + 0.34 * s, 0.3 + 0.16 * s, -0.2], [-0.17 + 0.34 * s + (s ? 0.004 : -0.004), 0.3 + 0.16 * s, -0.2]], [0.045, 0.012], [0.045, 0.012], { sides: 8, rings: 1, paint: 0.2 });
  return { c, hinge: { wing: [0, 0.5, 0], neck: [0, 0.46, 0], tail: tail[0], jaw: [0, 0.6, 0.1] } };
};
