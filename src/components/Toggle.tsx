import { useEffect } from 'react';
import Animated, { interpolateColor, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { color } from '../theme';
import { CatHead } from './cat/CatHead';
import { move } from './motion';
import { Press } from './Press';

/** On, the cat is up. Off, it rolls over and naps. */
export function Toggle({ label, value, onChange }: { label: string; value: boolean; onChange: (v: boolean) => void }) {
  const t = useSharedValue(value ? 1 : 0);
  useEffect(() => { t.value = withTiming(value ? 1 : 0, move.settle); }, [value, t]);
  const track = useAnimatedStyle(() => ({ backgroundColor: interpolateColor(t.value, [0, 1], [color.line, color.pandan]) }));
  const cat = useAnimatedStyle(() => ({ transform: [{ translateX: t.value * 40 }, { rotate: `${(1 - t.value) * -28}deg` }] }));
  return (
    <Press quiet accessibilityRole="switch" accessibilityLabel={label} accessibilityState={{ checked: value }} onPress={() => onChange(!value)} hitSlop={8}
      style={{ width: 96, height: 56, justifyContent: 'center' }}>
      <Animated.View style={[{ height: 40, borderRadius: 20 }, track]} />
      <Animated.View style={[{ position: 'absolute', left: 0, top: 2 }, cat]}><CatHead still coat={value ? 'oyen' : 'kelabu'} mood={value ? 'awake' : 'sleep'} size={58} /></Animated.View>
    </Press>
  );
}
