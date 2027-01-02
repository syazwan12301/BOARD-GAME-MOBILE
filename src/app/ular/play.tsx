import { router, useIsFocused } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Platform, StyleSheet, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Bubble } from '../../components/Bubble';
import { CatButton, FishButton } from '../../components/Button';
import { CatHead } from '../../components/cat/CatHead';
import { PawButton } from '../../components/PawButton';
import { Txt } from '../../components/Txt';
import { Wobble } from '../../components/Wobble';
import { die, newRace, roll } from '../../games/ular/engine';
import { BLUSH, crew } from '../../games/ular/look';
import type { QuiltScene } from '../../games/ular/three/scene';
import type { Race } from '../../games/ular/types';
import { Quilt } from '../../games/ular/ui/Quilt';
import { buzz, play } from '../../lib/feedback';
import { getStore, setStore } from '../../lib/store';
import { color, font } from '../../theme';

export default function Play() {
  const inset = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const focused = useIsFocused();
  const [state, setState] = useState<Race>(() => getStore().race ?? newRace(['person', 'bot'], getStore().sixes));
  const [shown, setShown] = useState(state); // what the board has finished showing
  const [busy, setBusy] = useState(false);
  const [said, setSaid] = useState('');
  const scene = useRef<QuiltScene | null>(null), live = useRef(state);

  const people = state.seats.filter((s) => s === 'person').length;
  const name = (i: number) => (people === 1 && state.seats[i] === 'person' ? 'You' : crew[i].name);
  const over = shown.phase === 'over', turn = busy ? state.last!.who : state.turn, mine = state.seats[turn] === 'person';

  const onReady = useCallback((s: QuiltScene) => { scene.current = s; s.sync(live.current.at, live.current.turn); }, []);
  const say = (line: string) => { setSaid(line); if (Platform.OS === 'ios') AccessibilityInfo.announceForAccessibility(line); };

  const go = () => {
    if (busy || over) return;
    const next = roll(state, die()), s = next.last!, who = name(s.who), You = who === 'You';
    // Save where it ends first, so leaving half way loses nothing.
    live.current = next; setState(next); setBusy(true); setStore({ race: next.phase === 'over' ? null : next });
    const after = () => {
      setShown(next); setBusy(false); scene.current?.turnTo(next.phase === 'over' ? -1 : next.turn);
      if (next.phase === 'over') play(people && next.seats[s.who] === 'bot' ? 'lose' : 'win');
      else if (s.kind === 'order' && next.phase === 'play') say(`${name(next.turn)} rolled highest. ${name(next.turn) === 'You' ? 'You go' : `${name(next.turn)} goes`} first.`);
      else if (s.kind === 'order' && next.order.left.length < state.order.left.length) say(`A tie for highest. ${next.order.left.map(name).join(' and ')} roll again.`);
      else if (s.kind === 'order' && next.order.n.every((n, i) => n === null || !next.order.left.includes(i)) && next.turn === next.order.left[0]) say('A tie. Roll again.');
      else if (s.kind !== 'order' && s.again) say(`${who} rolled a six. Roll again!`);
    };
    const tell = {
      rolled: () => {
        play('block');
        say(s.kind === 'stay' ? `${who} rolled ${s.n}. Only ${100 - s.from} will do, so ${You ? 'you stay' : `${who} stays`}.` : `${who} rolled ${s.n}.`);
      },
      meet: () => {
        if (s.kind === 'ladder') { play('grow'); say(`A ladder! Up to ${s.end}.`); }
        if (s.kind === 'snake') { play('fall'); say(`Oh no, a snake. Down to ${s.end}.`); }
      },
      hop: (kind: 'walk' | 'rung') => { if (kind === 'walk') play('hop'); else { play('bridge'); buzz('tick'); } },
      done: after,
    };
    setSaid('');
    if (scene.current) scene.current.run(s, tell); else { tell.rolled(); after(); }
  };

  // Bots roll by themselves, with a beat to read what just happened.
  const latest = useRef(go);
  useEffect(() => { latest.current = go; });
  useEffect(() => {
    if (busy || over || mine || !focused) return;
    const t = setTimeout(() => latest.current(), said.length > 24 ? 1300 : 650);
    return () => clearTimeout(t);
  }, [busy, over, mine, focused, said, state]);

  const again = () => {
    const s = newRace(state.seats, state.sixes);
    live.current = s; setState(s); setShown(s); setBusy(false); setSaid(''); setStore({ race: s }); scene.current?.sync(s.at, s.turn);
  };
  const tapDie = useCallback(() => latest.current(), []);

  const w = Math.min(width, 700), wide = width >= 700, low = height < 700, champ = state.turn;
  const head = low || (state.seats.length > 3 && !wide) ? 40 : wide ? 64 : 50, dock = head + (low ? 142 : 170);
  const waiting = state.phase === 'order' ? 'Everyone rolls once. Highest goes first.' : mine ? (name(turn) === 'You' ? 'Your turn.' : `${name(turn)}’s turn.`) : `${name(turn)} is next.`;
  const space = height - inset.top - inset.bottom - 58 - dock - 12;
  return (
    <View style={[styles.page, { paddingTop: inset.top + 4, paddingBottom: inset.bottom + 8 }]}>
      <View style={[styles.header, { width: w - 32 }]}>
        <PawButton icon="back" label="Leave game" onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))} />
        {over && <Wobble text={name(champ) === 'You' ? 'You win!' : `${name(champ)} wins!`} size={34} c={color.paper} shade="#A8433F" />}
        <PawButton icon="settings" label="Settings" onPress={() => router.push('/settings')} />
      </View>
      <Quilt width={width} height={space} at={shown.at} onReady={onReady} onDie={mine && !busy && !over ? tapDie : undefined} />
      <View style={{ width: w - 32, height: dock, justifyContent: 'flex-end' }}>
        <View style={styles.row}>
          {state.seats.map((seat, i) => {
            const on = !over && i === turn, order = shown.phase === 'order', n = order ? shown.order.n[i] : shown.at[i];
            return (
              <View key={i} style={[styles.seat, on && { backgroundColor: color.paper }]} accessible accessibilityLabel={`${name(i)}${on ? ', rolling' : ''}. ${order ? (n ? `Rolled ${n}` : 'Not rolled yet') : n ? `On ${n}` : 'At the start'}`}>
                <CatHead still coat={crew[i].coat} mood={over ? (i === champ ? 'happy' : 'sleep') : on ? 'awake' : 'look'} size={head} />
                <View>
                  <Txt maxFontSizeMultiplier={1.1} style={styles.name}>{seat === 'bot' ? 'Bot' : name(i) === 'You' ? 'You' : crew[i].name}</Txt>
                  <Txt maxFontSizeMultiplier={1.1} style={[styles.at, low && { fontSize: 21, lineHeight: 25 }]}>{order ? n ?? '–' : n || 'Start'}</Txt>
                </View>
              </View>
            );
          })}
        </View>
        {over ? (
          <View style={styles.end}>
            <FishButton title="Home" style={{ flex: 1 }} onPress={() => router.dismissTo('/')} />
            <CatButton title="Rematch" coat={crew[champ].coat} style={{ flex: 1.45 }} onPress={again} />
          </View>
        ) : (
          <>
            <Bubble at={(turn + 0.5) / state.seats.length} side="top" style={{ marginTop: 9, paddingVertical: low ? 6 : 9 }}>
              <Txt maxFontSizeMultiplier={1.15} numberOfLines={1} adjustsFontSizeToFit style={styles.line} accessibilityLiveRegion="polite">{said || (busy ? ' ' : waiting)}</Txt>
            </Bubble>
            <View style={{ marginTop: low ? 2 : 8, opacity: mine && !busy ? 1 : 0.4 }} pointerEvents={mine && !busy ? 'auto' : 'none'}>
              <CatButton still title="Roll" coat={crew[turn].coat} style={{ width: Math.min(300, w - 32), alignSelf: 'center' }} onPress={go} />
            </View>
          </>
        )}
      </View>
    </View>
  );
}
const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: BLUSH, alignItems: 'center' },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', height: 58 },
  row: { flexDirection: 'row', gap: 4 },
  seat: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 5, borderRadius: 20, paddingVertical: 5 },
  name: { fontSize: 13, lineHeight: 15, fontFamily: font.bold },
  at: { fontFamily: font.display, fontSize: 23, lineHeight: 28 },
  line: { textAlign: 'center', fontFamily: font.bold, fontSize: 17, lineHeight: 23 },
  end: { flexDirection: 'row', alignItems: 'flex-end', gap: 12, paddingTop: 12, paddingBottom: 14 },
});
