// Looks at Gua Naga's figures with a small lit shader of its own, and plays their acts.
// Usage: node scripts/preview-dragons.mjs <outDir> turn [name ...]        four sides of each
//                                                  board [name ...]       from the height of the board, large and at the size on a phone
//                                                  faces [name ...]       the heads, close
//                                                  shapes [name ...]      black shapes 80 px large from the height of the board, also three times as large
//                                                  play <act|all> [name ...]   a film strip, twelve frames each; idle shows twelve seconds
//                                                  still                  measures that every act starts and ends in the idle pose
import { createRequire } from 'node:module';
import { execSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
const { chromium } = createRequire('/')('playwright');
const [out, what = 'turn', ...rest] = process.argv.slice(2), root = process.cwd();
writeFileSync(`${out}/preview-entry.ts`, `export * from '${root}/src/games/naga/three/rig'; import raw from '${root}/src/games/naga/three/meshes.json'; import { bytes } from '${root}/src/three/bytes'; export { coats } from '${root}/src/games/naga/cards'; export { raw, bytes };`);
execSync(`npx --yes esbuild ${out}/preview-entry.ts --bundle --format=iife --global-name=T --loader:.json=json --outfile=${out}/preview.js --log-level=error`, { stdio: 'inherit' });
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] }), p = await b.newPage();
p.on('console', (m) => { if (!m.text().includes('GPU stall')) console.log(m.text()); }); p.on('pageerror', (e) => console.log('ERR', e.message));
await p.addScriptTag({ content: readFileSync(`${out}/preview.js`, 'utf8') });
await p.evaluate(() => {
  const VERT = `#version 300 es
precision highp float;
layout(location=0) in vec4 aPos; layout(location=1) in vec4 aNor; layout(location=2) in vec4 aBone;
uniform mat4 uVP; uniform vec4 uAct; uniform float uTime, uYaw; out vec3 vP, vN, vO; out float vAo; flat out float vW; out float vS;
${T.rigGlsl}
void main() { vec3 p = aPos.xyz * 16.0, n = aNor.xyz; vO = p; rig(p, n, aBone, uAct, uTime); float c = cos(uYaw), s = sin(uYaw); p.xz = mat2(c, -s, s, c) * p.xz; n.xz = mat2(c, -s, s, c) * n.xz; vP = p; vN = n; vAo = aPos.w; vS = aNor.w; vW = aNor.w; gl_Position = uVP * vec4(p, 1.0); }`;
  const FRAG = `#version 300 es
precision highp float;
in vec3 vP, vN, vO; in float vAo, vS; flat in float vW; uniform vec3 uEye, uA, uB, uC; uniform float uFlat; out vec4 o;
void main() {
  if (uFlat > 1.5) { o = vec4(0.0, 0.0, 0.0, 1.0); return; }
  if (uFlat > 0.5) { float r = length(vO.xz); o = vec4(mix(vec3(0.20, 0.13, 0.27), vec3(0.42, 0.31, 0.45), smoothstep(1.6, 0.2, r)) * mix(0.55, 1.0, smoothstep(0.15, 0.8, r)), 1.0); return; }
  vec3 V = normalize(uEye - vP), N = normalize(vN); if (dot(N, V) < 0.0) N = -N;
  vec3 c = vS < 0.56 ? mix(uA, uB, smoothstep(0.04, 0.42, vS)) : vW < 0.72 ? uC : vW < 0.775 ? mix(vec3(0.95, 0.62, 0.12), vec3(0.6, 0.22, 0.05), smoothstep(0.0, 0.1, 0.05)) : vW < 0.835 ? vec3(0.10, 0.06, 0.12) : vW < 0.87 ? vec3(0.85, 0.32, 0.38) : vW < 0.92 ? vec3(0.95, 0.88, 0.74) : vW < 0.97 ? vec3(0.99, 0.97, 0.93) : vec3(1.0, 0.8, 0.35);
  c *= c; vec3 L = normalize(vec3(-0.55, 0.62, 0.6)); float d = dot(N, L), key = smoothstep(-0.12, 0.75, d) * mix(0.45, 1.0, vAo), sky = 0.5 + 0.5 * N.y, rim = pow(1.0 - max(dot(N, V), 0.0), 3.0) * smoothstep(-0.2, 0.7, dot(N, normalize(vec3(0.6, 0.5, -0.7))));
  vec3 col = c * (vec3(1.55, 1.25, 0.92) * key + mix(vec3(0.22, 0.15, 0.22), vec3(0.36, 0.33, 0.56), sky) * vAo) + vec3(0.75, 0.6, 1.0) * rim * 0.55 * vAo;
  float shiny = vW > 0.81 && vW < 0.87 ? 0.05 : vW > 0.72 ? 1.0 : 0.16; col += shiny * 0.5 * pow(max(dot(N, normalize(L + V)), 0.0), vW > 0.72 && vW < 0.81 ? 60.0 : 22.0) * vAo;
  if (vW > 0.97) col = vec3(1.2, 0.85, 0.35);
  col = col / (1.0 + 0.22 * col); o = vec4(sqrt(col), 1.0);
}`;
  const mul = (a, b) => { const o = new Float32Array(16); for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) for (let k = 0; k < 4; k++) o[j * 4 + i] += a[k * 4 + i] * b[j * 4 + k]; return o; };
  window.studio = (w, h) => {
    const c = document.createElement('canvas'); c.width = w; c.height = h; const gl = c.getContext('webgl2', { preserveDrawingBuffer: true, antialias: true }), P = gl.createProgram();
    for (const [t, s] of [[gl.VERTEX_SHADER, VERT], [gl.FRAGMENT_SHADER, FRAG]]) { const q = gl.createShader(t); gl.shaderSource(q, s); gl.compileShader(q); if (!gl.getShaderParameter(q, gl.COMPILE_STATUS)) console.log(gl.getShaderInfoLog(q)); gl.attachShader(P, q); }
    gl.transformFeedbackVaryings(P, ['vP', 'vN'], gl.INTERLEAVED_ATTRIBS); gl.linkProgram(P); if (!gl.getProgramParameter(P, gl.LINK_STATUS)) console.log(gl.getProgramInfoLog(P)); gl.useProgram(P); gl.enable(gl.DEPTH_TEST);
    const U = (n) => gl.getUniformLocation(P, n), got = {}, rgb = (x) => [1, 3, 5].map((i) => parseInt(x.slice(i, i + 2), 16) / 255);
    const get = (name) => got[name] ??= (() => { const m = T.raw[name], vao = gl.createVertexArray(); gl.bindVertexArray(vao); const buf = (d, t = gl.ARRAY_BUFFER) => { gl.bindBuffer(t, gl.createBuffer()); gl.bufferData(t, d, gl.STATIC_DRAW); }; buf(T.bytes(m.v)); for (const i of [0, 1]) { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, 4, gl.SHORT, true, 16, i * 8); } buf(T.bytes(m.r)); gl.enableVertexAttribArray(2); gl.vertexAttribPointer(2, 4, gl.BYTE, true, 0, 0); const idx = T.bytes(m.i); buf(idx, gl.ELEMENT_ARRAY_BUFFER); return { vao, n: idx.length / 2, nv: T.bytes(m.r).length / 4 }; })();
    const floor = (() => { const vao = gl.createVertexArray(); gl.bindVertexArray(vao); gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-0.2, -0.0003, -0.2, 1, 0.2, -0.0003, -0.2, 1, -0.2, -0.0003, 0.2, 1, 0.2, -0.0003, 0.2, 1]), gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 4, gl.FLOAT, false, 0, 0); return vao; })();
    const setup = (name, act, time, yaw) => { gl.uniform4f(U('uAct'), ...act); gl.uniform1f(U('uTime'), time); gl.uniform1f(U('uYaw'), yaw); for (const [u, ...v] of T.hingesOf(name)) gl.uniform3f(U(u), ...v); };
    return { c, gl,
      draw(name, { coat = 0, yaw = 0, high = 0.2, tall = 0.72, size = 0.95, act = [0, 0, 0, 0], time = 0, paint, shape = false, aside = 0 } = {}) {
        const back = 8, t = size / back, cp = Math.cos(high), sp = Math.sin(high), eye = [aside, tall + sp * back, cp * back], R = [1, 0, 0], u = [0, cp, -sp], f = [0, -sp, -cp], d = (a) => -(a[0] * eye[0] + a[1] * eye[1] + a[2] * eye[2]);
        const V = new Float32Array([R[0], u[0], -f[0], 0, R[1], u[1], -f[1], 0, R[2], u[2], -f[2], 0, d(R), d(u), -d(f), 1]), n = 3, F = 16, Q = new Float32Array([h / w / t, 0, 0, 0, 0, 1 / t, 0, 0, 0, 0, -(F + n) / (F - n), -1, 0, 0, (-2 * F * n) / (F - n), 0]);
        gl.viewport(0, 0, w, h); gl.clearColor(...(shape ? [1, 1, 1] : [0.2, 0.13, 0.27]), 1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); gl.uniformMatrix4fv(U('uVP'), false, mul(Q, V)); gl.uniform3f(U('uEye'), ...eye);
        setup(name, [0, 0, 0, 0], 0, 0); gl.uniform1f(U('uFlat'), 1); gl.bindVertexArray(floor); if (!shape) { gl.vertexAttrib4f(1, 0, 1, 0, 0); gl.vertexAttrib4f(2, 0, 0, 0, 0); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); }
        const k = T.coats[coat], C = paint ?? [k.body, k.belly, k.trim]; gl.uniform1f(U('uFlat'), shape ? 2 : 0); ['uA', 'uB', 'uC'].forEach((q, i) => gl.uniform3f(U(q), ...rgb(C[i]))); setup(name, act, time, yaw); const m = get(name); gl.bindVertexArray(m.vao); gl.drawElements(gl.TRIANGLES, m.n, gl.UNSIGNED_SHORT, 0); },
      /** The moved points and normals, to measure. */
      points(name, act, time) { const m = get(name), b = gl.createBuffer(); setup(name, act, time, 0); gl.bindVertexArray(m.vao); gl.bindBuffer(gl.TRANSFORM_FEEDBACK_BUFFER, b); gl.bufferData(gl.TRANSFORM_FEEDBACK_BUFFER, m.nv * 24, gl.STREAM_READ); gl.bindBufferBase(gl.TRANSFORM_FEEDBACK_BUFFER, 0, b); gl.enable(gl.RASTERIZER_DISCARD); gl.beginTransformFeedback(gl.POINTS); gl.drawArrays(gl.POINTS, 0, m.nv); gl.endTransformFeedback(); gl.disable(gl.RASTERIZER_DISCARD); const o = new Float32Array(m.nv * 6); gl.getBufferSubData(gl.TRANSFORM_FEEDBACK_BUFFER, 0, o); gl.bindBufferBase(gl.TRANSFORM_FEEDBACK_BUFFER, 0, null); return o; } };
  };
  window.NAMES = ['hillback', 'serpent', 'cliffwing', 'puffdrake', 'shellback', 'ruffneck', 'ramhorn', 'finling', 'leafling', 'thornback', 'peeper', 'wiggler', 'explorer'];
  window.COAT = { hillback: 0, serpent: 1, cliffwing: 3, puffdrake: 8, shellback: 9, ruffneck: 2, ramhorn: 6, finling: 11, leafling: 13, thornback: 10, peeper: 4, wiggler: 15 };
  window.lookOf = (n) => (n === 'explorer' ? { paint: ['#FFB04A', '#FFF6E6', '#C4483F'], tall: 0.52, size: 0.62 } : COAT[n] === undefined ? { paint: { pine: ['#4E8A74', '#B9D8B9', '#2C5A4F'], shroom: ['#D8625A', '#F6EBDD', '#8A2F35'], nest: ['#B08A60', '#D9BC8E', '#8A6440'], egg: ['#DDEFE6', '#8FC6B7', '#5B9C94'], slab: ['#2F7F83', '#F4E9CF', '#1D4F55'], rubble: ['#C98890', '#EFE8DC', '#8D7F80'], puck: ['#CFC4BC', '#EFE8DC', '#8D7F80'] }[n] ?? ['#9A7BD0', '#DCC6F4', '#573587'], tall: { egg: 0.15, nest: 0.06, puck: 0.05, slab: 0.05 }[n] ?? 0.45, size: { egg: 0.24, nest: 0.3, puck: 0.24, slab: 0.9, rubble: 1 }[n] ?? 0.62 } : { coat: COAT[n] });
});
const sheet = (args) => p.evaluate(({ what, rest }) => {
  const names = (l) => (l.length ? l : NAMES), o = document.createElement('canvas'), x = o.getContext('2d');
  if (what === 'turn') { const S = 420, l = names(rest), s = studio(S, S); o.width = S * 4; o.height = S * l.length; l.forEach((n, j) => [0.42, -0.9, 1.75, 3.6].forEach((yaw, i) => { s.draw(n, { ...lookOf(n), yaw }); x.drawImage(s.c, i * S, j * S); })); }
  if (what === 'faces') { const S = 420, l = names(rest), s = studio(S, S), cols = Math.min(4, l.length); o.width = S * cols; o.height = S * Math.ceil(l.length / cols); l.forEach((n, i) => { const q = T.hingesOf(n)[3]; s.draw(n, { ...lookOf(n), yaw: 0.3, tall: q[2] + 0.1, size: 0.52, aside: q[1] }); x.drawImage(s.c, (i % cols) * S, Math.floor(i / cols) * S); }); }
  if (what === 'shapes') { const l = names(rest).filter((n) => n !== 'explorer'), s = studio(80, 80), k = 3; o.width = 80 * k * 6; o.height = (80 * k + 90) * Math.ceil(l.length / 6); x.fillStyle = '#fff'; x.fillRect(0, 0, o.width, o.height); x.imageSmoothingEnabled = false; l.forEach((n, i) => { const X = (i % 6) * 80 * k, Y = Math.floor(i / 6) * (80 * k + 90), look = { ...lookOf(n), shape: true, high: 0.86, tall: 0.55, size: 1.08 }; s.draw(n, { ...look, yaw: 0.12 }); x.drawImage(s.c, X, Y, 80 * k, 80 * k); x.drawImage(s.c, X + 30, Y + 80 * k + 5); s.draw(n, { ...look, yaw: -0.02 }); x.drawImage(s.c, X + 130, Y + 80 * k + 5); }); }
  if (what === 'board') { const S = 400, l = names(rest), s = studio(S, S), cols = Math.min(5, l.length), q = 200, rows = Math.ceil(l.length / cols); o.width = S * cols; o.height = (S + q) * rows; l.forEach((n, i) => { const X = (i % cols) * S, Y = Math.floor(i / cols) * (S + q); s.draw(n, { ...lookOf(n), high: 0.86, yaw: 0.12, tall: 0.6, size: n === 'explorer' ? 0.7 : 1.0 }); x.drawImage(s.c, X, Y); x.drawImage(s.c, X, Y + S, q, q); s.draw(n, { ...lookOf(n), high: 0.86, yaw: -0.6, tall: 0.6, size: n === 'explorer' ? 0.7 : 1.0 }); x.drawImage(s.c, X + q, Y + S, q, q); }); }
  if (what === 'play') { const [act = 'all', ...l] = rest, acts = act === 'fall' ? ['fall'] : act === 'all' ? [...Object.keys(T.ACTS), 'fall'] : [act], S = 190, s = studio(S * 2, S * 2), rows = names(l).flatMap((n) => acts.map((a) => [n, a])); o.width = S * 12; o.height = S * rows.length; x.font = '13px sans-serif'; x.fillStyle = '#fff'; rows.forEach(([n, a], j) => { for (let i = 0; i < 12; i++) { const k = i / 11, fall = a === 'fall', last = fall ? 0.4 : T.ACTS[a].last || 12; s.draw(n, { ...lookOf(n), yaw: 0.5, high: 0.3, size: n === 'explorer' ? 0.75 : 1.12, act: fall ? [1, k - 1, 0.3, 1] : [T.ACTS[a].id, a === 'idle' ? 0 : k, 0.3, 1], time: 20 + k * last }); x.drawImage(s.c, i * S, j * S, S, S); if (!i) x.fillText(`${n} ${a}`, 6, j * S + 16); } }); }
  return o.toDataURL('image/png');
}, args);
if (what === 'still') {
  console.log(await p.evaluate(() => { const s = studio(8, 8), said = []; let worst = 0, step = 0, where = '', low = 0, lowAt = ''; for (const n of NAMES) for (const a of Object.keys(T.ACTS).slice(1)) { const id = T.ACTS[a].id; for (const t of [0, 1]) { const A = s.points(n, [0, 0, 0.3, 1], 7), B = s.points(n, [id, t, 0.3, 1], 7); A.forEach((v, i) => { worst = Math.max(worst, Math.abs(v - B[i])); }); } let last = s.points(n, [id, 0, 0.3, 1], 7); const N = Math.round(T.ACTS[a].last * 60); for (let k = 1; k <= N; k++) { const q = s.points(n, [id, k / N, 0.3, 1], 7); for (let i = 0; i < q.length; i += 6) { const d = Math.hypot(q[i] - last[i], q[i + 1] - last[i + 1], q[i + 2] - last[i + 2]); if (d > step) { step = d; where = `${n} ${a} ${(k / N).toFixed(2)}`; } if (q[i + 1] < low) { low = q[i + 1]; lowAt = `${n} ${a} ${(k / N).toFixed(2)}`; } } last = q; } }
    let same = 0; for (const n of NAMES) { const v = new Int16Array(T.bytes(T.raw[n].v).slice().buffer), q = s.points(n, [5, 0.5, 0.3, 0], 7); for (let i = 0; i < q.length / 6; i++) for (let j = 0; j < 3; j++) same = Math.max(same, Math.abs(q[i * 6 + j] - (v[i * 8 + j] / 32767) * 16)); }
    said.push(`start and end against idle, worst difference: ${worst}`, `largest move in one 60th of a second: ${step.toFixed(3)} (${where})`, `deepest below the floor: ${low.toFixed(3)} (${lowAt})`, `w = 0 against the mesh: ${same}`); 
    // Normals: the angle between each triangle and the normals of its corners, moved against at rest.
    const slant = (n, act) => { const idx = new Uint16Array(T.bytes(T.raw[n].i).slice().buffer), q = s.points(n, act, 7), all = []; for (let k = 0; k < idx.length; k += 3) { const [a, b, c] = [0, 1, 2].map((j) => idx[k + j] * 6), e = [0, 1, 2].map((j) => q[b + j] - q[a + j]), f = [0, 1, 2].map((j) => q[c + j] - q[a + j]), g = [e[1] * f[2] - e[2] * f[1], e[2] * f[0] - e[0] * f[2], e[0] * f[1] - e[1] * f[0]], m = [0, 1, 2].map((j) => q[a + 3 + j] + q[b + 3 + j] + q[c + 3 + j]), l = Math.hypot(...g) * Math.hypot(...m); if (l > 1e-7) all.push(Math.acos(Math.min(1, Math.abs(g[0] * m[0] + g[1] * m[1] + g[2] * m[2]) / l)) * 57.3); } all.sort((a, b) => a - b); return [all.reduce((a, b) => a + b, 0) / all.length, all[Math.floor(all.length * 0.95)]]; };
    const big = { serpent: 1.16, cliffwing: 1.16, ramhorn: 1.16, puffdrake: 1.24, finling: 1.24, leafling: 1.24, peeper: 1.14, wiggler: 1.14 };
    said.push('kind: mean and 95% slant of normals at rest | land | land up | roar; half width on the board at rest and at most');
    for (const n of NAMES) { const f = ([a, b]) => `${a.toFixed(1)} ${b.toFixed(0)}`, k = big[n] ?? 1.18, wide = (act) => { const q = s.points(n, act, 7); let w = 0; for (let i = 0; i < q.length; i += 6) w = Math.max(w, Math.abs(q[i])); return w * k; }; let most = 0, when = ''; for (const a of Object.keys(T.ACTS).slice(1)) for (let t = -1; t <= 1; t += 0.05) { if (t < 0 && a !== 'land') continue; const w = wide([T.ACTS[a].id, t, 0.3, 1]); if (w > most) { most = w; when = `${a} ${t.toFixed(2)}`; } } said.push(`${n}: ${[[0, 0, 0.3, 1], [1, 0.08, 0.3, 1], [1, 0.32, 0.3, 1], [5, 0.5, 0.3, 1]].map((a) => f(slant(n, a))).join(' | ')}; ${wide([0, 0, 0.3, 1]).toFixed(2)}, ${most.toFixed(2)} (${when})`); }
    return said.join('\n'); }));
} else writeFileSync(`${out}/${what}.png`, Buffer.from((await sheet({ what, rest })).split(',')[1], 'base64'));
await b.close();
