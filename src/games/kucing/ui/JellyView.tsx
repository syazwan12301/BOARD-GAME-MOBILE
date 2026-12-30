import { useIsFocused } from 'expo-router';
import { GLView } from 'expo-gl';
import { useCallback, useEffect, useRef, useState } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { Txt } from '../../../components/Txt';
import { JellyScene, type Camera, type GL } from '../three/scene';

/** CI's simulator build prints what the GPU says over the scene. Never set in a real build. */
const DEBUG = process.env.EXPO_PUBLIC_GL_DEBUG === '1';

type Props = {
  bg: string; grid: boolean; camera?: Camera;
  style?: StyleProp<ViewStyle>;
  onReady: (scene: JellyScene) => void;
};

/** Hosts a JellyScene and drives it every frame while its screen is in front. */
export function JellyView({ bg, grid, camera, style, onReady }: Props) {
  const focused = useIsFocused();
  const scene = useRef<JellyScene | null>(null);
  const gl = useRef<GL | null>(null);
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);
  const [report, setReport] = useState('no context yet');

  const create = useCallback((ctx: unknown) => {
    const t0 = Date.now();
    try {
      gl.current = ctx as GL;
      scene.current = new JellyScene(ctx as GL, { bg, grid, camera });
      onReady(scene.current);
      setReady(true);
      if (DEBUG) setReport(`${gl.current.getParameter(gl.current.RENDERER)} setup ${Date.now() - t0}ms err ${gl.current.getError()}`);
    } catch (e) {
      console.warn('Jelly scene failed to start', e);
      setFailed(true);
      setReport(String(e));
    }
    // The GL context is created once; later prop changes go through the scene object.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!focused || !ready) return;
    let raf = 0, last = 0, frames = 0;
    const tick = (now: number) => {
      const s = scene.current, g = gl.current;
      if (s && g) {
        s.resize(g.drawingBufferWidth, g.drawingBufferHeight);
        s.step(last ? (now - last) / 1000 : 1 / 60);
        const t0 = Date.now();
        s.render();
        if (DEBUG && (++frames < 4 || frames % 20 === 0)) {
          const px = new Uint8Array(4);
          g.readPixels(g.drawingBufferWidth >> 1, g.drawingBufferHeight >> 1, 1, 1, g.RGBA, g.UNSIGNED_BYTE, px);
          setReport((r) => `${r.split('\n')[0]}\nframe ${frames}: ${Date.now() - t0}ms ${g.drawingBufferWidth}x${g.drawingBufferHeight} err ${g.getError()} px ${[...px]} cats ${s.bodies.size}`);
        }
      }
      last = now;
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [focused, ready]);

  return (
    <View style={[{ backgroundColor: bg, overflow: 'hidden' }, style]} pointerEvents="none">
      {failed
        ? <Txt style={{ margin: 24 }}>The 3D table could not start on this device. Restart the app to try again.</Txt>
        : <GLView style={StyleSheet.absoluteFill} msaaSamples={4} onContextCreate={create} />}
      {DEBUG && <Txt v="label" style={{ position: 'absolute', left: 8, right: 8, bottom: 8 }}>{report}</Txt>}
    </View>
  );
}
