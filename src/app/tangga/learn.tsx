import { router } from 'expo-router';
import { useEffect, useRef, useState, type ComponentRef } from 'react';
import { AccessibilityInfo, ScrollView, StyleSheet, useWindowDimensions, View, type NativeScrollEvent, type NativeSyntheticEvent } from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { PawPrint, Pop } from '../../components/Box';
import { Bubble } from '../../components/Bubble';
import { CatButton, FishButton } from '../../components/Button';
import { CatHead, HEAD_RATIO } from '../../components/cat/CatHead';
import type { CoatName } from '../../components/cat/coats';
import { PawButton } from '../../components/PawButton';
import { Txt } from '../../components/Txt';
import { PEACH } from '../../games/tangga/look';
import { figures } from '../../games/tangga/ui/Figures';
import { color } from '../../theme';

const FAINT = '#86BACB'; // paw prints still to come
const pages: { title: string; body: string; note?: string; coat: CoatName }[] = [
  { coat: 'oyen', title: 'Pick a spot', body: 'Start your staircase in any empty hole. It must join the palace. The ground is light green, dark green or gold, and that colour matters later.', note: 'Drag to turn the board. With two fingers, pinch to zoom, twist to spin and slide to move it.' },
  { coat: 'tompok', title: 'Build an arch', body: 'An arch covers 4 squares, with a foot at each end. Prop its feet on blocks. A tall block counts as 3. Never stand anything on its middle.' },
  { coat: 'putih', title: 'Climb higher', body: 'Each arch sits higher than the last. Turn corners, but never loop back. Top your last arch with a sprout the colour of the ground you started on.' },
  { coat: 'kelabu', title: 'Go shopping', body: 'Earn 1 credit per arch, plus 1 if your sprout alone is the highest of its colour. Buy cards of that colour or any-colour cards, one per pile. Unspent credits vanish.' },
  { coat: 'belang', title: 'Fill your shelf', body: 'Each turn your shelf brings 2 blocks and 1 arch. Any-colour cards give goods once, coloured cards bring more every turn. New cards fill free places first. After that a covered card stops delivering, but its bananas still count.' },
  { coat: 'siam', title: 'Bonus and Lotong', body: 'One unbroken stack of 5 blocks earns a bonus card, worth 4 bananas. A tall block counts as 3, arches never count. After a gold sprout you may move Lotong to a free arch end. He blocks it, and is worth 2 while he is your guest.' },
  { coat: 'oyen', title: 'Most bananas wins', body: 'When the tray runs short, finish the round. Most bananas wins, and Lotong’s host wins a tie.', note: 'Optional guests: the butterfly sits on the highest sprout, worth 2. The frog lends a tall block to use this turn, then costs 3 while he is yours.' },
];

/** How to play, told by seven cats. Swipe, or use the fish and the cat. */
export default function Learn() {
  const inset = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const still = useReducedMotion();
  const pager = useRef<ComponentRef<typeof ScrollView>>(null);
  const heading = useRef<number | null>(null); // the page a button is scrolling to
  const [n, setN] = useState(0);
  const [tall, setTall] = useState(0); // the pager's height, so every page fills it
  const last = n === pages.length - 1, w = Math.min(width, 640), cat = height < 720 ? 64 : 84;

  const show = (i: number) => {
    if (i === n) return;
    setN(i);
    AccessibilityInfo.announceForAccessibility(`${i + 1} of ${pages.length}. ${pages[i].title}`);
  };
  const go = (i: number) => {
    heading.current = i;
    show(i);
    pager.current?.scrollTo({ x: i * width, animated: !still });
  };
  const scrolled = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    const at = e.nativeEvent.contentOffset.x / width, i = Math.max(0, Math.min(pages.length - 1, Math.round(at)));
    if (heading.current === null) show(i);
    else if (Math.abs(at - heading.current) < 0.02) heading.current = null;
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
          {pages.map((x, i) => <PawPrint key={x.title} size={26} c={i <= n ? color.pandan : FAINT} style={{ transform: [{ rotate: '90deg' }, { translateX: i % 2 ? 6 : -6 }] }} />)}
        </View>
      </View>
      <ScrollView ref={pager} horizontal pagingEnabled showsHorizontalScrollIndicator={false} style={styles.pager}
        scrollEventThrottle={16} onLayout={(e) => setTall(e.nativeEvent.layout.height)} onScroll={scrolled} onScrollBeginDrag={() => { heading.current = null; }}>
        {pages.map((x, i) => {
          const on = i === n, { Art, label } = figures[i];
          return (
            <View key={x.title} style={{ width, height: tall }} aria-hidden={!on} accessibilityElementsHidden={!on} importantForAccessibility={on ? 'auto' : 'no-hide-descendants'}>
              {/* Only scrolls when a small phone meets large text. */}
              <ScrollView contentContainerStyle={[styles.sheet, { width: w }]} style={{ alignSelf: 'center', width: w }} alwaysBounceVertical={false}>
                <View style={styles.figure} accessible accessibilityRole="image" accessibilityLabel={label}><View style={StyleSheet.absoluteFill}><Art /></View></View>
                <View style={{ height: cat * HEAD_RATIO + 8, marginTop: -cat * 0.36, marginLeft: 14 }} pointerEvents="none">
                  <Pop up={on} duck={cat * 0.9} delay={120}><CatHead coat={x.coat} mood={i === pages.length - 1 ? 'happy' : 'awake'} size={cat} /></Pop>
                </View>
                <Bubble side="top" at={(14 + cat / 2) / (w - 32)}>
                  <Txt v="title" c={color.pandan} style={styles.title} accessibilityRole="header">{x.title}</Txt>
                  <Txt style={styles.body}>{x.body}</Txt>
                  {x.note && <Txt style={styles.note}>{x.note}</Txt>}
                </Bubble>
              </ScrollView>
            </View>
          );
        })}
      </ScrollView>
      <View style={[styles.dock, { width: w - 40 }]}>
        {n > 0 ? <FishButton title="Back" style={{ flex: 1 }} onPress={() => go(n - 1)} /> : <View style={{ flex: 1 }} />}
        <CatButton title={last ? 'Got it' : 'Next'} style={{ flex: 1.3 }} onPress={last ? leave : () => go(n + 1)} />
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
  figure: { flex: 1, minHeight: 140, maxHeight: 520 },
  title: { fontSize: 24, lineHeight: 30 },
  body: { marginTop: 2, lineHeight: 22 },
  note: { marginTop: 8, fontSize: 15, lineHeight: 19, color: color.inkSoft },
  dock: { flexDirection: 'row', alignItems: 'flex-end', gap: 12, height: 80 },
});
