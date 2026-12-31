// Pictures for Gua Naga, drawn with its own 3D scene. Usage: node scripts/render-naga.mjs <tmpDir> signs|sheet|board|days|moment|cards|hero [args]
//   board  [width height steps yaw tilt zoom round] one hill          -> hill.png
//   plain  [width height steps yaw tilt zoom round] the same as board, without bloom -> plain.png
//   days   [width height steps yaw tilt zoom] the same hill in all four rounds -> days.png
//   sheet  one of each kind -> sheet.png;  acts [kind ...] three moments of every act -> acts.png
//   cards  [size quality] every dragon's picture, into assets/naga; hero writes the title picture there
//   moment dig|lure|big|egg|cache|walk|round|undo|calm [width height frames seconds] what a change looks like, frame by frame -> moment-<kind>.png
import { createRequire } from 'node:module';
import { execSync } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
const { chromium } = createRequire('/')('playwright');
const [out, what, ...rest] = process.argv.slice(2), root = process.cwd();
const bundle = (code, name) => { writeFileSync(`${out}/naga-entry.ts`, code); execSync(`npx --yes esbuild ${out}/naga-entry.ts --bundle --format=iife --global-name=T --loader:.json=json --outfile=${out}/${name}.js --log-level=error`, { stdio: 'inherit' }); return readFileSync(`${out}/${name}.js`, 'utf8'); };
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const p = await b.newPage();
p.on('console', (m) => console.log(m.text())); p.on('pageerror', (e) => console.log('ERR', e.message));
const png = (url) => Buffer.from(url.split(',')[1], 'base64');
if (what === 'signs') {
  await p.addScriptTag({ content: bundle(`export * from '${root}/src/games/naga/icons';`, 'signs') });
  const px = await p.evaluate(async () => {
    const S = 64, c = document.createElement('canvas'); c.width = S * T.stones.length; c.height = S; const x = c.getContext('2d');
    for (const [i, name] of T.stones.entries()) {
      const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${S}" height="${S}" viewBox="-2 -2 28 28">${T.icons[name].map((m) => `<path d="${m.d}" fill="${m.f ?? 'none'}" stroke="${m.s ?? 'none'}" stroke-width="${m.w ?? 0}" stroke-linecap="round" stroke-linejoin="round"/>`).join('')}</svg>`;
      const im = new Image(); im.src = 'data:image/svg+xml,' + encodeURIComponent(svg); await im.decode(); x.drawImage(im, i * S, 0);
    }
    const d = x.getImageData(0, 0, c.width, S).data; for (let i = 0; i < d.length; i += 4) for (const j of [0, 1, 2]) d[i + j] = d[i + j] * d[i + 3] / 255; // premultiplied, so edges stay clean when it shrinks
    let s = ''; for (const v of d) s += String.fromCharCode(v); return { w: c.width, h: S, px: btoa(s) };
  });
  writeFileSync('src/games/naga/three/signs.json', JSON.stringify(px));
} else {
  await p.addScriptTag({ content: bundle(`export * from '${root}/src/games/naga/three/scene'; export * from '${root}/src/games/naga/engine'; export * from '${root}/src/games/naga/ai'; export * from '${root}/src/games/naga/cards'; export * from '${root}/src/games/naga/fx/moments';`, 'naga') });
  await p.evaluate(() => { window.stage = (w, h, o) => { const c = document.createElement('canvas'); c.width = w; c.height = h; const gl = c.getContext('webgl2', { preserveDrawingBuffer: true, antialias: true, premultipliedAlpha: false }); return { c, gl, s: new T.HillScene(gl, o) }; }; });
  if (what === 'sheet') {
    const url = await p.evaluate(() => { const { c, s } = stage(560, 560, { bg: '#F3EADB' }), o = document.createElement('canvas'); o.width = 280 * 6; o.height = 560; const x = o.getContext('2d'); x.fillStyle = '#F3EADB'; x.fillRect(0, 0, o.width, o.height); for (let k = 0; k < 12; k++) { const d = T.dragons.filter((q) => q.kind === k)[k % 5]; s.portrait(d.id); x.drawImage(c, (k % 6) * 280, Math.floor(k / 6) * 280, 280, 280); } return o.toDataURL(); });
    writeFileSync(`${out}/sheet.png`, png(url));
  }
  if (what === 'acts') {
    const url = await p.evaluate((only) => { const S = 160, { c, s } = stage(S * 2, S * 2, { bg: '#2A1F3A' }), acts = ['land', 'happy', 'eat', 'wake', 'roar'], list = T.kinds.map((_, k) => k).filter((k) => !only.length || only.includes(T.kinds[k].name.toLowerCase())), o = document.createElement('canvas'); o.width = S * 15; o.height = S * list.length; const x = o.getContext('2d'); x.fillStyle = '#2A1F3A'; x.fillRect(0, 0, o.width, o.height); list.forEach((k, j) => { const d = T.dragons.filter((q) => q.kind === k)[k % 5]; acts.forEach((act, a) => [0.12, 0.38, 0.6].forEach((along, i) => { s.portrait(d.id, 0.42, { act, along, room: 1.35 }); x.drawImage(c, (a * 3 + i) * S, j * S, S, S); })); }); return o.toDataURL(); }, rest);
    writeFileSync(`${out}/acts.png`, png(url));
  }
  if (what === 'board' || what === 'plain' || what === 'hero' || what === 'days') {
    const [w = 390, h = 560, steps = 260, yaw = 0, tilt = 0, zoom = 1, round = -1] = rest.map(Number), hero = what === 'hero';
    const url = await p.evaluate(({ w, h, steps, yaw, tilt, zoom, round, hero, all, post }) => {
      const { c, gl, s } = stage(w * 2, h * 2, { bg: '#171226', post }), r = T.mulberry(hero ? 12 : 4); let g = T.newHill(['bot', 'bot'], hero ? 31 : 8), last = g;
      for (let i = 0; i < steps && !g.over; i++) { last = g; g = T.choose(g, T.decide(g, 'normal', r)); }
      if (g.over) g = last;
      const o = document.createElement('canvas'), rounds = all ? [0, 1, 2, 3] : [round < 0 ? g.round : round]; o.width = w * 2 * rounds.length; o.height = h * 2;
      s.view.yaw = yaw; s.view.tilt = tilt; s.view.zoom = zoom; if (!hero) s.light([T.spaceAt(1, 3)]);
      rounds.forEach((n, i) => { s.sync({ ...g, round: n }, 0, '#FFB04A', { still: true }); s.owner = -1; for (let q = 0; q < 60; q++) s.step(0.05); s.render(); if (gl.getError()) console.log('GL error'); o.getContext('2d').drawImage(c, i * w * 2, 0); });
      console.log(`round ${g.round + 1}, ${s.spent.calls} draw calls, ${Math.round(s.spent.triangles / 1000)}k triangles, bloom ${s.bloom?.ok}`);
      return o.toDataURL(hero ? 'image/jpeg' : 'image/png', 0.9);
    }, { w, h, steps, yaw, tilt, zoom, round, hero, post: what !== 'plain', all: what === 'days' });
    writeFileSync(hero ? 'assets/naga/hero.jpg' : `${out}/${{ days: 'days', plain: 'plain' }[what] ?? 'hill'}.png`, png(url));
  }
  if (what === 'moment') {
    const [kind = 'lure', ...nums] = rest, [w = 390, h = 400, frames = 12, long = 1.6] = nums.map(Number);
    const url = await p.evaluate(({ w, h, kind, frames, long }) => {
      const { c, gl, s } = stage(w, h, { bg: '#171226' }), big = (m) => T.kinds[T.dragons[m.id].kind].size === 'large';
      const fits = { dig: (m) => m.t === 'dig', lure: (m) => m.t === 'lure', big: (m) => m.t === 'lure' && big(m), egg: (m) => m.t === 'egg' && m.at !== 'nest' && m.n > 0, cache: (m) => m.t === 'cache', walk: (m) => m.t === 'walk', round: (m) => m.t === 'round', undo: (m) => m.t === 'lure', calm: (m) => m.t === 'lure' }[kind];
      // A whole turn at once, as the others play it, found in some game or other.
      let a, b, best = 0;
      for (let seed = 1; seed < 6; seed++) { const r = T.mulberry(seed); let g = T.newHill(['bot', 'bot'], seed * 7); while (!g.over && T.asked(g)) { const from = g, who = g.turn; do { g = T.choose(g, T.decide(g, 'normal', r), true); } while (!g.over && T.asked(g) && T.asked(g).t !== 'turn'); const ms = T.moments(from, g).filter((m) => m.who === undefined || m.who === who); if (ms.some(fits) && ms.length > best && (kind === 'round' || g.round === from.round)) { best = ms.length; a = from; b = g; window.who = who; } } }
      const who = window.who, ms = T.moments(a, b).filter((m) => m.who === undefined || m.who === who); console.log(kind, 'round', a.round + 1, JSON.stringify(ms.map((m) => m.t)));
      s.calm = kind === 'calm'; if (kind === 'undo') [a, b] = [b, a]; s.sync(a, who, '#FFB04A', { still: true }); s.step(0.05); s.render();
      if (kind === 'walk') s.stand({ c: ms.find((m) => m.t === 'walk').c, k: 2 }); s.sync(b, who, '#FFB04A', kind === 'undo' ? { still: true } : { moments: ms });
      const cols = Math.min(6, frames), o = document.createElement('canvas'); o.width = w * cols; o.height = h * Math.ceil(frames / cols); const x = o.getContext('2d'); let end = 0;
      for (let f = 0, t = 0; f < frames; f++) { const until = (f / (frames - 1)) * long; while (t < until - 1e-6) { s.step(1 / 60); t += 1 / 60; if (!end && s.settled()) end = t; } s.dirty = true; s.render(); x.drawImage(c, (f % cols) * w, Math.floor(f / cols) * h); x.fillStyle = '#fff'; x.font = '14px sans-serif'; x.fillText(t.toFixed(2), (f % cols) * w + 6, Math.floor(f / cols) * h + 16); }
      if (gl.getError()) console.log('GL error'); console.log('settled after', end.toFixed(2)); return o.toDataURL();
    }, { w, h, kind, frames, long });
    writeFileSync(`${out}/moment-${kind}.png`, png(url));
  }
  if (what === 'cards') {
    // Every dragon on clear paper, and the painted cave behind it in each cave's colour.
    const dir = 'assets/naga/dragons'; mkdirSync(dir, { recursive: true });
    const [size = 352, quality = 0.62] = rest.map(Number), urls = await p.evaluate(({ size, quality }) => { const { c, s } = stage(size * 3, size * 3, { bg: '#F3EADB' }), o = document.createElement('canvas'); o.width = o.height = size; const x = o.getContext('2d'); x.imageSmoothingQuality = 'high'; return T.dragons.map((d) => { s.portrait(d.id); x.clearRect(0, 0, size, size); x.drawImage(c, 0, 0, size, size); return o.toDataURL('image/webp', quality); }); }, { size, quality });
    console.log(`${urls.length} pictures, ${Math.round(urls.reduce((n, u) => n + png(u).length, 0) / 1024)} KB`);
    urls.forEach((u, i) => writeFileSync(`${dir}/${i}.webp`, png(u)));
    writeFileSync('src/games/naga/ui/art.ts', `/** Written by scripts/render-naga.mjs: one picture for every dragon card, in order. */\nexport const art: number[] = [\n${urls.map((_, i) => `  require('../../../../assets/naga/dragons/${i}.webp'),`).join('\n')}\n];\n`);
    const shader = `float hash(vec3 p) { p = fract(p * vec3(0.1031, 0.1030, 0.0973)); p += dot(p, p.yxz + 33.33); return fract((p.x + p.y) * p.z); }
float noise(vec3 p) {
  vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(hash(i), hash(i + vec3(1, 0, 0)), f.x), mix(hash(i + vec3(0, 1, 0)), hash(i + vec3(1, 1, 0)), f.x), f.y),
             mix(mix(hash(i + vec3(0, 0, 1)), hash(i + vec3(1, 0, 1)), f.x), mix(hash(i + vec3(0, 1, 1)), hash(i + vec3(1, 1, 1)), f.x), f.y), f.z);
}
float cloud(vec3 p) { return noise(p) * 0.6 + noise(p * 2.7 + 7.0) * 0.4; }`;
    const backs = await p.evaluate((lib) => {
      const c = document.createElement('canvas'); c.width = 480; c.height = 480; const gl = c.getContext('webgl2', { preserveDrawingBuffer: true }), P = gl.createProgram();
      for (const [t, src] of [[gl.VERTEX_SHADER, '#version 300 es\nin vec2 a; out vec2 v; void main(){ v = a * 0.5 + 0.5; gl_Position = vec4(a, 0, 1); }'], [gl.FRAGMENT_SHADER, `#version 300 es
precision highp float; in vec2 v; out vec4 o; uniform vec3 uA; uniform float uS;
${lib}
void main() {
  vec3 paper = vec3(0.965, 0.93, 0.87), c = paper; float w = cloud(vec3(v * 3.0, uS)), w2 = cloud(vec3(v * 7.0, uS + 4.0));
  // the wall of the cave
  c = mix(c, uA, 0.34 + 0.24 * w); c = mix(c, uA * vec3(0.62, 0.55, 0.68), smoothstep(0.52, 0.7, w2) * 0.35);
  // its mouth, open to misty hills
  vec2 q = v - vec2(0.5, 0.30); q.x *= 1.0 + 0.1 * sin(v.y * 9.0 + uS); float r = length(q / vec2(0.44, 0.56)) + 0.07 * (noise(vec3(v * 6.0, uS)) - 0.5);
  float open = smoothstep(1.0, 0.975, r) * step(0.28, v.y);
  vec3 sky = mix(vec3(0.99, 0.965, 0.92), mix(uA, vec3(1.0), 0.62), smoothstep(0.45, 0.95, v.y) * 0.8 + 0.2 * w);
  for (int i = 0; i < 3; i++) { float k = float(i), x = v.x * (2.2 + k * 0.7) + k * 3.7 + uS, pk = abs(fract(x) - 0.5) * 2.0, line = 0.66 - 0.10 * k - 0.16 * pk + 0.02 * noise(vec3(v.x * 22.0, k, uS)); vec3 t = mix(vec3(0.62, 0.62, 0.78), uA, 0.2 + 0.2 * k); float u = line - v.y; sky = mix(sky, t, smoothstep(-0.002, 0.004, u) * exp(-max(u, 0.0) * 5.0) * (0.42 + 0.1 * k)); sky = mix(sky, t * 0.7, 0.4 * smoothstep(-0.001, 0.003, u) * smoothstep(0.009, 0.0, u)); }
  c = mix(c, sky, open); c = mix(c, uA * 0.42, 0.75 * smoothstep(0.03, 0.0, abs(r - 1.0)) * step(0.28, v.y));
  c = mix(c, uA * vec3(0.55, 0.48, 0.6), smoothstep(1.0, 1.35, r) * 0.45 * smoothstep(0.25, 0.4, v.y));
  // the floor
  float f = 0.31 + 0.02 * sin(v.x * 7.0 + uS) + 0.02 * noise(vec3(v.x * 9.0, 1.0, uS)); vec3 fl = mix(mix(uA, paper, 0.55), uA * 0.7, smoothstep(0.5, 0.72, cloud(vec3(v.x * 4.0, v.y * 14.0, uS))) * 0.5);
  c = mix(c, fl, smoothstep(0.004, -0.004, v.y - f)); c = mix(c, uA * 0.45, 0.6 * smoothstep(0.006, 0.0, abs(v.y - f)));
  c *= 1.0 - 0.25 * smoothstep(0.30, 0.0, length((v - vec2(0.5, 0.19)) / vec2(1.0, 0.32)));
  o = vec4(c * (0.985 + 0.03 * hash(vec3(gl_FragCoord.xy, 2.0))), 1);
}`]]) { const s = gl.createShader(t); gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) console.log(gl.getShaderInfoLog(s)); gl.attachShader(P, s); }
      gl.linkProgram(P); gl.useProgram(P); gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
      return [[0.80, 0.30, 0.38], [0.91, 0.62, 0.22], [0.53, 0.39, 0.72], [0.36, 0.58, 0.60], [0.45, 0.60, 0.42]].map((a, i) => { gl.uniform3f(gl.getUniformLocation(P, 'uA'), ...a); gl.uniform1f(gl.getUniformLocation(P, 'uS'), i * 2.3 + 0.4); gl.drawArrays(gl.TRIANGLES, 0, 3); return c.toDataURL('image/jpeg', 0.86); });
    }, shader);
    backs.forEach((u, i) => writeFileSync(`assets/naga/den${i}.jpg`, png(u)));
  }
}
await b.close();
