import { router, useIsFocused } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AccessibilityInfo, Platform, Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';
import Animated, { FadeOut, ReduceMotion } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Bubble } from '../../components/Bubble';
import { CatButton, FishButton } from '../../components/Button';
import { CatHead } from '../../components/cat/CatHead';
import { fadeIn } from '../../components/motion';
import { PawButton } from '../../components/PawButton';
import { Txt } from '../../components/Txt';
import { decide, pickBlocks, pickCards, pickPerch, think } from '../../games/tangga/ai';
import { build, canInvite, canStart, collect, DX, DZ, FAVOUR, FLOWERS_EACH, gridOf, inside, invite, leaveLotong, N, newTower, offers, perches, plan, rest, score, seatLotong, shop, SPAN, tintAt, winners, type Plan } from '../../games/tangga/engine';
import { crew, PEACH, tints } from '../../games/tangga/look';
import type { Card, Dir, Goods as Stock, Path, Spot, Tint, Tower } from '../../games/tangga/types';
import { Basket, Grounds, Shelf, Swaps, useCart } from '../../games/tangga/ui/Counter';
import { Jungle } from '../../games/tangga/ui/Jungle';
import { Coin, Goods, Points, sentence, words } from '../../games/tangga/ui/OrderCard';
import { Shop } from '../../games/tangga/ui/Shop';
import { Table, type Flag, type Marker } from '../../games/tangga/ui/Table';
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

/** A colour about to run out of sprouts, since no staircase can start there afterwards. */
function scarce(s: Tower): string {
  const left = ([0, 1, 2] as Tint[]).map((c) => FLOWERS_EACH - s.pieces.filter((p) => p.k === 'flower' && p.c === c).length);
  const n = Math.min(...left.filter((v) => v > 0), 99), c = left.indexOf(n) as Tint;
  return n > 3 ? '' : `Only ${n} ${tints[c].name.toLowerCase()} ${n === 1 ? 'sprout' : 'sprouts'} left.`;
}
/** Staircases that bots have added since a person last built. */
function newest(s: Tower): Flag[] {
  const tops = s.pieces.filter((p) => p.k === 'flower' && p.by >= 0), mine = tops.findLastIndex((p) => s.players[p.by].seat === 'person');
  return s.players.flatMap((_, by) => { const i = tops.findLastIndex((p) => p.by === by); return i > mine && i >= 0 ? [{ by, at: { x: tops[i].x, y: tops[i].y, z: tops[i].z } }] : []; });
}
const hand = (s: Tower, i: number) => s.players[i].hand;
/** Does it matter which of the free pieces come as blocks? Not when none are free, or the tray has only one kind left. */
const choosing = (s: Tower) => {
  const ends = Array.from({ length: s.gift.any + 1 }, (_, n) => { const t = collect(s, n); return JSON.stringify([hand(t, s.turn), t.ending]); });
  return new Set(ends).size > 1;
};
/** Whatever a player should read before play goes on. The board and the scores are already up to date behind it. */
type Beat = { turn: number; line: string; got?: Stock };

const vanish = FadeOut.duration(120).reduceMotion(ReduceMotion.Never);
/** The dock keeps one height through a whole turn, so the board above it never moves. */
const docks = {
  small: { talk: 56, row: 64, shelf: 60, act: 70, gap: 5, cat: 56, wide: 560 },
  phone: { talk: 64, row: 76, shelf: 68, act: 72, gap: 10, cat: 64, wide: 560 },
  tablet: { talk: 76, row: 90, shelf: 84, act: 74, gap: 14, cat: 76, wide: 652 },
};

export default function Play() {
  const inset = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const focused = useIsFocused();
  const [first] = useState(() => getStore().tower ?? { state: newTower(['person', 'bot']), level: getStore().level });
  const { level } = first;
  const [state, setState] = useState<Tower>(first.state);
  const [beat, setBeat] = useState<Beat | null>(null);
  const [note, setNote] = useState<Beat | null>(null); // the last beat, left standing while the next person thinks
  const [said, setSaid] = useState(''); // the line before, which stays up until there is something new to say
  const [path, setPath] = useState<Path | null>(null);
  const [save, setSave] = useState(false); // build with single blocks and keep the tall ones
  const [leaf, setLeaf] = useState<{ tint: Tint; open: Card | null; seat: number; met: boolean } | null>(null); // looking through the cards
  const [swap, setSwap] = useState<{ of: Tower; arches: boolean[] } | null>(null);
  const [stuckAt, setStuckAt] = useState<Tower | null>(null);

  const turn = beat?.turn ?? state.turn, me = state.players[turn], over = state.phase === 'over' && !beat;
  const mine = !beat && !over && me.seat === 'person';
  const people = state.players.flatMap((p, i) => (p.seat === 'person' ? [i] : [])), solo = people.length === 1;
  const name = (i: number) => (solo && state.players[i].seat === 'person' ? 'You' : crew[i].name);
  const building = mine && state.phase === 'build', shopping = mine && state.phase === 'shop', stuck = stuckAt === state;
  const browsing = building && !path && !!leaf;
  const cart = useCart(state);

  const cheer = (s: Tower) => play(!solo || s.players[winners(s)[0]].seat === 'person' ? 'win' : 'lose');
  const commit = (s: Tower, line?: string, got?: Stock) => {
    calm.current = false; setState(s); setPath(null); setSave(false); setLeaf(null); setNote(null);
    setBeat(line ? { turn: state.turn, line, got } : null); if (line) setSaid(line);
    // Only Android and the web read out text that changes by itself.
    if (line && Platform.OS === 'ios') AccessibilityInfo.announceForAccessibility(line);
    setStore({ tower: s.phase === 'over' ? null : { state: s, level } });
    if (s.phase === 'over' && !line) cheer(s);
  };
  const take = (s: Tower, blocks: number) => {
    const t = collect(s, blocks), had = hand(s, s.turn), has = hand(t, s.turn);
    const got = { block: has.block - had.block, bridge: has.bridge - had.bridge, tall: has.tall - had.tall };
    const line = [
      `You get ${sentence({ ...got, any: 0 })}.`,
      s.built?.feast && `Five high: bonus card, +${FAVOUR.feast}!`,
      s.invited && `The frog moves in, −${-FAVOUR.frog}.`,
      t.ending && !s.ending && 'The tray ran short.',
    ].filter(Boolean).join(' ');
    play('goods');
    commit(t, line, got);
  };
  /** Only ask when there is something to choose. */
  const deliver = (s: Tower) => (choosing(s) ? commit(s) : take(s, pickBlocks(s)));

  const hurry = useRef<(() => void) | null>(null);
  const calm = useRef(true); // nothing on the board is moving
  const landed = useCallback(() => { calm.current = true; }, []);
  const act = useRef({ commit, deliver, cheer });
  useEffect(() => { act.current = { commit, deliver, cheer }; });
  useEffect(() => {
    if (!beat || !focused) return;
    let tries = 0, t: ReturnType<typeof setTimeout>;
    // A person may go on as soon as the board is still, with the line left standing. Bots leave time to read it.
    const next = state.phase !== 'over' && state.players[state.turn].seat === 'person';
    const end = () => {
      if (!calm.current && tries++ < 25) { t = setTimeout(end, 120); return; }
      setBeat(null); if (next) setNote(beat); if (state.phase === 'over') act.current.cheer(state);
    };
    t = setTimeout(end, next ? 250 : 700 + beat.line.length * 10);
    hurry.current = () => { clearTimeout(t); end(); };
    return () => { clearTimeout(t); hurry.current = null; };
  }, [beat, focused, state]);

  // A bot builds, then shops, then seats Lotong, with time to read each before the next.
  useEffect(() => {
    if (beat || over || !focused) return;
    const who = crew[state.turn].name, { commit: go, deliver: bring } = act.current;
    if (me.seat === 'person') {
      if (state.phase !== 'collect' || choosing(state)) return;
      const t = setTimeout(() => bring(state), 300);
      return () => clearTimeout(t);
    }
    const t = setTimeout(() => {
      if (state.phase === 'build') {
        const idea = decide(state, level), n = idea?.path.steps.length;
        if (idea) go(build(idea.from, idea.path), `${who} built ${n} ${n === 1 ? 'arch' : 'arches'}${idea.from.invited ? ' with the frog' : ''}.`);
        else go(rest(state), `${who} had nowhere to build.`);
      } else if (state.phase === 'shop') {
        const { cards, slots } = pickCards(state, level), s = shop(state, cards, slots);
        if (cards.length) go(s, `${who} took ${cards.length === 1 ? 'a card' : `${cards.length} cards`}.`); else go(s);
      } else if (state.phase === 'collect') {
        const s = collect(state, pickBlocks(state));
        go(s, s.ending && !state.ending ? 'The tray ran short. Last round!' : undefined);
      } else go(seatLotong(state, pickPerch(state)), `${who} moved Lotong.`);
    }, state.phase === 'build' ? 500 : 60);
    return () => clearTimeout(t);
  }, [beat, over, focused, state, level, me]);

  // Skipping is only for when truly nothing fits, so look before offering it.
  useEffect(() => {
    if (!building) return;
    const t = setTimeout(() => { if (!think(state, 'easy')) setStuckAt(state); }, 60);
    return () => clearTimeout(t);
  }, [building, state]);

  const draft = useMemo(() => (building && path ? plan(state, path) : null), [building, path, state]);
  const step = (p: Path) => { play('tap'); setPath(p); setLeaf(null); setNote(null); };
  const markers = useMemo((): Marker[] => {
    if (mine && state.phase === 'lotong') return perches(state).map((at) => ({ id: `p${at.x},${at.y},${at.z}`, at, kind: 'perch', label: `Seat Lotong on level ${at.y}, column ${at.x / SPAN + 1}, row ${at.z / SPAN + 1}`, onPress: () => act.current.commit(seatLotong(state, at)) }));
    if (!building || stuck) return [];
    if (!path) {
      const g = gridOf(state), out: Marker[] = [];
      for (let z = 0; z < N; z += SPAN) for (let x = 0; x < N; x += SPAN) if (canStart(state, g, x, z))
        out.push({ id: `s${x},${z}`, at: { x, z, y: 0 }, kind: 'plate', label: `Start on ${tints[tintAt(state.map, x, z)].name.toLowerCase()} ground, column ${x / SPAN + 1}, row ${z / SPAN + 1}`, onPress: () => step({ x, z, save, steps: [] }) });
      return out;
    }
    // The ones that join the palace go on top.
    return waysOn(state, path).sort((a, b) => Number(a.join) - Number(b.join)).map((w) => ({ id: `w${w.at.x},${w.at.y},${w.at.z}`, at: w.at, kind: w.join ? 'join' : 'step', label: `Arch to column ${w.at.x / SPAN + 1}, row ${w.at.z / SPAN + 1}, level ${w.at.y}${w.join ? ', joins the palace' : ''}`, onPress: () => step(w.path) }));
  }, [mine, building, stuck, state, path, save]);

  const flags = useMemo(() => (path || over || (mine && state.phase !== 'build') ? [] : newest(state)), [path, over, mine, state]);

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

  // The free pieces of a delivery, as they stand: true for an arch.
  const picking = mine && state.phase === 'collect' && choosing(state);
  const arches = swap?.of === state ? swap.arches : picking ? Array.from({ length: state.gift.any }, (_, i) => i >= pickBlocks(state)) : [];
  const free = arches.filter((b) => !b).length, coming = { ...state.gift, any: 0, block: state.gift.block + free, bridge: state.gift.bridge + arches.length - free };

  const ready = !!draft && !draft.fault, n = path?.steps.length ?? 0;
  const open = browsing ? leaf.open : shopping ? cart.open : null;
  const say = beat ? beat.line
    : shopping ? !open ? cart.cart.length ? 'Take more, or that will do.' : `You have ${cart.left} ${cart.left === 1 ? 'credit' : 'credits'}. Tap a card to take it.`
      : cart.last?.card.id !== open.id ? `Costs ${open.cost}. You have ${cart.left} left.`
      : cart.covers ? `Covers pile ${cart.last.slot + 1}. Or tap another pile.` : 'It goes in a free place.'
    : picking ? 'Tap to swap block and arch.'
    : browsing ? open ? `Costs ${open.cost}, worth ${open.points} bananas.`
      : leaf.met ? `${name(leaf.seat)} ${name(leaf.seat) === 'You' ? 'hold' : 'holds'} ${sentence({ ...hand(state, leaf.seat), any: 0 })}.` : 'Pick a ground to see its cards, or the small cat for other decks.'
    : !mine ? state.phase === 'build' ? `${crew[turn].name}’s turn.` : said
    : state.phase === 'lotong' ? note ? `${note.line} Now seat Lotong, or leave him.` : 'Seat Lotong on an arch end to block it, or leave him.'
    : !building ? ''
    : stuck ? 'Nothing fits this turn. Take your delivery and wait.'
    : !path && note ? `${note.line} Your turn, pick a hole.${scarce(state) && ` ${scarce(state)}`}`
    : !path ? scarce(state) ? `Pick a hole. ${scarce(state)}` : 'Pick a hole. Its colour decides which cards you can take.'
    : !n ? markers.some((m) => m.kind === 'join') ? 'Now an arch. A yellow paw lands on the palace.' : 'Now an arch. Climb until one lands on the palace.'
    : ready ? `${n} ${n === 1 ? 'arch' : 'arches'}, joined to the palace. Climb on, or finish it.`
    : draft?.fault === 'loose' ? 'Not joined yet. Land on the palace, or lift this arch.'
    : draft?.fault === 'hand' ? 'You do not have the pieces for that.'
    : 'No room for a sprout here. Climb on or go back.';

  const room = height - inset.top - inset.bottom, size = width >= 700 ? docks.tablet : room < 690 ? docks.small : docks.phone;
  const dock = { width: Math.min(width, size.wide) - 32, height: size.talk + size.row + size.shelf + size.act + size.gap * 3 };
  const tableH = Math.max(200, room - 74 - dock.height);
  // Bots come and go; the shelf and the basket stay the player's own.
  const seat = browsing ? leaf.seat : solo ? people[0] : turn, held = hand(state, seat);
  const stock = draft ? { block: held.block - draft.cost.block, bridge: held.bridge - draft.cost.bridge, tall: held.tall - draft.cost.tall } : held;
  const row = picking ? 'swap' : 'basket';
  const keys = browsing ? 'leaf' : shopping ? 'shop' : picking ? 'swap' : building ? stuck ? 'stuck' : path ? 'path' : 'start' : mine && state.phase === 'lotong' ? 'lotong' : 'none';
  const coat = crew[turn].coat;

  const popup = browsing || shopping;
  const talk = (
    <View style={{ height: size.talk, flexDirection: 'row', alignItems: 'center', gap: 12 }}>
      <CatHead still coat={coat} mood={ready || beat?.got ? 'happy' : mine ? 'awake' : 'look'} size={size.cat} />
      <Bubble side="left" at={0.5} style={styles.bubble}>
        {picking && <View accessible accessibilityLiveRegion="polite" accessibilityLabel={`Your delivery: ${words(coming)}`} style={{ alignSelf: 'flex-start' }}><Goods gift={coming} size={20} /></View>}
        <Txt accessibilityLiveRegion="polite" maxFontSizeMultiplier={1.15} numberOfLines={picking ? 1 : 3} adjustsFontSizeToFit minimumFontScale={0.8}
          style={picking || say.length > 72 ? { fontSize: 15, lineHeight: 18 } : { fontSize: 16, lineHeight: 20 }}>{say}</Txt>
      </Bubble>
    </View>
  );
  const keysRow = (
    <View style={{ height: size.act }}>
      <Animated.View key={keys} entering={fadeIn} exiting={vanish} style={[StyleSheet.absoluteFill, styles.act]}>
        {keys === 'leaf' && leaf ? (
          <>
            <PawButton icon="back" label="Back to building" onPress={() => setLeaf(null)} />
            <Grounds tint={leaf.tint} onPick={(tint) => setLeaf({ ...leaf, tint, open: null, met: false })} />
          </>
        ) : keys === 'shop' ? (
          <>
            <View style={styles.purse} accessible accessibilityLiveRegion="polite" accessibilityLabel={`${cart.left} credits to spend on ${tints[state.built!.tint].name} or any-ground cards`}>
              <Coin n={cart.left} size={42} /><Txt maxFontSizeMultiplier={1} style={{ fontSize: 14, lineHeight: 17 }}>{cart.left === 1 ? 'credit' : 'credits'}</Txt>
            </View>
            <CatButton still title={cart.cart.length ? `Take ${cart.cart.length === 1 ? 'card' : `${cart.cart.length} cards`}` : 'Take nothing'} coat={coat} style={{ flex: 1 }} onPress={() => deliver(shop(state, cart.cart.map((c) => c.card), cart.cart.map((c) => c.slot)))} />
          </>
        ) : keys === 'swap' ? <CatButton still title="Take it all" coat={coat} style={{ flex: 1 }} onPress={() => take(state, free)} />
        : keys === 'stuck' ? <CatButton still title="Take delivery" coat={coat} style={{ flex: 1 }} onPress={() => deliver(rest(state))} />
        : keys === 'path' && path ? (
          <>
            <PawButton icon="undo" label="Take back one step" onPress={undo} />
            <PawButton icon="up" label="Lift this arch" disabled={!higher} onPress={() => higher && setPath(higher)} />
            <PawButton icon="down" label="Lower this arch" disabled={!lower} onPress={() => lower && setPath(lower)} />
            <View style={{ flex: 1, opacity: ready ? 1 : 0.4 }} pointerEvents={ready ? 'auto' : 'none'}>
              <CatButton still title="Finish" coat={coat} onPress={() => commit(build(state, path))} />
            </View>
          </>
        ) : keys === 'start' ? (
          <>
            <FishButton title="See cards" style={{ flex: 1 }} onPress={() => setLeaf({ tint: 0, open: null, seat: turn, met: false })} />
            <FishButton title="Show me one" style={{ flex: 1.1 }} onPress={hint} />
          </>
        ) : keys === 'lotong' ? <FishButton title="Leave him there" style={{ flex: 1 }} onPress={() => commit(leaveLotong(state))} />
        : null}
      </Animated.View>
    </View>
  );

  return (
    <View style={[styles.page, { paddingTop: inset.top + 4, paddingBottom: inset.bottom + 8 }]}>
      <View style={[styles.header, { width: Math.min(width, 700) - 32 }]}>
        <PawButton icon="back" label="Leave game" onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))} />
        <View style={styles.crew}>
          {state.players.map((_, i) => {
            const on = i === turn && !over;
            return (
              <View key={i} accessible accessibilityLabel={`${name(i)}: ${score(state, i)} bananas${on ? ', building now' : ''}`} style={{ alignItems: 'center', opacity: on || over ? 1 : 0.75 }}>
                <CatHead still coat={crew[i].coat} mood={on ? 'awake' : 'sleep'} size={42} />
                <View style={[styles.score, on && { backgroundColor: color.paper }]}><Points n={score(state, i)} size={15} /></View>
              </View>
            );
          })}
        </View>
        <PawButton icon="settings" label="Settings" onPress={() => router.push('/settings')} />
      </View>

      <View style={{ height: tableH }}>
        <Table width={width} height={tableH} state={state} draft={draft?.pieces ?? NONE} markers={markers} flags={flags} onSettled={landed} />
        {state.ending && !over && <Animated.View entering={fadeIn} style={styles.last} pointerEvents="none"><Txt v="label" c={color.paper}>Last round</Txt></Animated.View>}
      </View>

      <Jungle width={width} height={dock.height + inset.bottom + 8 + 24} floor={size.act + size.gap / 2 + inset.bottom + 8} inner={dock.width} rope={24 + size.talk + size.gap + size.row / 2} />
      <View style={dock} aria-hidden={popup}>
        {over ? (
          <Animated.View key="over" entering={fadeIn} style={StyleSheet.absoluteFill}>
            <Result state={state} name={name} tight={size === docks.small} onAgain={() => commit(newTower(state.players.map((p) => p.seat), state.guests, (state.map + 1) % 4))} />
          </Animated.View>
        ) : (
          <Animated.View key="turn" exiting={vanish} style={[StyleSheet.absoluteFill, { gap: size.gap }]}>
            {popup ? <View style={{ height: size.talk }} /> : talk}

            <View style={{ height: size.row }}>
              <Animated.View key={row} entering={fadeIn} exiting={vanish} style={[StyleSheet.absoluteFill, { justifyContent: 'center' }]}>
                {picking ? <Swaps arches={arches} onSwap={(i) => setSwap({ of: state, arches: arches.map((v, k) => (k === i ? !v : v)) })} />
                  : <Basket hand={stock} guests={state.guests} got={[beat, note].find((b) => b?.turn === seat)?.got}
                      keep={building && path && held.tall > 0 ? { on: save, flip: () => { play('tap'); setSave(!save); setPath({ ...path, save: !save }); } } : undefined}
                      onFrog={building && canInvite(state) ? () => { play('hop'); const s = invite(state); setState(s); setStore({ tower: { state: s, level } }); } : undefined} />}
              </Animated.View>
            </View>

            <Shelf builder={state.players[seat]} seat={seat} width={dock.width} height={size.shelf} />

            {!popup && keysRow}
            {beat && <Pressable accessibilityRole="button" accessibilityLabel="Go on" style={StyleSheet.absoluteFill} onPress={() => hurry.current?.()} />}
          </Animated.View>
        )}
      </View>
      {popup && (
        <Shop key={browsing ? 'browse' : 'shop'} cards={offers(state, browsing ? leaf.tint : state.built!.tint)} builder={state.players[seat]} seat={seat} open={open}
          cart={browsing ? [] : cart.cart} left={browsing ? undefined : cart.left} talk={talk} talkHeight={size.talk} act={keysRow} actHeight={size.act}
          onCard={browsing ? (c) => { play('card'); setLeaf({ ...leaf, open: leaf.open?.id === c.id ? null : c }); } : cart.toggle} onSlot={browsing ? undefined : cart.move}
          onNext={browsing ? () => setLeaf({ ...leaf, seat: (leaf.seat + 1) % state.players.length, open: null, met: true }) : undefined} onClose={browsing ? () => setLeaf(null) : undefined} />
      )}
    </View>
  );
}

function Result({ state, name, tight, onAgain }: { state: Tower; name: (i: number) => string; tight: boolean; onAgain: () => void }) {
  const won = winners(state), order = state.players.map((_, i) => i).sort((a, b) => score(state, b) - score(state, a));
  const title = won.length > 1 ? 'Shared win!' : name(won[0]) === 'You' ? 'You win!' : `${name(won[0])} wins!`;
  return (
    <View style={{ flex: 1, justifyContent: 'space-between' }}>
      <Txt accessibilityRole="header" maxFontSizeMultiplier={1.1} c={color.paper} style={{ fontFamily: font.display, fontSize: 34, lineHeight: 42, textAlign: 'center' }}>{title}</Txt>
      <View style={{ flexDirection: 'row', justifyContent: 'center', gap: 8 }}>
        {order.map((i) => (
          <View key={i} style={[styles.rank, won.includes(i) && { borderColor: color.bell }]} accessible accessibilityLabel={`${name(i)}: ${score(state, i)} bananas`}>
            <CatHead still coat={crew[i].coat} mood={won.includes(i) ? 'happy' : 'sleep'} size={tight ? 52 : 60} />
            <Points n={score(state, i)} size={24} />
            <Txt v="label" numberOfLines={1}>{name(i)}</Txt>
          </View>
        ))}
      </View>
      <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 12 }}>
        <FishButton title="Home" style={{ flex: 1 }} onPress={() => router.dismissTo('/')} />
        <CatButton still title="Rematch" style={{ flex: 1.45 }} onPress={onAgain} />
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
  bubble: { flex: 1, height: '100%', justifyContent: 'center', gap: 2, paddingVertical: 0, paddingHorizontal: 14 },
  act: { flexDirection: 'row', alignItems: 'flex-end', gap: 6 },
  purse: { width: 58, alignItems: 'center', paddingBottom: 6 },
  rank: { flex: 1, maxWidth: 120, alignItems: 'center', backgroundColor: color.paper, borderRadius: 22, borderWidth: 4, borderColor: color.paper, paddingVertical: 6 },
});
