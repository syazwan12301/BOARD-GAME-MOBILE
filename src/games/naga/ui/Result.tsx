import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withDelay, withTiming } from 'react-native-reanimated';
import Svg, { Circle, Defs, G, Path } from 'react-native-svg';
import { fadeIn } from '../../../components/motion';
import { Txt } from '../../../components/Txt';
import { play } from '../../../lib/feedback';
import { font } from '../../../theme';
import { tally, winners } from '../engine';
import { crew } from '../look';
import type { Hill } from '../types';
import { Fall, gilt, Glow, Hollow, Medal, Plank } from './frames';
import { Icon } from './Icon';
import { Key } from './keys';
import { night } from './night';
import { Roll } from './Purse';

const parts = [['dragons', 'Dragons', 'dragon'], ['abilities', 'End of game', 'end'], ['eggs', 'Eggs', 'egg'], ['cached', 'Cached', 'store'], ['tucked', 'Tucked', 'tuck'], ['guild', 'Guild', 'guild'], ['goals', 'Goals', 'round'], ['spare', 'Coins and rest', 'coin']] as const;
const BEAT = 340;
/** Who won, and where the points came from. The parts are counted one after another; a tap shows the end at once. Tap a cat to see its hill and its count. */
export function Result({ s, width, height, name, seat, onSeat, onHome, onAgain }: { s: Hill; width: number; height: number; name: (i: number) => string; seat: number; onSeat: (i: number) => void; onHome: () => void; onAgain: () => void }) {
  const still = useReducedMotion(), all = parts.length, [n, setN] = useState(still ? all : 0), done = n >= all;
  useEffect(() => { if (n >= all) return; const t = setTimeout(() => setN(n + 1), n ? BEAT : 500); return () => clearTimeout(t); }, [n, all]);
  const counts = s.keepers.map((_, i) => tally(s, i)), won = winners(s), order = s.keepers.map((_, i) => i).sort((a, b) => counts[b].total - counts[a].total);
  const so = (i: number) => parts.slice(0, n).reduce((v, [k]) => v + counts[i][k], 0);
  const five = order.length > 3, cell = Math.min(118, (width - 24 - (order.length - 1) * 6) / order.length), short = height < 400, ring = Math.min(cell - 14, short ? 46 : five ? 54 : 64);
  const line = won.length > 1 ? 'Shared win!' : name(won[0]) === 'You' ? 'You win!' : `${name(won[0])} wins!`;
  return (
    <Plank corners={30} r={20} style={{ width, height }} inside={[styles.page, { height, paddingTop: short ? 8 : 14 }]}>
      {!done && <Pressable accessible={false} style={StyleSheet.absoluteFill} onPress={() => setN(all)} />}
      <View style={{ height: short ? 36 : 44, justifyContent: 'center' }} pointerEvents="none">
        <Animated.View key={done ? 'won' : 'count'} entering={fadeIn}><Txt accessibilityRole="header" accessibilityLabel={line} maxFontSizeMultiplier={1.1} numberOfLines={1} adjustsFontSizeToFit c={done ? night.giltLight : night.parch} style={{ fontFamily: font.display, fontSize: done ? (short ? 30 : 36) : 24, lineHeight: short ? 36 : 44, textAlign: 'center' }}>{done ? line : 'Counting the hill'}</Txt></Animated.View>
      </View>
      <View style={{ flexDirection: 'row', justifyContent: 'center', alignItems: 'flex-end', gap: 6 }} pointerEvents="box-none">
        {order.map((i) => {
          const on = i === seat, best = done && won.includes(i), rank = order.findIndex((o) => counts[o].total === counts[i].total) + 1;
          return (
            <Pressable key={i} accessibilityRole="button" onPress={() => { play('tap'); onSeat(i); }} accessibilityLabel={`${name(i)}: ${counts[i].total} points`} accessibilityState={{ selected: on }} style={{ width: cell, alignItems: 'center', paddingTop: 6, paddingBottom: 6 }}>
              <Hollow r={14} lit={on} />
              <View style={{ alignItems: 'center', justifyContent: 'center' }}>
                {best && <Glory size={ring * 1.9} still={still} />}
                <Medal i={i} size={ring} mood={best ? 'happy' : done ? 'sleep' : 'look'} dull={done && !best} />
                {best && <Crown size={ring} still={still} />}
              </View>
              <Roll n={so(i)} size={short ? 22 : 28} c={best ? night.giltLight : night.parch} wait={false} />
              <Txt maxFontSizeMultiplier={1} numberOfLines={1} c={night.parch} style={{ fontFamily: font.bold, fontSize: 14, lineHeight: 17 }}>{done && !five ? `${rank}. ` : ''}{name(i)}</Txt>
            </Pressable>
          );
        })}
      </View>
      <View style={styles.parts} pointerEvents="none">
        {parts.map(([k, label, icon], p) => (
          <View key={k} style={[styles.part, { minHeight: short ? 22 : 28, opacity: p < n ? 1 : 0.38 }]} accessible accessibilityLabel={`${label}: ${counts[seat][k]}`}>
            <Icon name={icon} size={short ? 18 : 22} /><Txt maxFontSizeMultiplier={1} numberOfLines={1} c={night.parch} style={{ flex: 1, fontSize: 15, lineHeight: 19 }}>{label}</Txt><Roll n={p < n ? counts[seat][k] : 0} size={short ? 15 : 17} c={night.giltLight} wait={false} />
          </View>
        ))}
      </View>
      <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 12 }}>
        <Key title="Home" style={{ flex: 1 }} onPress={onHome} />
        <Key title="Rematch" coat={crew[won[0]].coat} style={{ flex: 1.45 }} onPress={onAgain} />
      </View>
    </Plank>
  );
}
/** Rays that open behind the winner once, and stay as a soft light. */
function Glory({ size, still }: { size: number; still: boolean }) {
  const t = useSharedValue(0);
  useEffect(() => { t.value = withTiming(1, { duration: still ? 200 : 700, easing: Easing.out(Easing.cubic) }); }, [t, still]);
  const open = useAnimatedStyle(() => ({ opacity: t.value, transform: [{ scale: still ? 1 : 0.4 + t.value * 0.6 }, { rotate: `${still ? 0 : (1 - t.value) * -30}deg` }] }));
  return (
    <Animated.View pointerEvents="none" style={[{ position: 'absolute', width: size, height: size }, open]}>
      <Svg width={size} height={size} viewBox="0 0 100 100"><Defs><Glow id="n-glory" stops={[[0, '#FFE7A8', 0.95], [0.6, '#F2A52E', 0.5], [1, '#F2A52E', 0]]} /></Defs>
        <Circle cx={50} cy={50} r={44} fill="url(#n-glory)" /><G fill="url(#n-glory)">{Array.from({ length: 12 }, (_, i) => <Path key={i} d={i % 2 ? 'M50 50 46 6 54 6Z' : 'M50 50 44 0 56 0Z'} transform={`rotate(${i * 30} 50 50)`} />)}</G></Svg>
    </Animated.View>
  );
}
/** A gilt crown that settles on the winner's head, with a few sparks. */
function Crown({ size, still }: { size: number; still: boolean }) {
  const t = useSharedValue(0);
  useEffect(() => { t.value = withDelay(still ? 0 : 160, withTiming(1, { duration: still ? 200 : 420, easing: still ? Easing.linear : Easing.bezier(0.3, 1.35, 0.5, 1) })); }, [t, still]);
  const land = useAnimatedStyle(() => ({ opacity: Math.min(1, t.value * 2), transform: [{ translateY: still ? 0 : (1 - t.value) * -26 }] }));
  const burst = useAnimatedStyle(() => ({ opacity: still ? 0 : Math.max(0, 1 - Math.abs(t.value - 0.7) * 3.4), transform: [{ scale: 0.6 + t.value * 0.9 }] }));
  const w = size * 0.78;
  return (
    <>
      <Animated.View pointerEvents="none" style={[{ position: 'absolute', width: size * 1.5, height: size * 1.5 }, burst]}><Svg width="100%" height="100%" viewBox="0 0 100 100">{Array.from({ length: 10 }, (_, i) => <Path key={i} d="M50 4 51.600 9 57 11 51.600 13 50 18 48.400 13 43 11 48.400 9Z" fill={i % 2 ? '#FFF7DC' : '#F2A52E'} transform={`rotate(${i * 36} 50 50)`} />)}</Svg></Animated.View>
      <Animated.View pointerEvents="none" style={[{ position: 'absolute', top: -size * 0.17 }, land]}>
        <Svg width={w} height={w * 0.5} viewBox="0 0 80 40"><Defs><Fall id="n-gilt" stops={gilt} /></Defs>
          <Path d="M8 34C6 24 7 15 10 8L24 20 32 4 40 17 48 4 56 20 70 8C73 15 74 24 72 34 52 40 28 40 8 34Z" fill="url(#n-gilt)" stroke={night.ink} strokeWidth={2.2} strokeLinejoin="round" />
          <Circle cx={40} cy={29} r={4} fill="#E0455E" stroke={night.ink} strokeWidth={1.2} /><Circle cx={23} cy={28} r={2.800} fill="#2F9C98" stroke={night.ink} strokeWidth={1} /><Circle cx={57} cy={28} r={2.800} fill="#9468E0" stroke={night.ink} strokeWidth={1} /></Svg>
      </Animated.View>
    </>
  );
}
const styles = StyleSheet.create({
  page: { justifyContent: 'space-between', paddingHorizontal: 12, paddingBottom: 14 },
  parts: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 18, paddingHorizontal: 6 },
  part: { width: '44%', flexGrow: 1, flexDirection: 'row', alignItems: 'center', gap: 7 },
});
