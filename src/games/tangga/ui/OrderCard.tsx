import { StyleSheet, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { PawPrint } from '../../../components/Box';
import { Press } from '../../../components/Press';
import { Txt } from '../../../components/Txt';
import { color, font } from '../../../theme';
import { tints } from '../look';
import type { Card, Gift, Tint } from '../types';
import { BlockIcon, BridgeIcon, Banana, TallIcon } from './Figures';

const many = (n: number, one: string) => n > 0 && `${n} ${one}${n > 1 ? 's' : ''}`;
const list = (g: Gift) => [g.any && `${g.any} blocks or arches`, many(g.block, 'block'), g.bridge > 0 && `${g.bridge} ${g.bridge > 1 ? 'arches' : 'arch'}`, many(g.tall, 'tall block')].filter(Boolean);
export const words = (g: Gift) => list(g).join(', ') || 'nothing';
/** The same, as part of a sentence. */
export const sentence = (g: Gift) => list(g).join(', ').replace(/, ([^,]*)$/, ' and $1') || 'nothing';
export const describe = (c: Card) => `${c.tint === null ? 'Any ground' : tints[c.tint].name}, costs ${c.cost}, ${c.points} bananas. Once: ${words(c.once)}. Every turn: ${words(c.each)}`;
export const isEmpty = (g: Gift) => !(g.any + g.block + g.bridge + g.tall);

/** A block-or-bridge, your pick. */
export function EitherIcon({ size = 22 }: { size?: number }) {
  return (
    <View style={{ width: size * 1.36, height: size }}>
      <View style={{ position: 'absolute', left: 0, top: 0 }}><BlockIcon size={size * 0.74} /></View>
      <View style={{ position: 'absolute', right: 0, bottom: 0 }}><BridgeIcon size={size * 0.86} /></View>
    </View>
  );
}
const KINDS = [['any', EitherIcon], ['block', BlockIcon], ['bridge', BridgeIcon], ['tall', TallIcon]] as const;
export function Goods({ gift, size = 20 }: { gift: Gift; size?: number }) {
  const num = { fontFamily: font.display, fontSize: size * 0.86, lineHeight: size * 1.15 } as const;
  const kinds = KINDS.filter(([k]) => gift[k] > 0);
  if (!kinds.length) return <View style={[styles.none, { marginVertical: size / 2 }]} />;
  return (
    <View style={styles.goods}>
      {kinds.map(([k, Icon]) => <View key={k} style={styles.one}><Txt maxFontSizeMultiplier={1} style={num}>{gift[k]}</Txt><Icon size={k === 'block' ? size * 0.86 : size} /></View>)}
    </View>
  );
}
/** Goods laid out piece by piece, to count at a glance where a number would be too small to read. */
export function Pieces({ gift, size }: { gift: Gift; size: number }) {
  if (gift.any) return <Goods gift={gift} size={size + 2} />;
  const all = KINDS.flatMap(([k, Icon]) => Array.from({ length: gift[k] }, () => Icon));
  if (!all.length) return <View style={styles.none} />;
  return <View style={{ flexDirection: 'row' }}>{all.map((Icon, i) => <View key={i} style={i > 0 && { marginLeft: all.length > 3 ? -2 : 0 }}><Icon size={size} /></View>)}</View>;
}
export function Points({ n, size = 19 }: { n: number; size?: number }) {
  return (
    <View style={[styles.goods, { gap: 3 }]}>
      <Txt maxFontSizeMultiplier={1} style={{ fontFamily: font.display, fontSize: size, lineHeight: size * 1.3 }}>{n}</Txt>
      <Banana size={size * 1.15} />
    </View>
  );
}

export const Bolt = ({ size = 15 }: { size?: number }) => <Svg width={size * 0.73} height={size} viewBox="0 0 11 15"><Path d="M6.5 0 0.5 8.5H5L4 15l6.5-9H6Z" fill={color.ink} /></Svg>;
export const Loop = ({ size = 14, c = color.ink }: { size?: number; c?: string }) => <Svg width={size} height={size} viewBox="0 0 16 16"><Path d="M13.4 9.5A5.6 5.6 0 1 1 12 4.2" fill="none" stroke={c} strokeWidth={2.2} strokeLinecap="round" /><Path d="M13.6 0.8v5.1H8.5Z" fill={c} /></Svg>;
export const Coin = ({ n, size }: { n: number; size: number }) => (
  <View style={[styles.coin, { minWidth: size, height: size, borderRadius: size / 2, borderWidth: size > 30 ? 3 : 1.5 }]}>
    <Txt maxFontSizeMultiplier={1} style={{ fontFamily: font.display, fontSize: size * 0.62, lineHeight: size * 0.82 }}>{n}</Txt>
  </View>
);

/**
 * One card, small enough for all six to stand side by side: its price on the ground colour it needs, what it brings
 * (loop: every turn, bolt: once), and its bananas. The cat reads out the rest of whichever card is touched.
 */
export function OrderCard({ card, width, height, picked, open, dim, onPress }: { card: Card; width: number; height: number; picked?: boolean; open?: boolean; dim?: boolean; onPress: () => void }) {
  const grounds = card.tint === null ? [0, 1, 2] as Tint[] : [card.tint], daily = !isEmpty(card.each), k = height / 70;
  return (
    <Press quiet onPress={onPress} accessibilityLabel={describe(card)} accessibilityState={{ selected: !!picked }} wrapStyle={{ width, opacity: dim && !open ? 0.5 : 1 }}>
      <View style={[styles.card, { height, borderColor: picked ? color.bell : open ? color.inkSoft : color.paper }]}>
        <View style={[styles.price, { height: 25 * k }]}>
          <View style={[StyleSheet.absoluteFill, { flexDirection: 'row' }]}>{grounds.map((g) => <View key={g} style={{ flex: 1, backgroundColor: tints[g].base }} />)}</View>
          <Coin n={card.cost} size={21 * k} />
          {(picked || daily || !isEmpty(card.once)) && <View style={[styles.sign, { width: 17 * k, height: 17 * k }]}>{picked ? <PawPrint size={12 * k} /> : daily ? <Loop size={11 * k} /> : <Bolt size={12 * k} />}</View>}
        </View>
        <View style={styles.fill}><Pieces gift={daily ? card.each : card.once} size={13 * k} /></View>
        <Points n={card.points} size={15 * k} />
      </View>
    </Press>
  );
}
const styles = StyleSheet.create({
  goods: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 5 },
  one: { flexDirection: 'row', alignItems: 'center', gap: 2 },
  none: { width: 14, height: 3, borderRadius: 2, backgroundColor: color.inkSoft, opacity: 0.4 },
  coin: { backgroundColor: color.bell, borderColor: color.mango, alignItems: 'center', justifyContent: 'center' },
  card: { borderRadius: 14, overflow: 'hidden', borderWidth: 3, backgroundColor: color.paper },
  price: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 2, borderRadius: 10, overflow: 'hidden' },
  sign: { borderRadius: 9, backgroundColor: color.paper, alignItems: 'center', justifyContent: 'center' },
  fill: { flex: 1, alignItems: 'center', justifyContent: 'center' },
});
