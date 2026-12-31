import { memo } from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { Txt } from '../../../components/Txt';
import { font } from '../../../theme';
import type { Bit } from '../describe';
import { icons, type IconName, type Mark } from '../icons';
import { INK } from '../look';

export const Icon = memo(function Icon({ name, size = 24 }: { name: IconName; size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" accessible={false}>
      {(icons[name] as Mark[]).map((m, i) => <Path key={i} d={m.d} fill={m.f ?? 'none'} stroke={m.s ?? 'none'} strokeWidth={m.w ?? 0} strokeLinecap="round" strokeLinejoin="round" />)}
    </Svg>
  );
});
/** A short sentence in pictures. Shrinks to fit `width`. */
export const Bits = memo(function Bits({ bits, size, width, c = INK }: { bits: Bit[]; size: number; width?: number; c?: string }) {
  const long = bits.reduce((n, b) => n + (typeof b === 'string' ? 0.3 + b.length * 0.44 : 1.06), 0), k = width ? Math.min(size, width / long) : size;
  return (
    <View style={styles.row}>
      {bits.map((b, i) => (typeof b === 'string'
        ? <Txt key={i} maxFontSizeMultiplier={1} c={c} style={{ fontFamily: font.bold, fontSize: k * 0.78, lineHeight: k, marginHorizontal: k * 0.08 }}>{b}</Txt>
        : <Icon key={i} name={b.icon} size={k} />))}
    </View>
  );
});
const styles = StyleSheet.create({ row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center' } });
