import { memo } from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { G, Path } from 'react-native-svg';
import { Txt } from '../../../components/Txt';
import { font } from '../../../theme';
import type { Bit } from '../describe';
import { icons, type IconName, type Mark } from '../icons';
import { INK } from '../look';
import type { When } from '../types';

/** What each of the four signs is painted on: gold, moss, moon blue, crimson. */
export const sign: Record<When, { hi: string; mid: string; lo: string }> = {
  play: { hi: '#E8A53A', mid: '#8A5416', lo: '#4E2C10' }, walk: { hi: '#6FB765', mid: '#2F6240', lo: '#173526' },
  round: { hi: '#7FA0EE', mid: '#34509A', lo: '#1B2A5C' }, end: { hi: '#EC6B78', mid: '#8E2A44', lo: '#4C1429' },
};
const DARK = '#1C1424', PALE = '#FFF3D6';
const disc = (w: When): Mark[] => [
  { d: 'M12 .8a11.200 11.200 0 1 1 0 22.400A11.200 11.200 0 0 1 12 .8Z', f: DARK }, { d: 'M12 2.100a9.900 9.900 0 1 1 0 19.800 9.900 9.900 0 0 1 0-19.800Z', f: sign[w].hi },
  { d: 'M12 3.900a8.100 8.100 0 1 1 0 16.200 8.100 8.100 0 0 1 0-16.200Z', f: sign[w].lo }, { d: 'M4.700 8.200A8.300 8.300 0 0 1 12 3.300', s: '#FFFFFF', w: 1.1 },
];
/** The same shapes as on the path stones, with a gleam. A few are drawn again so that they read on dark wood too. */
const art: Partial<Record<IconName, Mark[]>> = {
  meat: [...icons.meat, { d: 'M5.300 12.600c1.600 3 5.200 4.300 8.300 3.200 2-.8 3.100-2.700 3.200-5', s: '#8C2136', w: 1.500 }, { d: 'M9.600 9.300c1.500-.6 3 .2 3.300 1.700M8.500 12.200c.8 1 2 1.500 3.300 1.300', s: '#F7C1B4', w: 1.200 }],
  gold: [
    { d: 'M3.600 15.500 7 8.200l5.800-3.700 5.700 3.200 2.400 6.600-4.600 5.200H7.200Z', f: '#F0B02E', s: INK, w: 1.400 }, { d: 'M7.300 8.600l5.500-3.400 5 2.900-6 3.500Z', f: '#FFE58F' }, { d: 'M11.800 11.700l6.200-3.600 2.100 6-4 4.500-5.800.1Z', f: '#D58A1C' }, { d: 'M11.800 11.700 10.200 18.600M11.800 11.700l4.400 6.700', s: '#8C5A22', w: 1 }],
  crystal: [
    { d: 'M8 12.500 4.200 15l1 4.300 6.800 2.500ZM16 13.500l3.600 1.700-.6 4L12 21.800Z', f: '#5B3796', s: INK, w: 1.200 }, { d: 'M12 2.200l4 5v9.300l-4 5.300-4-5.300V7.200Z', f: '#8D5FC6', s: INK, w: 1.400 },
    { d: 'M12 3.400v17.100l-3.300-4.300V7.500Z', f: '#B48BEA' }, { d: 'M12 3.400l3.300 4.100L12 9.200 8.700 7.500Z', f: '#E9D9FF' }],
  milk: [...icons.milk, { d: 'M8.500 9.400c-.8.900-1.200 2-1.200 3.200', s: '#FFFFFF', w: 1.300 }, { d: 'M8 17c1 1.700 2.500 2.300 4.300 2.300', s: '#9CC0D2', w: 1.300 }],
  coin: [...icons.coin, { d: 'M4.900 9.700A7.700 7.700 0 0 1 9.700 4.800', s: '#FFFFFF', w: 1.500 }],
  egg: [...icons.egg, { d: 'M8 8.500c.6-1.700 1.500-3.200 2.700-4', s: '#FFFFFF', w: 1.500 }, { d: 'M8.300 19c2.300 1.600 6 1.400 7.800-1', s: '#B9D3C6', w: 1.500 }],
  nest: [
    { d: 'M12 4.800c2.800 0 4.600 3.700 4.600 7.200H7.400c0-3.500 1.800-7.200 4.600-7.200Z', f: '#6B5A78', s: '#E7D3A6', w: 1.300 }, { d: 'M2.600 12.300c5.600 2.700 13.200 2.700 18.800 0-.3 5.100-3.700 8.200-9.400 8.200s-9.100-3.100-9.400-8.200Z', f: '#C99548', s: INK, w: 1.400 },
    { d: 'M5 14.500l5.500 1.200M19 14.500l-6 1.700M8 17.600l7 .6M10.500 19.300l5.500-2.500', s: '#7A4F22', w: 1.200 }, { d: 'M4.200 13.800c2 .8 4.300 1.200 6.500 1.300', s: '#F3CE86', w: 1.200 }],
  guild: [
    { d: 'M5 2.800h14v13.600l-7 5-7-5Z', f: '#B4552F', s: INK, w: 1.400 }, { d: 'M6.400 4.200h11.200v11.500L12 19.700l-5.600-4Z', s: '#F0BE66', w: 1.100 }, icons.guild[1], icons.guild[2]],
  point: [...icons.point, { d: 'M12 11.500c.9 1.800 3.300 2.900 3.300 5.400 0 2-1.400 3.500-3.300 3.500s-3.300-1.500-3.300-3.500c0-1.500.6-2.300 1.500-3 .5.700.9.9 1.300 1 0-1.200.1-2.300.5-3.400Z', f: '#FFE28A' }],
  tuck: [
    { d: 'M7 2.200h10a1.400 1.400 0 0 1 1.400 1.400v11H5.600v-11A1.400 1.400 0 0 1 7 2.200Z', f: '#F4E9CF', s: INK, w: 1.400 }, { d: 'M12 4.700v6.500m-2.700-2.600 2.700 2.700 2.700-2.700', s: '#1D6266', w: 1.700 },
    { d: 'M3.800 14.800h16.400v3.700a1.600 1.600 0 0 1-1.600 1.600H5.400a1.600 1.600 0 0 1-1.600-1.600Z', f: '#2F9C98', s: INK, w: 1.300 }, { d: 'M5.300 16.200h13.400', s: '#9BE3DC', w: 1.100 }],
  store: [
    { d: 'M12 1.800v6m-2.700-2.600 2.700 2.700 2.700-2.700', s: INK, w: 3.600 }, { d: 'M12 1.800v6m-2.700-2.600 2.700 2.700 2.700-2.700', s: '#FFE7A8', w: 1.700 }, { d: 'M3.300 10.500h17.400l-1.700 9a1.800 1.800 0 0 1-1.800 1.500H6.800A1.800 1.800 0 0 1 5 19.500Z', f: '#B98A5A', s: INK, w: 1.400 },
    { d: 'M4.400 14h15.200M5 17.300h14', s: '#6B4326', w: 1.200 }, { d: 'M4.500 11.900h15', s: '#EBC792', w: 1.100 }],
  play: [...disc('play'), { d: 'M8 5.700h6.200a.8.800 0 0 1 .8.800v6.300H7.200V6.500a.8.800 0 0 1 .8-.8Z', f: PALE }, { d: 'M6 15.600h12M7.600 18h8.800', s: '#FFC65E', w: 1.500 }, { d: 'M11.100 7.200v3.900m-1.600-1.500 1.600 1.600 1.600-1.600', s: '#8A5416', w: 1.200 }],
  walk: [...disc('walk'), { d: 'M10.200 6.600h3.600M12 6.600V5.200', s: PALE, w: 1.400 }, { d: 'M8.300 8.400h7.400l1 9H7.300Z', f: PALE }, { d: 'M12 10c1.500 1.500 2.100 2.500 2.100 3.700a2.100 2.100 0 0 1-4.200 0c0-1.200.6-2.200 2.100-3.700Z', f: '#F0902A' }],
  round: [...disc('round'), { d: 'M13.700 5.600a6.500 6.500 0 1 0 4.700 9.100 5.700 5.700 0 0 1-4.700-9.100Z', f: PALE }, { d: 'M17 7v3.200M15.400 8.600h3.200', s: PALE, w: 1.200 }],
  end: [...disc('end'), { d: 'M8 18.200V6', s: PALE, w: 1.700 }, { d: 'M8.800 6.500c2.900-1.200 4.700 1.100 8.700 0l-1.900 3.200 1.900 3.200c-4 1.100-5.800-1.200-8.700 0Z', f: PALE }],
};
const paint = (name: IconName) => (art[name] ?? (icons[name] as Mark[])).map((m, i) => <Path key={i} d={m.d} fill={m.f ?? 'none'} stroke={m.s ?? 'none'} strokeWidth={m.w ?? 0} strokeLinecap="round" strokeLinejoin="round" />);

export const Icon = memo(function Icon({ name, size = 24 }: { name: IconName; size?: number }) {
  return <Svg width={size} height={size} viewBox="0 0 24 24" accessible={false} style={styles.over}>{paint(name)}</Svg>;
});
/** The same sign inside another drawing. `x` and `y` are its middle. */
export const Glyph = ({ name, x, y, size }: { name: IconName; x: number; y: number; size: number }) => <G transform={`translate(${x - size / 2} ${y - size / 2}) scale(${size / 24})`}>{paint(name)}</G>;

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
const styles = StyleSheet.create({ over: { position: 'relative' }, row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center' } });
