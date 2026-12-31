import { coats, dragons, kinds } from '../cards.ts';
import type { Hill, Keeper } from '../types.ts';
import { axes, dot, onGround, onScreen, Orbit, reach, viewProjection, type Axes, type V3 } from '../../../three/orbit';
import type { GL } from '../../../three/SceneView';
import { bytes } from '../../../three/bytes';
import raw from './meshes.json';
import signs from './signs.json';
import { frag, vert } from './shaders';

type Setter = '1f' | '3f' | '1i' | 'Matrix4fv';
export type MeshName = keyof typeof raw;
type Name = MeshName | 'quad';
type Mesh = { vao: WebGLVertexArrayObject; n: number; inst: WebGLBuffer };
type Paint = [V3, V3, V3];
/** Something standing on the hill. `t` runs from 0 to 1 as it arrives. */
type Item = { mesh: Name; at: V3; size: number; yaw: number; paint: Paint; seed: number; t: number; wait: number; kind: number; sign: number; drop: number };

const COL = 2.3, ROW = 3.3, RISE = 1.15, X0 = -3.45, Z0 = -3.3, FLOATS = 17, ARRIVE = 0.42, STRIDE = 3.4;
export const ELEVATION = 0.86;
const rgb = (hex: string): V3 => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255) as V3;
const ease = (t: number) => t * t * (3 - 2 * t);
/** The middle of a space, on the ground. */
export const spaceAt = (c: number, i: number): V3 => [X0 + i * COL, (2 - c) * RISE, Z0 + c * ROW - 0.28];
/** A stone on the path: 0 before the first space, 4 after the last. */
export const stoneAt = (c: number, k: number): V3 => [X0 + (k - 0.5) * COL, (2 - c) * RISE, Z0 + c * ROW + 1.02];
/** Where an explorer waits at the mouth of a cave. */
export const mouthAt = (c: number): V3 => [-5.55, (2 - c) * RISE, Z0 + c * ROW + 0.35];
export const campAt: V3 = [5.2, 0, Z0 + 2 * ROW + 0.35];
/** Camp nests, by the lowest path. */
export const nestAt = (n: number): V3 => [4.95 + n * 0.52, 0, Z0 + 2 * ROW - 0.5];

const eggs: Paint[] = [['#DDEFE6', '#8FC6B7', '#5B9C94'], ['#F6E0C4', '#E9B979', '#B87A3C'], ['#E6D7F2', '#B79AD8', '#7C5AA8'], ['#F7D3D0', '#E08E90', '#A9525C']].map((p) => p.map(rgb) as Paint);
const stuff: Paint[] = [['#C5414E', '#F2A39B', '#7E2531'], ['#EDB23A', '#FFF1B8', '#A9701B'], ['#8D5FC6', '#DCC6F4', '#573587'], ['#F7F4EA', '#CFE3EC', '#7FA0B4']].map((p) => p.map(rgb) as Paint);
const wood: Paint = [rgb('#B08A60'), rgb('#D9BC8E'), rgb('#8A6440')], stone: Paint = [rgb('#CFC4BC'), rgb('#EFE8DC'), rgb('#8D7F80')], back: Paint = [rgb('#2F7F83'), rgb('#F4E9CF'), rgb('#1D4F55')];
/** What grows in a space once it is dug, by the look of its cave card. */
const looks: { mesh: MeshName; paint: Paint }[] = [
  { mesh: 'crystal', paint: [rgb('#9A7BD0'), rgb('#DCC6F4'), rgb('#573587')] }, { mesh: 'shroom', paint: [rgb('#D8625A'), rgb('#F6EBDD'), rgb('#8A2F35')] }, { mesh: 'pine', paint: [rgb('#4E8A74'), rgb('#B9D8B9'), rgb('#2C5A4F')] },
  { mesh: 'crystal', paint: [rgb('#5FA8B8'), rgb('#D3EDF0'), rgb('#2B6474')] }, { mesh: 'shroom', paint: [rgb('#D79A3C'), rgb('#FBF1D9'), rgb('#8D5A1A')] },
];
const still = (paint: Paint, mesh: Name, at: V3, size = 1, yaw = 0, seed = 0): Item => ({ mesh, at, size, yaw, paint, seed, t: 1, wait: 0, kind: 0, sign: 0, drop: 0 });

/** One player's hill and everything on it. Knows where things stand, not whose turn it is. */
export class HillScene {
  yaw = 0; view: Orbit; reduceMotion = false;
  onLand?: (what: 'dragon' | 'egg' | 'thing') => void;
  private gl: GL; private p: WebGLProgram; private set: (kind: Setter, name: string, ...v: unknown[]) => void; private mesh: Partial<Record<Name, Mesh>> = {}; private tex: WebGLTexture;
  private items = new Map<string, Item>(); private lit: Item[] = []; private dirty = true; private idle = 0; private drawn = new Float32Array(16); private owner = -1;
  private walker = { from: campAt, to: campAt, t: 1, last: 1, paint: stone, face: 0 }; private trail: V3[] = []; private stood: { c: number; k: number } | null = null;
  private eye: V3 = [0, 1, 1]; private look: Axes = axes(0, 1); private tan: [number, number] = [1, 1]; private vp = new Float32Array(16); private w = 0; private h = 0; private bg: V3; private elevation: number;

  constructor(gl: GL, private opts: { bg: string; elevation?: number; bare?: boolean }) {
    this.gl = gl; this.bg = rgb(opts.bg); this.elevation = opts.elevation ?? ELEVATION; this.view = new Orbit(this.elevation, 6);
    const p = this.p = gl.createProgram()!;
    for (const [type, src] of [[gl.VERTEX_SHADER, vert], [gl.FRAGMENT_SHADER, frag]] as const) {
      const s = gl.createShader(type)!;
      gl.shaderSource(s, src.trim()); gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(`Shader: ${gl.getShaderInfoLog(s)}`);
      gl.attachShader(p, s);
    }
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(`Program: ${gl.getProgramInfoLog(p)}`);
    const cache = new Map<string, WebGLUniformLocation | null>();
    this.set = (kind, name, ...v) => {
      if (!cache.has(name)) cache.set(name, gl.getUniformLocation(p, name));
      const at = cache.get(name);
      // Never write to a missing uniform: expo-gl on iOS would overwrite location 0 instead.
      if (at) (gl as unknown as Record<string, (...a: unknown[]) => void>)[`uniform${kind}`](at, ...v);
    };
    const q = 32767 / 32; // half a unit each way
    const quad = new Int16Array([[-q, -q], [q, -q], [q, q], [-q, q]].flatMap(([x, z]) => [x, 0, z, 32767, 0, 32767, 0, 0]));
    this.load('quad', new Uint8Array(quad.buffer), new Uint8Array(new Uint16Array([0, 2, 1, 0, 3, 2]).buffer));
    gl.bindVertexArray(null);
    this.tex = gl.createTexture()!;
    gl.bindTexture(gl.TEXTURE_2D, this.tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, signs.w, signs.h, 0, gl.RGBA, gl.UNSIGNED_BYTE, bytes(signs.px));
    gl.generateMipmap(gl.TEXTURE_2D);
    for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
    this.resize(gl.drawingBufferWidth, gl.drawingBufferHeight);
  }
  /** Most games show a few of the dragons, so a figure is unpacked the first time it is drawn. */
  private get(name: Name): Mesh {
    const m = raw[name as MeshName];
    return this.mesh[name] ?? this.load(name, bytes(m.v), bytes(m.i));
  }
  private load(name: Name, v: Uint8Array, idx: Uint8Array): Mesh {
    const gl = this.gl, vao = gl.createVertexArray()!;
    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, v, gl.STATIC_DRAW);
    for (const i of [0, 1]) { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, 4, gl.SHORT, true, 16, i * 8); }
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, idx, gl.STATIC_DRAW);
    const inst = gl.createBuffer()!;
    gl.bindBuffer(gl.ARRAY_BUFFER, inst);
    [4, 4, 3, 3, 3].reduce((off, size, i) => { gl.enableVertexAttribArray(2 + i); gl.vertexAttribPointer(2 + i, size, gl.FLOAT, false, FLOATS * 4, off * 4); gl.vertexAttribDivisor(2 + i, 1); return off + size; }, 0);
    return (this.mesh[name] = { vao, n: idx.length / 2, inst });
  }

  /** Bring the hill in line with a player. Another player's hill is simply there; news on the same one arrives piece by piece. */
  sync(s: Hill, who: number, coat: string, opts: { still?: boolean } = {}) {
    const calm = opts.still || this.reduceMotion || this.owner !== who, want = this.lay(s.keepers[who]);
    this.owner = who; this.walker.paint = [rgb(coat), rgb('#FFF6E6'), rgb('#C4483F')]; this.dirty = true;
    let queue = 0;
    for (const [k, it] of want) {
      const old = this.items.get(k);
      if (old && old.mesh === it.mesh) { it.t = old.t; it.wait = old.wait; } else if (!calm) { it.t = 0; it.wait = queue++ * 0.12; }
    }
    this.items = want;
    if (opts.still) { this.trail = []; this.stood = null; this.walker = { ...this.walker, from: campAt, to: campAt, t: 1 }; }
  }
  /** Everything one keeper owns, each with a name that stays the same from turn to turn. */
  private lay(k: Keeper): Map<string, Item> {
    const out = new Map<string, Item>(), put = (id: string, it: Item, drop = 0) => out.set(id, { ...it, drop });
    k.rooms.forEach((row, c) => row.forEach((r, i) => {
      const [x, y, z] = spaceAt(c, i), id = `${c}${i}`;
      if (r.cave === null) { put(`rock${id}`, still([[0.78, 0.73, 0.74], [0.9, 0.87, 0.85], [0.5, 0.44, 0.5]].map((v, n) => v.map((q, j) => q * 0.72 + rgb(['#D9465F', '#EFA32B', '#8A63C9'][c])[j] * (n === 2 ? 0.2 : 0.28)) as V3) as Paint, 'rubble', [x, y, z], 1.02, i * 2.1 + c)); return; }
      const look = looks[r.cave < 0 ? [1, 4, 0][c] : ((r.cave * 7) % 5)];
      put(`grow${id}`, still(look.paint, look.mesh, [x - 0.78, y, z - 0.42], 0.78, i + c)); put(`grew${id}`, still(look.paint, look.mesh, [x + 0.84, y, z - 0.5], 0.56, i * 2 + 1));
      if (r.dragon === null) return;
      const d = dragons[r.dragon], coat = coats[d.coat], lift = Math.min(6, r.under.length) * 0.055, size = { large: 1.16, medium: 1.18, small: 1.24, hatchling: 1.14 }[d.size];
      for (let n = 0; n < Math.min(6, r.under.length); n++) put(`under${id}:${n}`, still(back, 'slab', [x + Math.sin(n * 2.4) * 0.05, y + n * 0.055, z + Math.cos(n * 3) * 0.04], 0.98, Math.sin(n * 1.7) * 0.07));
      put(`dragon${id}:${d.id}`, still([rgb(coat.body), rgb(coat.belly), rgb(coat.trim)], kinds[d.kind].name.toLowerCase() as MeshName, [x, y + lift, z - 0.1], size, 0.12 + (i - 1.5) * -0.09, d.id % 17), 0.5);
      const wide = Math.min(0.38, 1.5 / Math.max(1, d.nests));
      for (let n = 0; n < d.nests; n++) {
        const at: V3 = [x + (n - (d.nests - 1) / 2) * wide, y + 0.01, z + 0.76];
        put(`nest${id}:${n}`, still(wood, 'nest', at, 0.8, n));
        if (n < r.eggs) put(`egg${id}:${n}`, still(eggs[(c + i + n) % 4], 'egg', [at[0], at[1] + 0.03, at[2]], 0.98, n, n), 0.4);
      }
      let n = 0;
      r.cache.forEach((many, g) => { for (let m = 0; m < many && n < 10; m++, n++) put(`store${id}:${g}:${m}`, still(stuff[g], 'puck', [x + (n % 2 ? 0.98 : -0.98), y + Math.floor(n / 2) * 0.085, z + 0.42], 0.9, n), 0.4); });
    }));
    for (const n of [0, 1]) { put(`camp${n}`, still(wood, 'nest', nestAt(n), 1.05, n)); if (n < k.nest) put(`campegg${n}`, still(eggs[n + 1], 'egg', [nestAt(n)[0], 0.04, nestAt(n)[2]], 1.2, n), 0.4); }
    // The path: what each stone gives as the explorer passes.
    [0, 1, 2].forEach((c) => [c, 3, c, 4, [5, 6, 4][c]].forEach((sign, i) => {
      const [x, y, z] = stoneAt(c, i), on = i === 0 || k.rooms[c][i - 1].dragon !== null;
      put(`stone${c}${i}`, still(on ? stone : [[0.86, 0.82, 0.8], [0.9, 0.87, 0.85], [0.6, 0.55, 0.58]], 'puck', [x, y - 0.03, z], 1.72));
      put(`sign${c}${i}`, { ...still(stone, 'quad', [x, y + 0.13, z], 0.5), kind: 2, sign, seed: on ? 1 : 0.55 });
    }));
    return out;
  }
  /** Light a ring round each space the player may choose. */
  light(at: V3[]) { this.lit = at.map((p) => ({ ...still([rgb('#FFC93C'), stone[1], stone[2]], 'quad', [p[0], p[1] + 0.035, p[2]], 2.14), kind: 4 })); this.dirty = true; }
  /** Put the explorer at stone `k` of a cave, walking there from an earlier stone of the same one. Null sends it back to camp. */
  stand(at: { c: number; k: number } | null) {
    const was = this.stood; this.stood = at; this.dirty = true;
    const on = (c: number, k: number): V3 => { const p = stoneAt(c, k); return [p[0], p[1], p[2] + 0.1]; };
    if (!at) { this.trail = []; this.walker = { ...this.walker, from: campAt, to: campAt, t: 1 }; return; }
    const same = was?.c === at.c && was.k <= at.k, first = same ? on(at.c, was.k) : mouthAt(at.c), go = Array.from({ length: at.k - (same ? was.k : -1) }, (_, i) => on(at.c, at.k - i)).reverse();
    if (this.reduceMotion) { this.trail = []; this.walker = { ...this.walker, from: on(at.c, at.k), to: on(at.c, at.k), t: 1 }; return; }
    // Between caves it does not climb about: it is simply at the next mouth.
    if (!same) { this.walker = { ...this.walker, from: first, to: first, t: 1 }; this.trail = go; } else this.trail.push(...go);
  }
  resize(w: number, h: number) { if (!w || !h || (w === this.w && h === this.h)) return; this.w = w; this.h = h; this.dirty = true; this.frame(); }
  private frame() {
    const v = this.view, ty = Math.tan(0.16), at: Axes = axes(this.yaw, this.elevation);
    this.tan = [ty * (this.w / this.h || 1), ty]; this.look = axes(this.yaw + v.yaw, this.elevation + v.tilt);
    const [x0, x1, z0, z1] = this.opts.bare ? [-4.7, 4.7, -4.9, 4.2] : [-6.0, 6.0, -5.1, 4.75];
    const box: V3[] = [[x0, 3.6, z0], [x1, 3.6, z0], [x0, 2.3, -1.6], [x1, 2.3, -1.6], [x0, 0, z1], [x1, 0, z1]];
    // Fit once, from the front, so that turning the board never changes how far away it is.
    const lo = Math.min(...box.map((p) => dot(p, at.up))), hi = Math.max(...box.map((p) => dot(p, at.up))), aim = (lo + hi) / 2;
    const mid: V3 = [at.up[0] * aim, at.up[1] * aim, at.up[2] * aim], back = reach(box, mid, at, this.tan) * 1.01, d = back / v.zoom, { fwd } = this.look;
    this.eye = [mid[0] + v.x - fwd[0] * d, mid[1] - fwd[1] * d, mid[2] + v.z - fwd[2] * d];
    viewProjection(this.vp, this.eye, this.look, this.tan, Math.max(1, d - 14), d + 16);
  }
  reframe() { this.frame(); }
  pick(u: number, v: number) { return onGround(u, v, this.eye, this.look, this.tan); }
  matrix() { return Array.from(this.vp); }
  project(p: V3) { return onScreen(this.vp, ...p); }
  settled() { return !this.trail.length && this.walker.t >= 1 && [...this.items.values()].every((i) => i.t >= 1); }

  step(real: number) {
    const dt = Math.min(real, 1 / 20);
    for (const [k, it] of this.items) {
      if (it.t >= 1) continue;
      this.dirty = true;
      if (it.wait > 0) { it.wait -= dt; continue; }
      it.t = Math.min(1, it.t + dt / ARRIVE);
      if (it.t === 1 && it.drop) this.onLand?.(k.startsWith('dragon') ? 'dragon' : k.includes('egg') ? 'egg' : 'thing');
    }
    const w = this.walker;
    if (w.t < 1) { w.t = Math.min(1, w.t + dt / w.last); this.dirty = true; }
    else if (this.trail.length) {
      const to = this.trail.shift()!, far = Math.hypot(to[0] - w.to[0], to[2] - w.to[2]);
      this.walker = { ...w, from: w.to, to, t: 0, last: Math.max(0.12, far / STRIDE), face: Math.atan2(to[0] - w.to[0], to[2] - w.to[2]) };
    }
    this.view.step(this.reduceMotion ? 9 : dt); this.frame();
  }
  private batch(name: Name, rows: number[], kind: number) {
    if (!rows.length) return;
    const gl = this.gl, m = this.get(name);
    gl.bindVertexArray(m.vao); gl.bindBuffer(gl.ARRAY_BUFFER, m.inst); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(rows), gl.DYNAMIC_DRAW);
    this.set('1f', 'uKind', kind); gl.drawElementsInstanced(gl.TRIANGLES, m.n, gl.UNSIGNED_SHORT, 0, rows.length / FLOATS);
  }
  render() {
    const gl = this.gl;
    if (!this.w) return;
    // A still board is not drawn again, only refreshed now and then in case the screen lost it.
    if (!this.dirty && ++this.idle < 30 && this.vp.every((v, i) => v === this.drawn[i])) return;
    this.dirty = false; this.idle = 0; this.drawn.set(this.vp);
    this.begin(this.bg, 1);
    const flat = [0, 0, 0, 1, 0, 1, 0, 0, ...stone.flat()];
    this.set('3f', 'uFar', this.w / this.h, this.look.right[2], 0.36);
    gl.depthMask(false); this.batch('quad', flat, 5); gl.depthMask(true);
    gl.enable(gl.BLEND); gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ZERO, gl.ONE);
    this.batch('hill', flat, 1);
    const figures = new Map<Name, number[]>(), glass = new Map<Name, number[]>(), shadows: number[] = [], marks: number[] = [], rings: number[] = [];
    const add = (to: Map<Name, number[]>, k: Name, row: number[]) => { const l = to.get(k); if (l) l.push(...row); else to.set(k, row); };
    for (const it of this.items.values()) {
      if (it.t <= 0) continue;
      const t = ease(it.t), y = it.at[1] + (this.reduceMotion ? 0 : it.drop * (1 - t));
      if (it.kind === 2) { marks.push(...it.at, it.size, 0, it.seed * t, 0, it.sign, ...it.paint.flat()); continue; }
      add(t < 1 ? glass : figures, it.mesh, [it.at[0], y, it.at[2], it.size, it.yaw, t, it.seed, 0, ...it.paint.flat()]);
      if (it.drop >= 0.5) shadows.push(it.at[0], it.at[1] + 0.03, it.at[2], 1.9 * it.size, 0, t, 0, 0, ...stone.flat());
    }
    for (const it of this.lit) rings.push(...it.at, it.size, 0, 0.95, 0, 0, ...it.paint.flat());
    if (!this.opts.bare) {
      const w = this.walker, t = w.t, p = [0, 1, 2].map((i) => w.from[i] + (w.to[i] - w.from[i]) * t), hop = Math.abs(Math.sin(t * Math.PI * Math.max(1, Math.round(w.last * 3)))) * (t < 1 ? 0.05 : 0);
      add(figures, 'explorer', [p[0], p[1] + hop, p[2], 1.05, t < 1 ? w.face * 0.8 : 0, 1, 3, 0, ...w.paint.flat()]);
      shadows.push(p[0], p[1] + 0.03, p[2], 0.8, 0, 1, 0, 0, ...stone.flat());
    }
    gl.depthMask(false);
    this.batch('quad', shadows, 3); this.batch('quad', rings, 4);
    gl.depthMask(true); gl.disable(gl.BLEND);
    for (const [k, rows] of figures) this.batch(k, rows, 0);
    gl.enable(gl.BLEND);
    for (const [k, rows] of glass) this.batch(k, rows, 0);
    this.batch('quad', marks, 2);
    gl.disable(gl.BLEND);
    this.end();
  }
  /** One dragon alone on nothing, for its card. */
  portrait(id: number, yaw = 0.42) {
    const d = dragons[id], coat = coats[d.coat], gl = this.gl, look = axes(0, 0.2), tan: [number, number] = [0.14, 0.14], [tall, back] = [[0.76, 6.4], [0.88, 7.0], [0.82, 7.6], [0.52, 5.0], [0.56, 6.2], [0.74, 6.2], [0.7, 6.6], [0.52, 5.2], [0.6, 5.2], [0.62, 5.9], [0.52, 4.6], [0.56, 4.8]][d.kind];
    this.eye = [-look.fwd[0] * back, tall - look.fwd[1] * back, -look.fwd[2] * back]; viewProjection(this.vp, this.eye, look, tan, 1, 20);
    this.begin([0, 0, 0], 0);
    this.batch(kinds[d.kind].name.toLowerCase() as MeshName, [0, 0, 0, 1, id % 2 ? -yaw : yaw, 1, id % 17, 0, ...rgb(coat.body), ...rgb(coat.belly), ...rgb(coat.trim)], 0);
    gl.flush();
  }
  private begin(bg: V3, a: number) {
    const gl = this.gl;
    gl.viewport(0, 0, this.w, this.h); gl.disable(gl.BLEND); gl.disable(gl.CULL_FACE); gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL); gl.depthMask(true);
    gl.clearColor(...bg, a); gl.clearDepth(1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.useProgram(this.p); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, this.tex);
    this.set('Matrix4fv', 'uViewProj', false, this.vp); this.set('3f', 'uEye', ...this.eye); this.set('3f', 'uBg', ...this.bg); this.set('1i', 'uSigns', 0);
  }
  private end() { this.gl.bindVertexArray(null); this.gl.flush(); this.gl.endFrameEXP?.(); }
}
