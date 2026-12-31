import { StyleSheet, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { Press } from '../../../components/Press';
import { Txt } from '../../../components/Txt';
import { color, font } from '../../../theme';
import { tints } from '../look';
import type { Card, Gift, Tint } from '../types';
import { BlockIcon, BridgeIcon, Banana, TallIcon } from './Figures';

const many = (n: number, one: string) => n > 0 && `${n} ${one}${n > 1 ? 's' : ''}`;
export const words = (g: Gift) => [g.any && `${g.any} blocks or arches`, many(g.block, 'block'), many(g.bridge, 'arch').toString().replace('archs', 'arches').replace('false', ''), many(g.tall, 'tall block')].filter(Boolean).join(', ') || 'nothing';
export const describe = (c: Card) => `${c.tint === null ? 'Any ground' : tints[c.tint].name}, costs ${c.cost}, ${c.points} bananas. Once: ${words(c.once)}. Every turn: ${words(c.each)}`;

/** A block-or-bridge, your pick. */
export function EitherIcon({ size = 22 }: { size?: number }) {
  return (
    <View style={{ width: size * 1.36, height: size }}>
      <View style={{ position: 'absolute', left: 0, top: 0 }}><BlockIcon size={size * 0.74} /></View>
      <View style={{ position: 'absolute', right: 0, bottom: 0 }}><BridgeIcon size={size * 0.86} /></View>
    </View>
  );
}
export function Goods({ gift, size = 20 }: { gift: Gift; size?: number }) {
  const num = { fontFamily: font.display, fontSize: size * 0.86, lineHeight: size * 1.15 } as const;
  const kinds = ([['any', EitherIcon], ['block', BlockIcon], ['bridge', BridgeIcon], ['tall', TallIcon]] as const).filter(([k]) => gift[k] > 0);
  if (!kinds.length) return <View style={[styles.none, { marginVertical: size / 2 }]} />;
  return (
    <View style={styles.goods}>
      {kinds.map(([k, Icon]) => <View key={k} style={styles.one}><Txt maxFontSizeMultiplier={1} style={num}>{gift[k]}</Txt><Icon size={k === 'block' ? size * 0.86 : size} /></View>)}
    </View>
  );
}
export function Points({ n, size = 19 }: { n: number; size?: number }) {
  return (
    <View style={styles.goods}>
      <Txt maxFontSizeMultiplier={1} style={{ fontFamily: font.display, fontSize: size, lineHeight: size * 1.3 }}>{n}</Txt>
      <Banana size={size * 1.15} />
    </View>
  );
}

const Bolt = () => <Svg width={11} height={15} viewBox="0 0 11 15"><Path d="M6.5 0 0.5 8.5H5L4 15l6.5-9H6Z" fill={color.ink} /></Svg>;
export const Loop = ({ size = 14, c = color.ink }: { size?: number; c?: string }) => <Svg width={size} height={size} viewBox="0 0 16 16"><Path d="M13.4 9.5A5.6 5.6 0 1 1 12 4.2" fill="none" stroke={c} strokeWidth={2.2} strokeLinecap="round" /><Path d="M13.6 0.8v5.1H8.5Z" fill={c} /></Svg>;

/** One card, on the ground colour it needs. Price top left, bananas top right; the bolt comes once, the loop every turn. */
export function OrderCard({ card, width, picked, dim, onPress }: { card: Card; width: number; picked?: boolean; dim?: boolean; onPress?: () => void }) {
  const grounds = card.tint === null ? [0, 1, 2] as Tint[] : [card.tint];
  return (
    <Press onPress={onPress} disabled={!onPress} accessibilityLabel={describe(card)} accessibilityState={{ selected: !!picked, disabled: !onPress }}
      wrapStyle={{ width, opacity: dim ? 0.42 : 1, marginTop: picked ? -8 : 0, marginBottom: picked ? 8 : 0 }}>
      <View style={[styles.card, { borderColor: picked ? color.bell : color.paper }]}>
        <View style={[StyleSheet.absoluteFill, { flexDirection: 'row' }]}>{grounds.map((k) => <View key={k} style={{ flex: 1, backgroundColor: tints[k].base }} />)}</View>
        <View style={styles.top}>
          <View style={styles.cost}><Txt maxFontSizeMultiplier={1} style={{ fontFamily: font.display, fontSize: 21, lineHeight: 28 }}>{card.cost}</Txt></View>
          <View style={styles.points}><Points n={card.points} /></View>
        </View>
        <View style={styles.row}><Bolt /><View style={styles.fill}><Goods gift={card.once} size={18} /></View></View>
        <View style={[styles.row, { marginBottom: 5 }]}><Loop size={13} /><View style={styles.fill}><Goods gift={card.each} size={18} /></View></View>
      </View>
    </Press>
  );
}
const styles = StyleSheet.create({
  goods: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 5 },
  one: { flexDirection: 'row', alignItems: 'center', gap: 2 },
  none: { width: 14, height: 3, borderRadius: 2, backgroundColor: color.inkSoft, opacity: 0.4 },
  card: { borderRadius: 18, overflow: 'hidden', borderWidth: 4, gap: 4 },
  top: { flexDirection: 'row', justifyContent: 'space-between', height: 40 },
  cost: { minWidth: 36, height: 36, borderBottomRightRadius: 16, backgroundColor: color.paper, alignItems: 'center', justifyContent: 'center' },
  points: { height: 36, borderBottomLeftRadius: 16, backgroundColor: color.paper, paddingHorizontal: 6, justifyContent: 'center' },
  row: { marginHorizontal: 5, height: 30, borderRadius: 12, backgroundColor: 'rgba(253,252,246,0.94)', flexDirection: 'row', alignItems: 'center', paddingLeft: 7, paddingRight: 5 },
  fill: { flex: 1, alignItems: 'center' },
});
