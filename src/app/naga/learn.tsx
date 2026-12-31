import { router } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useRef, useState, type ComponentRef } from 'react';
import { AccessibilityInfo, ScrollView, StyleSheet, useWindowDimensions, View, type NativeScrollEvent, type NativeSyntheticEvent } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg from 'react-native-svg';
import type { CoatName } from '../../components/cat/coats';
import { fade } from '../../components/motion';
import { Txt } from '../../components/Txt';
import { demos, STAGE, Theatre } from '../../games/naga/ui/cinema/Demos';
import { GiltKey, Jewel, Medal, StoneKey, StonePaw } from '../../games/naga/ui/cinema/parts';
import { Far, Front, Full, Sky } from '../../games/naga/ui/cinema/Scenery';
import { night } from '../../games/naga/ui/night';
import { font } from '../../theme';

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
  const [run, setRun] = useState(0); // each replay of a demonstration
  const last = n === pages.length - 1, w = Math.min(width, 720), big = width >= 700, small = height < 720, cat = small ? 58 : 72;
  const look = { w: width, h: height, ledge: height * 0.62, u: Math.max(0.9, height / 760) };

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
    <View style={[styles.page, { paddingTop: inset.top + 4, paddingBottom: inset.bottom + 10 }]}>
      <StatusBar style="light" />
      <Full><Sky round={3} {...look} /><Far round={3} {...look} /><Far near round={3} {...look} /><Front side={0} {...look} /><Front side={1} {...look} /></Full>
      <View style={[styles.header, { width: w - 28 }]}>
        <StonePaw icon="back" label="Back" onPress={leave} />
        <View style={styles.trail} accessible accessibilityLabel={`Page ${n + 1} of ${pages.length}`}>
          {pages.map((x, i) => <Svg key={x.title} width={24} height={28} viewBox="-12 -14 24 28"><Jewel k={i === n ? 1.05 : 0.78} c={i === n ? night.giltLight : i < n ? night.gilt : '#6A5488'} /></Svg>)}
        </View>
      </View>
      <Animated.View style={[styles.pager, seen]}>
        <ScrollView ref={pager} horizontal pagingEnabled showsHorizontalScrollIndicator={false} style={styles.pager}
          scrollEventThrottle={16} onLayout={(e) => setTall(e.nativeEvent.layout.height)} onScroll={scrolled}>
          {pages.map((x, i) => <Page key={x.title} {...x} i={i} on={i === n} near={Math.abs(i - n) < 2} run={run} width={width} w={w} tall={tall} cat={cat} big={big} small={small} onAgain={() => setRun(run + 1)} />)}
        </ScrollView>
      </Animated.View>
      <View style={[styles.dock, { width: w - 32 }]}>
        {n > 0 ? <StoneKey title="Back" width={(w - 44) * 0.38} height={small ? 50 : 56} onPress={() => go(n - 1)} /> : <View />}
        <GiltKey title={last ? 'Got it' : 'Next'} width={(w - 44) * 0.62} height={small ? 50 : 56} onPress={last ? leave : () => go(n + 1)} />
      </View>
    </View>
  );
}

type PageProps = (typeof pages)[number] & { i: number; on: boolean; near: boolean; run: number; width: number; w: number; tall: number; cat: number; big: boolean; small: boolean; onAgain: () => void };
/** One rule: a demonstration on its stage, and a cat telling it. */
function Page({ title, body, note, coat, i, on, near, run, width, w, tall, cat, big, small, onAgain }: PageProps) {
  const [room, setRoom] = useState(0); // height left for the demonstration
  const { Play, label } = demos[i], scale = Math.min((w - 32) / STAGE.w, room / STAGE.h, 2);
  return (
    <View style={{ width, height: tall }} aria-hidden={!on} accessibilityElementsHidden={!on} importantForAccessibility={on ? 'auto' : 'no-hide-descendants'}>
      {/* Only scrolls when a small phone meets large text. */}
      <ScrollView contentContainerStyle={[styles.sheet, { width: w }]} style={{ alignSelf: 'center', width: w }} alwaysBounceVertical={false}>
        <View style={styles.figure} accessible accessibilityRole="image" accessibilityLabel={label} onLayout={(e) => setRoom(e.nativeEvent.layout.height)}>
          {near && room > 0 && <Theatre on={on} run={run} scale={scale}><Play /></Theatre>}
        </View>
        <View style={styles.teller}>
          <View pointerEvents="none"><Medal coat={coat} mood={i === pages.length - 1 ? 'happy' : 'awake'} size={cat} gem={night.teal} /></View>
          <StonePaw icon="again" label="Play again" onPress={onAgain} />
        </View>
        <View style={[styles.scroll, { minHeight: big ? 190 : small ? 158 : 168 }]}>
          <View pointerEvents="none" style={styles.edge} />
          <Txt v="title" c="#5B2A55" style={[styles.title, big && styles.bigTitle]} accessibilityRole="header">{title}</Txt>
          <Txt c={night.ink} style={[styles.body, big && styles.bigBody]}>{body}</Txt>
          {note && <Txt c="#5C4A5E" style={[styles.note, big && styles.bigNote]}>{note}</Txt>}
        </View>
      </ScrollView>
    </View>
  );
}
const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: night.sky, alignItems: 'center' },
  header: { flexDirection: 'row', alignItems: 'center', gap: 14, height: 58 },
  trail: { flex: 1, flexDirection: 'row', justifyContent: 'space-between', paddingRight: 4 },
  pager: { flex: 1, alignSelf: 'stretch' },
  sheet: { flexGrow: 1, justifyContent: 'center', paddingHorizontal: 16, paddingTop: 6, paddingBottom: 10 },
  figure: { flex: 1, minHeight: 150, maxHeight: 620, alignItems: 'center', justifyContent: 'center' },
  teller: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-end', marginBottom: -16, paddingHorizontal: 12, zIndex: 1 },
  scroll: { backgroundColor: night.parch, borderRadius: 14, borderWidth: 2.5, borderColor: night.gilt, borderBottomWidth: 6, borderBottomColor: night.giltDark, paddingHorizontal: 18, paddingTop: 20, paddingBottom: 12 },
  edge: { position: 'absolute', left: 4, right: 4, top: 4, bottom: 3, borderRadius: 9, borderWidth: 1, borderColor: '#C9A46A' },
  title: { fontFamily: font.display, fontSize: 24, lineHeight: 30 },
  body: { marginTop: 2, lineHeight: 23 },
  bigTitle: { fontSize: 32, lineHeight: 40 },
  bigBody: { fontSize: 22, lineHeight: 31 },
  bigNote: { fontSize: 18, lineHeight: 24 },
  note: { marginTop: 8, fontSize: 15, lineHeight: 20 },
  dock: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, height: 72 },
});
