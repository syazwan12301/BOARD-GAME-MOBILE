import { memo } from 'react';
import { Image, StyleSheet, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { Press } from '../../../components/Press';
import { Txt } from '../../../components/Txt';
import { font } from '../../../theme';
import { caves, dragons, paths } from '../cards';
import { ability, bits, costBits, costText, list, traitName, upper, whenName } from '../describe';
import { EDGE, FADED, GLOW, INK, SHEET } from '../look';
import type { Deck, When } from '../types';
import { art } from './art';
import { Bits, Icon } from './Icon';

export const CARD = 1.42; // height over width
const dens = [require('../../../../assets/naga/den0.jpg'), require('../../../../assets/naga/den1.jpg'), require('../../../../assets/naga/den2.jpg'), require('../../../../assets/naga/den3.jpg'), require('../../../../assets/naga/den4.jpg')];
const ribbon: Record<When, string> = { play: '#F7E3B0', walk: '#D9E8C8', round: '#D6DDF0', end: '#F3D3CB' };
type Props = { width: number; on?: boolean; dim?: boolean; onPress?: () => void };

/** What a card says when it is read out, or when a cat explains it. */
export const dragonSays = (id: number) => { const d = dragons[id], a = ability(d); return `${d.name}, ${d.size === 'hatchling' ? 'a' : `a ${d.size},`} ${traitName[d.trait]} ${d.size === 'hatchling' ? 'hatchling' : 'dragon'}. ${whenName[a.when]}: ${a.text}.`; };
export const caveSays = (id: number) => `Cave card. ${upper(list(caves[id].fx))}.`;
const dragonLabel = (id: number) => { const d = dragons[id]; return `${dragonSays(id)} Costs ${costText(d)}. Worth ${d.points}. Lives in the ${d.homes.map((h) => paths[h].name.toLowerCase()).join(' or ')}. ${d.nests} ${d.nests === 1 ? 'nest' : 'nests'}.`; };

export const Card = memo(function Card({ of, id, width: w, on, dim, onPress }: Props & { of: Deck; id: number }) {
  const h = w * CARD, body = of === 'dragon' ? <Dragon id={id} w={w} /> : <Cave id={id} w={w} />;
  const frame = [styles.card, { width: w, height: h, borderRadius: w * 0.11, borderWidth: on ? 3 : 1.5 }, on ? { borderColor: GLOW } : { borderColor: INK }];
  const label = of === 'dragon' ? dragonLabel(id) : caveSays(id);
  if (!onPress) return <View style={[frame, dim && styles.dim]} accessible accessibilityLabel={label}>{body}</View>;
  return <Press quiet onPress={onPress} style={[frame, dim && styles.dim]} accessibilityLabel={label} accessibilityState={{ selected: !!on }}>{body}</Press>;
});

function Dragon({ id, w }: { id: number; w: number }) {
  const d = dragons[id], a = ability(d), cost = costBits(d), pip = Math.min(w * 0.175, (w * 0.84) / Math.max(1, cost.length));
  return (
    <>
      <View style={{ width: '100%', height: w * 0.98, overflow: 'hidden' }}>
        <Image source={dens[d.homes.length === 1 ? d.homes[0] : d.homes.length === 2 ? 3 : 4]} style={styles.fill} />
        <Image source={art[id]} style={{ position: 'absolute', left: w * 0.07, top: w * 0.09, width: w * 0.87, height: w * 0.87 }} />
        <View style={[styles.cost, { padding: w * 0.02, borderBottomRightRadius: w * 0.09 }]}>{cost.map((b, i) => typeof b !== 'string' && <Icon key={i} name={b.icon} size={pip} />)}</View>
        <View style={{ position: 'absolute', right: w * 0.02, top: w * 0.015, alignItems: 'center', justifyContent: 'center' }}>
          <Icon name="point" size={w * 0.27} />
          <Txt maxFontSizeMultiplier={1} style={{ position: 'absolute', top: w * 0.085, fontFamily: font.display, fontSize: w * 0.15, lineHeight: w * 0.18, color: INK }}>{d.points}</Txt>
        </View>
        {d.nests > 0 && <View style={[styles.nests, { borderTopLeftRadius: w * 0.09, paddingHorizontal: w * 0.03 }]}>{Array.from({ length: d.nests }, (_, i) => <Icon key={i} name="nest" size={w * 0.135} />)}</View>}
      </View>
      <View style={[styles.name, { height: w * 0.18, paddingHorizontal: w * 0.04, gap: w * 0.03 }]}>
        <Svg width={w * 0.2} height={w * 0.096} viewBox="0 0 46 22">{paths.map((p, i) => <Path key={i} d={`M${i * 16} 21V9a7 8 0 0 1 14 0v12Z`} fill={d.homes.includes(i) ? p.color : 'none'} stroke={d.homes.includes(i) ? INK : EDGE} strokeWidth={1.6} />)}</Svg>
        <Txt maxFontSizeMultiplier={1} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.6} style={{ flex: 1, fontFamily: font.bold, fontSize: Math.min(w * 0.115, (w * 1.16) / d.name.length), lineHeight: w * 0.14, color: INK }}>{d.name}</Txt>
      </View>
      <View style={[styles.does, { backgroundColor: ribbon[a.when], paddingHorizontal: w * 0.03 }]}>
        <Icon name={a.when} size={w * 0.15} />
        <View style={{ flex: 1 }}><Bits bits={a.bits} size={w * 0.155} width={w * 0.72} /></View>
      </View>
    </>
  );
}
function Cave({ id, w }: { id: number; w: number }) {
  const c = caves[id];
  return (
    <>
      <Image source={dens[c.look]} style={styles.fill} />
      <View style={{ position: 'absolute', left: 0, right: 0, top: w * 0.05, alignItems: 'center' }}><Icon name="cave" size={w * 0.24} /></View>
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
        <View style={[styles.gift, { paddingVertical: w * 0.06, paddingHorizontal: w * 0.05, borderRadius: w * 0.1, gap: w * 0.04 }]}>{c.fx.map((f, i) => <Bits key={i} bits={bits(f)} size={w * 0.21} width={w * 0.76} />)}</View>
      </View>
    </>
  );
}
/** The back of a deck, with how many cards are left in it. */
export function Back({ of, width: w, left, onPress }: { of: Deck; width: number; left: number; onPress?: () => void }) {
  return (
    <Press quiet disabled={!onPress} onPress={onPress} accessibilityLabel={`Top card of the ${of} deck, ${left} left`} style={[styles.card, { width: w, height: w * CARD, borderRadius: w * 0.11, borderWidth: 1.5, borderColor: INK, backgroundColor: of === 'dragon' ? '#2F7F83' : '#74539E', alignItems: 'center', justifyContent: 'center' }]}>
      <View style={[StyleSheet.absoluteFill, { margin: w * 0.06, borderRadius: w * 0.07, borderWidth: 1.5, borderColor: SHEET, opacity: 0.5 }]} />
      <Icon name={of} size={w * 0.56} />
      <Txt v="label" maxFontSizeMultiplier={1} c={SHEET} style={{ fontSize: Math.max(12, w * 0.15), marginTop: w * 0.06 }}>Top card</Txt>
      <Txt maxFontSizeMultiplier={1} c={SHEET} style={{ fontSize: Math.max(11, w * 0.12), lineHeight: w * 0.18 }}>{left} left</Txt>
    </Press>
  );
}
export const faded = { color: FADED } as const;
const styles = StyleSheet.create({
  card: { backgroundColor: SHEET, overflow: 'hidden' },
  dim: { opacity: 0.5 },
  fill: { position: 'absolute', width: '100%', height: '100%' },
  cost: { position: 'absolute', left: 0, top: 0, backgroundColor: 'rgba(251,246,235,0.86)', alignItems: 'center' },
  nests: { position: 'absolute', right: 0, bottom: 0, flexDirection: 'row', backgroundColor: 'rgba(251,246,235,0.86)' },
  name: { flexDirection: 'row', alignItems: 'center', borderTopWidth: 1.5, borderColor: INK },
  does: { flex: 1, flexDirection: 'row', alignItems: 'center' },
  gift: { backgroundColor: 'rgba(251,246,235,0.92)', borderWidth: 1.5, borderColor: INK },
});
