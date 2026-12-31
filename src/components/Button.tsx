import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';
import { color, font } from '../theme';
import { CatHead } from './cat/CatHead';
import { coats, type CoatName } from './cat/coats';
import { Tail } from './cat/Tail';
import { Press, useHeld } from './Press';
import { Txt } from './Txt';

type Props = { title: string; onPress: () => void; style?: StyleProp<ViewStyle> };

/** The main thing to do on a screen: a cat lying in wait. Press it and it shuts its eyes, delighted.
 *  `still` keeps its tail and eyes from moving, for screens where there is something else to look at. */
export function CatButton({ title, onPress, style, coat = 'oyen', big, still }: Props & { coat?: CoatName; big?: boolean; still?: boolean }) {
  return (
    <Press onPress={onPress} accessibilityLabel={title} wrapStyle={style}>
      <CatBody title={title} coat={coat} big={big} still={still} />
    </Press>
  );
}
function CatBody({ title, coat, big, still }: { title: string; coat: CoatName; big?: boolean; still?: boolean }) {
  const held = useHeld(), c = coats[coat], head = big ? 108 : 72;
  return (
    <View style={{ paddingTop: big ? 30 : 18, paddingBottom: big ? 10 : 7 }}>
      <Tail coat={coat} size={big ? 46 : 36} still={still || held} style={{ right: big ? 4 : 0, top: big ? -8 : -4 }} />
      <View style={[styles.foot, { left: big ? 34 : 18, backgroundColor: c.muzzle }]} />
      <View style={[styles.foot, { left: big ? 70 : 46, backgroundColor: c.muzzle }]} />
      <View style={[styles.foot, { right: big ? 40 : 26, backgroundColor: c.muzzle }]} />
      <View style={[styles.loaf, { height: big ? 76 : 56, borderRadius: big ? 36 : 27, backgroundColor: c.fur }]}>
        <Svg width={big ? 96 : 64} height={big ? 24 : 16} viewBox="0 0 64 16" style={{ position: 'absolute', top: 0, right: big ? 44 : 32 }}>
          {c.pattern === 'tabby' && <Path d="M10 0v5M31 0v9M52 0v5" stroke={c.dark} strokeWidth={8} strokeLinecap="round" />}
        </Svg>
        <Txt maxFontSizeMultiplier={1.1} c={coat === 'tompok' ? color.paper : color.ink} numberOfLines={1} adjustsFontSizeToFit
          style={{ fontFamily: font.display, fontSize: big ? 34 : 22, lineHeight: big ? 42 : 28, paddingLeft: head + 6, paddingRight: big ? head * 0.6 : 14, textAlign: 'center' }}>{title}</Txt>
      </View>
      <View pointerEvents="none" style={{ position: 'absolute', left: big ? 8 : 5, top: 0 }}>
        <CatHead coat={coat} mood={held ? 'happy' : 'awake'} still={still} size={head} />
      </View>
    </View>
  );
}

/** The other option: a fish. Nice, but not the cat. */
export function FishButton({ title, onPress, style }: Props) {
  return (
    <Press onPress={onPress} accessibilityLabel={title} wrapStyle={style} style={styles.fish}>
      <Svg width={40} height={52} viewBox="0 0 40 52" style={styles.fin}>
        <Path d="M2 26C12 20 22 9 33 5c4-1 6 2 5 6-3 10-3 20 0 30 1 4-1 7-5 6C22 43 12 32 2 26Z" fill={color.salmonDark} />
        <Path d="M22 21l9-6M21 26h10M22 31l9 6" stroke={color.salmon} strokeWidth={3} strokeLinecap="round" />
      </Svg>
      <View style={styles.fishBody}>
        <Svg width={34} height={50} viewBox="0 0 34 50" style={{ position: 'absolute', left: 6, top: 0 }}>
          <Circle cx={13} cy={20} r={5} fill="#fff" /><Circle cx={12.500} cy={20.500} r={3.200} fill={color.ink} />
          <Path d="M27 12c5 8 5 18 0 26" stroke={color.salmonDark} strokeWidth={3.500} strokeLinecap="round" fill="none" />
          <Path d="M7 32c3 2 5 2 8 0" stroke={color.ink} strokeWidth={2.500} strokeLinecap="round" fill="none" />
        </Svg>
        <Txt maxFontSizeMultiplier={1.1} numberOfLines={1} adjustsFontSizeToFit style={{ fontFamily: font.display, fontSize: 18, lineHeight: 26 }}>{title}</Txt>
      </View>
    </Press>
  );
}
const styles = StyleSheet.create({
  loaf: { justifyContent: 'center', overflow: 'hidden' },
  foot: { position: 'absolute', bottom: 0, width: 26, height: 20, borderRadius: 10 },
  fish: { height: 52, marginBottom: 7, paddingRight: 24 },
  fin: { position: 'absolute', right: 0, top: 0 },
  fishBody: { height: 52, backgroundColor: color.salmon, borderTopLeftRadius: 30, borderBottomLeftRadius: 26, borderTopRightRadius: 34, borderBottomRightRadius: 34, paddingLeft: 38, paddingRight: 8, alignItems: 'center', justifyContent: 'center' },
});
