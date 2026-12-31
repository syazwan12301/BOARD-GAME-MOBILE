import { Text, View, type StyleProp, type TextStyle, type ViewStyle } from 'react-native';
import { font } from '../theme';

const tilt = [-4, 3, -2, 4, -3, 2], lift = [0, 3, -1, 2, 0, 3];

/** Display lettering set by hand, each letter a little crooked.. */
export function Wobble({ text, size, c, shade, style, tag = 'header' }: {
  text: string; size: number; c: string; shade?: string; style?: StyleProp<ViewStyle>; tag?: 'header' | 'text';
}) {
  const letter: TextStyle = { fontFamily: font.display, fontSize: size, lineHeight: size * 1.2 };
  return (
    <View accessible accessibilityRole={tag} accessibilityLabel={text} style={[{ flexDirection: 'row', flexWrap: 'wrap' }, style]}>
      {text.split(' ').map((word, w, all) => (
        <View key={w} style={{ flexDirection: 'row', marginRight: w < all.length - 1 ? size * 0.24 : 0 }}>
          {[...word].map((ch, n) => {
            const i = (n + w * 4) % 6;
            return (
              <View key={n} style={{ transform: [{ translateY: lift[i] * size / 70 }, { rotate: `${tilt[i]}deg` }] }}>
                {shade && <Text allowFontScaling={false} style={[letter, { position: 'absolute', top: size * 0.075, color: shade }]}>{ch}</Text>}
                <Text allowFontScaling={false} style={[letter, { color: c }]}>{ch}</Text>
              </View>
            );
          })}
        </View>
      ))}
    </View>
  );
}
