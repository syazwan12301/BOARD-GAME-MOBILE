import { memo, useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withDelay, withTiming } from 'react-native-reanimated';
import type { Moment, Spot } from '../fx/moments';
import { TIMING } from '../fx/sound';
import type { IconName } from '../icons';
import type { Deck } from '../types';
import { Card, CARD } from './Cards';
import { Icon } from './Icon';
import { FLY, RESICON } from './Purse';

type P = readonly [number, number];
type Piece = { key: string; icon: IconName; from: P; to: P; wait: number; leaves: boolean };
/** A card that was just played, and where in the hand it was. */
export type Played = { of: Deck; id: number; x: number; y: number; w: number; to: P };
/** `land` is when each well of the purse gets its first piece. */
export type Burst = { n: number; pieces: Piece[]; played: Played | null; land: number[] };
const MOST = 5;
let last = 0;
/** A new number each time, to tell one thing on the screen from the next. */
export const serial = () => ++last;

/** Where a space of the hill is on the screen while nobody has turned it. `span` is how wide the hill is drawn, `cy` its middle. */
export const onHill = (at: Spot, width: number, span: number, cy: number): P => [width / 2 + span * (at.i * 0.175 - 0.265), cy + span * (at.c - 1) * 0.26];

/** What flies for one step of the game: earnings from the hill to the purse, payments back out of it. */
export function burstOf(n: number, list: Moment[], who: number, well: (i: number) => P, hill: (at: Spot) => P, middle: P, played: Played | null): Burst {
  const mine = list.filter((m) => 'who' in m && m.who === who), cause = mine.find((m) => m.t === 'lure' || m.t === 'dig'), walk = mine.find((m) => m.t === 'walk');
  const away = cause && (cause.t === 'lure' || cause.t === 'dig') ? hill(cause.at) : walk?.t === 'walk' ? hill({ c: walk.c, i: 1 }) : middle, pieces: Piece[] = [];
  // Each earning leaves the hill with its own sound, once the rock has broken or the dragon has landed.
  const land = [0, 0, 0, 0, 0, 0]; let wait = (cause?.t === 'lure' ? TIMING.land : cause ? TIMING.dig : 0) + TIMING.gap;
  const send = (icon: IconName, many: number, slot: number, src: P = away) => {
    const leaves = many < 0;
    if (!leaves) land[slot] = wait + FLY - 80;
    for (let i = 0; i < Math.min(MOST, Math.abs(many)); i++) pieces.push({ key: `${icon}${slot}${i}${pieces.length}`, icon, from: leaves ? well(slot) : src, to: leaves ? src : well(slot), wait: leaves ? i * 45 : wait + i * 70, leaves });
    if (!leaves) wait += TIMING.gap;
  };
  for (const m of mine) {
    if (m.t === 'coin') send('coin', m.n, 0);
    else if (m.t === 'res') send(RESICON[m.r], m.n, 2 + m.r);
    else if (m.t === 'egg') send('egg', m.n, 1, m.at === 'nest' ? undefined : hill(m.at));
  }
  return { n, pieces, played, land };
}

/** Everything in the air. It takes no touches, and each piece flies once. */
export const Flights = memo(function Flights({ bursts }: { bursts: Burst[] }) {
  const still = useReducedMotion();
  if (still) return null;
  return <View pointerEvents="none" aria-hidden accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={StyleSheet.absoluteFill}>{bursts.map((b) => <View key={b.n} style={StyleSheet.absoluteFill}>{b.pieces.map((p) => <Fly key={p.key} p={p} />)}{b.played && <Lift p={b.played} />}</View>)}</View>;
});
const SIZE = 26;
const Fly = memo(function Fly({ p }: { p: Piece }) {
  const t = useSharedValue(0), { from: [ax, ay], to: [bx, by], leaves } = p;
  useEffect(() => { t.value = withDelay(p.wait, withTiming(1, { duration: leaves ? 380 : FLY, easing: leaves ? Easing.out(Easing.quad) : Easing.bezier(0.45, 0, 0.25, 1) })); }, [t, p, leaves]);
  // Earnings hop up off the hill before they fall into the purse; the side they swing to depends on where they come from.
  const cx = (ax + bx) / 2 + (bx < ax ? 40 : -40), cy = Math.min(ay, by) - (leaves ? 0 : 46);
  const fly = useAnimatedStyle(() => {
    const k = t.value, u = 1 - k, near = Math.min(1, k * 7), gone = leaves ? 1 - Math.max(0, k - 0.55) / 0.45 : k >= 1 ? 0 : 1;
    return { opacity: k === 0 ? 0 : near * gone, transform: [{ translateX: u * u * ax + 2 * u * k * cx + k * k * bx - SIZE / 2 }, { translateY: u * u * ay + 2 * u * k * cy + k * k * by - SIZE / 2 }, { scale: leaves ? 1 - k * 0.35 : 0.7 + Math.sin(Math.min(1, k * 1.15) * Math.PI) * 0.6 }] };
  });
  return <Animated.View style={[styles.at, fly]}><Icon name={p.icon} size={SIZE} /></Animated.View>;
});
/** The card leaves the hand, draws back for a moment, then goes to its cave and is gone. */
const Lift = memo(function Lift({ p }: { p: Played }) {
  const t = useSharedValue(0), { x, y, w, to } = p;
  useEffect(() => { t.value = withTiming(1, { duration: 520, easing: Easing.bezier(0.5, -0.12, 0.3, 1) }); }, [t]);
  const go = useAnimatedStyle(() => { const k = t.value; return { opacity: Math.min(1, (1 - k) * 2.6), transform: [{ perspective: 800 }, { translateX: x + (to[0] - x) * k - w / 2 }, { translateY: y + (to[1] - y) * k - (w * CARD) / 2 }, { rotateX: `${k * 38}deg` }, { scale: 1.07 - k * 0.72 }] }; });
  const flash = useAnimatedStyle(() => ({ opacity: Math.max(0, t.value - 0.25) * 1.1 }));
  return <Animated.View style={[styles.at, go]}><Card of={p.of} id={p.id} width={w} /><Animated.View style={[StyleSheet.absoluteFill, { borderRadius: w * 0.09, backgroundColor: '#FFF0C2' }, flash]} /></Animated.View>;
});
const styles = StyleSheet.create({ at: { position: 'absolute', left: 0, top: 0 } });
