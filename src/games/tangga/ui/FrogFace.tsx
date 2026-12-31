import Svg, { Circle, Ellipse, Path } from 'react-native-svg';

export function FrogFace({ size }: { size: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 40 40">
      <Circle cx={11} cy={12} r={8} fill="#DB3885" /><Circle cx={29} cy={12} r={8} fill="#DB3885" /><Ellipse cx={20} cy={23} rx={17.5} ry={13.5} fill="#DB3885" />
      <Circle cx={11.5} cy={12} r={5.4} fill="#FFF8E8" /><Circle cx={28.5} cy={12} r={5.4} fill="#FFF8E8" /><Circle cx={12.5} cy={12.6} r={3.3} fill="#24121F" /><Circle cx={27.5} cy={12.6} r={3.3} fill="#24121F" />
      <Path d="M12 25q8 6 16 0" fill="none" stroke="#24121F" strokeWidth={2.2} strokeLinecap="round" /><Circle cx={8} cy={25} r={2.4} fill="#FF8FB0" /><Circle cx={32} cy={25} r={2.4} fill="#FF8FB0" />
    </Svg>
  );
}
