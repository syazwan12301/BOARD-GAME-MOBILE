import { useCallback, useRef, useState, type ComponentRef } from 'react';
import type { GestureResponderEvent, View } from 'react-native';
import { Grip, type Board3D, type Finger } from './orbit';

/** A finger may wander this far, in points, and still count as a tap. */
const SLOP = 9;
/** Resting this long, in ms, before moving means aiming a piece, not turning the board. */
const REST = 350;

/** What a single resting finger does on boards that take touches anywhere, not only on buttons. */
export type Touch = {
  /** Returns false to leave the finger to the camera. */
  down: (u: number, v: number) => boolean;
  slide: (u: number, v: number) => void;
  up: () => void;
  cancel: () => void;
};

/**
 * The same hands for every board: drag to turn and tilt, pinch to zoom, twist to spin, two fingers to carry.
 * Spread `bind` on the view around the scene. Buttons inside it keep their taps and give way to drags.
 */
export function useGrip(scene: Board3D | null, width: number, height: number, touch?: Touch) {
  const ref = useRef<ComponentRef<typeof View>>(null);
  const origin = useRef({ x: 0, y: 0 });
  const first = useRef({ x: 0, y: 0, at: 0 });
  const mode = useRef<'idle' | 'press' | 'aim' | 'camera'>('idle');
  const grip = useRef(new Grip());
  const [moved, setMoved] = useState(false);
  /** The camera at rest, for anything laid over the scene without following every frame. */
  const [rest, setRest] = useState<number[] | null>(null);

  const locate = () => ref.current?.measure((_x, _y, _w, _h, x, y) => { if (x !== undefined) origin.current = { x, y }; });
  const fingers = (e: GestureResponderEvent): Finger[] => {
    const t = e.nativeEvent.touches, list = t?.length ? [...t].sort((a, b) => Number(a.identifier) - Number(b.identifier)) : [e.nativeEvent];
    return list.map((f) => ({ x: f.pageX - origin.current.x, y: f.pageY - origin.current.y }));
  };
  const strayed = (e: GestureResponderEvent) => Math.hypot(e.nativeEvent.pageX - first.current.x, e.nativeEvent.pageY - first.current.y) > SLOP;
  const many = (e: GestureResponderEvent) => (e.nativeEvent.touches?.length ?? 1) > 1;
  const camera = (f: Finger[]) => { mode.current = 'camera'; grip.current.start(f); };

  const bind = {
    ref,
    onLayout: locate,
    // Seen before any button gets it, so a drag can start on one.
    onStartShouldSetResponderCapture: (e: GestureResponderEvent) => {
      if (many(e)) return true;
      locate();
      first.current = { x: e.nativeEvent.pageX, y: e.nativeEvent.pageY, at: e.nativeEvent.timestamp };
      return false;
    },
    onMoveShouldSetResponderCapture: (e: GestureResponderEvent) => many(e) || strayed(e),
    onStartShouldSetResponder: () => true,
    onResponderTerminationRequest: () => false,
    onResponderGrant: (e: GestureResponderEvent) => {
      const f = fingers(e);
      if (touch && f.length === 1 && !strayed(e) && touch.down(f[0].x / width, f[0].y / height)) mode.current = 'press';
      else camera(f);
    },
    onResponderMove: (e: GestureResponderEvent) => {
      const f = fingers(e);
      if (mode.current === 'press' || mode.current === 'aim') {
        if (f.length > 1) { touch?.cancel(); camera(f); return; }
        if (mode.current === 'press') {
          if (!strayed(e)) return;
          if (e.nativeEvent.timestamp - first.current.at < REST) { touch?.cancel(); camera(f); return; }
          mode.current = 'aim';
        }
        touch?.slide(f[0].x / width, f[0].y / height);
        return;
      }
      if (!scene || mode.current !== 'camera') return;
      grip.current.move(scene, f, width, height);
      setMoved(scene.view.moved);
    },
    onResponderRelease: () => {
      const was = mode.current;
      mode.current = 'idle';
      if (was === 'press' || was === 'aim') touch?.up();
      else if (scene) { setMoved(scene.view.moved); setRest(scene.matrix()); }
    },
    onResponderTerminate: () => { mode.current = 'idle'; touch?.cancel(); },
  };
  /** Give this to the scene's frame loop. */
  const onFrame = useCallback((s: Board3D) => { if (s.view.landed()) setRest(s.matrix()); }, []);
  const home = () => { scene?.view.home(); setMoved(false); };
  return { bind, moved, rest, home, onFrame };
}
