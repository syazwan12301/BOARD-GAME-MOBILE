import { coats, dragons, kinds } from '../cards.ts';
import type { Hill, Keeper, Seat } from '../types.ts';
import type { Moment } from '../fx/moments.ts';
import { score, TIMING } from '../fx/score.ts';
import { axes, dot, onGround, onScreen, Orbit, reach, viewProjection, type Axes, type V3 } from '../../../three/orbit';
import type { GL } from '../../../three/SceneView';
import { bytes } from '../../../three/bytes';
import { days, POWER, STUDIO } from './days';
import raw from './meshes.json';
import { Bloom } from './post';
import { program, type Program } from './program';
import props from './props.json';
import { ACTS, hingesOf, type Act } from './rig';
import signs from './signs.json';
import { airFrag, figureFrag, figureVert, flatFrag, flatVert, groundFrag, groundVert, screenVert, skyFrag } from './shaders';
import { Vfx, type Ambient, type Burst, type Camera, type VfxOpts } from './vfx';

export type MeshName = keyof typeof raw;
type PropName = keyof typeof props;
/** Flat things share one square; each kind keeps its own list. */
type FlatName = 'shadow' | 'pool' | 'ring' | 'sign' | 'flame';
type Name = MeshName | PropName | FlatName;
type Mesh = { vao: WebGLVertexArrayObject; n: number; inst: WebGLBuffer; buffers: WebGLBuffer[] };
type Paint = [V3, V3, V3];
/** How something comes or goes. `leap`: out of the cave and down. `arc`: thrown in. `grow`: up from nothing. `soak`: only fades. `crumble` and `fade` are ways to leave. */
type Style = 'leap' | 'arc' | 'grow' | 'soak' | 'crumble' | 'fade';
/** Something standing on the hill. `t` runs from 0 to 1 as it arrives, `rest` from 0 to 1 as it settles after. */
type Item = { mesh: Name; at: V3; size: number; yaw: number; paint: Paint; seed: number; t: number; wait: number; rest: number; style: Style; from: V3; shine: number; sway: number; alive: boolean; solid: number };
type Playing = { act: Act; t: number };

const COL = 2.3, ROW = 3.3, RISE = 1.15, X0 = -3.45, Z0 = -3.3, FLOATS = 24, STRIDE = 3.4;
const food = ['meat', 'gold', 'crystal', 'milk'] as const, SOON = TIMING.gap / 1000;
/** When each thing earned is heard, in seconds, straight from the score of the sound, so that eye and ear agree. `end` is the table's last word. */
function beats(list: Moment[], seats: Seat[]) {
  const times = new Map<string, number[]>(); let end = 0;
  for (const { at, cue } of score(list, { seats })) if (cue) { const all = times.get(cue); if (all) all.push(at / 1000); else times.set(cue, [at / 1000]); end = Math.max(end, at / 1000); }
  return { times, end };
}
const LAST: Record<Style, number> = { leap: 0.34, arc: 0.3, grow: 0.36, soak: 0.26, crumble: 0.78, fade: 0.18 }, SETTLE = 0.42;
export const ELEVATION = 0.86;
const rgb = (hex: string): V3 => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255) as V3;
const inks = (...hex: [string, string, string]) => hex.map(rgb) as Paint;
const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v)), ease = (t: number) => t * t * (3 - 2 * t), mix = (a: number, b: number, t: number) => a + (b - a) * t;
/** The middle of a space, on the ground. */
export const spaceAt = (c: number, i: number): V3 => [X0 + i * COL, (2 - c) * RISE, Z0 + c * ROW - 0.28];
/** A stone on the path: 0 before the first space, 4 after the last. */
export const stoneAt = (c: number, k: number): V3 => [X0 + (k - 0.5) * COL, (2 - c) * RISE, Z0 + c * ROW + 1.02];
/** Where an explorer waits at the mouth of a cave. */
export const mouthAt = (c: number): V3 => [-5.55, (2 - c) * RISE, Z0 + c * ROW + 0.35];
export const campAt: V3 = [5.2, 0, Z0 + 2 * ROW + 0.35];
/** Camp nests, by the lowest path. */
export const nestAt = (n: number): V3 => [4.95 + n * 0.52, 0, Z0 + 2 * ROW - 0.5];

const eggs: Paint[] = [inks('#DDEFE6', '#8FC6B7', '#5B9C94'), inks('#F6E0C4', '#E9B979', '#B87A3C'), inks('#E6D7F2', '#B79AD8', '#7C5AA8'), inks('#F7D3D0', '#E08E90', '#A9525C')];
const stuff: Paint[] = [inks('#D8434F', '#F7ABA0', '#7E2531'), inks('#F0B02E', '#FFF1B8', '#A9701B'), inks('#9460D6', '#E2CCF8', '#573587'), inks('#F7F4EA', '#CFE3EC', '#7FA0B4')];
const wood = inks('#A97C4E', '#DDB982', '#7C5533'), stone = inks('#B9ACB0', '#EFE6DA', '#7D6F78'), dull = inks('#6E6272', '#8C8090', '#4B4152'), back = inks('#2F7F83', '#F4E9CF', '#1D4F55'), brass = inks('#8C5A22', '#FFC46A', '#6B431D'), iron = inks('#4A3A52', '#6B5A70', '#2E2236');
const leaf = inks('#2B5240', '#7E9A5C', '#3D2C28'), vines = inks('#24473F', '#56785A', '#33251F'), bush = inks('#23503F', '#86B26A', '#33251F'), fir = inks('#1C3F43', '#5E9A74', '#3A2830'), bark = inks('#5D4436', '#8A6A50', '#4B352C'), gilt = inks('#F2B53C', '#FFE7A8', '#8C5A22');
const crag: Paint[] = [inks('#4A2A3C', '#94606C', '#3A2030'), inks('#533B32', '#A07C58', '#3E2A22'), inks('#352B50', '#75669C', '#291F40')], tints: V3[] = ['#E0455E', '#F2A52E', '#9468E0'].map(rgb);
/** The doors of sealed caves: stone soaked in the cave's own colour. */
const heap = [inks('#4B2436', '#B2566A', '#E0455E'), inks('#5A3A26', '#BC8747', '#F2A52E'), inks('#332753', '#8567BE', '#9468E0')];
/** What grows in a space once it is dug, by the look of its cave card. */
const looks: { mesh: PropName; paint: Paint }[] = [
  { mesh: 'gem', paint: inks('#6A3FB4', '#D9B4FF', '#4A2B80') }, { mesh: 'cap', paint: inks('#C23A4C', '#FFB08C', '#8A2F35') }, { mesh: 'fern', paint: inks('#1F6152', '#8FCF8A', '#2C5A4F') },
  { mesh: 'gem', paint: inks('#1F7F92', '#A5F4EE', '#1F5C6C') }, { mesh: 'cap', paint: inks('#C9791E', '#FFD884', '#8D5A1A') },
];
const plants: Partial<Record<Name, 1 | 2>> = { tree: 1, tuft: 1, fern: 1, cap: 1, gem: 1, rock: 1, fire: 1, vine: 2, lantern: 2, drip: 2, root: 2 };
/** Where each kind of figure turns, see rig.ts. Whatever is not here has no joints. */
const hinged: Partial<Record<Name, ReturnType<typeof hingesOf>>> = Object.fromEntries([...kinds.map((k) => k.name.toLowerCase()), 'explorer'].map((n) => [n, hingesOf(n)]));
const flats: Record<FlatName, number> = { shadow: 3, pool: 7, ring: 4, sign: 2, flame: 6 };
const still = (paint: Paint, mesh: Name, at: V3, size = 1, yaw = 0, seed = 0): Item => ({ mesh, at, size, yaw, paint, seed, t: 1, wait: 0, rest: 1, style: 'grow', from: at, shine: 0, sway: 0, alive: false, solid: 1 });

/** How high the rock behind a ledge stands. The same sum as in bake-naga.mjs. */
const crown = (c: number, x: number) => { const u = x - X0 - clamp(Math.round((x - X0) / COL), 0, 3) * COL; return (2 - c) * RISE + 1.27 + 0.2 * Math.cos(u * 2.73) + 0.12 * Math.sin(x * 1.3 + c * 2); };
/** The height of the ground, for anything that has to land on it. Past the front of the hill it falls away. */
const groundAt = (_x: number, z: number) => (z < -1.35 ? 2 * RISE : z < 1.95 ? RISE : z < 5.2 ? 0 : -0.2 - 0.34 * (z - 4.95) ** 1.3);
/** Everything that is there from the start and never moves: nothing here stands on a space, a path stone or a button. */
const dressing: readonly Item[] = (() => {
  const out: Item[] = []; let s = 11; const r = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
  const put = (paint: Paint, mesh: PropName, at: V3, size: number, yaw = 0, more: Partial<Item> = {}) => out.push({ ...still(paint, mesh, at, size, yaw, Math.round(r() * 16)), ...more });
  for (const c of [0, 1, 2]) {
    const y = (2 - c) * RISE, zc = Z0 + c * ROW;
    for (const x of [-COL, 0, COL]) put(brass, 'lantern', [x, y + 0.98, zc - 0.52], 0.86, 0, { shine: 1, sway: 0.5 });
    for (const x of [-5.15, -2.72, -1.86, 0.45, 1.84, 2.76, 4.62]) if (r() < 0.45) put(vines, 'vine', [x + r() * 0.1, crown(c, x) - 0.12, zc - 0.94], 0.75 + r() * 0.4, (r() - 0.5) * 0.3, { sway: 0.8 });
    for (const x of [-4.55, 4.85]) put(bark, 'root', [x + r() * 0.2, crown(c, x) - 0.16, zc - 0.93], 0.7 + r() * 0.25, (r() - 0.5) * 0.4);
    for (let i = 0; i < 4; i++) put(inks('#1E1220', '#3A2433', '#1E1220'), 'drip', [X0 + i * COL + (r() - 0.5) * 0.1, y + 1.02, zc - 0.99], 1.05 + r() * 0.3, r() < 0.5 ? 0 : 0.2);
    for (let i = 0; i < 9; i++) { const x = -5.9 + r() * 11.6; if (c < 2 && x > 5.1) continue; put(leaf, 'tuft', [x, y - 0.03, zc + 1.66 + r() * 0.1], 0.62 + r() * 0.5, r() * 6, { sway: 1 }); }
    for (const x of [-4.62, 4.55]) for (const d of [-0.16, 0.2]) if (r() < 0.7) put(r() < 0.6 ? leaf : bush, r() < 0.6 ? 'tuft' : 'fern', [x + d, y, zc - 0.74 + r() * 0.08], 0.6 + r() * 0.35, r() * 6, { sway: 1 });
    for (let i = 0; i < 7; i++) { const x = -5.7 + r() * 11.2; put(leaf, 'tuft', [x, crown(c, x) - 0.08, zc - 1.2 - r() * 0.2], 0.6 + r() * 0.5, r() * 6, { sway: 1 }); }
    // The two ends of a ledge are closed by boulders and firs, so it reads as cut from a mountain.
    for (const e of [-1, 1]) {
      put(crag[c], 'rock', [e * 6.42, y + 0.3, zc - 1.05], 1.5, r() * 6); put(crag[c], 'rock', [e * 6.3, y + 0.95, zc - 1.2], 0.9, r() * 6); put(crag[c], 'rock', [e * 6.75, y - 0.1, zc + 0.3], 1.2, r() * 6); put(crag[c], 'rock', [e * 6.45, y - 0.3, zc + 1.45], 1.0, r() * 6); put(crag[c], 'rock', [e * 6.3, y - 0.05, zc - 0.35], 0.6, r() * 6);
      put(fir, 'tree', [e * 6.95, y - 0.1, zc - 0.5], 1.25 + r() * 0.35, r() * 6, { sway: 0.5 }); put(fir, 'tree', [e * 7.7, y - 0.7, zc + 0.75], 1.3 + r() * 0.4, r() * 6, { sway: 0.5 }); put(bush, 'fern', [e * 6.2, y + 0.02, zc + 0.95], 0.9, r() * 6, { sway: 1 });
    }
    put(looks[[1, 4, 0][c]].paint, looks[[1, 4, 0][c]].mesh, [-5.95, y, zc - 0.55], 0.9, 1, { shine: 1.7 });
  }
  // By the water, and round the camp.
  put(looks[3].paint, 'gem', [5.02, 2 * RISE, Z0 - 0.72], 0.95, 0.4, { shine: 1.8 }); put(looks[3].paint, 'gem', [5.06, RISE, Z0 + ROW - 0.66], 1.1, 2.2, { shine: 1.8 }); put(looks[3].paint, 'cap', [6.12, RISE, Z0 + ROW + 0.5], 0.7, 1, { shine: 1.7 });
  put(crag[1], 'rock', [5.2, RISE, Z0 + ROW + 0.62], 0.42, 1); put(crag[1], 'rock', [6.1, RISE + 0.02, Z0 + ROW - 0.1], 0.5, 3); put(bush, 'fern', [5.12, RISE, Z0 + ROW + 0.35], 0.6, 2, { sway: 1 });
  put(iron, 'fire', [5.72, 0, 4.12], 0.92, 0, { shine: 1, paint: [rgb('#5B4C5E'), rgb('#FF8A2E'), rgb('#5D3A28')] });
  put(looks[0].paint, 'gem', [5.95, 0, 2.42], 0.95, 0.6, { shine: 1.7 }); put(leaf, 'tuft', [5.0, 0, 5.0], 0.8, 1, { sway: 1 });
  // The near slope, close under the lowest path: ferns, stones and small lights in the grass.
  for (let i = 0; i < 34; i++) { const x = -6.4 + (i / 33) * 12.8 + (r() - 0.5) * 0.3, z = 5.25 + r() * 0.95, y = -0.16 - 0.34 * (z - 4.95) ** 1.3, k = r(); if (k < 0.36) put(bush, 'fern', [x, y, z], 0.75 + r() * 0.5, r() * 6, { sway: 1 }); else if (k < 0.6) put(leaf, 'tuft', [x, y, z], 0.9 + r() * 0.6, r() * 6, { sway: 1 }); else if (k < 0.8) put(crag[2], 'rock', [x, y, z], 0.3 + r() * 0.4, r() * 6); else put(looks[r() < 0.5 ? 0 : 3].paint, r() < 0.5 ? 'cap' : 'gem', [x, y, z], 0.55 + r() * 0.35, r() * 6, { shine: 1.7 }); }
  // Down the slope in front, up behind, and out to the sides.
  const place = (x: number, z: number) => { const df = Math.max(z - 4.95, 0), dx = Math.max(Math.abs(x) - 6.12, 0), db = Math.max(-4.7 - z, 0); return (z < -4.7 ? 3.1 : z < -1.6 ? 2.2 : z < 1.7 ? 1.05 : -0.1) - 0.42 * dx ** 1.35 - 0.34 * df ** 1.3 - 0.9 * db ** 1.1; };
  for (let i = 0; i < 46; i++) { const x = -7.6 + (i / 45) * 15.2 + (r() - 0.5) * 0.7, z = 5.75 + r() * 2.6 + (Math.abs(x) > 5.5 ? 0 : 0.35), y = place(x, z) - 0.12; const k = r(); if (k < 0.55) put(fir, 'tree', [x, y - 0.35, z + 0.9], 0.75 + r() * 0.55, r() * 6, { sway: 0.5 }); else if (k < 0.75) put(crag[2], 'rock', [x, y, z], 0.35 + r() * 0.5, r() * 6); else put(bush, 'fern', [x, y + 0.02, z], 0.9 + r() * 0.6, r() * 6, { sway: 1 }); }
  for (let i = 0; i < 22; i++) { const x = -7.2 + (i / 21) * 14.4 + (r() - 0.5) * 0.4, z = -5.7 - r() * 1.4; put(fir, 'tree', [x, place(x, z) - 0.55 - r() * 0.3, z], 1.0 + r() * 0.5, r() * 6, { sway: 0.5 }); }
  return out;
})();
const NIGHT = [rgb('#140A20'), rgb('#140A20'), rgb('#140A20')] as Paint, HOME: V3 = [0, 3.35, -5.0], WET = inks('#2F9C98', '#D8FFF4', '#1D4F55');

/** A list of instances that grows when it must and is otherwise written over in place. */
class Rows {
  data = new Float32Array(FLOATS * 8); n = 0;
  add(x: number, y: number, z: number, size: number, yaw: number, solid: number, seed: number, shine: number, p: Paint, act = 0, along = 0, phase = 0, lively = 0, squash = 1, flash = 0, apart = 0) {
    if ((this.n + 1) * FLOATS > this.data.length) { const d = new Float32Array(this.data.length * 2); d.set(this.data); this.data = d; }
    const d = this.data; let o = this.n++ * FLOATS;
    d[o++] = x; d[o++] = y; d[o++] = z; d[o++] = size; d[o++] = yaw; d[o++] = solid; d[o++] = seed; d[o++] = shine;
    for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) d[o++] = p[i][j];
    d[o++] = act; d[o++] = along; d[o++] = phase; d[o++] = lively; d[o++] = squash; d[o++] = flash; d[o] = apart;
  }
}

/** One player's hill, the world round it and everything that happens on it. Knows where things stand, not whose turn it is. */
export class HillScene {
  yaw = 0; view: Orbit;
  /** Reduce Motion: things fade in place, the light still changes, nothing travels. */
  calm = false;
  /** Set to false to draw without bloom. */
  post = true; private covered = 0; private sofar = 0; private slow = 0;
  private fx?: Vfx; private mood: Ambient = { round: 0, caves: [] }; private frames = 0;
  /** Draw calls and triangles of the last frame, for keeping an eye on the budget. */
  readonly spent = { calls: 0, triangles: 0 };
  private gl: GL; private mesh: Partial<Record<Name, Mesh>> = {}; private rows: Partial<Record<Name, Rows>> = {}; private tex: WebGLTexture; private grain: WebGLTexture; private bloom?: Bloom; private dead = false;
  private figure: Program; private ground: Program; private flat: Program; private sky?: Program; private air?: Program;
  private items = new Map<string, Item>(); private gone: Item[] = []; private acts = new Map<string, Playing>(); private rings: V3[] = []; private ringT = 1;
  private queue: { at: number; run: () => void }[] = []; private dug: boolean[][] = [];
  /** Light in every space, where it is going, and what a hit adds for a moment. */
  private lit = new Float32Array(12); private goal = new Float32Array(12); private flash = new Float32Array(12); private shown = new Float32Array(12);
  private day = new Float32Array(days[0]); private was = new Float32Array(days[0]); private to = 0; private dayT = 1;
  private dirty = true; private lively = true; private since = 1; private clock = 0; private drawn = new Float32Array(16); private owner = -1; private placed = -1; private pushT = 9;
  private walker = { from: campAt, to: campAt, t: 1, last: 1, paint: stone, face: 0 }; private trail: V3[] = []; private pace = STRIDE; private stood: { c: number; k: number } | null = null;
  private eye: V3 = [0, 1, 1]; private look: Axes = axes(0, 1); private tan: [number, number] = [1, 1]; private vp = new Float32Array(16); private w = 0; private h = 0; private elevation: number; private horizon = 0.8;

  constructor(gl: GL, private opts: { bg: string; elevation?: number; bare?: boolean; post?: boolean; /** Give up bloom when this device cannot keep pace with it. */ spare?: boolean }) {
    this.gl = gl; this.elevation = opts.elevation ?? ELEVATION; this.view = new Orbit(this.elevation, 6); this.post = opts.post ?? true;
    this.figure = program(gl, figureVert, figureFrag); this.ground = program(gl, groundVert, groundFrag); this.flat = program(gl, flatVert, flatFrag);
    // No bones in a mesh means bones of zero.
    gl.vertexAttrib4f(9, 0, 0, 0, 0);
    this.tex = this.picture(signs.w, signs.h, bytes(signs.px), true);
    // Two pairs of noise. The second of each pair is the first moved along by one step in depth, see `noise2`.
    const N = 256, a = new Uint8Array(N * N), b = new Uint8Array(N * N), px = new Uint8Array(N * N * 4); let s = 1234567;
    for (let i = 0; i < N * N; i++) { s = (s * 48271) % 2147483647; a[i] = (s >> 8) & 255; s = (s * 48271) % 2147483647; b[i] = (s >> 8) & 255; }
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const i = y * N + x, j = ((y + 17) % N) * N + ((x + 37) % N); px[i * 4] = a[i]; px[i * 4 + 1] = a[j]; px[i * 4 + 2] = b[i]; px[i * 4 + 3] = b[j]; }
    this.grain = this.picture(N, N, px, false);
    this.resize(gl.drawingBufferWidth, gl.drawingBufferHeight);
  }
  /** The effects have shaders of their own, so they are built once the hill is already on screen, or when something first happens. */
  get vfx(): Vfx {
    if (!this.fx) { this.fx = new Vfx(this.gl, groundAt); this.fx.host = { program: null, texture: this.tex, blend: false }; this.fx.calm = this.calm; this.fx.ambient(this.mood); }
    return this.fx;
  }
  /** Turn Reduce Motion on or off. */
  quiet(on: boolean) { this.calm = on; if (this.fx) this.fx.calm = on; this.dirty = true; }
  private picture(w: number, h: number, px: Uint8Array, clampIt: boolean) {
    const gl = this.gl, tex = gl.createTexture()!, wrap = clampIt ? gl.CLAMP_TO_EDGE : gl.REPEAT;
    gl.bindTexture(gl.TEXTURE_2D, tex); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, px);
    if (clampIt) gl.generateMipmap(gl.TEXTURE_2D);
    for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, clampIt ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, wrap], [gl.TEXTURE_WRAP_T, wrap]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
    return tex;
  }
  /** Most games show a few of the dragons, so a figure is unpacked the first time it is drawn. */
  private get(name: Name): Mesh {
    const had = this.mesh[name]; if (had) return had;
    if (name in flats) { const q = 32767 / 32; return this.load(name, new Uint8Array(new Int16Array([[-q, -q], [q, -q], [q, q], [-q, q]].flatMap(([x, z]) => [x, 0, z, 32767, 0, 32767, 0, 0])).buffer), new Uint8Array(new Uint16Array([0, 2, 1, 0, 3, 2]).buffer)); }
    const m = ((raw as Record<string, unknown>)[name] ?? (props as Record<string, unknown>)[name]) as { v: string; i: string; r?: string };
    return this.load(name, bytes(m.v), bytes(m.i), m.r ? bytes(m.r) : undefined);
  }
  private load(name: Name, v: Uint8Array, idx: Uint8Array, bones?: Uint8Array): Mesh {
    const gl = this.gl, vao = gl.createVertexArray()!, buffers: WebGLBuffer[] = [], fill = (kind: number, data: Uint8Array) => { const b = gl.createBuffer()!; buffers.push(b); gl.bindBuffer(kind, b); gl.bufferData(kind, data, gl.STATIC_DRAW); };
    gl.bindVertexArray(vao);
    fill(gl.ARRAY_BUFFER, v);
    for (const i of [0, 1]) { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, 4, gl.SHORT, true, 16, i * 8); }
    if (bones) { fill(gl.ARRAY_BUFFER, bones); gl.enableVertexAttribArray(9); gl.vertexAttribPointer(9, 4, gl.BYTE, true, 4, 0); }
    fill(gl.ELEMENT_ARRAY_BUFFER, idx);
    const inst = gl.createBuffer()!; buffers.push(inst);
    gl.bindBuffer(gl.ARRAY_BUFFER, inst);
    [4, 4, 3, 3, 3, 4, 3].reduce((off, size, i) => { gl.enableVertexAttribArray(2 + i); gl.vertexAttribPointer(2 + i, size, gl.FLOAT, false, FLOATS * 4, off * 4); gl.vertexAttribDivisor(2 + i, 1); return off + size; }, 0);
    return (this.mesh[name] = { vao, n: idx.length / 2, inst, buffers });
  }

  /**
   * Bring the hill in line with a player. Another player's hill, an older state or `still` is simply there.
   * News on the same hill is played out from `moments`: the cause first, then what it earned.
   */
  sync(s: Hill, who: number, coat: string, opts: { still?: boolean; moments?: Moment[] } = {}) {
    const at_once = opts.still || this.owner !== who, moved = this.owner !== who, want = this.lay(s.keepers[who]), old = this.items;
    this.finish(at_once);
    this.owner = who; this.walker.paint = [rgb(coat), rgb('#FFF6E6'), rgb('#C4483F')]; this.dirty = true; this.items = want;
    this.dug = s.keepers[who].rooms.map((row) => row.map((r) => r.cave !== null));
    s.keepers[who].rooms.forEach((row, c) => row.forEach((r, i) => { this.goal[c * 4 + i] = r.cave === null ? 0.05 : r.dragon === null ? 0.72 : 1; }));
    this.mood = { round: s.round, caves: this.dug }; this.fx?.ambient(this.mood);
    this.sun(s.round, this.owner < 0 || !old.size);
    if (at_once) { this.lit.set(this.goal); this.flash.fill(0); this.placed = this.clock; if (moved) this.stand(null); else if (this.stood) this.stand(this.stood); return; }
    this.stage(want, old, opts.moments ?? [], who, s.keepers.map((k) => k.seat));
  }
  /** The time of day follows the rounds, and takes two seconds to turn. */
  private sun(round: number, now: boolean) {
    const to = clamp(round, 0, STUDIO - 1);
    if (now) { this.day.set(days[to]); this.dayT = 1; } else if (to !== this.to) { this.was.set(this.day); this.dayT = 0; }
    this.to = to;
  }
  /** Whatever was still on its way is there now. */
  private finish(quiet: boolean) {
    const late = this.queue; this.queue = [];
    if (!quiet) for (const q of late) q.run();
    this.gone = []; if (quiet) { this.acts.clear(); }
  }
  private stage(want: Map<string, Item>, old: Map<string, Item>, list: Moment[], who: number, seats: Seat[]) {
    const own = list.filter((m) => !('who' in m) || m.who === who), digs = new Map<string, number>(), hits = new Map<string, number>(), later = (at: number, run: () => void) => this.queue.push({ at: this.clock + at, run }), name = (p: { c: number; i: number }) => `${p.c}${p.i}`;
    // Two causes at most are heard, a little apart. `hit` is when the last of them strikes.
    let hit = 0;
    list.filter((m) => m.t === 'walk' || m.t === 'dig' || m.t === 'lure').forEach((m, n) => {
      if (m.who !== who) return;
      const at = Math.min(n, 1) * 0.24 + Math.max(0, n - 1) * 0.08, big = m.t === 'lure' && kinds[dragons[m.id].kind].size === 'large';
      if (m.t === 'walk') { hit = Math.max(hit, at); for (let i = 0; i < 4; i++) later(at + i * 0.07, () => this.lift(m.c, i, 0.55)); }
      if (m.t === 'dig') {
        const at_ = spaceAt(m.at.c, m.at.i), p: V3 = [at_[0], at_[1], at_[2] - 0.35], crack = at + TIMING.dig / 1000; digs.set(name(m.at), crack); hit = Math.max(hit, crack);
        later(this.calm ? crack : crack - 0.1, () => this.burst('rubble', p, { color: tints[m.at.c] })); later(crack + 0.06, () => this.lift(m.at.c, m.at.i, 1.5));
      }
      if (m.t === 'lure') {
        const down = at + TIMING.land / 1000; hits.set(name(m.at), down); hit = Math.max(hit, down); later(at, () => this.lift(m.at.c, m.at.i, 1.3));
        if (big) later(down - 0.02, () => { if (!this.calm) this.pushT = 0; });
        if (big) later(down + 0.36, () => { this.play(`dragon${name(m.at)}:${m.id}`, 'roar'); if (this.calm) return; const p = spaceAt(m.at.c, m.at.i); this.burst('fire', [p[0] + 0.05, p[1] + 1.15, p[2] + 0.55], { to: [p[0] + 0.5, p[1] + 1.05, p[2] + 1.7], size: 0.7 }); });
      }
    });
    // Then what it earned, one touch at a time.
    const { times, end } = beats(list, seats), used = new Map<string, number>(), at = (k: string) => { const t = times.get(k), n = used.get(k) ?? 0; used.set(k, n + 1); return t ? t[Math.min(n, t.length - 1)] : hit + SOON; };
    const fresh = [...want].filter(([k, it]) => { const o = old.get(k); return !(o && o.mesh === it.mesh); });
    for (const [k, it] of want) { const o = old.get(k); if (o && o.mesh === it.mesh) { it.t = o.t; it.wait = o.wait; it.rest = o.rest; it.style = o.style; it.from = o.from; } }
    for (const [k, it] of fresh) {
      const spot = k.match(/^[a-z]+(\d\d)/)?.[1] ?? '', dug = digs.get(spot); let touch = -1;
      it.t = 0; it.rest = this.calm ? 1 : 0; it.wait = dug !== undefined ? dug + 0.1 : 0;
      if (k.startsWith('dragon')) { it.style = 'leap'; touch = hits.get(spot) ?? -1; it.from = [it.at[0], it.at[1] + 0.05, it.at[2] - 0.95]; }
      else if (/^(egg|campegg)/.test(k)) { it.style = 'arc'; it.from = [it.at[0] * 0.98, it.at[1] + 1.9, it.at[2] - 0.5]; touch = at('egg'); }
      else if (k.startsWith('store')) { const w = this.walker.to; it.style = 'arc'; it.from = [mix(it.at[0], w[0], 0.35), it.at[1] + 1.5, it.at[2] + 1.5]; touch = at(food[+k.split(':')[1]]); }
      else if (k.startsWith('under')) { it.style = 'arc'; it.from = [it.at[0], it.at[1] + 0.04, it.at[2] + 0.95]; touch = at('tuck'); }
      else if (k.startsWith('sign') || k.startsWith('stone')) it.style = 'soak';
      else if (k.startsWith('nest')) it.wait = Math.max(0, (hits.get(spot) ?? 0) - 0.1);
      if (this.calm) it.style = 'soak';
      // It leaves early enough to touch down on the beat. When there is no time for that, it is already on its way.
      if (touch >= 0) { const go = touch - LAST[it.style]; it.wait = Math.max(0, go); if (go < 0) it.t = Math.min(0.97, -go / LAST[it.style]); }
    }
    for (const [k, o] of old) if (!want.has(k) && !k.startsWith('sign')) { const heap = k.startsWith('rock'); this.gone.push({ ...o, t: 0, wait: heap ? digs.get(k.slice(4)) ?? 0 : 0, style: heap && !this.calm ? 'crumble' : 'fade' }); }
    const by = () => { const w = this.walker.to; return [w[0], w[1] + 0.75, w[2]] as V3; };
    for (const m of own) {
      const t = (k: string) => times.get(k)?.[0] ?? end;
      if (m.t === 'res' && m.n > 0) later(t(food[m.r]), () => this.burst(food[m.r], by(), { n: Math.min(5, m.n), size: 0.8 }));
      if (m.t === 'coin' && m.n > 0) later(t('coin'), () => this.burst('coin', by(), { n: Math.min(6, m.n), size: 0.8 }));
      if (m.t === 'card') later(t('draw'), () => this.burst('spark', by(), { color: m.of === 'dragon' ? back[0] : tints[1] }));
      if (m.t === 'guild') later(t('guild'), () => { this.burst('guild', this.walker.to); this.cheer('happy'); });
      if (m.t === 'cache' || m.t === 'tuck' || m.t === 'grown') {
        const p = spaceAt(m.at.c, m.at.i); later(t(m.t === 'cache' ? food[m.r] : m.t), () => { this.play(`dragon${name(m.at)}:`, m.t === 'cache' ? 'eat' : 'happy'); if (m.t !== 'cache') this.burst(m.t, [p[0], p[1] + 0.5, p[2]], { n: m.t === 'tuck' ? m.n : undefined }); if (m.t === 'grown') this.lift(m.at.c, m.at.i, 0.8); });
      }
    }
    const all = (act: Act) => { let q = 0; for (const [k, it] of want) if (it.alive) later(end + 0.07 * q++, () => this.play(k, act)); };
    if (own.some((m) => m.t === 'over')) { all('happy'); later(end, () => this.burst('win', [0, 2.6, 0])); } else if (own.some((m) => m.t === 'round')) all('wake');
    this.queue.sort((a, b) => a.at - b.at);
  }
  private burst(what: Burst, at: V3, opts?: VfxOpts) { this.vfx.emit(what, at, opts); }
  private lift(c: number, i: number, much: number) { this.flash[c * 4 + i] = Math.max(this.flash[c * 4 + i], much * (this.calm ? 0.5 : 1)); }
  /** Have one figure do something once. `key` may be the start of its name. */
  private play(key: string, act: Act) {
    if (this.calm) return;
    for (const [k, it] of this.items) if (it.alive && k.startsWith(key)) { this.acts.set(k, { act, t: 0 }); return; }
  }
  /** The explorer does something, unless it is on its way. */
  private cheer(act: Act) { if (!this.calm && this.walker.t >= 1) this.acts.set('explorer', { act, t: 0 }); }
  /** Ask the dragon in a space to do something, for anyone outside. */
  act(c: number, i: number, what: Act) { this.play(`dragon${c}${i}:`, what); }

  /** Everything one keeper owns, each with a name that stays the same from turn to turn. */
  private lay(k: Keeper): Map<string, Item> {
    const out = new Map<string, Item>(), put = (id: string, it: Item, more: Partial<Item> = {}) => out.set(id, { ...it, ...more });
    k.rooms.forEach((row, c) => row.forEach((r, i) => {
      const [x, y, z] = spaceAt(c, i), id = `${c}${i}`;
      if (r.cave === null) { put(`rock${id}`, still(heap[c], 'scree', [x, y - 0.02, z - 0.74], 0.98, 0, i * 3 + c), { shine: 0.12 }); return; }
      const look = looks[r.cave < 0 ? [1, 4, 0][c] : ((r.cave * 7) % 5)], leafy = look.mesh === 'fern', more = { shine: leafy ? 0 : 1.75, sway: leafy ? 1 : 0 };
      put(`grow${id}`, still(look.paint, look.mesh, [x - 0.86, y, z - 0.48], 0.86, i + c, i + c), more); put(`grew${id}`, still(look.paint, look.mesh, [x + 0.88, y, z - 0.54], 0.62, i * 2 + 1, i), more);
      if (r.dragon === null) return;
      const d = dragons[r.dragon], coat = coats[d.coat], lift = Math.min(6, r.under.length) * 0.055, size = { large: 1.16, medium: 1.18, small: 1.24, hatchling: 1.14 }[d.size];
      for (let n = 0; n < Math.min(6, r.under.length); n++) put(`under${id}:${n}`, still(back, 'slab', [x + Math.sin(n * 2.4) * 0.05, y + n * 0.055, z + Math.cos(n * 3) * 0.04], 0.98, Math.sin(n * 1.7) * 0.07));
      put(`dragon${id}:${d.id}`, still([rgb(coat.body), rgb(coat.belly), rgb(coat.trim)], kinds[d.kind].name.toLowerCase() as MeshName, [x, y + lift, z - 0.1], size, 0.12 + (i - 1.5) * -0.09, d.id % 17), { alive: true });
      const wide = Math.min(0.38, 1.5 / Math.max(1, d.nests));
      for (let n = 0; n < d.nests; n++) {
        const at: V3 = [x + (n - (d.nests - 1) / 2) * wide, y + 0.01, z + 0.76];
        put(`nest${id}:${n}`, still(wood, 'nest', at, 0.8, n));
        if (n < r.eggs) put(`egg${id}:${n}`, still(eggs[(c + i + n) % 4], 'egg', [at[0], at[1] + 0.03, at[2]], 0.98, n, n));
      }
      let n = 0;
      r.cache.forEach((many, g) => { for (let m = 0; m < many && n < 10; m++, n++) put(`store${id}:${g}:${m}`, still(stuff[g], 'puck', [x + (n % 2 ? 0.98 : -0.98), y + Math.floor(n / 2) * 0.085, z + 0.42], 0.9, n)); });
    }));
    for (const n of [0, 1]) { put(`camp${n}`, still(wood, 'nest', nestAt(n), 1.05, n)); if (n < k.nest) put(`campegg${n}`, still(eggs[n + 1], 'egg', [nestAt(n)[0], 0.04, nestAt(n)[2]], 1.2, n)); }
    // The path: what each stone gives as the explorer passes.
    [0, 1, 2].forEach((c) => [c, 3, c, 4, [5, 6, 4][c]].forEach((sign, i) => {
      const [x, y, z] = stoneAt(c, i), on = i === 0 || k.rooms[c][i - 1].dragon !== null;
      put(`stone${c}${i}`, still(on ? stone : dull, 'puck', [x, y - 0.03, z], 2.1));
      put(`sign${c}${i}`, still(stone, 'sign', [x, y + 0.16, z], 0.68), { shine: sign, solid: on ? 1 : 0.62 });
    }));
    return out;
  }
  /** Light a ring round each space the player may choose. */
  light(at: V3[]) { if (at.length !== this.rings.length || at.some((p, i) => p.some((v, j) => v !== this.rings[i][j]))) { this.rings = at; this.ringT = 0; this.dirty = true; } }
  /** Put the explorer at stone `k` of a cave, walking there from an earlier stone of the same one. Null sends it back to camp. */
  stand(at: { c: number; k: number } | null) {
    const was = this.stood; this.stood = at; this.dirty = true;
    const on = (c: number, k: number): V3 => { const p = stoneAt(c, k); return [p[0], p[1], p[2] + 0.1]; };
    if (!at) { this.trail = []; this.walker = { ...this.walker, from: campAt, to: campAt, t: 1, face: 0 }; return; }
    const same = was?.c === at.c && was.k <= at.k, first = same ? on(at.c, was.k) : mouthAt(at.c), go = Array.from({ length: at.k - (same ? was.k : -1) }, (_, i) => on(at.c, at.k - i)).reverse();
    if (this.calm || this.placed === this.clock) { this.trail = []; this.walker = { ...this.walker, from: on(at.c, at.k), to: on(at.c, at.k), t: 1 }; return; }
    // Between caves it does not climb about: it is simply at the next mouth.
    if (!same) { this.walker = { ...this.walker, from: first, to: first, t: 1 }; this.trail = go; } else this.trail.push(...go);
    // However far it has to go, it is there in a second and a bit.
    let all = 0, p = this.walker.to; for (const q of this.trail) { all += Math.hypot(q[0] - p[0], q[2] - p[2]); p = q; }
    this.pace = Math.max(STRIDE, all / 1.2);
  }
  /** How much of the height, top and bottom together, lies under other things. The hill is then kept in what is left. */
  cover(part: number) { const c = clamp(part, 0, 0.7); if (c === this.covered) return; this.covered = c; const { w, h } = this; this.w = 0; this.resize(w, h); }
  resize(w: number, h: number) {
    if (!w || !h || (w === this.w && h === this.h)) return;
    this.w = w; this.h = h; this.dirty = true;
    const { yaw, tilt, zoom, x, z } = this.view; Object.assign(this.view, { yaw: 0, tilt: 0, zoom: 1, x: 0, z: 0 }); this.frame(); this.horizon = 1 - this.project(HOME).v; Object.assign(this.view, { yaw, tilt, zoom, x, z }); this.frame();
  }
  private frame() {
    const v = this.view, ty = Math.tan(0.16), at: Axes = axes(this.yaw, this.elevation);
    this.tan = [ty * (this.w / this.h || 1), ty]; this.look = axes(this.yaw + v.yaw, this.elevation + v.tilt);
    const [x0, x1, z0, z1] = this.opts.bare ? [-4.7, 4.7, -4.9, 4.2] : [-6.0, 6.0, -5.1, 4.75];
    const box: V3[] = [[x0, 3.6, z0], [x1, 3.6, z0], [x0, 2.3, -1.6], [x1, 2.3, -1.6], [x0, 0, z1], [x1, 0, z1]];
    // Fit once, from the front, so that turning the board never changes how far away it is.
    const lo = Math.min(...box.map((p) => dot(p, at.up))), hi = Math.max(...box.map((p) => dot(p, at.up))), aim = (lo + hi) / 2;
    // A large dragon draws the eye in by three hundredths, quickly, and lets go slowly.
    const p = this.pushT, push = p >= 1.1 ? 0 : 0.03 * (p < 0.18 ? ease(p / 0.18) : 1 - ease((p - 0.18) / 0.92));
    const mid: V3 = [at.up[0] * aim, at.up[1] * aim, at.up[2] * aim], back_ = reach(box, mid, at, [this.tan[0], this.tan[1] * (1 - this.covered)]) * 1.01, d = back_ / (v.zoom * (1 + push)), { fwd } = this.look;
    this.eye = [mid[0] + v.x - fwd[0] * d, mid[1] - fwd[1] * d, mid[2] + v.z - fwd[2] * d];
    viewProjection(this.vp, this.eye, this.look, this.tan, Math.max(1, d - 18), d + 20);
  }
  reframe() { this.frame(); }
  pick(u: number, v: number) { return onGround(u, v, this.eye, this.look, this.tan); }
  matrix() { return Array.from(this.vp); }
  project(p: V3) { return onScreen(this.vp, ...p); }
  settled() { if (this.trail.length || this.walker.t < 1 || this.queue.length || this.gone.length) return false; for (const i of this.items.values()) if (i.t < 1) return false; return true; }

  /** Two seconds under 35 frames a second, after a warm-up: the glow goes, the game stays smooth. */
  private spare(dt: number) {
    if (!this.opts.spare || !this.post || dt > 0.2 || (this.sofar += dt) < 4) return;
    this.slow = dt > 1 / 35 ? this.slow + dt : Math.max(0, this.slow - dt * 2);
    if (this.slow > 2) { this.post = false; this.dirty = true; }
  }
  step(real: number) {
    this.spare(real);
    const dt = Math.min(real, 1 / 20); let busy = false;
    this.clock += dt; this.since += real;
    while (this.queue.length && this.queue[0].at <= this.clock) this.queue.shift()!.run();
    if (this.queue.length) busy = true;
    for (const [k, it] of this.items) {
      if (it.t >= 1 && it.rest >= 1) continue;
      busy = true;
      if (it.wait > 0) { it.wait -= dt; continue; }
      if (it.t < 1) { it.t = Math.min(1, it.t + dt / LAST[it.style]); if (it.t === 1) this.landed(k, it); } else it.rest = Math.min(1, it.rest + dt / SETTLE);
    }
    if (this.gone.length) { busy = true; for (const it of this.gone) if (it.wait > 0) it.wait -= dt; else it.t += dt / LAST[it.style]; this.gone = this.gone.filter((it) => it.t < 1); }
    if (this.acts.size) { busy = true; for (const [k, a] of this.acts) { a.t += dt / ACTS[a.act].last; if (a.t >= 1) this.acts.delete(k); } }
    if (this.ringT < 1) { busy = true; this.ringT = Math.min(1, this.ringT + dt / 0.22); }
    this.walk(dt); if (this.walker.t < 1 || this.trail.length) busy = true;
    // Light eases to where it should be; a hit dies away on its own.
    for (let i = 0; i < 12; i++) { const gap = this.goal[i] - this.lit[i]; if (Math.abs(gap) > 0.004) { this.lit[i] += gap * (1 - Math.exp(-dt * 5)); this.lively = true; } if (this.flash[i] > 0.01) { this.flash[i] *= Math.exp(-dt * 4.2); this.lively = true; } else this.flash[i] = 0; }
    if (this.dayT < 1) { this.dayT = Math.min(1, this.dayT + dt / 2); const e = ease(this.dayT), to = days[this.to]; for (let i = 0; i < this.day.length; i++) this.day[i] = mix(this.was[i], to[i], e); this.lively = true; }
    if (this.pushT < 1.1) { this.pushT += dt; this.lively = true; }
    if (this.fx) { this.fx.step(dt); if (this.fx.busy()) this.lively = true; }
    if (busy) this.dirty = true;
    this.view.step(this.calm ? 9 : dt); this.frame();
  }
  private landed(k: string, it: Item) {
    const [x, y, z] = it.at;
    if (k.startsWith('dragon')) {
      const c = +k[6], i = +k[7]; this.lift(c, i, 1.1); this.play(k, 'land');
      this.burst('landing', [x, y + 0.04, z], { color: [Math.min(1, it.paint[0][0] * 1.12), it.paint[0][1] * 0.86, it.paint[0][2]], size: 0.86 });
    } else if (/^(egg|campegg)/.test(k)) { this.burst('egg', [x, y, z], { size: 0.8 }); if (k.startsWith('egg')) this.play(`dragon${k.slice(3, 5)}:`, 'happy'); }
    else if (k.startsWith('store')) { this.burst(food[+k.split(':')[1]], [x, y + 0.1, z], { n: 1, size: 0.6 }); }
  }
  private walk(dt: number) {
    const w = this.walker;
    if (w.t < 1) {
      const n = Math.max(1, Math.round(w.last * 6)), foot = Math.floor(w.t * n); w.t = Math.min(1, w.t + dt / w.last);
      if (Math.floor(w.t * n) > foot) this.burst('step', [mix(w.from[0], w.to[0], w.t), mix(w.from[1], w.to[1], w.t) + 0.02, mix(w.from[2], w.to[2], w.t)]);
      if (w.t === 1 && this.stood && !this.trail.length) this.cheer('wake');
      if (w.t === 1 && this.stood) { const { c } = this.stood, k = Math.round((w.to[0] - X0) / COL + 0.5) - 1; if (k >= 0 && k < 4) { this.lift(c, k, 0.6); this.play(`dragon${c}${k}:`, 'wake'); } }
    } else if (this.trail.length) {
      const to = this.trail.shift()!, far = Math.hypot(to[0] - w.to[0], to[2] - w.to[2]);
      this.walker = { ...w, from: w.to, to, t: 0, last: Math.max(0.1, far / this.pace), face: Math.atan2(to[0] - w.to[0], to[2] - w.to[2]) };
    }
  }

  private put(name: Name) { return (this.rows[name] ??= new Rows()); }
  /** Write down where everything is. Only needed when something moved: at rest the shader does the breathing. */
  private gather() {
    for (const r of Object.values(this.rows)) r.n = 0;
    const calm = this.calm ? 0 : 1;
    for (const it of dressing) { this.put(it.mesh).add(...it.at, it.size, it.yaw, 1, it.seed, it.shine, it.paint, 0, 0, 0, it.sway * calm); if (it.mesh === 'fire') this.put('flame').add(it.at[0], it.at[1] + 0.02, it.at[2] + 0.02, 0.72, 0, 1, 1, 0, it.paint); }
    this.put('pool').add(5.64, RISE + 0.035, Z0 + ROW + 0.08, 1.05, 0, 1, 0, 0, WET, 0, 0, 0, 0, 1.0);
    for (const n of ['hill', 'land', 'fall'] as const) this.put(n).add(0, 0, 0, 1, 0, 1, 0, 0, stone);
    for (const [k, it] of this.items) this.pose(k, it);
    for (const it of this.gone) { const t = clamp(it.t); if (it.style === 'crumble') this.put(it.mesh).add(...it.at, it.size, it.yaw, 1 - ease(clamp((t - 0.62) / 0.38)) * 0.999, it.seed, 0, it.paint, 0, 0, 0, 0, 1, 0, Math.max(t, 0.001)); else this.put(it.mesh).add(...it.at, it.size, it.yaw, 1 - t, it.seed, it.shine, it.paint); }
    for (const p of this.rings) this.put('ring').add(p[0], p[1] + 0.035, p[2], 2.2, 0, 0.98 * ease(this.ringT), 0, 0, gilt);
    if (this.opts.bare) return;
    const w = this.walker, t = w.t, n = Math.max(1, Math.round(w.last * 6)), step = t < 1 ? Math.abs(Math.sin(t * Math.PI * n)) : 0, x = mix(w.from[0], w.to[0], t), y = mix(w.from[1], w.to[1], t), z = mix(w.from[2], w.to[2], t);
    const e = this.acts.get('explorer');
    this.put('explorer').add(x, y + step * 0.07, z, 1.08, t < 1 ? w.face * 0.8 + 0.10 * Math.sin(t * Math.PI * n) : 0, 1, 3, 0, w.paint, e ? ACTS[e.act].id : 0, e ? e.t : 0, 3, calm, 1 + 0.05 * (step - 0.5) * (t < 1 ? 1 : 0)); this.shade(x, y + 0.03, z, 0.72, 0.62);
  }
  private pose(k: string, it: Item) {
    let [x, y, z] = it.at, size = it.size, solid = it.solid, squash = 1, flash = 0, act = 0, along = 0; const { t, wait } = it, calm = this.calm ? 0 : 1;
    if (t < 1) {
      if (wait > 0) return;
      if (it.style === 'soak' || this.calm) solid *= ease(t);
      else if (it.style === 'leap') {
        // A breath in the glow of the cave first, then out in one bound.
        const g = clamp((t - 0.2) / 0.8), e = g * g * (2.2 - 1.2 * g); solid *= clamp(t / 0.22); x = mix(it.from[0], x, e); z = mix(it.from[2], z, ease(g)); y = mix(it.from[1], y, g) + 1.05 * 4 * g * (1 - g); size *= mix(0.62, 1, ease(clamp(t * 1.4)));
        act = ACTS.land.id; along = g - 1; flash = 0.45 * (1 - t);
      } else if (it.style === 'arc') { const e = t; x = mix(it.from[0], x, 1 - (1 - e) ** 2); z = mix(it.from[2], z, 1 - (1 - e) ** 2); const low = it.mesh === 'slab'; y = mix(it.from[1], y, e * e) + (low ? 0.02 : 0.35) * 4 * e * (1 - e); if (!low) size *= mix(0.5, 1, clamp(e * 2.5)); solid *= clamp(e * (low ? 2.5 : 5)); flash = low ? 0 : 0.35 * (1 - e); }
      else { const e = 1 - (1 - t) ** 3; size *= Math.max(0.02, e * (1 + 0.14 * Math.sin(e * Math.PI))); }
    } else if (it.rest < 1) { const r = it.rest; if (it.style === 'arc' && it.mesh !== 'slab') squash = 1 - 0.13 * Math.exp(-r * 4.5) * Math.cos(r * 9.5); flash = it.style === 'leap' ? 0.35 * (1 - r) ** 3 : 0; }
    if (it.mesh === 'sign') { this.put('sign').add(x, y, z, size, 0, solid, 0, it.shine, it.paint); return; }
    const a = this.acts.get(k); if (a) { act = ACTS[a.act].id; along = a.t; }
    const high = clamp(1 - (y - it.at[1]) / 1.6);
    this.put(it.mesh).add(x, y, z, size, it.yaw, solid, it.seed, it.shine, it.paint, act, along, it.seed * 0.37 + (it.alive ? it.at[0] * 1.3 + it.at[1] * 2.9 + 20 : 0), (it.alive ? 1 : it.sway) * calm, squash, flash);
    if (it.alive) this.shade(x, it.at[1] + 0.03, z, 1.75 * it.size * mix(0.7, 1, high), 0.74 * high * clamp(t * 3));
    else if (it.mesh === 'scree') this.shade(x, it.at[1] + 0.055, z + 0.24, 1.8, 0.4);
    else if (it.mesh === 'puck' && k.startsWith('stone')) this.shade(x, y + 0.045, z + 0.02, 0.95, 0.55 * solid);
    else if (it.mesh === 'nest') this.shade(x, y + 0.02, z, 0.62, 0.5);
  }
  private shade(x: number, y: number, z: number, size: number, dark: number) {
    const sx = -this.day[0] * 0.34, sz = -this.day[2] * 0.3, s = this.put('shadow');
    s.add(x + sx * size * 0.55, y, z + sz * size * 0.55, size * 1.1, Math.atan2(-sz, sx), dark * 0.55, 0, 0, NIGHT, 0, 0, 0, 0, 1.4); s.add(x, y + 0.004, z, size * 0.84, 0, dark, 0, 0, NIGHT, 0, 0, 0, 0, 1.15);
  }

  private use(p: Program, studio = 0) {
    const gl = this.gl; gl.useProgram(p.p);
    gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, this.grain); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, this.tex);
    p.set('Matrix4fv', 'uViewProj', false, this.vp); p.set('3f', 'uEye', ...this.eye); p.set('1i', 'uSigns', 0); p.set('1i', 'uNoise', 1); p.set('1f', 'uTime', this.calm ? 7 : this.clock); p.set('1f', 'uStudio', studio);
    p.set('3fv', 'uDay', studio ? days[STUDIO] : this.day); p.set('4fv', 'uLit', this.shown); p.set('4f', 'uFrame', this.w, this.h, studio ? 0 : 0.42, this.bloom?.ok && this.post && !studio ? 1 : 0);
  }
  private batch(p: Program, name: Name, kind: number) {
    const rows = this.rows[name]; if (!rows?.n) return;
    const gl = this.gl, m = this.get(name);
    gl.bindVertexArray(m.vao);
    if (this.dirty) { gl.bindBuffer(gl.ARRAY_BUFFER, m.inst); gl.bufferData(gl.ARRAY_BUFFER, rows.data.subarray(0, rows.n * FLOATS), gl.DYNAMIC_DRAW); }
    p.set('1f', 'uKind', kind);
    if (p === this.figure) { const joints = hinged[name]; p.set('1f', 'uBeast', joints ? 1 : name === 'scree' ? 2 : 0); if (joints) for (const [u, x, y, z] of joints) p.set('3f', u, x, y, z); }
    gl.drawElementsInstanced(gl.TRIANGLES, m.n, gl.UNSIGNED_SHORT, 0, rows.n);
    this.spent.calls++; this.spent.triangles += (m.n / 3) * rows.n;
  }
  private screen(p: Program) { const gl = this.gl; gl.bindVertexArray(this.get('shadow').vao); gl.drawElements(gl.TRIANGLES, 6, gl.UNSIGNED_SHORT, 0); this.spent.calls++; }
  render() {
    const gl = this.gl;
    if (!this.w || this.dead) return;
    const moved = this.vp.some((v, i) => v !== this.drawn[i]), awake = this.dirty || this.lively || moved;
    // Sixty times a second while something happens or a finger turns the hill, thirty at rest. Calm and still: once in a while, in case the screen lost it.
    if (!awake && this.since < (this.calm ? 0.5 : 1 / 32)) return;
    if (this.frames++ === 2) void this.vfx;
    this.since = 0; this.lively = false; this.drawn.set(this.vp); this.spent.calls = this.spent.triangles = 0;
    if (this.dirty) this.gather();
    if (this.post && !this.bloom) this.bloom = new Bloom(gl);
    this.sky ??= program(gl, screenVert, skyFrag); this.air ??= program(gl, screenVert, airFrag);
    for (let i = 0; i < 12; i++) this.shown[i] = this.lit[i] + this.flash[i];
    const power = this.day[POWER], cam: Camera = { vp: this.vp, eye: this.eye, right: this.look.right, up: this.look.up, w: this.w, h: this.h };
    this.begin(1);
    // The painted cloth first, then the mountain the hill stands in, soft at its edges.
    gl.disable(gl.DEPTH_TEST); gl.depthMask(false);
    this.use(this.sky); const now = 1 - this.project(HOME).v, flatly = this.view;
    this.sky.set('4f', 'uFar', this.w / this.h, Math.sin(flatly.yaw) * 0.45, mix(this.horizon, clamp(now, -0.2, 1.1), 0.3), flatly.tilt * -0.22); this.screen(this.sky);
    gl.enable(gl.DEPTH_TEST); gl.depthMask(true);
    this.use(this.ground); this.batch(this.ground, 'hill', 0);
    gl.enable(gl.BLEND); gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ZERO, gl.ONE); this.batch(this.ground, 'land', 1); gl.disable(gl.BLEND);
    this.use(this.figure);
    for (const name of Object.keys(this.rows) as Name[]) if (!(name in flats) && name !== 'hill' && name !== 'land' && name !== 'fall') this.batch(this.figure, name, plants[name] ?? 0);
    this.fx?.solid(cam);
    gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL); gl.enable(gl.BLEND); gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ZERO, gl.ONE); gl.depthMask(false);
    this.use(this.flat); this.flat.set('3f', 'uRight', ...this.look.right); this.flat.set('3f', 'uUp', ...this.look.up);
    this.batch(this.flat, 'shadow', flats.shadow); this.batch(this.flat, 'sign', flats.sign);
    // These shine: they also take alpha away, which is how the bloom finds them.
    gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ZERO, this.bloom?.ok && this.post ? gl.ONE_MINUS_SRC_ALPHA : gl.ONE);
    this.batch(this.flat, 'ring', flats.ring); this.batch(this.flat, 'flame', flats.flame);
    gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ZERO, gl.ONE); this.batch(this.flat, 'pool', flats.pool); this.batch(this.flat, 'fall', 9);
    this.use(this.air); this.air.set('3f', 'uAir', 1 - this.project([0, -0.2, 5.6]).v, 1, this.w / this.h);
    gl.disable(gl.DEPTH_TEST); gl.blendFuncSeparate(gl.ONE, gl.ONE_MINUS_SRC_ALPHA, gl.ZERO, gl.ONE); this.screen(this.air);
    gl.bindVertexArray(null);
    const glowing = this.post && this.bloom?.take(this.w, this.h);
    if (glowing) { this.fx?.draw(cam, true); this.bloom!.soften(); this.spent.calls += 8; }
    gl.enable(gl.DEPTH_TEST); this.fx?.draw(cam, false);
    if (glowing) this.bloom!.lay(mix(0.85, 1.25, power));
    gl.depthMask(true); gl.disable(gl.BLEND); this.dirty = false;
    this.end();
  }
  /** One dragon alone on nothing, for its card: as large as fits, feet near the lower edge, clear paper all round. Needs no bloom. */
  portrait(id: number, yaw = 0.42, pose?: { act: Act; along: number; room: number }) {
    const d = dragons[id], coat = coats[d.coat], look = axes(0, 0.2), t = 0.14, turn = id % 2 ? -yaw : yaw, name = kinds[d.kind].name.toLowerCase() as MeshName;
    const v = bytes(raw[name].v), at = new Int16Array(v.buffer, v.byteOffset, v.byteLength / 2), c = Math.cos(turn), s = Math.sin(turn); let back_ = 7, x = 0, y = 0.7;
    for (let n = 0; n < 8; n++) {
      let [l, r, lo, hi] = [9, -9, 9, -9];
      for (let i = 0; i < at.length; i += 8) {
        const p: V3 = [at[i], at[i + 1], at[i + 2]].map((q) => (q / 32767) * 16) as V3, q: V3 = [c * p[0] - s * p[2], p[1], s * p[0] + c * p[2]], deep = (back_ + dot(q, look.fwd)) * t, u = (dot(q, look.right) - x) / deep, w = (dot(q, look.up) - y) / deep;
        l = Math.min(l, u); r = Math.max(r, u); lo = Math.min(lo, w); hi = Math.max(hi, w);
      }
      x += ((l + r) / 2) * back_ * t; back_ *= Math.max(r - l, hi - lo) / 1.8; y += (lo + 0.9) * back_ * t;
    }
    if (pose) { back_ *= pose.room; y += 0.35 * (pose.room - 1); }
    this.eye = [0, 1, 2].map((i) => look.right[i] * x + look.up[i] * y - look.fwd[i] * back_) as V3; viewProjection(this.vp, this.eye, look, [t, t], 1, 30);
    const rows = this.put(name); rows.n = 0; rows.add(0, 0, 0, 1, turn, 1, id % 17, 0, [rgb(coat.body), rgb(coat.belly), rgb(coat.trim)], pose ? ACTS[pose.act].id : 0, pose?.along ?? 0, id * 0.37, pose ? 1 : 0);
    this.begin(0); this.use(this.figure, 1); this.dirty = true; this.batch(this.figure, name, 0);
    this.gl.bindVertexArray(null); this.gl.flush();
  }
  private begin(a: number) {
    const gl = this.gl;
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, this.w, this.h); gl.disable(gl.BLEND); gl.disable(gl.CULL_FACE); gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL); gl.depthMask(true);
    gl.clearColor(0, 0, 0, a); gl.clearDepth(1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
  }
  private end() { this.gl.bindVertexArray(null); this.gl.flush(); this.gl.endFrameEXP?.(); }
  /** Give everything back to the GPU. Nothing is drawn after this. */
  dispose() {
    if (this.dead) return;
    const gl = this.gl; this.dead = true; this.bloom?.dispose(); this.fx?.dispose();
    for (const m of Object.values(this.mesh)) { gl.deleteVertexArray(m.vao); for (const b of m.buffers) gl.deleteBuffer(b); }
    this.mesh = {}; for (const t of [this.tex, this.grain]) gl.deleteTexture(t);
    for (const p of [this.figure, this.ground, this.flat, this.sky, this.air]) if (p) gl.deleteProgram(p.p);
  }
}
