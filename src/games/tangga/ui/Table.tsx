import { useCallback, useEffect, useRef, useState } from 'react';
import { StyleSheet, View, type GestureResponderEvent } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withDelay, withRepeat, withSequence, withSpring, withTiming, type SharedValue } from 'react-native-reanimated';
import Svg, { Circle, Path } from 'react-native-svg';
import { PawPrint } from '../../../components/Box';
import { Press } from '../../../components/Press';
import { play } from '../../../lib/feedback';
import { SceneView } from '../../../three/SceneView';
import { color } from '../../../theme';
import { N } from '../engine';
import { PEACH } from '../look';
import { LEVEL, TowerScene } from '../three/scene';
import type { Piece, Spot, Tower } from '../types';

export type Marker = { id: string; at: Spot; label: string; kind: 'plate' | 'step' | 'join' | 'perch'; tint?: string; onPress: () => void };
type Props = { width: number; height: number; state: Tower; draft: Piece[]; markers: Marker[]; focus: Spot | null; onSettled?: () => void };

/** The 3D tray with finger-sized markers floating over it. Drag to walk round it, pinch to lean in. */
export function Table({ width, height, state, draft, markers, focus, onSettled }: Props) {
  const [scene, setScene] = useState<TowerScene | null>(null);
  const cam = useSharedValue<number[]>([]);
  const fresh = useRef(true), waiting = useRef(false), settled = useRef(onSettled);
  useEffect(() => { settled.current = onSettled; });

  const onReady = useCallback((s: TowerScene) => {
    s.onLand = (k) => play(k === 'bridge' ? 'bridge' : k === 'flower' ? 'bloom' : 'block');
    setScene(s);
  }, []);
  const onFrame = useCallback((s: TowerScene) => {
    const m = s.matrix(), old = cam.get();
    if (old.length !== 16 || m.some((v, i) => Math.abs(v - old[i]) > 1e-4)) cam.set(m);
    if (waiting.current && s.settled()) { waiting.current = false; settled.current?.(); }
  }, [cam]);

  useEffect(() => {
    if (!scene) return;
    scene.sync(state, draft, { still: fresh.current });
    fresh.current = false; waiting.current = true;
  }, [scene, state, draft]);
  useEffect(() => { scene?.lookAt(focus); }, [scene, focus]);
  const perched = state.lotong ? `${state.lotong.x},${state.lotong.y},${state.lotong.z}` : '';
  const seat = useRef(perched);
  useEffect(() => { if (seat.current !== perched) { seat.current = perched; play('hop'); } }, [perched]);

  const drag = useRef({ x: 0, gap: 0 });
  const read = (e: GestureResponderEvent) => {
    const t = e.nativeEvent.touches;
    return { x: t[0]?.pageX ?? e.nativeEvent.pageX, gap: t.length > 1 ? Math.hypot(t[0].pageX - t[1].pageX, t[0].pageY - t[1].pageY) : 0 };
  };
  const turn = (e: GestureResponderEvent) => {
    const now = read(e), was = drag.current;
    if (scene) {
      if (now.gap && was.gap) scene.pinch(now.gap / was.gap);
      else if (!now.gap && !was.gap) scene.turn(((now.x - was.x) / width) * 3.4);
    }
    drag.current = now;
  };

  return (
    <View style={{ width, height }} onStartShouldSetResponder={() => true} onMoveShouldSetResponder={() => true} onResponderTerminationRequest={() => false}
      onResponderGrant={(e) => { drag.current = read(e); }} onResponderMove={turn}
      accessibilityLabel="The tower on its tray. Drag to turn it.">
      <SceneView bg={PEACH} make={(gl) => new TowerScene(gl, { bg: PEACH })} onReady={onReady} onFrame={onFrame} style={StyleSheet.absoluteFill} />
      {scene && markers.map((m, i) => <Floating key={m.id} m={m} i={i} cam={cam} width={width} height={height} />)}
    </View>
  );
}

const HIT = 44, HALF = (N - 1) / 2;
function Floating({ m, i, cam, width, height }: { m: Marker; i: number; cam: SharedValue<number[]>; width: number; height: number }) {
  const x = m.at.x - HALF, y = m.at.y * LEVEL + 0.05, z = m.at.z - HALF;
  const pop = useSharedValue(0), pulse = useSharedValue(0);
  useEffect(() => {
    pop.value = withDelay(Math.min(i, 12) * 16, withSpring(1, { damping: 11, stiffness: 220 }));
    pulse.value = withRepeat(withSequence(withTiming(1, { duration: 620 }), withTiming(0, { duration: 620 })), -1);
  }, [i, pop, pulse]);
  const place = useAnimatedStyle(() => {
    const c = cam.value;
    if (c.length !== 16) return { opacity: 0 };
    const w = c[3] * x + c[7] * y + c[11] * z + c[15];
    const u = ((c[0] * x + c[4] * y + c[8] * z + c[12]) / w + 1) / 2, v = (1 - (c[1] * x + c[5] * y + c[9] * z + c[13]) / w) / 2;
    return { opacity: 1, transform: [{ translateX: u * width - HIT / 2 }, { translateY: v * height - HIT / 2 }, { scale: pop.value * (1 + pulse.value * 0.09) }] };
  });
  return (
    <Animated.View style={[styles.spot, place]}>
      <Press onPress={m.onPress} accessibilityLabel={m.label} style={styles.hit}>
        {m.kind === 'plate' ? (
          <Svg width={34} height={34} viewBox="0 0 34 34"><Circle cx={17} cy={17} r={10.5} fill={m.tint} stroke={color.paper} strokeWidth={4} /></Svg>
        ) : m.kind === 'perch' ? (
          <Svg width={30} height={36} viewBox="0 0 30 36"><Path d="M15 35C9 27 2 22 2 14a13 13 0 0 1 26 0c0 8-7 13-13 21Z" fill={color.pandan} stroke={color.paper} strokeWidth={3} /><Circle cx={15} cy={14} r={5} fill={color.bell} /></Svg>
        ) : (
          <View style={[styles.step, m.kind === 'join' && { backgroundColor: color.bell }]}><PawPrint size={21} /></View>
        )}
      </Press>
    </Animated.View>
  );
}
const styles = StyleSheet.create({
  spot: { position: 'absolute', left: 0, top: 0, width: HIT, height: HIT },
  hit: { width: HIT, height: HIT, alignItems: 'center', justifyContent: 'center' },
  step: { width: 36, height: 36, borderRadius: 18, backgroundColor: color.paper, alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: color.pandan },
});
