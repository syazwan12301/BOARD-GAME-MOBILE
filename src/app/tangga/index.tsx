import { router } from 'expo-router';
import { ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Rect } from 'react-native-svg';
import { Box, Pop } from '../../components/Box';
import { Bubble } from '../../components/Bubble';
import { CatButton, FishButton } from '../../components/Button';
import { CatHead } from '../../components/cat/CatHead';
import { PawButton } from '../../components/PawButton';
import { Press } from '../../components/Press';
import { Toggle } from '../../components/Toggle';
import { Txt } from '../../components/Txt';
import { Wobble } from '../../components/Wobble';
import { MAPS, newTower } from '../../games/tangga/engine';
import { crew, PEACH, tints } from '../../games/tangga/look';
import type { Seat, Tint } from '../../games/tangga/types';
import type { Level } from '../../games/kucing/types';
import { getStore, setStore, useStore, type Chair } from '../../lib/store';
import { color, font } from '../../theme';

const levels: { id: Level; title: string; note: string }[] = [
  { id: 'easy', title: 'Easy', note: 'Bots build short and guess a lot' },
  { id: 'normal', title: 'Normal', note: 'Bots plan for the best cards' },
  { id: 'hard', title: 'Hard', note: 'Bots search every way up' },
];
const next: Record<Chair, Chair> = { bot: 'person', person: 'empty', empty: 'bot' };
const word: Record<Chair, string> = { bot: 'Bot', person: 'Player', empty: 'Empty' };

/** Four cats, one box. Tap a cat to make it a bot, a friend, or send it home. */
export default function Setup() {
  const inset = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  const { chairs, level, guests, climbed, map } = useStore();
  const k = Math.min(1.25, Math.max(0.95, (height - inset.top - inset.bottom) / 700));
  const seated = chairs.filter((c) => c !== 'empty').length, bots = chairs.includes('bot');
  const tap = (i: number) => setStore({ chairs: chairs.map((c, j) => (j === i ? next[c] : c)) });
  const start = () => {
    const s = getStore();
    // Empty chairs drop out; everyone else moves up, so the cats on the table are always the first ones.
    const seats = s.chairs.filter((c): c is Seat => c !== 'empty');
    setStore({ tower: { state: newTower(seats, s.guests, s.map), level: s.level } });
    router.replace('/tangga/play');
  };
  return (
    <View style={{ flex: 1, backgroundColor: PEACH }}>
      <ScrollView contentContainerStyle={[styles.page, { paddingTop: inset.top + 4 }]} showsVerticalScrollIndicator={false}>
        <View style={styles.top}>
          <PawButton icon="back" label="Back" onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))} />
          <Wobble text="New palace" size={40} c={color.paper} shade={color.pandan} style={{ flex: 1 }} />
        </View>
        <Bubble at={0.14} style={{ marginTop: 14 }}><Txt v="heading" style={{ textAlign: 'center' }}>{seated < 2 ? 'I need someone to build with.' : 'Who is building? Tap a cat.'}</Txt></Bubble>
        <View style={{ marginTop: 8 }}>
          <Box peek={74 * k} frontStyle={{ height: 74 }} inside={chairs.map((c, i) => (
            <View key={i} style={{ flex: 1, alignItems: 'center' }}>
              <Pop up={c !== 'empty'} duck={42 * k} style={{ marginBottom: 30 }}><CatHead coat={crew[i].coat} mood={c === 'empty' ? 'sleep' : c === 'bot' ? 'sly' : 'happy'} size={74 * k} /></Pop>
            </View>
          ))}><View /></Box>
          <View style={styles.seats}>
            {chairs.map((c, i) => (
              <Press key={i} wrapStyle={{ flex: 1 }} disabled={i === 0} onPress={() => tap(i)} style={{ height: 74 * k + 74, justifyContent: 'flex-end', alignItems: 'center', paddingBottom: 14 }}
                accessibilityLabel={`${crew[i].name}: ${i ? word[c] : 'You'}`} accessibilityHint={i ? 'Changes who plays this cat' : undefined}>
                <View style={[styles.tag, c === 'person' && { backgroundColor: color.pandan }]}>
                  <Txt maxFontSizeMultiplier={1.1} c={c === 'person' ? color.paper : color.ink} numberOfLines={1} style={styles.tagText}>{i ? word[c] : 'You'}</Txt>
                </View>
              </Press>
            ))}
          </View>
        </View>

        {bots && (
          <View style={styles.sheet}>
            <Txt v="heading" accessibilityLiveRegion="polite">{levels.find((l) => l.id === level)!.note}</Txt>
            <View style={{ flexDirection: 'row', gap: 6, marginTop: 8 }}>
              {levels.map((l) => (
                <Press key={l.id} wrapStyle={{ flex: 1 }} onPress={() => setStore({ level: l.id })} accessibilityLabel={`${l.title}. ${l.note}`} accessibilityState={{ selected: level === l.id }}
                  style={[styles.level, level === l.id && { backgroundColor: color.pandan }]}>
                  <Txt maxFontSizeMultiplier={1.1} c={level === l.id ? color.paper : color.ink} style={styles.tagText}>{l.title}</Txt>
                </Press>
              ))}
            </View>
          </View>
        )}
        <View style={styles.sheet}>
          <Txt v="heading">{map ? `Ground ${map + 1}` : 'Ground 1, best for a first game'}</Txt>
          <View style={{ flexDirection: 'row', gap: 10, marginTop: 8 }}>
            {MAPS.map((rows, m) => (
              <Press key={m} wrapStyle={{ flex: 1 }} onPress={() => setStore({ map: m })} accessibilityLabel={`Ground ${m + 1}`} accessibilityState={{ selected: map === m }}
                style={[styles.map, map === m && { borderColor: color.pandan }]}>
                <Svg width="100%" height="100%" viewBox="0 0 80 80">
                  {rows.flatMap((r, z) => [...r].map((c, x) => <Rect key={`${x}${z}`} x={x * 10 - 0.3} y={z * 10 - 0.3} width={10.6} height={10.6} fill={tints['LDG'.indexOf(c) as Tint].base} />))}
                  {rows.flatMap((r, z) => [...r].map((_, x) => <Rect key={`h${x}${z}`} x={x * 10 + 3.2} y={z * 10 + 3.2} width={3.6} height={3.6} rx={0.6} fill="#0B3D2C" />))}
                </Svg>
              </Press>
            ))}
          </View>
        </View>
        <View style={[styles.sheet, { flexDirection: 'row', alignItems: 'center', gap: 12 }]}>
          <View style={{ flex: 1 }}>
            <Txt style={{ fontFamily: font.display, fontSize: 21, lineHeight: 28 }}>Butterfly and frog</Txt>
            <Txt style={{ fontSize: 15, lineHeight: 20 }}>The butterfly rewards the highest sprout. The frog lends a tall block and costs 3 bananas. Best after a game or two.</Txt>
          </View>
          <Toggle label="Butterfly and frog" value={guests} onChange={(v) => setStore({ guests: v })} />
        </View>
      </ScrollView>
      <View style={[styles.dock, { paddingBottom: inset.bottom + 12 }]}>
        <FishButton title={climbed ? 'How to play' : 'Learn first'} style={{ flex: 1.22 }} onPress={() => { setStore({ climbed: true }); router.push('/tangga/learn'); }} />
        <View style={{ flex: 1.2, opacity: seated < 2 ? 0.45 : 1 }} pointerEvents={seated < 2 ? 'none' : 'auto'}><CatButton title="Start" onPress={start} /></View>
      </View>
    </View>
  );
}
const styles = StyleSheet.create({
  page: { paddingHorizontal: 16, paddingBottom: 24, width: '100%', maxWidth: 600, alignSelf: 'center' },
  top: { flexDirection: 'row', alignItems: 'center', gap: 16, height: 64 },
  seats: { position: 'absolute', left: 6, right: 6, bottom: 0, flexDirection: 'row' },
  tag: { minWidth: 70, height: 38, borderRadius: 14, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 6 },
  tagText: { fontFamily: font.display, fontSize: 19, lineHeight: 26 },
  sheet: { marginTop: 18, backgroundColor: color.paper, borderRadius: 24, paddingHorizontal: 18, paddingVertical: 14 },
  map: { aspectRatio: 1, borderRadius: 16, overflow: 'hidden', borderWidth: 4, borderColor: color.line },
  level: { height: 48, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  dock: { flexDirection: 'row', alignItems: 'flex-end', gap: 12, paddingHorizontal: 16, paddingTop: 6, width: '100%', maxWidth: 600, alignSelf: 'center' },
});
