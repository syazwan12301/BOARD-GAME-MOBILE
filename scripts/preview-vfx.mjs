// Film strips of the Gua Naga effects. Usage: node scripts/preview-vfx.mjs <tmpDir> strips|sheets|ambient [cave|hill] [names, comma separated] [calm]
import { createRequire } from 'node:module';
import { execSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
const { chromium } = createRequire('/')('playwright');
const [out, what = 'strips', where = 'cave', names = '', calm = ''] = process.argv.slice(2), root = process.cwd();
writeFileSync(`${out}/vfx-entry.ts`, `export * from '${root}/src/games/naga/three/vfx'; export * from '${root}/src/games/naga/three/scene'; export * from '${root}/src/games/naga/engine'; export * from '${root}/src/games/naga/ai'; export { mulberry } from '${root}/src/games/tangga/ai'; export { axes, viewProjection } from '${root}/src/three/orbit';`);
execSync(`npx --yes esbuild ${out}/vfx-entry.ts --bundle --format=iife --global-name=T --loader:.json=json --outfile=${out}/vfx.js --log-level=error`, { stdio: 'inherit' });
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const p = await b.newPage();
p.on('console', (m) => { if (!m.text().includes('GPU stall')) console.log(m.text()); }); p.on('pageerror', (e) => console.log('ERR', e.message));
await p.addScriptTag({ content: readFileSync(`${out}/vfx.js`, 'utf8') });
await p.evaluate(() => {
  const FLOOR = `#version 300 es
precision highp float; in vec3 w; out vec4 o; uniform float uWall;
float h(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float n(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y); }
void main() { vec2 p = uWall > 0.5 ? w.xy : w.xz; float c = n(p * 1.3) * 0.6 + n(p * 4.0) * 0.4; vec3 a = mix(vec3(0.13, 0.09, 0.19), vec3(0.25, 0.18, 0.32), c); a = mix(a, vec3(0.09, 0.06, 0.13), smoothstep(0.05, 0.02, abs(n(p * 2.2 + 5.0) - 0.5))); o = vec4(a * (uWall > 0.5 ? 0.62 : 1.0) * (1.15 - 0.10 * length(w.xz)), 1); }`;
  /** A place to play effects in: its own floor in the dark, or the hill as the game draws it now. */
  window.stage = (kind, S, span = 4.4) => {
    const c = document.createElement('canvas'); c.width = c.height = S; const gl = c.getContext('webgl2', { preserveDrawingBuffer: true, antialias: true, premultipliedAlpha: false });
    if (kind === 'hill') {
      const s = new T.HillScene(gl, { bg: '#F3EADB' }), r = T.mulberry(4); let g = T.newHill(['bot', 'bot'], 8);
      for (let i = 0; i < 110 && !g.over; i++) g = T.choose(g, T.decide(g, 'normal', r));
      g = { ...g, keepers: g.keepers.map((k) => ({ ...k, rooms: k.rooms.map((row, c) => row.map((q, i) => (c === 1 && i === 2 ? { ...q, cave: q.cave ?? 3, dragon: null, eggs: 0, under: [], cache: [0, 0, 0, 0] } : q))) })) }; const at = T.spaceAt(1, 2); s.sync(g, 0, '#FFB04A', { still: true }); s.view.zoom = 12 / span; s.view.x = at[0]; s.view.z = at[2] - 0.5; s.step(0.01);
      const v = new T.Vfx(gl, (x, z) => (z < -1.75 ? 2.3 : z < 1.55 ? 1.15 : 0)), cam = { vp: s.vp, eye: s.eye, right: s.look.right, up: s.look.up, w: S, h: S };
      return { c, gl, v, cam, at: [at[0], at[1], at[2] + 0.1], g, s, back: () => { s.dirty = true; s.render(); } };
    }
    const P = gl.createProgram(); for (const [t, src] of [[gl.VERTEX_SHADER, '#version 300 es\nin vec3 a; out vec3 w; uniform mat4 uV; void main() { w = a; gl_Position = uV * vec4(a, 1.0); }'], [gl.FRAGMENT_SHADER, FLOOR]]) { const s = gl.createShader(t); gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) console.log(gl.getShaderInfoLog(s)); gl.attachShader(P, s); }
    gl.bindAttribLocation(P, 0, 'a'); gl.linkProgram(P); const vao = gl.createVertexArray(); gl.bindVertexArray(vao); gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-9, 0, -2.6, 9, 0, -2.6, -9, 0, 9, 9, 0, 9, -9, 6, -2.6, 9, 6, -2.6, -9, 0, -2.6, 9, 0, -2.6]), gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 0, 0); gl.bindVertexArray(null);
    const look = T.axes(0, 0.72), far = 18, tan = [span / 2 / far, span / 2 / far], mid = [0, 0.75, 0], eye = mid.map((m, i) => m - look.fwd[i] * far), vp = new Float32Array(16); T.viewProjection(vp, eye, look, tan, 4, 40);
    const v = new T.Vfx(gl, () => 0), cam = { vp, eye, right: look.right, up: look.up, w: S, h: S };
    return { c, gl, v, cam, at: [0, 0, 0], back: () => { gl.viewport(0, 0, S, S); gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL); gl.depthMask(true); gl.clearColor(0.09, 0.07, 0.15, 1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); gl.useProgram(P); gl.uniformMatrix4fv(gl.getUniformLocation(P, 'uV'), false, vp); gl.bindVertexArray(vao); for (const i of [0, 1]) { gl.uniform1f(gl.getUniformLocation(P, 'uWall'), i); gl.drawArrays(gl.TRIANGLE_STRIP, i * 4, 4); } gl.bindVertexArray(null); } };
  };
  /** One finished frame, with a plain bloom: what shines, blurred and added. */
  window.shot = (g, x, X, Y, S) => {
    g.back(); g.v.solid(g.cam); g.v.draw(g.cam, false); x.globalCompositeOperation = 'source-over'; x.filter = 'none'; x.drawImage(g.c, X, Y, S, S);
    g.gl.clearColor(0, 0, 0, 1); g.gl.clear(g.gl.COLOR_BUFFER_BIT); g.v.draw(g.cam, true); x.save(); x.beginPath(); x.rect(X, Y, S, S); x.clip(); x.globalCompositeOperation = 'lighter'; x.globalAlpha = g.s ? 0.25 : 0.5; x.filter = `blur(${S / 40}px)`; x.drawImage(g.c, X, Y, S, S); x.restore();
    const e = g.gl.getError(); if (e) console.log('GL error', e);
  };
});
const png = (url) => Buffer.from(url.split(',')[1], 'base64');
if (what === 'sheets') {
  // The two painted sheets, as colour and as each channel alone.
  const url = await p.evaluate(() => {
    const g = stage('cave', 512), gl = g.gl, o = document.createElement('canvas'); o.width = 512 * 4; o.height = 1024; const x = o.getContext('2d'), f = gl.createFramebuffer(), px = new Uint8Array(512 * 512 * 4);
    g.v.sheets.forEach((t, n) => { gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0); gl.readPixels(0, 0, 512, 512, gl.RGBA, gl.UNSIGNED_BYTE, px); for (let k = 0; k < 4; k++) { const d = x.createImageData(512, 512); for (let i = 0; i < 512 * 512; i++) { const s = ((511 - Math.floor(i / 512)) * 512 + (i % 512)) * 4; d.data[i * 4] = d.data[i * 4 + 1] = d.data[i * 4 + 2] = px[s + k]; d.data[i * 4 + 3] = 255; } x.putImageData(d, k * 512, n * 512); } });
    return o.toDataURL();
  });
  writeFileSync(`${out}/vfx-sheets.png`, png(url));
}
if (what === 'strips') {
  const all = ['dust', 'step', 'rubble', 'landing', 'spark', 'egg', 'coin', 'meat', 'gold', 'crystal', 'milk', 'tuck', 'grown', 'guild', 'fire', 'ring', 'win'], list = names && names !== 'all' ? names.split(',') : all;
  // "coin>" sends it along an arc instead.
  const url = await p.evaluate(({ list, where, calm }) => {
    const times = [0.04, 0.12, 0.2, 0.3, 0.42, 0.58, 0.8, 1.15], S = 230, o = document.createElement('canvas'); o.width = S * times.length; o.height = S * list.length; const x = o.getContext('2d'), g = stage(where, S * 2), peak = {};
    list.forEach((raw, row) => {
      const name = raw.replace('>', ''), v = g.v, [X, Y, Z] = g.at, up = { spark: 0.6, fire: 0.9 }[name] ?? 0; v.calm = !!calm; for (let i = 0; i < 400 && v.busy(); i++) v.step(1 / 60);
      v.emit(name, [X + (name === 'fire' ? -1.1 : raw.includes('>') ? -1.2 : 0), Y + up, Z], { ...(raw.includes('>') || name === 'fire' ? { to: [X + 1.3, Y + (name === 'fire' ? 0.05 : 0.25), Z + 0.2] } : {}), ...(name === 'landing' ? { color: [0.88, 0.27, 0.37] } : {}) }); let t = 0, most = 0;
      times.forEach((at, col) => { while (t < at - 1e-6) { v.step(1 / 60); t += 1 / 60; const n = v.count(); most = Math.max(most, n.particles); } shot(g, x, col * S, row * S, S); });
      while (v.busy() && t < 9) { v.step(1 / 60); t += 1 / 60; } peak[raw] = `${most} particles, over at ${t.toFixed(2)}`;
      x.fillStyle = where === 'cave' ? '#fff' : '#3B2F3A'; x.font = '16px sans-serif'; x.fillText(raw, 6, row * S + 18);
    });
    console.log(JSON.stringify(peak)); return o.toDataURL('image/png');
  }, { list, where, calm });
  writeFileSync(`${out}/vfx-${where}.png`, png(url));
}
if (what === 'ambient') {
  const url = await p.evaluate((where) => {
    const S = 700, o = document.createElement('canvas'); o.width = S * 2; o.height = S; const x = o.getContext('2d'), g = stage(where, S, 13.5);
    if (where === 'hill') { g.s.view.x = g.s.view.z = 0; g.s.view.zoom = 1; g.s.step(0.01); Object.assign(g.cam, { eye: g.s.eye, right: g.s.look.right, up: g.s.look.up }); }
    [1, 3].forEach((round, i) => { g.v.ambient({ round, caves: [0, 1, 2].map(() => [true, true, true, false]) }); for (let k = 0; k < 300; k++) g.v.step(1 / 60); if (g.v.busy()) console.log('busy with nothing'); shot(g, x, i * S, 0, S); }); return o.toDataURL('image/png');
  }, where);
  writeFileSync(`${out}/vfx-ambient.png`, png(url));
}
await b.close();
