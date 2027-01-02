import { router, useIsFocused, usePathname } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Image, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Path } from 'react-native-svg';
import { CatButton, FishButton } from '../components/Button';
import { PawButton } from '../components/PawButton';
import { Txt } from '../components/Txt';
import { Wobble } from '../components/Wobble';
import type { JellyScene } from '../games/kucing/three/scene';
import { JellyView } from '../games/kucing/ui/JellyView';
import { GAME_NAME } from '../games/kucing/name';
import { PEACH } from '../games/tangga/look';
import { NAGA_NAME, PARCH } from '../games/naga/look';
import { TANGGA_NAME } from '../games/tangga/name';
import { BLUSH, ULAR_NAME } from '../games/ular/look';
import { comingSoon } from '../home/games';
import { MysteryBox } from '../home/MysteryBox';
import { play } from '../lib/feedback';
import { useStore } from '../lib/store';
import { color } from '../theme';

const GAP = 10;

export default function Home() {
  const inset = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const { saved, tower, hill, race } = useStore();
  const focused = useIsFocused();
  const page = Math.min(width, 860) - 28;
  const cols = page > 560 ? 3 : 2;
  const tile = (page - GAP * (cols - 1)) / cols;
  const resume = !!saved, art = Math.min(page, 640);

  return (
    <ScrollView style={{ backgroundColor: color.table }} showsVerticalScrollIndicator={false}
      contentContainerStyle={{ paddingBottom: inset.bottom + 32, alignItems: 'center' }}>
      {/* Pulling down shows more table, not a gap */}
      <View style={{ position: 'absolute', top: -600, height: 600, left: 0, right: 0, backgroundColor: color.jade }} />
      <View style={{ width: '100%', backgroundColor: color.jade, paddingTop: inset.top + 6, alignItems: 'center' }}>
        <View style={[styles.header, { width: page }]}>
          <Wobble text="Papan" size={30} c={color.pandan} />
          <PawButton icon="settings" label="Settings" onPress={() => router.push('/settings')} />
        </View>
        <Wobble text={GAME_NAME} size={Math.min(78, page * 0.18)} c={color.paper} shade={color.pandan} style={{ width: page, justifyContent: 'center' }} />
        <Txt style={{ textAlign: 'center', marginTop: 8 }}>Drop a cat. Everyone nearby wobbles away.</Txt>
        <Stage width={Math.min(width, 560)} />
      </View>
      <Svg width="100%" height={46} viewBox="0 0 400 46" preserveAspectRatio="none" style={{ marginTop: -1 }}>
        <Path d="M0 0h400v14c-40 22-72 26-112 14S208 6 160 22 50 50 0 22Z" fill={color.jade} />
      </Svg>
      <View style={{ width: Math.min(page, 440), marginTop: -92, gap: 8 }}>
        <CatButton big still={!focused} title={resume ? 'Continue' : 'Play'} onPress={() => router.push(resume ? '/kucing/play' : '/kucing')} />
        {resume && <FishButton title="New game" style={{ width: 210, alignSelf: 'center' }} onPress={() => router.push('/kucing')} />}
      </View>

      <View style={{ width: page, marginTop: 30 }}>
        <View style={styles.tower}>
          <Wobble text={TANGGA_NAME} size={Math.min(58, page * 0.125)} c={color.paper} shade={color.pandan} style={{ justifyContent: 'center' }} />
          <Txt style={{ textAlign: 'center', marginTop: 6 }}>Build the jungle palace, one stair at a time.</Txt>
          <Image source={require('../../assets/tangga/hero.jpg')} accessible accessibilityLabel="A jungle palace of clay blocks and arches, with Lotong the leaf monkey on it" style={{ width: art, height: art / 1.12, alignSelf: 'center' }} />
        </View>
        <View style={{ width: Math.min(page, 440), alignSelf: 'center', marginTop: -64, gap: 8 }}>
          <CatButton big still coat="kelabu" title={tower ? 'Climb on' : 'Play'} onPress={() => router.push(tower ? '/tangga/play' : '/tangga')} />
          {tower && <FishButton title="New palace" style={{ width: 210, alignSelf: 'center' }} onPress={() => router.push('/tangga')} />}
        </View>
      </View>

      <View style={{ width: page, marginTop: 30 }}>
        <View style={[styles.tower, { backgroundColor: PARCH }]}>
          <Wobble text={NAGA_NAME} size={Math.min(66, page * 0.16)} c={color.paper} shade="#74539E" style={{ justifyContent: 'center' }} />
          <Txt style={{ textAlign: 'center', marginTop: 6 }}>Dig three caves. Fill them with dragons.</Txt>
          <Image source={require('../../assets/naga/hero.jpg')} accessible accessibilityLabel="A hill with three painted caves full of small dragons" style={{ width: art, height: art / 1.12, alignSelf: 'center' }} />
        </View>
        <View style={{ width: Math.min(page, 440), alignSelf: 'center', marginTop: -64, gap: 8 }}>
          <CatButton big still coat="belang" title={hill ? 'Explore on' : 'Play'} onPress={() => router.push(hill ? '/naga/play' : '/naga')} />
          {hill && <FishButton title="New hill" style={{ width: 210, alignSelf: 'center' }} onPress={() => router.push('/naga')} />}
        </View>
      </View>

      <View style={{ width: page, marginTop: 30 }}>
        <View style={[styles.tower, { backgroundColor: BLUSH }]}>
          <Wobble text={ULAR_NAME} size={Math.min(60, page * 0.135)} c={color.paper} shade="#A8433F" style={{ justifyContent: 'center' }} />
          <Txt style={{ textAlign: 'center', marginTop: 6 }}>Up the ladders. Mind the sleeping snakes.</Txt>
          <Image source={require('../../assets/ular/hero.jpg')} accessible accessibilityLabel="A patchwork quilt of 100 numbered squares, with stuffed snakes and little ladders lying on it and four kittens walking across" style={{ width: art, height: art / 1.12, alignSelf: 'center' }} />
        </View>
        <View style={{ width: Math.min(page, 440), alignSelf: 'center', marginTop: -64, gap: 8 }}>
          <CatButton big still coat="putih" title={race ? 'Race on' : 'Play'} onPress={() => router.push(race ? '/ular/play' : '/ular')} />
          {race && <FishButton title="New race" style={{ width: 210, alignSelf: 'center' }} onPress={() => router.push('/ular')} />}
        </View>
      </View>

      <Wobble text="More games coming soon" size={27} c={color.pandan} style={{ width: page, marginTop: 26, marginBottom: 12 }} />
      <View style={[styles.grid, { width: page }]}>
        {comingSoon.map((g, i) => <MysteryBox key={g.id} game={g} width={tile} index={i} />)}
      </View>
    </ScrollView>
  );
}

/** The two 3D cats, sitting right on the page. Poke them. */
function Stage({ width }: { width: number }) {
  const height = width * 0.86;
  const scene = useRef<JellyScene | null>(null), met = useRef(false);
  // A 3D view holds tens of megabytes, so it is let go while a game is open. Settings is a sheet over this page.
  const path = usePathname(), here = path === '/' || path === '/settings', [away, setAway] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => { setAway(!here); if (!here) scene.current = null; }, here ? 0 : 700);
    return () => clearTimeout(t);
  }, [here]);
  const onReady = useCallback((s: JellyScene) => {
    scene.current = s;
    const back = met.current; met.current = true;
    s.add('a', { owner: 0, kind: 'cat' }, -0.5, 0.05, { yaw: 0.35, ...(back ? {} : { y: 0.7, mode: 'drop' }) });
    s.add('b', { owner: 1, kind: 'kitten' }, 0.5, 0.18, { yaw: 0.55, ...(back ? {} : { y: 0.9, mode: 'drop' }) });
  }, []);

  // Poke whichever cat is under the finger.
  const poke = (x: number, y: number) => {
    const s = scene.current;
    if (!s) return;
    const p = s.pick(x / width, y / height);
    let best: [number, string] = [0.62, ''];
    for (const b of s.bodies.values()) { const d = Math.hypot(b.x - p.x, (b.z - p.z) * 0.6); if (d < best[0]) best = [d, b.id]; }
    const b = s.bodies.get(best[1]);
    if (b) { play('push'); s.poke(b, Math.sign(b.x - p.x || 1) * 0.7, -0.2); }
  };

  return (
    <View accessible accessibilityRole="image" accessibilityLabel="Two cats: Oyen, a ginger tabby, and Tompok, a black and white kitten"
      style={{ width, height }} onTouchStart={(e) => poke(e.nativeEvent.locationX, e.nativeEvent.locationY)}>
      {!away && <JellyView bg={color.jade} grid={false} onReady={onReady} style={StyleSheet.absoluteFill}
        camera={{ elevation: 0.42, fov: 0.32, halfWidth: 1.18, targetY: 0.4, targetZ: 0 }} />}
    </View>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', height: 60 },
  tower: { borderRadius: 36, overflow: 'hidden', backgroundColor: PEACH, paddingTop: 16 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: GAP, rowGap: 6 },
});
