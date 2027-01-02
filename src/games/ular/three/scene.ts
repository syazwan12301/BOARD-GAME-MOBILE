import { coats } from '../../../components/cat/coats.ts';
import { bytes } from '../../../three/bytes';
import { axes, onGround, onScreen, Orbit, reach, viewProjection, type Axes, type V3 } from '../../../three/orbit';
import type { GL } from '../../../three/SceneView';
import cats from '../../kucing/three/meshes.json';
import { program, type Program } from '../../naga/three/program';
import { LADDERS, LAST, SNAKES, spot } from '../board';
import { BLUSH, cloth, crew, THREAD } from '../look';
import type { Step } from '../types';
import digits from './digits.json';
import { catFrag, catVert, plainVert, quiltFrag, thingFrag } from './shaders';
import { along, ballShape, corners, dieShape, floorAt, HALF, ladderShape, quiltShape, rails, scrapShape, shadeMap, snakeGirth, snakes, snakeShape, THICK, tongueShape, type Shape } from './shapes';

type Mesh = { vao: WebGLVertexArrayObject; n: number };
type Cat = { x: number; y: number; z: number; yaw: number; sy: number; size: number };
type Beat = { t: number; go: (k: number) => void; first?: () => void };
/** What the page hears while a step plays: the die has settled, the pawn meets a ladder or snake, it is all over. */
export type Tell = { rolled?: () => void; meet?: () => void; hop?: (kind: 'walk' | 'rung') => void; done: () => void };

const ELEVATION = 0.92, FOV = 0.32, FRONT = 6.25, DIE = 0.42, DIE_AT: V3 = [1.5, -THICK + DIE, FRONT];
const linear = (hex: string): V3 => [1, 3, 5].map((i) => (parseInt(hex.slice(i, i + 2), 16) / 255) ** 2) as V3;
const ease = (k: number) => k * k * (3 - 2 * k), out = (k: number) => 1 - (1 - k) ** 3;
const mix = (a: number, b: number, t: number) => a + (b - a) * t;

/** Two cloths and a print for each snake; a paint for each ladder. The last ladder, the one to 100, is gold. */
const skins: [string, string][] = [['#F2785C', '#FFE0A6'], ['#3FA796', '#D5F2DF'], ['#F0B02F', '#C4622D'], ['#9A6CC0', '#F5D3EE'], ['#7FB843', '#F7F0B0'], ['#5390D0', '#DDEFFF'], ['#E884AC', '#8E3E69'], ['#4E8F5B', '#F6C344'], ['#D9595B', '#FFF1E0'], ['#4C6FB5', '#FFC36B']];
const paints = ['#E2604F', '#2F9C86', '#8C62B8', '#4B86C9', '#D9772B', '#C74D86', '#5B9A3A', '#2C7FA3', '#DFA012'];

const spun = (axis: V3, a: number): number[] => { // a turn about an axis, as rows
  const [x, y, z] = axis, c = Math.cos(a), s = Math.sin(a), k = 1 - c;
  return [c + x * x * k, x * y * k - z * s, x * z * k + y * s, y * x * k + z * s, c + y * y * k, y * z * k - x * s, z * x * k - y * s, z * y * k + x * s, c + z * z * k];
};
const times = (a: number[], b: number[]) => [0, 1, 2].flatMap((i) => [0, 1, 2].map((j) => a[i * 3] * b[j] + a[i * 3 + 1] * b[3 + j] + a[i * 3 + 2] * b[6 + j]));
const Q = Math.PI / 2, faceUp: number[][] = [[], spun([1, 0, 0], 0), spun([0, 0, 1], Q), spun([1, 0, 0], -Q), spun([1, 0, 0], Q), spun([0, 0, 1], -Q), spun([1, 0, 0], Math.PI)];
const model = (r: number[], s: number, [x, y, z]: V3) => [r[0] * s, r[3] * s, r[6] * s, 0, r[1] * s, r[4] * s, r[7] * s, 0, r[2] * s, r[5] * s, r[8] * s, 0, x, y, z, 1];
const STILL = model(faceUp[1], 1, [0, 0, 0]);

/** A patchwork board with stuffed snakes lying on it. Draws and moves; knows the board but not the rules. */
export class QuiltScene {
  view = new Orbit(ELEVATION, 5);
  calm = false;
  private at: number[] = []; private cats: Cat[] = []; private mark = -1;
  private queue: Beat[] = []; private t = 0;
  private die = { r: times(spun([0, 1, 0], 0.5), faceUp[1]), p: [...DIE_AT] as V3, up: 1 };
  private awake = snakes.map(() => 0); private bulge = { snake: -1, s: 0 };
  private scraps: { p: V3; v: V3; spin: number; a: number; c: number }[] = [];
  private blink = 3; private time = 0; private dirty = true;
  private w = 0; private h = 0; private eye: V3 = [0, 1, 1]; private look: Axes = axes(0, 1); private tan: [number, number] = [1, 1]; private vp = new Float32Array(16);
  private bg: V3;
  private quilt: Program; private thing: Program; private cat: Program;
  private mesh: { quilt: Mesh; table: Mesh; die: Mesh; tongue: Mesh; scrap: Mesh; kitten: Mesh; eye: Mesh; snakes: Mesh[]; ladders: Mesh[] };
  private tex: WebGLTexture[];

  constructor(private gl: GL, private opts: { bg?: string; hero?: boolean } = {}) {
    this.bg = linear(opts.bg ?? BLUSH);
    this.quilt = program(gl, plainVert, quiltFrag); this.thing = program(gl, plainVert, thingFrag); this.cat = program(gl, catVert, catFrag);
    const far = 60, table: Shape = { v: [[-far, far], [far, far], [far, -far], [-far, -far]].flatMap(([x, z]) => [x, -THICK, z, 0, 1, 0, 0, 0]), i: [0, 1, 2, 0, 2, 3] };
    this.mesh = { quilt: this.load(quiltShape()), table: this.load(table), die: this.load(dieShape()), tongue: this.load(tongueShape()), scrap: this.load(scrapShape()), kitten: this.loadKitten(), eye: this.load(ballShape()), snakes: snakes.map((q) => this.load(snakeShape(q))), ladders: rails.map((_, i) => this.load(ladderShape(i))) };
    gl.bindVertexArray(null);
    const ink = bytes(digits.px), glyphs = new Uint8Array(ink.length * 4); ink.forEach((v, i) => glyphs.fill(v, i * 4, i * 4 + 4));
    // Per square: cloth, print, which corner its number goes in, and the number.
    const plan = new Uint8Array(400), free = corners();
    for (let n = 1; n <= LAST; n++) { const { x, z } = spot(n), c = x + 4.5, r = z + 4.5; plan.set([(c + r * 2) % 5, n === LAST ? 4 : (c * 3 + r * 5 + ((c * r) % 3)) % 4, free[n - 1], n], (r * 10 + c) * 4); }
    this.tex = [this.picture(256, 256, shadeMap(), gl.LINEAR), this.picture(digits.w, digits.h, glyphs, gl.LINEAR_MIPMAP_LINEAR), this.picture(10, 10, plan, gl.NEAREST)];
    this.resize(gl.drawingBufferWidth, gl.drawingBufferHeight);
  }
  private picture(w: number, h: number, px: Uint8Array, min: number) {
    const gl = this.gl, t = gl.createTexture()!; gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, px);
    if (min === gl.LINEAR_MIPMAP_LINEAR) gl.generateMipmap(gl.TEXTURE_2D);
    for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, min], [gl.TEXTURE_MAG_FILTER, min === gl.NEAREST ? gl.NEAREST : gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
    return t;
  }
  private buffers(v: ArrayBufferView, i: ArrayBufferView, attribs: [number, number, boolean, number][], type: number, stride: number, n: number): Mesh {
    const gl = this.gl, vao = gl.createVertexArray()!; gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, v, gl.STATIC_DRAW);
    attribs.forEach(([size, at, norm], k) => { gl.enableVertexAttribArray(k); gl.vertexAttribPointer(k, size, type, norm, stride, at); });
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, i, gl.STATIC_DRAW);
    return { vao, n };
  }
  private load(s: Shape) { return this.buffers(new Float32Array(s.v), new Uint16Array(s.i), [[3, 0, false, 0], [3, 12, false, 0], [2, 24, false, 0]], this.gl.FLOAT, 32, s.i.length); }
  private loadKitten() { const m = cats.kitten, i = bytes(m.i); return this.buffers(bytes(m.v), i, [[4, 0, true, 0], [4, 8, true, 0]], this.gl.SHORT, 16, i.length / 2); }

  resize(w: number, h: number) { if (w && h && (w !== this.w || h !== this.h)) { this.w = w; this.h = h; this.reframe(); } }
  reframe() {
    const v = this.view, ty = Math.tan(FOV / 2), tx = (ty * this.w) / this.h, near = this.opts.hero ? 5.6 : FRONT + 0.75, aim: V3 = [0, 0, this.opts.hero ? 0 : 0.62];
    // A tall view looks down more steeply, so the board fills it.
    const tall = this.opts.hero ? 0 : Math.max(-0.1, Math.min(0.28, (this.h / this.w - 1) * 0.45));
    this.look = axes(v.yaw, Math.min(1.5, ELEVATION + tall + v.tilt)); this.tan = [tx, ty];
    const pts: V3[] = [[-5.5, 0, -5.5], [5.5, 0, -5.5], [-5.5, 0, 5.4], [5.5, 0, 5.4], [-4, -0.3, near], [4, -0.3, near], [-4.5, 0.8, -4.7], [4.5, 0.8, -4.7]];
    const dist = reach(pts, aim, this.look, this.tan) / v.zoom, { fwd } = this.look;
    this.eye = [aim[0] + v.x - fwd[0] * dist, aim[1] - fwd[1] * dist, aim[2] + v.z - fwd[2] * dist];
    viewProjection(this.vp, this.eye, this.look, this.tan, 1, 160); this.dirty = true;
  }
  matrix() { return Array.from(this.vp); }
  pick(u: number, v: number) { return onGround(u, v, this.eye, this.look, this.tan); }
  project(x: number, y: number, z: number) { return onScreen(this.vp, x, y, z); }
  quiet(on: boolean) { this.calm = on; }
  /** Is a touch, 0..1 across the view, on the die? */
  onDie(u: number, v: number) { const d = this.project(...this.die.p), e = this.project(this.die.p[0] + this.look.right[0] * DIE * 2.2, this.die.p[1], this.die.p[2] + this.look.right[2] * DIE * 2.2); return Math.hypot((u - d.u) * this.w, (v - d.v) * this.h) < Math.hypot((e.u - d.u) * this.w, (e.v - d.v) * this.h); }

  /** Where pawn `who` stands on square `n` with the others where they are. */
  private stand(who: number, n: number, at = this.at): V3 {
    if (!n) return [-4.7 + who * 0.86, -THICK, FRONT - 0.05];
    const here = at.flatMap((v, i) => (v === n || i === who ? [i] : [])), { x, z } = spot(n), k = here.indexOf(who), many = here.length;
    const [dx, dz] = many === 1 ? [0, 0.1] : many === 2 ? [k ? 0.24 : -0.24, 0.1] : [k % 2 ? 0.24 : -0.24, k < 2 ? -0.16 : 0.26];
    return [x + dx, floorAt(x + dx, z + dz), z + dz];
  }
  private size(n: number, at = this.at) { return !n ? 1.56 : at.filter((v) => v === n).length > 1 ? 1.2 : 1.56; }

  /** Show a position at once. `turn` gets a quiet ring, or nobody when -1. */
  sync(at: number[], turn: number) {
    this.queue = []; this.t = 0; this.scraps = []; this.awake.fill(0); this.bulge.snake = -1; this.at = [...at]; this.mark = turn;
    this.cats = at.map((n, i) => { const [x, y, z] = this.stand(i, n); return { x, y, z, yaw: 0.35, sy: 1, size: this.size(n) }; });
    this.dirty = true;
  }
  turnTo(who: number) { this.mark = who; this.dirty = true; }

  /** Play one roll from the position last shown. */
  run(s: Step, tell: Tell) {
    while (this.queue.length) { const b = this.queue.shift()!; b.first?.(); b.go(1); } // finish anything unfinished first
    this.t = 0; this.mark = s.who; this.scraps = [];
    const add = (t: number, go: Beat['go'], first?: () => void) => this.queue.push({ t: this.calm ? Math.min(t, 0.22) : t, go, first });
    this.toss(s.n, add);
    add(0.16, () => {}, tell.rolled);
    if (s.kind === 'stay') add(0.35, (k) => { this.cats[s.who].yaw = 0.35 + Math.sin(k * Math.PI * 2) * 0.35; }); // a small shake of the head
    if (s.kind !== 'order' && s.kind !== 'stay') {
      const c = this.cats[s.who], gone = this.at.map((v, i) => (i === s.who ? -1 : v));
      for (let n = s.from + 1; n <= s.to; n++) this.hop(c, () => (n === s.to && s.end === s.to ? this.stand(s.who, n, gone.map((v, i) => (i === s.who ? n : v))) : this.middle(n)), 0.19, 0.3, 'walk', add, tell);
      if (s.kind === 'ladder') {
        const l = rails[LADDERS.findIndex(([a]) => a === s.to)], hops = Math.max(3, Math.round(l.long / 0.5));
        add(0.24, () => {}, tell.meet);
        for (let i = 1; i <= hops; i++) { const t = (i / hops) * l.long, x = l.a.x + l.ux * t, z = l.a.z + l.uz * t; this.hop(c, () => (i === hops ? this.middle(s.end) : [x, floorAt(x, z), z]), 0.125, 0.14, 'rung', add, tell); }
      }
      if (s.kind === 'snake') {
        const k = SNAKES.findIndex(([a]) => a === s.to), q = snakes[k];
        add(0.34, (e) => { this.awake[k] = ease(e); }, tell.meet);
        let was: V3; // on to its neck, then down its back
        add(0.16, (e) => { const a = along(q, 0.62), y = a[1] + snakeGirth(q, 0.62) * 0.8; c.x = mix(was[0], a[0], e); c.z = mix(was[2], a[2], e); c.y = mix(was[1], y, e) + Math.sin(e * Math.PI) * 0.12; }, () => { was = [c.x, c.y, c.z]; });
        add(Math.min(1.7, 0.45 + q.long * 0.15), (e) => {
          const u = mix(0.62, q.long - 0.05, ease(e)), a = along(q, u), b = along(q, u + 0.25);
          c.x = a[0]; c.z = a[2]; c.y = a[1] + snakeGirth(q, u) * 0.8; c.yaw = Math.atan2(b[0] - a[0], b[2] - a[2]) * 0.6; this.bulge = { snake: e < 1 ? k : -1, s: u + 0.34 };
        });
        add(0.3, (e) => { this.awake[k] = 1 - ease(e); });
      }
      this.settle(s, c, add);
      if (s.end === LAST) add(0.01, () => {}, () => this.party());
    }
    add(0.01, () => {}, tell.done);
    this.dirty = true;
  }
  /** A square's middle, for passing through. */
  private middle(n: number): V3 { const { x, z } = spot(n); return [x, floorAt(x, z + 0.1), z + 0.1]; }
  private hop(c: Cat, to: () => V3, t: number, high: number, kind: 'walk' | 'rung', add: (t: number, go: Beat['go'], first?: () => void) => void, tell: Tell) {
    let a: V3, b: V3, yaw = 0, turn = 0;
    add(t, (k) => {
      c.x = mix(a[0], b[0], k); c.z = mix(a[2], b[2], k); c.y = mix(a[1], b[1], k) + (this.calm ? 0 : Math.sin(k * Math.PI) * high);
      c.yaw = mix(yaw, turn, Math.min(1, k * 2)); c.sy = this.calm ? 1 : 1 + 0.10 * Math.sin(k * Math.PI) - 0.08 * Math.max(0, 1 - (1 - k) * 5); c.size = mix(c.size, 1.56, k);
      if (k === 1) { c.sy = 1; tell.hop?.(kind); }
    }, () => { a = [c.x, c.y, c.z]; b = to(); yaw = c.yaw; turn = Math.abs(b[0] - a[0]) > 0.2 ? Math.sign(b[0] - a[0]) * 0.75 : 0.35; });
  }
  /** Make room: everyone slides to their own place on the squares that changed. */
  private settle(s: Extract<Step, { end: number }>, c: Cat, add: (t: number, go: Beat['go'], first?: () => void) => void) {
    let from: Cat[] = [];
    add(0.2, (k) => {
      const e = out(k); this.cats.forEach((v, i) => { const [x, y, z] = this.stand(i, this.at[i]), f = from[i]; v.x = mix(f.x, x, e); v.y = mix(f.y, y, e); v.z = mix(f.z, z, e); v.yaw = mix(f.yaw, 0.35, e); v.size = mix(f.size, this.size(this.at[i]), e); });
    }, () => { this.at[s.who] = s.end; c.sy = 1; from = this.cats.map((v) => ({ ...v })); });
  }
  /** The die trundles in over the table and stops with `n` up. */
  private toss(n: number, add: (t: number, go: Beat['go']) => void) {
    const turn = 0.25 + Math.random() * 0.5, end = times(spun([0, 1, 0], turn), faceUp[n]), run = 3.3, away = Math.random() * 0.5 - 0.25;
    add(0.8, (k) => {
      const e = this.calm ? 1 : out(k), left = (1 - e) * run, a = (left / (DIE * 2)) * Q;
      // It tips over its edges, so its middle rises and falls as it goes, and it bounces once.
      const tip = Math.abs(Math.sin(2 * a)) * DIE * 0.41, air = k < 0.45 ? Math.sin((k / 0.45) * Math.PI) * 0.5 : 0;
      this.die = { up: n, r: times(spun([0, 0, 1], a), end), p: [DIE_AT[0] + left, DIE_AT[1] + tip + air, DIE_AT[2] + away * (1 - e)] };
    });
  }
  /** Scraps of cloth come down once over the winner. */
  private party() {
    if (this.calm) return;
    const { x, z } = spot(LAST);
    for (let i = 0; i < 44; i++) { const a = Math.random() * 6.28, r = Math.random(); this.scraps.push({ p: [x + 0.2, 0.6, z + 0.2], v: [Math.cos(a) * r * 2 + 1.4, 3.6 + Math.random() * 2.4, Math.sin(a) * r * 2 + 1.5], spin: 2 + Math.random() * 4, a, c: i % 5 }); }
  }

  step(dtReal: number) {
    const dt = Math.min(dtReal, 0.05); this.time += dt;
    if (this.view.homing) { this.view.step(dt); this.reframe(); }
    let left = dt;
    while (this.queue.length && left > 0) {
      const b = this.queue[0]; if (b.first) { const f = b.first; b.first = undefined; f(); if (this.queue[0] !== b) break; }
      this.t += left; left = Math.max(0, this.t - b.t); b.go(Math.min(1, this.t / b.t)); this.dirty = true;
      if (this.t >= b.t) { this.queue.shift(); this.t = 0; }
    }
    if (this.scraps.length) {
      this.dirty = true;
      for (const s of this.scraps) { s.v[1] -= 5 * dt; if (s.v[1] < -1.3) s.v[1] = -1.3; s.v[0] *= 1 - 0.8 * dt; s.v[2] *= 1 - 0.8 * dt; for (const i of [0, 1, 2]) s.p[i] += s.v[i] * dt; s.a += s.spin * dt; }
      this.scraps = this.scraps.filter((s) => s.p[1] > -0.2);
    }
    const open = this.blink > 0; this.blink -= dt; if (this.blink < -0.13) this.blink = 3 + Math.random() * 4; if (open !== this.blink > 0) this.dirty = true;
  }

  render() {
    if (!this.dirty) return; // a still board costs nothing
    this.dirty = false;
    const gl = this.gl, { mesh, vp } = this;
    gl.viewport(0, 0, this.w, this.h); gl.disable(gl.BLEND); gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL); gl.depthMask(true); gl.disable(gl.CULL_FACE);
    gl.clearColor(...(this.bg.map(Math.sqrt) as V3), 1); gl.clearDepth(1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    const blobs = new Float32Array(24);
    this.cats.forEach((c, i) => { const g = c.x < -HALF || c.z > HALF ? -THICK : 0.07; blobs.set([c.x, c.z, 0.27 * c.size * 0.8, 1 / (1 + Math.max(0, c.y - g) * 1.6)], i * 4); });
    if (!this.opts.hero) blobs.set([this.die.p[0], this.die.p[2], DIE * 1.25, 1 / (1 + Math.max(0, this.die.p[1] - DIE_AT[1]) * 2)], 16);
    const draw = (m: Mesh) => { gl.bindVertexArray(m.vao); gl.drawElements(gl.TRIANGLES, m.n, gl.UNSIGNED_SHORT, 0); };

    const q = this.quilt; gl.useProgram(q.p);
    this.tex.forEach((t, i) => { gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, t); q.set('1i', ['uShade', 'uDigits', 'uPlan'][i], i); });
    q.set('Matrix4fv', 'uViewProj', false, vp); q.set('Matrix4fv', 'uModel', false, STILL); q.set('4fv', 'uBlobs', blobs); q.set('3fv', 'uCloth', cloth.flatMap(linear)); q.set('3f', 'uBg', ...this.bg); q.set('3f', 'uThread', ...linear(THREAD));
    q.set('2f', 'uBulge', 0, 0);
    const m = this.cats[this.mark], on = m && this.at[this.mark] > 0; q.set('4f', 'uMark', on ? m.x : 99, on ? m.z : 99, 0, on ? 1 : 0);
    q.set('1f', 'uTable', 1); draw(mesh.table); q.set('1f', 'uTable', 0); draw(mesh.quilt);

    const t = this.thing; gl.useProgram(t.p);
    t.set('Matrix4fv', 'uViewProj', false, vp); t.set('4fv', 'uBlobs', blobs); t.set('3f', 'uEye', ...this.eye); t.set('Matrix4fv', 'uModel', false, STILL);
    t.set('1i', 'uKind', 1); t.set('3f', 'uB', ...linear('#FFF4E2'));
    mesh.ladders.forEach((l, i) => { t.set('3f', 'uA', ...linear(paints[i])); draw(l); });
    t.set('1i', 'uKind', 0);
    mesh.snakes.forEach((s, i) => { t.set('2f', 'uBulge', this.bulge.s, this.bulge.snake === i ? 0.05 : 0); t.set('3f', 'uA', ...linear(skins[i][0])); t.set('3f', 'uB', ...linear(skins[i][1])); t.set('1i', 'uPrint', i % 5); t.set('1f', 'uLong', snakes[i].long); draw(s); });
    t.set('2f', 'uBulge', 0, 0);
    snakes.forEach((s, i) => {
      const a = along(s, 0.25), b = along(s, 0.02), yaw = Math.atan2(-(b[2] - a[2]), b[0] - a[0]), r = spun([0, 1, 0], yaw), up = this.awake[i];
      t.set('3f', 'uA', ...linear(skins[i][0])); t.set('1f', 'uAwake', up); t.set('1i', 'uKind', 2);
      for (const o of [-1, 1]) { const x = Math.cos(yaw) * 0.02 + Math.sin(yaw) * 0.125 * o, z = -Math.sin(yaw) * 0.02 + Math.cos(yaw) * 0.125 * o; t.set('Matrix4fv', 'uModel', false, model(r, 0.1 * (1 + up * 0.12), [a[0] + x, a[1] + 0.195, a[2] + z])); draw(mesh.eye); }
      t.set('1i', 'uKind', 3); t.set('3f', 'uA', ...linear('#D8434A')); const n = along(s, 0.06); t.set('Matrix4fv', 'uModel', false, model(r, mix(0.72, 1.25, up), [n[0], 0.14 + Math.max(0, a[1] - 0.27), n[2]])); draw(mesh.tongue);
    });
    if (!this.opts.hero) { t.set('1i', 'uKind', 4); t.set('Matrix4fv', 'uModel', false, model(this.die.r, DIE, this.die.p)); draw(mesh.die); }
    t.set('1i', 'uKind', 3);
    for (const s of this.scraps) { t.set('3f', 'uA', ...linear(['#F2785C', '#3FA796', '#F0B02F', '#9A6CC0', '#FFF6E3'][s.c])); t.set('Matrix4fv', 'uModel', false, model(times(spun([0, 1, 0], s.a), spun([1, 0, 0], s.a * 1.3)), 1, s.p)); draw(mesh.scrap); }

    const c = this.cat; gl.useProgram(c.p); c.set('Matrix4fv', 'uViewProj', false, vp); c.set('1f', 'uBlink', this.blink < 0 ? 1 : 0);
    this.cats.forEach((v, i) => {
      const k = coats[crew[i].coat]; c.set('3f', 'uFur', ...linear(k.fur)); c.set('3f', 'uDark', ...linear(k.dark)); c.set('3f', 'uMuzzle', ...linear(k.muzzle)); c.set('3f', 'uIris', ...linear(k.eye));
      c.set('1i', 'uCoat', k.pattern === 'tabby' ? 0 : k.pattern === 'tuxedo' ? 1 : 2); c.set('3f', 'uPos', v.x, v.y, v.z); c.set('4f', 'uBody', v.size, v.sy, 0.1, v.yaw); draw(mesh.kitten);
    });
    gl.bindVertexArray(null); gl.flush(); gl.endFrameEXP?.();
  }
}
