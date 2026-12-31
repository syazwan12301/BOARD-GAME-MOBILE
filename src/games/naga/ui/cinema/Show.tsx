import { createContext, useCallback, useContext, useEffect, useRef, useState, type ComponentRef, type ReactNode } from 'react';
import { AccessibilityInfo, Platform, Pressable, StyleSheet, type StyleProp, type ViewStyle } from 'react-native';
import Animated, { Easing, ReduceMotion, useAnimatedStyle, useReducedMotion, useSharedValue, withTiming, type SharedValue } from 'react-native-reanimated';
import { pace } from '../night';

/** One clock, in ms, drives everything in a scene, so nothing can drift apart. `still` is Reduce Motion. */
export type Time = { t: SharedValue<number>; still: boolean };
export const Clock = createContext<Time | null>(null);
export const useClock = () => { const c = useContext(Clock); if (!c) throw new Error('No clock'); return c; };
export const clockwork = (ms: number) => ({ duration: ms, easing: Easing.linear, reduceMotion: ReduceMotion.Never });

/** How far a stretch of the clock has come, 0 to 1: strong ease-out, or in and out when `both`. */
export function part(t: number, at: number, ms: number, both = false) {
  'worklet';
  const p = Math.min(1, Math.max(0, (t - at) / ms));
  if (both) return p < 0.5 ? 4 * p ** 3 : 1 - (-2 * p + 2) ** 3 / 2;
  return 1 - (1 - p) ** 4;
}
type Moves = { x?: number; y?: number; s?: number; r?: number };
/** Something that arrives at `at` from an offset, and may leave at `end`. With Reduce Motion it only fades. */
export function Act({ at = 0, ms = pace.in, end, x = 0, y = 0, s = 1, r = 0, solid, style, children }: Moves & { at?: number; ms?: number; end?: number; solid?: boolean; style?: StyleProp<ViewStyle>; children?: ReactNode }) {
  const { t, still } = useClock();
  const seen = useAnimatedStyle(() => {
    const now = t.get(), p = part(now, at, ms), out = end === undefined ? 0 : part(now, end, pace.out), k = 1 - p;
    const opacity = (solid && !still ? (p > 0 ? 1 : 0) : Math.min(1, p * 1.5)) * (1 - out);
    return still ? { opacity } : { opacity, transform: [{ translateX: x * k }, { translateY: y * k - out * 6 }, { scale: 1 + (s - 1) * k }, { rotate: `${r * k}deg` }] };
  });
  return <Animated.View pointerEvents="none" style={[style, seen]}>{children}</Animated.View>;
}

const LONGEST = 5000;
/**
 * A set piece over the table. It ends by its own timer, never by an animation callback, or when tapped.
 * With a screen reader on it stays until the tap, and `label` is read as one sentence.
 */
export function Show({ ms, label, onDone, early, children }: { ms: number; label: string; onDone: () => void; early?: boolean; children: ReactNode }) {
  const t = useSharedValue(0), gone = useSharedValue(0), still = useReducedMotion(), box = useRef<ComponentRef<typeof Pressable>>(null);
  const [over, setOver] = useState(false);
  const done = useRef(onDone), ended = useRef(false), timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => { done.current = onDone; });
  const leave = useCallback(() => {
    if (ended.current) return;
    ended.current = true;
    clearTimeout(timer.current);
    setOver(true);
    gone.set(withTiming(1, { duration: pace.out, reduceMotion: ReduceMotion.Never }));
    timer.current = setTimeout(() => done.current(), pace.out);
  }, [gone]);
  useEffect(() => {
    t.set(withTiming(ms, clockwork(ms)));
    const wait = () => { if (!ended.current) clearTimeout(timer.current); }; // a reader is on: no hurry
    timer.current = setTimeout(leave, Math.min(ms, LONGEST) - pace.out);
    let here = true;
    // The web always answers yes, whether there is a reader or not.
    if (Platform.OS !== 'web') AccessibilityInfo.isScreenReaderEnabled().then((on) => { if (here && on) { wait(); if (box.current) AccessibilityInfo.sendAccessibilityEvent(box.current, 'focus'); } }, () => {});
    const heard = AccessibilityInfo.addEventListener('screenReaderChanged', (on) => { if (on) wait(); });
    return () => { here = false; clearTimeout(timer.current); heard?.remove(); };
  }, [t, ms, leave]);
  const fading = useAnimatedStyle(() => ({ opacity: 1 - gone.get() }));
  return (
    <Animated.View style={[StyleSheet.absoluteFill, styles.top, fading]} pointerEvents={over ? 'none' : 'auto'} accessibilityViewIsModal={!over}>
      <Clock.Provider value={{ t, still }}>{children}</Clock.Provider>
      <Pressable ref={box} style={[StyleSheet.absoluteFill, styles.bare]} accessibilityRole="button" accessibilityLabel={label} accessibilityHint="Goes on with the game" onPressIn={early ? leave : undefined} onPress={leave} />
    </Animated.View>
  );
}
const styles = StyleSheet.create({ top: { zIndex: 50, overflow: 'hidden' }, bare: { outlineWidth: 0 } });
