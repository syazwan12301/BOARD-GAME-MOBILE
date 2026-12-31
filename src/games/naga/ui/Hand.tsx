import { memo, useEffect, useMemo, useState, type RefObject } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { Easing, useAnimatedRef, useAnimatedStyle, useReducedMotion, useScrollOffset, useSharedValue, withDelay, withTiming, type SharedValue } from 'react-native-reanimated';
import { fadeIn } from '../../../components/motion';
import type { Deck } from '../types';
import { Back, BackArt, Card, CARD } from './Cards';
import { pace } from './night';

export type Face = { of: Deck; id: number; show?: true; top?: boolean };
export const faceKey = (f: Face) => (f.top ? 'top' : `${f.of}${f.id}${f.show ? 's' : ''}`);
/** Room over the cards for the one that is taken up, and under them for the ends of the fan. */
export const RISE = 17, SAG = 6;
const DROOP = 4, LEAN = 4;
export type Where = (key: string) => { x: number; w: number } | null;

/** The cards in your hand, held like a fan. Slide it along with a finger; the chosen card comes up out of it. */
export function Hand({ row, width: W, cardW: w, chosen, fresh, dim, left, onCard, whereRef }: {
  row: Face[]; width: number; cardW: number; chosen: string | null; fresh: string[]; dim: (f: Face) => boolean; left: (of: Deck) => number; onCard: (f: Face) => void; whereRef?: RefObject<Where | null>;
}) {
  const ref = useAnimatedRef<Animated.ScrollView>(), x = useScrollOffset(ref), n = row.length;
  // A full hand closes up a little, never so far that a card's cost or points are covered.
  const step = Math.max(w * 0.86, Math.min(w + 8, n > 1 ? (W - 24 - w) / (n - 1) : w + 8)), total = (n - 1) * step + w, pad = Math.max(12, (W - total) / 2);
  const keys = useMemo(() => row.map(faceKey), [row]);
  useEffect(() => {
    if (!whereRef) return;
    whereRef.current = (key) => { const i = keys.indexOf(key); return i < 0 ? null : { x: Math.min(W - w / 2, Math.max(w / 2, pad + i * step + w / 2 - x.value)), w }; };
  }, [whereRef, keys, W, w, pad, step, x]);
  // Bring what was just drawn into view.
  const first = fresh.length ? keys.indexOf(fresh[0]) : -1;
  useEffect(() => { if (first >= 0) ref.current?.scrollTo({ x: Math.max(0, pad + first * step - W / 2 + w), animated: true }); }, [first, ref, pad, step, W, w]);
  // A card that hangs over the side comes in when it is chosen.
  const pick = chosen ? keys.indexOf(chosen) : -1;
  useEffect(() => {
    if (pick < 0) return;
    const a = pad + pick * step - x.value, over = a < 12 ? a - 12 : a + w > W - 12 ? a + w - W + 12 : 0;
    if (over) ref.current?.scrollTo({ x: Math.max(0, x.value + over), animated: true });
  }, [pick, ref, x, pad, step, W, w]);
  return (
    <Animated.ScrollView ref={ref} horizontal showsHorizontalScrollIndicator={false} scrollEventThrottle={16} style={{ overflow: 'visible' }} contentContainerStyle={{ width: Math.max(W, total + pad * 2), height: RISE + w * CARD + SAG }}>
      {row.map((f, i) => {
        const key = keys[i], on = key === chosen, late = fresh.indexOf(key);
        return (
          <Slot key={key} x={pad + i * step} mid={pad + i * step + w / 2} W={W} w={w} scroll={x} on={on} z={on ? 50 : i}>
            {f.top ? <Back of={f.of} width={w} left={left(f.of)} onPress={() => onCard(f)} />
              : <Drawn of={f.of} w={w} late={late} far={W - pad - i * step}><Card of={f.of} id={f.id} width={w} on={on} dim={!on && dim(f)} onPress={() => onCard(f)} /></Drawn>}
          </Slot>
        );
      })}
    </Animated.ScrollView>
  );
}
/** One place in the fan. It leans with where it is on the screen, and lets its card rise. */
const Slot = memo(function Slot({ x, mid, W, w, scroll, on, z, children }: { x: number; mid: number; W: number; w: number; scroll: SharedValue<number>; on: boolean; z: number; children: React.ReactNode }) {
  const still = useReducedMotion(), up = useSharedValue(on ? 1 : 0), at = useSharedValue(x);
  useEffect(() => { up.value = withTiming(on ? 1 : 0, { duration: on ? pace.in : pace.out, easing: on ? Easing.bezier(0.2, 1.2, 0.36, 1) : Easing.out(Easing.cubic) }); }, [up, on]);
  useEffect(() => { at.value = still ? x : withTiming(x, { duration: pace.in, easing: Easing.out(Easing.cubic) }); }, [at, x, still]);
  const place = useAnimatedStyle(() => {
    const d = Math.max(-1.2, Math.min(1.2, (mid - scroll.value - W / 2) / (W / 2))), u = up.value;
    return { transform: [{ perspective: 700 }, { translateX: at.value }, { translateY: RISE + d * d * DROOP * (1 - u) - u * 5 }, { rotateZ: `${still ? 0 : d * LEAN * (1 - u)}deg` }, { rotateY: `${still ? 0 : Math.sin(u * Math.PI) * -16}deg` }, { scale: 1 + u * 0.07 }] };
  });
  return <Animated.View style={[styles.slot, { width: w, height: w * CARD, zIndex: z }, place]}>{children}</Animated.View>;
});
/** A card on its way from the deck: it comes in from the side with its back up, and turns over in the hand. */
function Drawn({ of, w, late, far, children }: { of: Deck; w: number; late: number; far: number; children: React.ReactNode }) {
  // Only what it was when it first showed up counts: a card flies in once.
  const still = useReducedMotion(), [order] = useState(late), t = useSharedValue(still || order < 0 ? 1 : 0);
  useEffect(() => { if (order >= 0) t.value = withDelay(order * 110, withTiming(1, { duration: 620, easing: Easing.bezier(0.3, 0.1, 0.2, 1) })); }, [t, order]);
  const fly = useAnimatedStyle(() => { const u = 1 - t.value; return { opacity: Math.min(1, t.value * 6), transform: [{ perspective: 700 }, { translateX: u * far }, { translateY: -Math.sin(t.value * Math.PI) * 26 - u * 40 }, { rotateZ: `${u * 24}deg` }, { rotateY: `${Math.max(0, 1 - Math.max(0, t.value - 0.45) / 0.5) * 180}deg` }] }; });
  const front = useAnimatedStyle(() => ({ opacity: t.value > 0.7 ? 1 : 0 })), back = useAnimatedStyle(() => ({ opacity: t.value > 0.7 ? 0 : 1 }));
  if (still || order < 0) return <Animated.View entering={order < 0 ? undefined : fadeIn}>{children}</Animated.View>;
  return (
    <Animated.View style={fly}>
      <Animated.View style={front}>{children}</Animated.View>
      <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, back]}><View style={{ transform: [{ scaleX: -1 }] }}><BackArt of={of} w={w} /></View></Animated.View>
    </Animated.View>
  );
}
const styles = StyleSheet.create({ slot: { position: 'absolute', left: 0, top: 0, transformOrigin: '50% 100%' } });
