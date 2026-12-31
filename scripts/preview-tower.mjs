// Renders a bot-built tower in headless Chromium. Usage: node scripts/preview-tower.mjs <outDir> [turns] [yaw] [--art]
// --art writes the home screen picture, assets/tangga/hero.jpg.
import { createRequire } from 'node:module';
import { execSync } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
const { chromium } = createRequire('/')('playwright');
const art = process.argv.includes('--art'), [out, turns = '9', yaw = art ? '0.5' : '0'] = process.argv.slice(2).filter((a) => a !== '--art');
writeFileSync(`${out}/tower-entry.ts`, `export * from '${process.cwd()}/src/games/tangga/three/scene'; export * from '${process.cwd()}/src/games/tangga/engine'; export * from '${process.cwd()}/src/games/tangga/ai';`);
execSync(`npx --yes esbuild ${out}/tower-entry.ts --bundle --format=iife --global-name=T --outfile=${out}/tower.js --log-level=error`, { stdio: 'inherit' });
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const p = await b.newPage();
p.on('console', (m) => console.log(m.text())); p.on('pageerror', (e) => console.log('ERR', e.message));
await p.addScriptTag({ content: readFileSync(`${out}/tower.js`, 'utf8') });
const url = await p.evaluate(({ turns, yaw, art }) => {
  const w = art ? 1120 : 786, h = art ? 1000 : 1000, c = document.createElement('canvas'); c.width = w * 2; c.height = h * 2;
  const gl = c.getContext('webgl2', { preserveDrawingBuffer: true, antialias: true });
  const s = new T.TowerScene(gl, { bg: '#BFE3EE', elevation: art ? 0.62 : undefined }), r = T.mulberry(art ? 8 : 4);
  let g = T.newTower(['bot', 'bot'], true, 0, 4);
  for (let i = 0; i < turns; i++) { const idea = T.think(g, 'normal', r); g = T.finish(idea ? T.build(g, idea.path) : T.rest(g), 'normal'); if (g.phase === 'lotong') g = T.seatLotong(g, T.pickPerch(g, r)); }
  s.yaw = yaw; s.sync(g, [], { still: true }); s.resize(c.width, c.height); for (let i = 0; i < 60; i++) s.step(0.05); s.render();
  if (gl.getError()) console.log('GL error');
  const o = document.createElement('canvas'); o.width = w; o.height = h; const x = o.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(c, 0, 0, w, h);
  return o.toDataURL(art ? 'image/jpeg' : 'image/png', 0.9);
}, { turns: +turns, yaw: +yaw, art });
if (art) mkdirSync('assets/tangga', { recursive: true });
writeFileSync(art ? 'assets/tangga/hero.jpg' : `${out}/tower.png`, Buffer.from(url.split(',')[1], 'base64'));
await b.close();
