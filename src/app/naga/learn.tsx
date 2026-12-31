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
import { EDGE, PARCH } from '../../games/naga/look';
import { figures } from '../../games/naga/ui/figures';
import { color } from '../../theme';

const FAINT = EDGE; // paw prints still to come
const pages: { title: string; body: string; note?: string; coat: CoatName }[] = [
  { coat: 'oyen', title: 'Three caves, one hill', body: 'Excavate your caves, entice dragons into them and explore. Four rounds, and the most points wins.', note: 'Drag to turn the hill, pinch to zoom, two fingers to move it.' },
  { coat: 'tompok', title: 'One thing a turn', body: 'Pay 1 coin and do one of three things. When you are done, pass. A new round brings 6 coins and an egg.' },
  { coat: 'putih', title: 'Excavate', body: 'Put a cave card on the next space of a cave and take what it shows. The third space also costs 1 egg, the fourth 2. The fourth lets you trade 3 things for a coin.' },
  { coat: 'kelabu', title: 'Entice a dragon', body: 'Pay the cost on its left. It moves into the next dug space of a cave it likes, shown by the coloured arches. Two resources make one of any other kind.' },
  { coat: 'belang', title: 'Explore a cave', body: 'Your cat walks the path and uses every stop and every dragon until it meets an empty space. The second walk down a cave costs 1 egg more, the third 2. Three a round is the limit.' },
  { coat: 'oyen', title: 'Four kinds of ability', body: 'The coloured strip shows when a dragon acts. A dragon never acts on the turn it is played, except for “when played”.' },
  { coat: 'tompok', title: 'Hatchlings', body: 'They live off milk, meat or cards. Feed one when you explore and it gives its gift. The third meal gives an extra present.' },
  { coat: 'putih', title: 'The Dragon Guild', body: 'Move along the path and take what you land on. On a brown space you place one of your 4 markers: a gift now, or points at the end.' },
  { coat: 'kelabu', title: 'Counting up', body: 'Each round ends with a goal. After the fourth, add everything up. Four leftover resources or cards make 1 point. A tie goes to whoever has more dragons.', note: 'You may keep at most 9 coins, 9 cards and 9 resources.' },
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
  page: { flex: 1, backgroundColor: PARCH, alignItems: 'center' },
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
