// Pictures for Gua Naga, drawn with its own 3D scene. Usage: node scripts/render-naga.mjs <tmpDir> signs|sheet|board|cards|hero [args]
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
  await p.addScriptTag({ content: bundle(`export * from '${root}/src/games/naga/three/scene'; export * from '${root}/src/games/naga/engine'; export * from '${root}/src/games/naga/ai'; export * from '${root}/src/games/naga/cards';`, 'naga') });
  await p.evaluate(() => { window.stage = (w, h, o) => { const c = document.createElement('canvas'); c.width = w; c.height = h; const gl = c.getContext('webgl2', { preserveDrawingBuffer: true, antialias: true, premultipliedAlpha: false }); return { c, gl, s: new T.HillScene(gl, o) }; }; });
  if (what === 'sheet') {
    const url = await p.evaluate(() => { const { c, s } = stage(560, 560, { bg: '#F3EADB' }), o = document.createElement('canvas'); o.width = 280 * 6; o.height = 560; const x = o.getContext('2d'); x.fillStyle = '#F3EADB'; x.fillRect(0, 0, o.width, o.height); for (let k = 0; k < 12; k++) { const d = T.dragons.filter((q) => q.kind === k)[k % 5]; s.portrait(d.id); x.drawImage(c, (k % 6) * 280, Math.floor(k / 6) * 280, 280, 280); } return o.toDataURL(); });
    writeFileSync(`${out}/sheet.png`, png(url));
  }
  if (what === 'board' || what === 'hero') {
    const [w = 375, h = 380, steps = 260, yaw = 0, tilt = 0, zoom = 1] = rest.map(Number), hero = what === 'hero';
    const url = await p.evaluate(({ w, h, steps, yaw, tilt, zoom, hero }) => {
      const { c, gl, s } = stage(w * 2, h * 2, { bg: '#F3EADB', bare: false }), r = T.mulberry(hero ? 12 : 4); let g = T.newHill(['bot', 'bot'], hero ? 31 : 8), last = g;
      for (let i = 0; i < steps && !g.over; i++) { last = g; g = T.choose(g, T.decide(g, 'normal', r)); }
      if (g.over) g = last;
      s.view.yaw = yaw; s.view.tilt = tilt; s.view.zoom = zoom; s.sync(g, 0, '#FFB04A', { still: true }); if (!hero) s.light([T.spaceAt(1, 3)]); s.step(0.05); s.render(); if (gl.getError()) console.log('GL error');
      const o = document.createElement('canvas'); o.width = w * 2; o.height = h * 2; o.getContext('2d').drawImage(c, 0, 0); return o.toDataURL(hero ? 'image/jpeg' : 'image/png', 0.9);
    }, { w, h, steps, yaw, tilt, zoom, hero });
    writeFileSync(hero ? 'assets/naga/hero.jpg' : `${out}/hill.png`, png(url));
  }
  if (what === 'cards') {
    // Every dragon on clear paper, and the painted cave behind it in each cave's colour.
    const dir = 'assets/naga/dragons'; mkdirSync(dir, { recursive: true });
    const urls = await p.evaluate(() => { const { c, s } = stage(768, 768, { bg: '#F3EADB' }), o = document.createElement('canvas'); o.width = o.height = 256; const x = o.getContext('2d'); x.imageSmoothingQuality = 'high'; return T.dragons.map((d) => { s.portrait(d.id); x.clearRect(0, 0, 256, 256); x.drawImage(c, 0, 0, 256, 256); return o.toDataURL('image/webp', 0.86); }); });
    urls.forEach((u, i) => writeFileSync(`${dir}/${i}.webp`, png(u)));
    writeFileSync('src/games/naga/ui/art.ts', `/** Written by scripts/render-naga.mjs: one picture for every dragon card, in order. */\nexport const art: number[] = [\n${urls.map((_, i) => `  require('../../../../assets/naga/dragons/${i}.webp'),`).join('\n')}\n];\n`);
    const { shader } = { shader: readFileSync('src/games/naga/three/shaders.ts', 'utf8').match(/float hash[\s\S]*?float cloud[^\n]*/)[0] };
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
