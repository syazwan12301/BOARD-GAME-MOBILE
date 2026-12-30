// Renders cat stills, app icon and splash from the live 3D scene. Usage: node scripts/render-assets.mjs <tmpDir>
import { createRequire } from 'node:module';
import { execSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
const { chromium } = createRequire('/')('playwright');
const tmp = process.argv[2];
execSync(`npx --yes esbuild src/games/kucing/three/scene.ts --bundle --format=iife --global-name=S --outfile=${tmp}/scene.js --log-level=error`, { stdio: 'inherit' });
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const p = await b.newPage();
p.on('pageerror', (e) => console.log('ERR', e.message));
await p.addScriptTag({ content: readFileSync(`${tmp}/scene.js`, 'utf8') });
async function shot(file, size, opts, cats) {
  const url = await p.evaluate(({ size, opts, cats }) => {
    const c = document.createElement('canvas'); c.width = c.height = size * 2; // 2x supersample
    const gl = c.getContext('webgl2', { preserveDrawingBuffer: true, antialias: true });
    const s = new S.JellyScene(gl, opts);
    cats.forEach(([owner, kind, x, z, yaw], i) => s.add('c' + i, { owner, kind }, x, z, { yaw, blink: 3, seed: 3 }));
    s.step(0.01); s.render();
    const o = document.createElement('canvas'); o.width = o.height = size;
    const x2 = o.getContext('2d'); x2.imageSmoothingQuality = 'high'; x2.drawImage(c, 0, 0, size, size);
    return o.toDataURL('image/png');
  }, { size, opts, cats });
  writeFileSync(file, Buffer.from(url.split(',')[1], 'base64'));
}
const cam = (halfWidth, targetY, elevation = 0.55) => ({ elevation, fov: 0.3, halfWidth: halfWidth * 1.17, targetY: targetY * 1.15, targetZ: 0 });
for (const o of [0, 1]) {
  await shot(`assets/cats/kitten${o}.png`, 240, { bg: '#F4F1E2', grid: false, cutout: true, camera: cam(0.47, 0.26) }, [[o, 'kitten', -0.03, 0, 0.12]]);
  await shot(`assets/cats/cat${o}.png`, 300, { bg: '#F4F1E2', grid: false, cutout: true, camera: cam(0.62, 0.44) }, [[o, 'cat', -0.03, 0, 0.12]]);
}
await shot('assets/icon.png', 1024, { bg: '#A9DCC6', grid: false, camera: cam(0.6, 0.5, 0.42) }, [[0, 'cat', -0.03, 0, 0.1]]);
await shot('assets/splash-icon.png', 600, { bg: '#A9DCC6', grid: false, cutout: true, camera: cam(0.64, 0.46) }, [[0, 'cat', -0.03, 0, 0.12]]);
await shot('assets/favicon.png', 64, { bg: '#A9DCC6', grid: false, camera: cam(0.56, 0.48, 0.42) }, [[0, 'cat', -0.03, 0, 0]]);
await b.close();
