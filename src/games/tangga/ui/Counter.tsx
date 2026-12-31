import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { CatHead } from '../../../components/cat/CatHead';
import { CatButton, FishButton } from '../../../components/Button';
import Svg, { Path } from 'react-native-svg';
import { Press } from '../../../components/Press';
import { Txt } from '../../../components/Txt';
import { play } from '../../../lib/feedback';
import { color, font } from '../../../theme';
import { pickBlocks } from '../ai';
import { HOME_GIFT, offers, places } from '../engine';
import { crew, tints } from '../look';
import type { Builder, Card, Tint, Tower } from '../types';
import { BlockIcon, BridgeIcon, FlowerIcon, TallIcon } from './Figures';
import { Goods, Loop, OrderCard, Points, words } from './OrderCard';

const flow = (b: Builder, i: number) => { const c = b.slots[i].at(-1); return c ? c.each.block + c.each.bridge + c.each.tall * 3 : -1; };

/** A player's own strip of jungle: what always arrives, then four places for cards. Only the top card of a pile delivers. */
export function Shelf({ builder, seat, incoming, onSlot, note }: { builder: Builder; seat: number; incoming?: Map<number, Card>; onSlot?: (i: number) => void; note?: string }) {
  return (
    <View style={{ gap: 6 }}>
      {note && <Txt v="label" style={{ textAlign: 'center' }}>{note}</Txt>}
      <View style={styles.jungle}>
        <Svg style={StyleSheet.absoluteFill} viewBox="0 0 360 90" preserveAspectRatio="none">
          <Path d="M70 90C60 40 110 8 210 10s160 30 150 80Z" fill="#6FA83A" opacity={0.55} /><Path d="M110 90c0-30 40-58 110-56s110 26 104 56Z" fill="#B9DB6B" opacity={0.5} />
          <Path d="M0 90C2 60 22 50 40 62c-4 8-6 18-6 28Zm360 0c-4-34-22-40-42-30 8 10 8 20 8 30ZM60 0c10 16 26 20 40 14C92 10 88 4 86 0Zm240 0c-2 14-14 20-30 16 6-4 8-10 8-16Z" fill="#0C3A2C" />
        </Svg>
        <View style={{ alignItems: 'center', width: 50 }} accessible accessibilityLabel={`${crew[seat].name} always gets ${HOME_GIFT.block} blocks and ${HOME_GIFT.bridge} arch`}>
          <CatHead coat={crew[seat].coat} size={32} />
          <View style={styles.home}><Goods gift={{ ...HOME_GIFT, bridge: 0 }} size={14} /><Goods gift={{ ...HOME_GIFT, block: 0 }} size={14} /></View>
        </View>
        {builder.slots.map((pile, i) => {
          const add = incoming?.get(i), top = add ?? pile.at(-1), deep = pile.length + (add ? 1 : 0);
          return (
            <Press key={i} wrapStyle={{ flex: 1 }} disabled={!onSlot} onPress={() => onSlot?.(i)} style={[styles.slot, top && { backgroundColor: top.tint === null ? color.lilac : tints[top.tint].base }, add && { borderColor: color.bell, borderWidth: 4 }]}
              accessibilityLabel={`Pile ${i + 1}, ${deep ? `${deep} ${deep > 1 ? 'cards' : 'card'}` : 'empty'}${add ? ', new card goes here' : ''}`}>
              {top && (
                <>
                  <View style={styles.slotTop}><Loop size={11} />{deep > 1 && <Txt maxFontSizeMultiplier={1} style={styles.deep}>{deep} deep</Txt>}</View>
                  <View style={styles.slotGoods}><Goods gift={top.each} size={15} /></View>
                </>
              )}
            </Press>
          );
        })}
      </View>
    </View>
  );
}

/** Spend this staircase's credits. */
export function Shop({ state, width, onDone }: { state: Tower; width: number; onDone: (cards: Card[], slots: number[]) => void }) {
  const { credits, tint } = state.built!, b = state.players[state.turn];
  const [cart, setCart] = useState<{ card: Card; slot: number }[]>([]);
  const left = credits - cart.reduce((n, c) => n + c.card.cost, 0);
  const pilesWith = (c: typeof cart) => { const p = b.slots.map((x) => [...x]); for (const { card, slot } of c) p[slot].push(card); return p; };
  /** The first free place, or failing that whichever pile delivers least. */
  const put = (c: typeof cart, card: Card) => [...c, { card, slot: [...places(pilesWith(c))].sort((x, y) => (c.some((o) => o.slot === x) ? 1 : 0) - (c.some((o) => o.slot === y) ? 1 : 0) || flow(b, x) - flow(b, y))[0] }];
  const toggle = (card: Card) => {
    if (cart.some((c) => c.card.id === card.id)) { play('card'); return setCart(cart.filter((c) => c.card.id !== card.id).reduce((c, o) => put(c, o.card), [] as typeof cart)); }
    if (card.cost > left) return play('invalid');
    play('card'); setCart(put(cart, card));
  };
  const last = cart.at(-1), spots = last ? places(pilesWith(cart.slice(0, -1))) : [];
  const move = (slot: number) => { if (last && spots.includes(slot)) { play('card'); setCart([...cart.slice(0, -1), { ...last, slot }]); } };
  const open = offers(state, tint), w = (width - 16) / 3;
  const covers = cart.some((c, i) => b.slots[c.slot].length > 0 || cart.findIndex((o) => o.slot === c.slot) !== i);
  return (
    <View style={{ gap: 12 }}>
      <View style={styles.head} accessible accessibilityLiveRegion="polite" accessibilityLabel={`${left} credits to spend on ${tints[tint].name} or any-ground cards`}>
        <FlowerIcon tint={tint} size={38} />
        <Txt style={{ fontFamily: font.display, fontSize: 25, lineHeight: 32, flex: 1 }} numberOfLines={1} adjustsFontSizeToFit>Take cards</Txt>
        <View style={styles.coin}><Txt maxFontSizeMultiplier={1} style={{ fontFamily: font.display, fontSize: 26, lineHeight: 34 }}>{left}</Txt></View>
      </View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, rowGap: 8, paddingTop: 6 }}>
        {open.map((c) => { const on = cart.some((x) => x.card.id === c.id); return <OrderCard key={c.id} card={c} width={w} picked={on} dim={!on && c.cost > left} onPress={() => toggle(c)} />; })}
      </View>
      <Shelf builder={b} seat={state.turn} incoming={new Map(cart.map((c) => [c.slot, c.card]))} onSlot={spots.length > 1 && b.slots.every((x) => x.length) ? move : undefined}
        note={!cart.length ? 'Your piles' : covers ? 'Covered cards stop delivering. Tap a pile to move the new card.' : 'Your piles'} />
      <CatButton title={cart.length ? `Take ${cart.length === 1 ? 'card' : `${cart.length} cards`}` : 'Take nothing'} onPress={() => onDone(cart.map((c) => c.card), cart.map((c) => c.slot))} coat={crew[state.turn].coat} />
    </View>
  );
}

/** Everything that arrives. A free choice is a token to flip between block and arch; the rest is fixed by the cards. */
export function Delivery({ state, onDone }: { state: Tower; onDone: (blocks: number) => void }) {
  const { any, block, bridge, tall } = state.gift;
  const [arches, setArches] = useState(() => { const n = pickBlocks(state); return Array.from({ length: any }, (_, i) => i >= n); });
  const free = arches.filter((b) => !b).length, all = { any: 0, block: block + free, bridge: bridge + any - free, tall };
  const short = all.block > state.supply.block || all.bridge > state.supply.bridge || all.tall > state.supply.tall;
  return (
    <View style={{ gap: 12 }}>
      <View style={styles.head} accessible accessibilityLiveRegion="polite" accessibilityLabel={`Your delivery: ${words(all)}`}>
        <Txt style={{ fontFamily: font.display, fontSize: 25, lineHeight: 32, flex: 1 }}>Your delivery</Txt>
      </View>
      <View style={styles.tokens}>
        {([['block', BlockIcon], ['bridge', BridgeIcon], ['tall', TallIcon]] as const).map(([k, Icon]) => (
          <View key={k} style={[styles.total, !all[k] && { opacity: 0.35 }]}><Icon size={36} /><Txt maxFontSizeMultiplier={1} style={{ fontFamily: font.display, fontSize: 28, lineHeight: 36 }}>{all[k]}</Txt></View>
        ))}
      </View>
      {any > 0 && (
        <View style={{ gap: 8 }}>
          <Txt>{any === 1 ? 'One is' : `${any} of them are`} your choice. Tap to swap block and arch.</Txt>
          <View style={styles.tokens}>
            {arches.map((b, i) => (
              <Press key={i} quiet onPress={() => { play('card'); setArches(arches.map((v, k) => (k === i ? !v : v))); }} style={[styles.token, { borderColor: b ? '#C4552D' : '#D9BC8C' }]}
                accessibilityLabel={b ? 'Arch' : 'Block'} accessibilityHint="Swaps it">
                {b ? <BridgeIcon size={36} /> : <BlockIcon size={32} />}
              </Press>
            ))}
          </View>
        </View>
      )}
      {state.built?.feast && <View style={styles.extra}><Txt v="heading" style={{ flex: 1 }}>Five blocks high! Bonus card</Txt><Points n={4} size={22} /></View>}
      {state.invited && <View style={styles.extra}><Txt v="heading" style={{ flex: 1 }}>The frog moves in with you</Txt><Points n={-3} size={22} /></View>}
      {short && <Txt v="label" accessibilityLiveRegion="polite">The tray is running out. This makes it the last round.</Txt>}
      <CatButton title="Take it all" coat={crew[state.turn].coat} onPress={() => onDone(free)} />
    </View>
  );
}

/** Leaf through the cards at any time, to plan which plate to start from. */
export function Browse({ state, width, onClose }: { state: Tower; width: number; onClose: () => void }) {
  const [tint, setTint] = useState<Tint>(0), w = (width - 16) / 3;
  return (
    <View style={{ gap: 12 }}>
      <View style={{ flexDirection: 'row', gap: 8 }}>
        {([0, 1, 2] as Tint[]).map((t) => (
          <Press key={t} wrapStyle={{ flex: 1 }} onPress={() => setTint(t)} accessibilityLabel={`${tints[t].name} cards`} accessibilityState={{ selected: tint === t }}
            style={[styles.tab, tint === t && { backgroundColor: tints[t].soft, borderColor: tints[t].base }]}>
            <FlowerIcon tint={t} size={tint === t ? 32 : 24} /><Txt v="label" numberOfLines={1} maxFontSizeMultiplier={1.1} style={{ fontSize: 14 }}>{['Light', 'Dark', 'Gold'][t]}</Txt>
          </Press>
        ))}
      </View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>{offers(state, tint).map((c) => <OrderCard key={c.id} card={c} width={w} />)}</View>
      {state.players.map((b, i) => <Shelf key={i} builder={b} seat={i} />)}
      <FishButton title="Back to building" onPress={onClose} style={{ alignSelf: 'center', width: 230 }} />
    </View>
  );
}
const styles = StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  coin: { minWidth: 48, height: 48, borderRadius: 24, backgroundColor: color.bell, borderWidth: 3, borderColor: color.mango, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 6 },
  jungle: { minHeight: 86, borderRadius: 20, overflow: 'hidden', backgroundColor: '#15503A', flexDirection: 'row', alignItems: 'center', gap: 5, padding: 7 },
  home: { backgroundColor: color.paper, borderRadius: 9, paddingHorizontal: 4, paddingVertical: 1, marginTop: 1 },
  slot: { height: 72, borderRadius: 13, borderWidth: 2.5, borderColor: color.paper, overflow: 'hidden', justifyContent: 'flex-end', padding: 3 },
  slotTop: { position: 'absolute', top: 3, left: 4, right: 4, height: 18, flexDirection: 'row', alignItems: 'center', gap: 3, backgroundColor: color.paper, borderRadius: 8, paddingHorizontal: 4 },
  slotGoods: { height: 36, borderRadius: 9, backgroundColor: color.paper, alignItems: 'center', justifyContent: 'center' },
  deep: { fontFamily: font.bold, fontSize: 12, lineHeight: 16 },
  total: { flex: 1, height: 62, borderRadius: 18, backgroundColor: color.sand, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  tokens: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  token: { width: 54, height: 54, borderRadius: 18, borderWidth: 3, backgroundColor: color.paper, alignItems: 'center', justifyContent: 'center' },
  extra: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: color.sand, borderRadius: 18, paddingHorizontal: 14, paddingVertical: 10 },
  tab: { height: 48, paddingHorizontal: 4, borderRadius: 18, borderWidth: 3, borderColor: color.line, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 5 },
});
