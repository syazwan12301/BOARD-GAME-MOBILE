import { memo, useId, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { useAnimatedStyle, type SharedValue } from 'react-native-reanimated';
import Svg, { Circle, Defs, Ellipse, G, LinearGradient, Path, RadialGradient, Rect, Stop } from 'react-native-svg';
import { night } from '../night';
import { arch, brush, mountain, mouth, range, specks, teeth, type Half } from './rocks';

/** The four times of day, one for each round. */
export const times = [
  { name: 'Dawn', sky: ['#4B3F86', '#B56A9C', '#F6A79B', '#FFE0B5'], glow: '#FFD9B8', far: '#A2749F', near: '#6E4C86', lit: '#F0A9A4', cloud: '#FFD0C4', disc: '#FFF0D2', at: [-0.26, 0.6] },
  { name: 'Golden day', sky: ['#2D6E9E', '#67AEBB', '#F3D991', '#FFF0B8'], glow: '#FFF3BE', far: '#7FA6A4', near: '#4C6F80', lit: '#F9DE9A', cloud: '#FFF6D8', disc: '#FFFBE6', at: [0.2, 0.24] },
  { name: 'Dusk', sky: ['#1D1636', '#57306F', '#D25C74', '#FFB45C'], glow: '#FFC46B', far: '#8A4579', near: '#4B2A5F', lit: '#F08A6C', cloud: '#F48B78', disc: '#FFE3A0', at: [0.27, 0.62] },
  { name: 'Night', sky: ['#0E0B22', '#1D1A47', '#37397F', '#6272B4'], glow: '#8FA5E8', far: '#343370', near: '#231F4E', lit: '#7F8ED0', cloud: '#5660A6', disc: '#EEF1FF', at: [-0.22, 0.22] },
] as const;
export type Look = { w: number; h: number; ledge: number; u: number };

export const mix = (a: string, b: string, k: number) => `#${[1, 3, 5].map((i) => { const p = parseInt(a.slice(i, i + 2), 16), q = parseInt(b.slice(i, i + 2), 16); return Math.round(p + (q - p) * Math.min(1, Math.max(0, k))).toString(16).padStart(2, '0'); }).join('')}`;
/** Ids of gradients must differ between drawings on one web page. */
export const useIds = () => { const id = useId().replace(/[^a-zA-Z0-9]/g, ''); return (k: string) => `${k}${id}`; };
const ref = (id: string) => `url(#${id})`;
export function Halo({ id, c, o = 1 }: { id: string; c: string; o?: number }) {
  return <RadialGradient id={id} cx="50%" cy="50%" r="50%"><Stop offset={0} stopColor={c} stopOpacity={o} /><Stop offset={0.35} stopColor={c} stopOpacity={o * 0.5} /><Stop offset={0.7} stopColor={c} stopOpacity={o * 0.13} /><Stop offset={1} stopColor={c} stopOpacity={0} /></RadialGradient>;
}
const OVER = 44; // drawn past the screen's edge, so a drag never shows the end of a layer
function Plate({ w, h, ledge, u, children }: Look & { children: ReactNode }) {
  const W = w + OVER * 2, H = h + OVER * 2;
  return <Svg width={W} height={H} viewBox={`${-W / 2 / u} ${-(ledge + OVER) / u} ${W / u} ${H / u}`} style={{ position: 'absolute', left: -OVER, top: -OVER }}>{children}</Svg>;
}

const stars = specks(5, 46, -520, -120, 2.6), bright = specks(9, 12, -480, -170, 5), clouds = brush(3, 14, -330, -70, 260, 11), wisps = brush(8, 20, -250, -40, 190, 5);
export const Sky = memo(function Sky({ round, ...look }: Look & { round: number }) {
  const t = times[round], id = useIds(), { w, h, u, ledge } = look, dark = round === 2 ? 0.5 : round === 3 ? 1 : round === 0 ? 0.18 : 0;
  return (
    <Plate {...look}>
      <Defs>
        <LinearGradient id={id('s')} x1="0" y1="0" x2="0" y2="1">{t.sky.map((c, i) => <Stop key={c} offset={[0, 0.4, 0.74, 1][i]} stopColor={c} />)}</LinearGradient>
        <Halo id={id('g')} c={t.glow} o={0.95} />
      </Defs>
      <Rect x={-w / u} y={-ledge / u - 60} width={(w * 2) / u} height={ledge / u + 70} fill={ref(id('s'))} />
      <Rect x={-w / u} y={0} width={(w * 2) / u} height={(h - ledge) / u + 60} fill={t.near} />
      {dark > 0 && <G opacity={dark}><Path d={stars} fill="#FFFFFF" opacity={0.65} /><Path d={bright} fill="#FFF3CF" /></G>}
      <Ellipse cx={0} cy={-70} rx={Math.max(300, (w / u) * 0.62)} ry={230} fill={ref(id('g'))} opacity={0.8} />
      <Path d={clouds} fill={t.cloud} opacity={0.32} /><Path d={wisps} fill={t.glow} opacity={0.4} />
    </Plate>
  );
});
/** Sun or moon, painted around 0,0. `size` is the disc. */
export const Orb = memo(function Orb({ round, size }: { round: number; size: number }) {
  const t = times[round], id = useIds(), W = size * 5;
  return (
    <Svg width={W} height={W} viewBox="-100 -100 200 200" style={{ position: 'absolute', left: -W / 2, top: -W / 2 }}>
      <Defs><Halo id={id('o')} c={t.glow} /></Defs>
      <Circle r={100} fill={ref(id('o'))} />
      <Circle r={20} fill={t.disc} />
      {round === 3 && <><Path d="M-6 -11a5 5 0 1 0 9 3 5 5 0 0 0-9-3ZM5 5a4 4 0 1 0 7 1 4 4 0 0 0-7-1ZM-12 5a3 3 0 1 0 5 1 3 3 0 0 0-5-1Z" fill="#C7CFF2" /><Path d="M0 -20A20 20 0 1 1 0 20A25 25 0 0 0 0 -20Z" fill="#A9B4E4" opacity={0.45} /></>}
    </Svg>
  );
});

const back = range(12, 190, 150), front = range(27, 120, 104);
export const Far = memo(function Far({ round, near, ...look }: Look & { round: number; near?: boolean }) {
  const t = times[round], id = useIds(), r = near ? front : back, c = near ? t.near : t.far;
  return (
    <Plate {...look}>
      <Defs><LinearGradient id={id('f')} gradientUnits="userSpaceOnUse" x1={0} y1={near ? -120 : -190} x2={0} y2={near ? 90 : 20}><Stop offset={0} stopColor={c} /><Stop offset={0.7} stopColor={mix(c, t.glow, 0.5)} /><Stop offset={1} stopColor={mix(c, night.aubergine, 0.35)} /></LinearGradient></Defs>
      <Path d={r.body} fill={ref(id('f'))} /><Path d={r.lit} fill={t.lit} opacity={near ? 0.4 : 0.3} />
    </Plate>
  );
});

export const holes = [
  { cx: -112, base: -84, w: 64, h: 58, c: '#E0455E', l: '#FF9C8E', d: '#4A1230' }, { cx: 0, base: 4, w: 178, h: 172, c: '#F2A52E', l: '#FFE59A', d: '#5A2417' }, { cx: 114, base: -98, w: 64, h: 60, c: '#9468E0', l: '#D9BCFF', d: '#251350' },
] as const;
const rims = holes.map((c, i) => arch(c.cx, c.base, c.w, c.h, i === 1 ? 14 : 9, i === 1 ? 19 : 11, 60 + i)), fangs = holes.map((c, i) => teeth(c.cx, c.base, c.w, c.h, 70 + i));
const haze = brush(33, 16, -74, 4, 210, 9);
const steps = [[4, 58, 7], [12, 74, 8], [21, 94, 10], [32, 118, 14]];

/** One half of the mountain, with its caves. Both halves drawn on top of each other make the whole. */
export const Hill = memo(function Hill({ side, round, ...look }: Look & { side: 0 | 1; round: number }) {
  const t = times[round], id = useIds(), half: Half = mountain[side], s = side ? 1 : -1, z = side ? 0 : 2, small = side ? 2 : 0;
  const warm = mix('#B98BB0', t.lit, 0.62), cool = mix('#3A2754', t.near, 0.45), tone = (deep: number) => ({ lit: mix(mix(warm, t.glow, 0.34), '#A06A93', deep), shade: mix(mix(cool, t.far, 0.45), '#2D1D45', deep) });
  const cave = (i: number) => {
    const c = holes[i], own = i === 1 ? (d: number) => (side ? d >= 7 : d < 7) : () => true;
    const cut = i === 1 ? `M${z} ${c.base}V${c.base - c.h}H0A${c.w / 2} ${c.h} 0 0 ${side} ${(s * c.w) / 2} ${c.base}Z` : mouth(c.cx, c.base, c.w, c.h);
    return (
      <G>
        {(i !== 1 || !side) && <Ellipse cx={c.cx} cy={c.base - c.h * 0.42} rx={c.w * 1.25} ry={c.h * 1.2} fill={ref(id(`h${i}`))} opacity={0.75} />}
        <Path d={cut} fill={ref(id(`m${i}`))} />
        {i !== 1 && <Path d={fangs[i]} fill={c.d} opacity={0.9} />}
        {i !== 1 && <><Path d={`M${c.cx - 48} ${c.base - 2}L${c.cx + 50} ${c.base - 3}L${c.cx + 38} ${c.base + 13}L${c.cx + 8} ${c.base + 19}L${c.cx - 34} ${c.base + 12}Z`} fill={mix(c.d, '#38234F', 0.4)} /><Path d={`M${c.cx - 48} ${c.base - 2}L${c.cx + 50} ${c.base - 3}L${c.cx + 43} ${c.base + 4}L${c.cx - 41} ${c.base + 5}Z`} fill={c.l} opacity={0.85} /></>}
        {rims[i].map((x, q) => own(q) && <Path key={q} d={x.d} fill={mix(mix('#38234F', c.c, 0.22), mix(t.lit, c.l, 0.45), x.light)} stroke="#1C1424" strokeOpacity={0.55} strokeWidth={1.2} strokeLinejoin="round" />)}
        {i === 1 && side === 1 && <G transform={`translate(0 ${c.base - c.h - 9})`}><Path d="M-16 -17L16 -17L11 17L0 23L-11 17Z" fill="#1C1424" /><Path d="M-14 -15H0V20.5L-9.500 15.500Z" fill="#FFDF98" /><Path d="M0 -15H14L9.500 15.500L0 20.500Z" fill="#B9742B" /><Path d="M0 -10L7 -3L0 11L-7 -3Z" fill="#1C1424" /><Path d="M0 -8L5 -2.500L0 8.500L-5 -2.500Z" fill="#E0455E" /><Path d="M0 -8L5 -2.500H-5Z" fill="#FFB0A6" /></G>}
      </G>
    );
  };
  return (
    <Plate {...look}>
      <Defs>
        {holes.map((c, i) => <Halo key={c.c} id={id(`h${i}`)} c={c.c} o={0.9} />)}
        {holes.map((c, i) => <RadialGradient key={c.d} id={id(`m${i}`)} gradientUnits="userSpaceOnUse" cx={c.cx} cy={c.base - c.h * 0.2} rx={c.w * 0.62} ry={c.h * 0.98} fx={c.cx} fy={c.base - c.h * 0.2}><Stop offset={0} stopColor={c.l} /><Stop offset={0.35} stopColor={c.c} /><Stop offset={0.72} stopColor={mix(c.c, c.d, 0.75)} /><Stop offset={1} stopColor={c.d} /></RadialGradient>)}
        <LinearGradient id={id('floor')} gradientUnits="userSpaceOnUse" x1={0} y1={0} x2={s * 260} y2={40}><Stop offset={0} stopColor="#F6B75A" /><Stop offset={0.4} stopColor="#8C4A63" /><Stop offset={1} stopColor="#34204C" /></LinearGradient>
      </Defs>
      {half.rocks.map((r, i) => {
        const c = tone(r.deep), later = r.deep >= 0.6;
        return <G key={i}>{later && half.rocks[i - 1]?.deep < 0.6 && cave(small)}{r.lit !== '' && <Path d={r.lit} fill={c.lit} />}{r.shade !== '' && <Path d={r.shade} fill={c.shade} />}{r.fold !== '' && <Path d={r.fold} fill={mix(c.shade, '#1B1230', 0.42)} />}{r.cap !== '' && <Path d={r.cap} fill={mix(c.lit, '#FFF0CC', 0.5)} />}{r.grain !== '' && <Path d={r.grain} fill={c.shade} opacity={0.34} />}{r.worn !== '' && <Path d={r.worn} fill={mix(c.shade, t.lit, 0.4)} opacity={0.6} />}</G>;
      })}
      {!side && <Path d={haze} fill={t.glow} opacity={0.22} />}
      {cave(1)}
      <Path d={`M${z} 0L${s * 96} 0L${s * 190} -6L${s * 340} 6L${s * 700} -4L${s * 700} 900L${z} 900Z`} fill={ref(id('floor'))} />
      <Path d={`M0 0L${s * 96} 0L${s * 190} -6L${s * 340} 6L${s * 700} -4L${s * 700} 4L${s * 340} 13L${s * 180} 3L${s * 90} 8L${z} 8V0Z`} fill={side ? '#B96A78' : '#FFD08A'} opacity={0.75} />
      {steps.map(([y, w, h], i) => <G key={y}><Path d={`M${z} ${y}H${s * (w / 2)}L${s * (w / 2 + 5)} ${y + h}H${z}Z`} fill={mix('#E8A55A', '#5D3557', i / 4 + (side ? 0.18 : 0))} /><Path d={`M${z} ${y}H${s * (w / 2)}v2.5H${z}Z`} fill="#FFE2A2" opacity={0.8 - i * 0.12} /></G>)}
    </Plate>
  );
});

function Prism({ x, y, h, lean, c, l, d }: { x: number; y: number; h: number; lean: number; c: string; l: string; d: string }) {
  const w = h * 0.2, X = x + lean * h, Y = y - h;
  return <G><Path d={`M${x - w} ${y}L${X - w * 0.9} ${Y + h * 0.24}L${X} ${Y}L${X + w * 0.1} ${Y + h * 0.3}L${x} ${y}Z`} fill={l} /><Path d={`M${x} ${y}L${X + w * 0.1} ${Y + h * 0.3}L${X} ${Y}L${X + w} ${Y + h * 0.3}L${x + w} ${y}Z`} fill={d} /><Path d={`M${x - w * 0.55} ${y}L${X - w * 0.45} ${Y + h * 0.27}L${X - w * 0.2} ${Y + h * 0.3}L${x - w * 0.25} ${y}Z`} fill={c} /></G>;
}
/** Dark rocks and crystals in front, framing the view and carrying the controls. */
export const Front = memo(function Front({ side, ...look }: Look & { side: 0 | 1 }) {
  const id = useIds(), s = side ? 1 : -1, z = side ? 0 : 2, e = look.w / 2 / look.u, c = side ? { c: '#9468E0', l: '#D9BCFF', d: '#4B2C91' } : { c: '#E0455E', l: '#FFB0A6', d: '#7D1B3E' };
  return (
    <Plate {...look}>
      <Defs>
        <LinearGradient id={id('r')} gradientUnits="userSpaceOnUse" x1={0} y1={20} x2={0} y2={130}><Stop offset={0} stopColor="#3A2852" /><Stop offset={1} stopColor="#1B142B" /></LinearGradient><Halo id={id('k')} c={c.c} o={0.75} />
      </Defs>
      <Path d={`M${z} 44L${s * 40} 42L${s * 74} 34L${s * 112} 40L${s * (e - 58)} 30L${s * (e - 30)} -6L${s * (e - 12)} -20L${s * (e + 60)} -62L${s * (e + 60)} 1200L${z} 1200Z`} fill={ref(id('r'))} />
      <Path d={`M${z} 44L${s * 40} 42L${s * 74} 34L${s * 112} 40L${s * (e - 58)} 30L${s * (e - 30)} -6L${s * (e - 12)} -20L${s * (e + 60)} -62L${s * (e + 60)} -50L${s * (e - 9)} -9L${s * (e - 25)} 5L${s * (e - 52)} 40L${s * 114} 46L${s * 76} 40L${s * 42} 47L${z} 49Z`} fill={side ? '#7A5598' : '#D98A78'} opacity={0.8} />
      <Path d={`M${s * (e - 58)} 30L${s * (e - 48)} 74L${s * (e - 74)} 130L${s * 112} 40ZM${s * (e - 12)} -20L${s * (e - 22)} 60L${s * (e + 4)} 140L${s * (e + 60)} 60L${s * (e + 60)} -50Z`} fill="#4B3568" opacity={0.55} />
      <Ellipse cx={s * (e - 30)} cy={6} rx={74} ry={66} fill={ref(id('k'))} />
      <G><Prism x={s * (e - 16)} y={8} h={58} lean={s * -0.08} {...c} /><Prism x={s * (e - 36)} y={24} h={40} lean={s * -0.32} {...c} /><Prism x={s * (e - 2)} y={8} h={34} lean={s * 0.2} {...c} /><Prism x={s * (e - 54)} y={38} h={20} lean={s * -0.4} {...c} /></G>
    </Plate>
  );
});

/** A layer that follows the finger, more the nearer it is. */
export function Deep({ by, x, y, children }: { by: number; x?: SharedValue<number>; y?: SharedValue<number>; children: ReactNode }) {
  const moved = useAnimatedStyle(() => ({ transform: [{ translateX: (x?.get() ?? 0) * by }, { translateY: (y?.get() ?? 0) * by * 0.6 }] }));
  return <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, moved]}>{children}</Animated.View>;
}
export const Full = ({ children }: { children: ReactNode }) => <View pointerEvents="none" style={StyleSheet.absoluteFill}>{children}</View>;
