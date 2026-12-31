import { useEffect, type ReactNode } from 'react';
import { Image, StyleSheet, View, type ViewStyle } from 'react-native';
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withTiming } from 'react-native-reanimated';
import Svg, { Defs, Path, RadialGradient, Stop } from 'react-native-svg';
import { CatHead } from '../../../../components/cat/CatHead';
import { Txt } from '../../../../components/Txt';
import { font } from '../../../../theme';
import { dragons } from '../../cards';
import { bits, type Bit } from '../../describe';
import type { IconName } from '../../icons';
import { art } from '../art';
import { Card } from '../Cards';
import { Bits } from '../Icon';
import { night } from '../night';
import { Jewel, Sign } from './parts';
import { arch, mouth } from './rocks';
import { holes, mix, Orb, useIds } from './Scenery';
import { Act, Clock, clockwork, part, useClock } from './Show';

/** Every demonstration is laid out on a stage of this size and scaled to fit. */
export const STAGE = { w: 340, h: 236 };
const LONG = 2800;
/** Runs the demonstration once whenever `run` changes and the page is in view. */
export function Theatre({ on, run, scale, children }: { on: boolean; run: number; scale: number; children: ReactNode }) {
  const t = useSharedValue(0), still = useReducedMotion();
  useEffect(() => { t.set(0); if (on) t.set(withTiming(LONG, clockwork(LONG))); }, [on, run, t]);
  return <Clock.Provider value={{ t, still }}><View style={{ width: STAGE.w, height: STAGE.h, transform: [{ scale }] }}>{children}</View></Clock.Provider>;
}

const At = ({ x, y, w, h, style, children }: { x: number; y: number; w?: number; h?: number; style?: ViewStyle; children: ReactNode }) => <View style={[{ position: 'absolute', left: x, top: y, width: w, height: h }, style]}>{children}</View>;
/** Goes from place to place: [when it leaves, how far it goes across, down]. Starts at 0, 0. */
function Go({ stops, ms = 340, hop = 0, children }: { stops: [number, number, number][]; ms?: number; hop?: number; children: ReactNode }) {
  const { t, still } = useClock();
  const moved = useAnimatedStyle(() => {
    let x = 0, y = 0;
    for (const [at, X, Y] of stops) { const p = still ? 1 : part(t.get(), at, ms, true); x += (X - x) * p; y += (Y - y) * p - (p > 0 && p < 1 ? hop * 4 * p * (1 - p) : 0); }
    return { transform: [{ translateX: x }, { translateY: y }] };
  });
  return <Animated.View style={moved}>{children}</Animated.View>;
}
const T = ({ size = 18, c = night.parch, bold, children }: { size?: number; c?: string; bold?: boolean; children: ReactNode }) => <Txt maxFontSizeMultiplier={1} numberOfLines={1} c={c} style={{ fontFamily: bold ? font.bold : font.display, fontSize: size, lineHeight: size * 1.3 }}>{children}</Txt>;
const Pill = ({ show, size = 22 }: { show: Bit[]; size?: number }) => <View style={styles.pill}><Bits bits={show} size={size} /></View>;
const I = (icon: IconName): Bit => ({ icon });
/** A stone bar with a sign and a word, and room for something at its end. */
function Bar({ y, icon, title, w = 316, x = 12, h = 42, children }: { y: number; icon: IconName; title: string; w?: number; x?: number; h?: number; children?: ReactNode }) {
  return <At x={x} y={y} w={w} h={h} style={styles.bar}><Sign of={icon} size={h - 8} /><View style={{ flex: 1 }}><T size={18}>{title}</T></View>{children}</At>;
}
/** Light that comes on behind something. */
const Lit = ({ at, end, x, y, w, h, r = 12 }: { at: number; end?: number; x: number; y: number; w: number; h: number; r?: number }) => <Act at={at} end={end} style={{ position: 'absolute', left: x - 3, top: y - 3, width: w + 6, height: h + 6, borderRadius: r + 3, borderWidth: 3, borderColor: night.gilt }} />;

/** A cave mouth of the hill, 100 by 96, in one of the three colours. */
function Mouth({ of, size = 100, dark }: { of: 0 | 1 | 2; size?: number; dark?: boolean }) {
  const c = holes[of], id = useIds();
  return (
    <Svg width={size} height={size * 0.96} viewBox="-50 -92 100 96">
      <Defs><RadialGradient id={id('m')} cx="50%" cy="85%" r="85%"><Stop offset={0} stopColor={dark ? mix(c.c, c.d, 0.75) : c.l} /><Stop offset={0.5} stopColor={dark ? c.d : c.c} /><Stop offset={1} stopColor={c.d} /></RadialGradient></Defs>
      <Path d={mouth(0, 2, 74, 76)} fill={`url(#${id('m')})`} />
      {arch(0, 2, 74, 76, 9, 11, 80 + of).map((s, i) => <Path key={i} d={s.d} fill={mix('#4A3564', mix(c.l, '#FFE7C0', 0.4), s.light)} stroke={night.ink} strokeWidth={1.4} strokeLinejoin="round" />)}
    </Svg>
  );
}
const Beast = ({ id, size }: { id: number; size: number }) => <Image source={art[id]} style={{ width: size, height: size }} />;

const find = (ok: (d: (typeof dragons)[number]) => boolean) => dragons.find(ok)!;
const guest = find((d) => d.size === 'large' && d.when === 'walk' && d.points > 2), baby = find((d) => d.size === 'hatchling' && d.food === 3), owl = find((d) => d.when === 'round' && d.size === 'medium');
const lodgers = [35, 136, 45], costs: Bit[][] = [[], ['0'], [I('egg')], [I('egg'), I('egg')]], stops: IconName[] = ['any', 'guild', 'any', 'egg', 'store'];
const trail: IconName[] = ['egg', 'meat', 'dragon', 'cave', 'crystal', 'guild'], times = [0, 1, 2, 3];

/** One short demonstration for each page of the rules, with what it shows in words. */
export const demos: { label: string; Play: () => ReactNode }[] = [
  { label: 'A hill with three caves full of dragons', Play: () => (
    <>
      {([0, 1, 2] as const).map((c) => (
        <View key={c}>
          <At x={2 + c * 112} y={34}><Mouth of={c} size={112} dark /></At>
          <Act at={200 + c * 380} ms={300} style={{ position: 'absolute', left: 2 + c * 112, top: 34 }}><Mouth of={c} size={112} /></Act>
          <Act at={330 + c * 380} ms={400} y={26} s={0.86} style={{ position: 'absolute', left: 13 + c * 112, top: 52 }}><Beast id={lodgers[c]} size={90} /></Act>
        </View>
      ))}
      {times.map((r) => <Act key={r} at={1500 + r * 180} s={0.7} style={{ position: 'absolute', left: 74 + r * 64, top: 190 }}><Orb round={r} size={26} /></Act>)}
    </>
  ) },
  { label: 'Excavate, entice or explore: 1 coin each', Play: () => (
    <>
      {([['cave', 'Excavate'], ['dragon', 'Entice'], ['walk', 'Explore']] as const).map(([icon, title], i) => <Bar key={title} y={6 + i * 50} icon={icon} title={title}><View style={styles.slot} /></Bar>)}
      <Lit at={760} x={12} y={6} w={316} h={42} />
      <Act at={150} ms={240} style={{ position: 'absolute', left: 285, top: 168 }}><Go stops={[[420, 0, -159]]} ms={420}><Sign of="coin" size={36} /></Go></Act>
      <At x={12} y={174} style={styles.line}><Act at={1450} x={-16}><T size={18} c={night.giltLight}>New round</T></Act></At>
      {Array.from({ length: 7 }, (_, i) => <Act key={i} at={1600 + i * 90} y={-22} style={{ position: 'absolute', left: 122 + i * 29, top: 168 }}><Sign of={i < 6 ? 'coin' : 'egg'} size={34} /></Act>)}
    </>
  ) },
  { label: 'Two cave cards. The second space is free, the third costs 1 egg and the fourth 2 eggs', Play: () => (
    <>
      {costs.map((c, i) => (
        <View key={i}>
          <At x={6 + i * 84} y={46} w={76} h={108} style={styles.pit}><T size={26} c="#8D76AB">{i + 1}</T></At>
          {i > 0 && <At x={6 + i * 84} y={164} w={76} style={{ alignItems: 'center' }}><Pill show={c} /></At>}
        </View>
      ))}
      <At x={6} y={46}><Card of="cave" id={0} width={76} /></At>
      {[1, 2, 3].map((i) => <Act key={i} at={-200 + i * 620} ms={420} y={-70} s={1.12} r={-8} style={{ position: 'absolute', left: 6 + i * 84, top: 46 }}><Card of="cave" id={i + 2} width={76} /></Act>)}
      <Act at={2150} y={12} style={{ position: 'absolute', left: 128, top: 2 }}><Pill show={['3', I('any'), '/', I('dragon'), '/', I('cave'), '→', I('coin')]} /></Act>
    </>
  ) },
  { label: 'A dragon card: its cost on the left, its points on the right, its caves and its ability below', Play: () => (
    <>
      <At x={4} y={16}><Card of="dragon" id={guest.id} width={142} /></At>
      <Lit at={250} end={2300} x={4} y={16} w={32} h={112} r={6} />
      <At x={180} y={28}><Mouth of={guest.homes[0] as 0 | 1 | 2} size={150} /></At>
      <Act at={900} ms={200} style={{ position: 'absolute', left: 14, top: 28 }}><Go stops={[[1000, 178, 14]]} ms={560} hop={26}><Beast id={guest.id} size={124} /></Go></Act>
      <Lit at={620} end={2300} x={6} y={156} w={44} h={24} r={6} />
      <Act at={1800} y={12} style={{ position: 'absolute', left: 200, top: 194 }}><Pill show={[I('any'), I('any'), '→', I('any')]} /></Act>
    </>
  ) },
  { label: 'The stops on a path: a gift, the guild, the gift again, an egg, and the far end', Play: () => (
    <>
      <At x={10} y={120} w={320} h={52} style={{ borderRadius: 26, backgroundColor: mix(night.ruby, night.sky, 0.42), borderWidth: 2.5, borderColor: night.ink }}>{null}</At>
      {stops.map((n, i) => (
        <View key={i}>
          <At x={18 + i * 66} y={126}><Sign of={n} size={40} /></At>
          <Act at={420 + i * 420} y={22} s={0.8} style={{ position: 'absolute', left: 22 + i * 66, top: 26 }}><Sign of={n} size={32} /></Act>
        </View>
      ))}
      <At x={8} y={64}><Go stops={[1, 2, 3, 4].map((i): [number, number, number] => [i * 420, i * 66, 0])} ms={300} hop={10}><CatHead still coat="belang" mood="awake" size={60} /></Go></At>
      {([['1st', []], ['2nd', [I('egg')]], ['3rd', [I('egg'), I('egg')]]] as [string, Bit[]][]).map(([n, more], i) => <Act key={n} at={2050 + i * 140} y={10} style={{ position: 'absolute', left: [10, 96, 206][i], top: 190, flexDirection: 'row', alignItems: 'center', gap: 5 }}><T size={15}>{n}</T><Pill show={[I('coin'), ...more]} size={20} /></Act>)}
    </>
  ) },
  { label: 'Four signs: when played, when explored, end of round, end of game', Play: () => (
    <>
      <At x={2} y={24}><Card of="dragon" id={owl.id} width={126} /></At>
      <Lit at={150} end={2500} x={2} y={171} w={126} h={32} r={5} />
      {([['play', 'When played'], ['walk', 'When explored'], ['round', 'End of round'], ['end', 'End of game']] as const).map(([icon, title], i) => <Act key={icon} at={420 + i * 380} x={26} style={FILL}><Bar x={140} w={198} y={14 + i * 53} h={46} icon={icon} title={title} /></Act>)}
    </>
  ) },
  { label: 'A hatchling card', Play: () => (
    <>
      <At x={2} y={20}><Card of="dragon" id={baby.id} width={136} /></At>
      <At x={158} y={18}><Beast id={baby.id} size={126} /></At>
      {[0, 1, 2].map((i) => (
        <View key={i}>
          <At x={160 + i * 44} y={150} style={styles.pip}>{null}</At>
          <Act at={250 + i * 680} ms={200} end={820 + i * 680} style={{ position: 'absolute', left: 296, top: 84 }}><Go stops={[[330 + i * 680, -62, -8]]} ms={360} hop={22}><Sign of="milk" size={38} /></Go></Act>
          <Act at={700 + i * 680} s={0.7} style={{ position: 'absolute', left: 160 + i * 44, top: 150 }}><Sign of="milk" size={36} /></Act>
        </View>
      ))}
      <Act at={780} y={12} style={{ position: 'absolute', left: 160, top: 196 }}><Pill show={baby.bite!.flatMap(bits)} /></Act>
      <Act at={2160} y={12} s={0.85} style={{ position: 'absolute', left: 226, top: 196 }}><Pill show={['+', ...baby.grown!.flatMap(bits)]} /></Act>
    </>
  ) },
  { label: 'The guild path, and the squares for your markers', Play: () => (
    <>
      <At x={6} y={56} w={328} h={50} style={{ borderRadius: 25, backgroundColor: '#35506B', borderWidth: 2.5, borderColor: night.ink }}>{null}</At>
      {trail.map((n, i) => <At key={n} x={13 + i * 54} y={61} style={n === 'guild' ? { borderRadius: 22, borderWidth: 3, borderColor: '#C9803F', margin: -3 } : undefined}><Sign of={n} size={40} /></At>)}
      <At x={176} y={4}><Go stops={[[350, 54, 0], [850, 108, 0]]} ms={380} hop={9}><Jewelled /></Go></At>
      {([['play', 'A gift, once'], ['end', 'Points at the end'], ['point', '6, 3 or 1']] as const).map(([icon, title], i) => <Bar key={icon} x={52} w={282} y={118 + i * 40} h={36} icon={icon} title={title} />)}
      <Act at={1500} ms={420} x={236} y={-70} style={{ position: 'absolute', left: 8, top: 152 }}><Jewelled /></Act>
    </>
  ) },
  { label: 'What gives points', Play: () => (
    <>
      {([['dragon', 'Dragons', [I('point')]], ['egg', 'Each egg', ['1', I('point')]], ['store', 'Each cached or tucked', ['1', I('point')]], ['coin', 'Each coin left', ['1', I('point')]]] as [IconName, string, Bit[]][]).map(([icon, title, worth], i) => (
        <View key={icon}>
          <Bar y={14 + i * 53} h={46} icon={icon} title={title} />
          <Act at={300 + i * 480} x={-30} s={0.8} style={{ position: 'absolute', right: 20, top: 23 + i * 53 }}><Pill show={worth} /></Act>
        </View>
      ))}
    </>
  ) },
];
/** A guild marker. */
const Jewelled = () => <Svg width={40} height={46} viewBox="-20 -23 40 46"><Path d="M0 22L-8 12H8Z" fill={night.gilt} stroke={night.ink} strokeWidth={2} strokeLinejoin="round" /><Jewel k={1.45} c={night.teal} /></Svg>;
const FILL = StyleSheet.absoluteFill;
const styles = StyleSheet.create({
  pill: { backgroundColor: night.parch, borderRadius: 14, borderWidth: 2, borderColor: night.gilt, paddingHorizontal: 9, height: 32, justifyContent: 'center', alignSelf: 'flex-start' },
  bar: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 5, borderRadius: 12, backgroundColor: '#46325F', borderWidth: 1.5, borderColor: '#7D659B', borderBottomWidth: 4, borderBottomColor: '#1F1530' },
  slot: { width: 30, height: 30, borderRadius: 15, backgroundColor: '#241838', borderWidth: 1.5, borderColor: '#7D659B', marginRight: 6 },
  line: { height: 24 },
  pit: { borderRadius: 9, backgroundColor: '#22172F', borderWidth: 2, borderColor: '#5E4780', alignItems: 'center', justifyContent: 'center' },
  pip: { width: 36, height: 36, borderRadius: 18, borderWidth: 2, borderColor: '#7D659B', backgroundColor: '#241838' },
});
