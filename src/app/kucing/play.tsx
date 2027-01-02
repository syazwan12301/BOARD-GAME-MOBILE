import { router, useIsFocused } from 'expo-router';
import { useEffect, useMemo, useRef, useState } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { CatButton, FishButton } from '../../components/Button';
import { CatHead } from '../../components/cat/CatHead';
import { playerCoat } from '../../components/cat/coats';
import { PawButton } from '../../components/PawButton';
import { Wobble } from '../../components/Wobble';
import { chooseMove } from '../../games/kucing/ai';
import { applyMove, newGame } from '../../games/kucing/engine';
import type { Cell, GameState, Kind, Move } from '../../games/kucing/types';
import { Board } from '../../games/kucing/ui/Board';
import { Tray, TRAY_HEIGHT } from '../../games/kucing/ui/Tray';
import { usePlayback } from '../../games/kucing/ui/usePlayback';
import { play } from '../../lib/feedback';
import { getStore, setStore } from '../../lib/store';
import { color, playerColor } from '../../theme';

export default function Play() {
  const inset = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const focused = useIsFocused();
  const [first] = useState(() => getStore().saved ?? { state: newGame(0), mode: getStore().mode, level: getStore().level, history: [] });
  const { mode, level } = first;
  const [state, setState] = useState<GameState>(first.state);
  const [history, setHistory] = useState<GameState[]>(first.history);
  const [kind, setKind] = useState<Kind>('kitten');
  const [option, setOption] = useState(0);
  const { view, busy, run, reset } = usePlayback(first.state);

  const over = state.phase === 'over';
  const human = mode === 'duo' || state.turn === 0;
  const hand = view.hands[state.turn];
  const picked: Kind = hand[kind] > 0 ? kind : kind === 'kitten' ? 'cat' : 'kitten';
  const canAct = human && !busy && !over;

  const commit = (m: Move, from: GameState = state) => {
    const r = applyMove(from, m);
    const past = [...history, from].slice(-60);
    setHistory(past);
    setState(r.state);
    setOption(0);
    const done = r.state.phase === 'over';
    // Save the settled position first, so quitting mid-animation loses nothing.
    if (done && mode === 'bot') {
      const rec = getStore().record;
      setStore({ saved: null, record: { ...rec, [level]: { won: rec[level].won + (r.state.winner === 0 ? 1 : 0), played: rec[level].played + 1 } } });
    } else setStore({ saved: done ? null : { state: r.state, mode, level, history: past } });
    run(r.events, r.state, () => { if (done) play(mode === 'bot' && r.state.winner === 1 ? 'lose' : 'win'); });
  };

  // Bot turn: wait for the table to settle, then a beat so the move can be read.
  const latest = useRef(commit);
  useEffect(() => { latest.current = commit; });
  useEffect(() => {
    if (human || busy || over || !focused) return;
    const t = setTimeout(() => latest.current(chooseMove(state, level), state), 480);
    return () => clearTimeout(t);
  }, [human, busy, over, focused, state, level]);

  const undoTo = useMemo(() => {
    for (let i = history.length - 1; i >= 0; i--) if (mode === 'duo' || history[i].turn === 0) return i;
    return -1;
  }, [history, mode]);
  const undo = () => {
    const s = history[undoTo], past = history.slice(0, undoTo);
    setState(s); setHistory(past); setOption(0); reset(s);
    setStore({ saved: { state: s, mode, level, history: past } });
  };
  const again = () => {
    const s = newGame(0);
    setState(s); setHistory([]); setKind('kitten'); setOption(0); reset(s);
    setStore({ saved: { state: s, mode, level, history: [] } });
  };

  const growing = canAct && state.phase === 'grow';
  const options = state.growOptions;
  const marked = useMemo(() => (growing ? options[option] ?? [] : undefined), [growing, options, option]);
  const single = options[0]?.length === 1;
  const pick = (c: Cell) => {
    const hits = options.map((o, i) => (o.includes(c) ? i : -1)).filter((i) => i >= 0);
    if (!hits.length) return play('invalid');
    play('tap');
    setOption(hits[(hits.indexOf(option) + 1) % hits.length]);
  };

  const w = Math.min(width, 700);
  // A tablet lies between two people. A phone is passed from hand to hand, so there both sides read the same way up.
  const tablet = Math.min(width, height) >= 600;
  const chrome = inset.top + inset.bottom + 58 + TRAY_HEIGHT * 2 + 12;
  const boardH = Math.min(w * 1.3, height - chrome);

  const side = (p: 0 | 1) => {
    const turn = state.turn === p && !over;
    const person = mode === 'duo' || p === 0;
    const name = mode === 'duo' ? playerColor[p].name : p === 0 ? 'You' : 'Bot';
    const title = !turn ? name : !person ? 'Bot is thinking' : mode === 'bot' ? 'Your turn' : `${name}'s turn`;
    return (
      <Tray owner={p} hand={view.hands[p]} title={title} active={turn && canAct && state.phase === 'place'} waiting={turn && !person}
        selected={picked} onSelect={setKind} flipped={mode === 'duo' && p === 1 && tablet}
        grow={turn && growing ? {
          text: single ? 'Tap a kitten to grow up.' : 'Tap the three to graduate.',
          onConfirm: () => commit({ type: 'grow', option }),
        } : undefined} />
    );
  };

  const settled = over && !busy;
  const headline = state.winner === null ? '' : mode === 'duo' ? `${playerColor[state.winner].name} wins!` : state.winner === 0 ? 'You win!' : 'Bot wins';

  return (
    <View style={[styles.page, { paddingTop: inset.top + 4, paddingBottom: inset.bottom + 8 }]}>
      <View style={[styles.header, { width: w - 32 }]}>
        <PawButton icon="back" label="Leave game" onPress={() => router.back()} />
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <PawButton icon="undo" label="Undo" disabled={undoTo < 0 || busy || over || !human} onPress={undo} />
          <PawButton icon="settings" label="Settings" onPress={() => router.push('/settings')} />
        </View>
      </View>
      <View style={{ width: w - 32, height: TRAY_HEIGHT }}>
        {settled ? (
          <View style={styles.result} accessibilityLiveRegion="assertive">
            <CatHead coat={playerCoat[state.winner ?? 0]} mood="happy" size={96} />
            <Wobble text={headline} size={headline.length > 9 ? 38 : 50} c={color.paper} shade={color.pandan} />
          </View>
        ) : side(1)}
      </View>
      <View style={{ flex: 1, justifyContent: 'center' }}>
        <Board width={w} height={boardH} state={state} view={view}
          placing={canAct && state.phase === 'place' ? picked : null}
          onPlace={(cell) => commit({ type: 'place', cell, kind: picked })}
          onPick={growing ? pick : undefined} marked={marked} />
      </View>
      <View style={{ width: w - 32, height: TRAY_HEIGHT, justifyContent: 'flex-end' }}>
        {settled ? (
          <View style={styles.end}>
            <FishButton title="Home" style={{ flex: 1 }} onPress={() => router.dismissTo('/')} />
            <CatButton title="Rematch" style={{ flex: 1.45 }} onPress={again} />
          </View>
        ) : side(0)}
      </View>
    </View>
  );
}
const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: color.jade, alignItems: 'center' },
  header: { flexDirection: 'row', justifyContent: 'space-between', height: 58 },
  result: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 12 },
  end: { flexDirection: 'row', alignItems: 'flex-end', gap: 12, paddingBottom: 14 },
});
