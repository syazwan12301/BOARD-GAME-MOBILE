import { useEffect, useRef, type ReactNode } from 'react';
import { Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';
import Animated, { Easing, FadeOut, ReduceMotion, useAnimatedStyle, useReducedMotion, useSharedValue, withDelay, withSequence, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { fade, fadeIn } from '../../../components/motion';
import { PEACH } from '../look';
import type { Builder, Card } from '../types';
import { deckLayout, Shelf } from './Counter';
import { Jungle } from './Jungle';
import { OrderCard } from './OrderCard';

const PAD = 12, GAP = 8, HEAD = 22, LOG = 14, BORDER = 4;
const glide = Easing.inOut(Easing.cubic);

/**
 * The card shop, a clearing in the forest that opens over the table. The six cards are dealt out of the canopy, and
 * a card that is taken flies down to its pile on the deck, or back up when it is put back. One smooth flight each:
 * nothing bounces and nothing moves by itself.
 */
export function Shop({ cards, builder, seat, cart, open, left, talk, talkHeight, act, actHeight, onCard, onSlot, onNext, onClose }: {
  cards: Card[]; builder: Builder; seat: number; cart: { card: Card; slot: number }[]; open: Card | null; left?: number;
  talk: ReactNode; talkHeight: number; act: ReactNode; actHeight: number;
  onCard: (c: Card) => void; onSlot?: (i: number) => void; onNext?: () => void; onClose?: () => void;
}) {
  const inset = useSafeAreaInsets(), screen = useWindowDimensions();
  const W = Math.min(screen.width - 16, 620), inner = W - 2 * (PAD + BORDER), deck = deckLayout(inner);
  const w = (inner - 2 * GAP) / 3, shrink = deck.slot / w;
  const room = screen.height - inset.top - inset.bottom - 62, fixed = HEAD + talkHeight + actHeight + LOG + 3 * 10 + GAP + 2 * BORDER + 6;
  const h = Math.min(w * 1.3, (room - fixed) / (2 + shrink)), tall = h * shrink;
  const grid = HEAD + talkHeight + 10, deckY = grid + 2 * h + GAP + 10, actY = deckY + tall + LOG + 10, H = actY + actHeight + 6;
  return (
    <Animated.View entering={fadeIn} exiting={FadeOut.duration(fade.duration).reduceMotion(ReduceMotion.Never)} style={[StyleSheet.absoluteFill, styles.veil, { paddingTop: inset.top + 62, paddingBottom: inset.bottom }]} accessibilityViewIsModal>
      <Pressable style={StyleSheet.absoluteFill} onPress={onClose} accessible={false} />
      <View style={[styles.panel, { width: W, height: H + 2 * BORDER }]}>
        <Jungle width={W - 2 * BORDER} height={H} floor={H - actY + 5} />
        <View style={{ position: 'absolute', left: PAD, right: PAD, top: HEAD, height: talkHeight }}>{talk}</View>
        <View style={{ position: 'absolute', left: PAD, top: deckY }}>
          <Shelf builder={builder} seat={seat} width={inner} height={tall + LOG} incoming={new Map(cart.map((c) => [c.slot, c.card]))} onSlot={onSlot} onNext={onNext} />
        </View>
        {cards.map((c, i) => {
          const at = cart.findIndex((o) => o.card.id === c.id), on = at >= 0, slot = on ? cart[at].slot : 0;
          const under = on ? builder.slots[slot].length + cart.slice(0, at).filter((o) => o.slot === slot).length : 0;
          return (
            <Fly key={c.id} order={i} from={{ x: PAD + (inner - w) / 2, y: -h * 0.7 }} raised={on ? at + 1 : 0}
              x={PAD + (on ? deck.x(slot) : (i % 3) * (w + GAP))} y={on ? deckY + (under ? 5 : 0) : grid + Math.floor(i / 3) * (h + GAP)} scale={on ? shrink : 1}>
              <OrderCard card={c} width={w} height={h} picked={on} open={open?.id === c.id} dim={!on && left !== undefined && c.cost > left} onPress={() => onCard(c)} />
            </Fly>
          );
        })}
        <View style={{ position: 'absolute', left: PAD, right: PAD, top: actY, height: actHeight }}>{act}</View>
      </View>
    </Animated.View>
  );
}

/** Carries a card to wherever it belongs now, along one low arc. With Reduce Motion on it is simply there. */
function Fly({ x, y, scale, order, from, raised, children }: { x: number; y: number; scale: number; order: number; from: { x: number; y: number }; raised: number; children: ReactNode }) {
  const still = useReducedMotion(), dealt = useRef(false);
  const px = useSharedValue(still ? x : from.x), py = useSharedValue(still ? y : from.y), s = useSharedValue(still ? scale : 0.6), up = useSharedValue(0), turn = useSharedValue(still ? 0 : 1);
  useEffect(() => {
    const first = !dealt.current, wait = first ? order * 60 : 0, how = { duration: first ? 420 : 360, easing: glide };
    dealt.current = true;
    px.value = withDelay(wait, withTiming(x, how)); py.value = withDelay(wait, withTiming(y, how)); s.value = withDelay(wait, withTiming(scale, how)); turn.value = withDelay(wait, withTiming(0, how));
    if (!first) up.value = withSequence(withTiming(1, { duration: 180, easing: Easing.out(Easing.quad) }), withTiming(0, { duration: 180, easing: Easing.in(Easing.quad) }));
  }, [x, y, scale, order, px, py, s, up, turn]);
  const lean = (order % 3) - 1;
  const place = useAnimatedStyle(() => ({ transform: [{ translateX: px.value }, { translateY: py.value - up.value * 22 }, { rotate: `${turn.value * lean * 14}deg` }, { scale: s.value }] }));
  return <Animated.View style={[styles.fly, { zIndex: 1 + raised }, place]}>{children}</Animated.View>;
}

const styles = StyleSheet.create({
  veil: { alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(8, 48, 34, 0.45)' },
  panel: { borderRadius: 30, borderWidth: BORDER, borderColor: '#FCFBF5', backgroundColor: PEACH, overflow: 'hidden' },
  fly: { position: 'absolute', left: 0, top: 0, transformOrigin: '0% 0%' },
});
