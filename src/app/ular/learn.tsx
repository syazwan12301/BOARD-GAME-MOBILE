import { router } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { PawPrint } from '../../components/Box';
import { Bubble } from '../../components/Bubble';
import { CatButton, FishButton } from '../../components/Button';
import { CatHead } from '../../components/cat/CatHead';
import { PawButton } from '../../components/PawButton';
import { Txt } from '../../components/Txt';
import { newRace, roll } from '../../games/ular/engine';
import { BLUSH } from '../../games/ular/look';
import type { QuiltScene } from '../../games/ular/three/scene';
import { Quilt } from '../../games/ular/ui/Quilt';
import { play } from '../../lib/feedback';
import { setStore } from '../../lib/store';
import { color } from '../../theme';

/** One real roll each. */
const lessons: { title: string; body: string; after: string; from: number; n: number }[] = [
  { title: 'Roll and walk', body: 'Everyone starts beside square 1. Tap the die or the button to roll.', after: 'Five squares. Rows run right, then left, all the way up.', from: 0, n: 5 },
  { title: 'Climb ladders', body: 'Stop right at the foot of a ladder and you climb it. Roll!', after: 'From 9 up to 31. Walking past a ladder does nothing.', from: 5, n: 4 },
  { title: 'Snakes slide you down', body: 'Snakes sleep until you stop on their head. Roll!', after: 'From 49 down to 11. Their tails are safe.', from: 44, n: 5 },
  { title: 'Land on 100', body: 'You need the exact number. From 97, only a 3 will do. Roll!', after: 'A 5 is too many, so you stay and try again next turn.', from: 97, n: 5 },
  { title: 'First one there wins', body: 'A last roll from 97.', after: 'Exactly 3. The ladder on 80 also leads to 100.', from: 97, n: 3 },
];

export default function Learn() {
  const inset = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const [n, setN] = useState(0), [stage, setStage] = useState<'ready' | 'moving' | 'done'>('ready');
  const scene = useRef<QuiltScene | null>(null), l = lessons[n], last = n === lessons.length - 1, w = Math.min(width, 700), small = height < 700;
  const onReady = useCallback((s: QuiltScene) => { scene.current = s; s.sync([lessons[0].from], 0); }, []);
  const open = (i: number) => { setN(i); setStage('ready'); scene.current?.sync([lessons[i].from], 0); };
  const go = () => {
    const s = scene.current; if (stage !== 'ready' || !s) return;
    const step = roll({ ...newRace(['person']), phase: 'play', at: [l.from] }, l.n).last!;
    setStage('moving');
    s.run(step, { rolled: () => play('block'), meet: () => play(step.kind === 'snake' ? 'fall' : 'grow'), hop: (k) => play(k === 'walk' ? 'hop' : 'bridge'), done: () => { setStage('done'); if (last) play('win'); } });
  };
  const leave = () => { if (router.canGoBack()) router.back(); else router.replace('/'); };
  const next = () => { if (last) { setStore({ slid: true }); leave(); } else open(n + 1); };
  const talk = small ? 112 : 128;
  return (
    <View style={[styles.page, { paddingTop: inset.top + 4, paddingBottom: inset.bottom + 14 }]}>
      <View style={[styles.header, { width: w - 32 }]}>
        <PawButton icon="close" label="Close lessons" onPress={leave} />
        <View style={styles.trail} accessible accessibilityLabel={`Lesson ${n + 1} of ${lessons.length}`}>
          {lessons.map((x, i) => <PawPrint key={x.title} size={26} c={i <= n ? color.pandan : '#DB9E9B'} style={{ transform: [{ rotate: '90deg' }, { translateX: i % 2 ? 6 : -6 }] }} />)}
        </View>
      </View>
      <View style={{ width: w - 32, height: talk, marginTop: 6, flexDirection: 'row', alignItems: 'center', gap: 14 }}>
        <CatHead still coat="oyen" mood={stage === 'done' ? (n === 2 || n === 3 ? 'awake' : 'happy') : 'awake'} size={small ? 68 : 84} />
        <Bubble side="left" at={0.55} style={{ flex: 1 }}>
          <Txt v="title" c={color.pandan} style={{ fontSize: 23, lineHeight: 29 }} accessibilityRole="header">{l.title}</Txt>
          <Txt style={{ marginTop: 2, lineHeight: 22 }} accessibilityLiveRegion="polite">{stage === 'done' ? l.after : l.body}</Txt>
        </Bubble>
      </View>
      <Quilt width={width} height={height - inset.top - inset.bottom - 58 - talk - 80 - 30} at={[l.from]} onReady={onReady} onDie={stage === 'ready' ? go : undefined} />
      <View style={[styles.dock, { width: w - 40 }]}>
        <FishButton title={stage === 'done' ? 'Replay' : 'Skip'} style={{ flex: 1 }} onPress={stage === 'done' ? () => open(n) : next} />
        <View style={{ flex: 1.3, opacity: stage === 'moving' ? 0.4 : 1 }} pointerEvents={stage === 'moving' ? 'none' : 'auto'}>
          <CatButton still title={stage === 'done' ? (last ? 'Got it' : 'Next') : 'Roll'} onPress={stage === 'done' ? next : go} />
        </View>
      </View>
    </View>
  );
}
const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: BLUSH, alignItems: 'center' },
  header: { flexDirection: 'row', alignItems: 'center', gap: 18, height: 58 },
  trail: { flexDirection: 'row', gap: 8 },
  dock: { flexDirection: 'row', alignItems: 'flex-end', gap: 12, height: 80, marginTop: 'auto' },
});
