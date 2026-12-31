import { router } from 'expo-router';
import { useEffect, useRef, useState, type ComponentRef } from 'react';
import { AccessibilityInfo, ScrollView, StyleSheet, useWindowDimensions, View, type NativeScrollEvent, type NativeSyntheticEvent } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { PawPrint } from '../../components/Box';
import { Bubble } from '../../components/Bubble';
import { CatButton, FishButton } from '../../components/Button';
import { CatHead, HEAD_RATIO } from '../../components/cat/CatHead';
import type { CoatName } from '../../components/cat/coats';
import { fade } from '../../components/motion';
import { PawButton } from '../../components/PawButton';
import { Txt } from '../../components/Txt';
import { PEACH } from '../../games/tangga/look';
import { figures } from '../../games/tangga/ui/Figures';
import { color } from '../../theme';

const FAINT = '#86BACB'; // paw prints still to come
const pages: { title: string; body: string; note?: string; coat: CoatName }[] = [
  { coat: 'oyen', title: 'Pick a spot', body: 'Start in any empty hole. Remember the colour of its ground: light green, dark green or gold.', note: 'Drag to turn the board, pinch to zoom, two fingers to move it.' },
  { coat: 'tompok', title: 'Build an arch', body: 'An arch covers 4 squares and stands on its two ends. Nothing may stand on its middle. A tall block counts as 3.' },
  { coat: 'putih', title: 'Climb higher', body: 'Each arch sits higher than the last. Turn corners, never loop, and join the palace. Top it with a sprout in your starting colour.' },
  { coat: 'kelabu', title: 'Go shopping', body: 'Earn 1 credit per arch, plus 1 if your sprout alone is the highest of its colour. Spend them now on that colour or any-colour cards, one per pile. A bolt gives once, a loop repeats every turn.' },
  { coat: 'belang', title: 'Fill your shelf', body: 'Every turn brings 2 blocks, 1 arch and what your coloured cards add. Any-colour cards give once. When all four places are full, cover a card: it stops giving, but keeps its bananas.' },
  { coat: 'siam', title: 'Stack five', body: 'One unbroken stack of 5 blocks earns a bonus card, worth 4 bananas. A tall block counts as 3. Arches never count.' },
  { coat: 'oyen', title: 'Move Lotong', body: 'After a gold sprout you may move Lotong to a free arch end. He blocks it, and is worth 2 while he is your guest.' },
  { coat: 'tompok', title: 'Most bananas wins', body: 'When the tray runs short, finish the round and count your bananas. Lotong’s host wins a tie.' },
  { coat: 'putih', title: 'Two extra guests', body: 'The butterfly sits on the highest sprout of all, worth 2. The frog lends a tall block for one turn, then costs 3 while he is yours.', note: 'Optional. Invite them before a game.' },
];

/** How to play, one thing at a time. Swipe, or use the fish and the cat: those fade to the next page, so nothing slides by itself. */
export default function Learn() {
  const inset = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const pager = useRef<ComponentRef<typeof ScrollView>>(null);
  const shown = useSharedValue(1);
  const seen = useAnimatedStyle(() => ({ opacity: shown.value }));
  const [n, setN] = useState(0);
  const [tall, setTall] = useState(0); // the pager's height, so every page fills it
  const last = n === pages.length - 1, w = Math.min(width, 720), roomy = height >= 760, big = width >= 700, cat = roomy ? 84 : 64;

  const show = (i: number) => {
    if (i === n) return;
    setN(i);
    AccessibilityInfo.announceForAccessibility(`${i + 1} of ${pages.length}. ${pages[i].title}`);
  };
  const go = (i: number) => {
    show(i);
    pager.current?.scrollTo({ x: i * width, animated: false });
    shown.set(0);
    shown.set(withTiming(1, fade));
  };
  const scrolled = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    show(Math.max(0, Math.min(pages.length - 1, Math.round(e.nativeEvent.contentOffset.x / width))));
  };
  const leave = () => { if (router.canGoBack()) router.back(); else router.replace('/'); };

  // Turning the phone or resizing the window keeps the same page in view.
  const page = useRef(0);
  useEffect(() => { page.current = n; }, [n]);
  useEffect(() => { pager.current?.scrollTo({ x: page.current * width, animated: false }); }, [width]);

  return (
    <View style={[styles.page, { paddingTop: inset.top + 4, paddingBottom: inset.bottom + 14 }]}>
      <View style={[styles.header, { width: w - 32 }]}>
        <PawButton icon="back" label="Back" onPress={leave} />
        <View style={styles.trail} accessible accessibilityLabel={`Page ${n + 1} of ${pages.length}`}>
          {pages.map((x, i) => <PawPrint key={x.title} size={22} c={i <= n ? color.pandan : FAINT} style={{ transform: [{ rotate: '90deg' }, { translateX: i % 2 ? 4 : -4 }] }} />)}
        </View>
      </View>
      <Animated.View style={[styles.pager, seen]}>
        <ScrollView ref={pager} horizontal pagingEnabled showsHorizontalScrollIndicator={false} style={styles.pager}
          scrollEventThrottle={16} onLayout={(e) => setTall(e.nativeEvent.layout.height)} onScroll={scrolled}>
          {pages.map((x, i) => {
            const on = i === n, { Art, label } = figures[i];
            return (
              <View key={x.title} style={{ width, height: tall }} aria-hidden={!on} accessibilityElementsHidden={!on} importantForAccessibility={on ? 'auto' : 'no-hide-descendants'}>
                {/* Only scrolls when a small phone meets large text. */}
                <ScrollView contentContainerStyle={[styles.sheet, { width: w }]} style={{ alignSelf: 'center', width: w }} alwaysBounceVertical={false}>
                  <View style={styles.figure} accessible accessibilityRole="image" accessibilityLabel={label}><View style={StyleSheet.absoluteFill}><Art /></View></View>
                  <View style={{ height: cat * HEAD_RATIO + 8, marginLeft: 14 }} pointerEvents="none">
                    <CatHead still coat={x.coat} mood={i === pages.length - 1 ? 'happy' : 'awake'} size={cat} />
                  </View>
                  <Bubble side="top" at={(14 + cat / 2) / (w - 32)} style={{ minHeight: big ? 196 : roomy ? 160 : 176 }}>
                    <Txt v="title" c={color.pandan} style={[styles.title, big && styles.bigTitle]} accessibilityRole="header">{x.title}</Txt>
                    <Txt style={[styles.body, big && styles.bigBody]}>{x.body}</Txt>
                    {x.note && <Txt style={[styles.note, big && styles.bigNote]}>{x.note}</Txt>}
                  </Bubble>
                </ScrollView>
              </View>
            );
          })}
        </ScrollView>
      </Animated.View>
      <View style={[styles.dock, { width: w - 40 }]}>
        {n > 0 ? <FishButton title="Back" style={{ flex: 1 }} onPress={() => go(n - 1)} /> : <View style={{ flex: 1 }} />}
        <CatButton still title={last ? 'Got it' : 'Next'} style={{ flex: 1.3 }} onPress={last ? leave : () => go(n + 1)} />
      </View>
    </View>
  );
}
const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: PEACH, alignItems: 'center' },
  header: { flexDirection: 'row', alignItems: 'center', gap: 18, height: 58 },
  trail: { flex: 1, flexDirection: 'row', justifyContent: 'space-between', paddingRight: 8 },
  pager: { flex: 1, alignSelf: 'stretch' },
  sheet: { flexGrow: 1, justifyContent: 'center', paddingHorizontal: 16, paddingTop: 10, paddingBottom: 12 },
  figure: { flex: 1, minHeight: 140, maxHeight: 620 },
  title: { fontSize: 24, lineHeight: 30 },
  body: { marginTop: 2, lineHeight: 23 },
  bigTitle: { fontSize: 32, lineHeight: 40 },
  bigBody: { fontSize: 22, lineHeight: 31 },
  bigNote: { fontSize: 18, lineHeight: 24 },
  note: { marginTop: 8, fontSize: 15, lineHeight: 20, color: color.inkSoft },
  dock: { flexDirection: 'row', alignItems: 'flex-end', gap: 12, height: 80 },
});
