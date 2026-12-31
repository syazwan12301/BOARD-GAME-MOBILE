// Bakes the cats: smooth SDF -> surface nets mesh -> quantised base64. No dependencies.
// Units: one board square = 1. Cats face +z, stand on y = 0.
import { writeFileSync } from 'node:fs';
import { cap, ell, grad, len, limb, mesh, occlusion, smax, smin } from './sdf.mjs';

/** Head, in its own space: +z is the nose. Keep in step with catFrag. */
export const HEADS = {
  kitten: { c: [0, 0.285, 0.17], tilt: 0.42, s: 0.98 },
  cat: { c: [0, 0.675, 0.1], tilt: 0.3, s: 1.06 },
};
const toHead = (h, x, y, z) => {
  const c = Math.cos(h.tilt), s = Math.sin(h.tilt), Y = y - h.c[1], Z = z - h.c[2];
  return [(x - h.c[0]) / h.s, (Y * c - Z * s) / h.s, (Y * s + Z * c) / h.s];
};
/** Skull, cheeks, a short muzzle that really sticks out, and ears set on top of the skull. */
function head(h) {
  return (x, y, z) => {
    const [px, v, w] = toHead(h, x, y, z), u = Math.abs(px);
    let d = ell(u, v - 0.005, w, 0.212, 0.172, 0.185);
    d = smin(d, ell(u - 0.1, v + 0.055, w - 0.05, 0.105, 0.088, 0.105), 0.09);
    d = smin(d, ell(u - 0.026, v + 0.06, w - 0.178, 0.044, 0.034, 0.036), 0.05);
    d = smin(d, ell(u, v + 0.092, w - 0.155, 0.036, 0.022, 0.03), 0.04);
    // Ear: a cone flattened front to back, leaning a touch forward and out.
    const ew = w - 0.03 - (v - 0.1) * 0.12;
    const ear = cap([u, v, ew * 1.6], [0.118, 0.105, 0], [0.165, 0.245, 0], 0.08, 0.02) / 1.45;
    const cup = cap([u - 0.004, v, (ew - 0.055) * 1.6], [0.122, 0.13, 0], [0.163, 0.225, 0], 0.052, 0.008) / 1.45;
    return smin(d, smax(ear, -cup, 0.015), 0.035) * h.s;
  };
}
const chain = (p, pts, r0, r1) => pts.slice(1).reduce((d, q, i) => {
  const n = pts.length - 1, at = (t) => r0 + (r1 - r0) * t;
  return smin(d, cap(p, pts[i], q, at(i / n), at((i + 1) / n)), 0.03);
}, 9);

/**
 * Play bow. Elbows and forearms flat on the floor, chest just above them, spine climbing to a high
 * pelvis, hind legs standing with knee forward and hock back, tail rising from the end of the spine.
 */
function kittenShape() {
  const hd = head(HEADS.kitten);
  return (x, y, z) => {
    const p = [x, y, z], m = [Math.abs(x), y, z];
    let d = limb(p, [[0, 0.165, 0.05], [0, 0.205, -0.08], [0, 0.285, -0.2], [0, 0.335, -0.29]], [0.112, 0.112, 0.112, 0.118], 0.06);
    d = smin(d, limb(p, [[0, 0.185, 0.06], [0, 0.25, 0.12]], [0.1, 0.1]), 0.05);                       // neck
    d = smin(d, limb(m, [[0.082, 0.17, 0.045], [0.108, 0.058, 0.03], [0.108, 0.045, 0.27]], [0.068, 0.05, 0.041]), 0.045); // shoulder, elbow, wrist
    d = smin(d, ell(m[0] - 0.108, y - 0.04, z - 0.335, 0.05, 0.04, 0.062), 0.025);
    d = smin(d, limb(m, [[0.07, 0.32, -0.275], [0.115, 0.195, -0.195]], [0.108, 0.078]), 0.06);           // hip to knee
    d = smin(d, limb(m, [[0.115, 0.2, -0.19], [0.112, 0.115, -0.315], [0.112, 0.045, -0.285]], [0.07, 0.048, 0.042], 0.035), 0.045); // knee, hock, foot
    d = smin(d, ell(m[0] - 0.112, y - 0.036, z + 0.245, 0.046, 0.036, 0.064), 0.025);
    d = smin(d, limb(p, [[0, 0.385, -0.375], [0, 0.5, -0.44], [0.012, 0.61, -0.45], [0.045, 0.7, -0.41]], [0.05, 0.043, 0.041, 0.038]), 0.05);
    return smax(smin(d, hd(x, y, z), 0.045), -y, 0.02);
  };
}
/**
 * Sitting. Pelvis on the floor at the back, spine sloping up to the shoulders, neck carrying the head
 * forward, forelegs straight columns under the shoulders, folded hind legs with the whole foot down.
 */
function catShape() {
  const hd = head(HEADS.cat);
  return (x, y, z) => {
    const p = [x, y, z], m = [Math.abs(x), y, z];
    let d = limb(p, [[0, 0.19, -0.17], [0, 0.31, -0.115], [0, 0.42, -0.02]], [0.185, 0.17, 0.15], 0.08);
    d = smin(d, ell(x, y - 0.4, z - 0.03, 0.135, 0.15, 0.13), 0.06);                                    // rib cage
    d = smin(d, limb(p, [[0, 0.45, 0.0], [0, 0.575, 0.06]], [0.125, 0.115]), 0.06);                     // neck
    d = smin(d, limb(m, [[0.09, 0.4, 0.055], [0.092, 0.24, 0.06], [0.078, 0.075, 0.115]], [0.076, 0.056, 0.043]), 0.045); // shoulder, elbow, wrist
    d = smin(d, ell(m[0] - 0.078, y - 0.04, z - 0.155, 0.052, 0.04, 0.062), 0.025);
    d = smin(d, limb(m, [[0.12, 0.2, -0.19], [0.185, 0.185, 0.015]], [0.135, 0.09]), 0.05);             // thigh, up to a bent knee
    d = smin(d, limb(m, [[0.185, 0.16, 0.02], [0.18, 0.055, -0.14]], [0.075, 0.045]), 0.03);            // shin folded back to the hock
    d = smin(d, limb(m, [[0.18, 0.042, -0.14], [0.195, 0.04, 0.06]], [0.042, 0.042]), 0.025);           // foot flat on the floor
    d = smin(d, ell(m[0] - 0.198, y - 0.038, z - 0.095, 0.05, 0.038, 0.058), 0.025);
    d = smin(d, limb(p, [[0, 0.09, -0.32], [0.17, 0.056, -0.385], [0.32, 0.05, -0.27], [0.365, 0.05, -0.06], [0.325, 0.05, 0.13], [0.24, 0.05, 0.235]], [0.056, 0.05, 0.048, 0.046, 0.044, 0.04]), 0.03);
    return smax(smin(d, hd(x, y, z), 0.05), -y, 0.02);
  };
}
/** How long the fur is here, 0..1: none on eyes, nose and inner ears, short on face and paws, a ruff on the chest. */
function furLength(kind, [x, y, z]) {
  const h = HEADS[kind], [px, v, w] = toHead(h, x, y, z), u = Math.abs(px);
  const step = (a, b, t) => { const q = Math.min(1, Math.max(0, (t - a) / (b - a))); return q * q * (3 - 2 * q); };
  let f = 0.35 + 0.65 * step(0.02, 0.1, y);
  if (len(px * 0.85, v, w * 0.9) < 0.24 || v > 0.1) {
    f = 0.9 - 0.45 * step(0.02, 0.13, w);
    f *= Math.max(step(0.048, 0.066, len(u - 0.098, (v + 0.006) * 0.84)), step(0.08, 0.04, w)); // eyes
    f *= Math.max(step(0.045, 0.075, len(u, v + 0.052)), step(0.08, 0.04, w));         // nose and mouth
    f *= 1 - step(0.09, 0.13, v) * step(0.05, 0.09, u) * (w > 0.03 ? 1 : 0.45);        // ears
  }
  return Math.min(1, Math.max(0, f));
}
/** Whiskers: thin three-sided spikes, appended to the skin mesh and flagged. */
function whiskers(kind, m) {
  const h = HEADS[kind], c = Math.cos(h.tilt), s = Math.sin(h.tilt), flags = new Map();
  const back = ([u, v, w]) => [u * h.s, (v * c + w * s) * h.s + h.c[1], (-v * s + w * c) * h.s + h.c[2]];
  for (const side of [-1, 1]) for (const [v0, v1] of [[-0.036, -0.022], [-0.062, -0.074]]) {
    const pts = [[0.15, v0, 0.12], [0.225, (v0 + v1) / 2, 0.115], [0.295, v1, 0.08]].map(([u, v, w]) => [u * side, v, w]);
    const base = m.pos.length / 3;
    pts.forEach((q, i) => { const r = [0.003, 0.0026, 0.0008][i]; for (let k = 0; k < 3; k++) { const a = (k / 3) * Math.PI * 2; flags.set(m.pos.length / 3, 1); m.pos.push(...back([q[0], q[1] + Math.cos(a) * r, q[2] + Math.sin(a) * r])); } });
    for (let i = 0; i < 2; i++) for (let k = 0; k < 3; k++) { const a = base + i * 3 + k, b = base + i * 3 + ((k + 1) % 3); m.idx.push(a, b, a + 3, b, b + 3, a + 3, b, a, a + 3, b + 3, b, a + 3); }
  }
  return flags;
}
const ball = () => (x, y, z) => len(x, y, z) - 0.5;

const out = {};
const KIT = [[-0.34, -0.05, -0.54], [0.34, 0.8, 0.46]], CAT = [[-0.34, -0.05, -0.48], [0.46, 1.04, 0.4]];
for (const [name, kind, f, [lo, hi], step] of [
  ['kitten', 'kitten', kittenShape(), KIT, 0.0145],
  ['cat', 'cat', catShape(), CAT, 0.018],
  ['kittenFur', 'kitten', kittenShape(), KIT, 0.024], // coarser: drawn once per fur layer
  ['catFur', 'cat', catShape(), CAT, 0.031],
  ['ball', '', ball(), [[-0.6, -0.6, -0.6], [0.6, 0.6, 0.6]], 0.15],
]) {
  const fur = name.endsWith('Fur'), m = mesh(f, lo, hi, step);
  const flags = kind && !fur ? whiskers(kind, m) : new Map();
  const nv = m.pos.length / 3;
  if (nv > 65535) throw new Error('too many vertices');
  const v = new Int16Array(nv * 8);
  for (let i = 0; i < nv; i++) {
    const p = m.pos.slice(i * 3, i * 3 + 3), n = flags.has(i) ? [0, 0.7, 0.7] : grad(f, p);
    const extra = fur ? furLength(kind, p) : flags.has(i) ? 1 : 0; // fur length, or whisker flag
    v.set([...p.map((x) => Math.round(x * 16384)), Math.round((kind && !flags.has(i) ? occlusion(f, p, n) : 1) * 16384), ...n.map((x) => Math.round(x * 32767)), Math.round(extra * 32767)], i * 8);
  }
  out[name] = { v: Buffer.from(v.buffer).toString('base64'), i: Buffer.from(new Uint16Array(m.idx).buffer).toString('base64') };
  console.log(name, nv, 'verts', m.idx.length / 3, 'tris');
}
writeFileSync(new URL('../src/games/kucing/three/meshes.json', import.meta.url), JSON.stringify(out));
