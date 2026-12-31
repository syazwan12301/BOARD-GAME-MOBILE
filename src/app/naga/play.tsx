import { router, Stack, useIsFocused } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useMemo, useRef, useState } from 'react';
import { AccessibilityInfo, Platform, Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';
import Animated, { FadeOut, ReduceMotion } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { fadeIn } from '../../components/motion';
import { Txt } from '../../components/Txt';
import { decide } from '../../games/naga/ai';
import { dragons, goals, paths } from '../../games/naga/cards';
import { priceText, text, upper } from '../../games/naga/describe';
import { asked, choose, dug, eggsOf, exchange, filled, forFood, legal, newHill, RES, swaps, tally, winners } from '../../games/naga/engine';
import { moments, type Moment } from '../../games/naga/fx/moments';
import { ambience, loadSounds, playCue, playMoments, releaseSounds } from '../../games/naga/fx/sound';
import { crew } from '../../games/naga/look';
import type { Hill, Pick, Res, Task } from '../../games/naga/types';
import { Board, type Open, type Tab } from '../../games/naga/ui/Board';
import { CARD, caveSays, dragonSays } from '../../games/naga/ui/Cards';
import { DragonArrives, Intro, RoundTurn } from '../../games/naga/ui/Cinema';
import { burstOf, Flights, onHill, serial, type Burst, type Played } from '../../games/naga/ui/Flights';
import { Hollow, Ledge, LIP, Medal, Plank, Shade } from '../../games/naga/ui/frames';
import { faceKey, Hand, RISE, SAG, type Face, type Where } from '../../games/naga/ui/Hand';
import { BANNER, Banner, HEAD, Header } from '../../games/naga/ui/Header';
import { HillView, type Mark } from '../../games/naga/ui/HillView';
import { Key, KEY, PawKey } from '../../games/naga/ui/keys';
import { night } from '../../games/naga/ui/night';
import { Purse, wellAt } from '../../games/naga/ui/Purse';
import { Result } from '../../games/naga/ui/Result';
import { Stage } from '../../games/naga/ui/Stage';
import { play } from '../../lib/feedback';
import { getStore, setStore } from '../../lib/store';

const vanish = FadeOut.duration(120).reduceMotion(ReduceMotion.Never);
/** The dock keeps one height all game, so the hill above it never moves. */
const docks = {
  small: { talk: 54, purse: 44, card: 71, gap: 4, wide: 560 },
  phone: { talk: 74, purse: 48, card: 96, gap: 8, wide: 560 },
  tablet: { talk: 82, purse: 54, card: 116, gap: 10, wide: 680 },
};
/** Where the line at the top of the dock starts, inside the rock's own drawing. */
const SILL = LIP - 16;
const NONE: Mark[] = [];
/** Nothing on its way to the purse. */
const LANDED = [0, 0, 0, 0, 0, 0];
/** How long a large dragon's entrance takes, in ms. */
const ENTRANCE = 1380;
const RESNAME = ['meat', 'gold', 'crystal', 'milk'];
type Beat = { line: string; who: number; long?: boolean };
/** A full-screen set piece still to be shown. */
type Piece = { n: number } & ({ t: 'intro'; hill: Hill } | { t: 'round'; hill: Hill; round: number; points: number[] | null } | { t: 'dragon'; id: number; who: string; before: Hill });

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
/** Nobody has done anything on this hill yet, and its opening has not been shown. `met` goes into the save, so that a game taken up again opens without it. */
const brandNew = ({ state: s, met }: { state: Hill; met?: boolean }) => !met && !s.over && s.round === 0 && s.keepers.every((k) => k.dragons.length === 3 && k.caves.length === 3 && !k.res.some(Boolean));
const dealt = (s: Hill, who: number) => { const k = s.keepers[who]; return k ? [...k.dragons.map((id) => faceKey({ of: 'dragon', id })), ...k.caves.map((id) => faceKey({ of: 'cave', id }))] : []; };
const mark = (id: string, p: Extract<Pick, { k: 'room' | 'nest' }>, label: string): Mark => ({ id, at: p.k === 'nest' ? 'nest' : { c: p.c, i: p.i }, label, pick: p });

export default function Play() {
  const inset = useSafeAreaInsets(), { width, height } = useWindowDimensions(), focused = useIsFocused();
  const [first] = useState(() => getStore().hill ?? { state: newHill(['person', 'bot']), level: getStore().level });
  const { level } = first, [opening] = useState(() => brandNew(first));
  useEffect(() => { const saved = getStore().hill; if (opening && saved) { const seen = { ...saved, met: true }; setStore({ hill: seen }); } }, [opening]);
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
  const [fresh, setFresh] = useState<string[]>(() => (opening && solo ? dealt(first.state, people[0]) : [])); // cards still on their way into the hand
  const [bursts, setBursts] = useState<Burst[]>([]);
  const [pieces, setPieces] = useState<Piece[]>(() => (opening ? [{ n: 0, t: 'intro', hill: first.state }] : []));
  // The opening gets the first frames to itself; the hill is built behind it once it runs.
  const [built, setBuilt] = useState(!opening);
  useEffect(() => { if (built) return; const t = setTimeout(() => setBuilt(true), 240); return () => clearTimeout(t); }, [built]);
  const [land, setLand] = useState(LANDED), late = useRef<Moment[]>([]);
  const whereRef = useRef<Where | null>(null), piece = pieces.at(0);

  const task = asked(s), who = task?.who ?? s.turn, asking = task && s.keepers[who].seat === 'person' ? task : null;
  const mine = !!asking && !beat && held === who && !s.over;
  const passing = !!asking && !beat && !s.over && held !== who; // the phone changes hands
  const hand = held >= 0 ? held : people[0] ?? 0, seat = look ?? (solo ? hand : s.over ? hand : who), visiting = look !== null && look !== hand;
  const name = (i: number) => (solo && s.keepers[i].seat === 'person' ? 'You' : crew[i].name);
  // The hill runs behind the header and ends behind the dock. It is drawn as tall as it takes to have its middle halfway between them.
  const { fontScale } = useWindowDimensions(), large = Math.min(1.3, Math.max(1, fontScale));
  const room = height - inset.top - inset.bottom, size = width >= 700 && room > 800 ? docks.tablet : room < 690 ? docks.small : docks.phone;
  const talk = Math.round(size.talk * (1 + (large - 1) * 0.7)), over = BANNER - (size === docks.small ? 6 : -4), headB = inset.top + HEAD + over;
  const rest = talk + size.gap + size.purse + RISE + SAG + KEY + (size === docks.small ? 8 : 12), spare = room - HEAD - over - rest - width * 0.84;
  const cardW = Math.min(size.card * 1.18, Math.max(size.card, spare / CARD)), cardH = cardW * CARD, dockH = rest + cardH + inset.bottom;
  const dockW = Math.min(width, size.wide) - 20, dockTop = height - dockH, hillH = headB + dockTop, left = (width - dockW) / 2;
  const handY = dockTop + talk + size.gap + size.purse + RISE + cardH / 2, span = Math.min(width, hillH / 0.84), cy = hillH / 2;
  const well = (i: number) => [left + wellAt(dockW, i), dockTop + talk + size.gap + size.purse / 2] as const, spot = (at: { c: number; i: number }) => onHill(at, width, span, cy), middle = [width / 2, cy] as const;
  const free = mine && !visiting; // the hill and the hand answer to taps
  const turn = free && task?.t === 'turn';

  const seats = s.keepers.map((k) => k.seat), cheer = (h: Hill) => playMoments([{ t: 'over' }], { seats, won: !solo || winners(h).some((i) => h.keepers[i].seat === 'person') });
  const news = (from: Hill, to: Hill): Beat | null => {
    if (to.goals && (to.round > from.round || (to.over && !from.over))) {
      const r = from.round, points = to.keepers.map((k, i) => (k.goals[r] ? `${name(i)} +${k.goals[r]}` : '')).filter(Boolean).join(', ');
      return { who, long: true, line: `Round ${r + 1} is over. ${goals[to.goals[r]].name}: ${points || 'nobody'}.${to.over ? '' : ' Everyone gets 6 coins and an egg.'}` };
    }
    const lines = to.news.filter((n) => to.keepers[n.who].seat === 'bot').map((n) => (/^(passed|enticed|exc|expl)/.test(n.text) ? `${crew[n.who].name} ${n.text}` : n.text));
    return lines.length ? { who, line: lines.join(' ') } : null;
  };
  /** Lets everything that just happened be seen and heard. */
  const show = (from: Hill, to: Hill, played: Played | null = null) => {
    const list = moments(from, to), t = asked(to), n = serial();
    // The end has its own moment, once the last line has been read.
    const heard = list.filter((m) => m.t !== 'over');
    const had = dealt(from, hand), own = solo || held === hand;
    setFresh(own ? dealt(to, hand).filter((k) => !had.includes(k)) : []);
    const big = list.findLast((m) => m.t === 'lure' && dragons[m.id].size === 'large'), round = list.find((m) => m.t === 'round'), goal = list.find((m) => m.t === 'goal');
    // A large dragon is heard when it lands, after its entrance.
    if (big) { late.current = heard; playCue('play'); } else playMoments(heard, { seats });
    // Only what belongs to the purse on the screen flies, and only if that purse is still there afterwards.
    setLand(LANDED);
    if (!visiting && seat === (solo || !t ? hand : t.who)) { const b = burstOf(n, list, seat, well, spot, middle, big ? null : played); setLand(big ? b.land.map((v) => v && v + ENTRANCE) : b.land); if (b.pieces.length || b.played) setBursts((o) => [...o.slice(-3), b]); }
    const more: Piece[] = [];
    if (big?.t === 'lure') more.push({ n, t: 'dragon', id: big.id, who: name(big.who), before: from });
    if (round?.t === 'round') more.push({ n: n + 0.5, t: 'round', hill: to, round: round.round, points: goal?.t === 'goal' ? goal.points : null });
    if (more.length) setPieces((o) => [...o, ...more]);
    return list.length;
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
    const key = p.k === 'card' || p.k === 'dig' || p.k === 'lure' ? faceKey({ of: p.k === 'card' ? p.of : p.k === 'dig' ? 'cave' : 'dragon', id: p.id, show: p.k !== 'card' && p.show ? true : undefined }) : '', at = key ? whereRef.current?.(key) : null;
    // A card drawn from the display comes back into the hand; any other leaves it, for the hill or for the heap.
    const gone = at && !(p.k === 'card' && (p.from === 'show' || task?.t === 'keep')) ? { of: p.k === 'dig' || (p.k === 'card' && p.of === 'cave') ? 'cave' as const : 'dragon' as const, id: (p as { id: number }).id, x: at.x, y: handY, w: cardW, to: p.k === 'dig' || p.k === 'lure' ? spot({ c: p.c, i: p.i ?? (p.k === 'dig' ? dug(s.keepers[who], p.c) : filled(s.keepers[who], p.c)) }) : [at.x, handY - cardH] as const } : null;
    if (!show(s, n, gone) && p.k === 'res') playCue('key');
    const next = asked(n), same = next?.who === who && n.turn === s.turn && n.round === s.round && (next?.t !== 'turn' || task?.t !== 'turn');
    // Anything may be taken back until a hidden card has been seen.
    commit(n, news(s, n), same && n.decks.dragon.length === s.decks.dragon.length && n.decks.cave.length === s.decks.cave.length && !(p.k === 'pass'));
    if (p.k !== 'skip') setTold(null);
  };
  const undo = () => { const b = past.at(-1); if (!b) return; setLand(LANDED); setPast(past.slice(0, -1)); setFresh([]); setS(b); setSel(null); setGive(null); setStore({ hill: { state: b, level } }); };

  // Beats: one line about what happened, then on.
  const hurry = useRef<(() => void) | null>(null), act = useRef({ commit, news, cheer, show });
  useEffect(() => { act.current = { commit, news, cheer, show }; });
  useEffect(() => {
    if (!beat || !focused || piece) return;
    const end = () => { setBeat(null); setTold(beat); if (s.over) act.current.cheer(s); };
    const t = setTimeout(end, beat.long ? 3600 : 650 + beat.line.length * 12);
    hurry.current = () => { clearTimeout(t); end(); };
    return () => { clearTimeout(t); hurry.current = null; };
  }, [beat, focused, s, piece]);

  // A bot decides everything up to the end of its turn, a little at a time so the screen stays alive.
  useEffect(() => {
    if (beat || asking || s.over || !focused || !task || piece) return;
    let n = s, stop = false, lines: Hill['news'] = [];
    const from = s, step = () => {
      if (stop) return;
      const t = asked(n), before = n;
      if (t && n.keepers[t.who].seat === 'bot' && (n === s || t.t !== 'turn')) {
        n = choose(n, decide(n, level), true); lines = [...lines, ...n.news];
        if (n.round === from.round && !n.over) { setTimeout(step, 0); return; }
      }
      const done = { ...(n ?? before), news: lines };
      act.current.show(from, done);
      act.current.commit(done, act.current.news(from, done));
    };
    const t = setTimeout(step, 160);
    return () => { stop = true; clearTimeout(t); };
  }, [beat, asking, s, focused, task, level, piece]);

  useEffect(() => { if (!focused) return; ambience(s.over ? null : s.round); }, [focused, s.round, s.over]);
  useEffect(() => { if (focused) return () => ambience(null); }, [focused]);
  useEffect(() => { loadSounds(); return releaseSounds; }, []);
  const beginning = piece?.t === 'intro' ? piece.n : -1;
  useEffect(() => { if (beginning >= 0) playCue('round1'); }, [beginning]);
  const shown = (p: Piece, seen: boolean) => {
    setPieces((o) => o.filter((q) => q.n !== p.n));
    if (p.t === 'dragon') { playMoments(late.current, { seats }); late.current = []; }
    // The round has just been told in full, so the cats need not say it again.
    if (seen && p.t === 'round' && beat) { setBeat(null); setTold(beat); }
  };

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
    if (!give || give.length < 2) { playCue('key'); return setGive([...(give ?? []), r]); }
    const n = exchange(s, who, give[0], give[1], r); show(s, n); setPast([...past, s]); setS(n); setGive(null); setStore({ hill: { state: n, level } });
  };
  const onCard = (f: Face) => {
    if (f.top) return pick({ k: 'deck', of: f.of });
    if (free && task && task.t !== 'turn') { const p = picks.find((o) => o.k === 'card' && o.id === f.id && o.of === f.of); if (p && (task.t === 'fx' ? sel?.id === f.id && sel.of === f.of : sel?.id === f.id)) return pick(p); }
    playCue('draw'); setGive(null); setLeaving(false); setSel(sel?.id === f.id && sel.of === f.of ? null : f);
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
    : visiting ? `${name(seat)}: ${points[seat]} ${points[seat] === 1 ? 'point' : 'points'} so far, ${keeper.dragons.length} dragon and ${keeper.caves.length} cave cards in hand.`
    : !mine ? `${crew[who].name} is thinking.`
    : give ? give.length === 1 ? 'Two for one: tap a second resource to give.' : 'Now tap the one you want.'
    : leaving ? 'Pass for the rest of this round? You keep your coins.'
    : chosen && task ? `${chosen.of === 'dragon' ? dragonSays(chosen.id) : caveSays(chosen.id)}${why(chosen)}`
    : turn ? quiet ? 'Nothing left to do. Pass until the next round.' : `${told ? `${told.line} ` : ''}Tap a card to play it, or explore a cave.`
    : task ? prompt(s, task) : '';

  const coat = crew[beat ? beat.who : visiting ? seat : who].coat, skip = picks.some((p) => p.k === 'skip');
  const stand = useMemo(() => walking(s, seat), [s, seat]);

  const key = s.over ? 'over' : beat ? 'beat' : passing ? 'passing' : visiting ? 'visit' : !mine ? 'wait' : take ? 'take' : leaving ? 'leaving' : give ? 'give' : task?.t === 'turn' ? 'turn' : task?.t === 'order' ? 'order' : task?.t === 'more' ? 'more' : task?.t === 'nightly' ? 'nightly' : skip ? 'skip' : 'none';
  const back = past.length > 0 && <PawKey icon="undo" label="Take that back" onPress={undo} />;
  const tableKey = <Key icon="dragon" title={task?.t === 'marker' && mine ? 'Place a marker' : 'Table'} style={{ flex: 1 }} onPress={() => { setOpen(null); setAside(false); if (task?.t !== 'marker' || !mine) setBoard('cards'); }} />;
  const keys = key === 'passing' ? <Key coat={coat} title={`I am ${crew[who].name}`} style={{ flex: 1.3 }} onPress={() => { setHeld(who); setTold(told); }} />
    : key === 'visit' ? <>{tableKey}<Key coat={coat} title="My hill" style={{ flex: 1.3 }} onPress={() => setLook(null)} /></>
    : key === 'take' ? <>{back}<Key coat={coat} title={task?.t === 'start' || task?.t === 'trim' || task?.t === 'pay' ? 'Discard it' : task?.t === 'fx' && task.fx.t === 'tuck' ? 'Tuck it' : task?.t === 'keep' ? 'Keep it' : 'Draw it'} style={{ flex: 1.3 }} onPress={() => take && pick(take)} /></>
    : key === 'leaving' ? <><Key title="Not yet" style={{ flex: 1 }} onPress={() => setLeaving(false)} /><Key coat={coat} title="Yes, pass" style={{ flex: 1.3 }} onPress={() => pick({ k: 'pass' })} /></>
    : key === 'give' ? <Key title="Never mind" style={{ flex: 1 }} onPress={() => setGive(null)} />
    : key === 'turn' ? <>{back}{tableKey}{quiet ? <Key coat={coat} title="Pass" style={{ flex: 1.3 }} onPress={() => pick({ k: 'pass' })} /> : <Key title="Pass" style={{ flex: 1 }} onPress={() => { setSel(null); setLeaving(true); }} />}</>
    : key === 'order' ? <><Key title="Trade first" style={{ flex: 1 }} onPress={() => pick({ k: 'second' })} /><Key coat={coat} title="Card first" style={{ flex: 1.2 }} onPress={() => pick({ k: 'first' })} /></>
    : key === 'more' ? <>{back}<Key title="No" style={{ flex: 1 }} onPress={() => pick({ k: 'skip' })} /><Key coat={coat} title="Yes" style={{ flex: 1.1 }} onPress={() => pick({ k: 'yes' })} /></>
    : key === 'nightly' ? <Key coat={coat} title="All, left to right" style={{ flex: 1.3 }} onPress={() => pick({ k: 'yes' })} />
    : key === 'skip' ? <>{back}{tableKey}<Key title={task?.t === 'offer' ? 'Let it go' : 'Skip'} style={{ flex: 1.2 }} onPress={() => pick({ k: 'skip' })} /></>
    : key === 'none' ? <>{back}{tableKey}</> : null;

  const square = free && task?.t === 'marker' ? picks.flatMap((p) => (p.k === 'square' ? [p.row] : [])) : undefined;
  // Long explanations are set smaller, and the plank grows upwards when even that is not enough.
  const big = size === docks.tablet ? 1.18 : 1, [fs, lh] = say.length > 150 ? (size === docks.small ? [12.6, 14.8] : [13.5 * big, 16 * big]) : say.length > (dockW > 340 ? 72 : 60) ? [14.5 * big, 17.5 * big] : [16.5 * big, 20 * big];
  const again = () => {
    const n = newHill(s.keepers.map((k) => k.seat));
    setLook(null); setTold(null); setBursts([]); setHeld(solo ? people[0] : -1); commit(n, null);
    setFresh(solo ? dealt(n, people[0]) : []); setPieces([{ n: serial(), t: 'intro', hill: n }]);
  };

  // While a dragon makes its entrance the hill stays as it was, and what it earned waits. Then it lands.
  const entering = piece?.t === 'dragon' ? piece : null, opened = piece?.t !== 'intro';

  return (
    <View style={styles.page}>
      <StatusBar style="light" />
      <Stack.Screen options={{ contentStyle: { backgroundColor: night.sky } }} />
      <View style={{ position: 'absolute', left: 0, top: 0 }}>
        {built && <HillView under={headB} width={width} height={hillH} hill={entering?.before ?? s} who={seat} coat={crew[seat].coat} marks={entering ? NONE : marks} stand={entering ? null : stand} onPick={pick} />}
      </View>
      <View pointerEvents="none" style={{ position: 'absolute', left: 0, top: 0 }}><Shade width={width} height={headB + 26} /></View>
      <View pointerEvents="none" style={{ position: 'absolute', left: 0, top: dockTop - SILL }}><Ledge width={width} height={dockH + SILL} /></View>

      <View pointerEvents="box-none" style={{ position: 'absolute', top: inset.top, alignSelf: 'center', alignItems: 'center' }}>
        <Header hill={s} width={Math.min(width, 700) - 12} points={points} seat={seat} who={who} hand={hand} name={name} onSeat={setLook} onBack={() => (router.canGoBack() ? router.back() : router.replace('/'))} onSettings={() => router.push('/settings')} />
        {!s.over && <Banner hill={s} most={Math.min(width, 700) - 24} onPress={() => setBoard('goals')} />}
      </View>

      <View style={{ position: 'absolute', left, top: dockTop, width: dockW, bottom: inset.bottom + 6 }}>
        {s.over && !beat ? null : (
          <Animated.View key="turn" exiting={vanish} style={StyleSheet.absoluteFill}>
            <View style={{ height: talk, flexDirection: 'row', alignItems: 'center' }}>
              <View style={{ zIndex: 1 }}><Medal i={beat ? beat.who : visiting ? seat : who} size={size.talk} mood={beat ? 'look' : mine ? 'awake' : 'look'} /></View>
              <Plank r={16} still style={{ position: 'absolute', left: size.talk * 0.56, right: 0, bottom: 3 }} inside={[styles.line, { minHeight: talk - 6, paddingLeft: size.talk * 0.44 + 10 }]}>
                <Txt accessibilityLiveRegion="polite" maxFontSizeMultiplier={1.3} numberOfLines={7} c={night.parch} style={{ fontSize: fs, lineHeight: lh }}>{say}</Txt>
              </Plank>
            </View>
            <View style={{ marginTop: size.gap }}><Purse key={seat} keeper={keeper} height={size.purse} open={openRes} picked={give ?? []} land={land} onRes={free ? onRes : undefined} /></View>
            <View style={{ height: RISE + cardH + SAG, marginHorizontal: -left }}>
              {/* The first cards are dealt once the opening is over. */}
              {!opened ? null : row.length ? (
                <Hand key={task?.t === 'fx' && task.fx.t === 'card' && mine ? 'draw' : 'hand'} row={row} width={width} cardW={cardW} chosen={chosen ? faceKey(chosen) : null} fresh={fresh} dim={(f) => free && !usable(f)} left={(of) => s.decks[of].length} onCard={onCard} whereRef={whereRef} />
              ) : (
                <View style={[styles.none, { marginHorizontal: left }]}><Hollow r={14} /><Txt c={night.parch} style={{ textAlign: 'center' }}>{visiting || passing || !solo ? 'These cards are a secret.' : 'No cards in hand.'}</Txt></View>
              )}
            </View>
            <View style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: KEY }}>
              <Animated.View key={key} entering={fadeIn} exiting={vanish} style={[StyleSheet.absoluteFill, styles.act]}>{keys}</Animated.View>
            </View>
            {beat && <Pressable accessibilityRole="button" accessibilityLabel="Go on" style={StyleSheet.absoluteFill} onPress={() => hurry.current?.()} />}
          </Animated.View>
        )}
      </View>
      {s.over && !beat && <Animated.View key="over" entering={fadeIn} style={{ position: 'absolute', alignSelf: 'center', bottom: inset.bottom + 8 }}><Result s={s} width={Math.min(width - 12, 620)} height={Math.min(room - HEAD - 60, size === docks.small ? 392 : size === docks.tablet ? 560 : 474)} name={name} seat={seat} onSeat={setLook} onHome={() => router.dismissTo('/')} onAgain={again} /></Animated.View>}
      <Flights bursts={entering ? bursts.filter((b) => b.n < entering.n) : bursts} />
      {(board || (square && !aside)) && <Board hill={s} tab={board ?? 'guild'} open={open} rows={square} say={square ? prompt(s, task!) : undefined} onTab={(t) => setBoard(t)} onOpen={setOpen} onRow={(r) => pick({ k: 'square', row: r })} onClose={() => { setBoard(null); setAside(true); }} />}
      {piece && (
        <Stage key={piece.n} most={piece.t === 'dragon' ? 4000 : 9000} onDone={(seen) => shown(piece, seen)}>
          {piece.t === 'intro' ? <Intro hill={piece.hill} name={name} onDone={() => shown(piece, true)} />
            : piece.t === 'round' ? <RoundTurn hill={piece.hill} round={piece.round} points={piece.points} name={name} onDone={() => shown(piece, true)} />
            : <DragonArrives id={piece.id} who={piece.who} onDone={() => shown(piece, true)} />}
        </Stage>
      )}
    </View>
  );
}
const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: night.sky, overflow: 'hidden' },
  line: { justifyContent: 'center', paddingRight: 12, paddingVertical: 5 },
  none: { flex: 1, marginTop: RISE, marginBottom: SAG, alignItems: 'center', justifyContent: 'center' },
  act: { flexDirection: 'row', alignItems: 'flex-end', gap: 7 },
});
