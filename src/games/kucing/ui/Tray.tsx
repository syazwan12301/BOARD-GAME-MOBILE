import { StyleSheet, View } from 'react-native';
import { FishButton } from '../../../components/Button';
import { CatHead, type Mood } from '../../../components/cat/CatHead';
import { coats, playerCoat } from '../../../components/cat/coats';
import { Tail } from '../../../components/cat/Tail';
import { Pop } from '../../../components/Box';
import { Press } from '../../../components/Press';
import { Txt } from '../../../components/Txt';
import { color, font, playerColor } from '../../../theme';
import type { Kind, Player } from '../types';
import { CatImage } from './CatImage';
import type { HandCount } from './usePlayback';

type Props = {
  owner: Player; hand: HandCount; title: string;
  active: boolean; // this side is to move and is a person
  waiting?: boolean; // bot is thinking
  selected: Kind; onSelect: (k: Kind) => void;
  grow?: { text: string; onConfirm: () => void };
  flipped?: boolean;
};
export const TRAY_HEIGHT = 124;

/**
 * Each side of the table is a big cat with its small ones on its belly. It naps until its turn comes
 * round, so you can tell who is up from across the room. Tap a stack to choose what to drop.
 */
export function Tray({ owner, hand, title, active, waiting, selected, onSelect, grow, flipped }: Props) {
  const name = playerCoat[owner], c = coats[name];
  const mood: Mood = grow ? 'happy' : waiting ? 'look' : active ? 'awake' : 'sleep';
  return (
    <View style={[styles.wrap, flipped && { transform: [{ rotate: '180deg' }] }]}>
      <Tail coat={name} size={40} still={mood === 'sleep'} style={{ right: 6, top: -14 }} />
      {[22, 60].map((left) => <View key={left} style={[styles.foot, { left, backgroundColor: c.muzzle }]} />)}
      <View style={[styles.foot, { right: 34, backgroundColor: c.muzzle }]} />
      <View style={[styles.body, { backgroundColor: c.fur }]}>
        <View style={styles.name}>
          <Txt v="label" c={owner ? color.paper : color.ink} numberOfLines={2} style={{ textAlign: 'center', lineHeight: 17 }} accessibilityLiveRegion="polite">{title}</Txt>
        </View>
        <View style={[styles.belly, { backgroundColor: c.muzzle }]}>
          {grow ? (
            <>
              <Txt v="label" style={{ flex: 1, paddingLeft: 4 }} accessibilityLiveRegion="polite">{grow.text}</Txt>
              <FishButton title="Grow" onPress={grow.onConfirm} style={{ width: 126, marginTop: 5 }} />
            </>
          ) : (['kitten', 'cat'] as const).map((k) => {
            const on = active && selected === k && hand[k] > 0, none = !hand[k];
            return (
              <Press key={k} onPress={() => onSelect(k)} disabled={!active || none} wrapStyle={{ flex: 1 }}
                accessibilityLabel={`${hand[k]} ${k === 'kitten' ? 'kittens' : 'cats'} waiting`} accessibilityState={{ selected: on, disabled: !active || none }}
                style={styles.stack}>
                <View style={[styles.cushion, { backgroundColor: on ? playerColor[owner].base : color.line, opacity: on ? 1 : 0.6 }]} />
                <Pop up={on} duck={6} style={{ position: 'absolute', bottom: 28 }}>
                  <View style={{ opacity: none ? 0.25 : 1 }}><CatImage owner={owner} kind={k} size={on ? 70 : 54} /></View>
                </Pop>
                <Txt v="label" c={none ? color.inkSoft : color.ink}>{k === 'kitten' ? 'Kitten' : 'Cat'}</Txt>
                <View style={[styles.bell, none && { backgroundColor: color.line }]}>
                  <Txt style={{ fontFamily: font.display, fontSize: 17, lineHeight: 22 }} maxFontSizeMultiplier={1}>{hand[k]}</Txt>
                </View>
              </Press>
            );
          })}
        </View>
      </View>
      <View pointerEvents="none" style={{ position: 'absolute', left: 14, top: 0 }}><CatHead coat={name} mood={mood} size={88} /></View>
    </View>
  );
}
const styles = StyleSheet.create({
  wrap: { paddingTop: 22, paddingBottom: 8, height: TRAY_HEIGHT },
  body: { height: 94, borderRadius: 36, flexDirection: 'row' },
  foot: { position: 'absolute', bottom: 0, width: 34, height: 24, borderRadius: 12 },
  name: { width: 116, paddingHorizontal: 6, paddingTop: 52, height: 90, alignItems: 'center', justifyContent: 'center' },
  belly: { flex: 1, margin: 8, marginLeft: 2, borderRadius: 28, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 6 },
  stack: { height: 78, alignItems: 'center', justifyContent: 'flex-end', paddingBottom: 4 },
  cushion: { position: 'absolute', bottom: 23, width: 72, height: 22, borderRadius: '50%' },
  bell: { position: 'absolute', right: 4, top: 4, minWidth: 27, height: 27, borderRadius: 14, backgroundColor: color.bell, alignItems: 'center', justifyContent: 'center' },
});
