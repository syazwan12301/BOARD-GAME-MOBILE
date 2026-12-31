import type { GL } from '../../../three/SceneView';
import { program, type Program } from './program';

const vert = /* glsl */ `#version 300 es
precision highp float;
const vec2 P[3] = vec2[3](vec2(-1.0, -1.0), vec2(3.0, -1.0), vec2(-1.0, 3.0));
out vec2 v;
void main() { gl_Position = vec4(P[gl_VertexID], 0.0, 1.0); v = P[gl_VertexID] * 0.5 + 0.5; }`;
const head = /* glsl */ `#version 300 es
precision highp float;
in vec2 v; out vec4 o; uniform sampler2D uTex; uniform vec3 uPix;
`;
/** What shines: the picture, weighed by how far its alpha is from one. */
const bright = head + /* glsl */ `
vec3 s(vec2 d) { vec4 c = texture(uTex, v + d * uPix.xy); return c.rgb * (1.0 - c.a); }
void main() { o = vec4((s(vec2(-1.0, -1.0)) + s(vec2(1.0, -1.0)) + s(vec2(-1.0, 1.0)) + s(vec2(1.0, 1.0))) * 0.25, 1.0); }`;
const down = head + /* glsl */ `
vec3 s(float x, float y) { return texture(uTex, v + vec2(x, y) * uPix.xy).rgb; }
void main() { o = vec4(s(0.0, 0.0) * 0.5 + (s(-1.0, -1.0) + s(1.0, -1.0) + s(-1.0, 1.0) + s(1.0, 1.0)) * 0.125, 1.0); }`;
/** Blur on the way back up, twice as wide. Also lays the result on the picture; uPix.z is how strongly. */
const up = head + /* glsl */ `
vec3 s(float x, float y) { return texture(uTex, v + vec2(x, y) * uPix.xy).rgb; }
void main() { o = vec4(((s(-1.0, -1.0) + s(1.0, -1.0) + s(-1.0, 1.0) + s(1.0, 1.0)) * 2.0 + s(-2.0, 0.0) + s(2.0, 0.0) + s(0.0, -2.0) + s(0.0, 2.0)) / 12.0 * uPix.z, 1.0); }`;

type Pane = { tex: WebGLTexture; fbo: WebGLFramebuffer; w: number; h: number };

/**
 * Light that spills over the edges of bright things. The scene is drawn straight to the screen as usual, so its edges stay smooth;
 * `take` copies it (which also settles the samples), `soften` blurs what shines, `lay` adds that back on top. Eight bits a channel.
 */
export class Bloom {
  /** False when this phone cannot do it. The picture is then simply drawn without. */
  ok = true;
  private panes: Pane[] = []; private w = 0; private h = 0; private tried = false; private vao: WebGLVertexArrayObject;
  private bright: Program; private down: Program; private up: Program;

  constructor(private gl: GL) { this.bright = program(gl, vert, bright); this.down = program(gl, vert, down); this.up = program(gl, vert, up); this.vao = gl.createVertexArray()!; }
  /** The whole picture, then a half, a quarter, an eighth and a sixteenth of it. */
  private fit(w: number, h: number) {
    if (w === this.w && h === this.h) return;
    this.drop(); this.w = w; this.h = h;
    const gl = this.gl;
    for (let i = 0; i < 5; i++) {
      const pw = Math.max(1, w >> i), ph = Math.max(1, h >> i), tex = gl.createTexture()!, fbo = gl.createFramebuffer()!;
      gl.bindTexture(gl.TEXTURE_2D, tex); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, pw, ph, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
      for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
      gl.bindFramebuffer(gl.FRAMEBUFFER, fbo); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
      if (i === 0 && gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) this.ok = false;
      this.panes.push({ tex, fbo, w: pw, h: ph });
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  }
  private pass(p: Program, from: Pane, to: Pane | null, z = 1) {
    const gl = this.gl;
    gl.bindFramebuffer(gl.FRAMEBUFFER, to?.fbo ?? null); gl.viewport(0, 0, to?.w ?? this.w, to?.h ?? this.h);
    gl.useProgram(p.p); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, from.tex);
    p.set('1i', 'uTex', 0); p.set('3f', 'uPix', 1 / from.w, 1 / from.h, z); gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
  /** Copy what is on the screen. Leaves the half-size pane bound, so more light can be added to it. False if there is nothing to go on with. */
  take(w: number, h: number): boolean {
    const gl = this.gl;
    if (!this.ok) return false;
    this.fit(w, h);
    if (!this.ok) { this.drop(); return false; }
    if (!this.tried) while (gl.getError()) { /* start from a clean slate */ }
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, null); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, this.panes[0].fbo);
    gl.blitFramebuffer(0, 0, w, h, 0, 0, w, h, gl.COLOR_BUFFER_BIT, gl.NEAREST);
    // Asked once only: it waits for the GPU.
    if (!this.tried) { this.tried = true; if (gl.getError()) { this.ok = false; gl.bindFramebuffer(gl.FRAMEBUFFER, null); this.drop(); return false; } }
    gl.disable(gl.BLEND); gl.disable(gl.DEPTH_TEST); gl.depthMask(false); gl.bindVertexArray(this.vao);
    this.pass(this.bright, this.panes[0], this.panes[1]);
    return true;
  }
  soften() {
    const gl = this.gl, p = this.panes;
    gl.disable(gl.BLEND); gl.disable(gl.DEPTH_TEST); gl.depthMask(false); gl.bindVertexArray(this.vao);
    for (let i = 1; i < 4; i++) this.pass(this.down, p[i], p[i + 1]);
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE);
    for (let i = 4; i > 1; i--) this.pass(this.up, p[i], p[i - 1], i === 4 ? 0.9 : 0.75);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, this.w, this.h);
  }
  /** Screened on, so bright places never burn out, and the picture is whole again: alpha goes back to one. */
  lay(strength: number) {
    const gl = this.gl;
    gl.disable(gl.DEPTH_TEST); gl.depthMask(false); gl.enable(gl.BLEND); gl.blendFuncSeparate(gl.ONE, gl.ONE_MINUS_SRC_COLOR, gl.ONE, gl.ONE); gl.bindVertexArray(this.vao);
    this.pass(this.up, this.panes[1], null, strength);
    gl.disable(gl.BLEND); gl.enable(gl.DEPTH_TEST); gl.depthMask(true); gl.bindVertexArray(null);
  }
  private drop() { for (const { tex, fbo } of this.panes) { this.gl.deleteFramebuffer(fbo); this.gl.deleteTexture(tex); } this.panes = []; this.w = this.h = 0; }
  dispose() { this.drop(); for (const p of [this.bright, this.down, this.up]) this.gl.deleteProgram(p.p); this.gl.deleteVertexArray(this.vao); }
}
