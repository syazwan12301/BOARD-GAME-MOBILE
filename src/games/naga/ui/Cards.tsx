import { memo, useEffect, type ReactNode } from 'react';
import { Image, Pressable, StyleSheet, View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withDelay, withTiming } from 'react-native-reanimated';
import Svg, { Circle, Defs, G, Path, Rect } from 'react-native-svg';
import { Txt } from '../../../components/Txt';
import { font } from '../../../theme';
import { caves, dragons, paths } from '../cards';
import { ability, bits, costBits, costText, list, traitName, upper, whenName, type Bit } from '../describe';
import type { Deck, Size } from '../types';
import { art } from './art';
import { Fall, gilt, Glow } from './frames';
import { Bits, Glyph, sign } from './Icon';
import { night } from './night';
import { Before, Behind, lands, Shard } from './scenes';

export const CARD = 1.5; // height over width
type Props = { width: number; on?: boolean; dim?: boolean; onPress?: () => void };

/** What a card says when it is read out, or when a cat explains it. */
export const dragonSays = (id: number) => { const d = dragons[id], a = ability(d); return `${d.name}, ${d.size === 'hatchling' ? 'a' : `a ${d.size},`} ${traitName[d.trait]} ${d.size === 'hatchling' ? 'hatchling' : 'dragon'}. ${whenName[a.when]}: ${a.text}.`; };
export const caveSays = (id: number) => `Cave card. ${upper(list(caves[id].fx))}.`;
const dragonLabel = (id: number) => { const d = dragons[id]; return `${dragonSays(id)} Costs ${costText(d)}. Worth ${d.points}. Lives in the ${d.homes.map((h) => paths[h].name.toLowerCase()).join(' or ')}. ${d.nests} ${d.nests === 1 ? 'nest' : 'nests'}.`; };

export const Card = memo(function Card({ of, id, width: w, on, dim, onPress }: Props & { of: Deck; id: number }) {
  const h = w * CARD, r = w * 0.09, label = of === 'dragon' ? dragonLabel(id) : caveSays(id), box = { width: w, height: h, borderRadius: r };
  const body = <View style={[box, styles.face]}>{of === 'dragon' ? <Dragon id={id} w={w} on={!!on} /> : <Cave id={id} w={w} />}{on && <Sheen w={w} />}</View>;
  return (
    <View style={box}>
      <View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.under, { borderRadius: r, top: 2, bottom: -3 }]} />
      {onPress ? <Pressable accessibilityRole="button" onPress={onPress} style={[box, dim && styles.dim]} accessibilityLabel={label} accessibilityState={{ selected: !!on }}>{body}</Pressable>
        : <View style={[box, dim && styles.dim]} accessible accessibilityLabel={label}>{body}</View>}
      {on && <View pointerEvents="none" style={[StyleSheet.absoluteFill, { margin: -2.5, borderRadius: r + 2.5, borderWidth: 2.5, borderColor: night.giltLight }]} />}
    </View>
  );
});
/** Light running over a card once, when it is taken up. */
function Sheen({ w }: { w: number }) {
  const still = useReducedMotion(), t = useSharedValue(0);
  useEffect(() => { if (!still) t.value = withDelay(120, withTiming(1, { duration: 620, easing: Easing.inOut(Easing.quad) })); }, [t, still]);
  const run = useAnimatedStyle(() => ({ opacity: t.value > 0 && t.value < 1 ? 1 : 0, transform: [{ translateX: (t.value * 2.4 - 1.1) * w }, { rotate: '18deg' }] }));
  if (still) return null;
  return (
    <Animated.View pointerEvents="none" style={[{ position: 'absolute', top: -w * 0.3, left: 0, width: w * 0.6, height: w * 2.1 }, run]}>
      <Svg width="100%" height="100%"><Defs><Fall id="n-sheen" flat stops={[[0, '#FFFFFF', 0], [0.45, '#FFF6DC', 0.5], [0.55, '#FFFFFF', 0.62], [1, '#FFFFFF', 0]]} /></Defs><Rect width="100%" height="100%" fill="url(#n-sheen)" /></Svg>
    </Animated.View>
  );
}

/** The four frames. Small: plain bark. Medium: stained wood with iron. Large: heavy gilt with horns. Hatchlings: a broken shell. */
const holes: Record<Size, string> = {
  small: 'M6 15C6 9 9 6 15 6H85C91 6 94 9 94 15V103H6Z', medium: 'M6.500 103V25C6.500 13 24 6.500 50 6.500S93.500 13 93.500 25V103Z',
  large: 'M8 103V36C8 21 33 23 50 8.500 67 23 92 21 92 36V103Z', hatchling: 'M6 98V42C6 19 26 5.500 50 5.500S94 19 94 42V98L86 104 78 97 69 104 60 97 50 104 40 97 31 104 22 97 14 104Z',
};
const bodies: Record<Size, readonly (readonly [number, string])[]> = {
  small: [[0, '#7E5238'], [0.5, '#5A3527'], [1, '#3A2020']], medium: [[0, '#4E7D80'], [0.45, '#28494F'], [1, '#172A34']],
  large: [[0, '#FFE7A8'], [0.3, '#D79B42'], [0.7, '#8C5A22'], [1, '#5C3515']], hatchling: [[0, '#FFFBEF'], [0.5, '#EBDDC2'], [1, '#BFA57E']],
};
const rims: Record<Size, string> = { small: '#C08A5A', medium: '#CFE0DE', large: '#FFF0C2', hatchling: '#FFFFFF' };
const plates: Record<Size, [string, string, string]> = { small: ['#3A2120', '#A9764C', night.parch], medium: ['#152932', '#9DBDBB', night.parch], large: ['#F1C76F', '#FFF0C2', '#33180B'], hatchling: ['#FFF8E8', '#C7AC84', '#3A2530'] };

function Trim({ size }: { size: Size }): ReactNode {
  switch (size) {
    case 'small': return <G stroke="#2A1517" strokeWidth={0.9} strokeLinecap="round" fill="none" opacity={0.75}><Path d="M2.700 20v22M3.800 50v26M97 14v30M96 56v30M26 3h22M56 4h20" /></G>;
    case 'medium': return <G fill="#DCE9E6" stroke={night.ink} strokeWidth={0.9} strokeLinejoin="round">{[0, 1].map((m) => <G key={m} transform={m ? 'translate(100 0) scale(-1 1)' : undefined}><Path d="M1 1H22L17 6.500C11 8 8 11 6.500 17L1 22Z" /><Circle cx={6.300} cy={6.300} r={1.7} fill="#5E7E80" /></G>)}</G>;
    case 'large': return (
      <G stroke={night.ink} strokeWidth={0.9} strokeLinejoin="round">
        {[0, 1].map((m) => <G key={m} transform={m ? 'translate(100 0) scale(-1 1)' : undefined}><Path d="M1 46c5-2 7-7 7-13 4 8 4 16-1 22Z" fill="#FFF0C2" /><Path d="M1 66c5-1 7-5 7-10 4 7 4 13-1 18Z" fill="#FFE7A8" /><Path d="M1 84c4-1 6-4 6-8 4 6 4 11-1 15Z" fill="#F0C268" /></G>)}
        <Path d="M50 1.500 55.500 6 50 13 44.500 6Z" fill="#E0455E" stroke="#FFF0C2" /><Path d="M50 1.500 55.500 6H44.500Z" fill="#FFB0AE" stroke="none" />
      </G>);
    case 'hatchling': return <G stroke="#B59A74" strokeWidth={0.9} strokeLinecap="round" fill="none"><Path d="M3 30l3 4-3 5M97 24l-3 5 3 4M22 2.500l3 3M78 2.500l-4 3.500" /><G fill="#5B9C94" stroke="none" opacity={0.7}><Circle cx={10} cy={11} r={2} /><Circle cx={88} cy={9} r={1.600} /><Circle cx={94} cy={15} r={1.100} /><Circle cx={4} cy={18} r={1.200} /></G></G>;
  }
}
/** A gilt seal with a small flame on top, for points. */
const Seal = () => (
  <G>
    <Path d="M17 0.500C19 4 23.500 5 25.500 9 32 12 32 24 26 28 20 32 12 31 8 26.500 3 21 4 12 9.500 8.500 10 6.500 11.500 5 13 4.500 13.200 6 13.800 6.800 14.500 7.200 14.300 4.500 15 2 17 0.500Z" fill={night.ink} />
    <Path d="M17 2.500C19 6 22 6.500 23.500 10H11C11.500 8 12 7 12.700 6.500 13.200 8 14 8.500 15.200 8.700 15 6.500 15.600 4 17 2.500Z" fill="#FF9A3C" />
    <Circle cx={17.300} cy={18.300} r={11.300} fill="url(#n-gilt)" /><Circle cx={17.300} cy={18.300} r={9} fill="#FFE9AE" /><Path d="M9 18.300a8.300 8.300 0 0 1 16.600 0" fill="none" stroke="#fff" strokeWidth={1.200} opacity={0.9} />
  </G>
);
const arch = 'M0 11V5a4.200 5 0 0 1 8.400 0v6Z';

const Dragon = memo(function Dragon({ id, w, on }: { id: number; w: number; on: boolean }) {
  const d = dragons[id], a = ability(d), cost = costBits(d), u = w / 100, big = d.size === 'large' ? 0.98 : d.size === 'medium' ? 0.92 : 0.86, plate = plates[d.size], s = sign[a.when], pip = 14;
  return (
    <>
      <Behind homes={d.homes} id={id} w={w} h={w * 1.08} />
      <Figure on={on} style={{ left: w * (0.545 - big / 2), top: w * (1.0 - big), width: w * big, height: w * big }} src={art[id]} />
      <Svg width={w} height={w * CARD} viewBox="0 0 100 150" style={styles.over}>
        <Defs><Fall id="n-gilt" stops={gilt} /><Fall id={`f-${d.size}`} stops={bodies[d.size]} /><Fall id={`f-w${a.when}`} stops={[[0, s.mid], [1, s.lo]]} /></Defs>
        <Before homes={d.homes} id={id} />
        <Path d={`M0 0H100V150H0Z${holes[d.size]}`} fillRule="evenodd" fill={`url(#f-${d.size})`} />
        <Path d={holes[d.size]} fill="none" stroke={night.ink} strokeWidth={3} /><Path d={holes[d.size]} fill="none" stroke={rims[d.size]} strokeWidth={1.1} />
        <Trim size={d.size} />
        {cost.length > 0 && <Path d={`M3.500 29H19.500V${33 + cost.length * pip}q0 5-5 5H8.500q-5 0-5-5Z`} fill={night.ink} opacity={0.82} stroke="#8C6A48" strokeWidth={0.8} />}
        {cost.map((b, i) => typeof b !== 'string' && <Glyph key={i} name={b.icon} x={11.500} y={38 + i * pip} size={pip} />)}
        <Seal />
        <G transform="translate(62 3.500)"><Path d="M-3-3.500H38V9q0 6.500-6.500 6.500H7Q-3 15.500-3 6Z" fill={night.ink} opacity={0.88} />{paths.map((_, i) => <G key={i} transform={`translate(${1.500 + i * 11.500} 1)`}>{d.homes.includes(i) ? <><Path d={arch} fill={lands[i].gem[1]} stroke={lands[i].gem[2]} strokeWidth={1.1} /><Path d="M1.800 5.500a2.500 3 0 0 1 2.500-3" stroke="#fff" strokeWidth={1.1} strokeLinecap="round" fill="none" /></> : <Path d={arch} fill="#2A1D38" stroke="#7A688C" strokeWidth={0.9} />}</G>)}</G>
        {d.nests > 0 && <><Path d={`M95 101V89q0-3-3-3H${92 - d.nests * 12}q-4 0-4 4V101Z`} fill={night.ink} opacity={0.8} />{Array.from({ length: d.nests }, (_, i) => <Glyph key={i} name="nest" x={88 - i * 12} y={93.5} size={12.5} />)}</>}
        <Path d="M2 104.500 6 101.500H94L98 104.500V116L94 119H6L2 116Z" fill={plate[0]} stroke={night.ink} strokeWidth={2.6} /><Path d="M2 104.500 6 101.500H94L98 104.500V116L94 119H6L2 116Z" fill={plate[0]} stroke={plate[1]} strokeWidth={1} />
        <Rect x={3.500} y={121} width={93} height={26} rx={6} fill={night.ink} /><Rect x={4.500} y={122} width={91} height={24} rx={5} fill={`url(#f-w${a.when})`} stroke={s.hi} strokeWidth={0.9} />
        <Glyph name={a.when} x={15.500} y={134} size={21} />
      </Svg>
      <Txt maxFontSizeMultiplier={1} style={{ position: 'absolute', left: 5 * u, width: 24.6 * u, top: 9.5 * u, textAlign: 'center', fontFamily: font.display, fontSize: 15.5 * u, lineHeight: 18 * u, color: night.ink }}>{d.points}</Txt>
      <Txt maxFontSizeMultiplier={1} numberOfLines={1} style={{ position: 'absolute', left: 5 * u, right: 5 * u, top: 102 * u, textAlign: 'center', fontFamily: font.bold, fontSize: Math.min(12.6, 168 / d.name.length) * u, lineHeight: 17 * u, color: plate[2] }}>{d.name}</Txt>
      <View style={{ position: 'absolute', left: 27 * u, right: 6 * u, top: 122 * u, height: 24 * u, justifyContent: 'center' }}><Deed all={a.bits} u={u} /></View>
    </>
  );
});
/** What the dragon does. Long ones take two lines, so that they stay large enough to read. */
function Deed({ all, u }: { all: Bit[]; u: number }) {
  const long = all.reduce((n, b) => n + (typeof b === 'string' ? 0.3 + b.length * 0.44 : 1.06), 0), cut = all.findIndex((b) => b === '→' || (typeof b === 'string' && b.length > 5));
  if (long * 13 < 66 || cut < 1) return <Bits bits={all} size={17.5 * u} width={66 * u} c={night.parch} />;
  return <><Bits bits={all.slice(0, cut)} size={11.5 * u} width={66 * u} c={night.parch} /><Bits bits={all.slice(cut)} size={typeof all[cut] === 'string' && all[cut] !== '→' ? 13 * u : 11.5 * u} width={66 * u} c={night.parch} /></>;
}
/** The dragon steps forward a little when its card is taken up, so the land behind it falls back. */
function Figure({ src, on, style }: { src: number; on: boolean; style: { left: number; top: number; width: number; height: number } }) {
  const still = useReducedMotion(), t = useSharedValue(on ? 1 : 0);
  useEffect(() => { t.value = still ? 0 : withTiming(on ? 1 : 0, { duration: on ? 420 : 160, easing: Easing.out(Easing.cubic) }); }, [t, on, still]);
  const step = useAnimatedStyle(() => ({ transform: [{ scale: 1 + t.value * 0.07 }] }));
  return <Animated.View style={[{ position: 'absolute', transformOrigin: '50% 100%' }, style, step]}><Image source={src} style={styles.fill} /></Animated.View>;
}

/** A slab of rock with a way in, and what is found inside. */
const slab = 'M9 2 33 0.500 55 3 82 0.800 96 5 99.500 28 97.500 61 99.500 96 97 138 89 148.500 61 147 38 149.500 12 148 2.500 141 0.500 104 3 72 0.500 38 2.500 10Z';
const mouth = 'M14 128C10 96 11 66 20 48 28 33 38 27 50 27S72 33 80 48C89 66 90 96 86 128 74 133 26 133 14 128Z';
const Cave = memo(function Cave({ id, w }: { id: number; w: number }) {
  const c = caves[id], u = w / 100, k = Math.min(c.look, 3), l = lands[k];
  return (
    <>
      <Svg width={w} height={w * CARD} viewBox="0 0 100 150" style={styles.over}>
        <Defs><Fall id="r-slab" stops={[[0, '#8C7AA6'], [0.35, '#5F4F7C'], [1, '#33274A']]} /><Fall id={`r-in${k}`} stops={[[0, '#0E0817'], [0.45, l.sky[0]], [1, l.gem[1]]]} /><Glow id={`r-glow${k}`} stops={[[0, l.gem[2], 0.85], [0.5, l.gem[1], 0.4], [1, l.gem[1], 0]]} /></Defs>
        <Path d={slab} fill={night.ink} /><Path d={slab} fill="url(#r-slab)" stroke={night.ink} strokeWidth={1.6} transform="translate(1.500 1.500) scale(0.970 0.980)" />
        <Path d="M10 5 32 4 54 6 82 4 93 7" stroke="#C9B9E4" strokeWidth={1.4} fill="none" opacity={0.8} /><Path d="M5 40l9 6-3 9M96 60l-7 5 3 10M30 4l3 9-6 6M70 5l-2 7 7 7M8 118l6 6M92 122l-6 7 3 9M40 146l2-7" stroke={night.ink} strokeOpacity={0.55} strokeWidth={1.3} fill="none" />
        <Path d={mouth} fill={night.ink} stroke={night.ink} strokeWidth={6} /><Path d={mouth} fill={`url(#r-in${k})`} stroke="#A794C9" strokeWidth={1.3} />
        <Circle cx={50} cy={116} r={46} fill={`url(#r-glow${k})`} />
        <Path d="M22 47c3 3 4 9 5 15 2-7 3-14 6-22 3 5 3 9 4 14 2-8 4-14 7-20h12c3 6 4 13 5 21 2-6 3-10 5-15 3 6 4 14 5 21 2-5 3-9 7-14-6-16-17-22-28-22S28 31 22 47Z" fill="#1A1026" />
        <Path d="M9 141C10 126 20 122 32 126S72 128 82 123s12 8 10 18Z" fill={l.fore} /><Path d="M9 138C10 126 20 122 32 126S72 128 82 123s11 6 10 15" stroke={l.rim} strokeWidth={1} fill="none" opacity={0.8} />
        <Shard x={17} y={138} s={1} lean={-10} c={l.gem} /><Shard x={84} y={139} s={0.85} lean={12} c={l.gem} /><Shard x={72} y={141} s={0.5} lean={-6} c={l.gem} />
        <Path d="M50 3 67 9 63 25 50 31 37 25 33 9Z" fill={night.ink} /><Path d="M50 5 65 10.500 61.500 24 50 29 38.500 24 35 10.500Z" fill={l.gem[0]} stroke={l.gem[2]} strokeWidth={1.1} /><Path d="M43.500 23v-6c0-9 13-9 13 0v6h-4v-5c0-4-5-4-5 0v5Z" fill="#FFF3D6" />
      </Svg>
      <View style={{ position: 'absolute', left: 14 * u, right: 14 * u, top: 54 * u, height: 66 * u, alignItems: 'center', justifyContent: 'center', gap: 5 * u }}>{c.fx.map((f, i) => <Bits key={i} bits={bits(f)} size={24 * u} width={70 * u} c="#FFF3D6" />)}</View>
    </>
  );
});

/** How a card looks from behind: teal hide for dragons, violet stone for caves. */
export const BackArt = memo(function BackArt({ of, w }: { of: Deck; w: number }) {
  const teal = of === 'dragon', id = `b-${of}`;
  return (
    <View style={[styles.face, { width: w, height: w * CARD, borderRadius: w * 0.09 }]}>
      <Svg width={w} height={w * CARD} viewBox="0 0 100 150">
        <Defs><Fall id="n-gilt" stops={gilt} /><Fall id={id} stops={teal ? [[0, '#2F9C98'], [0.5, '#1B5F66'], [1, '#0F3540']] : [[0, '#8C68CC'], [0.5, '#54388E'], [1, '#2B1C52']]} /></Defs>
        <Rect width={100} height={150} fill="url(#n-gilt)" /><Rect x={3} y={3} width={94} height={144} rx={7} fill={night.ink} /><Rect x={4.500} y={4.500} width={91} height={141} rx={6} fill={`url(#${id})`} />
        <G fill="none" stroke={teal ? '#7FE0D2' : '#CDB0FF'} strokeOpacity={0.24} strokeWidth={1.3}>{Array.from({ length: 11 }, (_, r) => <Path key={r} d={Array.from({ length: 7 }, (_, c) => `M${c * 16 - 8 + (r % 2) * 8} ${12 + r * 13}q8 11 16 0`).join('')} />)}</G>
        <Path d="M50 22 86 75 50 128 14 75Z" fill={night.ink} opacity={0.72} /><Path d="M50 27 82 75 50 123 18 75Z" fill="none" stroke="url(#n-gilt)" strokeWidth={2.2} />
        {teal ? <><Path d="M26 75C34 58 66 58 74 75 66 92 34 92 26 75Z" fill="#F2A52E" stroke="#FFE7A8" strokeWidth={1.6} /><Path d="M50 60c5 9 5 21 0 30-5-9-5-21 0-30Z" fill={night.ink} /><Path d="M36 72c3-4 7-6 10-7" stroke="#fff" strokeWidth={2} strokeLinecap="round" fill="none" /></>
          : <><Path d="M32 93V74c0-25 36-25 36 0v19h-9V76c0-12-18-12-18 0v17Z" fill="#F3E6CC" /><Path d="M44 93V79c0-7 12-7 12 0v14Z" fill="#F2A52E" /></>}
        <G fill="url(#n-gilt)"><Circle cx={50} cy={14} r={3.500} /><Circle cx={50} cy={136} r={3.500} /></G>
      </Svg>
    </View>
  );
});
/** The top of a deck, with how many cards are left in it. */
export function Back({ of, width: w, left, onPress }: { of: Deck; width: number; left: number; onPress?: () => void }) {
  return (
    <Pressable accessibilityRole="button" disabled={!onPress} onPress={onPress} accessibilityLabel={`Top card of the ${of} deck, ${left} left`} style={{ width: w, height: w * CARD }}>
      {[6, 3].map((n) => <View key={n} style={[StyleSheet.absoluteFill, { transform: [{ translateX: n * 0.6 }, { translateY: n }], borderRadius: w * 0.09, backgroundColor: n > 4 ? '#0E0817' : '#8C5A22' }]} />)}
      <BackArt of={of} w={w} />
      <View style={[styles.tag, { bottom: w * 0.08 }]}><Txt maxFontSizeMultiplier={1} c={night.parch} style={{ fontFamily: font.bold, fontSize: Math.max(12, w * 0.13), lineHeight: Math.max(15, w * 0.17) }}>Top card</Txt><Txt maxFontSizeMultiplier={1} c={night.parchDim} style={{ fontSize: Math.max(11, w * 0.115), lineHeight: Math.max(14, w * 0.15) }}>{left} left</Txt></View>
    </Pressable>
  );
}
const styles = StyleSheet.create({
  face: { overflow: 'hidden', backgroundColor: night.ink },
  under: { backgroundColor: '#0E0817' },
  dim: { opacity: 0.6 },
  fill: { width: '100%', height: '100%' },
  over: { position: 'absolute', left: 0, top: 0 },
  tag: { position: 'absolute', left: '10%', right: '10%', alignItems: 'center', backgroundColor: 'rgba(23,18,38,0.88)', borderRadius: 8, paddingVertical: 2 },
});
