import { router } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Button } from '../../components/Button';
import { IconButton } from '../../components/IconButton';
import { Txt } from '../../components/Txt';
import { applyMove } from '../../games/kucing/engine';
import { lessons, lessonState } from '../../games/kucing/lessons';
import { Board } from '../../games/kucing/ui/Board';
import { usePlayback } from '../../games/kucing/ui/usePlayback';
import { setStore } from '../../lib/store';
import { color } from '../../theme';

/** Learn by doing: each lesson is one real move on the real board. */
export default function Learn() {
  const inset = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const [n, setN] = useState(0);
  const [state, setState] = useState(() => lessonState(lessons[0]));
  const [done, setDone] = useState(false);
  const { view, busy, run, reset } = usePlayback(state);
  const l = lessons[n], last = n === lessons.length - 1;

  const open = (i: number) => { const s = lessonState(lessons[i]); setN(i); setState(s); setDone(false); reset(s); };
  const place = () => {
    const r = applyMove(state, { type: 'place', cell: l.target, kind: l.kind });
    setState(r.state);
    run(r.events, r.state, () => setDone(true));
  };
  const next = () => { if (last) { setStore({ learned: true }); router.back(); } else open(n + 1); };

  const w = Math.min(width, 700);
  const boardH = Math.min(w * 1.3, height - inset.top - inset.bottom - 316);
  return (
    <View style={[styles.page, { paddingTop: inset.top + 4, paddingBottom: inset.bottom + 14 }]}>
      <View style={[styles.header, { width: w - 32 }]}>
        <IconButton icon="close" label="Close lessons" onPress={() => router.back()} />
        <View style={styles.dots} accessible accessibilityLabel={`Lesson ${n + 1} of ${lessons.length}`}>
          {lessons.map((x, i) => <View key={x.title} style={[styles.dot, { backgroundColor: i <= n ? color.pandan : color.paper }]} />)}
        </View>
      </View>
      <View style={{ width: w - 48, minHeight: 124, marginTop: 14 }}>
        <Txt v="title" c={color.pandan} accessibilityRole="header">{l.title}</Txt>
        <Txt style={{ marginTop: 6 }} accessibilityLiveRegion="polite">{done ? l.after : l.body}</Txt>
      </View>
      <View style={{ flex: 1, justifyContent: 'center' }}>
        <Board width={w} height={boardH} state={state} view={view} placing={!busy && !done && state.moveCount === 0 ? l.kind : null} target={l.target} onPlace={place} />
      </View>
      <View style={{ flexDirection: 'row', gap: 12, width: w - 40 }}>
        <Button title="Replay" kind="plain" style={{ flex: 1 }} onPress={() => open(n)} />
        <Button title={last ? 'Done' : done ? 'Next' : 'Skip'} kind={done ? 'primary' : 'plain'} style={{ flex: 1 }} onPress={next} />
      </View>
    </View>
  );
}
const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: color.jade, alignItems: 'center' },
  header: { flexDirection: 'row', alignItems: 'center', gap: 16, height: 48 },
  dots: { flex: 1, flexDirection: 'row', gap: 6 },
  dot: { flex: 1, height: 8, borderRadius: 4 },
});
