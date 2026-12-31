import { DX, DZ, FLOWERS_EACH, gridOf, MAPS, N, SPAN } from '../engine';
import { axes, dot, onGround, onScreen, Orbit, viewProjection, type Axes, type V3 } from '../../../three/orbit';
import type { GL } from '../../../three/SceneView';
import type { Piece, Spot, Tower } from '../types';
import raw from './meshes.json';
import { groundFrag, groundVert, pieceFrag, pieceVert } from './shaders';

type Setter = '1f' | '2f' | '3f' | '4fv' | '1i' | 'Matrix4fv';
type Prog = { p: WebGLProgram; set: (kind: Setter, name: string, ...v: unknown[]) => void };
type MeshName = keyof typeof raw;
type Mesh = { vao: WebGLVertexArrayObject; n: number; inst: WebGLBuffer; room: number };
/** `t` runs 0 to 1 while a piece settles; `last` is how long that takes. */
type Item = { p: Piece; draft: boolean; t: number; last: number; seed: number };
/** `t` runs 0 to 1 along the arc, `a` 0 to 1 while fading in. */
type Guest = { mesh: MeshName; at: V3; from: V3; t: number; a: number; last: number; size: number; shown: boolean };
/** What the camera must keep in view: how far back that is, and how low and high it may aim. */
type Need = { back: number; hi: number; lo: number };

export const LEVEL = 0.86;
const MID = (N - 1) / 2, SIDE = 12.9, W = 26, ACROSS = 8, DOWN = 5, FLOATS = 12;
/** A piece settles from this high, over this long at most; a whole staircase takes no longer than RUN. */
const DROP = LEVEL * 0.6, SETTLE = 0.2, RUN = 1.8, REFIT = 1, HEADROOM = 2.6;
const KIND: Record<MeshName, number> = { block: 0, tall: 0, bridge: 1, sprout: 2, fern: 2, lotong: 3, frog: 4, butterfly: 5, ball: 6, pot: 7 };
const HOME = { lotong: [-7, -0.68, 15.1], butterfly: [0, 1.2, 15], frog: [5.6, -0.68, 15] } satisfies Record<string, V3>;
const LEAF = ['sprout', 'fern', 'pot'] as const;
const bytes = (b64: string) => { const s = atob(b64); const a = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) a[i] = s.charCodeAt(i); return a; };
const linear = (hex: string): V3 => [1, 3, 5].map((i) => (parseInt(hex.slice(i, i + 2), 16) / 255) ** 2) as V3;
const keyOf = (p: Piece) => `${p.k}${p.x},${p.y},${p.z},${p.d ?? ''}`;
const ease = (t: number) => t * t * (3 - 2 * t);
/** The outermost points of a tower, one for each way a camera may look at it. */
const AROUND: V3[] = Array.from({ length: 8 }, (_, i) => [Math.cos(i * Math.PI / 4) * 0.9, 0.44, Math.sin(i * Math.PI / 4) * 0.9]);
const world = (s: Spot): V3 => [s.x - MID, s.y * LEVEL, s.z - MID];

/** The tray, the tower on it and its three visitors. Knows where things stand, not whose turn it is. */
export class TowerScene {
  onLand?: (k: Piece['k']) => void;
  /** The board's own best angle. What the player does goes in `view`. */
  yaw = 0.1; view: Orbit;
  private items = new Map<string, Item>();
  private guest: Record<'lotong' | 'frog' | 'butterfly', Guest>;
  private calm = false; private dirty = true; private idle = 0; private drawn = new Float32Array(16);
  private gl: GL; private ground: Prog; private piece: Prog; private quad: WebGLVertexArrayObject; private mesh = {} as Record<MeshName, Mesh>;
  private tex: WebGLTexture; private solid = new Uint8Array(W * ACROSS * W * DOWN * 4); private stale = true; private peak = 0;
  private eye: V3 = [0, 1, 1]; private look: Axes = axes(0, 1); private elevation: number;
  private tan: [number, number] = [1, 1]; private vp = new Float32Array(16); private w = 0; private h = 0; private aspect = 0;
  /** The tower's outline the camera is fitted to, and the one it is easing from. */
  private tops: V3[] = AROUND.map((): V3 => [0, 0, 0]); private was = this.tops; private fitted = 1;
  private bg: V3; private ground8 = new Float32Array(64); private left = [0, 0, 0];
  private lit = new Float32Array(64); private glow = new Float32Array(64);
  /** Set when the phone asks for less motion: pieces and visitors then fade in where they stand. */
  reduceMotion = false;

  constructor(gl: GL, private opts: { bg: string; elevation?: number; cutout?: boolean }) {
    this.gl = gl; this.bg = linear(opts.bg);
    this.elevation = opts.elevation ?? 1.02; this.view = new Orbit(this.elevation, SIDE);
    this.ground = this.program(groundVert, groundFrag); this.piece = this.program(pieceVert, pieceFrag);
    this.quad = gl.createVertexArray()!;
    gl.bindVertexArray(this.quad);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    for (const [name, m] of Object.entries(raw) as [MeshName, { v: string; i: string }][]) {
      const vao = gl.createVertexArray()!, idx = bytes(m.i);
      gl.bindVertexArray(vao);
      gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
      gl.bufferData(gl.ARRAY_BUFFER, bytes(m.v), gl.STATIC_DRAW);
      for (const i of [0, 1]) { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, 4, gl.SHORT, true, 16, i * 8); }
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
      gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, idx, gl.STATIC_DRAW);
      const inst = gl.createBuffer()!;
      gl.bindBuffer(gl.ARRAY_BUFFER, inst);
      for (const i of [0, 1, 2]) { gl.enableVertexAttribArray(2 + i); gl.vertexAttribPointer(2 + i, 4, gl.FLOAT, false, FLOATS * 4, i * 16); gl.vertexAttribDivisor(2 + i, 1); }
      this.mesh[name] = { vao, n: idx.length / 2, inst, room: 0 };
    }
    gl.bindVertexArray(null);
    this.tex = gl.createTexture()!;
    const seat = (mesh: MeshName, size: number, at: V3, shown: boolean): Guest => ({ mesh, at, from: at, t: 1, a: 1, last: 1, size, shown });
    this.guest = { lotong: seat('lotong', 2.1, HOME.lotong, true), frog: seat('frog', 2.0, HOME.frog, false), butterfly: seat('butterfly', 1.9, HOME.butterfly, false) };
    this.resize(gl.drawingBufferWidth, gl.drawingBufferHeight);
  }

  private program(vs: string, fs: string): Prog {
    const gl = this.gl, p = gl.createProgram()!;
    for (const [type, src] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]] as const) {
      const s = gl.createShader(type)!;
      gl.shaderSource(s, src.trim()); gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(`Shader: ${gl.getShaderInfoLog(s)}`);
      gl.attachShader(p, s);
    }
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(`Program: ${gl.getProgramInfoLog(p)}`);
    const cache = new Map<string, WebGLUniformLocation | null>();
    return {
      p,
      set: (kind, name, ...v) => {
        if (!cache.has(name)) cache.set(name, gl.getUniformLocation(p, name));
        const at = cache.get(name);
        // Never write to a missing uniform: expo-gl on iOS would overwrite location 0 instead.
        if (at) (gl as unknown as Record<string, (...a: unknown[]) => void>)[`uniform${kind}`](at, ...v);
      },
    };
  }

  /** Bring the table in line with the game. New pieces settle one after another, then the visitors move. */
  sync(s: Tower, draft: Piece[] = [], opts: { still?: boolean; visitors?: boolean } = {}) {
    MAPS[s.map].join('').split('').forEach((c, i) => { this.ground8[i] = 'LDG'.indexOf(c); });
    this.left = [0, 1, 2].map((t) => FLOWERS_EACH - [...s.pieces, ...draft].filter((p) => p.k === 'flower' && p.c === t).length);
    this.dirty = true;
    const want = new Map<string, { p: Piece; draft: boolean }>(), before = this.items.size;
    for (const p of s.pieces) want.set(keyOf(p), { p, draft: false });
    for (const p of draft) want.set(keyOf(p), { p, draft: true });
    for (const k of this.items.keys()) if (!want.has(k)) { this.items.delete(k); this.stale = true; }
    const added: Item[] = [];
    for (const [k, v] of want) {
      const old = this.items.get(k);
      if (old) { old.p = v.p; old.draft = v.draft; continue; }
      const it: Item = { ...v, t: opts.still ? 1 : 0, last: SETTLE, seed: (v.p.x * 7 + v.p.z * 13 + v.p.y * 3) % 17 };
      this.items.set(k, it); added.push(it); this.stale = true;
    }
    for (const it of added) it.last = Math.max(0.09, Math.min(SETTLE, RUN / added.length));
    const { lotong, frog, butterfly } = this.guest;
    this.send(lotong, s.lotong ? world(s.lotong) : HOME.lotong, opts.still);
    lotong.shown = opts.visitors !== false;
    for (const [g, spot, home] of [[frog, s.frog, HOME.frog], [butterfly, s.butterfly, HOME.butterfly]] as const) {
      g.shown = s.guests && opts.visitors !== false;
      const to: V3 = spot ? world(spot) : home;
      this.send(g, g === butterfly && spot ? [to[0], to[1] + 0.2, to[2]] : to, opts.still);
    }
    this.outline(before === 0 || !!opts.still, want.size < before / 2);
  }
  private send(g: Guest, to: V3, still?: boolean) {
    if (g.at.every((v, i) => Math.abs(v - to[i]) < 1e-3)) return;
    const there = still || this.reduceMotion;
    g.from = there ? to : this.where(g); g.at = to; g.t = there ? 1 : 0; g.a = still || !there ? 1 : 0;
    g.last = 0.8 + 0.02 * Math.hypot(...g.at.map((v, i) => v - g.from[i]));
  }
  /** Along one low arc. Going up it climbs first, coming down it sinks last, so it clears the bricks. */
  private where(g: Guest): V3 {
    const t = ease(g.t), up = g.at[1] > g.from[1] ? 1 - (1 - t) ** 2 : t * t;
    return [0, 1, 2].map((i) => g.from[i] + (g.at[i] - g.from[i]) * (i === 1 ? up : t) + (i === 1 ? Math.sin(Math.PI * t) * 0.7 : 0)) as V3;
  }
  /** Light the rim of the holes a staircase may start from. Null for none. */
  setHoles(allowed: { x: number; z: number }[] | null) {
    this.glow.fill(0); this.dirty = true;
    for (const { x, z } of allowed ?? []) this.glow[(z / SPAN) * 8 + x / SPAN] = 1;
  }
  resize(w: number, h: number) {
    if (!w || !h || (w === this.w && h === this.h)) return;
    this.w = w; this.h = h; this.aspect = w / h; this.dirty = true; this.frame();
  }

  /** Note how far out the tower now reaches. Undoing a step never pulls the camera back in. */
  private outline(now: boolean, fresh: boolean) {
    const pts: V3[] = [];
    for (const { p } of this.items.values()) {
      const top = (p.y + (p.k === 'tall' ? 3 : 1)) * LEVEL + 0.3;
      for (const far of p.k === 'bridge' ? [0, SPAN] : [0]) pts.push([p.x - MID + DX[p.d ?? 0] * far, top, p.z - MID + DZ[p.d ?? 0] * far]);
    }
    for (const g of Object.values(this.guest)) if (g.shown && g.at[1] > 0.5) pts.push([g.at[0], g.at[1] + (g.mesh === 'lotong' ? 2.7 : 1.1), g.at[2]]);
    const held = this.seen(), next = AROUND.map((d, i): V3 => {
      let best: V3 = now || fresh ? [0, 0, 0] : this.tops[i];
      for (const p of pts) { const q: V3 = [p[0] + d[0] * 0.55, p[1], p[2] + d[2] * 0.55]; if (dot(q, d) > dot(best, d)) best = q; }
      return best;
    });
    const at = this.place(held), to = this.place(next), moves = Math.abs(at.back - to.back) + Math.abs(at.aim - to.aim) > 1e-3;
    // When the camera has to back off, it goes far enough to stay put for a good while.
    this.tops = moves && !now && !fresh ? next.map(([x, y, z]): V3 => [x, y + HEADROOM, z]) : next;
    this.was = held; this.fitted = now || this.reduceMotion || !moves ? 1 : 0;
  }
  private seen() { const t = ease(this.fitted); return t === 1 ? this.tops : this.tops.map((p, i) => p.map((v, j) => this.was[i][j] + (v - this.was[i][j]) * t) as V3); }
  private need(pts: V3[]): Need {
    const [tx, ty] = this.tan, { right, up, fwd } = this.look, n: Need = { back: 0, hi: -1e9, lo: 1e9 };
    for (const p of pts) {
      const f = dot(p, fwd), u = dot(p, up);
      n.back = Math.max(n.back, Math.abs(dot(p, right)) / (tx * 0.985) - f);
      n.hi = Math.max(n.hi, u - ty * 0.985 * f); n.lo = Math.min(n.lo, u + ty * 0.985 * f);
    }
    return n;
  }
  /** Where the camera stands for the tray to fill the view. The tower only counts once it would stick out. */
  private place(tops: V3[]) {
    const pts = [[-1, -1], [1, -1], [-1, 1], [1, 1]].flatMap(([a, b]): V3[] => [[a * (SIDE + 0.25), 0, b * (SIDE + 0.25)], [a * SIDE, -0.7, b * SIDE]]);
    if (!this.opts.cutout) pts.push([HOME.lotong[0], HOME.lotong[1], 15.8], [HOME.frog[0], HOME.frog[1], 15.8]);
    const tray = this.need(pts), all = this.need([...pts, ...tops]), ty = this.tan[1] * 0.985;
    const back = Math.max(all.back, (all.hi - all.lo) / (2 * ty));
    return { back, aim: Math.max(all.hi - ty * back, Math.min(all.lo + ty * back, (tray.hi + tray.lo) / 2)) };
  }
  /** Set the camera. Turning and tilting act at once; only a growing tower is eased, by `outline`. */
  private frame() {
    const v = this.view, ty = Math.tan(0.15);
    this.look = axes(this.yaw + v.yaw, this.elevation + v.tilt); this.tan = [ty * this.aspect, ty];
    const { up, fwd } = this.look, { back, aim } = this.place(this.seen()), d = back / v.zoom;
    this.eye = [up[0] * aim + v.x - fwd[0] * d, up[1] * aim - fwd[1] * d, up[2] * aim + v.z - fwd[2] * d];
    // Tall screens push the camera a long way back, so the depth range travels with it.
    viewProjection(this.vp, this.eye, this.look, this.tan, Math.max(2, d - 45), d + 45);
  }
  reframe() { this.frame(); }
  /** Where a touch (0..1 across the view) lands on the ground. */
  pick(u: number, v: number) { return onGround(u, v, this.eye, this.look, this.tan); }
  /** For drawing things over the scene on the UI thread. */
  matrix() { return Array.from(this.vp); }
  /** Where a spot appears, 0..1 across the view. */
  project(s: Spot) { return onScreen(this.vp, ...world(s)); }

  step(dtReal: number) {
    const dt = Math.min(dtReal, 1 / 20);
    this.calm = this.move(dt);
    if (!this.calm) this.dirty = true;
    for (let i = 0; i < 64; i++) {
      const by = this.glow[i] - this.lit[i];
      if (by) { this.lit[i] = Math.abs(by) < 0.01 ? this.glow[i] : this.lit[i] + Math.sign(by) * Math.min(Math.abs(by), dt / 0.15); this.dirty = true; }
    }
    this.view.step(this.reduceMotion ? 9 : dt);
    this.frame();
  }
  settled() { return this.calm; }
  /** One thing at a time: the camera if it must, then each piece, then each visitor. True when all is still. */
  private move(dt: number) {
    if (this.fitted < 1) { this.fitted = Math.min(1, this.fitted + dt / REFIT); return false; }
    for (const it of this.items.values()) {
      if (it.t >= 1) continue;
      if (it.t === 0) this.stale = true;
      it.t = Math.min(1, it.t + dt / it.last);
      if (it.t === 1) { this.stale = true; this.onLand?.(it.p.k); }
      return false;
    }
    for (const g of Object.values(this.guest)) {
      if (g.t >= 1 && g.a >= 1) continue;
      g.t = Math.min(1, g.t + dt / g.last); g.a = Math.min(1, g.a + dt / SETTLE);
      return false;
    }
    return true;
  }

  /** Shadows come from a small texture of what is solid where. */
  private upload() {
    const gl = this.gl, a = this.solid, row = W * ACROSS;
    // A piece still settling throws half a shadow.
    const solid = (from: number) => gridOf({ pieces: [...this.items.values()].filter((i) => i.t >= from).map((i) => i.p), lotong: null, frog: null, butterfly: null });
    const full = solid(1), part = solid(1e-6); this.peak = 0;
    a.fill(0);
    for (let y = 0; y < ACROSS * DOWN; y++) for (let z = 0; z < N; z++) for (let x = 0; x < N; x++) {
      const i = (y * N + z) * N + x, v = part[i];
      if (v) { a[(((y / ACROSS) | 0) * W + z + 2) * row * 4 + ((y % ACROSS) * W + x + 2) * 4] = (v === 3 ? 150 : 255) * (full[i] ? 1 : 0.5); this.peak = y + 1; }
    }
    gl.bindTexture(gl.TEXTURE_2D, this.tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, row, W * DOWN, 0, gl.RGBA, gl.UNSIGNED_BYTE, a);
    for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
    this.stale = false;
  }
  private batch(name: MeshName, rows: number[], kind = KIND[name]) {
    const gl = this.gl, m = this.mesh[name], count = rows.length / FLOATS;
    if (!count) return;
    gl.bindVertexArray(m.vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, m.inst);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(rows), gl.DYNAMIC_DRAW);
    this.piece.set('1f', 'uKind', kind);
    gl.drawElementsInstanced(gl.TRIANGLES, m.n, gl.UNSIGNED_SHORT, 0, count);
  }

  render() {
    const gl = this.gl;
    if (!this.w) return;
    // A still board is not drawn again, only refreshed now and then in case the screen lost it.
    if (!this.dirty && ++this.idle < 30 && this.vp.every((v, i) => v === this.drawn[i])) return;
    this.dirty = false; this.idle = 0; this.drawn.set(this.vp);
    gl.viewport(0, 0, this.w, this.h);
    gl.disable(gl.BLEND); gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL); gl.depthMask(true);
    gl.clearColor(0, 0, 0, 0); gl.clearDepth(1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.activeTexture(gl.TEXTURE0);
    if (this.stale) this.upload(); else gl.bindTexture(gl.TEXTURE_2D, this.tex);
    for (const q of [this.ground, this.piece]) {
      gl.useProgram(q.p);
      q.set('Matrix4fv', 'uViewProj', false, this.vp); q.set('3f', 'uEye', ...this.eye); q.set('3f', 'uBg', ...this.bg);
      q.set('1f', 'uPeak', this.peak * LEVEL); q.set('1i', 'uSolid', 0);
    }
    const g = this.ground;
    gl.useProgram(g.p); gl.disable(gl.CULL_FACE);
    g.set('3f', 'uRight', ...this.look.right); g.set('3f', 'uUp', ...this.look.up); g.set('3f', 'uFwd', ...this.look.fwd);
    g.set('2f', 'uTan', ...this.tan); g.set('4fv', 'uMap[0]', this.ground8); g.set('4fv', 'uLit[0]', this.lit);
    gl.bindVertexArray(this.quad); gl.drawArrays(gl.TRIANGLES, 0, 3);

    gl.useProgram(this.piece.p); gl.enable(gl.CULL_FACE); gl.cullFace(gl.BACK);
    const rows: Record<string, number[]> = { block: [], tall: [], bridge: [], sprout: [], fern: [], pot: [] };
    let fading = false;
    for (const { p, t, draft, seed } of this.items.values()) {
      if (!t) continue;
      if (t < 1) fading = true;
      const leaf = p.k === 'flower', y = this.reduceMotion ? 0 : DROP * (1 - t) ** 3;
      rows[leaf ? LEAF[p.c] : p.k].push(p.x - MID, p.y * LEVEL + y, p.z - MID, 1, p.k === 'bridge' ? (p.d! * Math.PI) / 2 : leaf ? seed : 0, 1, 0, 0, leaf ? p.c : (seed * 3 + p.y) % 4, draft ? 1 : 0, Math.min(1, t * 1.6), 0);
    }
    // What is still unplanted grows in the hedge, so you can see how much of each is left.
    const seen = [0, 0, 0];
    for (let i = 0; i < 48; i++) {
      const c = [0, 2, 1][i % 3]; if (seen[c]++ >= this.left[c]) continue;
      const u = -11.2 + (i % 12) * 2.0, [x, z] = [[u, -12.2], [12.2, u], [-u, 12.2], [-12.2, -u]][Math.floor(i / 12)];
      rows[LEAF[c]].push(x, 0, z, c === 2 ? 0.95 : 1.05 + 0.12 * Math.sin(i * 5), i * 1.7, 1 + 0.3 * Math.sin(i * 3.1) ** 2, 0, 0, c, 0, 1, 0);
    }
    const guests = Object.values(this.guest).filter((g) => g.shown);
    if (fading || guests.some((g) => g.a < 1)) { gl.enable(gl.BLEND); gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ZERO, gl.ONE); }
    for (const k of ['block', 'tall', 'bridge', ...LEAF] as const) this.batch(k, rows[k]);
    for (const g of guests) {
      const yaw = this.yaw + this.view.yaw + (g.mesh === 'frog' ? -0.35 : 0.15); // always half turned to whoever is looking
      this.batch(g.mesh, [...this.where(g), g.size, -yaw, 1, 0, 0, 0, 0, g.a, 0]);
    }
    gl.disable(gl.BLEND);
    gl.bindVertexArray(null);
    gl.flush();
    gl.endFrameEXP?.();
  }
}
