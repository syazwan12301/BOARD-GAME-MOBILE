import { useEffect, useState } from 'react';
import { useReducedMotion } from 'react-native-reanimated';
import Svg, { Circle, Ellipse, G, Path } from 'react-native-svg';
import { coats, type CoatName } from './coats';

export type Mood = 'awake' | 'sleep' | 'happy' | 'sly' | 'look';
const INK = '#2A2028';
export const HEAD_RATIO = 84 / 100;

/** A cat's head, face on. `size` is its width; ears are the top 18%. It blinks now and then unless `still`. */
export function CatHead({ coat, mood = 'awake', still, size }: { coat: CoatName; mood?: Mood; still?: boolean; size: number }) {
  const c = coats[coat];
  const blink = useBlink(!still && mood !== 'sleep' && mood !== 'happy');
  const nose = c.pattern === 'point' ? '#E9A79B' : '#F0817F';
  const mouth = c.pattern === 'point' ? '#F3E2C7' : INK;
  const dx = mood === 'look' ? 2.4 : 0, dy = mood === 'look' ? -2 : 0;
  return (
    <Svg width={size} height={size * HEAD_RATIO} viewBox="0 0 100 84">
      <Path d="M10 46C9 30 10 14 14 5c1-3 4-4 7-2l17 12c8-2 16-2 24 0L79 3c3-2 6-1 7 2 4 9 5 25 4 41 2 22-16 36-40 36S8 68 10 46Z" fill={c.fur} />
      {c.pattern === 'calico' && <>
        <Path d="M10 44C9 30 10 14 14 5c1-3 4-4 7-2l17 12c5 9 2 24-10 28-7 3-13 3-18 1Z" fill="#F59A3C" />
        <Path d="M62 15 79 3c3-2 6-1 7 2 3 7 4 17 4 27-9 5-26 1-28-17Z" fill={c.dark} />
      </>}
      {c.pattern === 'point' && <>
        <Path d="M11 30C11 19 12 10 14 5c1-3 4-4 7-2l15 11C32 24 22 31 11 30Z" fill={c.dark} />
        <Path d="M89 30C89 19 88 10 86 5c-1-3-4-4-7-2L64 14c4 10 14 17 25 16Z" fill={c.dark} />
      </>}
      <Path d="M18 11c3 2 7 5 10 8-4 2-8 5-10 8-1-5-1-11 0-16ZM82 11c-3 2-7 5-10 8 4 2 8 5 10 8 1-5 1-11 0-16Z" fill={c.ear} stroke={c.ear} strokeWidth={2} strokeLinejoin="round" />
      {c.pattern === 'tabby' && (
        <Path d="M50 17v11M41 18l1.500 8M59 18l-1.500 8M12 49l9 1.500M13 58l8-.5M88 49l-9 1.500M87 58l-8-.5" stroke={c.dark} strokeWidth={4.500} strokeLinecap="round" />
      )}
      {c.pattern === 'tuxedo'
        ? <Path d="M50 17c2 15 5 29 17 40 7 14-3 25-17 25S26 71 33 57c12-11 15-25 17-40Z" fill={c.muzzle} />
        : <Ellipse cx={50} cy={62} rx={18} ry={12.500} fill={c.muzzle} />}
      <G opacity={0.55} fill="#FF8D83"><Ellipse cx={22} cy={61} rx={5.500} ry={3.500} /><Ellipse cx={78} cy={61} rx={5.500} ry={3.500} /></G>
      {mood === 'sleep' || blink ? (
        <Path d="M25 47c3 5 11 5 14 0M61 47c3 5 11 5 14 0" stroke={eyeLine(coat)} strokeWidth={3.600} strokeLinecap="round" fill="none" />
      ) : mood === 'happy' ? (
        <Path d="M25 49c2-7 12-7 14 0M61 49c2-7 12-7 14 0" stroke={eyeLine(coat)} strokeWidth={4} strokeLinecap="round" fill="none" />
      ) : [32, 68].map((x) => (
        <G key={x}>
          <Ellipse cx={x} cy={46} rx={8} ry={9.500} fill={mood === 'look' ? '#FFFDF6' : INK} />
          {mood === 'look' ? <Circle cx={x + dx} cy={46 + dy} r={5.600} fill={INK} /> : <Path d={`M${x - 6.500} 50.500a7 5.500 0 0 0 13 0c-3-3-10-3-13 0Z`} fill={c.eye} />}
          <Circle cx={x - 2.600 + dx} cy={42 + dy} r={2.600} fill="#fff" />
          {mood === 'sly' && <Path d={x < 50 ? 'M20 33l23 8v-7L22 27Z' : 'M80 33l-23 8v-7l21-7Z'} fill={c.fur} />}
          {mood === 'sly' && <Path d={x < 50 ? 'M22 35l19 7' : 'M78 35l-19 7'} stroke={eyeLine(coat)} strokeWidth={3.600} strokeLinecap="round" />}
        </G>
      ))}
      <Path d="M46.500 55h7c1 0 1.500 1 .8 1.800l-3.200 3.400c-.6.700-1.600.700-2.200 0l-3.200-3.400c-.7-.8-.2-1.800.8-1.800Z" fill={nose} />
      {mood === 'happy'
        ? <Path d="M43 63.500h14c0 6-3 9.500-7 9.500s-7-3.500-7-9.500Z" fill="#C9504F" stroke={mouth} strokeWidth={2.400} strokeLinejoin="round" />
        : <Path d="M42 63c1 4.500 7 4.500 8 0 1 4.500 7 4.500 8 0" stroke={mouth} strokeWidth={2.600} strokeLinecap="round" fill="none" />}
    </Svg>
  );
}
const eyeLine = (coat: CoatName) => (coat === 'tompok' ? '#FFE9C2' : INK);

function useBlink(wanted: boolean) {
  const on = !useReducedMotion() && wanted;
  const [shut, setShut] = useState(false);
  useEffect(() => {
    if (!on) return;
    const t = setTimeout(() => setShut((v) => !v), shut ? 130 : 3600 + Math.random() * 3600);
    return () => clearTimeout(t);
  }, [on, shut]);
  return on && shut;
}
