// Pictures for Ular Tangga, drawn with its own 3D scene. Usage: node scripts/render-ular.mjs <tmpDir> digits|hero|board|step [args]
//   digits                          the numbers on the quilt, into src/games/ular/three/digits.json
//   hero                            the home screen picture, into assets/ular
//   board [w h yaw tilt zoom x z]   the board at rest -> ular.png
//   step  kind [w h frames]         ladder | snake | win | walk, frame by frame -> ular-<kind>.png
import { createRequire } from 'node:module';
import { execSync } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
const { chromium } = createRequire('/')('playwright');
const [out, what, ...rest] = process.argv.slice(2), png = (url) => Buffer.from(url.split(',')[1], 'base64');
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] }), p = await b.newPage();
p.on('console', (m) => console.log(m.text())); p.on('pageerror', (e) => console.log('ERR', e.message));
if (what === 'digits') {
  const font = readFileSync('node_modules/@expo-google-fonts/bagel-fat-one/400Regular/BagelFatOne_400Regular.ttf').toString('base64');
  const r = await p.evaluate(async (font) => {
    const f = new FontFace('B', `url(data:font/ttf;base64,${font})`); document.fonts.add(await f.load());
    const W = 48, H = 60, c = document.createElement('canvas'); c.width = W * 10; c.height = H; const x = c.getContext('2d'); x.font = '68px B'; x.textAlign = 'center'; x.fillStyle = '#fff';
    for (let i = 0; i < 10; i++) { const m = x.measureText(String(i)); x.save(); x.beginPath(); x.rect(i * W, 0, W, H); x.clip(); x.translate((i + 0.5) * W, H / 2 + (m.actualBoundingBoxAscent - m.actualBoundingBoxDescent) / 2); x.scale(Math.min(1, 44 / m.width), 1); x.fillText(String(i), 0, 0); x.restore(); }
    const d = x.getImageData(0, 0, c.width, H).data; let s = ''; for (let i = 3; i < d.length; i += 4) s += String.fromCharCode(d[i]); return { w: c.width, h: H, px: btoa(s) };
  }, font);
  writeFileSync('src/games/ular/three/digits.json', JSON.stringify(r));
} else {
  writeFileSync(`${out}/ular-entry.ts`, `export * from '${process.cwd()}/src/games/ular/three/scene'; export * from '${process.cwd()}/src/games/ular/engine'; export * from '${process.cwd()}/src/games/ular/look';`);
  execSync(`npx --yes esbuild ${out}/ular-entry.ts --bundle --format=iife --global-name=T --outfile=${out}/ular.js --log-level=error`, { stdio: 'inherit' });
  await p.addScriptTag({ content: readFileSync(`${out}/ular.js`, 'utf8') });
  await p.evaluate(() => { window.stage = (w, h, o) => { const c = document.createElement('canvas'); c.width = w; c.height = h; const t = performance.now(), gl = c.getContext('webgl2', { preserveDrawingBuffer: true, antialias: true }), s = new T.QuiltScene(gl, o); console.log('setup', Math.round(performance.now() - t), 'ms'); return { c, gl, s }; }; });
  const save = (name, url) => writeFileSync(name, png(url));
  if (what === 'step') {
    const [kind = 'snake', w = 390, h = 440, frames = 12] = [rest[0], ...rest.slice(1).map(Number)];
    save(`${out}/ular-${kind}.png`, await p.evaluate(({ kind, w, h, frames }) => {
      const { c, gl, s } = stage(w, h), [from, n] = { ladder: [5, 4], snake: [44, 5], win: [96, 4], walk: [0, 6] }[kind], g = { ...T.newRace(['person', 'bot', 'bot', 'bot']), phase: 'play', at: [from, 31, 31, 88] }, end = T.roll(g, n).last;
      s.sync(g.at, 0); s.run(end, { done() { done = true; } }); let done = false, t = 0; const shots = [];
      while (!done || s.scraps.length) { s.step(1 / 30); t += 1 / 30; s.render(); if (Math.round(t * 30) % 3 === 0) { const o = document.createElement('canvas'); o.width = w; o.height = h; o.getContext('2d').drawImage(c, 0, 0); shots.push(o); } }
      console.log('lasted', t.toFixed(2), 'error', gl.getError()); const cols = Math.min(6, frames), o = document.createElement('canvas'); o.width = w * cols; o.height = h * Math.ceil(frames / cols);
      for (let f = 0; f < frames; f++) o.getContext('2d').drawImage(shots[Math.round((f / (frames - 1)) * (shots.length - 1))], (f % cols) * w, Math.floor(f / cols) * h); return o.toDataURL();
    }, { kind, w, h, frames }));
  } else {
    const hero = what === 'hero', [w = hero ? 1000 : 780, h = hero ? 893 : 1000, yaw = hero ? 0.42 : 0, tilt = hero ? -0.34 : 0, zoom = hero ? 1.62 : 1, x = hero ? 0.3 : 0, z = hero ? 0.2 : 0] = rest.map(Number);
    if (hero) mkdirSync('assets/ular', { recursive: true });
    save(hero ? 'assets/ular/hero.jpg' : `${out}/ular.png`, await p.evaluate(({ w, h, hero, view }) => {
      const { c, gl, s } = stage(w * (hero ? 2 : 1), h * (hero ? 2 : 1), { hero }); s.sync(hero ? [25, 52, 73, 90] : [0, 31, 31, 88], hero ? -1 : 1); Object.assign(s.view, view); s.reframe(); s.step(0.01); s.render(); console.log('error', gl.getError());
      const o = document.createElement('canvas'); o.width = w; o.height = h; const q = o.getContext('2d'); q.imageSmoothingQuality = 'high'; q.drawImage(c, 0, 0, w, h); return o.toDataURL(hero ? 'image/jpeg' : 'image/png', 0.88);
    }, { w, h, hero, view: { yaw, tilt, zoom, x, z } }));
  }
}
await b.close();
