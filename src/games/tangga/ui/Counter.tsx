import { useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { CatHead } from '../../../components/cat/CatHead';
import { Press } from '../../../components/Press';
import { Txt } from '../../../components/Txt';
import { play } from '../../../lib/feedback';
import { color, font } from '../../../theme';
import { HOME_GIFT, places } from '../engine';
import { crew, tints } from '../look';
import type { Builder, Card, Goods as Stock, Tint, Tower } from '../types';
import { BlockIcon, BridgeIcon, FlowerIcon, TallIcon } from './Figures';
import { FrogFace } from './FrogFace';
import { Bolt, Goods, isEmpty, Loop, OrderCard, Pieces } from './OrderCard';

const flow = (b: Builder, i: number) => { const c = b.slots[i].at(-1); return c ? c.each.block + c.each.bridge + c.each.tall * 3 : -1; };
type Chosen = { card: Card; slot: number };

/** What is being picked with this staircase's credits, and which pile each card goes on. */
export function useCart(state: Tower) {
  const b = state.players[state.turn];
  const [box, setBox] = useState<{ of: Tower; cart: Chosen[]; open: Card | null }>({ of: state, cart: [], open: null });
  const { cart, open } = box.of === state ? box : { cart: [], open: null };
  const save = (c: Chosen[], card: Card | null) => setBox({ of: state, cart: c, open: card });
  const left = (state.built?.credits ?? 0) - cart.reduce((n, c) => n + c.card.cost, 0);
  const pilesWith = (c: Chosen[]) => { const p = b.slots.map((x) => [...x]); for (const { card, slot } of c) p[slot].push(card); return p; };
  /** The pile it was on if that still works, else a free place, else whichever pile delivers least. */
  const put = (c: Chosen[], card: Card, was = -1) => {
    const spots = places(pilesWith(c)), taken = (i: number) => (c.some((o) => o.slot === i) ? 1 : 0);
    return [...c, { card, slot: spots.includes(was) ? was : [...spots].sort((x, y) => taken(x) - taken(y) || flow(b, x) - flow(b, y))[0] }];
  };
  const last = cart.at(-1), spots = last ? places(pilesWith(cart.slice(0, -1))) : [];
  return {
    cart, open, left, last,
    covers: !!last && pilesWith(cart.slice(0, -1))[last.slot].length > 0,
    /** Takes the card, puts it back, or only shows it when it costs too much. */
    toggle: (card: Card) => {
      play('card');
      if (cart.some((c) => c.card.id === card.id)) return save(cart.filter((c) => c.card.id !== card.id).reduce((c, o) => put(c, o.card, o.slot), [] as Chosen[]), null);
      save(card.cost > left ? cart : put(cart, card), card);
    },
    move: last && spots.length > 1 ? (slot: number) => { if (!spots.includes(slot)) return play('invalid'); play('card'); save([...cart.slice(0, -1), { ...last, slot }], last.card); } : undefined,
  };
}

/** Everything one card brings, for the cat to read out. */
export function Details({ card }: { card: Card }) {
  return (
    <View style={styles.details}>
      {!isEmpty(card.once) && <View style={styles.pair}><Bolt /><Goods gift={card.once} size={18} /><Txt maxFontSizeMultiplier={1} style={styles.small}>once</Txt></View>}
      {!isEmpty(card.each) && <View style={styles.pair}><Loop /><Goods gift={card.each} size={18} /></View>}
      {isEmpty(card.once) && isEmpty(card.each) && <Txt maxFontSizeMultiplier={1} v="label">Only bananas, no goods.</Txt>}
    </View>
  );
}

/** The six piles you may buy from, side by side. */
export function Market({ cards, width, height, picked, open, left, onPress }: { cards: Card[]; width: number; height: number; picked?: Card[]; open: Card | null; left?: number; onPress: (c: Card) => void }) {
  const gap = 6, w = Math.min(96, (width - gap * 5) / 6);
  return (
    <View style={{ flexDirection: 'row', gap, justifyContent: 'center' }}>
      {cards.map((c) => { const on = !!picked?.some((x) => x.id === c.id); return <OrderCard key={c.id} card={c} width={w} height={height} picked={on} open={open?.id === c.id} dim={!on && left !== undefined && c.cost > left} onPress={() => onPress(c)} />; })}
    </View>
  );
}

/** A player's cardboard shelf: what always arrives, then four places for cards. Only the top card of a pile delivers. */
export function Shelf({ builder, seat, height, incoming, onSlot, onNext }: { builder: Builder; seat: number; height: number; incoming?: Map<number, Card>; onSlot?: (i: number) => void; onNext?: () => void }) {
  const tall = height - 7, head = tall * 0.62, unit = 14 * height / 52;
  return (
    <View style={{ height }}>
      <View style={styles.plank} />
      <View style={styles.shelf}>
        <Press disabled={!onNext} onPress={onNext} accessibilityLabel={`${crew[seat].name} always gets ${HOME_GIFT.block} blocks and ${HOME_GIFT.bridge} arch`} accessibilityHint={onNext && 'Shows the next shelf'}
          style={[styles.home, { height: tall }, onNext && { backgroundColor: color.paper }]}>
          <CatHead still coat={crew[seat].coat} size={head} />
          <View><Goods gift={{ ...HOME_GIFT, bridge: 0 }} size={unit} /><Goods gift={{ ...HOME_GIFT, block: 0 }} size={unit} /></View>
          {onNext && <Svg width={8} height={14} viewBox="0 0 8 14"><Path d="M1.500 2l5 5-5 5" fill="none" stroke={color.ink} strokeWidth={2.500} strokeLinecap="round" strokeLinejoin="round" /></Svg>}
        </Press>
        {builder.slots.map((pile, i) => {
          const add = incoming?.get(i), top = add ?? pile.at(-1), deep = pile.length + (add ? 1 : 0);
          return (
            <Press key={i} quiet wrapStyle={{ flex: 1 }} disabled={!onSlot} onPress={() => onSlot?.(i)}
              style={[styles.slot, { height: tall }, top && [styles.card, { backgroundColor: top.tint === null ? color.lilac : tints[top.tint].base }], add && { borderColor: color.bell }]}
              accessibilityLabel={`Pile ${i + 1}, ${deep ? `${deep} ${deep > 1 ? 'cards' : 'card'}` : 'empty'}${add ? ', new card goes here' : ''}`}>
              {top && <View style={styles.tag}><Pieces gift={top.each} size={unit - 1} /></View>}
              {deep > 1 && <Txt maxFontSizeMultiplier={1} c={top?.tint === 1 ? color.paper : color.ink} style={styles.deep}>{deep} deep</Txt>}
            </Press>
          );
        })}
      </View>
    </View>
  );
}

const STOCK = [['block', BlockIcon, 'blocks'], ['bridge', BridgeIcon, 'arches'], ['tall', TallIcon, 'tall blocks']] as const;
/** The pieces in hand. `got` is what has just come in; `keep` turns the tall blocks into a switch. */
export function Basket({ hand, got, keep, guests, onFrog }: { hand: Stock; got?: Stock; keep?: { on: boolean; flip: () => void }; guests: boolean; onFrog?: () => void }) {
  return (
    <View style={styles.basket}>
      {STOCK.map(([k, Icon, label]) => (k === 'tall' && keep ? (
        <Press key={k} quiet onPress={keep.flip} wrapStyle={styles.cell} style={[styles.stock, styles.keep, keep.on && { backgroundColor: color.bell }]}
          accessibilityLabel={`${hand[k]} ${label}. ${keep.on ? 'Keeping them' : 'Using them'}`} accessibilityHint="Chooses whether tall blocks may be used" accessibilityState={{ selected: keep.on }}>
          <Icon size={28} /><View><Txt maxFontSizeMultiplier={1} style={[styles.count, { fontSize: 21, lineHeight: 23 }]}>{hand[k]}</Txt><Txt maxFontSizeMultiplier={1} style={{ fontSize: 13, lineHeight: 14 }}>{keep.on ? 'keep' : 'use'}</Txt></View>
        </Press>
      ) : (
        <View key={k} style={[styles.cell, styles.stock]} accessible accessibilityLabel={`${hand[k]} ${label}`}>
          <Icon size={32} /><Txt maxFontSizeMultiplier={1.1} style={styles.count}>{hand[k]}</Txt>
          {!!got?.[k] && <View style={styles.plus}><Txt v="label" maxFontSizeMultiplier={1} c={color.paper}>+{got[k]}</Txt></View>}
        </View>
      )))}
      {guests && !onFrog && <View style={styles.frog} />}
      {onFrog && <Press onPress={onFrog} style={styles.frog} accessibilityLabel="Ask the frog" accessibilityHint="Lends you a tall block now, and costs 3 bananas while he is yours"><FrogFace size={34} /></Press>}
    </View>
  );
}

/** The pieces that are yours to choose, each one a tap from block to arch and back. */
export function Swaps({ arches, onSwap }: { arches: boolean[]; onSwap: (i: number) => void }) {
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.swaps}>
      {arches.map((b, i) => (
        <Press key={i} quiet onPress={() => { play('card'); onSwap(i); }} style={[styles.token, { borderColor: b ? '#7A3B26' : '#C4552D' }]} accessibilityLabel={b ? 'Arch' : 'Block'} accessibilityHint="Swaps it">
          {b ? <BridgeIcon size={34} /> : <BlockIcon size={30} />}
        </Press>
      ))}
    </ScrollView>
  );
}

/** Which ground's cards to leaf through. */
export function Grounds({ tint, onPick }: { tint: Tint; onPick: (t: Tint) => void }) {
  return (
    <View style={{ flex: 1, flexDirection: 'row', gap: 6 }}>
      {([0, 1, 2] as Tint[]).map((t) => (
        <Press key={t} wrapStyle={{ flex: 1 }} onPress={() => onPick(t)} accessibilityLabel={`${tints[t].name} cards`} accessibilityState={{ selected: tint === t }}
          style={[styles.tab, tint === t && { backgroundColor: tints[t].soft, borderColor: tints[t].base }]}>
          <FlowerIcon tint={t} size={26} /><Txt v="label" numberOfLines={1} maxFontSizeMultiplier={1.1}>{['Light', 'Dark', 'Gold'][t]}</Txt>
        </Press>
      ))}
    </View>
  );
}
const styles = StyleSheet.create({
  details: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  pair: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  small: { fontSize: 13, lineHeight: 18 },
  plank: { position: 'absolute', left: -4, right: -4, bottom: 0, height: 8, borderRadius: 4, backgroundColor: color.box, borderTopWidth: 3, borderTopColor: color.boxLip },
  shelf: { flexDirection: 'row', gap: 6 },
  home: { minWidth: 62, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 4, borderRadius: 12, paddingHorizontal: 5 },
  slot: { borderRadius: 12, borderBottomLeftRadius: 3, borderBottomRightRadius: 3, borderWidth: 1.5, borderBottomWidth: 0, borderStyle: 'dashed', borderColor: '#7FAFBF', alignItems: 'center', justifyContent: 'center', gap: 1 },
  card: { borderStyle: 'solid', borderWidth: 3, borderBottomWidth: 0, borderColor: color.paper },
  tag: { minWidth: 34, height: 20, borderRadius: 8, paddingHorizontal: 4, backgroundColor: color.paper, alignItems: 'center', justifyContent: 'center' },
  deep: { fontFamily: font.bold, fontSize: 13, lineHeight: 15 },
  basket: { height: 56, borderRadius: 18, backgroundColor: '#A8CB9A', borderTopWidth: 7, borderTopColor: '#C4DFB8', flexDirection: 'row', alignItems: 'center', paddingHorizontal: 8 },
  cell: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  stock: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  count: { fontFamily: font.display, fontSize: 25, lineHeight: 32 },
  plus: { backgroundColor: color.pandan, borderRadius: 10, paddingHorizontal: 6, height: 21, justifyContent: 'center' },
  keep: { height: 44, borderRadius: 13, paddingHorizontal: 9, backgroundColor: color.paper },
  frog: { width: 48, height: 44, alignItems: 'center', justifyContent: 'center' },
  swaps: { flexGrow: 1, alignItems: 'center', justifyContent: 'center', gap: 8 },
  token: { width: 52, height: 52, borderRadius: 17, borderWidth: 3, backgroundColor: color.paper, alignItems: 'center', justifyContent: 'center' },
  tab: { height: 48, borderRadius: 18, borderWidth: 3, borderColor: color.paper, backgroundColor: color.paper, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 4 },
});
