import { useEffect } from 'react';
import type { StyleProp, ViewStyle } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withRepeat, withTiming } from 'react-native-reanimated';
import Svg, { Path } from 'react-native-svg';
import { move } from '../motion';
import { coats, type CoatName } from './coats';

const REST = 8;
/** A tail that sways slowly from its root (bottom centre), or rests when `still`. 44 x 56 box. */
export function Tail({ coat, style, still, size = 44 }: { coat: CoatName; style?: StyleProp<ViewStyle>; still?: boolean; size?: number }) {
  const c = coats[coat];
  const r = useSharedValue(REST);
  useEffect(() => {
    r.value = still ? withTiming(REST, move.settle) : withRepeat(withTiming(-3, move.sway), -1, true);
  }, [still, r]);
  const anim = useAnimatedStyle(() => ({ transform: [{ rotate: `${r.value}deg` }] }));
  const tip = c.pattern === 'tuxedo' ? c.muzzle : c.dark;
  const d = 'M20 52C31 44 35 34 28 25 23 18 25 11 33 9';
  return (
    <Animated.View pointerEvents="none" style={[{ position: 'absolute', width: size, height: size * 56 / 44, transformOrigin: '45% 95%' }, style, anim]}>
      <Svg width="100%" height="100%" viewBox="0 0 44 56">
        <Path d={d} stroke={c.fur} strokeWidth={14} strokeLinecap="round" fill="none" />
        <Path d="M29.500 10.300 33 9" stroke={tip} strokeWidth={14} strokeLinecap="round" fill="none" />
        {c.pattern === 'tabby' && <Path d="M23 34l12 3M21 24l10-5" stroke={c.dark} strokeWidth={4} fill="none" />}
      </Svg>
    </Animated.View>
  );
}
