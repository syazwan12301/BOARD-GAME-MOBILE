// Bakes Gua Naga's dragons, explorer, tokens and hill into meshes.json. Usage: node scripts/bake-naga.mjs [name ...]
// With names it bakes only those and leaves the others as they are. The tools are in naga/clay.mjs, the figures in naga/dragons.mjs, the rest in naga/things.mjs.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { Worker, isMainThread, parentPort } from 'node:worker_threads';
import { explorer, kinds } from './naga/dragons.mjs';
import { things } from './naga/things.mjs';

const FIGURES = [...Object.keys(kinds), 'explorer'], NAMES = [...FIGURES, ...Object.keys(things)], file = new URL('../src/games/naga/three/meshes.json', import.meta.url), hinges = new URL('../src/games/naga/three/hinges.ts', import.meta.url);
const bake = (name) => {
  const { c, hinge } = name === 'explorer' ? explorer() : kinds[name] ? kinds[name]() : { c: things[name]() };
  if (name !== 'hill') c.shade(name === 'rubble' ? 28 : 48, kinds[name] ? 0.5 : 0.3);
  const mesh = c.pack(); return { name, mesh, hinge, said: `${name}: ${c.p.length} vertices, ${c.i.length / 3} triangles` };
};
if (!isMainThread) parentPort.on('message', (name) => parentPort.postMessage(bake(name)));
else {
  const old = existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : {}, pins = existsSync(hinges) ? JSON.parse(readFileSync(hinges, 'utf8').match(/= (\{[\s\S]*\});/)[1]) : {}, some = process.argv.slice(2), todo = NAMES.filter((n) => !some.length || some.includes(n)).sort((a, b) => (b === 'hill') - (a === 'hill'));
  await Promise.all(Array.from({ length: Math.min(4, todo.length) }, () => new Promise((done, fail) => {
    const w = new Worker(new URL(import.meta.url)), next = () => { const n = todo.shift(); if (n) w.postMessage(n); else { w.terminate(); done(); } };
    w.on('message', ({ name, mesh, hinge, said }) => { old[name] = mesh; if (hinge) pins[name] = [hinge.wing, hinge.neck, hinge.tail, hinge.jaw].flat().map((v) => +v.toFixed(3)); console.log(said); next(); }); w.on('error', fail); next();
  })));
  writeFileSync(file, JSON.stringify(Object.fromEntries(NAMES.filter((n) => old[n]).map((n) => [n, old[n]]))));
  writeFileSync(hinges, `/** Written by scripts/bake-naga.mjs: where each figure turns. Wing, neck, tail and jaw, x y z each. */\nexport const hinges: Record<string, readonly number[]> = {\n${FIGURES.filter((n) => pins[n]).map((n) => `  ${JSON.stringify(n)}: ${JSON.stringify(pins[n])}`).join(',\n')}\n};\n`);
}
