import type { GL } from '../../../three/SceneView';

type Setter = '1f' | '2f' | '3f' | '4f' | '1i' | '3fv' | '4fv' | 'Matrix4fv';
export type Program = { p: WebGLProgram; set: (kind: Setter, name: string, ...v: unknown[]) => void };
export function program(gl: GL, vert: string, frag: string): Program {
  const p = gl.createProgram()!;
  for (const [type, src] of [[gl.VERTEX_SHADER, vert], [gl.FRAGMENT_SHADER, frag]] as const) {
    const s = gl.createShader(type)!;
    gl.shaderSource(s, src.trim()); gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(`Shader: ${gl.getShaderInfoLog(s)}`);
    gl.attachShader(p, s); gl.deleteShader(s);
  }
  gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(`Program: ${gl.getProgramInfoLog(p)}`);
  const cache = new Map<string, WebGLUniformLocation | null>();
  return { p, set: (kind, name, ...v) => {
    if (!cache.has(name)) cache.set(name, gl.getUniformLocation(p, name));
    const at = cache.get(name);
    // Never write to a missing uniform: expo-gl on iOS would overwrite location 0 instead.
    if (at) (gl as unknown as Record<string, (...a: unknown[]) => void>)[`uniform${kind}`](at, ...v);
  } };
}
