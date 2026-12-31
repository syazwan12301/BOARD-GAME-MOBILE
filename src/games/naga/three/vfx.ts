import type { V3 } from '../../../three/orbit';
import type { GL } from '../../../three/SceneView';

/** Every effect there is. The scene asks for them by name and never knows how they are drawn. */
export type Burst =
  | 'dust' | 'rubble' | 'landing' | 'spark' | 'egg' | 'coin' | 'meat' | 'gold' | 'crystal' | 'milk' | 'tuck' | 'grown' | 'guild' | 'fire' | 'step' | 'ring' | 'win';
export type Ambient = { round: number; caves: boolean[][] };
export type Camera = { vp: Float32Array; eye: V3; right: V3; up: V3; w: number; h: number };
export type VfxOpts = { color?: V3; to?: V3; size?: number; n?: number; delay?: number };

/** Particles, trails and tumbling pieces. All of it lives in world space and dies by itself. */
export class Vfx {
  calm = false; // Reduce Motion, or effects turned down
  constructor(private gl: GL) {}
  emit(_what: Burst, _at: V3, _opts: VfxOpts = {}) {}
  ambient(_a: Ambient) {}
  step(_dt: number) {}
  /** True while something is in the air, so the scene keeps drawing. Slow ambient motes do not count. */
  busy() { return false; }
  /** Solid pieces, drawn with the figures: call before anything see-through. */
  solid(_cam: Camera) {}
  /** Light and smoke, drawn last. `glow` draws only what shines, for the bloom pass. */
  draw(_cam: Camera, _glow: boolean) {}
}
