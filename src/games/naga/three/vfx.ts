import type { V3 } from '../../../three/orbit';
import type { GL } from '../../../three/SceneView';
import { drift } from './vfx/ambient.ts';
import { big, bursts, quiet, shades, softly, type Kit } from './vfx/bursts.ts';
import { decalFrag, decalVert, flat_, grounds, particleFrag, particleVert, pieceFrag, pieceVert, shadeFrag, sprites, trailFrag, trailVert } from './vfx/glsl.ts';
import { build, STRIDE } from './vfx/meshes.ts';
import { Pieces, PIECES, shapes, type Ground } from './vfx/physics.ts';
import { bytes, CORNERS, D, Decals, DECALS, Dice, FLOATS, MOTES, Particles, PARTICLES, SEGMENTS, Trails, TRAILS, type Ramp } from './vfx/sim.ts';

/** Every effect there is. The scene asks for them by name and never knows how they are drawn. */
export type Burst =
  | 'dust' | 'rubble' | 'landing' | 'spark' | 'egg' | 'coin' | 'meat' | 'gold' | 'crystal' | 'milk' | 'tuck' | 'grown' | 'guild' | 'fire' | 'step' | 'ring' | 'win';
export type Ambient = { round: number; caves: boolean[][] };
export type Camera = { vp: Float32Array; eye: V3; right: V3; up: V3; w: number; h: number };
/** `to` sends things there along an arc (egg, coin, meat, gold, crystal, milk) or aims the breath (fire). `n` is how many pieces. */
export type VfxOpts = { color?: V3; to?: V3; size?: number; n?: number; delay?: number };
/** What to leave bound after drawing. expo-gl cannot say what was bound before, and asking for the rest makes the phone wait, so the scene tells us once. */
export type Host = { program: WebGLProgram | null; texture: WebGLTexture | null; blend: boolean };

type Wait = { t: number; every: number; last: number; from: number; run: (t: number) => void };
const SHEET = 512, SLICE = 32, PIECE = 11; // floats for one solid piece: place and size, turn, three colours
/** The light on solid pieces through the day: dawn, day, dusk, night. */
const suns: V3[] = [[1.02, 0.93, 0.92], [1.06, 1.0, 0.92], [1.05, 0.88, 0.80], [0.84, 0.84, 1.0]], fills: V3[] = [[0.92, 0.86, 1.02], [0.95, 0.90, 1.0], [0.82, 0.72, 1.0], [0.62, 0.60, 0.95]];

class Program {
  private at = new Map<string, WebGLUniformLocation | null>(); readonly p: WebGLProgram;
  private gl: GL;
  constructor(gl: GL, vert: string, frag: string) {
    this.gl = gl; const p = this.p = gl.createProgram()!;
    for (const [type, src] of [[gl.VERTEX_SHADER, vert], [gl.FRAGMENT_SHADER, frag]] as const) {
      const s = gl.createShader(type)!; gl.shaderSource(s, src); gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(`Effects shader: ${gl.getShaderInfoLog(s)}`);
      gl.attachShader(p, s); gl.deleteShader(s);
    }
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(`Effects program: ${gl.getProgramInfoLog(p)}`);
  }
  // Every write goes through here. A uniform that was optimised away has no place, and expo-gl on iOS would write over place 0 instead.
  private find(name: string) { let at = this.at.get(name); if (at === undefined) { at = this.gl.getUniformLocation(this.p, name); this.at.set(name, at); } return at; }
  f1(name: string, x: number) { const at = this.find(name); if (at) this.gl.uniform1f(at, x); }
  i1(name: string, x: number) { const at = this.find(name); if (at) this.gl.uniform1i(at, x); }
  f3(name: string, v: V3) { const at = this.find(name); if (at) this.gl.uniform3f(at, v[0], v[1], v[2]); }
  m4(name: string, v: Float32Array) { const at = this.find(name); if (at) this.gl.uniformMatrix4fv(at, false, v); }
}
/** Numbers for the graphics chip, with ready-made shorter views so that sending a few does not make anything new. */
class Rows {
  readonly f: Float32Array; readonly b: Uint8Array; readonly buffer: WebGLBuffer; private views: Float32Array[] = [];
  private gl: GL; private row: number;
  constructor(gl: GL, rows: number, row: number) {
    this.gl = gl; this.row = row; const n = Math.ceil(rows / SLICE) * SLICE; this.f = new Float32Array(n * row); this.b = new Uint8Array(this.f.buffer);
    for (let i = 1; i * SLICE <= n; i++) this.views.push(this.f.subarray(0, i * SLICE * row));
    this.buffer = gl.createBuffer()!; gl.bindBuffer(gl.ARRAY_BUFFER, this.buffer); gl.bufferData(gl.ARRAY_BUFFER, this.f.byteLength, gl.DYNAMIC_DRAW);
  }
  send(n: number) { const gl = this.gl; gl.bindBuffer(gl.ARRAY_BUFFER, this.buffer); gl.bufferData(gl.ARRAY_BUFFER, this.views[Math.ceil(n / SLICE) - 1], gl.DYNAMIC_DRAW); }
  /** Attributes from `first` on: positive sizes are floats, negative ones are colour bytes. */
  wire(first: number, sizes: number[], divisor: number) {
    const gl = this.gl; gl.bindBuffer(gl.ARRAY_BUFFER, this.buffer); let off = 0;
    sizes.forEach((s, i) => { gl.enableVertexAttribArray(first + i); gl.vertexAttribPointer(first + i, Math.abs(s), s > 0 ? gl.FLOAT : gl.UNSIGNED_BYTE, s < 0, this.row * 4, off); if (divisor) gl.vertexAttribDivisor(first + i, divisor); off += s > 0 ? s * 4 : 4; });
  }
}

/**
 * Particles, trails and tumbling pieces. All of it lives in world space and dies by itself.
 *
 * What it expects when it draws: the right frame buffer and viewport, depth test on (LEQUAL), depth writes on, culling off, no scissor.
 * What it leaves behind: blend as `host.blend` says with the usual (SRC_ALPHA, ONE_MINUS_SRC_ALPHA; ZERO, ONE), depth writes on, no vertex array,
 * texture unit 0 active with `host.texture`, and `host.program` in use. Set `host` once. The constructor also leaves the screen's own frame buffer and its full viewport.
 */
export class Vfx {
  calm = false; // Reduce Motion, or effects turned down
  host: Host = { program: null, texture: null, blend: false };
  private gl: GL; private dice = new Dice(); private p = new Particles(this.dice); private d = new Decals(); private r = new Trails(); private b = new Pieces(); private air: Ambient | null = null;
  private waits: Wait[] = []; private clock = 0; private wasCalm = false; private floor: Ground | null = null; private kit: Kit;
  private dot: Program; private lay: Program; private line: Program; private body: Program; private shade: Program;
  private quad: WebGLBuffer; private sheets: WebGLTexture[] = []; private vaos: WebGLVertexArrayObject[] = []; private meshes: { vao: WebGLVertexArrayObject; n: number; rows: Rows; count: number }[] = [];
  private dots: Rows; private marks: Rows; private lines: Rows; private pose = new Float32Array(8); private buffers: WebGLBuffer[] = [];

  /** `ground` gives the height of the hill at a place, so that pieces land on it. Without it the ground is as high as the place an effect starts from. */
  constructor(gl: GL, ground?: Ground) {
    this.gl = gl; if (ground) this.ground = ground;
    this.quad = this.fixed(new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]));
    this.sheets = [this.paint(sprites), this.paint(grounds)];
    this.dot = new Program(gl, particleVert, particleFrag); this.lay = new Program(gl, decalVert, decalFrag); this.line = new Program(gl, trailVert, trailFrag); this.body = new Program(gl, pieceVert, pieceFrag); this.shade = new Program(gl, decalVert, shadeFrag);
    const corners = () => { const v = gl.createVertexArray()!; this.vaos.push(v); gl.bindVertexArray(v); gl.bindBuffer(gl.ARRAY_BUFFER, this.quad); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0); };
    corners(); this.dots = new Rows(gl, PARTICLES + MOTES, FLOATS); this.dots.wire(1, [3, 3, 4, -4, -4, -4], 1);
    corners(); this.marks = new Rows(gl, Math.max(DECALS, PIECES), FLOATS); this.marks.wire(1, [3, 3, 4, -4, -4, -4], 1);
    const v = gl.createVertexArray()!; this.vaos.push(v); gl.bindVertexArray(v); this.lines = new Rows(gl, TRAILS, CORNERS * 9); // one row is one whole trail
    ([[3, 0], [3, 12], [-4, 24], [-4, 28], [-4, 32]] as const).forEach(([s, off], i) => { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, Math.abs(s), s > 0 ? gl.FLOAT : gl.UNSIGNED_BYTE, s < 0, 36, off); });
    const index = new Uint16Array(TRAILS * SEGMENTS * 6); let o = 0;
    for (let t = 0; t < TRAILS; t++) for (let s = 0; s < SEGMENTS; s++) { const a = t * CORNERS + s * 2; for (const k of [a, a + 1, a + 2, a + 1, a + 3, a + 2]) index[o++] = k; }
    this.buffers.push(gl.createBuffer()!); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this.buffers[this.buffers.length - 1]); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, index, gl.STATIC_DRAW);
    for (const shape of shapes) {
      const data = new Float32Array(build[shape]()), vao = gl.createVertexArray()!; this.vaos.push(vao); gl.bindVertexArray(vao); this.fixed(data);
      [3, 3, 1].reduce((off, s, i) => { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, s, gl.FLOAT, false, STRIDE * 4, off * 4); return off + s; }, 0);
      const rows = new Rows(gl, PIECES, PIECE); rows.wire(3, [4, 4, -4, -4, -4], 1); this.meshes.push({ vao, n: data.length / STRIDE, rows, count: 0 });
    }
    gl.bindVertexArray(null);
    this.kit = {
      p: this.p, d: this.d, r: this.r, b: this.b, dice: this.dice, floor: (x, z, y) => this.high(x, z, y),
      later: (wait, run) => { this.waits.push({ t: wait, every: 0, last: 0, from: 0, run }); }, flow: (wait, last, every, run) => { this.waits.push({ t: wait, every, last, from: 0, run }); },
      tint: (i, c, shine, through) => { if (i >= 0) bytes(this.b.paint, i * 12, c, shine, through, 0); },
    };
  }
  set ground(f: Ground | null) { this.floor = f; this.b.ground(f); }
  private high(x: number, z: number, y: number) { const g = this.floor ? this.floor(x, z) : y; return Number.isFinite(g) ? g : y; }
  private fixed(data: Float32Array) { const gl = this.gl, b = gl.createBuffer()!; this.buffers?.push(b); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW); return b; }
  /** Paint one sheet with a shader, once. */
  private paint(frag: string): WebGLTexture {
    const gl = this.gl, p = new Program(gl, flat_, frag), t = gl.createTexture()!, f = gl.createFramebuffer()!, vao = gl.createVertexArray()!;
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, SHEET, SHEET, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
    gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0);
    gl.viewport(0, 0, SHEET, SHEET); gl.disable(gl.BLEND); gl.disable(gl.DEPTH_TEST); gl.disable(gl.CULL_FACE); gl.useProgram(p.p);
    gl.bindVertexArray(vao); gl.bindBuffer(gl.ARRAY_BUFFER, this.quad); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    gl.bindVertexArray(null); gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.deleteFramebuffer(f); gl.deleteVertexArray(vao); gl.useProgram(null); gl.deleteProgram(p.p);
    gl.bindTexture(gl.TEXTURE_2D, t); gl.generateMipmap(gl.TEXTURE_2D); gl.bindTexture(gl.TEXTURE_2D, null); gl.viewport(0, 0, gl.drawingBufferWidth, gl.drawingBufferHeight); gl.enable(gl.DEPTH_TEST);
    return t;
  }

  /** Turned calm a moment ago: what still flies is gone at once. */
  private hush() { if (this.calm && !this.wasCalm) this.clear(); this.wasCalm = this.calm; }
  private clear() { this.p.clear(); this.d.clear(); this.r.clear(); this.b.clear(); this.waits.length = 0; }
  emit(what: Burst, at: V3, opts: VfxOpts = {}) {
    this.hush();
    if (opts.delay && opts.delay > 0) { const from: V3 = [...at], o = { ...opts, delay: 0 }; this.kit.later(opts.delay, () => this.emit(what, from, o)); return; }
    const s = opts.size ?? 1, own = opts.color ? shades(opts.color) : null, f = this.high(at[0], at[2], at[1]);
    if (!this.calm) { bursts[what](this.kit, at, opts, s, f, own); return; }
    // Light alone: it is there, and it fades.
    const c = own ?? quiet[what], r = (big[what] ?? 0.8) * s; this.d.add(D.pool, c, at[0], f, at[2], r, r, 0.8, 0, 0, 0.9, 0.5, 0.6);
    const [x, y, z] = opts.to ?? at; this.p.add(softly, c, x, y + (opts.to ? 0 : 0.25 * s), z, 0, 0, 0, r * 0.7, 0.8, -99);
  }
  ambient(a: Ambient) { this.air = a; }
  step(dt: number) {
    this.hush();
    let left = Math.min(0.1, Math.max(0, dt)); this.clock += left; const parts = Math.ceil(left * 60 - 1e-6), h = parts ? left / parts : 0;
    for (; left > 1e-6; left -= h) {
      this.p.step(h); this.d.step(h); this.r.step(h); this.b.step(h);
      let kept = 0;
      for (let i = 0; i < this.waits.length; i++) {
        const w = this.waits[i]; w.t -= h; let done = false;
        while (w.t <= 0 && !done) { w.run(w.last ? w.from / w.last : 0); if (!w.every) done = true; else { w.t += w.every; w.from += w.every; done = w.from >= w.last; } }
        if (!done) this.waits[kept++] = w;
      }
      this.waits.length = kept;
    }
  }
  /** True while something is in the air, so the scene keeps drawing. Slow ambient motes do not count. */
  busy() { return this.p.live + this.d.live + this.r.live + this.b.live + this.waits.length > 0; }
  /** What is alive, for budgets and tests. */
  count() { return { particles: this.p.live, decals: this.d.live, trails: this.r.live, pieces: this.b.live }; }

  /** Solid pieces, drawn with the figures: call before anything see-through. */
  solid(cam: Camera) {
    if (!this.b.live) return;
    const gl = this.gl, b = this.b, q = this.pose; let dark = 0;
    for (const m of this.meshes) m.count = 0;
    for (let i = 0; i < PIECES; i++) {
      if (!b.on[i] || b.age[i] < 0) continue;
      b.pose(i, q, 0); if (q[3] < 0.002) continue;
      const m = this.meshes[b.shape[i]], w = m.count++ * PIECE; m.rows.f.set(q, w); for (let j = 0; j < 12; j++) m.rows.b[(w + 8) * 4 + j] = b.paint[i * 12 + j];
      if (b.on[i] === 3) continue;
      // Higher up, the shadow is wider and fainter.
      const o = dark++ * FLOATS, f = this.marks.f, up = Math.max(0, q[1] - b.floor[i]); f[o] = q[0]; f[o + 1] = b.floor[i] + 0.02; f[o + 2] = q[2]; f[o + 3] = q[3] * (1.25 + up * 0.5); f[o + 4] = f[o + 5] = f[o + 6] = f[o + 7] = f[o + 8] = f[o + 9] = 0;
      bytes(this.marks.b, (o + 10) * 4, ink, 0.5 / (1 + up * 5), 0, 0);
    }
    if (dark) {
      gl.enable(gl.BLEND); gl.blendFuncSeparate(gl.ONE, gl.ONE_MINUS_SRC_ALPHA, gl.ZERO, gl.ONE); gl.depthMask(false);
      gl.useProgram(this.shade.p); this.shade.m4('uViewProj', cam.vp); this.shade.f3('uEye', cam.eye); this.marks.send(dark); gl.bindVertexArray(this.vaos[1]); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, dark); gl.depthMask(true); gl.disable(gl.BLEND);
    } else gl.disable(gl.BLEND);
    const day = Math.max(0, Math.min(3, this.air?.round ?? 1)); gl.useProgram(this.body.p); this.body.m4('uViewProj', cam.vp); this.body.f3('uEye', cam.eye); this.body.f3('uSun', suns[day]); this.body.f3('uFill', fills[day]);
    for (const m of this.meshes) if (m.count) { m.rows.send(m.count); gl.bindVertexArray(m.vao); gl.drawArraysInstanced(gl.TRIANGLES, 0, m.n, m.count); }
    this.leave();
  }
  /** Light and smoke, drawn last. `glow` draws only what shines, for the bloom pass. */
  draw(cam: Camera, glow: boolean) {
    const gl = this.gl, only = glow ? 1 : 0, air = this.air && !this.calm ? this.air : null;
    if (!this.p.live && !this.d.live && !this.r.live && !air) return;
    gl.enable(gl.BLEND); gl.depthMask(false); gl.activeTexture(gl.TEXTURE0);
    // Colours are already multiplied by how solid they are, so one pass can both cover and add.
    if (glow) gl.blendFunc(gl.ONE, gl.ONE); else gl.blendFuncSeparate(gl.ONE, gl.ONE_MINUS_SRC_ALPHA, gl.ZERO, gl.ONE);
    let n = this.d.fill(this.marks.f, this.marks.b);
    if (n) { gl.useProgram(this.lay.p); this.lay.m4('uViewProj', cam.vp); this.lay.f3('uEye', cam.eye); this.lay.f1('uGlow', only); this.lay.i1('uSheet', 0); gl.bindTexture(gl.TEXTURE_2D, this.sheets[1]); this.marks.send(n); gl.bindVertexArray(this.vaos[1]); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, n); }
    n = this.r.fill(cam.eye, this.lines.f, this.lines.b);
    if (n) { gl.useProgram(this.line.p); this.line.m4('uViewProj', cam.vp); this.line.f1('uGlow', only); this.lines.send(n); gl.bindVertexArray(this.vaos[2]); gl.drawElements(gl.TRIANGLES, n * SEGMENTS * 6, gl.UNSIGNED_SHORT, 0); }
    n = this.p.fill(cam.right, cam.up, this.dots.f, this.dots.b);
    if (air) n = drift(this.clock, air.round, air.caves, this.dots.f, this.dots.b, n);
    if (n) { gl.useProgram(this.dot.p); this.dot.m4('uViewProj', cam.vp); this.dot.f3('uRight', cam.right); this.dot.f3('uUp', cam.up); this.dot.f1('uGlow', only); this.dot.i1('uSheet', 0); gl.bindTexture(gl.TEXTURE_2D, this.sheets[0]); this.dots.send(n); gl.bindVertexArray(this.vaos[0]); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, n); }
    this.leave();
  }
  private leave() {
    const gl = this.gl, h = this.host; gl.bindVertexArray(null); gl.depthMask(true); gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ZERO, gl.ONE); if (h.blend) gl.enable(gl.BLEND); else gl.disable(gl.BLEND);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, h.texture); gl.useProgram(h.program);
  }
  dispose() {
    const gl = this.gl; this.clear(); this.air = null;
    for (const v of this.vaos) gl.deleteVertexArray(v); for (const t of this.sheets) gl.deleteTexture(t); for (const p of [this.dot, this.lay, this.line, this.body, this.shade]) gl.deleteProgram(p.p);
    for (const b of [...this.buffers, this.dots.buffer, this.marks.buffer, this.lines.buffer, ...this.meshes.map((m) => m.rows.buffer)]) gl.deleteBuffer(b);
    this.vaos = []; this.sheets = []; this.buffers = []; this.meshes = [];
  }
}
const ink: Ramp = [36, 20, 44, 0, 0, 0, 0, 0, 0];
