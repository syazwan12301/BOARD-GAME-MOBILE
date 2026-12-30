import { router } from 'expo-router';
import { ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Button } from '../../components/Button';
import { IconButton } from '../../components/IconButton';
import { Press } from '../../components/Press';
import { Txt } from '../../components/Txt';
import { newGame } from '../../games/kucing/engine';
import type { Level } from '../../games/kucing/types';
import { CatImage } from '../../games/kucing/ui/CatImage';
import { getStore, setStore, useStore, type Mode } from '../../lib/store';
import { color, radius } from '../../theme';

const levels: { id: Level; title: string; note: string }[] = [
  { id: 'easy', title: 'Easy', note: 'Plays on a whim' },
  { id: 'normal', title: 'Normal', note: 'Sees your next move' },
  { id: 'hard', title: 'Hard', note: 'Plans several moves ahead' },
];

export default function Setup() {
  const inset = useSafeAreaInsets();
  const { mode, level, learned, record } = useStore();
  const start = () => {
    const s = getStore();
    setStore({ saved: { state: newGame(0), mode: s.mode, level: s.level, history: [] } });
    router.replace('/kucing/play');
  };
  const modes: { id: Mode; title: string; note: string }[] = [
    { id: 'bot', title: 'Solo', note: 'Against the bot' },
    { id: 'duo', title: '2 players', note: 'Share this phone' },
  ];
  return (
    <View style={{ flex: 1, backgroundColor: color.table }}>
      <ScrollView contentContainerStyle={[styles.page, { paddingTop: inset.top + 8 }]}>
        <IconButton icon="back" label="Back" onPress={() => router.back()} />
        <Txt v="title" c={color.pandan} style={{ marginTop: 14 }} accessibilityRole="header">New game</Txt>

        <View style={[styles.row, { marginTop: 14 }]}>
          {modes.map((m) => {
            const on = mode === m.id;
            return (
              <Press key={m.id} wrapStyle={{ flex: 1 }} onPress={() => setStore({ mode: m.id })}
                accessibilityState={{ selected: on }} accessibilityLabel={`${m.title}. ${m.note}`}
                style={[styles.mode, on && styles.on]}>
                <View style={styles.cats}>
                  <CatImage owner={0} kind="cat" size={68} />
                  {m.id === 'duo' ? <CatImage owner={1} kind="cat" size={68} /> : <CatImage owner={1} kind="kitten" size={56} />}
                </View>
                <Txt v="heading">{m.title}</Txt>
                <Txt c={color.inkSoft} style={{ fontSize: 15, lineHeight: 20 }}>{m.note}</Txt>
              </Press>
            );
          })}
        </View>

        {mode === 'bot' && (
          <View style={{ marginTop: 26, gap: 10 }}>
            <Txt v="heading" accessibilityRole="header">Bot level</Txt>
            {levels.map((l) => {
              const on = level === l.id, r = record[l.id];
              return (
                <Press key={l.id} onPress={() => setStore({ level: l.id })} accessibilityState={{ selected: on }}
                  accessibilityLabel={`${l.title}. ${l.note}${r.played ? `. Won ${r.won} of ${r.played}` : ''}`}
                  style={[styles.level, on && styles.on]}>
                  <View style={{ flex: 1 }}>
                    <Txt v="heading">{l.title}</Txt>
                    <Txt c={color.inkSoft} style={{ fontSize: 15, lineHeight: 20 }}>{l.note}</Txt>
                  </View>
                  {r.played > 0 && <Txt v="label" c={color.inkSoft}>Won {r.won} of {r.played}</Txt>}
                </Press>
              );
            })}
          </View>
        )}
      </ScrollView>
      <View style={[styles.dock, { paddingBottom: inset.bottom + 14 }]}>
        <Button title={learned ? 'How to play' : 'Learn first'} kind="plain" style={{ flex: 1 }} onPress={() => router.push('/kucing/learn')} />
        <Button title="Start" style={{ flex: 1 }} onPress={start} />
      </View>
    </View>
  );
}
const styles = StyleSheet.create({
  page: { paddingHorizontal: 20, paddingBottom: 24, width: '100%', maxWidth: 600, alignSelf: 'center' },
  row: { flexDirection: 'row', gap: 12 },
  mode: { backgroundColor: color.paper, borderRadius: radius.m, borderWidth: 3, borderColor: color.paper, padding: 14 },
  on: { borderColor: color.pandan },
  cats: { flexDirection: 'row', alignItems: 'flex-end', height: 76, marginBottom: 6, marginLeft: -4 },
  level: { flexDirection: 'row', alignItems: 'center', minHeight: 68, backgroundColor: color.paper, borderRadius: radius.m, borderWidth: 3, borderColor: color.paper, paddingHorizontal: 16, paddingVertical: 8 },
  dock: { flexDirection: 'row', gap: 12, paddingHorizontal: 20, paddingTop: 12, width: '100%', maxWidth: 600, alignSelf: 'center' },
});
