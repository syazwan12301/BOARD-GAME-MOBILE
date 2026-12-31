/** The bones of a figure, done in the vertex shader. Weights come from `scripts/bake-naga.mjs` as `r` in meshes.json: four signed bytes a vertex. */
export type Act = 'idle' | 'land' | 'happy' | 'eat' | 'wake' | 'roar';
export const ACTS: Record<Act, { id: number; last: number }> = {
  idle: { id: 0, last: 0 }, land: { id: 1, last: 0.9 }, happy: { id: 2, last: 1.1 }, eat: { id: 3, last: 1.0 }, wake: { id: 4, last: 0.9 }, roar: { id: 5, last: 1.4 },
};
/** GLSL. `p` and `n` are in the figure's own space before it is turned and placed. `act` is x: which act, y: how far along 0..1, z: a phase of its own, w: how lively 0..1 (0 stands perfectly still). */
export const rigGlsl = /* glsl */ `
void rig(inout vec3 p, inout vec3 n, vec4 bone, vec4 act, float time) { }
`;
