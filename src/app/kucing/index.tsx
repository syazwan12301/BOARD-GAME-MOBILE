import { router } from 'expo-router';
import { ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Box, PawPrint, Pop } from '../../components/Box';
import { Bubble } from '../../components/Bubble';
import { CatButton, FishButton } from '../../components/Button';
import { CatHead, type Mood } from '../../components/cat/CatHead';
import { PawButton } from '../../components/PawButton';
import { Press } from '../../components/Press';
import { Txt } from '../../components/Txt';
import { Wobble } from '../../components/Wobble';
import { newGame } from '../../games/kucing/engine';
import type { Level } from '../../games/kucing/types';
import { CatImage } from '../../games/kucing/ui/CatImage';
import { getStore, setStore, useStore, type Mode } from '../../lib/store';
import { color, font } from '../../theme';

const levels: { id: Level; title: string; note: string; mood: Mood }[] = [
  { id: 'easy', title: 'Easy', note: 'Plays on a whim', mood: 'sleep' },
  { id: 'normal', title: 'Normal', note: 'Sees your next move', mood: 'awake' },
  { id: 'hard', title: 'Hard', note: 'Plans several moves ahead', mood: 'sly' },
];
const modes: { id: Mode; title: string; note: string }[] = [
  { id: 'bot', title: 'Solo', note: 'Against the bot' },
  { id: 'duo', title: '2 players', note: 'Share this phone' },
];
const seats = [{ coat: 'oyen', name: 'Oyen' }, { coat: 'tompok', name: 'Tompok' }] as const;

/** Pick by cat: whoever is chosen jumps up out of the box, the rest duck. */
export default function Setup() {
  const inset = useSafeAreaInsets();
  const { mode, level, learned, record } = useStore();
  const start = () => {
    const s = getStore();
    setStore({ saved: { state: newGame(0), mode: s.mode, level: s.level, history: [] } });
    router.replace('/kucing/play');
  };
  // Taller phones get bigger cats.
  const { width, height } = useWindowDimensions();
  const k = Math.min(1.36, Math.max(1, (height - inset.top - inset.bottom) / 640));
  const at = levels.findIndex((l) => l.id === level), won = record[level];
  return (
    <View style={{ flex: 1, backgroundColor: color.jade }}>
      <ScrollView contentContainerStyle={[styles.page, { paddingTop: inset.top + 4 }]} showsVerticalScrollIndicator={false}>
        <View style={styles.top}>
          <PawButton icon="back" label="Back" onPress={() => router.back()} />
          <Wobble text="New game" size={40} c={color.paper} shade={color.pandan} style={{ flex: 1 }} />
        </View>

        <View style={styles.row}>
          {modes.map((m) => {
            const on = mode === m.id;
            return (
              <Press key={m.id} wrapStyle={{ flex: 1 }} onPress={() => setStore({ mode: m.id })}
                accessibilityState={{ selected: on }} accessibilityLabel={`${m.title}. ${m.note}`}>
                <Box peek={100 * k} frontStyle={styles.front} inside={<>
                  <Pop up={on} duck={42 * k} style={{ marginBottom: 22, marginRight: -12 * k }}><CatImage owner={0} kind="cat" size={88 * k} /></Pop>
                  <Pop up={on} duck={m.id === 'duo' ? 42 * k : 34 * k} delay={60} style={{ marginBottom: 22 }}><CatImage owner={1} kind={m.id === 'duo' ? 'cat' : 'kitten'} size={m.id === 'duo' ? 88 * k : 80 * k} /></Pop>
                </>}>
                  <Txt style={styles.boxTitle} numberOfLines={1} adjustsFontSizeToFit>{m.title}</Txt>
                  <Txt style={styles.boxNote}>{m.note}</Txt>
                  {on && <PawPrint size={26} style={styles.stamp} />}
                </Box>
              </Press>
            );
          })}
        </View>

        {mode === 'duo' ? (
          <View style={{ marginTop: 28 * k }}>
            <Bubble at={0.25}><Txt v="heading" style={{ textAlign: 'center' }}>{Math.min(width, height) >= 600 ? 'Sit face to face.' : 'Take turns.'} Oyen goes first.</Txt></Bubble>
            <Box peek={86 * k} style={{ marginTop: 6 }} frontStyle={{ flexDirection: 'row', height: 78 }}
              inside={seats.map((s, i) => (
                <View key={s.name} style={{ flex: 1, alignItems: 'center' }}>
                  <Pop up duck={0} style={{ marginBottom: 30 }}><CatHead coat={s.coat} mood={i ? 'look' : 'happy'} size={88 * k} /></Pop>
                </View>
              ))}>
              {seats.map((s) => <Txt key={s.name} style={styles.seat}>{s.name}</Txt>)}
            </Box>
          </View>
        ) : (
          <View style={{ marginTop: 28 * k }}>
            <Bubble at={(at + 0.5) / 3}>
              <Txt v="heading" style={{ textAlign: 'center' }} accessibilityLiveRegion="polite">{levels[at].note}</Txt>
              {won.played > 0 && <Txt v="label" c={color.inkSoft} style={{ textAlign: 'center' }}>You won {won.won} of {won.played}</Txt>}
            </Bubble>
            <Box peek={86 * k} style={{ marginTop: 6 }} frontStyle={{ height: 78, paddingTop: 0 }}
              inside={levels.map((l, i) => (
                <View key={l.id} style={{ flex: 1, alignItems: 'center' }}>
                  <Pop up={l.id === level} duck={30 * k} delay={i * 20} style={{ marginBottom: 30 }}><CatHead coat="tompok" mood={l.mood} size={88 * k} /></Pop>
                </View>
              ))}>
              <View style={{ height: 78 }} />
            </Box>
            <View style={styles.levels}>
              {levels.map((l) => {
                const on = level === l.id, r = record[l.id];
                return (
                  <Press key={l.id} wrapStyle={{ flex: 1 }} onPress={() => setStore({ level: l.id })} accessibilityState={{ selected: on }}
                    accessibilityLabel={`${l.title}. ${l.note}${r.played ? `. Won ${r.won} of ${r.played}` : ''}`} style={[styles.level, { height: 78 + 86 * k }]}>
                    <View style={[styles.tag, on && { backgroundColor: color.pandan }]}>
                      <Txt c={on ? color.paper : color.ink} style={{ fontFamily: font.display, fontSize: 21, lineHeight: 28 }}>{l.title}</Txt>
                    </View>
                  </Press>
                );
              })}
            </View>
          </View>
        )}
      </ScrollView>
      <View style={[styles.dock, { paddingBottom: inset.bottom + 12 }]}>
        <FishButton title={learned ? 'How to play' : 'Learn first'} style={{ flex: 1.22 }} onPress={() => router.push('/kucing/learn')} />
        <CatButton title="Start" style={{ flex: 1.2 }} onPress={start} />
      </View>
    </View>
  );
}
const styles = StyleSheet.create({
  page: { paddingHorizontal: 16, paddingBottom: 24, width: '100%', maxWidth: 600, alignSelf: 'center' },
  top: { flexDirection: 'row', alignItems: 'center', gap: 16, height: 64 },
  row: { flexDirection: 'row', gap: 8, marginTop: 8 },
  front: { paddingHorizontal: 14, paddingBottom: 14, minHeight: 84 },
  boxTitle: { fontFamily: font.display, fontSize: 24, lineHeight: 30 },
  boxNote: { fontSize: 15, lineHeight: 19 },
  stamp: { position: 'absolute', right: 6, top: 14, transform: [{ rotate: '18deg' }] },
  seat: { flex: 1, textAlign: 'center', fontFamily: font.display, fontSize: 21, lineHeight: 30, marginTop: 4 },
  levels: { position: 'absolute', left: 6, right: 6, bottom: 0, flexDirection: 'row' },
  level: { justifyContent: 'flex-end', alignItems: 'center', paddingBottom: 14 },
  tag: { minWidth: 88, height: 40, borderRadius: 14, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 10 },
  dock: { flexDirection: 'row', alignItems: 'flex-end', gap: 12, paddingHorizontal: 16, paddingTop: 6, width: '100%', maxWidth: 600, alignSelf: 'center' },
});
