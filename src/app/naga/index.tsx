import { router } from 'expo-router';
import { ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Box, Pop } from '../../components/Box';
import { Bubble } from '../../components/Bubble';
import { CatButton, FishButton } from '../../components/Button';
import { CatHead } from '../../components/cat/CatHead';
import { PawButton } from '../../components/PawButton';
import { Press } from '../../components/Press';
import { Txt } from '../../components/Txt';
import { Wobble } from '../../components/Wobble';
import { newHill } from '../../games/naga/engine';
import { crew, EDGE, PARCH } from '../../games/naga/look';
import type { Seat } from '../../games/naga/types';
import type { Level } from '../../games/kucing/types';
import { getStore, setStore, useStore, type Chair } from '../../lib/store';
import { color, font } from '../../theme';

const levels: { id: Level; title: string; note: string }[] = [
  { id: 'easy', title: 'Easy', note: 'Bots guess a lot' },
  { id: 'normal', title: 'Normal', note: 'Bots plan their next step' },
  { id: 'hard', title: 'Hard', note: 'Bots weigh every choice' },
];
const next: Record<Chair, Chair> = { bot: 'person', person: 'empty', empty: 'bot' };
const word: Record<Chair, string> = { bot: 'Bot', person: 'Player', empty: 'Empty' };

/** Five cats, one box. Tap a cat to make it a bot, a friend, or send it home. */
export default function Setup() {
  const inset = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const { dens: chairs, level, explored } = useStore();
  const tall = height - inset.top - inset.bottom, roomy = tall >= 740, wide = width >= 700;
  const k = Math.min(wide ? 1.9 : 1.4, Math.max(0.95, tall / 640));
  const seated = chairs.filter((c) => c !== 'empty').length, bots = chairs.includes('bot');
  const tap = (i: number) => setStore({ dens: chairs.map((c, j) => (j === i ? next[c] : c)) });
  const start = () => {
    const s = getStore();
    // Empty chairs drop out; everyone else moves up, so the cats at the table are always the first ones.
    const seats = s.dens.filter((c): c is Seat => c !== 'empty');
    setStore({ hill: { state: newHill(seats), level: s.level } });
    router.replace('/naga/play');
  };
  return (
    <View style={{ flex: 1, backgroundColor: PARCH }}>
      <ScrollView contentContainerStyle={[styles.page, { paddingTop: inset.top + 4 }]} showsVerticalScrollIndicator={false} alwaysBounceVertical={false}>
        <View style={styles.top}>
          <PawButton icon="back" label="Back" onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))} />
          <Wobble text="New hill" size={40} c={color.paper} shade="#74539E" style={{ flex: 1 }} />
        </View>
        <View style={styles.middle}>
          <Bubble at={0.14}><Txt v="heading" style={{ textAlign: 'center' }}>{seated < 2 ? 'I need someone to explore with.' : 'Who is exploring? Tap a cat.'}</Txt></Bubble>
          <View style={{ marginTop: 8 }}>
            <Box peek={62 * k} frontStyle={{ height: 74 }} inside={chairs.map((c, i) => (
              <View key={i} style={{ flex: 1, alignItems: 'center' }}>
                <Pop up={c !== 'empty'} duck={42 * k} style={{ marginBottom: 30 }}><CatHead coat={crew[i].coat} still mood={c === 'empty' ? 'sleep' : c === 'bot' ? 'sly' : 'happy'} size={62 * k} /></Pop>
              </View>
            ))}><View /></Box>
            <View style={styles.seats}>
              {chairs.map((c, i) => (
                <Press key={i} wrapStyle={{ flex: 1 }} disabled={i === 0} onPress={() => tap(i)} style={{ height: 62 * k + 74, justifyContent: 'flex-end', alignItems: 'center', paddingBottom: 14 }}
                  accessibilityLabel={`${crew[i].name}: ${i ? word[c] : 'You'}`} accessibilityHint={i ? 'Changes who plays this cat' : undefined}>
                  <View style={[styles.tag, i > 0 && (c === 'person' ? styles.on : c === 'bot' ? styles.bot : styles.empty)]}>
                    <Txt maxFontSizeMultiplier={1.1} c={i && c === 'person' ? color.paper : color.ink} numberOfLines={1} style={styles.tagText}>{i ? word[c] : 'You'}</Txt>
                  </View>
                </Press>
              ))}
            </View>
          </View>

          <View style={[styles.sheet, { gap: roomy ? 20 : 10 }]}>
            <View style={[roomy ? { gap: 6 } : { flexDirection: 'row', alignItems: 'center' }, !bots && { opacity: 0.35 }]}>
              <Txt maxFontSizeMultiplier={1.1} style={[styles.label, !roomy && { width: 82 }]}>Bots</Txt>
              <View style={[{ flexDirection: 'row', gap: roomy ? 12 : 8 }, !roomy && { flex: 1 }]}>
                {levels.map((l) => (
                  <Press key={l.id} wrapStyle={{ flex: 1 }} disabled={!bots} onPress={() => setStore({ level: l.id })} accessibilityLabel={`${l.title}. ${l.note}`} accessibilityState={{ selected: level === l.id, disabled: !bots }}
                    style={[styles.level, level === l.id && styles.on]}>
                    <Txt maxFontSizeMultiplier={1.1} c={level === l.id ? color.paper : color.ink} style={styles.tagText}>{l.title}</Txt>
                  </Press>
                ))}
              </View>
            </View>
            <Txt maxFontSizeMultiplier={1.1} style={{ fontSize: 15, lineHeight: 20 }}>Four rounds, most points wins. You can stop at any time and carry on later.</Txt>
          </View>
        </View>
      </ScrollView>
      <View style={[styles.dock, { paddingBottom: inset.bottom + 12 }]}>
        <FishButton title={explored ? 'How to play' : 'Learn first'} style={{ flex: 1.22 }} onPress={() => { setStore({ explored: true }); router.push('/naga/learn'); }} />
        <View style={{ flex: 1.2, opacity: seated < 2 ? 0.45 : 1 }} pointerEvents={seated < 2 ? 'none' : 'auto'}><CatButton still title="Start" onPress={start} /></View>
      </View>
    </View>
  );
}
const styles = StyleSheet.create({
  page: { flexGrow: 1, paddingHorizontal: 16, paddingBottom: 8, width: '100%', maxWidth: 680, alignSelf: 'center' },
  top: { flexDirection: 'row', alignItems: 'center', gap: 16, height: 64 },
  middle: { flexGrow: 1, justifyContent: 'center' },
  on: { backgroundColor: color.pandan },
  bot: { backgroundColor: color.paper },
  empty: { borderWidth: 2, borderStyle: 'dashed', borderColor: color.boxIn },
  label: { fontFamily: font.display, fontSize: 20, lineHeight: 26 },
  seats: { position: 'absolute', left: 6, right: 6, bottom: 0, flexDirection: 'row' },
  tag: { minWidth: 58, height: 38, borderRadius: 14, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 4 },
  tagText: { fontFamily: font.display, fontSize: 17, lineHeight: 24 },
  sheet: { marginTop: 16, backgroundColor: color.paper, borderRadius: 24, borderWidth: 2, borderColor: EDGE, paddingHorizontal: 18, paddingVertical: 14 },
  level: { height: 48, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  dock: { flexDirection: 'row', alignItems: 'flex-end', gap: 12, paddingHorizontal: 16, paddingTop: 6, width: '100%', maxWidth: 680, alignSelf: 'center' },
});
