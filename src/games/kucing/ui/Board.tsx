import { useCallback, useEffect, useRef, useState } from 'react';
import { StyleSheet, View, type GestureResponderEvent } from 'react-native';
import { play } from '../../../lib/feedback';
import { color, playerColor } from '../../../theme';
import { previewPlace } from '../engine';
import type { JellyScene } from '../three/scene';
import type { Cell, GameState, Kind } from '../types';
import { JellyView } from './JellyView';
import type { View as PlayView } from './usePlayback';

const rowOf = (c: Cell) => Math.floor(c / 6);
const colOf = (c: Cell) => c % 6;
const HELD = 'held';

type Props = {
  width: number;
  height: number;
  state: GameState;
  view: PlayView;
  /** Kind about to be placed, or null when this board does not accept placement. */
  placing: Kind | null;
  onPlace: (cell: Cell) => void;
  /** Tapping while choosing which cats grow. */
  onPick?: (cell: Cell) => void;
  marked?: Cell[];
  /** Tutorial: the only square that accepts a cat. */
  target?: Cell | null;
};

export function Board({ width, height, state, view, placing, onPlace, onPick, marked, target = null }: Props) {
  const [scene, setScene] = useState<JellyScene | null>(null);
  const [hover, setHover] = useState<Cell | null>(null);
  const hoverRef = useRef<Cell | null>(null);
  const bumps = useRef(new Map<string, number>());
  const onReady = useCallback((s: JellyScene) => setScene(s), []);

  const active = !!placing || !!onPick;
  const allowed = (c: Cell) => state.board[c] === null && (target === null || target === c);
  const showing = placing && hover !== null && allowed(hover) ? hover : null;
  const origin = useRef({ x: 0, y: 0 });

  const cellAt = (e: GestureResponderEvent): Cell | null => {
    if (!scene) return null;
    const p = scene.pick((e.nativeEvent.pageX - origin.current.x) / width, (e.nativeEvent.pageY - origin.current.y) / height);
    const c = Math.floor(p.x + 3), r = Math.floor(p.z + 3);
    return c >= 0 && c < 6 && r >= 0 && r < 6 ? r * 6 + c : null;
  };
  const move = (c: Cell | null) => { if (c !== hoverRef.current) { hoverRef.current = c; setHover(c); } };
  const commit = (c: Cell) => { if (placing) { if (allowed(c)) onPlace(c); else play('invalid'); } else onPick?.(c); };
  const release = () => { const c = hoverRef.current; move(null); if (c !== null) commit(c); };

  // Mirror the playback view into the soft-body scene.
  useEffect(() => {
    if (!scene) return;
    const lean = new Map<string, { dr: number; dc: number }>();
    if (showing !== null && placing) {
      for (const e of previewPlace(state, showing, placing)) {
        if (e.type === 'pushed') lean.set(e.piece.id, { dr: rowOf(e.to) - rowOf(e.from), dc: colOf(e.to) - colOf(e.from) });
        if (e.type === 'fell') lean.set(e.piece.id, e);
      }
    }
    const keep = new Set<string>();
    for (const s of view.sprites) {
      keep.add(s.id);
      const x = colOf(s.cell) - 2.5, z = rowOf(s.cell) - 2.5;
      let b = scene.bodies.get(s.id);
      if (b && s.status === 'rest' && (b.mode === 'fall' || b.mode === 'leave')) { scene.bodies.delete(s.id); b = undefined; }
      if (!b) {
        const look = { owner: s.owner, kind: s.kind };
        const held = scene.bodies.get(HELD);
        if (s.status === 'drop') {
          b = scene.add(s.id, look, x, z, held ? { y: held.y, vy: -1.5, bx: held.bx, bz: held.bz, mode: 'drop' } : { y: 0.95, vy: -3, mode: 'drop' });
          if (held) scene.bodies.delete(HELD);
        } else b = scene.add(s.id, look, x, z);
        bumps.current.set(s.id, s.bump);
      }
      const l = lean.get(s.id);
      b.tx = x + (l?.dc ?? 0) * 0.27; b.tz = z + (l?.dr ?? 0) * 0.27;
      if (b.kind !== s.kind) { // three small ones melt up into big ones
        const grew = s.kind === 'cat';
        b.kind = s.kind;
        if (grew) { b.scale = 0.5; b.vs = 9; b.jig = 1.4; b.vsy = 5; scene.spray(b, 8, 1.8); }
      }
      if (s.bump !== bumps.current.get(s.id)) { bumps.current.set(s.id, s.bump); b.vsy -= 5; b.jig = 0.9; }
      if (s.status === 'fall' && b.mode !== 'fall') { b.mode = 'fall'; b.vx = s.dc * 3.6; b.vz = s.dr * 3.6; b.vy = 3.4; b.vsy = 4; }
      if (s.status === 'leave' && b.mode !== 'leave') { b.mode = 'leave'; b.age = 0; b.vy = 5.5; b.vsy = 6; b.tz += s.owner === 0 ? 2.4 : -2.4; }
      const w = view.wins.indexOf(s.cell);
      if (w >= 0 && b.mode === 'rest') { b.mode = 'win'; b.age = 0.95 - (w % 3) * 0.15; }
      if (w < 0 && b.mode === 'win') b.mode = 'rest';
    }
    for (const b of scene.bodies.values()) {
      if (b.id !== HELD && !keep.has(b.id) && b.mode !== 'fall' && b.mode !== 'leave') scene.bodies.delete(b.id);
    }
    const held = scene.bodies.get(HELD);
    if (showing !== null && placing) {
      const x = colOf(showing) - 2.5, z = rowOf(showing) - 2.5;
      if (held && held.owner === state.turn && held.kind === placing) { held.tx = x; held.tz = z; }
      else scene.add(HELD, { owner: state.turn, kind: placing }, x, z, { y: 0.35, mode: 'held', scale: 0.6 });
    } else if (held) scene.bodies.delete(HELD);
  }, [scene, view, showing, placing, state]);

  useEffect(() => {
    if (!scene) return;
    const cells = marked?.length ? marked : showing !== null ? [showing] : target !== null && placing ? [target] : [];
    const set = (amp: number) => { scene.marks = cells.map((c) => ({ x: colOf(c) - 2.5, z: rowOf(c) - 2.5, owner: state.turn, amp })); };
    set(1);
    if (target === null || showing !== null || !cells.length) return;
    const t0 = Date.now();
    const t = setInterval(() => set(0.5 + 0.5 * Math.cos((Date.now() - t0) / 260)), 33);
    return () => clearInterval(t);
  }, [scene, marked, showing, target, placing, state.turn]);

  return (
    <View
      style={{ width, height }}
      onStartShouldSetResponder={() => active}
      onMoveShouldSetResponder={() => active}
      onResponderTerminationRequest={() => false}
      onResponderGrant={(e) => {
        // Children ignore touches, so locationX/Y is relative to this view.
        origin.current = { x: e.nativeEvent.pageX - e.nativeEvent.locationX, y: e.nativeEvent.pageY - e.nativeEvent.locationY };
        move(cellAt(e));
      }}
      onResponderMove={(e) => move(cellAt(e))}
      onResponderRelease={release}
      onResponderTerminate={() => move(null)}>
      <JellyView bg={color.jade} grid onReady={onReady} style={StyleSheet.absoluteFill} />
      {/* VoiceOver: one element per square, roughly over its 3D position */}
      <View pointerEvents="none" style={StyleSheet.absoluteFill}>
        {scene && state.board.map((p, c) => {
          const at = scene.project(colOf(c) - 2.5, rowOf(c) - 2.5);
          return (
          <View key={c} accessible accessibilityRole={active ? 'button' : 'text'}
            accessibilityLabel={`Row ${rowOf(c) + 1}, column ${colOf(c) + 1}, ${p ? `${playerColor[p.owner].name} ${p.kind}` : 'empty'}${marked?.includes(c) ? ', selected' : ''}`}
            accessibilityActions={[{ name: 'activate' }]}
            onAccessibilityAction={() => commit(c)}
            style={{ position: 'absolute', width: width * 0.13, height: width * 0.11, left: width * (at.u - 0.065), top: height * at.v - width * 0.055 }} />
          );
        })}
      </View>
    </View>
  );
}
