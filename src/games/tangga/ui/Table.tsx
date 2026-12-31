import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { StyleSheet, View, type GestureResponderEvent } from 'react-native';
import Animated, { useAnimatedStyle, useDerivedValue, useReducedMotion, useSharedValue, type SharedValue } from 'react-native-reanimated';
import Svg, { Circle, Defs, LinearGradient, Path, Rect, Stop } from 'react-native-svg';
import { PawPrint } from '../../../components/Box';
import { CatHead } from '../../../components/cat/CatHead';
import { HomeView } from '../../../components/HomeView';
import { fadeIn } from '../../../components/motion';
import { Press } from '../../../components/Press';
import { play } from '../../../lib/feedback';
import { SceneView } from '../../../three/SceneView';
import { useGrip } from '../../../three/useGrip';
import { color } from '../../../theme';
import { N } from '../engine';
import { crew, PEACH } from '../look';
import { LEVEL, TowerScene } from '../three/scene';
import type { Piece, Spot, Tower } from '../types';

export type Marker = { id: string; at: Spot; label: string; kind: 'plate' | 'step' | 'join' | 'perch'; onPress: () => void };
/** Where a player last built, kept in sight until whoever is next has started. */
export type Flag = { by: number; at: Spot };
type Props = { width: number; height: number; state: Tower; draft: Piece[]; markers: Marker[]; flags: Flag[]; onSettled?: () => void };
type Laid = Record<string, [x: number, y: number, scale: number]>;

const HIT = 44, HALF = (N - 1) / 2, EDGE = 28, APART = 32;
const spotOf = (m: Marker) => ({ id: m.id, hole: m.kind === 'plate', x: m.at.x - HALF, y: m.at.y * LEVEL + 0.05, z: m.at.z - HALF });
/** Where every button goes for a camera `c`: on its spot, whole when near the edge, and beside its neighbour instead of over it. */
function layOut(c: number[], spots: ReturnType<typeof spotOf>[], width: number, height: number): Laid {
  'worklet';
  const out: Laid = {}, free: [number, number, number][] = [];
  if (c.length !== 16) return out;
  for (const { id, hole, x, y, z } of spots) {
    const w = c[3] * x + c[7] * y + c[11] * z + c[15];
    const px = ((c[0] * x + c[4] * y + c[8] * z + c[12]) / w + 1) / 2 * width, py = (1 - (c[1] * x + c[5] * y + c[9] * z + c[13]) / w) / 2 * height;
    // Up close a hole is wider than a finger, and all of it should answer.
    const at: [number, number, number] = [px, py, hole ? Math.max(1, (Math.hypot(c[0], c[4], c[8]) / w / 2) * width * 1.5 / HIT) : 1];
    out[id] = at;
    if (hole) continue;
    if (py > -8 && py < height + 8) at[1] = Math.min(height - HIT / 2, Math.max(HIT / 2, py));
    free.push(at);
  }
  for (let n = 0; n < 4; n++) for (let i = 0; i < free.length; i++) for (let j = 0; j < i; j++) {
    const a = free[i], b = free[j], dx = a[0] - b[0], dy = a[1] - b[1], short = APART - Math.hypot(dx, dy);
    if (short <= 0) continue;
    // Straight above each other they part sideways, otherwise along the line between them.
    const len = Math.hypot(dx, dy), ux = len > 1 && Math.abs(dx) > 4 ? dx / len : 0.9, uy = len > 1 ? dy / len : 0.4;
    a[0] += ux * short / 2; b[0] -= ux * short / 2; a[1] += uy * short / 2; b[1] -= uy * short / 2;
  }
  return out;
}

/** The 3D tray with finger-sized buttons over it. Holes are lit in the ground itself, so theirs show nothing. See useGrip for what fingers do. */
export function Table({ width, height, state, draft, markers, flags, onSettled }: Props) {
  const [scene, setScene] = useState<TowerScene | null>(null);
  const cam = useSharedValue<number[]>([]);
  const fresh = useRef(true), waiting = useRef(false), settled = useRef(onSettled), still = useReducedMotion();
  useEffect(() => { settled.current = onSettled; });
  const spots = useMemo(() => markers.map(spotOf), [markers]);
  const laid = useDerivedValue(() => layOut(cam.value, spots, width, height), [spots, width, height]);

  const onReady = useCallback((s: TowerScene) => {
    s.onLand = (k) => play(k === 'bridge' ? 'bridge' : k === 'flower' ? 'bloom' : 'block');
    s.reduceMotion = still;
    setScene(s);
  }, [still]);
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
  useEffect(() => {
    const holes = markers.filter((m) => m.kind === 'plate').map((m) => m.at);
    scene?.setHoles(holes.length ? holes : null);
  }, [scene, markers]);
  const perched = state.lotong ? `${state.lotong.x},${state.lotong.y},${state.lotong.z}` : '';
  const seat = useRef(perched);
  useEffect(() => { if (seat.current !== perched) { seat.current = perched; play('hop'); } }, [perched]);

  const grip = useGrip(scene, width, height);
  /** Buttons overlap on a small board, so a tap goes to whichever is nearest, not to the one drawn last. */
  const tap = (m: Marker, e: GestureResponderEvent) => {
    const { pageX, pageY } = e.nativeEvent;
    if (!scene || !grip.bind.ref.current) return m.onPress();
    grip.bind.ref.current.measure((_x, _y, _w, _h, left, top) => {
      const at = layOut(scene.matrix(), spots, width, height), far = (o: Marker) => Math.hypot(at[o.id][0] - (pageX - left), at[o.id][1] - (pageY - top));
      // Screen readers and keyboards press without a real place.
      if (!(far(m) < HIT)) return m.onPress();
      markers.reduce((best, o) => (far(o) < far(best) ? o : best), m).onPress();
    });
  };

  return (
    <View {...grip.bind} style={{ width, height, overflow: 'hidden' }}>
      <SceneView bg={PEACH} make={(gl) => new TowerScene(gl, { bg: PEACH })} onReady={onReady} onFrame={onFrame} style={StyleSheet.absoluteFill} />
      {scene && markers.map((m) => <Floating key={m.id} m={m} laid={laid} onPress={(e) => tap(m, e)} />)}
      {scene && flags.map((f) => <Badge key={`${f.by}:${f.at.x},${f.at.z},${f.at.y}`} f={f} cam={cam} width={width} height={height} />)}
      {grip.moved && <Animated.View entering={fadeIn} pointerEvents="none" style={StyleSheet.absoluteFill}><Soften width={width} /><Soften width={width} foot /></Animated.View>}
      {grip.moved && <HomeView onPress={grip.home} />}
    </View>
  );
}

/** Lets a board that is larger than its view melt into the page instead of ending at a line. */
function Soften({ width, foot }: { width: number; foot?: boolean }) {
  const id = foot ? 'table-foot' : 'table-head';
  return (
    <Svg width={width} height={EDGE} style={[{ position: 'absolute', left: 0 }, foot ? { bottom: 0 } : { top: 0 }]}>
      <Defs><LinearGradient id={id} x1="0" y1={foot ? '1' : '0'} x2="0" y2={foot ? '0' : '1'}><Stop offset="0" stopColor={PEACH} stopOpacity="1" /><Stop offset="1" stopColor={PEACH} stopOpacity="0" /></LinearGradient></Defs>
      <Rect width={width} height={EDGE} fill={`url(#${id})`} />
    </Svg>
  );
}

/** A small portrait over a staircase: this one is new, and this is who built it. */
function Badge({ f, cam, width, height }: { f: Flag; cam: SharedValue<number[]>; width: number; height: number }) {
  const x = f.at.x - HALF, y = (f.at.y + 1.6) * LEVEL, z = f.at.z - HALF;
  const place = useAnimatedStyle(() => {
    const at = layOut(cam.value, [{ id: 'flag', hole: false, x, y, z }], width, height).flag;
    return at ? { opacity: 1, transform: [{ translateX: at[0] - HIT / 2 }, { translateY: at[1] - HIT / 2 }] } : { opacity: 0 };
  });
  return (
    <Animated.View pointerEvents="none" style={[styles.spot, styles.hit, place]}>
      <Animated.View entering={fadeIn} style={styles.badge}><CatHead still coat={crew[f.by].coat} size={20} /></Animated.View>
    </Animated.View>
  );
}

function Floating({ m, laid, onPress }: { m: Marker; laid: SharedValue<Laid>; onPress: (e: GestureResponderEvent) => void }) {
  const { id } = m, hole = m.kind === 'plate';
  const place = useAnimatedStyle(() => {
    const at = laid.value[id];
    return at ? { opacity: 1, transform: [{ translateX: at[0] - HIT / 2 }, { translateY: at[1] - HIT / 2 }, { scale: at[2] }] } : { opacity: 0 };
  });
  return (
    <Animated.View style={[styles.spot, place]}>
      <Press onPress={onPress} accessibilityLabel={m.label} style={styles.hit}>
        {!hole && (
          <Animated.View entering={fadeIn}>
            {m.kind === 'perch' ? (
              <Svg width={30} height={36} viewBox="0 0 30 36"><Path d="M15 35C9 27 2 22 2 14a13 13 0 0 1 26 0c0 8-7 13-13 21Z" fill={color.pandan} stroke={color.paper} strokeWidth={3} /><Circle cx={15} cy={14} r={5} fill={color.bell} /></Svg>
            ) : <View style={[styles.step, m.kind === 'join' && { backgroundColor: color.bell }]}><PawPrint size={20} /></View>}
          </Animated.View>
        )}
      </Press>
    </Animated.View>
  );
}
const styles = StyleSheet.create({
  spot: { position: 'absolute', left: 0, top: 0, width: HIT, height: HIT },
  hit: { width: HIT, height: HIT, alignItems: 'center', justifyContent: 'center' },
  badge: { width: 28, height: 28, borderRadius: 14, backgroundColor: color.paper, alignItems: 'center', justifyContent: 'center' },
  step: { width: 34, height: 34, borderRadius: 17, backgroundColor: color.paper, alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: color.pandan },
});
