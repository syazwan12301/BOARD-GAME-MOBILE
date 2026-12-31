import { useEffect, type ReactNode } from 'react';
import { Pressable, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withDelay, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Circle, Defs, G, Path, Rect } from 'react-native-svg';
import { CatHead } from '../../../components/cat/CatHead';
import { fadeIn } from '../../../components/motion';
import { Txt } from '../../../components/Txt';
import { play } from '../../../lib/feedback';
import { font } from '../../../theme';
import { GOAL_POINTS, goals, GUILD_POINTS, guildPath, guilds } from '../cards';
import { bits, countText, list, upper } from '../describe';
import { count, squaresFor } from '../engine';
import { crew } from '../look';
import type { Deck, Hill } from '../types';
import { Card, CARD, caveSays, dragonSays } from './Cards';
import { Fall, gilt, Glow, Hollow, Medal, niche, Plank } from './frames';
import { Bits, Glyph, Icon } from './Icon';
import { PawKey, Tab as TabKey } from './keys';
import { night } from './night';

export type Tab = 'cards' | 'guild' | 'goals';
const tabs: { id: Tab; title: string }[] = [{ id: 'cards', title: 'Cards' }, { id: 'guild', title: 'Guild' }, { id: 'goals', title: 'Goals' }];
export type Open = { of: Deck; id: number } | null;

/** What lies in the middle of the table: the cards on display, the Dragon Guild and the goals. Opens over the hill. */
export function Board({ hill, tab, open, rows, say, onTab, onOpen, onRow, onClose }: {
  hill: Hill; tab: Tab; open: Open; rows?: number[]; say?: string; onTab: (t: Tab) => void; onOpen: (o: Open) => void; onRow: (row: number) => void; onClose?: () => void;
}) {
  const inset = useSafeAreaInsets(), screen = useWindowDimensions(), still = useReducedMotion();
  const W = Math.min(screen.width - 12, 620), inner = W - 28, most = screen.height - inset.top - inset.bottom - 16;
  const w = Math.min((inner - 20) / 3, (most - 200) / 2 / CARD);
  const t = useSharedValue(0);
  useEffect(() => { t.value = withTiming(1, { duration: 260, easing: Easing.out(Easing.cubic) }); }, [t]);
  const rise = useAnimatedStyle(() => ({ transform: [{ translateY: still ? 0 : (1 - t.value) * 36 }] }));
  return (
    <Animated.View entering={fadeIn} style={[StyleSheet.absoluteFill, styles.veil, { paddingTop: inset.top, paddingBottom: inset.bottom }]} accessibilityViewIsModal>
      <Pressable style={StyleSheet.absoluteFill} onPress={onClose} accessible={false} />
      <Animated.View style={rise}>
        <Plank corners={32} r={22} style={{ width: W, maxHeight: most }} inside={[styles.sheet, { maxHeight: most }]}>
          <View style={styles.tabs}>
            {rows ? <Txt accessibilityRole="header" maxFontSizeMultiplier={1.1} numberOfLines={1} adjustsFontSizeToFit c={night.giltLight} style={[styles.title, { flex: 1, paddingLeft: 12 }]}>{guilds[hill.tile].name}</Txt>
              : <View style={styles.row3}><Hollow r={15} />{tabs.map((o) => <TabKey key={o.id} title={o.title} on={tab === o.id} onPress={() => onTab(o.id)} />)}</View>}
            {onClose && <PawKey icon="close" label="Close" onPress={onClose} />}
          </View>
          {tab === 'cards' && !rows ? (
            <>
              <View style={styles.says}>
                <Txt accessibilityLiveRegion="polite" maxFontSizeMultiplier={1.1} numberOfLines={4} adjustsFontSizeToFit minimumFontScale={0.8} c={night.parch} style={{ fontSize: 15, lineHeight: 19 }}>
                  {open ? (open.of === 'dragon' ? dragonSays(open.id) : caveSays(open.id)) : 'Anyone may draw these when a card, a path or the guild lets them. Tap one to read it.'}
                </Txt>
              </View>
              <View style={{ height: 2 * w * CARD + 16, alignSelf: 'center', width: 3 * w + 20 }}>
                {(['dragon', 'cave'] as const).flatMap((of, r) => hill.show[of].map((id, i) => (
                  <Deal key={`${of}${id}`} order={r * 3 + i} x={i * (w + 10)} y={r * (w * CARD + 10) + 3} w={w}>
                    <Card of={of} id={id} width={w} on={open?.of === of && open.id === id} onPress={() => { play('card'); onOpen(open?.id === id && open.of === of ? null : { of, id }); }} />
                  </Deal>
                )))}
              </View>
            </>
          ) : <ScrollView alwaysBounceVertical={false} style={{ flexShrink: 1 }} contentContainerStyle={{ gap: 7, paddingBottom: 4 }}>{tab === 'goals' && !rows ? <Goals hill={hill} /> : <Guild hill={hill} width={inner} rows={rows} say={say} onRow={onRow} />}</ScrollView>}
        </Plank>
      </Animated.View>
    </Animated.View>
  );
}
/** A card thrown onto the table from above: it comes in large and tilted, and lies flat. Once. */
function Deal({ x, y, w, order, children }: { x: number; y: number; w: number; order: number; children: ReactNode }) {
  const still = useReducedMotion(), t = useSharedValue(still ? 1 : 0);
  useEffect(() => { t.value = withDelay(60 + order * 50, withTiming(1, { duration: 440, easing: Easing.bezier(0.16, 0.9, 0.3, 1) })); }, [t, order]);
  const lean = (order % 3) - 1, place = useAnimatedStyle(() => { const u = 1 - t.value; return { opacity: Math.min(1, t.value * 5), transform: [{ perspective: 700 }, { translateX: x - u * lean * 70 }, { translateY: y - u * 280 }, { rotateZ: `${u * (lean * 14 + 6)}deg` }, { rotateX: `${u * 50}deg` }, { scale: 1 + u * 0.35 }] }; });
  return <Animated.View style={[{ position: 'absolute', left: 0, top: 0, width: w }, place]}>{children}</Animated.View>;
}
const Face = ({ i, size }: { i: number; size: number }) => <CatHead still coat={crew[i].coat} size={size} />;

/** Where the twelve stones lie along the dragon, clockwise from the head. */
const ring = (W: number, H: number, R: number) => { const x = (n: number) => R + 6 + (n * (W - 2 * R - 12)) / 4, up = R + 9, low = H - R - 7, mid = (up + low) / 2; return [[x(0), up], [x(1), up], [x(2), up], [x(3), up], [x(4), up], [x(4) + 1, mid], [x(4), low], [x(3), low], [x(2), low], [x(1), low], [x(0), low], [x(0) - 1, mid]] as const; };
/** The guild path is a dragon curled round its guild; every stone on its back is a stop. */
function Loop({ hill, width: W }: { hill: Hill; width: number }) {
  const g = guilds[hill.tile], H = Math.min(248, Math.max(204, W * 0.58)), R = Math.min(25, W / 14.5), at = ring(W, H, R), b = R * 1.3;
  // From the neck over all twelve stones, swinging a little between them, and round to the tail inside the ring.
  const mid = [(at[0][0] + at[4][0]) / 2, (at[0][1] + at[6][1]) / 2], hump = (n: number) => { const [ax, ay] = at[n], [bx, by] = at[n + 1], flat = Math.abs(by - ay) < 2, s = n % 2 ? 7 : -5; return `Q${(ax + bx) / 2 + (flat ? 0 : s * Math.sign(ax - mid[0]) * 0.7)} ${(ay + by) / 2 + (flat ? s * Math.sign(ay - mid[1]) : 0)} ${bx} ${by}`; };
  const [x0, y0] = at[0], [tx, ty] = at[11], hx = x0 + R + 34, hy = mid[1] + 2;
  const neck = `M${hx - 8} ${hy + 4}C${hx - 26} ${hy - 6} ${x0 + 18} ${y0 + 34} ${x0} ${y0}`, body = `M${x0} ${y0}${Array.from({ length: 11 }, (_, n) => hump(n)).join('')}`, tail = `M${tx} ${ty}C${tx} ${ty - 26} ${tx + 8} ${ty - 34} ${tx + 26} ${ty - 30}`;
  const spines = at.slice(0, 11).flatMap(([x, y], n) => { const [u, v] = at[n + 1], len = Math.hypot(u - x, v - y), out = Math.atan2((y + v) / 2 - mid[1], (x + u) / 2 - mid[0]), flat = Math.abs(v - y) < 2, a = flat ? (out < 0 ? 0 : 180) : u + x > mid[0] * 2 ? 90 : -90; return len < R * 2 + 12 ? [] : [0.5].map((k) => ({ x: x + (u - x) * k + (flat ? 0 : Math.sign(x - mid[0]) * b * 0.46), y: y + (v - y) * k + (flat ? Math.sign(y - mid[1]) * b * 0.46 : 0), a })); });
  return (
    <View style={{ height: H, width: W }}>
      <Svg width={W} height={H} style={StyleSheet.absoluteFill}>
        <Defs><Fall id="n-gilt" stops={gilt} /><Fall id="g-head" stops={[[0, '#58C4B4'], [0.55, '#2C8D8C'], [1, '#195561']]} /><Glow id="g-in" stops={[[0, '#7B4B39', 0.9], [1, '#7B4B39', 0]]} /><Glow id="g-stone" stops={[[0, '#FFF6E0'], [0.7, '#EAD5AC'], [1, '#B99762']]} /><Glow id="g-mark" stops={[[0, '#FFE7A8'], [0.65, '#E9B85C'], [1, '#9A6322']]} /></Defs>
        <Rect x={x0 - 8} y={y0 - 8} width={at[4][0] - x0 + 16} height={at[6][1] - y0 + 16} rx={26} fill="#1A0F1C" opacity={0.62} /><Rect x={x0 + R} y={y0 + 10} width={at[4][0] - x0 - R * 2} height={at[6][1] - y0 - 20} fill="url(#g-in)" />
        {spines.map((o, i) => <Path key={i} d="M-9 3Q-3-3 1-12 4-4 9 3Z" fill="url(#n-gilt)" stroke="#0E0817" strokeWidth={1.4} strokeLinejoin="round" transform={`translate(${o.x} ${o.y}) rotate(${o.a})`} />)}
        {[{ d: tail, k: 0.62 }, { d: body, k: 1 }, { d: neck, k: 0.92 }].map(({ d, k }) => (
          <G key={d} fill="none" strokeLinecap="round" strokeLinejoin="round"><Path d={d} stroke="#0E0817" strokeWidth={b * k + 5} /><Path d={d} stroke="#7FE0D2" strokeWidth={b * k + 1} /><Path d={d} stroke="#24777C" strokeWidth={b * k - 2} /><Path d={d} stroke="#3FA79E" strokeWidth={b * k * 0.62} strokeDasharray="5 6" strokeLinecap="butt" /><Path d={d} stroke="#A5F0DA" strokeWidth={b * k * 0.2} strokeDasharray="4 7" strokeLinecap="butt" opacity={0.7} /></G>))}
        <Path d={`M${tx + 22} ${ty - 40}q18 2 24 12-12 6-26 5 5-9 2-17Z`} fill="url(#n-gilt)" stroke="#0E0817" strokeWidth={1.5} strokeLinejoin="round" />
        <G transform={`translate(${hx - 28} ${hy - 26})`} strokeLinejoin="round" strokeLinecap="round">
          <Path d="M22 14C16 4 8 0-2 1 6 5 9 11 14 20ZM36 10C36 1 31-7 22-11 25-4 25 4 27 12Z" fill="#FFE7A8" stroke="#0E0817" strokeWidth={1.8} />
          <Path d="M10 24C10 12 22 6 35 8 46 9 52 16 60 21 69 25 72 31 69 37 65 44 52 45 41 44 34 52 20 52 13 43 9 38 9 31 10 24Z" fill="url(#g-head)" stroke="#0E0817" strokeWidth={2.2} />
          <Path d="M41 44C52 45 65 44 69 37 60 39 50 37 42 34 40 38 40 41 41 44Z" fill="#E7F7D8" stroke="#0E0817" strokeWidth={1.4} /><Path d="M64 27h.1M69 30h.1" stroke="#0E0817" strokeWidth={2.8} />
          <Path d="M34 26a8 8.500 0 1 0 .1 0Z" fill="#FFF7DC" stroke="#0E0817" strokeWidth={1.6} /><Path d="M36 28.500a5 6 0 1 0 .1 0Z" fill="#1C1424" /><Path d="M35 31h.1" stroke="#fff" strokeWidth={3.4} /><Path d="M25 25q8-6 17-1" stroke="#195561" strokeWidth={3} fill="none" />
          <Path d="M62 25C72 18 80 22 84 16M62 38C70 46 78 42 83 48" stroke="#FFE7A8" strokeWidth={2} fill="none" /><Path d="M14 30l5 3-4 4M17 40l4 1" stroke="#7FE0D2" strokeWidth={1.6} fill="none" />
        </G>
        {at.map(([x, y], n) => { const gift = guildPath[n]; return (
          <G key={n}>
            <Circle cx={x} cy={y + 2} r={R} fill="#0E0817" opacity={0.7} /><Circle cx={x} cy={y} r={R} fill="url(#n-gilt)" /><Circle cx={x} cy={y} r={R - 2.6} fill="#1C1424" /><Circle cx={x} cy={y} r={R - 3.8} fill={gift ? 'url(#g-stone)' : 'url(#g-mark)'} />
            {!gift && <Glyph name="guild" x={x} y={y} size={R * 1.15} />}
          </G>); })}
      </Svg>
      <View pointerEvents="none" style={{ position: 'absolute', left: hx + 58, right: W - at[4][0] + R + 6, top: y0 + R, bottom: H - at[6][1] + R, alignItems: 'center', justifyContent: 'center' }}>
        <Txt maxFontSizeMultiplier={1.1} numberOfLines={2} adjustsFontSizeToFit c={night.giltLight} style={[styles.title, { textAlign: 'center' }]} accessibilityRole="header">{g.name}</Txt>
      </View>
      {at.map(([x, y], n) => {
        const gift = guildPath[n], here = hill.keepers.flatMap((k, i) => (k.guild % guildPath.length === n ? [i] : []));
        return (
          <View key={n} accessible accessibilityLabel={`${n === 0 ? 'Start, g' : 'G'}uild space ${n + 1}: ${gift ? upper(list([gift])) : 'place a marker'}.${here.length ? ` Here: ${here.map((i) => crew[i].name).join(', ')}.` : ''}`} style={{ position: 'absolute', left: x - R, top: y - R, width: R * 2, height: R * 2, alignItems: 'center', justifyContent: 'center' }}>
            {gift && <Bits bits={bits(gift)} size={R * 0.95} width={R * 1.5} />}
            <View style={{ position: 'absolute', bottom: -9, flexDirection: 'row' }}>{here.map((i, m) => <View key={i} style={{ marginLeft: m ? -8 : 0 }}><Medal i={i} size={here.length > 3 ? 22 : 27} /></View>)}</View>
          </View>
        );
      })}
    </View>
  );
}
function Guild({ hill, width, rows, say, onRow }: { hill: Hill; width: number; rows?: number[]; say?: string; onRow: (row: number) => void }) {
  const g = guilds[hill.tile];
  return (
    <>
      {say ? <Txt c={night.parch} style={{ fontSize: 16, lineHeight: 20, paddingHorizontal: 6 }}>{say}</Txt> : null}
      <Loop hill={hill} width={width} />
      {Array.from({ length: 7 }, (_, row) => {
        const q = g.rows[row], seats = row < 4 ? squaresFor(hill, row) : row < 6 ? 1 : 0, taken = hill.squares[row], may = rows?.includes(row);
        const what = q ? (q.fx ? upper(list(q.fx)) : `${q.end!.each} ${q.end!.each === 1 ? 'point' : 'points'} for every ${q.end!.per ? `${q.end!.per} ` : ''}${countText(q.end!.of)}${q.end!.per ? 's' : ''}`) : `${GUILD_POINTS[row - 4]} ${GUILD_POINTS[row - 4] === 1 ? 'point, always room' : 'points'}`;
        const body = (
          <>
            <Hollow r={12} lit={may} />
            <Icon name={q ? (q.fx ? 'play' : 'end') : 'point'} size={26} />
            <Txt maxFontSizeMultiplier={1.1} c={night.parch} style={{ flex: 1, fontSize: 15, lineHeight: 18 }}>{what}</Txt>
            <View style={styles.seats}>
              {taken.map((i, n) => <View key={n} style={[styles.square, { backgroundColor: niche[i], borderColor: night.gilt }]}><Face i={i} size={23} /></View>)}
              {Array.from({ length: Math.max(0, seats - taken.length) }, (_, n) => <View key={`e${n}`} style={styles.square} />)}
            </View>
          </>
        );
        const label = `${what}. ${taken.length ? `Taken by ${taken.map((i) => crew[i].name).join(', ')}` : 'Nobody here yet'}`;
        return rows ? <Pressable key={row} accessibilityRole="button" disabled={!may} onPress={() => { play('tap'); onRow(row); }} accessibilityLabel={label} accessibilityState={{ disabled: !may }} style={({ pressed }) => [styles.row, !may && { opacity: 0.55 }, pressed && { transform: [{ translateY: 2 }] }]}>{body}</Pressable>
          : <View key={row} accessible accessibilityLabel={label} style={styles.row}>{body}</View>;
      })}
    </>
  );
}
function Goals({ hill }: { hill: Hill }) {
  return (
    <>
      <Txt maxFontSizeMultiplier={1.1} c={night.parchDim} style={{ fontSize: 15, lineHeight: 19, paddingHorizontal: 6 }}>Counted at the end of each round. A tie gives everyone in it the same points.</Txt>
      {hill.goals.map((g, r) => {
        const past = r < hill.round || hill.over, now = r === hill.round && !hill.over, n = GOAL_POINTS[r];
        return (
          <View key={r} style={[styles.goal, past && { opacity: 0.8 }]}>
            <Hollow r={16} lit={now} />
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
              <Sky round={r} size={40} />
              <View style={{ flex: 1 }}><Txt c={night.giltLight} style={{ fontFamily: font.bold, fontSize: 13, lineHeight: 16 }}>Round {r + 1}</Txt><Txt c={night.parch} style={{ fontFamily: font.bold, fontSize: 17, lineHeight: 20 }}>{goals[g].name}</Txt></View>
              <View style={{ flexDirection: 'row', gap: 4 }} accessible accessibilityLabel={`First ${n[0]}, second ${n[1]}, third ${n[2]}`}>
                {n.slice(0, 3).map((v, i) => <View key={i} style={[styles.coin, { backgroundColor: ['#F1C76F', '#CDD5DA', '#C98A5A'][i] }]}><Txt maxFontSizeMultiplier={1} c="#2A1710" style={{ fontFamily: font.display, fontSize: 14, lineHeight: 18 }}>{v}</Txt></View>)}
              </View>
            </View>
            <View style={{ flexDirection: 'row', gap: 14, marginTop: 6, paddingLeft: 50 }}>
              {hill.keepers.map((k, i) => { const v = past ? `+${k.goals[r] ?? 0}` : String(count(k, goals[g].of)); return <View key={i} accessible accessibilityLabel={`${crew[i].name}: ${v}`} style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}><Face i={i} size={25} /><Txt v="label" c={night.parch}>{v}</Txt></View>; })}
            </View>
          </View>
        );
      })}
    </>
  );
}
/** The four skies a game is played under: dawn, day, dusk, night. */
function Sky({ round: r, size }: { round: number; size: number }) {
  const [a, b, sun] = ([['#6E3A6A', '#F0A0A8', '#FFE3C2'], ['#3C7FB8', '#FFE2A0', '#FFF6D0'], ['#4A2A6E', '#F08A3C', '#FFD27A'], ['#130E33', '#3A3F92', '#EDEBFF']] as const)[r];
  return (
    <Svg width={size} height={size} viewBox="0 0 40 40"><Defs><Fall id={`s-${r}`} stops={[[0, a], [1, b]]} /><Fall id="n-gilt" stops={gilt} /></Defs>
      <Circle cx={20} cy={20} r={20} fill="url(#n-gilt)" /><Circle cx={20} cy={20} r={17.500} fill={`url(#s-${r})`} stroke={night.ink} strokeWidth={1.4} />
      {r === 3 ? <Path d="M22 8.500a8 8 0 1 0 6.500 11.500 7 7 0 0 1-6.500-11.500Z" fill={sun} /> : <Circle cx={20} cy={[23, 14, 24][r]} r={6} fill={sun} />}
      <Path d="M4.500 28 13 21 19 26 27 19 35.500 28A17.500 17.500 0 0 1 4.500 28Z" fill={night.aubergine} /></Svg>
  );
}
const styles = StyleSheet.create({
  veil: { alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(14, 8, 23, 0.72)' },
  sheet: { paddingHorizontal: 14, paddingTop: 10, paddingBottom: 16, gap: 8 },
  tabs: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 54 },
  row3: { flex: 1, flexDirection: 'row', padding: 3 },
  title: { fontFamily: font.display, fontSize: 25, lineHeight: 31 },
  says: { height: 82, justifyContent: 'center', paddingHorizontal: 6 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 9, minHeight: 46, paddingHorizontal: 10, paddingVertical: 4 },
  seats: { flexDirection: 'row', flexWrap: 'wrap', maxWidth: 124, justifyContent: 'flex-end', gap: 4 },
  square: { width: 28, height: 28, borderRadius: 8, borderWidth: 1.5, borderColor: '#A9764C', backgroundColor: '#120A16', alignItems: 'center', justifyContent: 'center' },
  goal: { padding: 11 },
  coin: { width: 25, height: 25, borderRadius: 13, borderWidth: 1.5, borderColor: night.ink, alignItems: 'center', justifyContent: 'center' },
});
