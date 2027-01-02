import { coats } from '../../../components/cat/coats.ts';
import { bytes } from '../../../three/bytes';
import { axes, onGround, onScreen, Orbit, reach, viewProjection, type Axes, type V3 } from '../../../three/orbit';
import { program, type Program } from '../../../three/program';
import type { GL } from '../../../three/SceneView';
import { heap, heapSize, lying, refuse, wash, type Wash } from '../anim/cuddle';
import { Follow } from '../anim/follow';
import { climb as climbing, notice } from '../anim/ladder';
import { bumped, cheer, clap, from, Idle, into, nope, ready, sitDown, sulk, waiting, watch } from '../anim/moods';
import { add as lay, rest, type Act, type Moment, type Pose } from '../anim/pose';
import { dismount, fright, mount, slide } from '../anim/slide';
import { climb as rising, facing, hop, settle, shuffle } from '../anim/walk';
import { LADDERS, LAST, SNAKES, spot } from '../board';
import { BLUSH, cloth, crew, THREAD } from '../look';
import type { Step } from '../types';
import digits from './digits.json';
import { BONE_FLOATS, bones, carried, HEAD, kittenFrag, kittenVert, layout, loadKitten, MOUTH, STRIDE } from './kitten';
import sewn from './kitten.json';
import { plainVert, quiltFrag, thingFrag } from './shaders';
import { along, ballShape, corners, dieShape, floorAt, heartShape, HALF, ladderShape, quiltShape, rails, scrapShape, shadeMap, snakeGirth, snakes, snakeShape, THICK, tongueShape, type Shape } from './shapes';

type Mesh = { vao: WebGLVertexArrayObject; n: number };
/** `pose` is what it holds or is acting out; `tail` adds what trails behind. `solo` is an act of its own beside the turn being played. */
type Cat = { x: number; y: number; z: number; yaw: number; size: number; pose: Pose; up: boolean; tail: Follow; rows: Float32Array; eyes: [number, number]; stale: boolean; tongue: number; came: number; solo?: Solo };
/** A heap of kittens on one square: how long until the next washing, or how far this one is. */
type Love = { wait: number; t: number; who: number[]; wash?: Wash };
type Solo = { act: Act; t: number; go?: (k: number, m: Moment) => void; then?: () => void };
type Add = (t: number, go: Beat['go'], first?: () => void) => void;
type Beat = { t: number; go: (k: number) => void; first?: () => void };
/** What the page hears while a step plays: the die has settled, the pawn meets a ladder or snake, it is all over. */
export type Tell = { rolled?: () => void; meet?: () => void; hop?: (kind: 'walk' | 'rung') => void; done: () => void };

const ELEVATION = 0.92, FOV = 0.32, FRONT = 6.25, DIE = 0.42, DIE_AT: V3 = [1.5, -THICK + DIE, FRONT];
const linear = (hex: string): V3 => [1, 3, 5].map((i) => (parseInt(hex.slice(i, i + 2), 16) / 255) ** 2) as V3;
const ease = (k: number) => k * k * (3 - 2 * k), out = (k: number) => 1 - (1 - k) ** 3;
const wrap = (a: number) => a - Math.PI * 2 * Math.round(a / (Math.PI * 2));
const LOOK = 0.35, SIDE = 1.3; // resting, a kitten looks out at you; running along a row it shows its side and a bit of its face
/** Its way out of square `n`: rows run to and fro. */
const outward = (n: number) => (Math.floor((Math.max(1, n) - 1) / 10) % 2 ? -LOOK : LOOK);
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
  private idle = new Idle(Math.random); private clock = 0; private loves = new Map<number, Love>(); private hearts: { p: V3; t: number }[] = []; private held?: Pose[]; private bare = rest(); private dirty = true;
  private w = 0; private h = 0; private eye: V3 = [0, 1, 1]; private look: Axes = axes(0, 1); private tan: [number, number] = [1, 1]; private vp = new Float32Array(16);
  private bg: V3;
  private quilt: Program; private thing: Program; private cat: Program;
  private mesh: { quilt: Mesh; table: Mesh; die: Mesh; tongue: Mesh; scrap: Mesh; heart: Mesh; kitten: Mesh; eye: Mesh; snakes: Mesh[]; ladders: Mesh[] };
  private tex: WebGLTexture[];

  constructor(private gl: GL, private opts: { bg?: string; hero?: boolean } = {}) {
    this.bg = linear(opts.bg ?? BLUSH);
    this.quilt = program(gl, plainVert, quiltFrag); this.thing = program(gl, plainVert, thingFrag); this.cat = program(gl, kittenVert, kittenFrag);
    const far = 60, table: Shape = { v: [[-far, far], [far, far], [far, -far], [-far, -far]].flatMap(([x, z]) => [x, -THICK, z, 0, 1, 0, 0, 0]), i: [0, 1, 2, 0, 2, 3] };
    this.mesh = { quilt: this.load(quiltShape()), table: this.load(table), die: this.load(dieShape()), tongue: this.load(tongueShape()), scrap: this.load(scrapShape()), heart: this.load(heartShape()), kitten: this.loadKitten(), eye: this.load(ballShape()), snakes: snakes.map((q) => this.load(snakeShape(q))), ladders: rails.map((_, i) => this.load(ladderShape(i))) };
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
  private buffers(v: ArrayBufferView, i: ArrayBufferView, attribs: [number, number, boolean, number][], stride: number, n: number): Mesh {
    const gl = this.gl, vao = gl.createVertexArray()!; gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, v, gl.STATIC_DRAW);
    attribs.forEach(([size, at, norm, type], k) => { gl.enableVertexAttribArray(k); gl.vertexAttribPointer(k, size, type, norm, stride, at); });
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, i, gl.STATIC_DRAW);
    return { vao, n };
  }
  private load(s: Shape) { return this.buffers(new Float32Array(s.v), new Uint16Array(s.i), [[3, 0, false, this.gl.FLOAT], [3, 12, false, this.gl.FLOAT], [2, 24, false, this.gl.FLOAT]], 32, s.i.length); }
  private loadKitten() { const k = loadKitten(sewn); return this.buffers(k.v, k.i, layout(this.gl), STRIDE, k.count); }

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
  quiet(on: boolean) { this.calm = on; for (const c of this.cats) c.tail.calm = on; }
  /** Is a touch, 0..1 across the view, on the die? */
  onDie(u: number, v: number) { const d = this.project(...this.die.p), e = this.project(this.die.p[0] + this.look.right[0] * DIE * 2.2, this.die.p[1], this.die.p[2] + this.look.right[2] * DIE * 2.2); return Math.hypot((u - d.u) * this.w, (v - d.v) * this.h) < Math.hypot((e.u - d.u) * this.w, (e.v - d.v) * this.h); }

  /** Who shares square `n` with `who`, from the bottom up: whoever came first lies lowest. */
  private heap(who: number, n: number, at = this.at): number[] { return n > 0 ? at.flatMap((v, i) => (v === n || i === who ? [i] : [])).sort((a, b) => this.came(a) - this.came(b)) : [who]; }
  private came(i: number) { return this.cats[i]?.came ?? i; }
  /** Where pawn `who` stands on square `n`, or lies if others are there too. */
  private stand(who: number, n: number, at = this.at): V3 {
    if (!n) return [-4.7 + who * 0.86, -THICK, FRONT - 0.05];
    const { x, z } = spot(n), here = this.heap(who, n, at), k = here.indexOf(who); if (here.length < 2) return [x, floorAt(x, z + 0.1), z + 0.1];
    const h = heap[k], low = Math.max(...[-0.2, 0.05, 0.3].flatMap((dz) => [-0.18, 0, 0.18].map((dx) => floorAt(x + dx, z + dz)))); // clear of any ladder or snake
    return [x + h.x, low + h.y * heapSize(here.length), z + h.z];
  }
  private size(who: number, n: number, at = this.at) { const many = this.heap(who, n, at).length; return many > 1 ? heapSize(many) : 1.75; }
  /** Which way it looks at rest. */
  private rests(who: number, n: number, at = this.at) { const here = this.heap(who, n, at); return here.length > 1 ? heap[here.indexOf(who)].yaw : outward(n); }
  /** How it holds itself when nothing happens; `up` when it is their turn. */
  private ease(who: number, up = this.cats[who].up): Pose { const here = this.heap(who, this.at[who]); return here.length > 1 ? lying(here.indexOf(who), up) : up ? rest() : waiting(who); }
  private shares(who: number) { return this.heap(who, this.at[who]).length > 1; }

  /** Show a position at once. `turn` is up on its feet, in a quiet ring; nobody is when -1. */
  sync(at: number[], turn: number) {
    this.queue = []; this.t = 0; this.scraps = []; this.awake.fill(0); this.bulge.snake = -1; this.at = [...at]; this.mark = turn; this.idle.stop(); this.loves.clear(); this.hearts = []; this.cats = []; this.clock = at.length;
    this.cats = at.map((n, i) => {
      const [x, y, z] = this.stand(i, n), up = i === turn || (!!this.opts.hero && i % 2 === 0), tail = new Follow(); tail.calm = this.calm;
      return { x, y, z, yaw: this.rests(i, n), size: this.size(i, n), pose: rest(), up, tail, rows: new Float32Array(BONE_FLOATS), eyes: [0, 0], stale: true, tongue: 0, came: i };
    });
    this.cats.forEach((c, i) => { c.pose = this.ease(i); });
    this.dirty = true;
  }
  /** It is their turn: they get up, whoever just moved sits down. */
  turnTo(who: number) {
    this.mark = who; this.dirty = true; if (who < 0) return;
    this.cats.forEach((c, i) => { if (c.up !== (i === who)) this.rise(c, i, i === who); });
  }
  private rise(c: Cat, i: number, up: boolean) { c.up = up; const act = this.shares(i) ? into(c.pose, this.ease(i)) : up ? ready(waiting(i)) : sitDown(i); if (c.solo) c.solo.then = () => this.perform(c, act); else this.perform(c, act); }

  /** Let a kitten act something out by itself, starting from however it holds itself now. */
  private perform(c: Cat, act: Act, go?: Solo['go'], then?: () => void) { c.tongue = 0; c.solo = { act: from(c.pose, act), t: 0, go, then }; }
  /** One moment of an act, or only where it leads for those who asked for less motion. */
  private moment(c: Cat, act: Act, k: number): Moment { const m = this.calm ? { go: k, up: 0, pose: act.at(1).pose } : act.at(k); c.pose = m.pose; c.stale = true; return m; }

  /** Play one roll from the position last shown. */
  run(s: Step, tell: Tell) {
    while (this.queue.length) { const b = this.queue.shift()!; b.first?.(); b.go(1); } // finish anything unfinished first
    this.t = 0; this.mark = s.who; this.scraps = []; this.idle.stop();
    const add: Add = (t, go, first) => this.queue.push({ t: this.calm ? Math.min(t, 0.22) : t, go, first }), c = this.cats[s.who];
    this.toss(s.n, add);
    add(0.16, () => {}, tell.rolled);
    if (s.kind === 'stay') this.act(c, () => (this.shares(s.who) ? refuse(this.ease(s.who, false)) : nope(s.who)), add, undefined, () => { c.up = false; });
    if (s.kind !== 'order' && s.kind !== 'stay') {
      this.cats[s.who].came = ++this.clock; // last to come, on top
      const far = s.to - s.from, end = this.at.map((v, i) => (i === s.who ? s.end : v)), home = () => this.stand(s.who, s.end, end);
      for (let n = s.from + 1; n <= s.to; n++) {
        const last = n === s.to, here = last && s.end === s.to;
        this.hop(c, () => (here ? home() : this.middle(n, s.who)), { first: n === s.from + 1, last, index: n - s.from, size: () => (here ? this.size(s.who, n) : 1.75) }, add, tell, () => {
          if (n === s.from + 1) { c.up = true; this.at[s.who] = -1; this.room(s.who); }
          if (here) { this.at[s.who] = s.end; this.room(s.who); } else if (far > 1 && !last) this.at.forEach((v, i) => { if (v === n && i !== s.who && !this.cats[i].solo && !this.shares(i)) this.perform(this.cats[i], bumped(c.x > this.cats[i].x ? 1 : -1, this.cats[i].pose)); });
        });
      }
      if (s.kind === 'ladder') this.ladder(c, s, home, add, tell);
      if (s.kind === 'snake') this.snake(c, s, home, add, tell);
      let yaw = 0, turn = 0, size = 0; // the weight settles and it looks up at you again
      add(0.26, (k) => { this.moment(c, landing, k); c.yaw = yaw + turn * ease(k); c.size = mix(size, this.size(s.who, s.end), k); }, () => { yaw = c.yaw; turn = wrap(this.rests(s.who, s.end) - yaw); size = c.size; landing = this.shares(s.who) ? from(c.pose, into(c.pose, lying(this.heap(s.who, s.end).indexOf(s.who)), 0.3)) : s.kind === 'walk' ? settle(turn) : from(c.pose, { time: 0.26, at: () => ({ go: 1, up: 0, pose: rest() }) }, 0.2); });
      let landing = settle();
      if (s.end === LAST) add(0.01, () => {}, () => this.won(s.who));
    }
    add(0.01, () => {}, tell.done);
    this.dirty = true;
  }
  /** An act in the turn being played. It is made when its time comes, and carries on from the pose before it. */
  private act(c: Cat, make: () => Act, add: Add, go?: (k: number, m: Moment) => void, first?: () => void, smooth = 0.14) {
    let act: Act; const time = make().time;
    add(time, (k) => { const m = this.moment(c, act, k); go?.(k, m); }, () => { c.solo = undefined; c.tongue = 0; act = smooth ? from(c.pose, make(), smooth) : make(); first?.(); });
  }
  /** A square's middle, for passing through; behind whoever sits there, in front of a heap. */
  private middle(n: number, who: number): V3 { const { x, z } = spot(n), there = this.at.filter((v, i) => v === n && i !== who).length, dz = there > 1 ? 0.46 : there ? -0.3 : 0.1; return [x, floorAt(x, z + dz), z + dz]; }
  private hop(c: Cat, to: () => V3, o: { first: boolean; last: boolean; index: number; size: () => number }, add: Add, tell: Tell, first: () => void) {
    let a: V3 = [0, 0, 0], b = a, yaw = 0, turn = 0, size = 0;
    const plan = () => {
      a = [c.x, c.y, c.z]; b = to(); yaw = c.yaw; size = c.size;
      const dx = b[0] - a[0], up = Math.abs(dx) < Math.abs(b[2] - a[2]), side = Math.sign(up ? Math.sin(yaw) || 1 : dx);
      turn = wrap((up ? side * (o.last ? 1.9 : 2.9) : side * SIDE) - yaw); // up a row it turns away, and comes about on the next hop
      return hop({ ...o, turn, rise: b[1] - a[1] });
    };
    this.act(c, plan, add, (k, m) => {
      c.x = mix(a[0], b[0], m.go); c.z = mix(a[2], b[2], m.go); c.y = mix(a[1], b[1], this.calm ? k : rising(k, o.first)) + m.up;
      c.yaw = yaw + turn * facing(k, o.first); c.size = mix(size, o.size(), k); if (k === 1) tell.hop?.('walk');
    }, first, o.first ? 0.12 : 0);
  }
  /** It spots the ladder, turns to it and goes up paw over paw. */
  private ladder(c: Cat, s: Extract<Step, { end: number }>, home: () => V3, add: Add, tell: Tell) {
    const l = rails[LADDERS.findIndex(([a]) => a === s.to)], { act, rungs } = climbing(l.long), high: number[] = [];
    let yaw = 0, turn = 0, a: V3 = [0, 0, 0], b = a, next = 0;
    this.act(c, notice, add, (k) => { c.yaw = yaw + turn * ease(k); }, () => { yaw = c.yaw; turn = wrap(Math.atan2(l.ux, l.uz) - yaw); tell.meet?.(); });
    this.act(c, () => act, add, (k, m) => {
      // On to the rails at the foot, off them on to its own place at the top. It rides over what lies across the ladder in one smooth line.
      const t = m.go * l.long, on = ease(Math.min(1, m.go * l.long / 0.5)), off = ease(Math.max(0, 1 - ((1 - m.go) * l.long) / 0.5)), f = Math.min(high.length - 1.001, m.go * (high.length - 1)), i = Math.floor(f);
      c.x = l.a.x + l.ux * t + (a[0] - l.a.x) * (1 - on) + (b[0] - l.b.x) * off; c.z = l.a.z + l.uz * t + (a[2] - l.a.z) * (1 - on) + (b[2] - l.b.z) * off; c.y = mix(high[i], high[i + 1], f - i) + m.up;
      while (next < rungs.length && k >= rungs[next]) { next++; tell.hop?.('rung'); }
      if (m.go > 0.6 && this.at[s.who] < 0) { this.at[s.who] = s.end; this.room(s.who); }
    }, () => {
      a = [c.x, c.y, c.z]; b = home(); const n = Math.ceil(l.long / 0.12);
      for (let i = 0; i <= n; i++) high[i] = i === 0 ? a[1] : i === n ? b[1] : floorAt(l.a.x + (l.ux * l.long * i) / n, l.a.z + (l.uz * l.long * i) / n);
      for (let j = 0; j < 4; j++) { const was = [...high]; for (let i = 1; i < n; i++) high[i] = (was[i - 1] + was[i] * 2 + was[i + 1]) / 4; }
    }, 0);
  }
  /** The snake wakes under it; it lands on the neck, slides down the back and shakes itself. */
  private snake(c: Cat, s: Extract<Step, { end: number }>, home: () => V3, add: Add, tell: Tell) {
    const j = SNAKES.findIndex(([a]) => a === s.to), q = snakes[j], NECK = 0.62, tip = q.long - 0.05, ride = slide(tip - NECK);
    const way = (u: number) => { const a = along(q, Math.max(0, u - 0.12)), b = along(q, u + 0.28); return Math.atan2(b[0] - a[0], b[2] - a[2]); };
    const seat = (u: number): V3 => { const a = along(q, u); return [a[0], a[1] + snakeGirth(q, u) * 0.8, a[2]]; };
    let a: V3 = [0, 0, 0], b = a, yaw = 0, turn = 0;
    this.act(c, fright, add, (k) => { this.awake[j] = ease(k); }, tell.meet);
    this.act(c, mount, add, (k, m) => { const e = m.go; c.x = mix(a[0], b[0], e); c.z = mix(a[2], b[2], e); c.y = mix(a[1], b[1], e) + m.up; c.yaw = yaw + turn * ease(k); }, () => { a = [c.x, c.y, c.z]; b = seat(NECK); yaw = c.yaw; turn = wrap(way(NECK) - yaw); }, 0);
    add(ride.time, (k) => {
      const u = mix(NECK, tip, this.calm ? k : ride.go(k)); [c.x, c.y, c.z] = seat(u); c.yaw = way(u); c.stale = true;
      c.pose = ride.pose(k, wrap(way(Math.min(tip, u + 0.5)) - way(Math.max(0, u - 0.1))) / 0.6); this.bulge = { snake: k < 1 ? j : -1, s: u + 0.1 };
    });
    this.act(c, dismount, add, (k, m) => { const e = m.go; c.x = mix(a[0], b[0], e); c.z = mix(a[2], b[2], e); c.y = mix(a[1], b[1], e) + m.up; this.awake[j] = 1 - ease(k); }, () => { a = [c.x, c.y, c.z]; b = home(); this.at[s.who] = s.end; this.room(s.who); }, 0);
  }
  /** Everyone but `who` goes to their own place on the squares as they are now: into the heap, down it, or back on their feet. */
  private room(who: number) {
    this.cats.forEach((c, i) => {
      if (i === who || this.at[i] < 1) return;
      const [x, y, z] = this.stand(i, this.at[i]), size = this.size(i, this.at[i]), a = { ...c }, dx = x - c.x, dz = z - c.z, turn = wrap(this.rests(i, this.at[i]) - c.yaw), fall = y < c.y - 0.1;
      if (Math.hypot(dx, dz) < 0.05 && Math.abs(size - c.size) < 0.01) return;
      const sn = Math.sin(c.yaw), cs = Math.cos(c.yaw), go = (k: number, m: Moment) => { c.x = mix(a.x, x, m.go); c.y = mix(a.y, y, fall ? ease(Math.max(0, k * 1.5 - 0.5)) : m.go); c.z = mix(a.z, z, m.go); c.yaw = a.yaw + turn * ease(k); c.size = mix(a.size, size, k); };
      if (this.shares(i)) { const lie = into(c.pose, this.ease(i), fall ? 0.5 : 0.28); this.perform(c, { time: lie.time, at: (k) => ({ ...lie.at(k), go: ease(k) }) }, go); }
      else this.perform(c, shuffle((dx * cs - dz * sn) / c.size, (dx * sn + dz * cs) / c.size), go, () => { if (!c.up) this.perform(c, sitDown(i)); });
    });
  }
  /** Whoever lies in a heap gets washed: soon after they have settled, then again after a rest. Not while one of them has somewhere to go. */
  private love(dt: number) {
    const heaps = new Map<number, number[]>(); this.at.forEach((n, i) => { if (n > 0 && !heaps.has(n) && this.shares(i)) heaps.set(n, this.heap(i, n)); });
    for (const n of this.loves.keys()) if (!heaps.has(n)) this.loves.delete(n);
    for (const [n, who] of heaps) {
      let l = this.loves.get(n); if (!l || l.who.join() !== who.join()) this.loves.set(n, l = { wait: 0.5, t: 0, who });
      if (l.wash) { // the kittens act it out by themselves; here are only the tongue and the heart
        const was = l.t; l.t += dt; const w = l.wash;
        who.forEach((i, k) => { const c = this.cats[i]; if (c.solo?.act.time === w.time) c.tongue = w.tongue(k, l.t); });
        for (const h of w.hearts) if (was < h.t && l.t >= h.t && this.cats[who[h.from]].solo) { const c = this.cats[who[h.from]]; this.hearts.push({ p: [c.x + 0.24, c.y + 0.75 * c.size, c.z + 0.2], t: 0 }); }
        if (l.t >= w.time) { l.wash = undefined; l.wait = 2.5 + Math.random() * 2.5; }
      } else if (who.every((i) => !this.cats[i].solo) && !(this.queue.length && who.includes(this.mark)) && (l.wait -= dt) <= 0) {
        l.wash = wash(who.map((i) => this.ease(i))); l.t = 0; who.forEach((i, k) => this.perform(this.cats[i], l.wash!.acts[k]));
      }
    }
  }
  /** One leap for the winner. The others clap or sulk, once. */
  private won(who: number) {
    this.cats.forEach((c, i) => { if (i === who) this.perform(c, cheer(), (k) => { if (k > 0.24 && !this.scraps.length && !c.up) { c.up = true; this.party(); } }); else this.perform(c, (i - who) % 2 ? sulk(i) : clap(i)); });
    this.cats[who].up = false;
  }
  /** The die trundles in over the table and stops with `n` up. All eyes are on it. */
  private toss(n: number, add: Add) {
    const turn = 0.25 + Math.random() * 0.5, end = times(spun([0, 1, 0], turn), faceUp[n]), run = 3.3, away = Math.random() * 0.5 - 0.25;
    add(0.8, (k) => {
      const e = this.calm ? 1 : out(k), left = (1 - e) * run, a = (left / (DIE * 2)) * Q;
      // It tips over its edges, so its middle rises and falls as it goes, and it bounces once.
      const tip = Math.abs(Math.sin(2 * a)) * DIE * 0.41, air = k < 0.45 ? Math.sin((k / 0.45) * Math.PI) * 0.5 : 0;
      this.die = { up: n, r: times(spun([0, 0, 1], a), end), p: [DIE_AT[0] + left, DIE_AT[1] + tip + air, DIE_AT[2] + away * (1 - e)] };
    }, () => this.cats.forEach((c, i) => {
      const to = (x: number) => wrap(Math.atan2(x - c.x, DIE_AT[2] - c.z) - c.yaw);
      if (!c.solo && !this.shares(i)) this.perform(c, watch(to(DIE_AT[0]), c.up ? rest() : waiting(i), to(DIE_AT[0] + run)));
    }));
  }
  /** Scraps of cloth come down once over the winner. */
  private party() {
    if (this.calm) return;
    const { x, z } = spot(LAST);
    for (let i = 0; i < 44; i++) { const a = Math.random() * 6.28, r = Math.random(); this.scraps.push({ p: [x + 0.2, 0.6, z + 0.2], v: [Math.cos(a) * r * 2 + 1.4, 3.6 + Math.random() * 2.4, Math.sin(a) * r * 2 + 1.5], spin: 2 + Math.random() * 4, a, c: i % 5 }); }
  }

  step(dtReal: number) {
    const dt = Math.min(dtReal, 0.05);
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
    if (!this.calm && !this.opts.hero) this.love(dt);
    if (this.hearts.length) { this.dirty = true; for (const h of this.hearts) h.t += dt; this.hearts = this.hearts.filter((h) => h.t < 1.5); }
    let busy = this.queue.length > 0;
    for (const c of this.cats) {
      const o = c.solo; if (!o) continue;
      busy = true; o.t += dt; const k = this.calm ? 1 : Math.min(1, o.t / o.act.time), m = this.moment(c, o.act, k); o.go?.(k, m); this.dirty = true;
      if (k === 1 && c.solo === o) { c.solo = undefined; o.then?.(); }
    }
    if (!busy && !this.calm && !this.opts.hero) { // now and then one of them does some small thing; otherwise the board is still
      const held = this.held ??= this.cats.map((c) => c.pose), i = this.idle.step(dt, held.map((p, k) => (this.shares(k) ? null : p)));
      if (i) { const c = this.cats[i.seat]; c.pose = i.pose; c.stale = this.dirty = true; if (!this.idle.now) c.pose = held[i.seat]; }
    } else if (this.held) { // something else began: whoever was busy with a small thing goes back to rest
      const now = this.idle.now?.seat, c = now === undefined ? undefined : this.cats[now]; if (c && !c.solo && !this.queue.length) this.perform(c, into(c.pose, this.ease(now!)));
      this.idle.stop(); this.held = undefined;
    }
    for (const c of this.cats) { const was = c.tail.still; c.tail.step(dt, c.x, c.y, c.z, c.yaw); if (!was || !c.tail.still) c.stale = this.dirty = true; }
  }

  render() {
    if (!this.dirty) return; // a still board costs nothing
    this.dirty = false;
    const gl = this.gl, { mesh, vp } = this;
    for (const v of this.cats) if (v.stale) { const p = this.bare; lay(lay(p, p, -1), v.pose); v.tail.apply(p); bones(p, v.rows); v.eyes = [p.eyes, p.joy]; v.stale = false; }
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

    const turned = this.view.yaw; t.set('3f', 'uA', ...linear('#F2607D'));
    for (const h of this.hearts) { const k = h.t / 1.5, s = 0.3 * out(Math.min(1, k * 4)) * (1 - ease(Math.max(0, k * 3 - 2))); t.set('Matrix4fv', 'uModel', false, model(times(spun([0, 1, 0], turned), spun([1, 0, 0], -0.6)), s, [h.p[0], h.p[1] + out(k) * 0.5, h.p[2]])); draw(mesh.heart); }
    t.set('3f', 'uA', ...linear('#F58CA0'));
    for (const v of this.cats) if (v.tongue > 0.02 ) {
      const [x, y, z] = carried(v.rows, HEAD, MOUTH), r = v.rows, o = HEAD * 12, turn = spun([0, 1, 0], v.yaw), head = [0, 1, 2].flatMap((i) => [r[o + i * 4] * 0.026, r[o + i * 4 + 1] * 0.012, r[o + i * 4 + 2] * 0.045 * v.tongue]), sn = Math.sin(v.yaw), cs = Math.cos(v.yaw);
      t.set('Matrix4fv', 'uModel', false, model(times(turn, head), v.size, [v.x + (x * cs + z * sn) * v.size, v.y + y * v.size, v.z + (z * cs - x * sn) * v.size])); draw(mesh.eye);
    }

    const c = this.cat; gl.useProgram(c.p); c.set('Matrix4fv', 'uViewProj', false, vp); 
    this.cats.forEach((v, i) => {
      const k = coats[crew[i].coat]; c.set('3f', 'uFur', ...linear(k.fur)); c.set('3f', 'uDark', ...linear(k.dark)); c.set('3f', 'uMuzzle', ...linear(k.muzzle)); c.set('3f', 'uIris', ...linear(k.eye));
      c.set('1i', 'uCoat', k.pattern === 'tabby' ? 0 : k.pattern === 'tuxedo' ? 1 : 2); 
      c.set('4fv', 'uBones', v.rows); c.set('2f', 'uEyes', ...v.eyes); c.set('Matrix4fv', 'uModel', false, model(spun([0, 1, 0], v.yaw), v.size, [v.x, v.y, v.z])); draw(mesh.kitten);
    });
    gl.bindVertexArray(null); gl.flush(); gl.endFrameEXP?.();
  }
}
