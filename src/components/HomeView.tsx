import Animated from 'react-native-reanimated';
import { fadeIn } from './motion';
import { PawButton } from './PawButton';

/** Shows up once the board has been moved, and puts it back. `top` keeps it clear of whatever lies over the board. */
export function HomeView({ onPress, top = 4 }: { onPress: () => void; top?: number }) {
  return (
    <Animated.View entering={fadeIn} style={{ position: 'absolute', right: 12, top }}>
      <PawButton icon="centre" label="Put the board back" onPress={onPress} />
    </Animated.View>
  );
}
