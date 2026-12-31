import { router, useIsFocused } from 'expo-router';
import { useEffect, useMemo, useRef, useState } from 'react';
import { ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import Animated, { FadeIn, SlideInDown, SlideOutDown } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Bubble } from '../../components/Bubble';
import { CatButton, FishButton } from '../../components/Button';
import { CatHead } from '../../components/cat/CatHead';
import { PawButton } from '../../components/PawButton';
import { Press } from '../../components/Press';
import { Txt } from '../../components/Txt';
import { Wobble } from '../../components/Wobble';
import { decide, finish, pickPerch, think } from '../../games/tangga/ai';
import { build, canInvite, canStart, collect, DX, DZ, gridOf, income, inside, invite, leaveLotong, N, newTower, perches, plan, rest, score, seatLotong, shop, SPAN, tintAt, winners, type Plan } from '../../games/tangga/engine';
import { crew, PEACH, tints } from '../../games/tangga/look';
import type { Dir, Path, Spot, Tower } from '../../games/tangga/types';
import { Browse, Delivery, Shop } from '../../games/tangga/ui/Counter';
import { BlockIcon, BridgeIcon, TallIcon } from '../../games/tangga/ui/Figures';
import { Goods, Points } from '../../games/tangga/ui/OrderCard';
import { FrogFace } from '../../games/tangga/ui/FrogFace';
import { Table, type Marker } from '../../games/tangga/ui/Table';
import { play } from '../../lib/feedback';
import { getStore, setStore } from '../../lib/store';
import { color, font } from '../../theme';

const NONE: Plan['pieces'] = [];
/** Every way on from here that the hand can pay for: the lowest bridge each way, and any that lands on the tower. */
function waysOn(s: Tower, path: Path): { path: Path; at: Spot; join: boolean }[] {
  const now = plan(s, path), out: { path: Path; at: Spot; join: boolean }[] = [];
  const g = gridOf({ ...s, pieces: [...s.pieces, ...now.pieces] });
  for (const d of [0, 1, 2, 3] as Dir[]) {
    const x = now.end.x + DX[d] * SPAN, z = now.end.z + DZ[d] * SPAN;
    if (!inside(x, z)) continue;
    let low = false;
    for (let y = now.end.y; y < now.end.y + 16; y++) {
      const p = { ...path, steps: [...path.steps, { d, y }] }, t = plan(s, p);
      if (t.fault && t.fault !== 'loose') continue;
      const lands = y > 0 && g[((y - 1) * N + z) * N + x] > 0;
      if (!low || lands) out.push({ path: p, at: { x, z, y: y + 1 }, join: t.attached });
      low = true;
    }
  }
  return out;
}

export default function Play() {
  const inset = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const focused = useIsFocused();
  const [first] = useState(() => getStore().tower ?? { state: newTower(['person', 'bot']), level: getStore().level });
  const { level } = first;
  const [state, setState] = useState<Tower>(first.state);
  const [path, setPath] = useState<Path | null>(null);
  const [save, setSave] = useState(false); // build with single blocks and keep the tall ones
  const [browsing, setBrowsing] = useState(false);
  const [news, setNews] = useState('');
  const [stuckAt, setStuckAt] = useState<Tower | null>(null);

  const me = state.players[state.turn], person = me.seat === 'person', over = state.phase === 'over';
  const solo = state.players.filter((p) => p.seat === 'person').length === 1;
  const name = (i: number) => (solo && state.players[i].seat === 'person' ? 'You' : crew[i].name);
  const building = person && state.phase === 'build', stuck = stuckAt === state;

  const commit = (s: Tower) => {
    setState(s); setPath(null); setSave(false);
    setStore({ tower: s.phase === 'over' ? null : { state: s, level } });
    if (s.phase === 'over') play(!solo || s.players[winners(s)[0]].seat === 'person' ? 'win' : 'lose');
  };

  // A bot builds, gives everyone time to watch it land, then shops and seats Lotong in one go.
  const act = useRef(commit);
  useEffect(() => { act.current = commit; });
  useEffect(() => {
    if (person || over || !focused) return;
    const t = setTimeout(() => {
      if (state.phase === 'build') {
        const idea = decide(state, level);
        setNews(idea ? `${crew[state.turn].name} built ${idea.path.steps.length} ${idea.path.steps.length === 1 ? 'arch' : 'arches'}${idea.from.invited ? ' with the frog' : ''}.` : `${crew[state.turn].name} had nowhere to build.`);
        act.current(idea ? build(idea.from, idea.path) : rest(state));
      } else if (state.phase === 'lotong') act.current(seatLotong(state, pickPerch(state)));
      else {
        const before = me.slots.flat().length, s = finish(state, level), took = s.players[state.turn].slots.flat().length - before;
        if (took) setNews(`${crew[state.turn].name} took ${took === 1 ? 'a card' : `${took} cards`}.`);
        act.current(s);
      }
    }, state.phase === 'build' ? 900 : 1700);
    return () => clearTimeout(t);
  }, [person, over, focused, state, level, me]);

  // Skipping is only for when truly nothing fits, so look before offering it.
  useEffect(() => {
    if (!building) return;
    const t = setTimeout(() => { if (!think(state, 'easy')) setStuckAt(state); }, 60);
    return () => clearTimeout(t);
  }, [building, state]);

  const draft = useMemo(() => (building && path ? plan(state, path) : null), [building, path, state]);
  const step = (p: Path) => { play('tap'); setPath(p); };
  const markers = useMemo((): Marker[] => {
    if (browsing) return [];
    if (person && state.phase === 'lotong') return perches(state).map((at) => ({ id: `p${at.x},${at.y},${at.z}`, at, kind: 'perch', label: `Seat Lotong on level ${at.y}, column ${at.x / SPAN + 1}, row ${at.z / SPAN + 1}`, onPress: () => act.current(seatLotong(state, at)) }));
    if (!building || stuck) return [];
    if (!path) {
      const g = gridOf(state), out: Marker[] = [];
      for (let z = 0; z < N; z += SPAN) for (let x = 0; x < N; x += SPAN) if (canStart(state, g, x, z)) {
        const t = tints[tintAt(state.map, x, z)];
        out.push({ id: `s${x},${z}`, at: { x, z, y: 0 }, kind: 'plate', tint: t.base, label: `Start on ${t.name.toLowerCase()} ground, column ${x / SPAN + 1}, row ${z / SPAN + 1}`, onPress: () => step({ x, z, save, steps: [] }) });
      }
      return out;
    }
    return waysOn(state, path).map((w) => ({ id: `w${w.at.x},${w.at.y},${w.at.z}`, at: w.at, kind: w.join ? 'join' : 'step', label: `Arch to column ${w.at.x / SPAN + 1}, row ${w.at.z / SPAN + 1}, level ${w.at.y}${w.join ? ', joins the palace' : ''}`, onPress: () => step(w.path) }));
  }, [browsing, person, building, stuck, state, path, save]);

  /** Lift or lower the last bridge to the next level that works. */
  const shift = (by: 1 | -1): Path | null => {
    const last = path?.steps.at(-1);
    if (!path || !last) return null;
    for (let y = last.y + by; y >= 0 && y < last.y + 16; y += by) {
      const p = { ...path, steps: [...path.steps.slice(0, -1), { d: last.d, y }] }, f = plan(state, p).fault;
      if (!f || f === 'loose') return p;
    }
    return null;
  };
  const higher = building ? shift(1) : null, lower = building ? shift(-1) : null;
  const undo = () => path && setPath(path.steps.length ? { ...path, steps: path.steps.slice(0, -1) } : null);
  const hint = () => { const i = think(state, 'normal'); if (i) step(i.path); };

  const ready = !!draft && !draft.fault;
  const credits = draft && path ? path.steps.length : 0;
  const say = !building
    ? person && state.phase === 'lotong' ? 'Gold calls Lotong. Seat him on an arch end to block it, or let him be.' : person ? '' : state.phase === 'build' && !news ? `${crew[state.turn].name} is thinking.` : news
    : stuck ? 'Nothing fits this turn. Take your delivery and wait.'
    : !path ? 'Pick a hole to start from. Its ground decides which cards you can take.'
    : !path.steps.length ? markers.some((m) => m.kind === 'join') ? 'Now an arch. A yellow paw lands on the palace.' : 'Now an arch. Climb on until one lands on the palace.'
    : ready ? `${credits} ${credits === 1 ? 'arch' : 'arches'}, joined to the palace. Climb on, or finish it.`
    : draft?.fault === 'loose' ? 'Not joined yet. Land on the palace, or lift this arch.'
    : draft?.fault === 'hand' ? 'You do not have the pieces for that.'
    : 'No room for a sprout here. Climb on or go back.';

  const w = Math.min(width, 700), pad = 16, sheetW = Math.min(w, 560) - 32;
  const left = draft ? { block: me.hand.block - draft.cost.block, bridge: me.hand.bridge - draft.cost.bridge, tall: me.hand.tall - draft.cost.tall } : me.hand;
  const counter = person && !over && (state.phase === 'shop' || state.phase === 'collect');
  const focus = useMemo(() => (draft ? draft.end : null), [draft]);
  const tableH = Math.max(260, height - inset.top - inset.bottom - 66 - (over ? 300 : 214));

  return (
    <View style={[styles.page, { paddingTop: inset.top + 4, paddingBottom: inset.bottom + 8 }]}>
      <View style={[styles.header, { width: w - pad * 2 }]}>
        <PawButton icon="back" label="Leave game" onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))} />
        <View style={styles.crew}>
          {state.players.map((_, i) => {
            const on = i === state.turn && !over;
            return (
              <View key={i} accessible accessibilityLabel={`${name(i)}: ${score(state, i)} bananas${on ? ', building now' : ''}`} style={{ alignItems: 'center', opacity: on || over ? 1 : 0.75 }}>
                <CatHead coat={crew[i].coat} mood={on ? 'awake' : 'sleep'} size={on ? 46 : 38} />
                <View style={[styles.score, on && { backgroundColor: color.paper }]}><Points n={score(state, i)} size={15} /></View>
              </View>
            );
          })}
        </View>
        <PawButton icon="settings" label="Settings" onPress={() => router.push('/settings')} />
      </View>

      <View style={{ flex: 1, justifyContent: 'center' }}>
        <Table width={width} height={tableH} state={state} draft={draft?.pieces ?? NONE} markers={markers} focus={focus} />
        {state.ending && !over && <View style={styles.last} pointerEvents="none"><Txt v="label" c={color.paper}>Last round</Txt></View>}
      </View>

      {over ? <Result state={state} name={name} width={w - pad * 2} onAgain={() => { setNews(''); commit(newTower(state.players.map((p) => p.seat), state.guests, (state.map + 1) % 4)); }} /> : (
        <View style={{ width: Math.min(w, 560) - pad * 2, height: 206, justifyContent: 'flex-end', gap: 8 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, flex: 1 }}>
            <CatHead coat={crew[state.turn].coat} mood={ready ? 'happy' : person ? 'awake' : 'look'} size={64} />
            {!!say && <Bubble side="left" at={0.5} style={{ flex: 1, paddingVertical: 8, paddingHorizontal: 14 }}><Txt style={{ fontSize: 16, lineHeight: 21 }} accessibilityLiveRegion="polite">{say}</Txt></Bubble>}
          </View>
          <View style={styles.basket}>
            {([['block', BlockIcon, 'blocks'], ['bridge', BridgeIcon, 'arches'], ['tall', TallIcon, 'tall blocks']] as const).map(([k, Icon, label]) => (
              k === 'tall' && building && path && me.hand.tall > 0 ? (
                <Press key={k} quiet onPress={() => { play('tap'); setSave(!save); setPath({ ...path, save: !save }); }} style={[styles.stock, styles.keep, save && { backgroundColor: color.bell }]}
                  accessibilityLabel={`${left[k]} ${label}. ${save ? 'Keeping them' : 'Using them'}`} accessibilityHint="Chooses whether tall blocks may be used" accessibilityState={{ selected: save }}>
                  <Icon size={28} /><View><Txt maxFontSizeMultiplier={1} style={[styles.count, { lineHeight: 22 }]}>{left[k]}</Txt><Txt maxFontSizeMultiplier={1} style={{ fontSize: 12, lineHeight: 13 }}>{save ? 'keep' : 'use'}</Txt></View>
                </Press>
              ) : <View key={k} style={styles.stock} accessible accessibilityLabel={`${left[k]} ${label}`}><Icon size={28} /><Txt maxFontSizeMultiplier={1.1} style={styles.count}>{left[k]}</Txt></View>
            ))}
            {building && canInvite(state) && <Press onPress={() => { play('hop'); const s = invite(state); setState(s); setStore({ tower: { state: s, level } }); }} style={styles.frog} accessibilityLabel="Ask the frog" accessibilityHint="Lends you a tall block now, and costs 3 bananas while he is yours"><FrogFace size={34} /></Press>}
            <View style={styles.each} accessible accessibilityLabel="Every turn"><Txt maxFontSizeMultiplier={1} style={{ fontSize: 12, lineHeight: 14 }}>every turn</Txt><Goods gift={income(me)} size={17} /></View>
          </View>
          <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 6, height: 74 }}>
            {building && stuck ? <CatButton title="Take delivery" coat={crew[state.turn].coat} style={{ flex: 1 }} onPress={() => commit(rest(state))} />
              : building && path ? (
                <>
                  <View style={styles.tools}>
                    <PawButton icon="undo" label="Take back one step" onPress={undo} />
                    <PawButton icon="up" label="Lift this arch" disabled={!higher} onPress={() => higher && setPath(higher)} />
                    <PawButton icon="down" label="Lower this arch" disabled={!lower} onPress={() => lower && setPath(lower)} />
                  </View>
                  <View style={{ flex: 1, opacity: ready ? 1 : 0.4 }} pointerEvents={ready ? 'auto' : 'none'}>
                    <CatButton title="Finish" coat={crew[state.turn].coat} onPress={() => { setNews(''); commit(build(state, path)); }} />
                  </View>
                </>
              ) : building ? (
                <>
                  <FishButton title="See cards" style={{ flex: 1 }} onPress={() => setBrowsing(true)} />
                  <FishButton title="Show me one" style={{ flex: 1.1 }} onPress={hint} />
                </>
              ) : person && state.phase === 'lotong' ? <FishButton title="Leave him there" style={{ flex: 1 }} onPress={() => commit(leaveLotong(state))} />
              : null}
          </View>
        </View>
      )}

      {(counter || browsing) && !over && (
        <View style={StyleSheet.absoluteFill} pointerEvents="box-none">
          <Animated.View entering={FadeIn.delay(counter ? 900 : 0)} style={[StyleSheet.absoluteFill, { backgroundColor: 'rgba(14,59,49,0.28)' }]} />
          <Animated.View key={browsing ? 'browse' : state.phase} entering={SlideInDown.delay(state.phase === 'shop' ? 1000 : 0).springify().damping(18).stiffness(170)} exiting={SlideOutDown.duration(180)} style={[styles.sheet, { maxHeight: height - inset.top - 20 }]}>
            <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ width: sheetW, alignSelf: 'center', paddingTop: 18, paddingBottom: inset.bottom + 14 }}>
              {browsing ? <Browse state={state} width={sheetW} onClose={() => setBrowsing(false)} />
                : state.phase === 'shop' ? <Shop state={state} width={sheetW} onDone={(cards, slots) => commit(shop(state, cards, slots))} />
                : <Delivery state={state} onDone={(blocks) => { play('goods'); commit(collect(state, blocks)); }} />}
            </ScrollView>
          </Animated.View>
        </View>
      )}
    </View>
  );
}

function Result({ state, name, width, onAgain }: { state: Tower; name: (i: number) => string; width: number; onAgain: () => void }) {
  const won = winners(state), order = state.players.map((_, i) => i).sort((a, b) => score(state, b) - score(state, a));
  const title = won.length > 1 ? 'Shared win!' : name(won[0]) === 'You' ? 'You win!' : `${name(won[0])} wins!`;
  return (
    <View style={{ width: Math.min(width, 528), height: 292, justifyContent: 'flex-end', gap: 10 }}>
      <Wobble text={title} size={40} c={color.paper} shade={color.pandan} style={{ justifyContent: 'center' }} />
      <View style={{ flexDirection: 'row', justifyContent: 'center', gap: 8 }}>
        {order.map((i) => (
          <View key={i} style={[styles.rank, won.includes(i) && { borderColor: color.bell }]} accessible accessibilityLabel={`${name(i)}: ${score(state, i)} bananas`}>
            <CatHead coat={crew[i].coat} mood={won.includes(i) ? 'happy' : 'look'} size={52} />
            <Points n={score(state, i)} size={24} />
            <Txt v="label" numberOfLines={1}>{name(i)}</Txt>
          </View>
        ))}
      </View>
      <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 12 }}>
        <FishButton title="Home" style={{ flex: 1 }} onPress={() => router.dismissTo('/')} />
        <CatButton title="Rematch" style={{ flex: 1.45 }} onPress={onAgain} />
      </View>
    </View>
  );
}
const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: PEACH, alignItems: 'center' },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', height: 62 },
  crew: { flex: 1, flexDirection: 'row', justifyContent: 'center', alignItems: 'flex-end', gap: 6 },
  score: { marginTop: -3, borderRadius: 11, paddingHorizontal: 7, height: 22, justifyContent: 'center' },
  last: { position: 'absolute', top: 6, alignSelf: 'center', backgroundColor: color.pandan, borderRadius: 14, paddingHorizontal: 14, paddingVertical: 6 },
  basket: { height: 48, borderRadius: 16, backgroundColor: '#A8CB9A', borderTopWidth: 7, borderTopColor: '#C4DFB8', flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 14 },
  stock: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  count: { fontFamily: font.display, fontSize: 23, lineHeight: 30 },
  each: { alignItems: 'center' },
  keep: { height: 40, borderRadius: 12, paddingHorizontal: 6, backgroundColor: color.paper },
  frog: { width: 44, height: 44, marginTop: -8, alignItems: 'center', justifyContent: 'center' },
  tools: { flexDirection: 'row', gap: 4, paddingBottom: 6 },
  sheet: { position: 'absolute', left: 0, right: 0, bottom: 0, backgroundColor: color.paper, borderTopLeftRadius: 34, borderTopRightRadius: 34 },
  rank: { flex: 1, maxWidth: 110, alignItems: 'center', backgroundColor: color.paper, borderRadius: 22, borderWidth: 4, borderColor: color.paper, paddingVertical: 8 },
});
