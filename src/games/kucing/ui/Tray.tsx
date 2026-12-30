import { StyleSheet, View } from 'react-native';
import { Button } from '../../../components/Button';
import { Press } from '../../../components/Press';
import { Txt } from '../../../components/Txt';
import { color, playerColor, radius } from '../../../theme';
import type { Kind, Player } from '../types';
import { CatImage } from './CatImage';
import type { HandCount } from './usePlayback';

type Props = {
  owner: Player; hand: HandCount; title: string;
  active: boolean; // this side is to move and is a person
  waiting?: boolean; // bot is thinking
  selected: Kind; onSelect: (k: Kind) => void;
  grow?: { text: string; onConfirm: (() => void) | null };
  flipped?: boolean;
};

/** One side's waiting cats. Tap a stack to choose what to drop. */
export function Tray({ owner, hand, title, active, waiting, selected, onSelect, grow, flipped }: Props) {
  const p = playerColor[owner];
  return (
    <View style={[styles.tray, { backgroundColor: active || waiting ? p.soft : color.paper }, flipped && { transform: [{ rotate: '180deg' }] }]}>
      {grow ? (
        <View style={styles.grow}>
          <Txt v="heading" style={{ flex: 1 }}>{grow.text}</Txt>
          {grow.onConfirm && <Button title="Grow" kind="deep" onPress={grow.onConfirm} />}
        </View>
      ) : (
        <>
          <View style={{ flex: 1 }}><Txt v="heading" numberOfLines={2} accessibilityLiveRegion="polite">{title}</Txt></View>
          {(['kitten', 'cat'] as const).map((k) => {
            const on = active && selected === k && hand[k] > 0;
            return (
              <Press key={k} onPress={() => onSelect(k)} disabled={!active || !hand[k]}
                accessibilityLabel={`${hand[k]} ${k === 'kitten' ? 'kittens' : 'cats'} waiting`} accessibilityState={{ selected: on, disabled: !active || !hand[k] }}
                style={[styles.stack, on && { backgroundColor: color.paper, borderColor: p.dark }]}>
                <View style={{ opacity: hand[k] ? 1 : 0.25 }}><CatImage owner={owner} kind={k} size={k === 'cat' ? 52 : 44} /></View>
                <Txt v="label" c={hand[k] ? color.ink : color.inkSoft}>{k === 'kitten' ? 'Kitten' : 'Cat'} {hand[k]}</Txt>
              </Press>
            );
          })}
        </>
      )}
    </View>
  );
}
const styles = StyleSheet.create({
  tray: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 96, borderRadius: radius.l, paddingLeft: 18, paddingRight: 8, paddingVertical: 6 },
  stack: { width: 82, height: 84, borderRadius: radius.m, borderWidth: 3, borderColor: 'transparent', alignItems: 'center', justifyContent: 'flex-end', paddingBottom: 5 },
  grow: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 12, paddingRight: 8 },
});
