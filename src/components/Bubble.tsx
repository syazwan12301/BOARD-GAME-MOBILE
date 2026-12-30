import type { ReactNode } from 'react';
import { View, type StyleProp, type ViewStyle } from 'react-native';
import { color } from '../theme';

/** What a cat is saying. `at` is where the point sits along the edge, 0 to 1. */
export function Bubble({ children, at = 0.5, side = 'bottom', style }: { children: ReactNode; at?: number; side?: 'bottom' | 'top' | 'left'; style?: StyleProp<ViewStyle> }) {
  return (
    <View style={[{ backgroundColor: color.paper, borderRadius: 24, paddingHorizontal: 18, paddingVertical: 12 }, style]}>
      <View style={{ position: 'absolute', ...(side === 'left' ? { left: -7, top: `${at * 100}%`, marginTop: -9 } : { left: `${at * 100}%`, marginLeft: -9, [side]: -7 }), width: 18, height: 18, borderRadius: 4, backgroundColor: color.paper, transform: [{ rotate: '45deg' }] }} />
      {children}
    </View>
  );
}
