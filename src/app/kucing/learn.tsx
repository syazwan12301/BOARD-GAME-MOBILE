import { router } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { PawPrint } from '../../components/Box';
import { Bubble } from '../../components/Bubble';
import { CatButton, FishButton } from '../../components/Button';
import { CatHead } from '../../components/cat/CatHead';
import { PawButton } from '../../components/PawButton';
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
  const boardH = Math.min(w * 1.3, height - inset.top - inset.bottom - 306);
  return (
    <View style={[styles.page, { paddingTop: inset.top + 4, paddingBottom: inset.bottom + 14 }]}>
      <View style={[styles.header, { width: w - 32 }]}>
        <PawButton icon="close" label="Close lessons" onPress={() => router.back()} />
        <View style={styles.dots} accessible accessibilityLabel={`Lesson ${n + 1} of ${lessons.length}`}>
          {lessons.map((x, i) => <PawPrint key={x.title} size={26} c={i <= n ? color.pandan : '#8CC6AE'} style={{ transform: [{ rotate: '90deg' }, { translateX: i % 2 ? 6 : -6 }] }} />)}
        </View>
      </View>
      <View style={{ width: w - 32, minHeight: 128, marginTop: 10, flexDirection: 'row', alignItems: 'center', gap: 14 }}>
        <CatHead coat="oyen" mood={done ? 'happy' : 'awake'} size={84} />
        <Bubble side="left" at={0.55} style={{ flex: 1 }}>
          <Txt v="title" c={color.pandan} style={{ fontSize: 24, lineHeight: 30 }} accessibilityRole="header">{l.title}</Txt>
          <Txt style={{ marginTop: 2, lineHeight: 22 }} accessibilityLiveRegion="polite">{done ? l.after : l.body}</Txt>
        </Bubble>
      </View>
      <View style={{ flex: 1, justifyContent: 'center' }}>
        <Board width={w} height={boardH} state={state} view={view} placing={!busy && !done && state.moveCount === 0 ? l.kind : null} target={l.target} onPlace={place} />
      </View>
      <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 12, height: 80, width: w - 40 }}>
        <FishButton title="Replay" style={{ flex: 1 }} onPress={() => open(n)} />
        {done
          ? <CatButton title={last ? 'Done' : 'Next'} style={{ flex: 1.3 }} onPress={next} />
          : <FishButton title="Skip" style={{ flex: 1 }} onPress={next} />}
      </View>
    </View>
  );
}
const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: color.jade, alignItems: 'center' },
  header: { flexDirection: 'row', alignItems: 'center', gap: 18, height: 58 },
  dots: { flex: 1, flexDirection: 'row', justifyContent: 'space-between', paddingRight: 8 },
});
