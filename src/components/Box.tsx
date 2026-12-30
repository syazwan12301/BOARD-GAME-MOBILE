import { useEffect, type ReactNode } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withDelay, withSpring } from 'react-native-reanimated';
import Svg, { Ellipse, G, Path } from 'react-native-svg';
import { color } from '../theme';

const ROOM = 60; // headroom above the box for a cat that overshoots its jump

/** An open cardboard box. Whatever is in `inside` stands behind the front panel and can duck down into it. */
export function Box({ inside, peek, children, style, frontStyle }: {
  inside: ReactNode; peek: number; children: ReactNode; style?: StyleProp<ViewStyle>; frontStyle?: StyleProp<ViewStyle>;
}) {
  return (
    <View style={[{ paddingTop: peek }, style]}>
      <View style={[styles.back, { top: peek - 13 }]} />
      <View pointerEvents="none" style={[styles.inside, { height: peek + ROOM + 40 }]}>{inside}</View>
      <View style={[styles.front, frontStyle]}>{children}</View>
      <View pointerEvents="none" style={[styles.lip, { top: peek - 1 }]} />
    </View>
  );
}

/** Springs its cat up out of the box when `up`, ducks it when not. The whole app picks things this way. */
export function Pop({ up, duck, delay = 0, children, style }: { up: boolean; duck: number; delay?: number; children: ReactNode; style?: StyleProp<ViewStyle> }) {
  const y = useSharedValue(up ? 0 : 1);
  useEffect(() => { y.value = withDelay(delay, withSpring(up ? 0 : 1, up ? { damping: 9, stiffness: 210, mass: 0.8 } : { damping: 18, stiffness: 240 })); }, [up, delay, y]);
  const anim = useAnimatedStyle(() => ({ transform: [{ translateY: y.value * duck }, { scaleY: 1 - y.value * 0.06 }] }));
  return <Animated.View style={[{ transformOrigin: '50% 100%' }, style, anim]}>{children}</Animated.View>;
}

export function PawPrint({ size = 28, c = color.pandan, style }: { size?: number; c?: string; style?: StyleProp<ViewStyle> }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 56 56" style={style}>
      <G fill={c}>
        <Ellipse cx={9} cy={24} rx={6} ry={7.500} /><Ellipse cx={20.500} cy={11} rx={6.500} ry={8.500} />
        <Ellipse cx={35.500} cy={11} rx={6.500} ry={8.500} /><Ellipse cx={47} cy={24} rx={6} ry={7.500} />
        <Path d="M28 23c8 0 11 6 14 10 5 7 4 18-6 18-4 0-5-1.500-8-1.500S24 51 20 51c-10 0-11-11-6-18 3-4 6-10 14-10Z" />
      </G>
    </Svg>
  );
}
const styles = StyleSheet.create({
  back: { position: 'absolute', left: 9, right: 9, height: 40, borderTopLeftRadius: 5, borderTopRightRadius: 5, backgroundColor: color.boxIn },
  inside: { position: 'absolute', left: 5, right: 5, top: -ROOM, overflow: 'hidden', flexDirection: 'row', justifyContent: 'center', alignItems: 'flex-end' },
  front: { marginHorizontal: 5, backgroundColor: color.box, borderBottomLeftRadius: 12, borderBottomRightRadius: 12, paddingTop: 20 },
  lip: { position: 'absolute', left: 0, right: 0, height: 13, borderBottomLeftRadius: 9, borderBottomRightRadius: 9, borderTopLeftRadius: 3, borderTopRightRadius: 3, backgroundColor: color.boxLip },
});
