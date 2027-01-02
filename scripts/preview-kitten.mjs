// Contact sheets of the Ular Tangga kitten in headless Chromium.
//   node scripts/preview-kitten.mjs <outDir> <module path> <exportName> [args as JSON array] [frames=12] [view=game|side|front] [coat=0..3]
//       an Act, or a function returning one -> <exportName>.png. It travels one square by `go`: +x from the game's view, +z from the others.
//   node scripts/preview-kitten.mjs <outDir> poses [view=side] [coat]   every channel of Pose at both ends -> poses-<view>.png
//   node scripts/preview-kitten.mjs <outDir> turn [pose as JSON] [coat]  one pose from eight sides and above -> turn.png
/* global T */
import { createRequire } from 'node:module';
import { Buffer } from 'node:buffer';
import { execSync } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
const { chromium } = createRequire('/')('playwright');
const [dir, what, ...rest] = process.argv.slice(2), mode = what === 'poses' || what === 'turn' ? what : 'act', root = process.cwd(), out = resolve(dir), tag = `kitten-${process.pid}`;
mkdirSync(out, { recursive: true });
const job = { mode, ...(mode === 'act' ? { name: rest[0], args: JSON.parse(rest[1] ?? '[]'), frames: Number(rest[2] ?? 12), view: rest[3] ?? 'game', coat: Number(rest[4] ?? 0) } : mode === 'poses' ? { name: `poses-${rest[0] ?? 'side'}`, view: rest[0] ?? 'side', coat: Number(rest[1] ?? 0) } : { name: 'turn', pose: JSON.parse(rest[0] ?? '{}'), coat: Number(rest[1] ?? 0) }) };
const at = `${root}/src/games/ular`;
writeFileSync(`${out}/${tag}.ts`, [`export * from '${at}/three/kitten.ts'; export * from '${at}/anim/pose.ts'; export * from '${root}/src/three/orbit.ts'; export * from '${root}/src/three/program.ts'; export * from '${root}/src/components/cat/coats.ts'; export { default as raw } from '${at}/three/kitten.json'; export { plainVert } from '${at}/three/shaders.ts'; export { crew } from '${at}/look.ts';`, mode === 'act' ? `import * as acts from '${resolve(what)}'; export { acts };` : ''].join('\n'));
execSync(`npx --yes esbuild ${out}/${tag}.ts --bundle --format=iife --global-name=T --outfile=${out}/${tag}.js --log-level=error`, { stdio: 'inherit' });
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] }), p = await b.newPage();
p.on('console', (m) => console.log(m.text())); p.on('pageerror', (e) => console.log('ERR', e.message));
await p.addScriptTag({ content: readFileSync(`${out}/${tag}.js`, 'utf8') });
const url = await p.evaluate((job) => {
  const W = 360, H = 330, c = document.createElement('canvas'); c.width = W * 2; c.height = H * 2;
  const gl = c.getContext('webgl2', { preserveDrawingBuffer: true, antialias: true }), cat = T.program(gl, T.kittenVert, T.kittenFrag);
  const plain = T.program(gl, T.plainVert, `#version 300 es
precision highp float; in vec3 vWorld, vNor, vObj; in vec2 vUv; out vec4 o; uniform vec4 uShade;
void main() { vec2 g = abs(fract(vWorld.xz * 2.0 + 0.5) - 0.5); float l = smoothstep(0.018, 0.008, min(g.x, g.y)); vec3 c = mix(vec3(0.72, 0.88, 0.80), vec3(0.50, 0.72, 0.63), l);
  o = vec4(c * (1.0 - 0.32 * uShade.w * smoothstep(1.3, 0.3, length(vWorld.xz - uShade.xy) / uShade.z)), 1.0); }`);
  const vao = (v, i, list, stride) => { const a = gl.createVertexArray(); gl.bindVertexArray(a); gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, v, gl.STATIC_DRAW); list.forEach(([n, at, norm, type], k) => { gl.enableVertexAttribArray(k); gl.vertexAttribPointer(k, n, type, norm, stride, at); }); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, i, gl.STATIC_DRAW); return a; };
  const k = T.loadKitten(T.raw), body = vao(k.v, k.i, T.layout(gl), T.STRIDE), F = gl.FLOAT, R = 9;
  const ground = vao(new Float32Array([[-R, R], [R, R], [R, -R], [-R, -R]].flatMap(([x, z]) => [x, 0, z, 0, 1, 0, 0, 0])), new Uint16Array([0, 1, 2, 0, 2, 3]), [[3, 0, false, F], [3, 12, false, F], [2, 24, false, F]], 32);
  const linear = (hex) => [1, 3, 5].map((i) => (parseInt(hex.slice(i, i + 2), 16) / 255) ** 2), SIZE = 1.56, rows = new Float32Array(T.BONE_FLOATS), vp = new Float32Array(16);
  gl.enable(gl.DEPTH_TEST); gl.viewport(0, 0, c.width, c.height);
  const still = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
  /** One picture. cam: [yaw, elevation], spot: [x, y, z, yaw], seen: how much of the world is as tall as the picture. */
  const shoot = (pose, [yaw, el], [x, y, z, face], aim, seen, coat) => {
    const look = T.axes(yaw, el), tan = [0.08 * W / H, 0.08], far = seen / 2 / 0.08, eye = aim.map((v, i) => v - look.fwd[i] * far); T.viewProjection(vp, eye, look, tan, far - 6, far + 8);
    gl.clearColor(0.72, 0.88, 0.80, 1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.useProgram(plain.p); plain.set('Matrix4fv', 'uViewProj', false, vp); plain.set('Matrix4fv', 'uModel', false, still); plain.set('2f', 'uBulge', 0, 0); plain.set('4f', 'uShade', x, z, 0.36, 1 / (1 + Math.max(0, y) * 1.6)); gl.bindVertexArray(ground); gl.drawElements(gl.TRIANGLES, 6, gl.UNSIGNED_SHORT, 0);
    T.bones(pose, rows); if (rows.some((v) => !Number.isFinite(v))) console.log('NaN in bones');
    const q = T.coats[T.crew[coat].coat], s = Math.sin(face) * SIZE, n = Math.cos(face) * SIZE;
    gl.useProgram(cat.p); cat.set('Matrix4fv', 'uViewProj', false, vp); cat.set('Matrix4fv', 'uModel', false, [n, 0, -s, 0, 0, SIZE, 0, 0, s, 0, n, 0, x, y, z, 1]); cat.set('4fv', 'uBones', rows);
    cat.set('3f', 'uFur', ...linear(q.fur)); cat.set('3f', 'uDark', ...linear(q.dark)); cat.set('3f', 'uMuzzle', ...linear(q.muzzle)); cat.set('3f', 'uIris', ...linear(q.eye)); cat.set('1i', 'uCoat', q.pattern === 'tabby' ? 0 : q.pattern === 'tuxedo' ? 1 : 2); cat.set('2f', 'uEyes', pose.eyes, pose.joy);
    gl.bindVertexArray(body); gl.drawElements(gl.TRIANGLES, k.count, gl.UNSIGNED_SHORT, 0);
    const e = gl.getError(); if (e) console.log('GL error', e);
  };
  const cams = { game: [0, 1.0], side: [-Math.PI / 2, 0.12], front: [0, 0.15] }, shots = [];
  const keep = (label) => { const o = document.createElement('canvas'); o.width = W; o.height = H; const x = o.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(c, 0, 0, W, H); x.fillStyle = '#234'; x.font = '14px sans-serif'; x.fillText(label, 8, 18); shots.push(o); };
  let cols = 4;
  if (job.mode === 'act') {
    const e = T.acts[job.name]; if (e === undefined) throw new Error(`no export ${job.name}; there are: ${Object.keys(T.acts).join(', ')}`);
    const act = typeof e === 'function' ? e(...job.args) : e; console.log(job.name, 'lasts', act.time.toFixed(2), 's');
    for (let i = 0; i < job.frames; i++) {
      const t = i / (job.frames - 1), m = act.at(t), g = m.go, cam = cams[job.view]; if (!cam) throw new Error(`view ${job.view}?`);
      const spot = job.view === 'game' ? [g, m.up, 0, 0.75] : [0, m.up, g, 0];
      shoot(m.pose, cam, spot, job.view === 'game' ? [0.5, 0.45, 0] : job.view === 'side' ? [0, 0.62, 0.5] : [0, 0.62, 0.5], job.view === 'front' ? 1.75 : 2.2, job.coat); keep(`${i}  ${(t * act.time).toFixed(2)}s  go ${g.toFixed(2)}  up ${m.up.toFixed(2)}`);
    }
  } else if (job.mode === 'turn') {
    const pose = { ...T.rest(), ...job.pose };
    for (let i = 0; i < 8; i++) { shoot(pose, [i * Math.PI / 4, i % 2 ? 0.3 : 0.12], [0, 0, 0, 0], [0, 0.5, 0], 1.5, job.coat); keep(`${i * 45} deg`); }
    for (const [f, n] of [[0.35, 0], [-0.75, 1], [0.75, 2], [Math.PI, 3]]) { shoot(pose, cams.game, [0, 0, 0, f], [0, 0.4, 0], 1.5, n); keep(`game, facing ${f.toFixed(2)}`); }
  } else {
    cols = 6;
    const list = [['rest', {}]], put = (n, a, z) => list.push([`${n} ${a}`, { [n]: a }], [`${n} ${z}`, { [n]: z }]), leg = (who, ch, v) => { const l = T.rest().legs; for (const i of who) l[i][ch] = v; return { legs: l }; };
    list.push(['drop 0.5', { drop: 0.5 }]); put('drop', 1, 0.8); list[list.length - 1] = ['drop 1 sit 1', { drop: 1, sit: 1 }]; put('sit', 0.5, 1); put('pitch', -0.5, 0.5); put('roll', -0.4, 0.4); put('arch', -0.8, 0.9); put('bend', -0.6, 0.6); put('stretch', -0.3, 0.3); put('squash', -0.3, 0.3);
    for (const [n, who] of [['front', [0]], ['back', [2]]]) { for (const v of [-0.5, 0.5]) list.push([`${n} swing ${v}`, leg(who, 'swing', v)]); list.push([`${n} lift 1`, leg(who, 'lift', 1)]); for (const v of [-0.3, 0.4]) list.push([`${n} splay ${v}`, leg(who, 'splay', v)]); }
    { const l = T.rest().legs; l[0].swing = l[1].swing = 1.3; l[2].swing = l[3].swing = -1.3; list.push(['leap: swing 1.3 / -1.3', { legs: l }]); } { const l = T.rest().legs; l.forEach((q) => { q.lift = 1; }); list.push(['all lifted', { legs: l }]); }
    put('headYaw', -0.8, 0.8); put('headPitch', -0.5, 0.5); put('headTilt', -0.5, 0.5); put('tailSway', -1, 1); put('tailLift', -1.4, 0.7); put('tailCurl', -1, 1.2); put('ears', -1, 1); put('eyes', 1, -1); list.push(['joy 1', { joy: 1 }], ['roll 1.57', { roll: 1.57 }], ['roll 3.14', { roll: 3.14 }], ['bow', { pitch: -0.5, headPitch: 0.3, legs: T.rest().legs.map((l, i) => ({ ...l, swing: i < 2 ? 1.1 : 0 })) }]);
    for (const [n, q] of list) { shoot({ ...T.rest(), ...q }, cams[job.view], [0, 0, 0, job.view === 'game' ? 0.6 : 0], [0, job.view === 'game' ? 0.4 : 0.56, 0], 1.45, job.coat); keep(n); }
  }
  const o = document.createElement('canvas'); o.width = W * cols; o.height = H * Math.ceil(shots.length / cols); shots.forEach((s, i) => o.getContext('2d').drawImage(s, (i % cols) * W, Math.floor(i / cols) * H)); return o.toDataURL();
}, job);
writeFileSync(`${out}/${job.name}.png`, Buffer.from(url.split(',')[1], 'base64')); console.log(`${out}/${job.name}.png`);
await b.close();
for (const e of ['ts', 'js']) execSync(`rm -f "${out}/${tag}.${e}"`);
