import { router } from 'expo-router';
import { useCallback, useRef } from 'react';
import { ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Button } from '../components/Button';
import { IconButton } from '../components/IconButton';
import { Txt } from '../components/Txt';
import type { JellyScene } from '../games/kucing/three/scene';
import { JellyView } from '../games/kucing/ui/JellyView';
import { GAME_NAME } from '../games/kucing/name';
import { comingSoon } from '../home/games';
import { play } from '../lib/feedback';
import { useStore } from '../lib/store';
import { color, radius } from '../theme';

const GAP = 14;

export default function Home() {
  const inset = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const { saved } = useStore();
  const page = Math.min(width, 860) - 40;
  const cols = page > 560 ? 3 : 2;
  const tile = (page - GAP * (cols - 1)) / cols;

  return (
    <ScrollView
      contentContainerStyle={{ paddingTop: inset.top + 8, paddingBottom: inset.bottom + 32, alignItems: 'center' }}
      style={{ backgroundColor: color.table }}>
      <View style={{ width: page }}>
        <View style={styles.header}>
          <Txt v="title" c={color.pandan} accessibilityRole="header">Papan</Txt>
          <IconButton icon="settings" label="Settings" onPress={() => router.push('/settings')} />
        </View>

        <View style={styles.grid}>
          <Featured width={page} resume={!!saved} />
          <Txt v="heading" style={{ width: page, marginTop: 14 }} accessibilityRole="header">More games coming soon</Txt>
          {comingSoon.map(({ id, title, tint, Art }) => (
            <View key={id} accessible accessibilityLabel={`${title}, coming soon`}
              style={[styles.tile, { width: tile, backgroundColor: tint }]}>
              <View style={{ height: tile * 0.76 }}><Art width="100%" height="100%" /></View>
              <View style={styles.caption}><Txt v="label" numberOfLines={2}>{title}</Txt></View>
            </View>
          ))}
        </View>
      </View>
    </ScrollView>
  );
}

function Featured({ width, resume }: { width: number; resume: boolean }) {
  const height = Math.min(470, width * 1.16);
  const scene = useRef<JellyScene | null>(null);
  const onReady = useCallback((s: JellyScene) => {
    scene.current = s;
    s.add('a', { owner: 0, kind: 'cat' }, -0.46, 0.05, { yaw: 0.22, y: 1.6, mode: 'drop' });
    s.add('b', { owner: 1, kind: 'kitten' }, 0.42, 0.28, { yaw: -0.2, y: 2.6, mode: 'drop' });
  }, []);

  // Poke whichever cat is under the finger.
  const poke = (x: number, y: number) => {
    const s = scene.current;
    if (!s) return;
    const p = s.pick(x / width, y / height + 0.08);
    let best: [number, string] = [0.62, ''];
    for (const b of s.bodies.values()) { const d = Math.hypot(b.x - p.x, (b.z - p.z) * 0.6); if (d < best[0]) best = [d, b.id]; }
    const b = s.bodies.get(best[1]);
    if (b) { play('push'); s.poke(b, Math.sign(b.x - p.x || 1) * 0.7, -0.2); }
  };

  return (
    <View style={[styles.featured, { width, height }]}>
      <View accessible accessibilityRole="image" accessibilityLabel="Two cats: Oyen, a ginger tabby, and Tompok, a black and white kitten"
        style={StyleSheet.absoluteFill}
        onTouchStart={(e) => poke(e.nativeEvent.locationX, e.nativeEvent.locationY)}>
        <JellyView bg={color.jade} grid={false} onReady={onReady} style={StyleSheet.absoluteFill}
          camera={{ elevation: 0.42, fov: 0.32, halfWidth: 1.32, targetY: 0.76, targetZ: 0 }} />
      </View>
      <View style={{ padding: 22 }} pointerEvents="none">
        <Txt v="hero" c={color.pandan}>{GAME_NAME}</Txt>
        <Txt c={color.ink}>Drop a cat. Everyone nearby wobbles away.</Txt>
      </View>
      <View style={styles.cta}>
        <Button title={resume ? 'Continue' : 'Play'} style={{ flex: 1 }} onPress={() => router.push(resume ? '/kucing/play' : '/kucing')} />
        {resume && <Button kind="plain" title="New game" style={{ flex: 1 }} onPress={() => router.push('/kucing')} />}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', height: 56, marginBottom: 6 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: GAP },
  featured: { borderRadius: radius.l + 4, overflow: 'hidden', backgroundColor: color.jade },
  cta: { position: 'absolute', left: 16, right: 16, bottom: 16, flexDirection: 'row', gap: 10 },
  tile: { borderRadius: radius.m, overflow: 'hidden' },
  caption: { backgroundColor: color.paper, minHeight: 44, paddingHorizontal: 14, paddingVertical: 10, justifyContent: 'center' },
});
