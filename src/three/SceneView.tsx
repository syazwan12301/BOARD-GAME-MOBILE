import { useIsFocused } from 'expo-router';
import { GLView } from 'expo-gl';
import { useCallback, useEffect, useRef, useState } from 'react';
import { PixelRatio, StyleSheet, type StyleProp, type ViewStyle } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { Txt } from '../components/Txt';

/** CI's simulator build prints what the GPU says over the scene. Never set in a real build. */
const DEBUG = process.env.EXPO_PUBLIC_GL_DEBUG === '1';

export type GL = WebGL2RenderingContext & { endFrameEXP?: () => void };
export type Scene = { resize(w: number, h: number): void; step(dt: number): void; render(): void; /** Give GPU memory back; called once, when the view goes away. */ dispose?(): void };
type Props<T extends Scene> = {
  bg: string; make: (gl: GL) => T; onReady: (scene: T) => void;
  onFrame?: (scene: T) => void;
  /** Below 1, the picture is drawn that much smaller each way and stretched, to save memory on large screens. */
  scale?: number;
  style?: StyleProp<ViewStyle>;
};

/** Smooths edges. Dots on a 3x screen are so fine that two samples do, and take half the memory of four. */
const SAMPLES = PixelRatio.get() >= 3 ? 2 : 4;

/** Hosts a 3D scene and drives it every frame while its screen is in front. */
export function SceneView<T extends Scene>({ bg, make, onReady, onFrame, scale = 1, style }: Props<T>) {
  const focused = useIsFocused();
  const scene = useRef<T | null>(null);
  const gl = useRef<GL | null>(null);
  const frame = useRef(onFrame);
  useEffect(() => { frame.current = onFrame; });
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);
  const shown = useSharedValue(0), appear = useAnimatedStyle(() => ({ opacity: shown.value }));
  const [report, setReport] = useState('no context yet');

  const create = useCallback((ctx: unknown) => {
    const t0 = Date.now();
    try {
      gl.current = ctx as GL;
      scene.current = make(ctx as GL);
      onReady(scene.current);
      setReady(true);
      if (DEBUG) setReport(`${gl.current.getParameter(gl.current.RENDERER)} setup ${Date.now() - t0}ms err ${gl.current.getError()}`);
    } catch (e) {
      console.warn('3D scene failed to start', e);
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
        frame.current?.(s);
        const t0 = Date.now();
        s.render();
        if (!last) shown.set(withTiming(1, { duration: 180 }));
        // getError waits for the GPU, so a slow software renderer cannot fall minutes behind.
        if (DEBUG) {
          const err = g.getError(); frames++;
          if (frames === 1) { const ms = Date.now() - t0; setReport((r) => `${r} first ${ms}ms`); }
          if (err || frames % 10 === 0) setReport((r) => `${r.split('\n')[0]}\nframe ${frames}: ${Date.now() - t0}ms ${g.drawingBufferWidth}x${g.drawingBufferHeight} err ${err}`);
        }
      }
      last = now;
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [focused, ready, shown]);

  useEffect(() => () => { try { scene.current?.dispose?.(); } catch { /* the context went first and took it all along */ } scene.current = null; }, []);

  return (
    <Animated.View style={[{ backgroundColor: bg, overflow: 'hidden' }, style]} pointerEvents="none">
      {failed
        ? <Txt style={{ margin: 24 }}>The 3D table could not start on this device. Restart the app to try again.</Txt>
        : <Animated.View style={[StyleSheet.absoluteFill, appear]}><GLView style={DEBUG ? styles.tiny : scale < 1 ? [styles.tiny, { width: `${scale * 100}%`, height: `${scale * 100}%`, transform: [{ scale: 1 / scale }] }] : StyleSheet.absoluteFill} msaaSamples={DEBUG ? 0 : SAMPLES} onContextCreate={create} /></Animated.View>}
      {DEBUG && <Txt v="label" style={{ position: 'absolute', left: 8, right: 8, top: 0, fontSize: 12 }}>{report}</Txt>}
    </Animated.View>
  );
}
const styles = StyleSheet.create({
  // CI has no GPU: draw a quarter of the size each way and blow it up.
  tiny: { position: 'absolute', left: 0, top: 0, width: '25%', height: '25%', transformOrigin: '0% 0%', transform: [{ scale: 4 }] },
});
