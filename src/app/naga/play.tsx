import { router, useIsFocused } from 'expo-router';
import { useEffect, useMemo, useRef, useState } from 'react';
import { AccessibilityInfo, Platform, Pressable, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import Animated, { FadeOut, ReduceMotion } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Bubble } from '../../components/Bubble';
import { CatButton, FishButton } from '../../components/Button';
import { CatHead } from '../../components/cat/CatHead';
import { fadeIn } from '../../components/motion';
import { PawButton } from '../../components/PawButton';
import { Press } from '../../components/Press';
import { Txt } from '../../components/Txt';
import { decide } from '../../games/naga/ai';
import { dragons, goals, paths } from '../../games/naga/cards';
import { priceText, text, upper } from '../../games/naga/describe';
import { asked, choose, dug, eggsOf, exchange, filled, forFood, legal, newHill, RES, ROUNDS, swaps, tally, winners } from '../../games/naga/engine';
import { crew, EDGE, FADED, INK, PARCH, SHEET } from '../../games/naga/look';
import type { Deck, Hill, Pick, Res, Task } from '../../games/naga/types';
import { Board, type Open, type Tab } from '../../games/naga/ui/Board';
import { Back, Card, CARD, caveSays, dragonSays } from '../../games/naga/ui/Cards';
import { HillView, type Mark } from '../../games/naga/ui/HillView';
import { Icon } from '../../games/naga/ui/Icon';
import { Purse } from '../../games/naga/ui/Purse';
import { play } from '../../lib/feedback';
import { getStore, setStore } from '../../lib/store';
import { color, font } from '../../theme';

const vanish = FadeOut.duration(120).reduceMotion(ReduceMotion.Never);
/** The dock keeps one height all game, so the hill above it never moves. */
const docks = {
  small: { talk: 58, purse: 36, card: 74, act: 66, gap: 6, cat: 52, wide: 560 },
  phone: { talk: 72, purse: 42, card: 92, act: 72, gap: 9, cat: 62, wide: 560 },
  tablet: { talk: 84, purse: 52, card: 124, act: 76, gap: 14, cat: 78, wide: 680 },
};
const RESNAME = ['meat', 'gold', 'crystal', 'milk'];
type Beat = { line: string; who: number; long?: boolean };
type Face = { of: Deck; id: number; show?: true; top?: boolean };

/** How far along a cave this player's explorer is, while a walk is still going on. */
function walking(s: Hill, who: number): { c: number; k: number } | null {
  const w = s.stack.findLast((t) => t.t === 'walk' && t.who === who);
  return w?.t === 'walk' ? { c: w.c, k: Math.max(0, Math.floor((w.step - 1) / 2)) } : null;
}
/** The kind of thing to lay down next, in words. */
function prompt(s: Hill, t: Task): string {
  switch (t.t) {
    case 'start': return t.drop ? `Your first six cards. Discard ${t.drop} of them.` : `Take ${t.pick} ${t.pick === 1 ? 'resource' : 'resources'} of your choice.`;
    case 'trim': return 'You may keep 9 cards and 9 resources. Give some back.';
    case 'pay': return `Pay ${priceText(t.price)}. Tap what to give up.`;
    case 'order': return 'Use the cave card first, or the trade on the space?';
    case 'marker': return 'Put a guild marker on a free square.';
    case 'keep': return 'Keep one. The other is tucked here.';
    case 'offer': return `${dragons[t.id].name} turned up. Choose a cave, or let it go.`;
    case 'nightly': return 'The round is over. Which dragon acts first?';
    case 'spot': return t.r !== undefined ? `Which dragon caches the ${RESNAME[t.r]}?` : 'Under which dragon does it go?';
    case 'more': return `${upper(text({ ...t.fx, n: 1 }))}?`;
    case 'fx': {
      const f = t.fx;
      if (f.t === 'res') return `Take ${f.n > 1 ? `${f.n} resources` : 'any resource'}. Tap below.`;
      if (f.t === 'card') return `Draw ${f.n > 1 ? `${f.n} ${f.of} cards` : `a ${f.of} card`}${f.from === 'show' ? ' from the display' : ', from the display or the deck'}.`;
      if (f.t === 'egg') return `Lay ${f.n > 1 ? `${f.n} eggs` : 'an egg'}. Tap a dragon with a free nest${f.at ? '' : ', or the nests in your camp'}.`;
      const w = forFood(s.keepers[t.who], f);
      if (w && f.t === 'cache') return `Trade ${w.give.flatMap((n, r) => (n ? [`${n} ${RESNAME[r]}`] : [])).join(' and ')} for 1 ${RESNAME[f.r!]} to feed the hatchling?`;
      if (f.t === 'cache') return f.free ? 'Choose a resource to cache.' : `You may cache ${f.n > 1 ? `${f.n} of your resources` : 'one of your resources'}.`;
      if (f.t === 'tuck') return f.deck ? 'Tuck the top card under which dragon?' : `You may tuck ${f.n > 1 ? `${f.n} dragon cards` : 'a dragon card'}. Tap ${f.n > 1 ? 'them' : 'it'} in your hand.`;
      if (f.t === 'dig') return 'Excavate for nothing. Tap a cave card, then a cave.';
      if (f.t === 'lure') return `${f.free === 'goods' ? 'Entice without paying resources' : 'Entice for nothing'}${f.top ? ', on top of another dragon' : ''}. Tap a dragon card, then its cave.`;
      return '';
    }
    default: return '';
  }
}
const mark = (id: string, p: Extract<Pick, { k: 'room' | 'nest' }>, label: string): Mark => ({ id, at: p.k === 'nest' ? 'nest' : { c: p.c, i: p.i }, label, pick: p });

export default function Play() {
  const inset = useSafeAreaInsets(), { width, height } = useWindowDimensions(), focused = useIsFocused();
  const [first] = useState(() => getStore().hill ?? { state: newHill(['person', 'bot']), level: getStore().level });
  const { level } = first;
  const [s, setS] = useState<Hill>(first.state);
  const people = s.keepers.flatMap((k, i) => (k.seat === 'person' ? [i] : [])), solo = people.length === 1;
  const [held, setHeld] = useState(solo ? people[0] : -1); // who has the phone
  const [sel, setSel] = useState<Face | null>(null);
  const [look, setLook] = useState<number | null>(null); // visiting another hill
  const [board, setBoard] = useState<Tab | null>(null);
  const [open, setOpen] = useState<Open>(null);
  const [give, setGive] = useState<Res[] | null>(null); // two for one
  const [aside, setAside] = useState(false); // looking at the hill before placing a marker
  const [leaving, setLeaving] = useState(false); // about to pass
  const [beat, setBeat] = useState<Beat | null>(null);
  const [told, setTold] = useState<Beat | null>(null); // the last thing the others did
  const [past, setPast] = useState<Hill[]>([]);

  const task = asked(s), who = task?.who ?? s.turn, asking = task && s.keepers[who].seat === 'person' ? task : null;
  const mine = !!asking && !beat && held === who && !s.over;
  const passing = !!asking && !beat && !s.over && held !== who; // the phone changes hands
  const hand = held >= 0 ? held : people[0] ?? 0, seat = look ?? (solo ? hand : s.over ? hand : who), visiting = look !== null && look !== hand;
  const name = (i: number) => (solo && s.keepers[i].seat === 'person' ? 'You' : crew[i].name);
  const free = mine && !visiting; // the hill and the hand answer to taps
  const turn = free && task?.t === 'turn';

  const cheer = (h: Hill) => play(!solo || winners(h).some((i) => h.keepers[i].seat === 'person') ? 'win' : 'lose');
  const news = (from: Hill, to: Hill): Beat | null => {
    if (to.goals && (to.round > from.round || (to.over && !from.over))) {
      const r = from.round, points = to.keepers.map((k, i) => (k.goals[r] ? `${name(i)} +${k.goals[r]}` : '')).filter(Boolean).join(', ');
      return { who, long: true, line: `Round ${r + 1} is over. ${goals[to.goals[r]].name}: ${points || 'nobody'}.${to.over ? '' : ' Everyone gets 6 coins and an egg.'}` };
    }
    const lines = to.news.filter((n) => to.keepers[n.who].seat === 'bot').map((n) => (/^(passed|enticed|exc|expl)/.test(n.text) ? `${crew[n.who].name} ${n.text}` : n.text));
    return lines.length ? { who, line: lines.join(' ') } : null;
  };
  const commit = (n: Hill, line: Beat | null, keep = false) => {
    setPast(keep ? [...past, s] : []);
    setS(n); setSel(null); setGive(null); setLeaving(false); setOpen(null); setBoard(null); setAside(false);
    if (line) { setBeat(line); if (Platform.OS === 'ios') AccessibilityInfo.announceForAccessibility(line.line); }
    setStore({ hill: n.over ? null : { state: n, level } });
    if (n.over && !line) cheer(n);
  };
  const pick = (p: Pick) => {
    const n = choose(s, p);
    if (n === s) return play('invalid');
    play(p.k === 'walk' ? 'hop' : p.k === 'card' || p.k === 'deck' ? 'card' : p.k === 'res' ? 'goods' : p.k === 'square' ? 'bloom' : 'tap');
    const next = asked(n), same = next?.who === who && n.turn === s.turn && n.round === s.round && (next?.t !== 'turn' || task?.t !== 'turn');
    // Anything may be taken back until a hidden card has been seen.
    commit(n, news(s, n), same && n.decks.dragon.length === s.decks.dragon.length && n.decks.cave.length === s.decks.cave.length && !(p.k === 'pass'));
    if (p.k !== 'skip') setTold(null);
  };
  const undo = () => { const b = past.at(-1); if (!b) return; play('tap'); setPast(past.slice(0, -1)); setS(b); setSel(null); setGive(null); setStore({ hill: { state: b, level } }); };

  // Beats: one line about what happened, then on.
  const hurry = useRef<(() => void) | null>(null), act = useRef({ commit, news, cheer });
  useEffect(() => { act.current = { commit, news, cheer }; });
  useEffect(() => {
    if (!beat || !focused) return;
    const end = () => { setBeat(null); setTold(beat); if (s.over) act.current.cheer(s); };
    const t = setTimeout(end, beat.long ? 3600 : 650 + beat.line.length * 12);
    hurry.current = () => { clearTimeout(t); end(); };
    return () => { clearTimeout(t); hurry.current = null; };
  }, [beat, focused, s]);

  // A bot decides everything up to the end of its turn, a little at a time so the screen stays alive.
  useEffect(() => {
    if (beat || asking || s.over || !focused || !task) return;
    let n = s, stop = false, lines: Hill['news'] = [];
    const from = s, step = () => {
      if (stop) return;
      const t = asked(n), before = n;
      if (t && n.keepers[t.who].seat === 'bot' && (n === s || t.t !== 'turn')) {
        n = choose(n, decide(n, level), true); lines = [...lines, ...n.news];
        if (n.round === from.round && !n.over) { setTimeout(step, 0); return; }
      }
      const done = { ...(n ?? before), news: lines };
      act.current.commit(done, act.current.news(from, done));
    };
    const t = setTimeout(step, 160);
    return () => { stop = true; clearTimeout(t); };
  }, [beat, asking, s, focused, task, level]);

  const picks = useMemo(() => (free ? legal(s) : []), [free, s]);
  const keeper = s.keepers[seat];
  // What is left in the purse only counts at the very end, so spending it does not look like losing points.
  const points = useMemo(() => s.keepers.map((_, i) => { const t = tally(s, i); return t.total - (s.over ? 0 : t.spare); }), [s]);
  /** The cards in the row: what must be chosen from, or simply your hand. */
  const row = useMemo((): Face[] => {
    if (!mine && !beat && !passing && !solo) return [];
    const own = (k: number): Face[] => [...s.keepers[k].dragons.map((id): Face => ({ of: 'dragon', id })), ...s.keepers[k].caves.map((id): Face => ({ of: 'cave', id }))];
    if (visiting || passing) return [];
    if (!mine || !task) return solo ? own(hand) : [];
    if (task.t === 'offer') return [{ of: 'dragon', id: task.id }];
    if (task.t === 'keep') return task.ids.map((id) => ({ of: 'dragon', id }));
    if (task.t === 'fx' && task.fx.t === 'card') { const of = task.fx.of; return [...(task.fx.from === 'deck' ? [] : s.show[of].map((id): Face => ({ of, id, show: true }))), ...(picks.some((p) => p.k === 'deck') ? [{ of, id: -1, top: true }] : [])]; }
    if (task.t === 'fx' && (task.fx.t === 'lure' || task.fx.t === 'dig') && task.fx.show) return [...own(hand), ...s.show[task.fx.t === 'dig' ? 'cave' : 'dragon'].map((id): Face => ({ of: task.fx.t === 'dig' ? 'cave' : 'dragon', id, show: true }))];
    return own(hand);
  }, [mine, beat, passing, solo, visiting, task, s, hand, picks]);
  const chosen = useMemo((): Face | null => (task?.t === 'offer' && mine ? { of: 'dragon', id: task.id } : sel), [task, mine, sel]);
  const uses = useMemo(() => picks.filter((p): p is Extract<Pick, { k: 'dig' | 'lure' }> => (p.k === 'dig' || p.k === 'lure') && !!chosen && p.id === chosen.id && (p.k === 'dig') === (chosen.of === 'cave') && !!p.show === !!chosen.show), [picks, chosen]);
  const usable = (f: Face) => f.top || picks.some((p) => (p.k === 'card' && p.id === f.id && p.of === f.of) || ((p.k === 'dig' || p.k === 'lure') && p.id === f.id && (p.k === 'dig') === (f.of === 'cave') && !!p.show === !!f.show));

  const marks = useMemo((): Mark[] => {
    if (!free) return [];
    const k = s.keepers[who];
    if (uses.length) return uses.map((p) => { const i = p.i ?? (p.k === 'dig' ? dug(k, p.c) : filled(k, p.c)); return { id: `u${p.c}${i}`, at: { c: p.c, i }, label: `${p.k === 'dig' ? 'Excavate' : 'Entice'} in the ${paths[p.c].name.toLowerCase()}, space ${i + 1}`, pick: p }; });
    if (task?.t === 'turn') return sel || give ? [] : picks.flatMap((p): Mark[] => (p.k === 'walk' ? [{ id: `w${p.c}`, at: { mouth: p.c }, eggs: k.walks[p.c], label: `Explore the ${paths[p.c].name.toLowerCase()} for 1 coin${k.walks[p.c] ? ` and ${k.walks[p.c]} ${k.walks[p.c] === 1 ? 'egg' : 'eggs'}` : ''}`, pick: p }] : []));
    return picks.flatMap((p): Mark[] => (p.k === 'room' ? [mark(`r${p.c}${p.i}`, p, `${dragons[k.rooms[p.c][p.i].dragon!].name}, ${paths[p.c].name.toLowerCase()}`)] : p.k === 'nest' ? [mark('nest', p, 'Nests in your camp')] : []));
  }, [free, s, who, uses, task, sel, give, picks]);

  // Two for one: tap what goes, twice, then what comes.
  const canSwap = turn && !sel, stock = s.keepers[hand].res;
  const openRes: Res[] = !free ? [] : canSwap ? RES.filter((r) => (!give || give.length < 2 ? stock[r] - (give ?? []).filter((g) => g === r).length > 0 && stock.reduce((a, b) => a + b, 0) >= 2 : !give.includes(r))) : RES.filter((r) => picks.some((p) => p.k === 'res' && p.r === r));
  const onRes = (r: Res) => {
    if (!canSwap) return pick({ k: 'res', r });
    if (!give || give.length < 2) return setGive([...(give ?? []), r]);
    const n = exchange(s, who, give[0], give[1], r); play('goods'); setPast([...past, s]); setS(n); setGive(null); setStore({ hill: { state: n, level } });
  };
  const onCard = (f: Face) => {
    if (f.top) return pick({ k: 'deck', of: f.of });
    if (free && task && task.t !== 'turn') { const p = picks.find((o) => o.k === 'card' && o.id === f.id && o.of === f.of); if (p && (task.t === 'fx' ? sel?.id === f.id && sel.of === f.of : sel?.id === f.id)) return pick(p); }
    play('card'); setGive(null); setLeaving(false); setSel(sel?.id === f.id && sel.of === f.of ? null : f);
  };
  const take = free && sel ? picks.find((o) => o.k === 'card' && o.id === sel.id && o.of === sel.of) : undefined;

  const why = (f: Face): string => {
    const k = s.keepers[who];
    if (!turn) return '';
    if (f.of === 'cave') return uses.length ? ' Tap a ringed space.' : ' You need a coin, eggs and room for it.';
    const d = dragons[f.id], w = swaps(k.res, d.cost);
    if (uses.length) return w && w.get.some(Boolean) ? ` Trades ${w.give.flatMap((n, r) => (n ? [`${n} ${RESNAME[r]}`] : [])).join(' and ')} for what is missing.` : '';
    return k.coins < d.coin + 1 ? ' Not enough coins.' : !w ? ' Not enough resources.' : eggsOf(k) < d.egg ? ' It wants an egg.' : ' No room: excavate its cave first.';
  };
  const quiet = turn && picks.length === 1;
  const say = beat ? beat.line
    : s.over ? '' : passing ? `Pass the phone to ${crew[who].name}.`
    : visiting ? `${name(seat)}: ${points[seat]} points so far, ${keeper.dragons.length} dragon and ${keeper.caves.length} cave cards in hand.`
    : !mine ? `${crew[who].name} is thinking.`
    : give ? give.length === 1 ? 'Two for one: tap a second resource to give.' : 'Now tap the one you want.'
    : leaving ? 'Pass for the rest of this round? You keep your coins.'
    : chosen && task ? `${chosen.of === 'dragon' ? dragonSays(chosen.id) : caveSays(chosen.id)}${why(chosen)}`
    : turn ? quiet ? 'Nothing left to do. Pass until the next round.' : `${told ? `${told.line} ` : ''}Tap a card to play it, or explore a cave.`
    : task ? prompt(s, task) : '';

  const room = height - inset.top - inset.bottom, size = width >= 700 ? docks.tablet : room < 690 ? docks.small : docks.phone;
  // The hill is as wide as the screen; whatever height it does not need goes to the cards.
  const rest = size.talk + size.purse + size.act + size.gap * 3, spare = room - 72 - rest - width * 0.9;
  const cardW = Math.min(size.card * 1.22, Math.max(size.card, spare / CARD)), cardH = cardW * CARD, dockH = rest + cardH;
  const dockW = Math.min(width, size.wide) - 24, hillH = Math.max(180, room - 72 - dockH);
  const coat = crew[beat ? beat.who : visiting ? seat : who].coat, skip = picks.some((p) => p.k === 'skip');
  const stand = useMemo(() => walking(s, seat), [s, seat]);

  const key = s.over ? 'over' : beat ? 'beat' : passing ? 'passing' : visiting ? 'visit' : !mine ? 'wait' : take ? 'take' : leaving ? 'leaving' : give ? 'give' : task?.t === 'turn' ? 'turn' : task?.t === 'order' ? 'order' : task?.t === 'more' ? 'more' : task?.t === 'nightly' ? 'nightly' : skip ? 'skip' : 'none';
  const back = past.length > 0 && <PawButton icon="undo" label="Take that back" onPress={undo} />;
  const tableKey = <FishButton title={task?.t === 'marker' && mine ? 'Place a marker' : 'Table'} style={{ flex: 1 }} onPress={() => { setOpen(null); setAside(false); if (task?.t !== 'marker' || !mine) setBoard('cards'); }} />;
  const cat = (title: string, onPress: () => void, flex = 1.3) => <CatButton still coat={coat} title={title} style={{ flex }} onPress={onPress} />;
  const keys = key === 'passing' ? cat(`I am ${crew[who].name}`, () => { setHeld(who); setTold(told); })
    : key === 'visit' ? <>{tableKey}{cat('My hill', () => setLook(null))}</>
    : key === 'take' ? <>{back}{cat(task?.t === 'start' || task?.t === 'trim' || task?.t === 'pay' ? 'Discard it' : task?.t === 'fx' && task.fx.t === 'tuck' ? 'Tuck it' : task?.t === 'keep' ? 'Keep it' : 'Draw it', () => take && pick(take))}</>
    : key === 'leaving' ? <><FishButton title="Not yet" style={{ flex: 1 }} onPress={() => setLeaving(false)} />{cat('Yes, pass', () => pick({ k: 'pass' }))}</>
    : key === 'give' ? <FishButton title="Never mind" style={{ flex: 1 }} onPress={() => setGive(null)} />
    : key === 'turn' ? <>{back}{tableKey}{quiet ? cat('Pass', () => pick({ k: 'pass' })) : <FishButton title="Pass" style={{ flex: 1 }} onPress={() => { setSel(null); setLeaving(true); }} />}</>
    : key === 'order' ? <><FishButton title="Trade first" style={{ flex: 1 }} onPress={() => pick({ k: 'second' })} />{cat('Card first', () => pick({ k: 'first' }), 1.2)}</>
    : key === 'more' ? <>{back}<FishButton title="No" style={{ flex: 1 }} onPress={() => pick({ k: 'skip' })} />{cat('Yes', () => pick({ k: 'yes' }), 1.1)}</>
    : key === 'nightly' ? cat('All, left to right', () => pick({ k: 'yes' }))
    : key === 'skip' ? <>{back}{tableKey}<FishButton title={task?.t === 'offer' ? 'Let it go' : 'Skip'} style={{ flex: 1.2 }} onPress={() => pick({ k: 'skip' })} /></>
    : key === 'none' ? <>{back}{tableKey}</> : null;

  const square = free && task?.t === 'marker' ? picks.flatMap((p) => (p.k === 'square' ? [p.row] : [])) : undefined;
  const thumb = Math.min(44, (Math.min(width, 700) - 24 - 112 - 5 * 4) / s.keepers.length);

  return (
    <View style={[styles.page, { paddingTop: inset.top + 2, paddingBottom: inset.bottom + 6 }]}>
      <View style={[styles.header, { width: Math.min(width, 700) - 24 }]}>
        <PawButton icon="back" label="Leave game" onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))} />
        <View style={styles.crew}>
          {s.keepers.map((k, i) => {
            const on = i === seat && !s.over;
            return (
              <Press key={i} onPress={() => setLook(i === hand || i === seat ? null : i)} accessibilityLabel={`${name(i)}: ${points[i]} points, ${k.coins} coins${k.passed ? ', passed' : i === s.turn && !s.over ? ', playing now' : ''}`} accessibilityHint="Shows this hill" style={{ alignItems: 'center' }}>
                <CatHead still coat={crew[i].coat} mood={k.passed ? 'sleep' : i === who ? 'awake' : 'look'} size={thumb} />
                <View style={[styles.score, on && { backgroundColor: SHEET, borderColor: INK }]}><Txt maxFontSizeMultiplier={1} style={styles.points}>{points[i]}</Txt></View>
              </Press>
            );
          })}
        </View>
        <PawButton icon="settings" label="Settings" onPress={() => router.push('/settings')} />
      </View>

      <View style={{ height: hillH }}>
        <HillView width={width} height={hillH} hill={s} who={seat} coat={crew[seat].coat} marks={marks} stand={stand} onPick={pick} />
        {!s.over && (
          <Press onPress={() => setBoard('goals')} wrapStyle={styles.pillAt} style={styles.pill} accessibilityLabel={`Round ${s.round + 1} of ${ROUNDS}. Goal: ${goals[s.goals[s.round]].name}`} accessibilityHint="Shows all goals">
            <Icon name="end" size={15} /><Txt maxFontSizeMultiplier={1.1} numberOfLines={1} style={{ flexShrink: 1, fontSize: 13, lineHeight: 17 }}><Txt style={{ fontFamily: font.bold, fontSize: 13, lineHeight: 17 }}>Round {s.round + 1}/{ROUNDS}</Txt>  {goals[s.goals[s.round]].name}</Txt>
          </Press>
        )}
      </View>

      <View style={{ width: dockW, height: dockH, marginTop: 8 }}>
        {s.over && !beat ? <Animated.View key="over" entering={fadeIn} style={StyleSheet.absoluteFill}><Result s={s} name={name} seat={seat} onSeat={setLook} onAgain={() => { setLook(null); setTold(null); setHeld(solo ? people[0] : -1); commit(newHill(s.keepers.map((k) => k.seat)), null); }} /></Animated.View> : (
          <Animated.View key="turn" exiting={vanish} style={[StyleSheet.absoluteFill, { gap: size.gap }]}>
            <View style={{ height: size.talk, flexDirection: 'row', alignItems: 'center', gap: 12 }}>
              <CatHead still coat={coat} mood={beat ? 'look' : mine ? 'awake' : 'look'} size={size.cat} />
              <Bubble side="left" at={0.5} style={styles.bubble}>
                <Txt accessibilityLiveRegion="polite" maxFontSizeMultiplier={1.1} numberOfLines={size === docks.small ? 3 : 4} adjustsFontSizeToFit minimumFontScale={0.75} style={say.length > 78 ? { fontSize: 14, lineHeight: 16.5 } : { fontSize: 16, lineHeight: 20 }}>{say}</Txt>
              </Bubble>
            </View>
            <Purse keeper={keeper} height={size.purse} open={openRes} picked={give ?? []} onRes={free ? onRes : undefined} />
            <View style={{ height: cardH, marginHorizontal: -12 }}>
              {row.length ? (
                <ScrollView key={task?.t === 'fx' && task.fx.t === 'card' && mine ? 'draw' : 'hand'} horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.hand}>
                  {row.map((f, n) => (f.top ? <Back key="top" of={f.of} width={cardW} left={s.decks[f.of].length} onPress={() => onCard(f)} />
                    : <Card key={`${f.of}${f.id}${f.show ? 's' : ''}${n > 90 ? n : ''}`} of={f.of} id={f.id} width={cardW} on={chosen?.id === f.id && chosen.of === f.of} dim={free && !usable(f)} onPress={() => onCard(f)} />))}
                </ScrollView>
              ) : (
                <View style={styles.none}><Txt style={{ textAlign: 'center', color: FADED }}>{visiting || passing || !solo ? 'These cards are a secret.' : 'No cards in hand.'}</Txt></View>
              )}
            </View>
            <View style={{ height: size.act }}>
              <Animated.View key={key} entering={fadeIn} exiting={vanish} style={[StyleSheet.absoluteFill, styles.act]}>{keys}</Animated.View>
            </View>
            {beat && <Pressable accessibilityRole="button" accessibilityLabel="Go on" style={StyleSheet.absoluteFill} onPress={() => hurry.current?.()} />}
          </Animated.View>
        )}
      </View>
      {(board || (square && !aside)) && <Board hill={s} tab={board ?? 'guild'} open={open} rows={square} say={square ? prompt(s, task!) : undefined} onTab={(t) => setBoard(t)} onOpen={setOpen} onRow={(r) => pick({ k: 'square', row: r })} onClose={() => { setBoard(null); setAside(true); }} />}
    </View>
  );
}

const parts = [['dragons', 'Dragons', 'dragon'], ['abilities', 'End of game', 'end'], ['eggs', 'Eggs', 'egg'], ['cached', 'Cached', 'store'], ['tucked', 'Tucked', 'tuck'], ['guild', 'Guild', 'guild'], ['goals', 'Goals', 'round'], ['spare', 'Coins and rest', 'coin']] as const;
/** Who won, and where the points came from. Tap a cat to see its hill and its count. */
function Result({ s, name, seat, onSeat, onAgain }: { s: Hill; name: (i: number) => string; seat: number; onSeat: (i: number) => void; onAgain: () => void }) {
  const won = winners(s), order = s.keepers.map((_, i) => i).sort((a, b) => tally(s, b).total - tally(s, a).total), t = tally(s, seat);
  return (
    <View style={{ flex: 1, justifyContent: 'space-between' }}>
      <Txt accessibilityRole="header" maxFontSizeMultiplier={1.1} numberOfLines={1} adjustsFontSizeToFit style={{ fontFamily: font.display, fontSize: 30, lineHeight: 38, textAlign: 'center' }}>{won.length > 1 ? 'Shared win!' : name(won[0]) === 'You' ? 'You win!' : `${name(won[0])} wins!`}</Txt>
      <View style={{ flexDirection: 'row', justifyContent: 'center', gap: 6 }}>
        {order.map((i) => (
          <Press key={i} wrapStyle={{ flex: 1, maxWidth: 110 }} onPress={() => onSeat(i)} accessibilityLabel={`${name(i)}: ${tally(s, i).total} points`} accessibilityState={{ selected: i === seat }} style={[styles.rank, i === seat && { borderColor: INK }]}>
            <CatHead still coat={crew[i].coat} mood={won.includes(i) ? 'happy' : 'sleep'} size={44} />
            <Txt maxFontSizeMultiplier={1} style={{ fontFamily: font.display, fontSize: 22, lineHeight: 26 }}>{tally(s, i).total}</Txt>
            <Txt v="label" maxFontSizeMultiplier={1} numberOfLines={1}>{name(i)}</Txt>
          </Press>
        ))}
      </View>
      <View style={styles.parts}>
        {parts.map(([k, label, icon]) => (
          <View key={k} style={styles.part} accessible accessibilityLabel={`${label}: ${t[k]}`}><Icon name={icon} size={18} /><Txt maxFontSizeMultiplier={1} numberOfLines={1} style={{ flex: 1, fontSize: 14, lineHeight: 18 }}>{label}</Txt><Txt v="label" maxFontSizeMultiplier={1}>{t[k]}</Txt></View>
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
  page: { flex: 1, backgroundColor: PARCH, alignItems: 'center' },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', height: 62 },
  crew: { flex: 1, flexDirection: 'row', justifyContent: 'center', alignItems: 'flex-end', gap: 4 },
  score: { marginTop: -3, borderRadius: 10, minWidth: 30, paddingHorizontal: 5, height: 21, borderWidth: 1.5, borderColor: 'transparent', alignItems: 'center', justifyContent: 'center' },
  points: { fontFamily: font.display, fontSize: 15, lineHeight: 18, color: INK },
  pillAt: { position: 'absolute', left: 12, top: 4, maxWidth: '94%' },
  pill: { flexDirection: 'row', alignItems: 'center', gap: 4, minHeight: 30, borderRadius: 12, borderWidth: 1.5, borderColor: EDGE, backgroundColor: SHEET, paddingHorizontal: 8 },
  bubble: { flex: 1, height: '100%', justifyContent: 'center', paddingVertical: 0, paddingHorizontal: 12, backgroundColor: color.paper },
  hand: { gap: 6, paddingHorizontal: 12, flexGrow: 1, justifyContent: 'center' },
  none: { flex: 1, marginHorizontal: 12, borderRadius: 16, borderWidth: 2, borderStyle: 'dashed', borderColor: EDGE, alignItems: 'center', justifyContent: 'center' },
  act: { flexDirection: 'row', alignItems: 'flex-end', gap: 6 },
  rank: { alignItems: 'center', backgroundColor: SHEET, borderRadius: 18, borderWidth: 2.5, borderColor: EDGE, paddingVertical: 4 },
  parts: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 16, rowGap: 2 },
  part: { width: '47%', flexGrow: 1, flexDirection: 'row', alignItems: 'center', gap: 6 },
});
