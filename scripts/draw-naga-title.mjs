// Draws the title lettering of Gua Naga. Every letter is a few horn-shaped strokes of our own; the script joins them,
// finds the outline and splits the surface into lit and shaded facets, as if cut from gold.
// Run: node scripts/draw-naga-title.mjs [preview.svg]   Writes src/games/naga/ui/cinema/letters.ts
import { writeFileSync } from 'node:fs';
import { smin } from './sdf.mjs';

/** Strokes as [x, y, half width]; the base line is y = 0, capitals reach -100. */
const glyphs = {
  G: { w: 91, s: [
    [[70, -76, 1], [62, -90, 5.5], [44, -98, 8.5], [22, -88, 11.5], [9, -60, 14], [13, -26, 13.5], [34, -7, 11], [56, -9, 10], [68, -26, 9.5], [69, -43, 8]],
    [[38, -47, 1], [54, -45, 6.5], [70, -46, 7.5], [88, -54, 0.8]],
    [[26, -90, 9], [12, -102, 6], [6, -122, 0.6]]] },
  u: { w: 76, s: [
    [[-6, -73, 0.6], [6, -63, 7], [9, -42, 10.5], [11, -18, 10], [24, -5, 8], [40, -10, 6], [52, -26, 4]],
    [[42, -74, 0.6], [53, -62, 7], [55, -40, 10], [55, -16, 10], [62, -3, 6.5], [76, -9, 0.6]]] },
  a: { w: 75, s: [
    [[50, -52, 4], [34, -64, 6.5], [15, -54, 9], [7, -33, 11], [14, -11, 9.5], [30, -5, 7], [44, -15, 6], [52, -32, 5]],
    [[42, -76, 0.6], [53, -62, 6.5], [54, -40, 10], [54, -16, 10], [61, -3, 6.5], [74, -9, 0.6]]] },
  N: { w: 95, s: [
    [[-8, -104, 0.6], [8, -94, 7], [14, -72, 11], [13, -30, 11], [10, -6, 9], [0, 6, 0.8]],
    [[8, -95, 6], [26, -72, 11], [48, -34, 11.5], [68, 2, 7], [72, 10, 0.8]],
    [[68, 0, 6], [71, -30, 8.5], [72, -68, 9.5], [77, -98, 6.5], [92, -122, 0.6]]] },
  g: { w: 76, s: [
    [[50, -52, 4], [34, -64, 6.5], [15, -54, 9], [7, -33, 11], [14, -12, 9.5], [30, -6, 7], [44, -15, 6], [52, -32, 5]],
    [[42, -76, 0.6], [53, -62, 6.5], [54, -38, 10], [55, -4, 10], [48, 24, 9], [27, 36, 7.5], [2, 34, 5], [-16, 25, 3]],
    [[-14, 27, 3], [-19, 21, 6.5], [-27, 8, 0.6]], [[-12, 27, 4], [-20, 26, 5], [-34, 29, 0.6]]] },
};

const catmull = (p, n = 9) => {
  const at = (i) => p[Math.max(0, Math.min(p.length - 1, i))], out = [];
  for (let i = 0; i < p.length - 1; i++) for (let q = 0; q < n; q++) {
    const t = q / n, [a, b, c, d] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
    out.push(b.map((_, k) => 0.5 * (2 * b[k] + (c[k] - a[k]) * t + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * t * t + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * t ** 3)));
  }
  return [...out, p.at(-1)];
};
const H = 0.75, X0 = -40, Y0 = -136, W = 212, T = 260; // the grid
const grid = (f) => { const v = new Float32Array(W * T); for (let j = 0; j < T; j++) for (let i = 0; i < W; i++) v[j * W + i] = f(X0 + i * H, Y0 + j * H, i, j); return v; };
const blur = (v, times) => { for (; times; times--) { const o = v; v = grid((_x, _y, i, j) => { let s = 0; for (let b = -1; b < 2; b++) for (let a = -1; a < 2; a++) s += o[Math.min(T - 1, Math.max(0, j + b)) * W + Math.min(W - 1, Math.max(0, i + a))]; return s / 9; }); } return v; };

/** Closed loops where the field crosses zero, inside being below it. */
function loops(v) {
  const next = new Map(), key = (p) => `${p[0].toFixed(3)},${p[1].toFixed(3)}`;
  for (let j = 0; j < T - 1; j++) for (let i = 0; i < W - 1; i++) {
    const c = [[i, j], [i + 1, j], [i + 1, j + 1], [i, j + 1]], d = c.map(([a, b]) => v[b * W + a]), cut = [];
    for (let e = 0; e < 4; e++) { const a = d[e], b = d[(e + 1) % 4]; if (a < 0 !== b < 0) { const t = a / (a - b), p = c[e], q = c[(e + 1) % 4]; cut.push({ p: [X0 + H * (p[0] + (q[0] - p[0]) * t), Y0 + H * (p[1] + (q[1] - p[1]) * t)], out: a < 0 }); } }
    for (let e = 0; e < cut.length; e++) if (cut[e].out) { const to = cut[(e + 1) % cut.length]; next.set(key(cut[e].p), { p: cut[e].p, to: key(to.p) }); }
  }
  const all = [];
  while (next.size) { const start = next.keys().next().value, l = []; let k = start; while (next.has(k)) { const n = next.get(k); next.delete(k); l.push(n.p); k = n.to; } all.push(l); }
  return all;
}
const area = (l) => Math.abs(l.reduce((s, p, i) => { const q = l[(i + 1) % l.length]; return s + p[0] * q[1] - p[1] * q[0]; }, 0) / 2);
function thin(l, tol) { // Douglas-Peucker on a ring, cut at its two far ends
  const far = l.reduce((b, p, i) => (Math.hypot(p[0] - l[0][0], p[1] - l[0][1]) > Math.hypot(l[b][0] - l[0][0], l[b][1] - l[0][1]) ? i : b), 0);
  const cut = (a) => {
    if (a.length < 3) return a; const p = a[0], q = a.at(-1), m = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1; let best = 0, at = 0;
    a.forEach((r, i) => { const d = Math.abs((q[0] - p[0]) * (p[1] - r[1]) - (p[0] - r[0]) * (q[1] - p[1])) / m; if (d > best) { best = d; at = i; } });
    return best < tol ? [p, q] : [...cut(a.slice(0, at + 1)).slice(0, -1), ...cut(a.slice(at))];
  };
  return [...cut(l.slice(0, far + 1)).slice(0, -1), ...cut([...l.slice(far), l[0]]).slice(0, -1)];
}
const n1 = (v) => String(Math.round(v * 10) / 10);
/** Curves through the middles of the edges; sharp corners stay sharp. */
function path(ls, tol, least) {
  return ls.filter((l) => area(l) > least).map((l) => {
    const p = thin(l, tol), mid = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]; let d = '';
    p.forEach((c, i) => {
      const a = p[(i + p.length - 1) % p.length], b = p[(i + 1) % p.length], m0 = mid(a, c), m1 = mid(c, b);
      const u = [c[0] - a[0], c[1] - a[1]], w = [b[0] - c[0], b[1] - c[1]], cos = (u[0] * w[0] + u[1] * w[1]) / (Math.hypot(...u) * Math.hypot(...w));
      if (!i) d += `M${n1(m0[0])} ${n1(m0[1])}`;
      d += cos < 0.2 ? `L${n1(c[0])} ${n1(c[1])}L${n1(m1[0])} ${n1(m1[1])}` : `Q${n1(c[0])} ${n1(c[1])} ${n1(m1[0])} ${n1(m1[1])}`;
    });
    return `${d}Z`;
  }).join('');
}

const out = {};
for (const [ch, g] of Object.entries(glyphs)) {
  const bones = g.s.map((s) => catmull(s));
  const ink = grid((x, y) => bones.reduce((all, b) => {
    let d = 99;
    for (let i = 1; i < b.length; i++) { const p = b[i - 1], q = b[i], ax = q[0] - p[0], ay = q[1] - p[1], t = Math.min(1, Math.max(0, ((x - p[0]) * ax + (y - p[1]) * ay) / (ax * ax + ay * ay || 1))); d = Math.min(d, Math.hypot(x - p[0] - ax * t, y - p[1] - ay * t) - Math.max(0.5, p[2] + (q[2] - p[2]) * t)); }
    return smin(all, d, 4);
  }, 99));
  const rim = loops(ink), pts = rim.flat();
  // How deep inside the letter, measured from its real edge, then smoothed a little so the facets have clean borders.
  const deep = blur(grid((x, y, i, j) => (ink[j * W + i] > 3 ? -3 : pts.reduce((m, p) => Math.min(m, Math.hypot(p[0] - x, p[1] - y)), 99) * (ink[j * W + i] < 0 ? 1 : -1))), 4);
  const face = (test) => blur(grid((x, y, i, j) => {
    if (i < 1 || j < 1 || i > W - 2 || j > T - 2 || ink[j * W + i] > -0.1) return 1;
    const gx = deep[j * W + i + 1] - deep[j * W + i - 1], gy = deep[(j + 1) * W + i] - deep[(j - 1) * W + i], m = Math.hypot(gx, gy) || 1;
    return test((gx * 0.55 + gy * 0.83) / m, deep[j * W + i]);
  }), 1);
  out[ch] = { w: g.w, d: path(rim, 0.22, 8), lit: path(loops(face((l) => 0.3 - l)), 0.4, 6), dark: path(loops(face((l) => l + 0.3)), 0.4, 6) };
}
writeFileSync('src/games/naga/ui/cinema/letters.ts', `/** Written by scripts/draw-naga-title.mjs: outline, lit facets and shaded facets of each letter. The base line is y = 0. */\nexport const letters = {\n${Object.entries(out).map(([k, v]) => `  ${k}: { w: ${v.w}, d: '${v.d}', lit: '${v.lit}', dark: '${v.dark}' },`).join('\n')}\n} as const;\n`);
console.log(JSON.stringify(out).length, 'bytes');
if (process.argv[2]) {
  let x = 0; const row = [...'GuaNaga'].map((c) => { const s = `<g transform="translate(${x} 0)">`; x += out[c].w; return { s, c }; });
  const each = (f) => row.map(({ s, c }) => `${s}${f(out[c])}</g>`).join('');
  writeFileSync(process.argv[2], `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-30 -140 590 200" width="1770" height="600"><defs><linearGradient id="g" gradientUnits="userSpaceOnUse" x1="0" y1="-110" x2="0" y2="30"><stop offset="0" stop-color="#FFD98A"/><stop offset=".55" stop-color="#E9B85C"/><stop offset="1" stop-color="#B9742B"/></linearGradient></defs><rect x="-30" y="-140" width="590" height="200" fill="#43305E"/>${each((l) => `<path d="${l.d}" fill="#1C1424" stroke="#1C1424" stroke-width="11" stroke-linejoin="round" transform="translate(0 4)"/>`)}${each((l) => `<path d="${l.d}" fill="url(#g)" stroke="#8C5A22" stroke-width="3"/><path d="${l.dark}" fill="#A8662A"/><path d="${l.lit}" fill="#FFEDBE"/>`)}</svg>`);
}
