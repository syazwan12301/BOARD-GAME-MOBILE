import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { useAnimatedStyle, useDerivedValue, useReducedMotion, useSharedValue, type SharedValue } from 'react-native-reanimated';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';
import { coats, type CoatName } from '../../../components/cat/coats';
import { HomeView } from '../../../components/HomeView';
import { fadeIn } from '../../../components/motion';
import { Press } from '../../../components/Press';
import { play } from '../../../lib/feedback';
import { SceneView } from '../../../three/SceneView';
import { useGrip } from '../../../three/useGrip';
import { INK, PARCH, SHEET } from '../look';
import { HillScene, mouthAt, nestAt, spaceAt } from '../three/scene';
import type { Hill, Pick } from '../types';
import { Bits, Icon } from './Icon';

/** A place on the hill to tap: a space, the camp nests, or the mouth of a cave with what the walk costs. */
export type Mark = { id: string; at: { c: number; i: number } | 'nest' | { mouth: number }; eggs?: number; label: string; pick: Pick };
const HIT = 60;
type V3 = [number, number, number];
const whereIs = (m: Mark): V3 => { if (m.at === 'nest') { const [a, b] = [nestAt(0), nestAt(1)]; return [(a[0] + b[0]) / 2, 0.1, a[2]]; } if ('mouth' in m.at) { const p = mouthAt(m.at.mouth); return [p[0], p[1] + 0.35, p[2] - 0.75]; } const p = spaceAt(m.at.c, m.at.i); return [p[0], p[1] + 0.35, p[2]]; };
/** Where every button goes for a camera, pulled in from the sides so it can always be reached whole. */
function layOut(c: number[], spots: { id: string; wide: boolean; at: V3 }[], width: number): Record<string, [number, number, number]> {
  'worklet';
  const out: Record<string, [number, number, number]> = {};
  if (c.length !== 16) return out;
  for (const { id, wide, at: [x, y, z] } of spots) {
    const w = c[3] * x + c[7] * y + c[11] * z + c[15], px = ((c[0] * x + c[4] * y + c[8] * z + c[12]) / w + 1) / 2 * width;
    out[id] = [Math.min(width - 28, Math.max(28, px)), (1 - (c[1] * x + c[5] * y + c[9] * z + c[13]) / w) / 2, wide ? Math.max(1, (Math.hypot(c[0], c[4], c[8]) / w / 2) * width * 1.9 / HIT) : 1];
  }
  return out;
}

/** One player's hill in 3D: drag to turn, pinch to zoom, two fingers to move. Spaces that can be chosen are ringed. */
export function HillView({ width, height, hill, who, coat, marks, stand, onPick, onSettled }: { width: number; height: number; hill: Hill; who: number; coat: CoatName; marks: Mark[]; stand: { c: number; k: number } | null; onPick: (p: Pick) => void; onSettled?: () => void }) {
  const [scene, setScene] = useState<HillScene | null>(null);
  const cam = useSharedValue<number[]>([]), still = useReducedMotion(), first = useRef(true), waiting = useRef(false), settled = useRef(onSettled);
  useEffect(() => { settled.current = onSettled; });
  const spots = useMemo(() => marks.map((m) => ({ id: m.id, wide: m.at !== 'nest' && !('mouth' in m.at), at: whereIs(m) })), [marks]);
  const laid = useDerivedValue(() => layOut(cam.value, spots, width), [spots, width]);
  const onReady = useCallback((s: HillScene) => { s.onLand = (k) => play(k === 'dragon' ? 'dropBig' : k === 'egg' ? 'drop' : 'block'); s.reduceMotion = still; setScene(s); }, [still]);
  const onFrame = useCallback((s: HillScene) => {
    const m = s.matrix(), old = cam.get();
    if (old.length !== 16 || m.some((v, i) => Math.abs(v - old[i]) > 1e-4)) cam.set(m);
    if (waiting.current && s.settled()) { waiting.current = false; settled.current?.(); }
  }, [cam]);
  useEffect(() => { if (!scene) return; scene.sync(hill, who, coats[coat].fur, { still: first.current }); first.current = false; waiting.current = true; }, [scene, hill, who, coat]);
  const c = stand?.c ?? -1, k = stand?.k ?? 0;
  useEffect(() => { scene?.stand(c < 0 ? null : { c, k }); }, [scene, c, k]);
  useEffect(() => { scene?.light(marks.filter((m) => m.at !== 'nest' && !('mouth' in m.at)).map((m) => { const a = m.at as { c: number; i: number }; return spaceAt(a.c, a.i); })); }, [scene, marks]);
  const grip = useGrip(scene, width, height);
  return (
    <View {...grip.bind} style={{ width, height, overflow: 'hidden' }}>
      <SceneView bg={PARCH} make={(gl) => new HillScene(gl, { bg: PARCH })} onReady={onReady} onFrame={onFrame} style={StyleSheet.absoluteFill} />
      {scene && marks.map((m) => <Spot key={m.id} m={m} laid={laid} height={height} onPress={() => onPick(m.pick)} />)}
      {grip.moved && <Animated.View entering={fadeIn} pointerEvents="none" style={StyleSheet.absoluteFill}><Soften width={width} /><Soften width={width} foot /></Animated.View>}
      {grip.moved && <HomeView onPress={grip.home} />}
    </View>
  );
}
/** Lets a hill that is larger than its view melt into the page instead of ending at a line. */
function Soften({ width, foot }: { width: number; foot?: boolean }) {
  const id = foot ? 'hill-foot' : 'hill-head';
  return (
    <Svg width={width} height={28} style={[{ position: 'absolute', left: 0 }, foot ? { bottom: 0 } : { top: 0 }]}>
      <Defs><LinearGradient id={id} x1="0" y1={foot ? '1' : '0'} x2="0" y2={foot ? '0' : '1'}><Stop offset="0" stopColor={PARCH} stopOpacity="1" /><Stop offset="1" stopColor={PARCH} stopOpacity="0" /></LinearGradient></Defs>
      <Rect width={width} height={28} fill={`url(#${id})`} />
    </Svg>
  );
}
function Spot({ m, laid, height, onPress }: { onPress: () => void; m: Mark; laid: SharedValue<Record<string, [number, number, number]>>; height: number }) {
  const { id } = m, mouth = m.at !== 'nest' && 'mouth' in m.at;
  const place = useAnimatedStyle(() => { const at = laid.value[id]; return at ? { opacity: 1, transform: [{ translateX: at[0] - HIT / 2 }, { translateY: at[1] * height - HIT / 2 }, { scale: at[2] }] } : { opacity: 0 }; });
  return (
    <Animated.View style={[styles.spot, place]}>
      <Press onPress={onPress} accessibilityLabel={m.label} style={styles.hit}>
        {mouth ? (
          <Animated.View entering={fadeIn} style={styles.go}>
            <Icon name="walk" size={24} />
            <Bits size={15} bits={[{ icon: 'coin' }, ...Array.from({ length: m.eggs ?? 0 }, () => ({ icon: 'egg' as const }))]} />
          </Animated.View>
        ) : m.at === 'nest' ? <Animated.View entering={fadeIn} style={styles.nest} /> : null}
      </Press>
    </Animated.View>
  );
}
const styles = StyleSheet.create({
  spot: { position: 'absolute', left: 0, top: 0, width: HIT, height: HIT },
  hit: { width: HIT, height: HIT, alignItems: 'center', justifyContent: 'center' },
  go: { minWidth: 46, height: 50, borderRadius: 16, paddingHorizontal: 4, backgroundColor: SHEET, borderWidth: 2, borderColor: INK, alignItems: 'center', justifyContent: 'center' },
  nest: { width: 52, height: 44, borderRadius: 22, borderWidth: 3, borderColor: '#F7C24A' },
});
