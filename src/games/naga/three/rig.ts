import { hinges } from './hinges.ts';

/**
 * The bones of a figure, done in the vertex shader. Weights come from `scripts/bake-naga.mjs` as `r` in meshes.json: base64 of four signed bytes a vertex, read as normalised (-1 to 1).
 *   x  wing, ear, fin or leaf: 0 at the root to 1 at the tip, minus on the -x side
 *   y  tail: 0 at the root to 1 at the tip
 *   z  neck and head: 0 at the shoulders to 1 on the head. Below 0 it is the lower jaw: all of it head, and -z of it jaw
 *   w  breath in the chest, 0 to 1. Below 0 it is a hand that can lift. On the eyeball both z and w are 1, which is how a blink finds it
 */
export type Act = 'idle' | 'land' | 'happy' | 'eat' | 'wake' | 'roar';
export const ACTS: Record<Act, { id: number; last: number }> = {
  idle: { id: 0, last: 0 }, land: { id: 1, last: 0.9 }, happy: { id: 2, last: 1.1 }, eat: { id: 3, last: 1.0 }, wake: { id: 4, last: 0.9 }, roar: { id: 5, last: 1.4 },
};
/** Where a figure turns: [uniform, x, y, z] for `uWing`, `uNeck`, `uTail` and `uJaw`. Set them before each kind is drawn. Left at zero, `rig` uses a middling dragon, which is close but not exact. */
export function hingesOf(name: string): [string, number, number, number][] {
  const h = hinges[name] ?? new Array<number>(12).fill(0);
  return ['uWing', 'uNeck', 'uTail', 'uJaw'].map((u, i) => [u, h[i * 3], h[i * 3 + 1], h[i * 3 + 2]]);
}
/**
 * GLSL. `p` and `n` are in the figure's own space before it is turned and placed. `act` is x: which act, y: how far along 0..1, z: a phase of its own, w: how lively 0..1 (0 stands perfectly still).
 * Every act starts and ends in exactly the idle pose. `land` starts on the ground: 0 is the touch. While a figure is still in the air, `land` with y below 0 (-1 to 0) holds the falling pose.
 */
export const rigGlsl = /* glsl */ `
uniform vec3 uWing, uNeck, uTail, uJaw;
/** From rest through three poses and back to rest. k holds the times, v the poses. */
float rigKeys(float t, vec4 k, vec3 v) {
  float a = v.x * smoothstep(0.0, k.x, t);
  a = mix(a, v.y, smoothstep(k.x, k.y, t)); a = mix(a, v.z, smoothstep(k.y, k.z, t));
  return a * (1.0 - smoothstep(k.z, k.w, t));
}
float rigHash(float x) { return fract(sin(mod(x, 512.0) * 12.9898) * 437.585); }
void rigTurn(inout vec2 p, inout vec2 n, vec2 at, float a) { float c = cos(a), s = sin(a); mat2 m = mat2(c, s, -s, c); p = at + m * (p - at); n = m * n; }
void rig(inout vec3 p, inout vec3 n, vec4 bone, vec4 act, float time) {
  if (act.w <= 0.0) return;
  bool plain = dot(uNeck, uNeck) < 1e-6;
  vec3 wingAt = plain ? vec3(0.25, 0.78, -0.04) : uWing, neckAt = plain ? vec3(0.0, 0.6, 0.15) : uNeck, tailAt = plain ? vec3(0.0, 0.38, -0.4) : uTail, jawAt = plain ? vec3(0.0, 0.85, 0.5) : uJaw;
  float wing = abs(bone.x), side = bone.x < 0.0 ? -1.0 : 1.0, tail = max(bone.y, 0.0), head = bone.z < 0.0 ? 1.0 : bone.z, jaw = max(-bone.z, 0.0), hand = max(-bone.w, 0.0);
  float eye = step(1.9, bone.z + bone.w), chest = max(bone.w, 0.0) * (1.0 - eye);

  // At rest: breath, a slow tail, now and then a look aside, a blink, a wing laid better.
  float own = act.z * 2.399, clock = time + act.z * 1.73;
  float air = sin(clock * 1.45 + own);
  float swell = 0.013 * air, nod = 0.022 * sin(clock * 1.45 + own - 0.7), lift = 0.025 * sin(clock * 1.45 + own - 0.5 - 0.6 * wing), sweep = 0.0;
  float wag = 0.13 * sin(clock * 0.95 + own - 1.9 * tail) + 0.05 * sin(clock * 0.41 + own), raise = 0.04 * sin(clock * 0.7 + own - 1.2 * tail);
  float c = clock / 6.4, i = floor(c), f = c - i, turnTo = smoothstep(0.0, 0.11, f);
  float yaw = mix(rigHash(i - 1.0 + own) - 0.5, rigHash(i + own) - 0.5, turnTo) * 0.46, tilt = mix(rigHash(i + 6.0 + own) - 0.5, rigHash(i + 7.0 + own) - 0.5, smoothstep(0.02, 0.15, f)) * 0.16;
  c = clock / 4.1; i = floor(c); f = (c - i) * 4.1 - 1.4 * rigHash(i + own);
  float shut = smoothstep(0.0, 0.06, f) * (1.0 - smoothstep(0.09, 0.17, f));
  c = clock / 11.7; i = floor(c); f = (c - i) * 11.7 - 5.0 * rigHash(i + own + 3.0) - 0.12 * wing;
  float ruffle = rigKeys(f, vec4(0.22, 0.5, 0.75, 1.1), vec3(0.17, -0.07, 0.03)); lift += ruffle; sweep -= ruffle * 0.6;

  // The acts. Head, wings and tail each run a little behind the body, more so towards their ends.
  float squash = 0.004 * air, lean = 0.0, hop = 0.0, gape = 0.0, reach = 0.0;
  if (act.x > 0.5) {
    float t = act.y, th = t - 0.05 * head, tw = t - 0.10 * wing, tt = t - 0.03 - 0.13 * tail;
    if (act.x < 1.5) {
      if (t < 0.0) { float fall = smoothstep(0.0, 0.2, -t); lift += 0.75 * fall; raise += 0.55 * fall; squash -= 0.07 * fall; nod += 0.16 * fall; reach += 0.5 * fall; }
      squash += rigKeys(t, vec4(0.08, 0.25, 0.46, 0.75), vec3(0.25, -0.09, 0.03));
      nod += rigKeys(th, vec4(0.10, 0.30, 0.52, 0.85), vec3(0.34, -0.17, 0.05));
      lift += rigKeys(tw, vec4(0.09, 0.30, 0.56, 0.88), vec3(-0.34, 0.62, -0.10)); sweep += rigKeys(tw, vec4(0.09, 0.30, 0.56, 0.88), vec3(-0.10, 0.22, 0.0));
      raise += rigKeys(tt, vec4(0.12, 0.34, 0.58, 0.82), vec3(-0.18, 0.42, -0.10));
      shut = max(shut, smoothstep(0.0, 0.05, t) * (1.0 - smoothstep(0.2, 0.28, t))); reach += rigKeys(t, vec4(0.1, 0.3, 0.5, 0.8), vec3(-0.2, 0.5, 0.0));
    } else if (act.x < 2.5) {
      float u = clamp((t - 0.17) / 0.29, 0.0, 1.0), joy = smoothstep(0.14, 0.24, t) * (1.0 - smoothstep(0.6, 0.86, t));
      hop = 0.85 * u * (1.0 - u);
      squash += rigKeys(t, vec4(0.12, 0.27, 0.52, 0.80), vec3(0.17, -0.10, 0.15));
      nod += rigKeys(th, vec4(0.12, 0.30, 0.54, 0.88), vec3(0.20, -0.24, 0.10)); tilt += rigKeys(th, vec4(0.24, 0.50, 0.72, 0.94), vec3(0.20, -0.18, 0.06));
      lift += 0.30 * joy * sin((tw - 0.14) * 22.0) + 0.24 * joy; wag += 0.36 * joy * sin((tt - 0.14) * 18.0); raise += 0.3 * joy;
      shut = max(shut, smoothstep(0.2, 0.26, t) * (1.0 - smoothstep(0.62, 0.68, t))); gape += 0.24 * joy; reach += 1.0 * joy;
    } else if (act.x < 3.5) {
      nod += rigKeys(th, vec4(0.12, 0.32, 0.50, 0.70), vec3(-0.16, 0.62, 0.55)) + rigKeys(th - 0.5, vec4(0.16, 0.26, 0.34, 0.45), vec3(-0.17, -0.12, 0.0));
      gape += rigKeys(t, vec4(0.22, 0.32, 0.36, 0.40), vec3(0.50, 0.10, 0.0)) + 0.17 * smoothstep(0.36, 0.40, t) * (1.0 - smoothstep(0.58, 0.64, t)) * abs(sin((t - 0.36) * 26.0));
      lean += rigKeys(t, vec4(0.12, 0.34, 0.52, 0.80), vec3(-0.04, 0.10, 0.08)); squash += rigKeys(t, vec4(0.12, 0.34, 0.52, 0.80), vec3(-0.02, 0.05, 0.04));
      // The bite goes down as a lump in the throat and arrives as a round belly.
      float down = (t - 0.60) / 0.24, lump = exp(-pow((head - 1.0 + down) * 5.0, 2.0)) * step(0.0, down) * step(down, 1.0) * sin(3.1416 * clamp(down, 0.0, 1.0)) * (1.0 - wing) * (1.0 - eye) * (1.0 - jaw) * step(head, 0.97) * smoothstep(0.03, 0.15, head);
      swell += 0.05 * lump; p += n * 0.05 * lump; swell += rigKeys(t - 0.7, vec4(0.1, 0.16, 0.2, 0.28), vec3(0.035, 0.01, 0.0));
      shut = max(shut, smoothstep(0.60, 0.65, t) * (1.0 - smoothstep(0.84, 0.90, t))); wag += 0.22 * smoothstep(0.3, 0.45, t) * (1.0 - smoothstep(0.75, 0.96, t)) * sin(tt * 19.0); reach += rigKeys(t, vec4(0.2, 0.34, 0.5, 0.75), vec3(0.3, 0.8, 0.7));
    } else if (act.x < 4.5) {
      squash += rigKeys(t, vec4(0.18, 0.40, 0.62, 0.90), vec3(0.09, -0.08, 0.02));
      nod += rigKeys(th, vec4(0.18, 0.40, 0.62, 0.92), vec3(0.30, -0.26, 0.03)); yaw += 0.20 * smoothstep(0.40, 0.48, th) * (1.0 - smoothstep(0.62, 0.84, th)) * sin((th - 0.40) * 30.0);
      lift += rigKeys(tw, vec4(0.18, 0.44, 0.66, 0.90), vec3(-0.14, 0.44, -0.06)); raise += rigKeys(tt, vec4(0.16, 0.42, 0.62, 0.84), vec3(-0.08, 0.34, 0.0));
      shut = max(shut, smoothstep(0.02, 0.09, t) * (1.0 - smoothstep(0.30, 0.36, t))); reach += rigKeys(t, vec4(0.18, 0.40, 0.6, 0.9), vec3(0.0, 0.7, 0.1));
    } else {
      float cry = smoothstep(0.30, 0.37, t) * (1.0 - smoothstep(0.62, 0.76, t)), shake = cry * sin(t * 120.0);
      nod += rigKeys(th, vec4(0.24, 0.40, 0.64, 0.92), vec3(-0.46, 0.20, 0.13)) + 0.012 * shake; lean += rigKeys(t, vec4(0.24, 0.38, 0.64, 0.90), vec3(-0.13, 0.13, 0.10));
      squash += rigKeys(t, vec4(0.24, 0.38, 0.64, 0.90), vec3(-0.07, 0.09, 0.06)); swell += rigKeys(t, vec4(0.24, 0.42, 0.64, 0.86), vec3(0.045, -0.012, -0.018));
      gape += 0.62 * cry + 0.02 * shake; lift += rigKeys(tw, vec4(0.24, 0.42, 0.68, 0.90), vec3(-0.36, 0.68, 0.54)); sweep += rigKeys(tw, vec4(0.24, 0.42, 0.68, 0.90), vec3(-0.28, 0.24, 0.18));
      raise += rigKeys(tt, vec4(0.24, 0.42, 0.62, 0.82), vec3(-0.14, 0.46, 0.34)); shut = max(shut, smoothstep(0.12, 0.17, t) * (1.0 - smoothstep(0.27, 0.32, t))); reach += rigKeys(t, vec4(0.24, 0.40, 0.64, 0.90), vec3(-0.3, 0.9, 0.7));
    }
  }
  float k = act.w;
  // From the parts to the whole: eyelids, wings, hands, tail, jaw, neck, then the body.
  p -= n * eye * shut * 0.036 * step(0.02, k);
  if (wing > 0.0) { p.x *= side; n.x *= side; rigTurn(p.xy, n.xy, wingAt.xy, lift * wing * k); rigTurn(p.xz, n.xz, wingAt.xz, sweep * wing * k); p.x *= side; n.x *= side; }
  p += vec3(0.0, 0.13, 0.03) * reach * hand * k;
  if (tail > 0.0) { rigTurn(p.xz, n.xz, tailAt.xz, wag * tail * k); vec2 o = p.xz - tailAt.xz; float far = length(o), a = raise * tail * k; p.y += a * far; n.xz -= n.y * a * o / max(far, 0.001); }
  if (head > 0.0) {
    if (jaw > 0.0) rigTurn(p.yz, n.yz, jawAt.yz, max(gape, 0.0) * jaw * k);
    rigTurn(p.yz, n.yz, neckAt.yz, nod * head * k); rigTurn(p.xz, n.xz, neckAt.xz, yaw * head * k); rigTurn(p.xy, n.xy, neckAt.xy + vec2(0.0, 0.25), tilt * head * k);
  }
  p += n * swell * chest * k; p.y = max(p.y, 0.0);
  squash *= k; lean *= k;
  vec3 big = vec3(1.0 + 0.55 * squash, 1.0 - squash, 1.0 + 0.55 * squash);
  p *= big; n /= big; p.z += lean * p.y; n.y -= lean * n.z; p.y += hop * k; n = normalize(n);
}
`;
