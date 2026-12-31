import { useState } from 'react';
import { Pressable, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withTiming } from 'react-native-reanimated';
import Svg, { Defs, Ellipse, G, Path } from 'react-native-svg';
import { CatHead } from '../../../components/cat/CatHead';
import { coats, type CoatName } from '../../../components/cat/coats';
import { fade, move } from '../../../components/motion';
import { Txt } from '../../../components/Txt';
import { font } from '../../../theme';
import { playCue } from '../fx/sound';
import type { IconName } from '../icons';
import { Fall, gilt, Grain, Slab, walnut } from './frames';
import { Icon } from './Icon';
import { night } from './night';

const DEEP = 5;
/** Height of a key with the depth under it. The cat on a main key looks over its top edge by `PEEK`. */
export const KEY = 54, PEEK = 13;

/** Goes down into the wood under a finger and comes back. With Reduce Motion it only darkens. */
function usePush() {
  const t = useSharedValue(0), still = useReducedMotion(), [held, setHeld] = useState(false);
  const face = useAnimatedStyle(() => (still ? {} : { transform: [{ translateY: t.value * (DEEP - 1) }] })), dusk = useAnimatedStyle(() => ({ opacity: t.value * 0.24 }));
  const bind = { onPressIn: () => { setHeld(true); t.value = withTiming(1, still ? fade : move.press); }, onPressOut: () => { setHeld(false); t.value = withTiming(0, still ? fade : move.release); } };
  return { face, dusk, held, bind };
}

/** A carved key. `coat` makes it the main one: gilt, with that cat holding on to it. The others are plain wood. */
export function Key({ title, onPress, coat, icon, style }: { title: string; onPress: () => void; coat?: CoatName; icon?: IconName; style?: StyleProp<ViewStyle> }) {
  const { face, dusk, held, bind } = usePush(), main = !!coat, r = 17;
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={title} {...bind} onPress={() => { playCue('key'); onPress(); }} style={[{ height: KEY }, style]}>
      <View style={[StyleSheet.absoluteFill, { top: DEEP, borderRadius: r, backgroundColor: main ? '#5A3412' : '#160C14' }]} />
      <Animated.View style={[styles.face, { bottom: DEEP }, face]}>
        <Slab id={main ? 'n-main-rim' : 'n-gilt'} stops={main ? [[0, '#FFF7DC'], [0.5, '#F0C268'], [1, '#9A6322']] : gilt} r={r} />
        <Slab id={main ? 'n-main' : 'n-walnut'} stops={main ? [[0, '#FFE39A'], [0.45, '#F2BE5C'], [1, '#D28F35']] : walnut} r={r - 2} style={main ? styles.in2 : styles.in15} />
        {!main && <View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.in15]}><Grain r={r - 2} opacity={0.9} /></View>}
        <View pointerEvents="none" style={[styles.groove, { borderColor: main ? 'rgba(122,72,20,0.55)' : 'rgba(233,184,92,0.34)' }]} />
        {coat && <Feet coat={coat} />}
        {coat && <View pointerEvents="none" style={styles.cat}><CatHead still coat={coat} mood={held ? 'happy' : 'awake'} size={50} /></View>}
        <View style={[styles.title, coat ? { paddingLeft: 58, paddingRight: 12 } : { paddingHorizontal: 12 }]}>
          {icon && <Icon name={icon} size={22} />}
          <Txt maxFontSizeMultiplier={1.2} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7} style={[styles.word, { color: main ? '#3A1D0C' : night.parch, flexShrink: 1 }]}>{title}</Txt>
        </View>
        <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { borderRadius: r, backgroundColor: '#1C0D08' }, dusk]} />
      </Animated.View>
    </Pressable>
  );
}
/** Two paws over the rim. */
function Feet({ coat }: { coat: CoatName }) {
  const c = coats[coat];
  return (
    <Svg width={56} height={18} viewBox="0 0 56 18" style={{ position: 'absolute', left: 7, top: 24 }} pointerEvents="none">
      {[9, 45].map((x) => <G key={x}><Path d={`M${x - 8} 6c0-8 16-8 16 0v4c0 8-16 8-16 0Z`} fill={c.muzzle} stroke="#3A1D0C" strokeOpacity={0.55} strokeWidth={1.3} /><Path d={`M${x - 2.700} 11.500v3M${x + 2.700} 11.500v3`} stroke="#3A1D0C" strokeOpacity={0.55} strokeWidth={1.4} strokeLinecap="round" /></G>)}
    </Svg>
  );
}

const glyphs = {
  back: 'M14 6l-6 6 6 6',
  undo: 'M8 6L4 10l4 4M4 10h10a4.500 4.500 0 0 1 0 9h-3',
  settings: 'M5 8h6M19 8h0M5 16h0M13 16h6M12 8a3 3 0 1 0 6 0 3 3 0 1 0-6 0M6 16a3 3 0 1 0 6 0 3 3 0 1 0-6 0',
  close: 'M7 7l10 10M17 7L7 17',
} as const;
const pad = 'M28 19.500c9 0 12 6 15.500 11.500 4 6 5.500 12 2 17-4 5.500-10.500 4-17.500 4s-13.500 1.500-17.500-4c-3.500-5-2-11 2-17C16 25.500 19 19.500 28 19.500Z';
const toes = [[8.5, 23, 5.5, 7, -24], [20.5, 10.5, 6, 7.8, -8], [35.5, 10.5, 6, 7.8, 8], [47.5, 23, 5.5, 7, 24]] as const;
const paw = (o: number, extra: { fill: string; stroke?: string; strokeWidth?: number }) => (
  <G {...extra} strokeLinejoin="round">{toes.map(([x, y, rx, ry, a], i) => { const cx = x + [-o, -o / 2, o / 2, o][i], cy = y - (i % 3 ? o : 0); return <Ellipse key={i} cx={cx} cy={cy} rx={rx} ry={ry} transform={`rotate(${a} ${cx} ${cy})`} />; })}<Path d={pad} /></G>
);
/** The tools: paw prints cut from wood, their toes spreading when pressed. */
export function PawKey({ icon, label, onPress, size = 48, style }: { icon: keyof typeof glyphs; label: string; onPress: () => void; size?: number; style?: StyleProp<ViewStyle> }) {
  const { face, held, bind } = usePush(), o = held ? 2 : 0;
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} hitSlop={4} {...bind} onPress={() => { playCue('key'); onPress(); }} style={[{ width: size, height: size + 3 }, style]}>
      <Svg width={size} height={size} viewBox="-2 -1 60 60" style={{ position: 'absolute', top: 3.5 }}>{paw(o, { fill: '#120A16', stroke: '#120A16', strokeWidth: 4 })}</Svg>
      <Animated.View style={face}>
        <Svg width={size} height={size} viewBox="-2 -1 60 60">
          <Defs><Fall id="n-gilt" stops={gilt} /><Fall id="n-walnut" stops={walnut} /></Defs>
          {paw(o, { fill: '#C58B3E', stroke: 'url(#n-gilt)', strokeWidth: 4 })}{paw(o, { fill: 'url(#n-walnut)' })}
          <Path d="M17 33c2-5 5-10 11-10.500" stroke="#D99A6A" strokeOpacity={0.6} strokeWidth={1.6} strokeLinecap="round" fill="none" />
          <G transform="translate(16.500 25.500) scale(0.96)"><Path d={glyphs[icon]} stroke={night.giltLight} strokeWidth={3} strokeLinecap="round" strokeLinejoin="round" fill="none" /></G>
        </Svg>
      </Animated.View>
    </Pressable>
  );
}
/** One word of a carved row, like the pages of the table. */
export function Tab({ title, on, onPress }: { title: string; on: boolean; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={title} accessibilityState={{ selected: on }} onPress={() => { playCue('key'); onPress(); }} style={{ flex: 1, height: 46, alignItems: 'center', justifyContent: 'center' }}>
      {on ? <><Slab id="n-main-rim" stops={[[0, '#FFF7DC'], [0.5, '#F0C268'], [1, '#9A6322']]} r={13} style={styles.tab} /><Slab id="n-main" stops={[[0, '#FFE39A'], [0.45, '#F2BE5C'], [1, '#D28F35']]} r={11.5} style={styles.tabIn} /></> : null}
      <Txt maxFontSizeMultiplier={1.1} c={on ? '#3A1D0C' : night.parch} style={{ fontFamily: font.display, fontSize: 18, lineHeight: 24 }}>{title}</Txt>
    </Pressable>
  );
}
const styles = StyleSheet.create({
  face: { position: 'absolute', left: 0, right: 0, top: 0 },
  cat: { position: 'absolute', left: 10, top: -PEEK },
  in2: { left: 2, right: 2, top: 2, bottom: 2 },
  in15: { left: 1.7, right: 1.7, top: 1.7, bottom: 1.7 },
  groove: { position: 'absolute', left: 5, right: 5, top: 5, bottom: 5, borderRadius: 12, borderWidth: 1.2 },
  title: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 },
  word: { fontFamily: font.display, fontSize: 20, lineHeight: 27, textAlign: 'center' },
  tab: { top: 1, bottom: 1 },
  tabIn: { left: 2, right: 2, top: 3, bottom: 3 },
});
