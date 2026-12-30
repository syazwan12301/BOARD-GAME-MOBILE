import { useCallback, useEffect, useRef, useState } from 'react';
import { play } from '../../../lib/feedback';
import type { Cell, GameEvent, GameState, Kind, Piece } from '../types';

export type Sprite = {
  id: string; owner: 0 | 1; kind: Kind; cell: Cell;
  status: 'rest' | 'drop' | 'fall' | 'grow' | 'leave';
  dr: number; dc: number;
  bump: number; // increments when a push is resisted
};
export type HandCount = { kitten: number; cat: number };
export type View = { sprites: Sprite[]; hands: [HandCount, HandCount]; ripple: { cell: Cell; kind: Kind; key: number } | null; wins: Cell[] };

const count = (h: Piece[]): HandCount => ({
  kitten: h.filter((p) => p.kind === 'kitten').length,
  cat: h.filter((p) => p.kind === 'cat').length,
});
/** The cats that celebrate: the winning line, or every winner's cat when eight cats did it. */
const winners = (s: GameState): Cell[] =>
  s.phase !== 'over' || s.winLine.length ? s.winLine : s.board.flatMap((p, c) => (p?.owner === s.winner ? [c] : []));
export const viewOf = (s: GameState): View => ({
  sprites: s.board.flatMap((p, cell): Sprite[] => (p ? [{ ...p, cell, status: 'rest', dr: 0, dc: 0, bump: 0 }] : [])),
  hands: [count(s.hand[0]), count(s.hand[1])],
  ripple: null,
  wins: winners(s),
});

/** Turns the engine's event list into timed on-screen steps. The engine state is always already final. */
export function usePlayback(initial: GameState) {
  const [view, setView] = useState<View>(() => viewOf(initial));
  const [busy, setBusy] = useState(false);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  const splash = useRef(0);

  const clear = useCallback(() => { timers.current.forEach(clearTimeout); timers.current = []; }, []);
  useEffect(() => clear, [clear]);

  const reset = useCallback((s: GameState) => { clear(); setBusy(false); setView(viewOf(s)); }, [clear]);

  const run = useCallback((events: GameEvent[], final: GameState, done?: () => void) => {
    clear();
    setBusy(true);
    let t = 0;
    const at = (ms: number, fn: () => void) => { timers.current.push(setTimeout(fn, ms)); };
    const patch = (ids: string[], p: Partial<Sprite>) =>
      setView((v) => ({ ...v, sprites: v.sprites.map((s) => (ids.includes(s.id) ? { ...s, ...p } : s)) }));

    const placed = events.find((e) => e.type === 'placed');
    if (placed?.type === 'placed') {
      const { piece, cell } = placed;
      play(piece.kind === 'cat' ? 'dropBig' : 'drop');
      setView((v) => {
        const hands: [HandCount, HandCount] = [{ ...v.hands[0] }, { ...v.hands[1] }];
        hands[piece.owner][piece.kind] -= 1;
        return {
          ...v, hands, ripple: { cell, kind: piece.kind, key: ++splash.current },
          sprites: [...v.sprites, { ...piece, cell, status: 'drop', dr: 0, dc: 0, bump: 0 }],
        };
      });
      t = 210;
    }
    const shoves = events.filter((e) => e.type === 'pushed' || e.type === 'fell' || e.type === 'blocked');
    if (shoves.length) {
      const fell = shoves.filter((e) => e.type === 'fell');
      at(t, () => {
        if (shoves.some((e) => e.type === 'pushed')) play('push');
        if (fell.length) play('fall');
        setView((v) => ({
          ...v,
          sprites: v.sprites.map((s) => {
            const e = shoves.find((x) => x.piece.id === s.id);
            if (!e) return s;
            if (e.type === 'pushed') return { ...s, cell: e.to };
            if (e.type === 'fell') return { ...s, status: 'fall', dr: e.dr, dc: e.dc };
            return { ...s, bump: s.bump + 1 };
          }),
        }));
      });
      t += 420;
      if (fell.length) at(t, () => setView((v) => {
        const hands: [HandCount, HandCount] = [{ ...v.hands[0] }, { ...v.hands[1] }];
        fell.forEach((e) => { hands[e.piece.owner][e.piece.kind] += 1; });
        const gone = fell.map((e) => e.piece.id);
        return { ...v, hands, sprites: v.sprites.filter((s) => !gone.includes(s.id)) };
      }));
    } else if (placed) t += 200;

    for (const e of events) {
      if (e.type === 'grew') {
        const ids = e.pieces.map((p) => p.id);
        at(t + 60, () => { play('grow'); patch(ids, { status: 'grow', kind: 'cat' }); });
        at(t + 760, () => patch(ids, { status: 'leave' }));
        t += 1060;
      } else if (e.type === 'won') {
        at(t + 80, () => setView((v) => ({ ...v, wins: winners(final) })));
        t += 500;
      }
    }
    at(t, () => { setView((v) => ({ ...viewOf(final), ripple: v.ripple })); setBusy(false); done?.(); });
  }, [clear]);

  return { view, busy, run, reset };
}
