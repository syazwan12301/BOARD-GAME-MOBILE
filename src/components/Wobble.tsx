import { View, type StyleProp, type TextStyle, type ViewStyle } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withDelay, withSequence, withSpring, withTiming } from 'react-native-reanimated';
import { useEffect } from 'react';
import { font } from '../theme';

const tilt = [-7, 5, -3, 6, -5, 4], lift = [0, 5, -2, 4, 0, 6];

/** Display lettering set by hand: each letter lands on its own, a little crooked. */
export function Wobble({ text, size, c, shade, style, tag = 'header' }: {
  text: string; size: number; c: string; shade?: string; style?: StyleProp<ViewStyle>; tag?: 'header' | 'text';
}) {
  return (
    <View accessible accessibilityRole={tag} accessibilityLabel={text} style={[{ flexDirection: 'row', flexWrap: 'wrap' }, style]}>
      {text.split(' ').map((word, w, all) => (
        <View key={w} style={{ flexDirection: 'row', marginRight: w < all.length - 1 ? size * 0.24 : 0 }}>
          {[...word].map((ch, i) => <Letter key={i} ch={ch} i={i + w * 4} size={size} c={c} shade={shade} />)}
        </View>
      ))}
    </View>
  );
}
function Letter({ ch, i, size, c, shade }: { ch: string; i: number; size: number; c: string; shade?: string }) {
  const s = useSharedValue(0);
  useEffect(() => {
    s.value = withDelay(60 + i * 45, withSequence(withTiming(1, { duration: 110 }), withSpring(0, { damping: 6, stiffness: 220 })));
  }, [i, s]);
  const k = size / 70;
  const anim = useAnimatedStyle(() => ({
    transform: [{ translateY: (lift[i % 6] - 10 * s.value) * k }, { rotate: `${tilt[i % 6]}deg` }, { scaleY: 1 + s.value * 0.14 }],
  }));
  const text: TextStyle = { fontFamily: font.display, fontSize: size, lineHeight: size * 1.2 };
  return (
    <Animated.View style={anim}>
      {shade && <Animated.Text allowFontScaling={false} style={[text, { position: 'absolute', top: size * 0.075, color: shade }]}>{ch}</Animated.Text>}
      <Animated.Text allowFontScaling={false} style={[text, { color: c }]}>{ch}</Animated.Text>
    </Animated.View>
  );
}
