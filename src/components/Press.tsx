import type { ReactNode } from 'react';
import { Pressable, type PressableProps, type StyleProp, type ViewStyle } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';
import { play } from '../lib/feedback';

/** Every tappable thing sinks a little, like a cardboard token being pressed. */
export function Press({
  children, style, wrapStyle, onPress, quiet, ...rest
}: Omit<PressableProps, 'style' | 'children'> & {
  children: ReactNode; style?: StyleProp<ViewStyle>; wrapStyle?: StyleProp<ViewStyle>; quiet?: boolean;
}) {
  const s = useSharedValue(1);
  const anim = useAnimatedStyle(() => ({ transform: [{ scale: s.value }] }));
  return (
    <Animated.View style={[wrapStyle, anim]}>
      <Pressable
        accessibilityRole="button"
        {...rest}
        style={style}
        onPressIn={() => { s.value = withSpring(0.95, { damping: 20, stiffness: 500 }); }}
        onPressOut={() => { s.value = withSpring(1, { damping: 12, stiffness: 320 }); }}
        onPress={(e) => { if (!quiet) play('tap'); onPress?.(e); }}>
        {children}
      </Pressable>
    </Animated.View>
  );
}
