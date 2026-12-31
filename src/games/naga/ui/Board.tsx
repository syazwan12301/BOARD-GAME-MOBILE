import { useEffect, type ReactNode } from 'react';
import { Pressable, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withDelay, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { CatHead } from '../../../components/cat/CatHead';
import { fadeIn } from '../../../components/motion';
import { PawButton } from '../../../components/PawButton';
import { Press } from '../../../components/Press';
import { Txt } from '../../../components/Txt';
import { play } from '../../../lib/feedback';
import { font } from '../../../theme';
import { GOAL_POINTS, goals, GUILD_POINTS, guildPath, guilds } from '../cards';
import { bits, countText, list, upper } from '../describe';
import { count, squaresFor } from '../engine';
import { crew, EDGE, FADED, GLOW, INK, PARCH, SHEET } from '../look';
import type { Deck, Hill } from '../types';
import { Card, CARD, caveSays, dragonSays } from './Cards';
import { Bits, Icon } from './Icon';

export type Tab = 'cards' | 'guild' | 'goals';
const tabs: { id: Tab; title: string }[] = [{ id: 'cards', title: 'Cards' }, { id: 'guild', title: 'Guild' }, { id: 'goals', title: 'Goals' }];
export type Open = { of: Deck; id: number } | null;

/** What lies in the middle of the table: the cards on display, the Dragon Guild and the goals. Opens over the hill. */
export function Board({ hill, tab, open, rows, say, onTab, onOpen, onRow, onClose }: {
  hill: Hill; tab: Tab; open: Open; rows?: number[]; say?: string; onTab: (t: Tab) => void; onOpen: (o: Open) => void; onRow: (row: number) => void; onClose?: () => void;
}) {
  const inset = useSafeAreaInsets(), screen = useWindowDimensions();
  const W = Math.min(screen.width - 16, 600), inner = W - 32, most = screen.height - inset.top - inset.bottom - 16;
  const w = Math.min((inner - 16) / 3, (most - 210) / 2 / CARD);
  return (
    <Animated.View entering={fadeIn} style={[StyleSheet.absoluteFill, styles.veil, { paddingTop: inset.top, paddingBottom: inset.bottom }]} accessibilityViewIsModal>
      <Pressable style={StyleSheet.absoluteFill} onPress={onClose} accessible={false} />
      <View style={[styles.sheet, { width: W, maxHeight: most }]}>
        <View style={styles.tabs}>
          {rows ? <Txt accessibilityRole="header" maxFontSizeMultiplier={1.1} style={[styles.title, { flex: 1 }]}>{guilds[hill.tile].name}</Txt>
            : tabs.map((t) => (
              <Press key={t.id} wrapStyle={{ flex: 1 }} onPress={() => onTab(t.id)} accessibilityLabel={t.title} accessibilityState={{ selected: tab === t.id }} style={[styles.tab, tab === t.id && { backgroundColor: INK, borderColor: INK }]}>
                <Txt maxFontSizeMultiplier={1.1} c={tab === t.id ? SHEET : INK} style={{ fontFamily: font.display, fontSize: 18, lineHeight: 24 }}>{t.title}</Txt>
              </Press>
            ))}
          {onClose && <PawButton icon="close" label="Close" onPress={onClose} />}
        </View>
        {tab === 'cards' && !rows ? (
          <>
            <View style={{ height: 78, justifyContent: 'center' }}>
              <Txt accessibilityLiveRegion="polite" maxFontSizeMultiplier={1.1} numberOfLines={4} adjustsFontSizeToFit minimumFontScale={0.8} style={{ fontSize: 15, lineHeight: 19 }}>
                {open ? (open.of === 'dragon' ? dragonSays(open.id) : caveSays(open.id)) : 'Anyone may draw these when a card, a path or the guild lets them. Tap one to read it.'}
              </Txt>
            </View>
            <View style={{ height: 2 * w * CARD + 12, alignSelf: 'center', width: 3 * w + 16 }}>
              {(['dragon', 'cave'] as const).flatMap((of, r) => hill.show[of].map((id, i) => (
                <Deal key={`${of}${id}`} order={r * 3 + i} x={i * (w + 8)} y={r * (w * CARD + 8)}>
                  <Card of={of} id={id} width={w} on={open?.of === of && open.id === id} onPress={() => { play('card'); onOpen(open?.id === id && open.of === of ? null : { of, id }); }} />
                </Deal>
              )))}
            </View>
          </>
        ) : <ScrollView alwaysBounceVertical={false} style={{ flexShrink: 1 }} contentContainerStyle={{ gap: 8, paddingBottom: 4 }}>{tab === 'goals' && !rows ? <Goals hill={hill} /> : <Guild hill={hill} rows={rows} say={say} onRow={onRow} />}</ScrollView>}
      </View>
    </Animated.View>
  );
}
/** A card dealt from above, once. */
function Deal({ x, y, order, children }: { x: number; y: number; order: number; children: ReactNode }) {
  const still = useReducedMotion(), t = useSharedValue(still ? 1 : 0);
  useEffect(() => { t.value = withDelay(order * 55, withTiming(1, { duration: 400, easing: Easing.inOut(Easing.cubic) })); }, [t, order]);
  const lean = (order % 3) - 1, place = useAnimatedStyle(() => ({ opacity: Math.min(1, t.value * 4), transform: [{ translateX: x - (1 - t.value) * lean * 60 }, { translateY: y - (1 - t.value) * 260 }, { rotate: `${(1 - t.value) * lean * 12}deg` }] }));
  return <Animated.View style={[{ position: 'absolute', left: 0, top: 0 }, place]}>{children}</Animated.View>;
}
const Face = ({ i, size }: { i: number; size: number }) => <CatHead still coat={crew[i].coat} size={size} />;

function Guild({ hill, rows, say, onRow }: { hill: Hill; rows?: number[]; say?: string; onRow: (row: number) => void }) {
  const g = guilds[hill.tile];
  return (
    <>
      {!rows && <Txt style={styles.title} accessibilityRole="header">{g.name}</Txt>}
      {say ? <Txt style={{ fontSize: 16, lineHeight: 20 }}>{say}</Txt> : null}
      {/* The path is a loop: along the top, and back along the bottom. */}
      <View style={[styles.loop, { backgroundColor: g.soft }]}>
        {[[0, 1, 2, 3, 4, 5], [11, 10, 9, 8, 7, 6]].map((line, r) => (
          <View key={r} style={{ flexDirection: 'row', gap: 4 }}>
            {line.map((n) => {
              const gift = guildPath[n], here = hill.keepers.flatMap((k, i) => (k.guild % guildPath.length === n ? [i] : []));
              return (
                <View key={n} accessible accessibilityLabel={`${n === 0 ? 'Start, g' : 'G'}uild space ${n + 1}: ${gift ? upper(list([gift])) : 'place a marker'}.${here.length ? ` Here: ${here.map((i) => crew[i].name).join(', ')}.` : ''}`} style={[styles.stop, !gift && { backgroundColor: '#B98A5C' }]}>
                  {gift ? <Bits bits={bits(gift)} size={22} /> : <Icon name="guild" size={24} />}
                  <View style={styles.here}>{here.map((i) => <Face key={i} i={i} size={here.length > 2 ? 14 : 19} />)}</View>
                </View>
              );
            })}
          </View>
        ))}
      </View>
      {Array.from({ length: 7 }, (_, row) => {
        const q = g.rows[row], seats = row < 4 ? squaresFor(hill, row) : row < 6 ? 1 : 0, taken = hill.squares[row], may = rows?.includes(row);
        const what = q ? (q.fx ? upper(list(q.fx)) : `${q.end!.each} ${q.end!.each === 1 ? 'point' : 'points'} for every ${q.end!.per ? `${q.end!.per} ` : ''}${countText(q.end!.of)}${q.end!.per ? 's' : ''}`) : `${GUILD_POINTS[row - 4]} ${GUILD_POINTS[row - 4] === 1 ? 'point, always room' : 'points'}`;
        const body = (
          <>
            <Icon name={q ? (q.fx ? 'play' : 'end') : 'point'} size={24} />
            <Txt maxFontSizeMultiplier={1.1} style={{ flex: 1, fontSize: 15, lineHeight: 18 }}>{what}</Txt>
            <View style={styles.seats}>
              {taken.map((i, n) => <View key={n} style={styles.square}><Face i={i} size={22} /></View>)}
              {Array.from({ length: Math.max(0, seats - taken.length) }, (_, n) => <View key={`e${n}`} style={[styles.square, { borderStyle: 'dashed', backgroundColor: 'transparent' }]} />)}
            </View>
          </>
        );
        const label = `${what}. ${taken.length ? `Taken by ${taken.map((i) => crew[i].name).join(', ')}` : 'Nobody here yet'}`;
        return rows ? <Press key={row} disabled={!may} onPress={() => onRow(row)} accessibilityLabel={label} style={[styles.row, may ? { borderColor: GLOW, backgroundColor: SHEET } : { opacity: 0.5 }]}>{body}</Press>
          : <View key={row} accessible accessibilityLabel={label} style={styles.row}>{body}</View>;
      })}
    </>
  );
}
function Goals({ hill }: { hill: Hill }) {
  return (
    <>
      <Txt maxFontSizeMultiplier={1.1} style={{ fontSize: 15, lineHeight: 19, color: FADED }}>Counted at the end of each round. A tie gives everyone in it the same points.</Txt>
      {hill.goals.map((g, r) => {
        const past = r < hill.round || hill.over, now = r === hill.round && !hill.over;
        return (
          <View key={r} style={[styles.goal, now && { borderColor: GLOW, borderWidth: 3 }]}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <Txt v="label" style={{ width: 62 }}>Round {r + 1}</Txt>
              <Txt style={{ flex: 1, fontSize: 16, lineHeight: 19 }}>{goals[g].name}</Txt>
              <Txt v="label" accessibilityLabel={`First ${GOAL_POINTS[r][0]}, second ${GOAL_POINTS[r][1]}, third ${GOAL_POINTS[r][2]}`}>{GOAL_POINTS[r].slice(0, 3).join(' · ')}</Txt>
            </View>
            <View style={{ flexDirection: 'row', gap: 12, marginTop: 4 }}>
              {hill.keepers.map((k, i) => { const n = past ? `+${k.goals[r] ?? 0}` : String(count(k, goals[g].of)); return <View key={i} accessible accessibilityLabel={`${crew[i].name}: ${n}`} style={{ flexDirection: 'row', alignItems: 'center', gap: 3 }}><Face i={i} size={24} /><Txt v="label">{n}</Txt></View>; })}
            </View>
          </View>
        );
      })}
    </>
  );
}
const styles = StyleSheet.create({
  veil: { alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(43, 32, 44, 0.5)' },
  sheet: { backgroundColor: PARCH, borderRadius: 26, borderWidth: 2.5, borderColor: INK, paddingHorizontal: 14, paddingTop: 8, paddingBottom: 14, gap: 8 },
  tabs: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 56 },
  tab: { height: 46, borderRadius: 15, borderWidth: 2, borderColor: EDGE, alignItems: 'center', justifyContent: 'center' },
  title: { fontFamily: font.display, fontSize: 24, lineHeight: 30 },
  loop: { borderRadius: 18, borderWidth: 2, borderColor: INK, padding: 6, gap: 4 },
  stop: { flex: 1, height: 50, borderRadius: 11, backgroundColor: SHEET, alignItems: 'center', paddingTop: 3 },
  here: { position: 'absolute', bottom: 1, flexDirection: 'row' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 46, borderRadius: 14, borderWidth: 2, borderColor: EDGE, backgroundColor: SHEET, paddingHorizontal: 10, paddingVertical: 4 },
  seats: { flexDirection: 'row', flexWrap: 'wrap', maxWidth: 108, justifyContent: 'flex-end', gap: 4 },
  square: { width: 28, height: 28, borderRadius: 8, borderWidth: 1.5, borderColor: INK, backgroundColor: SHEET, alignItems: 'center', justifyContent: 'center' },
  goal: { borderRadius: 16, borderWidth: 2, borderColor: EDGE, backgroundColor: SHEET, padding: 10 },
});
