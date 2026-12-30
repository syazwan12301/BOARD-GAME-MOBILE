import { GlassView, isGlassEffectAPIAvailable, isLiquidGlassAvailable } from 'expo-glass-effect';
import { StyleSheet, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { color } from '../theme';
import { Press } from './Press';

const paths = {
  back: 'M15 5l-7 7 7 7',
  undo: 'M8 5L4 9l4 4M4 9h10a5.5 5.5 0 010 11h-3',
  settings: 'M4 8h9M19 8h1M4 16h1M11 16h9M13 8a3 3 0 106 0 3 3 0 00-6 0M5 16a3 3 0 106 0 3 3 0 00-6 0',
  close: 'M6 6l12 12M18 6L6 18',
} as const;

const glass = (() => { try { return isLiquidGlassAvailable() && isGlassEffectAPIAvailable(); } catch { return false; } })();

/** 44pt round control. Real Liquid Glass on iOS 26+, a flat disc elsewhere. */
export function IconButton({ icon, label, onPress, disabled }: {
  icon: keyof typeof paths; label: string; onPress: () => void; disabled?: boolean;
}) {
  const glyph = (
    <Svg width={24} height={24} viewBox="0 0 24 24" opacity={disabled ? 0.35 : 1}>
      <Path d={paths[icon]} stroke={color.ink} strokeWidth={2.6} strokeLinecap="round" strokeLinejoin="round" fill="none" />
    </Svg>
  );
  return (
    <Press onPress={onPress} disabled={disabled} accessibilityLabel={label} accessibilityState={{ disabled: !!disabled }} hitSlop={4}>
      {glass
        ? <GlassView isInteractive={!disabled} style={styles.disc}>{glyph}</GlassView>
        : <View style={[styles.disc, { backgroundColor: color.paper }]}>{glyph}</View>}
    </Press>
  );
}
const styles = StyleSheet.create({
  disc: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
});
