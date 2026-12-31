import { Easing, FadeIn, ReduceMotion } from 'react-native-reanimated';

/**
 * How this app moves: short, once, and never past where it is going. Nothing springs back.
 * Anything timed with `move` skips straight to its end when Reduce Motion is on. `fade` is for opacity
 * and colour only, so it still runs then.
 */
const out = Easing.bezier(0.23, 1, 0.32, 1);
export const move = {
  press: { duration: 110, easing: out },
  release: { duration: 180, easing: out },
  settle: { duration: 260, easing: out }, // a cat standing up, a switch going over
  sway: { duration: 3200, easing: Easing.inOut(Easing.sin) }, // a tail with nothing to do
} as const;
export const fade = { duration: 160, easing: out, reduceMotion: ReduceMotion.Never } as const;
export const fadeIn = FadeIn.duration(fade.duration).reduceMotion(ReduceMotion.Never);
