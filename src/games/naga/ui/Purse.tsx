import { StyleSheet, View } from 'react-native';
import { Press } from '../../../components/Press';
import { Txt } from '../../../components/Txt';
import { font } from '../../../theme';
import { eggsOf } from '../engine';
import type { IconName } from '../icons';
import { EDGE, GLOW, INK, SHEET } from '../look';
import type { Keeper, Res } from '../types';
import { Icon } from './Icon';

const names: [IconName, string][] = [['meat', 'meat'], ['gold', 'gold'], ['crystal', 'crystal'], ['milk', 'milk']];
/** Coins, eggs and the four resources. The ones that can be tapped now have a bright edge. */
export function Purse({ keeper: k, height, open, picked, onRes }: { keeper: Keeper; height: number; open: Res[]; picked: Res[]; onRes?: (r: Res) => void }) {
  const icon = Math.min(26, height * 0.58);
  return (
    <View style={[styles.row, { height }]}>
      {([['coin', k.coins, 'coins'], ['egg', eggsOf(k), 'eggs']] as const).map(([name, n, word]) => (
        <View key={name} accessible accessibilityLabel={`${n} ${word}`} style={styles.plain}><Icon name={name} size={icon} /><Txt maxFontSizeMultiplier={1} style={styles.n}>{n}</Txt></View>
      ))}
      <View style={styles.line} />
      {names.map(([name, word], i) => {
        const r = i as Res, on = open.includes(r), many = picked.filter((p) => p === r).length;
        return (
          <Press key={name} wrapStyle={{ flex: 1 }} disabled={!onRes || !on} onPress={() => onRes?.(r)} accessibilityLabel={`${k.res[r]} ${word}`} accessibilityState={{ selected: many > 0, disabled: !on }}
            style={[styles.chip, { height }, on && { borderColor: GLOW, borderWidth: 2.5 }, many > 0 && { backgroundColor: GLOW }]}>
            <Icon name={name} size={icon} /><Txt maxFontSizeMultiplier={1} style={styles.n}>{k.res[r] - many}</Txt>
          </Press>
        );
      })}
    </View>
  );
}
const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  plain: { flexDirection: 'row', alignItems: 'center', gap: 2, minWidth: 44 },
  line: { width: 1.5, height: '60%', backgroundColor: EDGE },
  chip: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 3, borderRadius: 13, borderWidth: 1.5, borderColor: EDGE, backgroundColor: SHEET },
  n: { fontFamily: font.display, fontSize: 18, lineHeight: 23, color: INK },
});
