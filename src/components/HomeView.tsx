import { useEffect } from 'react';
import Animated, { useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';
import { PawButton } from './PawButton';

/** Hops in once the board has been moved, and puts it back. */
export function HomeView({ onPress }: { onPress: () => void }) {
  const s = useSharedValue(0);
  useEffect(() => { s.value = withSpring(1, { damping: 10, stiffness: 240 }); }, [s]);
  const pop = useAnimatedStyle(() => ({ transform: [{ scale: s.value }] }));
  return (
    <Animated.View style={[{ position: 'absolute', right: 12, top: 4 }, pop]}>
      <PawButton icon="centre" label="Put the board back" onPress={onPress} />
    </Animated.View>
  );
}
