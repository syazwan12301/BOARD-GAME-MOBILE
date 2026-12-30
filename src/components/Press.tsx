import { createContext, useContext, useState, type ReactNode } from 'react';
import { Pressable, type PressableProps, type StyleProp, type ViewStyle } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';
import { play } from '../lib/feedback';

const Held = createContext(false);
/** True while the surrounding Press is under a finger. */
export const useHeld = () => useContext(Held);

/** Everything tappable squashes like the cats do: wider and flatter, then springs back past its shape. */
export function Press({
  children, style, wrapStyle, onPress, quiet, ...rest
}: Omit<PressableProps, 'style' | 'children'> & {
  children: ReactNode; style?: StyleProp<ViewStyle>; wrapStyle?: StyleProp<ViewStyle>; quiet?: boolean;
}) {
  const s = useSharedValue(0);
  const [held, setHeld] = useState(false);
  const anim = useAnimatedStyle(() => ({ transform: [{ scaleX: 1 + s.value * 0.045 }, { scaleY: 1 - s.value * 0.15 }] }));
  return (
    <Animated.View style={[wrapStyle, { transformOrigin: '50% 100%' }, anim]}>
      <Pressable
        accessibilityRole="button"
        {...rest}
        style={style}
        onPressIn={() => { setHeld(true); s.value = withSpring(1, { damping: 18, stiffness: 600 }); }}
        onPressOut={() => { setHeld(false); s.value = withSpring(0, { damping: 7, stiffness: 260, mass: 0.7 }); }}
        onPress={(e) => { if (!quiet) play('tap'); onPress?.(e); }}>
        <Held.Provider value={held}>{children}</Held.Provider>
      </Pressable>
    </Animated.View>
  );
}
