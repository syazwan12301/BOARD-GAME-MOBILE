import Animated from 'react-native-reanimated';
import { fadeIn } from './motion';
import { PawButton } from './PawButton';

/** Shows up once the board has been moved, and puts it back. */
export function HomeView({ onPress }: { onPress: () => void }) {
  return (
    <Animated.View entering={fadeIn} style={{ position: 'absolute', right: 12, top: 4 }}>
      <PawButton icon="centre" label="Put the board back" onPress={onPress} />
    </Animated.View>
  );
}
