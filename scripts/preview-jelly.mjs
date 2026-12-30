// Renders the jelly scene in headless Chromium. Usage: node scripts/preview-jelly.mjs <outDir>
import { createRequire } from 'node:module';
import { execSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
const require = createRequire('/');
const { chromium } = require('playwright');
const out = process.argv[2];
execSync(`npx --yes esbuild src/games/kucing/three/scene.ts --bundle --format=iife --global-name=S --outfile=${out}/scene.js --log-level=error`, { stdio: 'inherit' });
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const p = await b.newPage({ viewport: { width: 800, height: 800 } });
p.on('console', (m) => console.log(m.text())); p.on('pageerror', (e) => console.log('ERR', e.message));
await p.setContent('<body style="margin:0"><canvas id=c width=800 height=800></canvas>');
await p.addScriptTag({ content: readFileSync(`${out}/scene.js`, 'utf8') });
await p.evaluate(() => {
  const gl = document.getElementById('c').getContext('webgl2', { preserveDrawingBuffer: true, antialias: true });
  const s = new S.JellyScene(gl, { bg: '#A9DCC6', grid: true });
  window.s = s;
  [[8, 0, 'kitten'], [14, 1, 'kitten'], [15, 0, 'cat'], [20, 1, 'cat'], [7, 1, 'kitten'], [22, 0, 'kitten'], [28, 0, 'cat'], [3, 1, 'kitten'], [33, 1, 'cat']].forEach(([c, o, k], i) => s.add('b' + i, { owner: o, kind: k }, c % 6 - 2.5, Math.floor(c / 6) - 2.5));
  s.step(0.05); s.render();
});
await p.screenshot({ path: `${out}/j1.png` });
await p.evaluate(() => {
  const l = [...s.bodies.values()];
  s.poke(l[2], 0.6, 0); l[3].tx += 1; l[1].tx -= 1; s.add('d', { owner: 0, kind: 'kitten' }, 1.5, 0.5, { y: 0.5, mode: 'drop' });
  for (let i = 0; i < 26; i++) s.sub(1 / 120);
  s.render();
});
await p.screenshot({ path: `${out}/j2.png` });
await p.evaluate(() => {
  const gl = document.getElementById('c').getContext('webgl2');
  s = new S.JellyScene(gl, { bg: '#A9DCC6', grid: false, camera: { elevation: 0.5, fov: 0.3, halfWidth: 1.15, targetY: 0.42, targetZ: 0 } });
  s.add('a', { owner: 0, kind: 'cat' }, -0.52, 0, { yaw: 0.2 }); s.add('b', { owner: 1, kind: 'kitten' }, 0.45, 0.15, { yaw: -0.2 });
  s.step(0.05); s.render();
});
await p.screenshot({ path: `${out}/j3.png` });
await b.close();
