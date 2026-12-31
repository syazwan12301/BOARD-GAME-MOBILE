import { StyleSheet, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { Press } from '../../../components/Press';
import { Txt } from '../../../components/Txt';
import { color, font } from '../../../theme';
import { tints } from '../look';
import type { Card, Gift } from '../types';
import { BlockIcon, BridgeIcon, Banana, TallIcon } from './Figures';
import { CardArt } from './Jungle';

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

/** One line of a card: what it gives, and whether that is once or every turn. */
function Supply({ gift, each, height }: { gift: Gift; each?: boolean; height: number }) {
  const n = gift.block + gift.bridge + gift.tall, icon = height * 0.56, none = isEmpty(gift);
  return (
    <View style={[styles.supply, { height, opacity: none ? 0.55 : 1 }]}>
      <View style={{ width: height * 0.82, alignItems: 'center' }}>
        {each ? <Loop size={height * 0.44} /> : <Bolt size={height * 0.5} />}
        <Txt maxFontSizeMultiplier={1} numberOfLines={1} style={{ fontSize: height * 0.25, lineHeight: height * 0.32 }}>{each ? 'repeat' : 'once'}</Txt>
      </View>
      <View style={styles.fill}><Pieces gift={gift} size={icon * (n > 3 ? 0.72 : n > 2 ? 0.86 : 1)} /></View>
    </View>
  );
}
/**
 * One card, laid out like the printed ones: price top left, bananas top right, then what it brings at once and what
 * it brings every turn, on the ground it needs. Any-ground cards bring nothing every turn.
 */
export function OrderCard({ card, width, height, picked, open, dim, onPress }: { card: Card; width: number; height: number; picked?: boolean; open?: boolean; dim?: boolean; onPress: () => void }) {
  const tab = height * 0.3, row = height * 0.27;
  return (
    <Press quiet onPress={onPress} accessibilityLabel={describe(card)} accessibilityState={{ selected: !!picked }}>
      <View style={[styles.card, { width, height, borderColor: picked || open ? color.bell : color.paper }]}>
        <View style={StyleSheet.absoluteFill}><CardArt tint={card.tint} cost={card.cost} width={width - 6} height={height - 6} /></View>
        <View style={[styles.tab, { left: 0, height: tab, width: tab * 0.94, borderBottomRightRadius: 12 }]}><Coin n={card.cost} size={tab * 0.76} /></View>
        <View style={[styles.tab, { right: 0, height: tab, width: tab * 0.94, borderBottomLeftRadius: 12 }]}>
          <Txt maxFontSizeMultiplier={1} style={{ fontFamily: font.display, fontSize: tab * 0.46, lineHeight: tab * 0.5 }}>{card.points}</Txt><Banana size={tab * 0.44} />
        </View>
        <View style={{ gap: height * 0.03, padding: 4 }}><Supply gift={card.once} height={row} /><Supply each gift={card.each} height={row} /></View>
        {dim && !open && <View style={[StyleSheet.absoluteFill, { backgroundColor: 'rgba(20, 75, 54, 0.45)' }]} />}
      </View>
    </Press>
  );
}
const styles = StyleSheet.create({
  goods: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 5 },
  one: { flexDirection: 'row', alignItems: 'center', gap: 2 },
  none: { width: 14, height: 3, borderRadius: 2, backgroundColor: color.inkSoft, opacity: 0.4 },
  coin: { backgroundColor: color.bell, borderColor: color.mango, alignItems: 'center', justifyContent: 'center' },
  card: { overflow: 'hidden', borderWidth: 3, borderRadius: 14, justifyContent: 'flex-end', backgroundColor: color.paper, boxShadow: '0 3px 0 rgba(8, 48, 34, 0.35)' },
  tab: { position: 'absolute', top: 0, backgroundColor: color.paper, alignItems: 'center', justifyContent: 'center' },
  supply: { flexDirection: 'row', alignItems: 'center', borderRadius: 9, paddingHorizontal: 2, backgroundColor: color.paper },
  fill: { flex: 1, alignItems: 'center', justifyContent: 'center' },
});
