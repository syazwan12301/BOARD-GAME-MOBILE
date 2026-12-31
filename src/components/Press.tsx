import { createContext, useContext, useState, type ReactNode } from 'react';
import { Pressable, type PressableProps, type StyleProp, type ViewStyle } from 'react-native';
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withTiming } from 'react-native-reanimated';
import { play } from '../lib/feedback';
import { fade, move } from './motion';

const Held = createContext(false);
/** True while the surrounding Press is under a finger. */
export const useHeld = () => useContext(Held);

/** Everything tappable gives a little, like a cat being patted. With Reduce Motion on it dims instead. */
export function Press({
  children, style, wrapStyle, onPress, quiet, ...rest
}: Omit<PressableProps, 'style' | 'children'> & {
  children: ReactNode; style?: StyleProp<ViewStyle>; wrapStyle?: StyleProp<ViewStyle>; quiet?: boolean;
}) {
  const s = useSharedValue(0);
  const still = useReducedMotion();
  const [held, setHeld] = useState(false);
  const anim = useAnimatedStyle(() => (still ? { opacity: 1 - s.value * 0.25 } : { transform: [{ scaleX: 1 + s.value * 0.01 }, { scaleY: 1 - s.value * 0.04 }] }));
  return (
    <Animated.View style={[wrapStyle, { transformOrigin: '50% 100%' }, anim]}>
      <Pressable
        accessibilityRole="button"
        {...rest}
        style={style}
        onPressIn={() => { setHeld(true); s.value = withTiming(1, still ? fade : move.press); }}
        onPressOut={() => { setHeld(false); s.value = withTiming(0, still ? fade : move.release); }}
        onPress={(e) => { if (!quiet) play('tap'); onPress?.(e); }}>
        <Held.Provider value={held}>{children}</Held.Provider>
      </Pressable>
    </Animated.View>
  );
}
