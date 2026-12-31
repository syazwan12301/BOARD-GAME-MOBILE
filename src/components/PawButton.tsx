import Svg, { Ellipse, G, Path } from 'react-native-svg';
import { color } from '../theme';
import { Press, useHeld } from './Press';

const glyphs = {
  back: 'M14 6l-6 6 6 6',
  undo: 'M8 6L4 10l4 4M4 10h10a4.500 4.500 0 0 1 0 9h-3',
  settings: 'M5 8h6M19 8h0M5 16h0M13 16h6M12 8a3 3 0 1 0 6 0 3 3 0 1 0-6 0M6 16a3 3 0 1 0 6 0 3 3 0 1 0-6 0',
  up: 'M12 19V6M6 12l6-6 6 6',
  down: 'M12 5v13M6 12l6 6 6-6',
  cards: 'M5 9l9-3 3 11-9 3ZM15 6l5 2-3 9',
  centre: 'M5 9V5h4M15 5h4v4M19 15v4h-4M9 19H5v-4M12 12h0',
  close: 'M7 7l10 10M17 7L7 17',
} as const;

/** Tools are paw prints. The toes spread when pressed. */
export function PawButton({ icon, label, onPress, disabled }: {
  icon: keyof typeof glyphs; label: string; onPress: () => void; disabled?: boolean;
}) {
  return (
    <Press onPress={onPress} disabled={disabled} accessibilityLabel={label} accessibilityState={{ disabled: !!disabled }} hitSlop={4}>
      <Paw d={glyphs[icon]} faded={disabled} />
    </Press>
  );
}
function Paw({ d, faded }: { d: string; faded?: boolean }) {
  const o = useHeld() ? 2 : 0;
  return (
    <Svg width={56} height={56} viewBox="0 0 56 56" opacity={faded ? 0.35 : 1}>
      <G fill={color.pandan}>
        <Ellipse cx={8.500 - o} cy={23} rx={5.500} ry={7} transform={`rotate(-24 ${8.500 - o} 23)`} />
        <Ellipse cx={20.500 - o / 2} cy={10.500 - o} rx={6} ry={7.800} transform={`rotate(-8 ${20.500 - o / 2} 10)`} />
        <Ellipse cx={35.500 + o / 2} cy={10.500 - o} rx={6} ry={7.800} transform={`rotate(8 ${35.500 + o / 2} 10)`} />
        <Ellipse cx={47.500 + o} cy={23} rx={5.500} ry={7} transform={`rotate(24 ${47.500 + o} 23)`} />
        <Path d="M28 19.500c9 0 12 6 15.500 11.500 4 6 5.500 12 2 17-4 5.500-10.500 4-17.500 4s-13.500 1.500-17.500-4c-3.500-5-2-11 2-17C16 25.500 19 19.500 28 19.500Z" />
      </G>
      <G transform="translate(16.500 25.500) scale(0.96)"><Path d={d} stroke={color.paper} strokeWidth={3} strokeLinecap="round" strokeLinejoin="round" fill="none" /></G>
    </Svg>
  );
}
