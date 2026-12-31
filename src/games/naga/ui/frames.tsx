import { memo, type ReactNode } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import Svg, { Circle, Defs, G, LinearGradient, Path, RadialGradient, Rect, Stop } from 'react-native-svg';
import { CatHead, HEAD_RATIO, type Mood } from '../../../components/cat/CatHead';
import { mulberry } from '../cards';
import { crew } from '../look';
import { night } from './night';

/** The materials of the table: dark walnut, gilt, and the night behind them. All drawn, nothing stretched. */
const wood = { hi: '#7B4B39', mid: '#553229', lo: '#371F22', grain: '#2A161A', shine: '#A8694A' } as const;
export type Stops = readonly (readonly [number, string, number?])[];
export const gilt: Stops = [[0, '#FFF0C2'], [0.18, night.giltLight], [0.5, night.gilt], [0.82, '#B0742C'], [1, night.giltDark]];
export const walnut: Stops = [[0, wood.hi], [0.35, wood.mid], [1, wood.lo]];

/** A top-to-bottom gradient. The same name always means the same colours, so a page may hold many. */
export const Fall = ({ id, stops, flat }: { id: string; stops: Stops; flat?: boolean }) => (
  <LinearGradient id={id} x1="0" y1="0" x2={flat ? '1' : '0'} y2={flat ? '0' : '1'}>{stops.map(([o, c, a], i) => <Stop key={i} offset={o} stopColor={c} stopOpacity={a ?? 1} />)}</LinearGradient>
);
export const Glow = ({ id, stops }: { id: string; stops: Stops }) => (
  <RadialGradient id={id} cx="50%" cy="50%" r="50%">{stops.map(([o, c, a], i) => <Stop key={i} offset={o} stopColor={c} stopOpacity={a ?? 1} />)}</RadialGradient>
);
/** A rounded block in one gradient, as large as its parent. */
export function Slab({ id, stops, r, style }: { id: string; stops: Stops; r: number; style?: StyleProp<ViewStyle> }) {
  return <View pointerEvents="none" style={[StyleSheet.absoluteFill, style]}><Svg width="100%" height="100%"><Defs><Fall id={id} stops={stops} /></Defs><Rect width="100%" height="100%" rx={r} fill={`url(#${id})`} /></Svg></View>;
}

/** Long wavy lines that part around a knot here and there. */
const lines = (() => {
  const r = mulberry(11), out: string[] = [], knots = [[96, 22], [310, 58], [520, 16], [700, 44]];
  for (let y = 3; y < 420; y += 4.5 + r() * 4) {
    let d = '', phase = r() * 6;
    for (let x = 0; x <= 840; x += 28) {
      let v = y + Math.sin(x / 90 + phase) * 1.6 + Math.sin(x / 37 + y) * 0.7;
      for (const [kx, ky] of knots) { const dx = (x - kx) / 34, near = Math.exp(-dx * dx), side = Math.sign(y - (ky + Math.floor(y / 96) * 96)) || 1, far = Math.abs(y - (ky + Math.floor(y / 96) * 96)); v += side * near * 7 * Math.exp(-far / 16); }
      d += `${x ? 'L' : 'M'}${x} ${v.toFixed(1)}`;
    }
    out.push(d); phase = 0;
  }
  return [out.filter((_, i) => i % 3).join(''), out.filter((_, i) => i % 3 === 0).join('')];
})();
export const Grain = memo(function Grain({ r, opacity = 1 }: { r: number; opacity?: number }) {
  return (
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, { borderRadius: r, overflow: 'hidden', opacity }]}>
      <Svg width={840} height={420}><Path d={lines[0]} stroke={wood.grain} strokeOpacity={0.5} strokeWidth={1.1} fill="none" /><Path d={lines[1]} stroke={wood.shine} strokeOpacity={0.28} strokeWidth={0.9} fill="none" /></Svg>
    </View>
  );
});
/** A curl of gilt for a corner, drawn for the top left. */
const curl = 'M2 26V13C2 6 6 2 13 2h13c-3 2.200-6 3-9.500 3C20 7 20.500 11 17.500 12.500 14.500 14 12 12 12.500 9.500 10 10 9.500 12.500 9.500 12.500S10 10 9.500 12.500C12 12 14 14.500 12.500 17.500 11 20.500 7 20 5 16.500 5 20 4.200 23 2 26Z';
function Corner({ at, size }: { at: 0 | 1 | 2 | 3; size: number }) {
  const right = at % 2 === 1, low = at > 1;
  return (
    <Svg width={size} height={size} viewBox="0 0 28 28" style={{ position: 'absolute', [right ? 'right' : 'left']: -1.5, [low ? 'bottom' : 'top']: -1.5, transform: [{ scaleX: right ? -1 : 1 }, { scaleY: low ? -1 : 1 }] }}>
      <Defs><Fall id={low ? 'n-gilt-up' : 'n-gilt'} stops={low ? [...gilt].reverse().map(([o, c]) => [1 - o, c] as const) : gilt} /></Defs>
      <Path d={curl} fill={`url(#${low ? 'n-gilt-up' : 'n-gilt'})`} stroke={night.ink} strokeWidth={1.2} strokeLinejoin="round" />
    </Svg>
  );
}
/** Carved wood with a gilt edge. Grows with what is in it. `still` lets touches through to what is behind. */
export function Plank({ children, r = 14, corners = 0, plain, still, style, inside }: { children?: ReactNode; r?: number; corners?: number; plain?: boolean; still?: boolean; style?: StyleProp<ViewStyle>; inside?: StyleProp<ViewStyle> }) {
  return (
    <View style={style} pointerEvents={still ? 'none' : 'auto'}>
      <View pointerEvents="none" style={[StyleSheet.absoluteFill, { top: 3, bottom: -3, borderRadius: r, backgroundColor: 'rgba(10,6,18,0.55)' }]} />
      {plain ? <View pointerEvents="none" style={[StyleSheet.absoluteFill, { borderRadius: r, backgroundColor: '#8A6244' }]} /> : <Slab id="n-gilt" stops={gilt} r={r} />}
      <View pointerEvents="none" style={[styles.in, { margin: plain ? 1.2 : 1.8, borderRadius: r - 1.8, backgroundColor: night.ink }]} />
      <Slab id="n-walnut" stops={walnut} r={r - 3} style={styles.wood} />
      <View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.wood]}><Grain r={r - 3} /></View>
      <View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.wood, { borderRadius: r - 3, borderTopWidth: 1.2, borderColor: 'rgba(255,214,160,0.35)' }]} />
      <View style={inside}>{children}</View>
      {corners > 0 && <View pointerEvents="none" style={StyleSheet.absoluteFill}>{([0, 1, 2, 3] as const).map((i) => <Corner key={i} at={i} size={corners} />)}</View>}
    </View>
  );
}
/** A hollow cut into the wood. */
export const Hollow = ({ r = 10, lit, style }: { r?: number; lit?: boolean; style?: StyleProp<ViewStyle> }) => (
  <View pointerEvents="none" style={[StyleSheet.absoluteFill, { borderRadius: r, backgroundColor: 'rgba(20,11,24,0.78)', borderWidth: 1.2, borderTopColor: '#120A16', borderLeftColor: '#1A0F1C', borderRightColor: 'rgba(255,214,160,0.22)', borderBottomColor: 'rgba(255,214,160,0.34)' }, lit && { borderWidth: 2, borderTopColor: night.giltLight, borderLeftColor: night.gilt, borderRightColor: night.gilt, borderBottomColor: night.gilt, backgroundColor: '#3B2430' }, style]} />
);

/** What each cat sits against, picked so that its fur stands out. */
export const niche = ['#25707A', '#C98A3C', '#94405F', '#5A4596', '#3B7B5C'] as const;
const scales = Array.from({ length: 16 }, (_, i) => { const a = (i / 16) * Math.PI * 2; return [50 + Math.cos(a) * 43.5, 50 + Math.sin(a) * 43.5] as const; });
/** A cat looking out of a carved ring. Its ears come over the edge. */
export const Medal = memo(function Medal({ i, size, mood = 'awake', dull }: { i: number; size: number; mood?: Mood; dull?: boolean }) {
  const head = size * 0.8;
  return (
    <View style={{ width: size, height: size }}>
      <Svg width={size} height={size} viewBox="0 0 100 100">
        <Defs><Fall id="n-gilt" stops={gilt} /><Fall id="n-dull" stops={[[0, '#B8A7A0'], [0.5, '#7C6A74'], [1, '#43364C']]} /></Defs>
        <Circle cx={50} cy={52} r={48} fill={night.ink} opacity={0.75} />
        <Circle cx={50} cy={50} r={48} fill={`url(#${dull ? 'n-dull' : 'n-gilt'})`} />
        {scales.map(([x, y], n) => <Circle key={n} cx={x} cy={y} r={2.6} fill={dull ? '#4B3C55' : '#8C5A22'} />)}
        <Circle cx={50} cy={50} r={39} fill={night.ink} /><Circle cx={50} cy={50} r={37} fill={niche[i]} />
        <Path d="M13 50a37 37 0 0 1 74 0c-8-22-66-22-74 0Z" fill="#120A1E" opacity={0.3} />
        <Path d="M20 72a37 37 0 0 0 60 0c-14 9-46 9-60 0Z" fill="#fff" opacity={0.2} />
        {dull && <Circle cx={50} cy={50} r={37} fill="#171226" opacity={0.4} />}
      </Svg>
      <View style={{ position: 'absolute', left: (size - head) / 2, top: size * 0.86 - head * HEAD_RATIO, opacity: dull ? 0.85 : 1 }}><CatHead still coat={crew[i].coat} mood={mood} size={head} /></View>
    </View>
  );
});

/** Darkness laid over the hill, so that what lies on it can be read. */
export const Shade = memo(function Shade({ width, height, up }: { width: number; height: number; up?: boolean }) {
  const id = up ? 'n-shade-up' : 'n-shade';
  return (
    <Svg width={width} height={height} pointerEvents="none">
      <Defs><LinearGradient id={id} x1="0" y1={up ? '1' : '0'} x2="0" y2={up ? '0' : '1'}><Stop offset="0" stopColor={night.sky} stopOpacity={up ? 1 : 0.94} /><Stop offset="0.45" stopColor={night.sky} stopOpacity={up ? 0.72 : 0.62} /><Stop offset="1" stopColor={night.sky} stopOpacity="0" /></LinearGradient></Defs>
      <Rect width={width} height={height} fill={`url(#${id})`} />
    </Svg>
  );
});
/** The rock this side of the hill: the table is cut into it. Crystals grow where it meets the picture. */
/** How far down in its own box the rock begins, in the middle. */
export const LIP = 38;
export const Ledge = memo(function Ledge({ width: w, height: h }: { width: number; height: number }) {
  const top = LIP, m = w / 2, k = LIP - 26;
  const edge = `M0 ${6 + k}C${w * 0.05} ${8 + k} ${w * 0.08} ${top - 5} ${w * 0.17} ${top - 3}S${w * 0.36} ${top + 3} ${m} ${top}S${w * 0.72} ${top - 4} ${w * 0.84} ${top - 2}S${w * 0.95} ${9 + k} ${w} ${4 + k}`;
  const gem = (x: number, y: number, s: number, lean: number, a: string, b: string, c: string) => (
    <G transform={`translate(${x} ${y}) rotate(${lean}) scale(${s})`}><Path d="M0-26 7-16V4H-7V-16Z" fill={a} /><Path d="M0-26V4H-7V-16Z" fill={b} /><Path d="M0-26 7-16 0-13-7-16Z" fill={c} /></G>
  );
  return (
    <Svg width={w} height={h} pointerEvents="none" style={{ position: 'absolute', left: 0, top: 0 }}>
      <Defs><Fall id="n-rock" stops={[[0, '#453060'], [0.12, '#33234C'], [0.45, '#221833'], [1, night.sky]]} /><Fall id="n-edge" flat stops={[[0, '#C9A8FF'], [0.3, '#8D6BC0'], [0.6, '#B98A5A'], [1, '#FFC98A']]} /></Defs>
      {gem(12, 16 + k, 1, -14, '#5B3796', '#9468E0', '#E9D9FF')}{gem(27, 21 + k, 0.62, 12, '#5B3796', '#8457D2', '#D9C2FF')}{gem(w - 13, 15 + k, 0.9, 15, '#B0742C', '#F2A52E', '#FFE7A8')}{gem(w - 29, 21 + k, 0.6, -10, '#A9631F', '#E2922A', '#FFDC96')}
      <Path d={`${edge}V${h}H0Z`} fill="url(#n-rock)" />
      <Path d={edge} fill="none" stroke="url(#n-edge)" strokeWidth={2.4} strokeOpacity={0.9} />
      <Path d={edge} fill="none" stroke={night.ink} strokeWidth={5} strokeOpacity={0.35} transform="translate(0 5)" />
      {[0.12, 0.36, 0.64, 0.9].map((x, i) => <Path key={x} d={`M${w * x} ${44 + i * 9}q9 14 3 27t7 31M${w * x + 5} ${70 + i * 9}q12 3 17 14`} stroke={night.ink} strokeOpacity={0.4} strokeWidth={1.6} fill="none" />)}
    </Svg>
  );
});
const styles = StyleSheet.create({
  in: { position: 'absolute', left: 0, right: 0, top: 0, bottom: 0 },
  wood: { margin: 0, left: 3, right: 3, top: 3, bottom: 3 },
});
