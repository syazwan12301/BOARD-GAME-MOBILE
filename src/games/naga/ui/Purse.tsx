import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withDelay, withTiming } from 'react-native-reanimated';
import { Txt } from '../../../components/Txt';
import { play } from '../../../lib/feedback';
import { font } from '../../../theme';
import { eggsOf } from '../engine';
import type { IconName } from '../icons';
import type { Keeper, Res } from '../types';
import { Hollow, Plank } from './frames';
import { Icon } from './Icon';
import { night } from './night';

export const RESICON: IconName[] = ['meat', 'gold', 'crystal', 'milk'];
const EDGE = 5, GAP = 4;
/** Middle of a well, counted from the left edge of the tray: coins, eggs, then the four resources. */
export const wellAt = (width: number, i: number) => { const w = (width - EDGE * 2 - GAP * 5) / 6; return EDGE + i * (w + GAP) + w / 2; };
/** How long what flies in is under way; the counter waits for it. */
export const FLY = 560;

/** A number that turns over when it changes: up for more, down for less. Waits for what is still flying in. */
export function Roll({ n, size, c = night.parch, wait = true }: { n: number; size: number; c?: string; wait?: boolean }) {
  const still = useReducedMotion(), [pair, setPair] = useState({ now: n, was: n }), t = useSharedValue(1);
  if (pair.now !== n) setPair({ now: n, was: pair.now });
  const { now, was } = pair, up = now > was, h = Math.round(size * 1.3);
  useEffect(() => { if (now === was) return; t.value = 0; t.value = withDelay(up && wait && !still ? FLY - 120 : 0, withTiming(1, { duration: 260, easing: Easing.out(Easing.cubic) })); }, [t, now, was, up, wait, still]);
  const come = useAnimatedStyle(() => ({ opacity: t.value, transform: [{ translateY: still ? 0 : (1 - t.value) * (up ? h : -h) * 0.8 }] }));
  const go = useAnimatedStyle(() => ({ opacity: 1 - t.value, transform: [{ translateY: still ? 0 : t.value * (up ? -h : h) * 0.8 }] }));
  const text = { fontFamily: font.display, fontSize: size, lineHeight: h, color: c, textAlign: 'center' as const };
  return (
    <View style={{ height: h, minWidth: size * 0.66, overflow: 'hidden' }}>
      <Animated.View style={come}><Txt maxFontSizeMultiplier={1} style={text}>{now}</Txt></Animated.View>
      {was !== now && <Animated.View aria-hidden accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={[StyleSheet.absoluteFill, go]}><Txt maxFontSizeMultiplier={1} style={text}>{was}</Txt></Animated.View>}
    </View>
  );
}

const names = ['meat', 'gold', 'crystal', 'milk'];
/** Coins, eggs and the four resources, in wells cut into one tray. The ones that can be tapped now have a gilt edge. */
export function Purse({ keeper: k, height, open, picked, onRes }: { keeper: Keeper; height: number; open: Res[]; picked: Res[]; onRes?: (r: Res) => void }) {
  const icon = Math.min(26, height * 0.5), num = Math.min(20, height * 0.4);
  return (
    <Plank r={15} plain style={{ height }} inside={[styles.row, { height }]}>
      {([['coin', k.coins, 'coins'], ['egg', eggsOf(k), 'eggs']] as const).map(([name, n, word]) => (
        <View key={name} accessible accessibilityLabel={`${n} ${word}`} style={styles.well}><Icon name={name} size={icon} /><Roll n={n} size={num} c={night.giltLight} /></View>
      ))}
      {names.map((word, i) => {
        const r = i as Res, on = open.includes(r) && !!onRes, many = picked.filter((p) => p === r).length;
        return (
          <Pressable key={word} accessibilityRole="button" disabled={!on} onPress={() => { play('tap'); onRes?.(r); }} accessibilityLabel={`${k.res[r]} ${word}`} accessibilityState={{ selected: many > 0, disabled: !on }} hitSlop={{ top: 4, bottom: 4 }}
            style={({ pressed }) => [styles.well, { height: height - 10 }, pressed && { transform: [{ translateY: 2 }] }]}>
            <Hollow r={10} lit={on} style={many > 0 && { backgroundColor: '#8C5A22' }} />
            <Icon name={RESICON[i]} size={icon} /><Roll n={k.res[r] - many} size={num} wait={!many} />
          </Pressable>
        );
      })}
    </Plank>
  );
}
const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: GAP, paddingHorizontal: EDGE },
  well: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 3 },
});
