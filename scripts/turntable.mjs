// Checks the cats' anatomy: front, three-quarter, side, back. Usage: node scripts/turntable.mjs <outDir>
import { createRequire } from 'node:module';
import { execSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
const { chromium } = createRequire('/')('playwright');
const out = process.argv[2];
execSync(`npx --yes esbuild src/games/kucing/three/scene.ts --bundle --format=iife --global-name=S --outfile=${out}/scene.js --log-level=error`, { stdio: 'inherit' });
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const p = await b.newPage({ viewport: { width: 1600, height: 840 } });
p.on('pageerror', (e) => console.log('ERR', e.message));
await p.setContent('<body style="margin:0;display:grid;grid-template-columns:repeat(4,400px)"></body>');
await p.addScriptTag({ content: readFileSync(`${out}/scene.js`, 'utf8') });
await p.evaluate(() => {
  [['cat', 0], ['kitten', 1]].forEach(([kind, owner]) => [0, 0.75, 1.57, 3.14].forEach((yaw) => {
    const c = document.createElement('canvas'); c.width = 400; c.height = 420; document.body.append(c);
    const s = new S.JellyScene(c.getContext('webgl2', { preserveDrawingBuffer: true, antialias: true }), { bg: '#A9DCC6', grid: false, camera: { elevation: 0.3, fov: 0.25, halfWidth: 0.68, targetY: 0.48, targetZ: 0 } });
    s.add('a', { owner, kind }, 0, 0, { yaw, blink: 3 }); s.step(0.01); s.render();
  }));
});
await p.screenshot({ path: `${out}/turn.png` });
await b.close();
