import { router } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useRef } from 'react';
import { ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import { GestureDetector, GestureHandlerRootView, usePanGesture } from 'react-native-gesture-handler';
import Animated, { Easing, ReduceMotion, useAnimatedStyle, useReducedMotion, useSharedValue, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Press } from '../../components/Press';
import { Txt } from '../../components/Txt';
import { newHill } from '../../games/naga/engine';
import { crew, NAGA_NAME } from '../../games/naga/look';
import type { Seat } from '../../games/naga/types';
import type { Level } from '../../games/kucing/types';
import { KeyArt } from '../../games/naga/ui/cinema/KeyArt';
import { GiltKey, Medal, StoneKey, StonePaw, Strip } from '../../games/naga/ui/cinema/parts';
import { plan } from '../../games/naga/ui/cinema/plan';
import { Title } from '../../games/naga/ui/cinema/Title';
import { night } from '../../games/naga/ui/night';
import { getStore, setStore, useStore, type Chair } from '../../lib/store';
import { font } from '../../theme';

const levels: { id: Level; title: string; note: string }[] = [
  { id: 'easy', title: 'Easy', note: 'Bots guess a lot' },
  { id: 'normal', title: 'Normal', note: 'Bots plan their next step' },
  { id: 'hard', title: 'Hard', note: 'Bots weigh every choice' },
];
const next: Record<Chair, Chair> = { bot: 'person', person: 'empty', empty: 'bot' };
const word: Record<Chair, string> = { bot: 'Bot', person: 'Player', empty: 'Empty' };
const LEAVE = 220, REACH = 46; // how far the nearest layer follows a finger
const ease = Easing.bezier(0.23, 1, 0.32, 1);

/** The gate of the mountain. Tap a cat to make it a bot, a friend, or send it home. Drag to look around. */
export default function Setup() {
  const inset = useSafeAreaInsets(), still = useReducedMotion();
  const { width, height } = useWindowDimensions();
  const { dens: chairs, level, explored, hill } = useStore();
  const at = plan(width, height, inset.top, inset.bottom), gap = at.small ? 6 : 12;
  const seated = chairs.filter((c) => c !== 'empty').length, bots = chairs.includes('bot');
  const tap = (i: number) => setStore({ dens: chairs.map((c, j) => (j === i ? next[c] : c)) });

  const x = useSharedValue(0), y = useSharedValue(0), gone = useSharedValue(0);
  const pan = usePanGesture({
    enabled: !still, activeOffsetX: [-10, 10], failOffsetY: [-24, 24],
    // The further the finger goes, the less the hill gives.
    onUpdate: (e) => { x.set(REACH * Math.tanh(e.translationX / 170)); y.set(REACH * 0.6 * Math.tanh(e.translationY / 170)); },
    onFinalize: () => { x.set(withTiming(0, { duration: 700, easing: ease })); y.set(withTiming(0, { duration: 700, easing: ease })); },
  });
  const panel = useAnimatedStyle(() => ({ opacity: 1 - gone.get(), transform: [{ translateY: still ? 0 : gone.get() * 14 }] }));

  // The controls go first; the mountain stays and the table's intro picks it up from there.
  const leaving = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(leaving.current), []);
  const enter = () => {
    if (leaving.current) return;
    gone.set(withTiming(1, { duration: LEAVE - 20, easing: ease, reduceMotion: ReduceMotion.Never }));
    leaving.current = setTimeout(() => router.replace('/naga/play'), LEAVE);
  };
  const start = () => {
    if (leaving.current) return;
    const s = getStore();
    // Empty chairs drop out; everyone else moves up, so the cats at the table are always the first ones.
    const seats = s.dens.filter((c): c is Seat => c !== 'empty');
    setStore({ hill: { state: newHill(seats), level: s.level } });
    enter();
  };
  const third = (at.dock - 16) / 3, half = hill ? (at.dock - 10) / 2 : at.dock;
  return (
    <GestureHandlerRootView style={styles.page}>
      <StatusBar style="light" />
      <GestureDetector gesture={pan}>
        <View style={styles.page}>
          <KeyArt look={at.look} beast={at.beast} x={x} y={y} />
          <View pointerEvents="none" style={{ position: 'absolute', top: at.titleY, alignSelf: 'center' }}><Title width={at.titleW} /></View>
          <ScrollView style={StyleSheet.absoluteFill} contentContainerStyle={[styles.scroll, { paddingTop: inset.top + 4, paddingBottom: inset.bottom + 10 }]} showsVerticalScrollIndicator={false} alwaysBounceVertical={false}>
            <Animated.View style={[styles.top, panel]}>
              <StonePaw icon="back" label="Back" onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))} />
              <View accessible accessibilityRole="header" accessibilityLabel={`${NAGA_NAME}. New hill`} style={{ flex: 1, height: 56 }} />
            </Animated.View>
            <Animated.View style={[{ width: at.dock, gap }, panel]}>
              <Strip width={at.dock} height={28}><Txt v="heading" maxFontSizeMultiplier={1.1} c={night.parch} style={styles.ask}>{seated < 2 ? 'I need someone to explore with.' : 'Who is exploring? Tap a cat.'}</Txt></Strip>
              <View style={styles.seats}>
                {chairs.map((c, i) => (
                  <Press key={i} wrapStyle={{ flex: 1 }} disabled={i === 0} onPress={() => tap(i)} style={{ alignItems: 'center' }}
                    accessibilityLabel={`${crew[i].name}: ${i ? word[c] : 'You'}`} accessibilityHint={i ? 'Changes who plays this cat' : undefined}>
                    <Medal coat={crew[i].coat} size={at.medal} mood={c === 'empty' ? 'sleep' : c === 'bot' ? 'sly' : 'happy'} gem={c === 'empty' ? null : c === 'bot' ? night.violet : night.teal} />
                    <Txt maxFontSizeMultiplier={1.1} numberOfLines={1} c={c === 'empty' ? night.parchDim : c === 'bot' ? night.parch : night.giltLight} style={styles.tag}>{i ? word[c] : 'You'}</Txt>
                  </Press>
                ))}
              </View>
              <View style={[styles.row, { gap: 8 }]}>
                {levels.map((l) => <StoneKey key={l.id} title={l.title} label={`${l.title}. ${l.note}`} width={third} height={at.small ? 44 : 48} on={level === l.id} disabled={!bots} onPress={() => setStore({ level: l.id })} />)}
              </View>
              <Txt maxFontSizeMultiplier={1.1} c={night.parchDim} style={styles.note}>Four rounds, most points wins. You can stop at any time and carry on later.</Txt>
              <View style={[styles.row, { gap: 10 }]}>
                <StoneKey title={explored ? 'How to play' : 'Learn first'} width={half} height={at.small ? 44 : 48} onPress={() => { setStore({ explored: true }); router.push('/naga/learn'); }} />
                {hill && <StoneKey title="Explore on" width={half} height={at.small ? 44 : 48} onPress={enter} />}
              </View>
              <GiltKey title="Start" width={at.dock} height={at.small ? 54 : 64} disabled={seated < 2} onPress={start} />
            </Animated.View>
          </ScrollView>
        </View>
      </GestureDetector>
    </GestureHandlerRootView>
  );
}
const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: night.sky, overflow: 'hidden' },
  scroll: { flexGrow: 1, alignItems: 'center', justifyContent: 'space-between' },
  top: { flexDirection: 'row', alignItems: 'center', height: 58, alignSelf: 'stretch', paddingHorizontal: 14 },
  ask: { textAlign: 'center', fontSize: 18, lineHeight: 22 },
  seats: { flexDirection: 'row', marginHorizontal: -4 },
  tag: { fontFamily: font.display, fontSize: 16, lineHeight: 21, marginTop: 1 },
  row: { flexDirection: 'row', justifyContent: 'center' },
  note: { textAlign: 'center', fontSize: 14, lineHeight: 18 },
});
