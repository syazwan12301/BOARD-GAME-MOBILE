import { useCallback, useEffect, useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';
import { PawButton } from '../../../components/PawButton';
import { SceneView } from '../../../three/SceneView';
import { useGrip, type Touch } from '../../../three/useGrip';
import { spot } from '../board';
import { BLUSH, crew } from '../look';
import { QuiltScene } from '../three/scene';

/** The 3D board and the fingers on it. Tapping the die is the same as the roll button. */
export function Quilt({ width, height, at, onReady, onDie }: { width: number; height: number; at: number[]; onReady: (s: QuiltScene) => void; onDie?: () => void }) {
  const [scene, setScene] = useState<QuiltScene | null>(null), still = useReducedMotion();
  const ready = useCallback((s: QuiltScene) => { setScene(s); onReady(s); }, [onReady]);
  useEffect(() => { scene?.quiet(still); }, [scene, still]);
  const touch = useMemo((): Touch | undefined => (onDie && scene ? { down: (u, v) => scene.onDie(u, v), slide: () => {}, up: onDie, cancel: () => {} } : undefined), [onDie, scene]);
  const { bind, moved, home, onFrame } = useGrip(scene, width, height, touch);
  const label = `The board. ${at.map((n, i) => `${crew[i].name} ${n ? `is on ${n}, ${spot(n).z > 0 ? 'lower' : 'upper'} half` : 'waits at the start'}.`).join(' ')}`;
  return (
    <View style={{ width, height }}>
      <View {...bind} style={StyleSheet.absoluteFill} accessible accessibilityRole="image" accessibilityLabel={label}>
        <SceneView bg={BLUSH} make={(gl) => new QuiltScene(gl)} onReady={ready} onFrame={onFrame} style={StyleSheet.absoluteFill} />
      </View>
      {moved && <View style={{ position: 'absolute', right: 14, top: 0 }}><PawButton icon="centre" label="Straighten the board" onPress={home} /></View>}
    </View>
  );
}
