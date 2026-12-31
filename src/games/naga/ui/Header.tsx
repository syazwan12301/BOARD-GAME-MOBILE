import { memo, useEffect } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withTiming } from 'react-native-reanimated';
import Svg, { Circle, Defs, Path } from 'react-native-svg';
import { Txt } from '../../../components/Txt';
import { font } from '../../../theme';
import { goals } from '../cards';
import { ROUNDS } from '../engine';
import { playCue } from '../fx/sound';
import type { Hill } from '../types';
import { Glow, Medal, Plank } from './frames';
import { Icon } from './Icon';
import { PawKey } from './keys';
import { night } from './night';
import { Roll } from './Purse';

export const HEAD = 66, BANNER = 34;
const TOOL = 48;

/** The cats at the table, each in a carved ring with its points under it. A light rests on the one whose turn it is. */
export function Header({ hill: s, width, points, seat, who, hand, name, onSeat, onBack, onSettings }: {
  hill: Hill; width: number; points: number[]; seat: number; who: number; hand: number; name: (i: number) => string; onSeat: (i: number | null) => void; onBack: () => void; onSettings: () => void;
}) {
  const n = s.keepers.length, room = width - TOOL * 2 - 8, step = Math.min(64, room / n), ring = Math.min(46, step - 3), start = TOOL + 4 + (room - step * n) / 2;
  return (
    <View style={{ width, height: HEAD, flexDirection: 'row', justifyContent: 'space-between' }} pointerEvents="box-none">
      <PawKey icon="back" label="Leave game" onPress={onBack} size={TOOL} style={{ marginTop: 5 }} />
      {!s.over && <Lantern x={start + step * (who + 0.5)} y={ring / 2 + 3} size={ring * 2.1} />}
      <View style={{ position: 'absolute', left: start, top: 0, flexDirection: 'row' }}>
        {s.keepers.map((k, i) => {
          const on = i === seat && !s.over;
          return (
            <Pressable key={i} accessibilityRole="button" onPress={() => { playCue('key'); onSeat(i === hand || i === seat ? null : i); }} accessibilityLabel={`${name(i)}: ${points[i]} points, ${k.coins} coins${k.passed ? ', passed' : i === s.turn && !s.over ? ', playing now' : ''}`} accessibilityHint="Shows this hill" style={({ pressed }) => [{ width: step, height: HEAD, alignItems: 'center', paddingTop: 2 }, pressed && { transform: [{ translateY: 2 }] }]}>
              <Medal i={i} size={ring} dull={k.passed && !s.over} mood={k.passed && !s.over ? 'sleep' : i === who ? 'awake' : 'look'} />
              <View style={[styles.score, on && styles.on]}><Roll n={points[i]} size={14} c={on ? '#33180B' : night.parch} /></View>
              {k.passed && !s.over && <View style={[styles.moon, { right: step / 2 - ring / 2 - 3 }]}><Svg width={18} height={18} viewBox="0 0 18 18"><Circle cx={9} cy={9} r={8.500} fill={night.ink} /><Path d="M10.500 3.500a5.800 5.800 0 1 0 4 8 5 5 0 0 1-4-8Z" fill={night.giltLight} /></Svg></View>}
            </Pressable>
          );
        })}
      </View>
      <PawKey icon="settings" label="Settings" onPress={onSettings} size={TOOL} style={{ marginTop: 5 }} />
    </View>
  );
}
/** Whose turn it is. When the turn passes on, the light goes over to the next cat. */
const Lantern = memo(function Lantern({ x, y, size }: { x: number; y: number; size: number }) {
  const still = useReducedMotion(), at = useSharedValue(x), glow = useSharedValue(1);
  useEffect(() => { if (still) { at.value = x; glow.value = 0; glow.value = withTiming(1, { duration: 200 }); } else at.value = withTiming(x, { duration: 460, easing: Easing.bezier(0.45, 0, 0.15, 1) }); }, [at, glow, x, still]);
  const place = useAnimatedStyle(() => ({ opacity: glow.value, transform: [{ translateX: at.value - size / 2 }] }));
  return (
    <Animated.View pointerEvents="none" style={[{ position: 'absolute', left: 0, top: y - size / 2 }, place]}>
      <Svg width={size} height={size} viewBox="0 0 100 100"><Defs><Glow id="n-lantern" stops={[[0, '#FFE7A8', 1], [0.5, '#FFD27A', 0.95], [0.62, '#F2A52E', 0.5], [1, '#F2A52E', 0]]} /></Defs><Circle cx={50} cy={50} r={50} fill="url(#n-lantern)" /><Circle cx={50} cy={50} r={26.500} fill="none" stroke="#FFF7DC" strokeWidth={3} /></Svg>
    </Animated.View>
  );
});

/** Dawn, day, dusk, night: the part of the sky a round is played under. */
const skies = ['#F0A0A8', '#FFD25E', '#F08A3C', '#AFC2FF'];
/** Which round it is, and what it counts. Hangs from the header. */
export const Banner = memo(function Banner({ hill: s, most, onPress }: { hill: Hill; most: number; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" onPress={() => { playCue('key'); onPress(); }} accessibilityLabel={`Round ${s.round + 1} of ${ROUNDS}. Goal: ${goals[s.goals[s.round]].name}`} accessibilityHint="Shows all goals" hitSlop={{ top: 4, bottom: 8, left: 6, right: 6 }} style={({ pressed }) => [{ maxWidth: most }, pressed && { transform: [{ translateY: 2 }] }]}>
      <Plank r={12} inside={styles.banner}>
        <View style={{ flexDirection: 'row', gap: 3 }}>{skies.map((c, i) => <Svg key={i} width={12} height={12} viewBox="0 0 12 12"><Circle cx={6} cy={6} r={5.200} fill={i <= s.round ? c : night.ink} stroke={i === s.round ? '#FFF7DC' : night.ink} strokeWidth={i === s.round ? 1.600 : 1} opacity={i < s.round ? 0.5 : 1} /></Svg>)}</View>
        <Icon name="end" size={18} />
        <Txt maxFontSizeMultiplier={1.15} numberOfLines={1} c={night.parch} style={{ flexShrink: 1, fontFamily: font.bold, fontSize: 14, lineHeight: 18 }}>{goals[s.goals[s.round]].name}</Txt>
      </Plank>
    </Pressable>
  );
});
const styles = StyleSheet.create({
  score: { marginTop: -7, minWidth: 32, height: 21, paddingHorizontal: 6, borderRadius: 8, borderWidth: 1.5, borderColor: '#A9764C', backgroundColor: '#2C171B', alignItems: 'center', justifyContent: 'center' },
  on: { backgroundColor: '#F1C76F', borderColor: '#FFF0C2' },
  moon: { position: 'absolute', top: -1 },
  banner: { flexDirection: 'row', alignItems: 'center', gap: 7, height: BANNER, paddingHorizontal: 11 },
});
