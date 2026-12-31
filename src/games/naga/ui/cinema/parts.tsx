import { memo, type ReactNode } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import Svg, { Circle, Defs, G, LinearGradient, Path, RadialGradient, Stop } from 'react-native-svg';
import { CatHead, type Mood } from '../../../../components/cat/CatHead';
import type { CoatName } from '../../../../components/cat/coats';
import { Press } from '../../../../components/Press';
import { Txt } from '../../../../components/Txt';
import { font } from '../../../../theme';
import type { IconName } from '../../icons';
import type { Count } from '../../types';
import { Icon } from '../Icon';
import { night } from '../night';
import { useIds } from './Scenery';

export const Gilt = ({ id, turn }: { id: string; turn?: boolean }) => <LinearGradient id={id} x1="0" y1={turn ? '1' : '0'} x2={turn ? '0' : '0.35'} y2={turn ? '0' : '1'}><Stop offset={0} stopColor={night.giltLight} /><Stop offset={0.42} stopColor={night.gilt} /><Stop offset={1} stopColor={night.giltDark} /></LinearGradient>;

/** A cut stone, 20 units wide around 0,0. */
export function Jewel({ x = 0, y = 0, k = 1, c }: { x?: number; y?: number; k?: number; c: string }) {
  return <G transform={`translate(${x} ${y}) scale(${k})`}><Path d="M0 -11L9 -4V5L0 12L-9 5V-4Z" fill={night.ink} /><Path d="M0 -9L7.200 -3.300V4.200L0 9.800L-7.200 4.200V-3.300Z" fill={c} /><Path d="M0 -9L7.200 -3.300L3.300 -1.800L0 -4.200L-3.300 -1.800L-7.200 -3.300Z" fill="#FFFFFF" opacity={0.55} /><Path d="M3.300 -1.800L7.200 -3.300V4.200L0 9.800L0 4.800L3.300 2.400Z" fill={night.ink} opacity={0.32} /></G>;
}
const notches = Array.from({ length: 12 }, (_, i) => { const a = (i * 30 + 15) * (Math.PI / 180), c = Math.cos(a), s = Math.sin(a); return `M${(50 + c * 41).toFixed(1)} ${(54 + s * 41).toFixed(1)}L${(50 + c * 46.5).toFixed(1)} ${(54 + s * 46.5).toFixed(1)}`; }).join('');

/** One of our cats on a carved medallion. `gem` null: an empty seat, plain stone. */
export const Medal = memo(function Medal({ coat, mood, size, gem }: { coat: CoatName; mood: Mood; size: number; gem: string | null }) {
  const id = useIds();
  return (
    <View style={{ width: size, height: size * 1.12 }}>
      <Svg width={size} height={size * 1.12} viewBox="0 0 100 112">
        <Defs>
          <Gilt id={id('a')} /><Gilt id={id('b')} turn />
          <LinearGradient id={id('e')} x1="0" y1="0" x2="0.3" y2="1"><Stop offset={0} stopColor="#A893B5" /><Stop offset={1} stopColor="#41305A" /></LinearGradient>
          <RadialGradient id={id('d')} cx="50%" cy="68%" r="62%"><Stop offset={0} stopColor={gem ? '#7D5698' : '#4A3A62'} /><Stop offset={1} stopColor={gem ? '#2E1E46' : '#271C3B'} /></RadialGradient>
        </Defs>
        <Circle cx={50} cy={57} r={49} fill="#120C1D" opacity={0.6} />
        <Circle cx={50} cy={54} r={48.500} fill={night.ink} />
        <Circle cx={50} cy={54} r={47} fill={`url(#${id(gem ? 'a' : 'e')})`} />
        <Circle cx={50} cy={54} r={40.500} fill={gem ? `url(#${id('b')})` : '#2A1F3D'} />
        <Path d={notches} stroke={gem ? night.giltDark : '#2F2344'} strokeWidth={2.600} strokeLinecap="round" />
        <Circle cx={50} cy={54} r={37.500} fill={night.ink} />
        <Circle cx={50} cy={55} r={36.500} fill={`url(#${id('d')})`} />
        <Path d="M18 41A36 36 0 0 1 82 41A40 40 0 0 0 18 41Z" fill="#0F0919" opacity={0.6} />
        {gem && <Jewel x={50} y={99} k={1.05} c={gem} />}
      </Svg>
      <View style={{ position: 'absolute', left: size * 0.16, top: size * 0.2, opacity: gem ? 1 : 0.42 }}><CatHead still coat={coat} mood={mood} size={size * 0.68} /></View>
    </View>
  );
});

const cut = (w: number, h: number, c: number, i = 0) => `M${c + i} ${i}H${w - c - i}L${w - i} ${c + i}V${h - c - i}L${w - c - i} ${h - i}H${c + i}L${i} ${h - c - i}V${c + i}Z`;
/** The gold key: one on a screen, for the thing to do next. */
export function GiltKey({ title, label = title, width: w, height: h = 62, onPress, disabled }: { title: string; label?: string; width: number; height?: number; onPress: () => void; disabled?: boolean }) {
  const id = useIds();
  return (
    <Press onPress={onPress} disabled={disabled} accessibilityLabel={label} accessibilityState={{ disabled: !!disabled }} style={{ width: w, height: h + 6, opacity: disabled ? 0.45 : 1 }}>
      <Svg width={w} height={h + 6} viewBox={`0 0 ${w} ${h + 6}`} style={StyleSheet.absoluteFill}>
        <Defs><LinearGradient id={id('k')} x1="0" y1="0" x2="0" y2="1"><Stop offset={0} stopColor="#FFE9AE" /><Stop offset={0.48} stopColor="#F2C260" /><Stop offset={0.52} stopColor="#E2A744" /><Stop offset={1} stopColor="#C27C2C" /></LinearGradient></Defs>
        <Path d={cut(w, h, 15)} fill={night.ink} transform="translate(0 6)" /><Path d={cut(w, h, 15, 1)} fill="#7A4319" transform="translate(0 4)" />
        <Path d={cut(w, h, 15)} fill={night.ink} /><Path d={cut(w, h, 14, 2)} fill={night.giltLight} /><Path d={cut(w, h, 13, 4)} fill={`url(#${id('k')})`} />
        <Path d={cut(w, h, 11, 9)} fill="none" stroke="#8C5A22" strokeOpacity={0.55} strokeWidth={1.500} />
        <Path d={`M20 8H${w - 20}L${w - 32} ${h * 0.4}Q${w / 2} ${h * 0.52} 32 ${h * 0.4}Z`} fill="#FFFFFF" opacity={0.2} />
        <Jewel x={25} y={h / 2} k={0.82} c={night.ruby} /><Jewel x={w - 25} y={h / 2} k={0.82} c={night.ruby} />
      </Svg>
      <View style={[styles.mid, { height: h }]}><Txt maxFontSizeMultiplier={1.1} numberOfLines={1} adjustsFontSizeToFit c={night.ink} style={{ fontFamily: font.display, fontSize: h * 0.44, lineHeight: h * 0.58, marginHorizontal: 42 }}>{title}</Txt></View>
    </Press>
  );
}
/** The plain stone key, for everything else. `on` is a choice that has been made. */
export function StoneKey({ title, label = title, width: w, height: h = 46, on, onPress, disabled, icon }: { title: string; label?: string; width: number; height?: number; on?: boolean; onPress: () => void; disabled?: boolean; icon?: ReactNode }) {
  const id = useIds();
  return (
    <Press onPress={onPress} disabled={disabled} accessibilityLabel={label} accessibilityState={{ disabled: !!disabled, ...(on !== undefined && { selected: on }) }} style={{ width: w, height: h, opacity: disabled ? 0.4 : 1 }}>
      <Svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} style={StyleSheet.absoluteFill}>
        <Defs><LinearGradient id={id('n')} x1="0" y1="0" x2="0" y2="1"><Stop offset={0} stopColor={on ? '#7A56A0' : '#4F3B6C'} /><Stop offset={1} stopColor={on ? '#4C3272' : '#33244B'} /></LinearGradient><Gilt id={id('a')} /></Defs>
        <Path d={cut(w, h, 11)} fill={night.ink} /><Path d={cut(w, h, 10, 1.5)} fill={on ? `url(#${id('a')})` : '#7D659B'} /><Path d={cut(w, h, 9.5, on ? 3.5 : 2.6)} fill={`url(#${id('n')})`} />
      </Svg>
      <View style={[styles.mid, { height: h, flexDirection: 'row', gap: 6 }]}>{icon}<Txt maxFontSizeMultiplier={1.1} numberOfLines={1} adjustsFontSizeToFit c={on ? night.giltLight : night.parch} style={{ fontFamily: font.display, fontSize: Math.min(19, h * 0.4), lineHeight: h * 0.56, flexShrink: 1 }}>{title}</Txt></View>
    </Press>
  );
}
/** A stone tablet with a gold edge. */
export function Plaque({ width: w, height: h, children, style }: { width: number; height: number; children: ReactNode; style?: StyleProp<ViewStyle> }) {
  const id = useIds();
  return (
    <View style={[{ width: w, height: h }, style]}>
      <Svg width={w} height={h + 5} viewBox={`0 0 ${w} ${h + 5}`} style={{ position: 'absolute' }}>
        <Defs><Gilt id={id('a')} /><LinearGradient id={id('n')} x1="0" y1="0" x2="0" y2="1"><Stop offset={0} stopColor="#46325F" /><Stop offset={1} stopColor="#261A39" /></LinearGradient></Defs>
        <Path d={cut(w, h, 16)} fill={night.ink} transform="translate(0 5)" opacity={0.7} /><Path d={cut(w, h, 16)} fill={night.ink} /><Path d={cut(w, h, 15, 1.5)} fill={`url(#${id('a')})`} /><Path d={cut(w, h, 14.5, 4)} fill={night.ink} /><Path d={cut(w, h, 14, 5)} fill={`url(#${id('n')})`} />
      </Svg>
      <View style={[StyleSheet.absoluteFill, styles.mid]}>{children}</View>
    </View>
  );
}
const toes = 'M3 23a5.500 7 0 1 0 11 0a5.500 7 0 1 0-11 0ZM14.500 11a6 7.800 0 1 0 12 0a6 7.800 0 1 0-12 0ZM29.500 11a6 7.800 0 1 0 12 0a6 7.800 0 1 0-12 0ZM42 23a5.500 7 0 1 0 11 0a5.500 7 0 1 0-11 0ZM28 19.500c9 0 12 6 15.500 11.500 4 6 5.500 12 2 17-4 5.500-10.500 4-17.500 4s-13.500 1.500-17.500-4c-3.500-5-2-11 2-17C16 25.500 19 19.500 28 19.500Z';
const glyphs = { back: 'M14 6l-6 6 6 6', again: 'M18.500 12a6.500 6.500 0 1 1-2-4.700M17.500 3.500v4.300h-4.300' };
/** The paw of the other screens, in stone and gold. */
export function StonePaw({ icon, label, onPress }: { icon: keyof typeof glyphs; label: string; onPress: () => void }) {
  return (
    <Press onPress={onPress} accessibilityLabel={label} hitSlop={4}>
      <Svg width={56} height={56} viewBox="0 0 56 56">
        <Path d={toes} fill={night.ink} stroke={night.ink} strokeWidth={5} strokeLinejoin="round" /><Path d={toes} fill={night.gilt} stroke={night.gilt} strokeWidth={1.500} /><Path d={toes} fill="#4F3B6C" transform="translate(1.300 1.600) scale(0.952)" />
        <G transform="translate(16.500 25.500) scale(0.96)"><Path d={glyphs[icon]} stroke={night.giltLight} strokeWidth={3} strokeLinecap="round" strokeLinejoin="round" fill="none" /></G>
      </Svg>
    </Press>
  );
}
/** One line of text on a dark strip that thins out at both ends. */
export function Strip({ children, width: w, height: h }: { children: ReactNode; width: number; height: number }) {
  const id = useIds();
  return (
    <View style={[styles.mid, { width: w, height: h }]}>
      <Svg width={w} height={h} style={StyleSheet.absoluteFill}><Defs><LinearGradient id={id('w')} x1="0" y1="0" x2="1" y2="0"><Stop offset={0} stopColor={night.ink} stopOpacity={0} /><Stop offset={0.2} stopColor={night.ink} stopOpacity={0.78} /><Stop offset={0.8} stopColor={night.ink} stopOpacity={0.78} /><Stop offset={1} stopColor={night.ink} stopOpacity={0} /></LinearGradient></Defs><Path d={`M0 0H${w}V${h}H0Z`} fill={`url(#${id('w')})`} /></Svg>
      {children}
    </View>
  );
}
const signs: Record<Count['k'], IconName> = { size: 'dragon', trait: 'dragon', when: 'walk', row: 'cave', eggs: 'egg', cached: 'store', tucked: 'tuck', dragons: 'dragon', caves: 'cave', columns: 'dragon', goods: 'any', bare: 'nest', eggsHere: 'egg', cachedHere: 'store', tuckedHere: 'tuck', eggsCave: 'egg', dragonsCave: 'dragon', costCave: 'any' };
/** What a goal counts, as a sign on a pale coin. */
export function Sign({ of, size }: { of: Count | IconName; size: number }) {
  return <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: night.parch, borderWidth: 2, borderColor: night.gilt, alignItems: 'center', justifyContent: 'center' }}><Icon name={typeof of === 'string' ? of : signs[of.k]} size={size * 0.64} /></View>;
}
const styles = StyleSheet.create({ mid: { alignItems: 'center', justifyContent: 'center' } });
