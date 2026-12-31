import { StatusBar } from 'expo-status-bar';
import type { ReactNode } from 'react';
import { Image, StyleSheet, useWindowDimensions, View } from 'react-native';
import Animated, { useAnimatedStyle } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Defs, LinearGradient, Path, RadialGradient, Stop } from 'react-native-svg';
import { Txt } from '../../../components/Txt';
import { font } from '../../../theme';
import { coats, dragons, GOAL_POINTS, goals, kinds } from '../cards';
import { traitName, upper } from '../describe';
import { ROUNDS } from '../engine';
import { crew, NAGA_NAME } from '../look';
import type { Hill as Game } from '../types';
import { art } from './art';
import { Host, Motes, OrbAt } from './cinema/KeyArt';
import { Gilt, Jewel, Medal, Plaque, Sign, Strip } from './cinema/parts';
import { plan } from './cinema/plan';
import { Far, Front, Full, Halo, Hill, mix, Orb, Sky, times, useIds } from './cinema/Scenery';
import { Act, part, Show, useClock } from './cinema/Show';
import { Title } from './cinema/Title';
import { night, pace } from './night';

/** Full-screen set pieces, laid over the table. Each calls `onDone` when it is over or when it is tapped away. */
export type IntroProps = { hill: Game; name: (i: number) => string; onDone: () => void };
export type RoundProps = { hill: Game; round: number; points: number[] | null; name: (i: number) => string; onDone: () => void };
export type DragonProps = { id: number; who: string; onDone: () => void };

const FILL = StyleSheet.absoluteFill;
const names = (l: string[]) => (l.length > 1 ? `${l.slice(0, -1).join(', ')} and ${l.at(-1)}` : l[0]);
const gem = (h: Game, i: number) => (h.keepers[i].seat === 'person' ? night.teal : night.violet);

/** Slides away while the mountain opens; with Reduce Motion it fades. */
function Part({ at, ms, x = 0, y = 0, fade, children }: { at: number; ms: number; x?: number; y?: number; fade?: boolean; children: ReactNode }) {
  const { t, still } = useClock();
  const moved = useAnimatedStyle(() => { const p = part(t.get(), at, ms, true); return still ? { opacity: 1 - p } : { opacity: fade ? 1 - p : 1, transform: [{ translateX: x * p }, { translateY: y * p }] }; });
  return <Animated.View pointerEvents="none" style={[FILL, moved]}>{children}</Animated.View>;
}

const OPEN = 1780, GATE = 720;
/** The mountain of the start screen, now with the players at its foot. Then it opens onto the table. */
export function Intro({ hill, name, onDone }: IntroProps) {
  const { width: w, height: h } = useWindowDimensions(), inset = useSafeAreaInsets(), at = plan(w, h, inset.top, inset.bottom);
  const goal = goals[hill.goals[0]], who = hill.keepers.map((_, i) => name(i)), size = Math.min(at.medal * 1.08, (at.dock - 8 * who.length) / who.length), away = w * 0.62 + 60;
  return (
    <Show ms={OPEN + GATE} onDone={onDone} label={`${NAGA_NAME}. At the table: ${names(who)}. The goal of the first round: ${goal.name}.`}>
      <StatusBar style="light" />
      <Part at={OPEN} ms={GATE * 0.8} fade><Sky round={2} {...at.look} /><OrbAt round={2} look={at.look} /><Far round={2} {...at.look} /><Far near round={2} {...at.look} /></Part>
      <Light look={at.look} />
      <Part at={OPEN} ms={GATE} x={-away}><Hill side={0} round={2} {...at.look} /></Part>
      <Part at={OPEN} ms={GATE} x={away}><Hill side={1} round={2} {...at.look} /></Part>
      <Part at={OPEN - 90} ms={300} fade y={-12}><Host look={at.look} size={at.beast} /><Motes look={at.look} /></Part>
      <Part at={OPEN} ms={GATE} x={-away} y={h * 0.1}><Front side={0} {...at.look} /></Part>
      <Part at={OPEN} ms={GATE} x={away} y={h * 0.1}><Front side={1} {...at.look} /></Part>
      <Part at={OPEN - 40} ms={340} fade y={-24}><View style={{ position: 'absolute', top: at.titleY, alignSelf: 'center' }}><Title width={at.titleW} /></View></Part>
      <Part at={OPEN - 120} ms={260} fade y={20}>
        <View style={{ position: 'absolute', top: at.ledge + 20, bottom: inset.bottom + 20, alignSelf: 'center', alignItems: 'center', justifyContent: 'center', gap: at.small ? 16 : 28 }}>
          <View style={styles.row}>
            {who.map((n, i) => (
              <Act key={i} at={160 + i * 70} ms={380} y={34} s={0.92} style={{ alignItems: 'center', marginHorizontal: 4 }}>
                <Medal coat={crew[i].coat} mood="happy" size={size} gem={gem(hill, i)} />
                <Txt maxFontSizeMultiplier={1} numberOfLines={1} c={n === 'You' ? night.giltLight : night.parch} style={{ fontFamily: font.display, fontSize: 18, lineHeight: 24, marginTop: 2 }}>{n}</Txt>
              </Act>
            ))}
          </View>
          <Act at={560} ms={360} y={22}><Goal title="First goal" of={hill.goals[0]} round={0} width={at.dock} /></Act>
        </View>
      </Part>
    </Show>
  );
}
/** The light that breaks through as the gate opens. */
function Light({ look }: { look: ReturnType<typeof plan>['look'] }) {
  const { t, still } = useClock(), id = useIds();
  const lit = useAnimatedStyle(() => { const now = t.get(), o = part(now, OPEN - 260, 300) * (1 - part(now, OPEN + GATE * 0.45, GATE * 0.55, true)); return still ? { opacity: 0 } : { opacity: o }; });
  return <Animated.View style={[FILL, lit]}><Svg width={look.w} height={look.h} viewBox="0 0 100 100" preserveAspectRatio="none"><Defs><LinearGradient id={id('v')} x1="0" y1="0" x2="1" y2="0"><Stop offset={0} stopColor="#FFE7A8" stopOpacity={0} /><Stop offset={0.42} stopColor="#FFE7A8" stopOpacity={0.7} /><Stop offset={0.5} stopColor="#FFFFFF" /><Stop offset={0.58} stopColor="#FFE7A8" stopOpacity={0.7} /><Stop offset={1} stopColor="#FFE7A8" stopOpacity={0} /></LinearGradient></Defs><Path d="M0 0H100V100H0Z" fill={`url(#${id('v')})`} /></Svg></Animated.View>;
}
function Goal({ title, of, round, width }: { title: string; of: number; round: number; width: number }) {
  const g = goals[of], big = width > 560, w = Math.min(width, big ? 560 : 420), pays = GOAL_POINTS[round].filter(Boolean);
  return (
    <Plaque width={w} height={big ? 124 : 92}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 20 }}>
        <Sign of={g.of} size={big ? 78 : 54} />
        <View style={{ flex: 1 }}>
          <Txt maxFontSizeMultiplier={1} c={night.gilt} style={{ fontFamily: font.bold, fontSize: big ? 18 : 14, lineHeight: big ? 24 : 18 }}>{title}: {pays.slice(0, -1).join(', ')} and {pays.at(-1)} points</Txt>
          <Txt maxFontSizeMultiplier={1} numberOfLines={2} adjustsFontSizeToFit c={night.parch} style={{ fontFamily: font.display, fontSize: big ? 27 : 19, lineHeight: big ? 33 : 23 }}>{g.name}</Txt>
        </View>
      </View>
    </Plaque>
  );
}

const HALF = 1650, BEAT = 1750;
const spots = [[0.24, 0.47], [0.5, 0.13], [0.79, 0.45], [0.3, 0.12]]; // the sun or the moon, as parts of the screen
/** Between rounds: the goal just scored, then the round that begins. */
export function RoundTurn({ hill, round, points, name, onDone }: RoundProps) {
  const { width: w, height: h } = useWindowDimensions(), inset = useSafeAreaInsets();
  const more = round < ROUNDS, was = Math.max(0, round - 1), scored = points && round > 0 ? points : null, from = scored ? HALF : 0, wide = w >= 700;
  const look = { w, h, ledge: h * 0.72, u: Math.max(0.8, Math.min(1.8, h / 820)) }, now = more ? round : was, time = times[now], goal = goals[hill.goals[now]], old = goals[hill.goals[was]];
  const dock = Math.min(w, 640) - 32, place = (p: number) => (scored ? scored.filter((q) => q > p).length + 1 : 1);
  const order = scored ? scored.map((_, i) => i).sort((a, b) => scored[b] - scored[a]) : [], col = Math.min(108, (dock - 6 * (order.length - 1)) / Math.max(1, order.length)), tall = Math.min(150, h * 0.18);
  const label = [
    scored && `Round ${was + 1} is over. ${old.name}: ${order.map((i) => `${name(i)} ${scored[i]}`).join(', ')}.`,
    more && `Round ${round + 1} of ${ROUNDS}, ${time.name.toLowerCase()}. The goal: ${goal.name}.`,
  ].filter(Boolean).join(' ');
  const [ox, oy] = spots[now], [px, py] = spots[was], disc = Math.min(74, w * 0.16);
  return (
    <Show ms={(scored ? HALF : 0) + (more ? BEAT : 0) || BEAT} onDone={onDone} label={label}>
      <StatusBar style="light" />
      <Act ms={200} style={FILL}>
        {scored && <Full><Sky round={was} {...look} /></Full>}
        {scored && <Sinks at={HALF - 380} x={w * px} y={h * py} by={h * (0.86 - py)}><Orb round={was} size={disc} /></Sinks>}
        {(more || !scored) && <Act at={from && from - 260} ms={620} style={FILL}><Sky round={now} {...look} /></Act>}
        {more && <Act at={from + (from ? -120 : 60)} ms={900} y={h * 0.34} solid={!!from} style={{ position: 'absolute', left: w * ox, top: h * oy }}><Orb round={round} size={disc} /></Act>}
        <Ranges look={look} from={scored ? was : now} to={now} at={from} hill={more} />
      </Act>
      {scored && (
        <Leaves at={HALF - 190}>
          <View style={[styles.stack, { paddingTop: inset.top + h * 0.06 }]}>
            <Act at={60} ms={320} y={14} s={0.9} style={{ marginBottom: 12 }}><Sign of={old.of} size={wide ? 92 : 68} /></Act>
            <Act at={120} ms={300} y={16}><Strip width={w} height={34}><Txt maxFontSizeMultiplier={1} c={night.giltLight} style={styles.small}>Round {was + 1} is over</Txt></Strip></Act>
            <Act at={190} ms={320} y={18} style={{ alignItems: 'center', paddingHorizontal: 24, gap: 10, marginTop: 4 }}><Txt maxFontSizeMultiplier={1} numberOfLines={3} c="#FFF6E2" style={[styles.head, styles.lift, { fontSize: wide ? 44 : 29, lineHeight: wide ? 52 : 35 }]}>{old.name}</Txt></Act>
          </View>
          <View style={[styles.podium, { bottom: inset.bottom + h * 0.1 }]}>
            {order.map((i, k) => {
              const p = scored[i], best = Math.max(1, ...scored), high = 62 + (tall * p) / best;
              return (
                <Act key={i} at={330 + (order.length - 1 - k) * 80} ms={420} y={high + 60} style={{ width: col, marginHorizontal: 3, alignItems: 'center' }}>
                  <Medal coat={crew[i].coat} mood={p === best ? 'happy' : p ? 'awake' : 'look'} size={Math.min(col * 0.96, 92)} gem={gem(hill, i)} />
                  <Pillar w={col} h={high} first={p > 0 && place(p) === 1}>
                    <Txt maxFontSizeMultiplier={1} c={p ? night.giltLight : night.parchDim} style={{ fontFamily: font.display, fontSize: 28, lineHeight: 32 }}>{p ? `+${p}` : '0'}</Txt>
                    {p > 0 && high > 84 && <Txt maxFontSizeMultiplier={1} c={night.parchDim} style={{ fontFamily: font.bold, fontSize: 14, lineHeight: 17 }}>{['1st', '2nd', '3rd', '4th', '5th'][place(p) - 1]}</Txt>}
                  </Pillar>
                  <Txt maxFontSizeMultiplier={1} numberOfLines={1} c={name(i) === 'You' ? night.giltLight : night.parch} style={{ fontFamily: font.display, fontSize: 16, lineHeight: 22 }}>{name(i)}</Txt>
                </Act>
              );
            })}
          </View>
        </Leaves>
      )}
      {more && (
        <>
          <View pointerEvents="none" style={[styles.stack, { paddingTop: inset.top + h * 0.2 }]}>
            <Act at={from + 120} ms={320} y={18}><Strip width={w} height={34}><Txt maxFontSizeMultiplier={1} c={night.giltLight} style={styles.small}>Round {round + 1} of {ROUNDS}</Txt></Strip></Act>
            <Act at={from + 190} ms={420} y={26} s={0.96}><Txt maxFontSizeMultiplier={1} c="#FFF6E2" style={[styles.head, styles.lift, { fontSize: wide ? 104 : 62, lineHeight: wide ? 122 : 74 }]}>{time.name}</Txt></Act>
          </View>
          <View pointerEvents="none" style={{ position: 'absolute', bottom: inset.bottom + h * 0.1, alignSelf: 'center' }}><Act at={from + 340} ms={380} y={28}><Goal title="Goal" of={hill.goals[round]} round={round} width={dock} /></Act></View>
        </>
      )}
    </Show>
  );
}
const Leaves = ({ at, children }: { at: number; children: ReactNode }) => <Part at={at} ms={240} fade y={-14}>{children}</Part>;
/** The old sun or moon goes down behind the hills. */
function Sinks({ at, x, y, by, children }: { at: number; x: number; y: number; by: number; children: ReactNode }) {
  const { t, still } = useClock();
  const moved = useAnimatedStyle(() => { const p = part(t.get(), at, 560, true); return still ? { opacity: 1 - p } : { transform: [{ translateY: by * p }] }; });
  return <Animated.View style={[{ position: 'absolute', left: x, top: y }, moved]}>{children}</Animated.View>;
}
/** The hills in the light of one time of day, then of the next. */
function Ranges({ look, from, to, at, hill }: { look: ReturnType<typeof plan>['look']; from: number; to: number; at: number; hill: boolean }) {
  const id = useIds(), { w, h } = look, y = look.ledge;
  return (
    <>
      <Full><Far round={from} {...look} /><Far near round={from} {...look} /></Full>
      {to !== from && <Act at={at - 260} ms={620} style={FILL}><Far round={to} {...look} /><Far near round={to} {...look} /></Act>}
      {hill && <Act at={at && at - 200} ms={560} y={at ? 40 : 0} style={FILL}><Hill side={0} round={to} {...look} ledge={h * 0.8} /><Hill side={1} round={to} {...look} ledge={h * 0.8} /></Act>}
      <Full><Svg width={w} height={h - y + 60} style={{ position: 'absolute', top: y - 60 }} viewBox={`0 0 ${w} ${h - y + 60}`}><Defs><LinearGradient id={id('n')} x1="0" y1="0" x2="0" y2="1"><Stop offset={0} stopColor={night.aubergine} stopOpacity={0} /><Stop offset={0.5} stopColor={night.aubergine} stopOpacity={0.7} /><Stop offset={1} stopColor={night.sky} /></LinearGradient></Defs><Path d={`M0 0H${w}V${h}H0Z`} fill={`url(#${id('n')})`} /></Svg></Full>
      <Full><Front side={0} {...look} ledge={h * 0.86} /><Front side={1} {...look} ledge={h * 0.86} /></Full>
    </>
  );
}
function Pillar({ w, h, first, children }: { w: number; h: number; first: boolean; children: ReactNode }) {
  const id = useIds();
  return (
    <View style={{ width: w, height: h, marginTop: -8, alignItems: 'center', paddingTop: 15 }}>
      <Svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} style={FILL}>
        <Defs><LinearGradient id={id('p')} x1="0" y1="0" x2="1" y2="0"><Stop offset={0} stopColor="#7D5F9C" /><Stop offset={0.5} stopColor="#4B3568" /><Stop offset={1} stopColor="#2C1F42" /></LinearGradient><Gilt id={id('a')} /></Defs>
        <Path d={`M5 8H${w - 5}V${h}H5Z`} fill={night.ink} /><Path d={`M7 10H${w - 7}V${h}H7Z`} fill={`url(#${id('p')})`} />
        <Path d={`M12 16L14 ${h}M${w - 13} 18L${w - 15} ${h}`} stroke={night.ink} strokeOpacity={0.35} strokeWidth={2} />
        <Path d={`M0 2H${w}L${w - 4} 12H4Z`} fill={night.ink} /><Path d={`M2 3.500H${w - 2}L${w - 5} 10.500H5Z`} fill={first ? `url(#${id('a')})` : '#9A80B8'} />
      </Svg>
      {children}
    </View>
  );
}

const spoke = (a: number, r: number) => `${(Math.cos(a) * r).toFixed(1)} ${(Math.sin(a) * r).toFixed(1)}`;
const rays = Array.from({ length: 18 }, (_, i) => { const a = (i / 18) * Math.PI * 2 + (i % 3) * 0.07, b = 0.035 + (i % 4) * 0.02, r = i % 2 ? 98 : 82; return `M${spoke(a - b * 0.6, 30)}L${spoke(a - b, r)}L${spoke(a + b, r)}L${spoke(a + b * 0.6, 30)}Z`; }).join('');
/** A splash of paint: a round patch with a dry-brush edge that turns with the stroke. */
const splash = `M${Array.from({ length: 26 }, (_, i) => { const a = (i / 26) * Math.PI * 2, r = 50 + ((i * 7) % 5) * 1.1; return `${spoke(a, r)}L${spoke(a + 0.2, r + 3 + ((i * 5) % 7) * 1.1)}L${spoke(a + 0.14, r - 1.5)}`; }).join('L')}Z`;
const dabs = 'M-38 -14Q-10 -30 34 -20Q4 -20 -38 -14ZM-30 -26Q0 -40 24 -33Q0 -32 -30 -26ZM-44 12Q-20 0 10 2Q-16 5 -44 12ZM6 28Q26 22 42 10Q30 26 6 28Z';
const WING = 'M-8 262C30 170 60 92 128 40C150 22 176 8 214 0C206 18 204 32 210 48C232 62 246 84 250 112C234 108 220 112 210 122C216 146 214 170 202 194C190 182 176 178 160 182C156 204 144 224 124 240C116 226 104 220 88 222C70 244 34 262 -8 262Z';
const BONES = 'M-4 260C36 168 66 96 130 44C152 26 178 10 210 2M128 46C160 60 200 84 246 110M122 52C148 90 180 140 200 190M112 62C116 120 122 180 124 236M100 76C92 130 90 180 88 220';
const TOTAL = 1380;
/** A large dragon arrives. Short: under a second and a half. */
export function DragonArrives({ id, who, onDone }: DragonProps) {
  const { width: w, height: h } = useWindowDimensions(), ids = useIds(), d = dragons[id], coat = coats[d.coat], size = Math.min(w * 0.82, h * 0.42, 440);
  const cy = h * 0.4, big = w >= 700, banner = Math.min(w - 20, 520), kind = `${upper(d.size)} ${traitName[d.trait]} dragon`, ring = size * 1.7;
  const short = d.name.replace(` ${kinds[d.kind].name}`, '');
  return (
    <Show early ms={TOTAL} onDone={onDone} label={`${who} enticed ${d.name}. ${kind}.`}>
      <Act at={0} ms={pace.hit} style={{ position: 'absolute', left: w / 2 - h * 0.62, top: cy - h * 0.62 }}>
        <Svg width={h * 1.24} height={h * 1.24}><Defs><RadialGradient id={ids('z')}><Stop offset={0} stopColor={night.sky} stopOpacity={0.86} /><Stop offset={0.5} stopColor={night.sky} stopOpacity={0.66} /><Stop offset={1} stopColor={night.sky} stopOpacity={0} /></RadialGradient></Defs><Path d={`M0 0H${h * 1.24}V${h * 1.24}H0Z`} fill={`url(#${ids('z')})`} /></Svg>
      </Act>
      <Act at={90} ms={380} s={0.72} r={-14} style={{ position: 'absolute', left: (w - ring) / 2, top: cy - ring / 2 }}>
        <Svg width={ring} height={ring} viewBox="-100 -100 200 200"><Defs>
            <Halo id={ids('l')} c="#FFE7A8" />
            <RadialGradient id={ids('r')} gradientUnits="userSpaceOnUse" cx={0} cy={0} r={100} fx={0} fy={0}><Stop offset={0.2} stopColor="#FFE7A8" stopOpacity={0.95} /><Stop offset={0.6} stopColor="#FFE7A8" stopOpacity={0.6} /><Stop offset={1} stopColor="#FFE7A8" stopOpacity={0} /></RadialGradient>
            <RadialGradient id={ids('s')} gradientUnits="userSpaceOnUse" cx={0} cy={6} r={58} fx={0} fy={6}><Stop offset={0} stopColor="#FFF6DA" /><Stop offset={0.5} stopColor="#FFDC90" /><Stop offset={0.86} stopColor={mix(coat.trim, night.gilt, 0.5)} /><Stop offset={1} stopColor={mix(coat.trim, night.sky, 0.45)} /></RadialGradient>
          </Defs>
          <Path d="M-100 -100H100V100H-100Z" fill={`url(#${ids('l')})`} /><Path d={rays} fill={`url(#${ids('r')})`} />
          <Path d={splash} fill={night.ink} opacity={0.35} transform="translate(1.5 3)" /><Path d={splash} fill={`url(#${ids('s')})`} /><Path d={dabs} fill="#FFFFFF" opacity={0.2} transform="rotate(-24)" /></Svg>
      </Act>
      <Act at={250} ms={420} y={size * 0.16} s={0.86} style={{ position: 'absolute', left: (w - size) / 2, top: cy - size * 0.63 }}><Image source={art[id]} style={{ width: size, height: size }} /></Act>
      <Wing w={w} h={h} cy={cy} body={coat.body} trim={coat.trim} />
      <Act at={420} ms={320} y={26} s={0.95} style={{ position: 'absolute', top: cy + size * 0.32, alignSelf: 'center' }}>
        <Banner width={banner} height={big ? 124 : 104} c={coat.body}>
          <Txt maxFontSizeMultiplier={1} numberOfLines={1} c={night.gilt} style={{ fontFamily: font.bold, fontSize: big ? 18 : 15, lineHeight: big ? 23 : 19 }}>{who} enticed</Txt>
          <Txt maxFontSizeMultiplier={1} numberOfLines={1} adjustsFontSizeToFit c="#FFF6E2" style={{ fontFamily: font.display, fontSize: big ? 42 : Math.min(32, (banner - 90) / (d.name.length * 0.54)), lineHeight: big ? 50 : 38 }}>{short} <Txt maxFontSizeMultiplier={1} c={night.giltLight} style={{ fontFamily: font.display, fontSize: big ? 42 : Math.min(32, (banner - 90) / (d.name.length * 0.54)), lineHeight: big ? 50 : 38 }}>{kinds[d.kind].name}</Txt></Txt>
          <Txt maxFontSizeMultiplier={1} numberOfLines={1} c={night.parch} style={{ fontSize: big ? 18 : 15, lineHeight: big ? 23 : 19 }}>{kind}</Txt>
        </Banner>
      </Act>
    </Show>
  );
}
/** One beat of a wing across the screen. The dragon stands behind it. */
function Wing({ w, h, cy, body, trim }: { w: number; h: number; cy: number; body: string; trim: string }) {
  const { t, still } = useClock(), id = useIds(), size = Math.max(w * 1.25, h * 0.8);
  const swept = useAnimatedStyle(() => { const p = Math.min(1, t.get() / 560), k = p < 0.5 ? 2 * p * p : 1 - (2 - 2 * p) ** 2 / 2; return still ? { opacity: 0 } : { opacity: p < 1 ? Math.min(1, p * 8, (1 - p) * 5) : 0, transform: [{ translateX: -size * 0.95 + (w + size * 0.95) * k }, { translateY: size * 0.12 * (1 - 2 * k) }, { rotate: `${-26 + 48 * k}deg` }] }; });
  return (
    <Animated.View pointerEvents="none" style={[{ position: 'absolute', left: 0, top: cy - size * 0.52, width: size, height: size }, swept]}>
      <Svg width={size} height={size} viewBox="-14 -6 270 276"><Defs><LinearGradient id={id('w')} x1="0" y1="1" x2="1" y2="0"><Stop offset={0} stopColor={mix(trim, night.sky, 0.55)} /><Stop offset={0.6} stopColor={trim} /><Stop offset={1} stopColor={body} /></LinearGradient></Defs><Path d={WING} fill={`url(#${id('w')})`} stroke={night.ink} strokeWidth={3} strokeLinejoin="round" /><Path d={BONES} stroke={mix(trim, night.sky, 0.45)} strokeWidth={6} strokeLinecap="round" fill="none" /><Path d={BONES} stroke={mix(body, '#FFE7A8', 0.4)} strokeWidth={1.8} strokeLinecap="round" fill="none" /></Svg>
    </Animated.View>
  );
}
function Banner({ width: w, height: h, c, children }: { width: number; height: number; c: string; children: ReactNode }) {
  const id = useIds(), body = (i: number) => `M${26 + i} ${i}H${w - 26 - i}L${w - 12 - i} ${h / 2}L${w - 26 - i} ${h - i}H${26 + i}L${12 + i} ${h / 2}Z`;
  return (
    <View style={{ width: w, height: h, alignItems: 'center', justifyContent: 'center' }}>
      <Svg width={w} height={h + 8} viewBox={`0 0 ${w} ${h + 8}`} style={{ position: 'absolute', top: 0 }}>
        <Defs><Gilt id={id('a')} /><LinearGradient id={id('b')} x1="0" y1="0" x2="0" y2="1"><Stop offset={0} stopColor={mix(night.aubergine, c, 0.32)} /><Stop offset={1} stopColor={mix(night.sky, c, 0.08)} /></LinearGradient></Defs>
        <Path d={`M34 18L0 26L12 ${h * 0.58}L0 ${h - 4}L40 ${h - 12}ZM${w - 34} 18L${w} 26L${w - 12} ${h * 0.58}L${w} ${h - 4}L${w - 40} ${h - 12}Z`} fill={mix(c, night.ink, 0.45)} stroke={night.ink} strokeWidth={2} strokeLinejoin="round" />
        <Path d={body(0)} fill={night.ink} transform="translate(0 6)" opacity={0.6} /><Path d={body(-1.5)} fill={night.ink} /><Path d={body(0)} fill={`url(#${id('a')})`} /><Path d={body(3)} fill={night.ink} /><Path d={body(4)} fill={`url(#${id('b')})`} />
        <Path d={`M34 9H${w - 34}`} stroke="#FFFFFF" strokeOpacity={0.2} strokeWidth={2} />
        <Jewel x={13} y={h / 2} k={1.05} c={c} /><Jewel x={w - 13} y={h / 2} k={1.05} c={c} />
      </Svg>
      {children}
    </View>
  );
}
const styles = StyleSheet.create({
  row: { flexDirection: 'row', justifyContent: 'center' },
  stack: { position: 'absolute', top: 0, left: 0, right: 0, alignItems: 'center' },
  small: { fontFamily: font.bold, fontSize: 18, lineHeight: 24 },
  head: { fontFamily: font.display, textAlign: 'center' },
  lift: { textShadowColor: 'rgba(28,20,36,0.85)', textShadowOffset: { width: 0, height: 3 }, textShadowRadius: 1 },
  podium: { position: 'absolute', left: 0, right: 0, flexDirection: 'row', justifyContent: 'center', alignItems: 'flex-end' },
});
