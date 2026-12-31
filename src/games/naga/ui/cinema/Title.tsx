import { memo, type ReactNode } from 'react';
import Svg, { Defs, G, LinearGradient, Path, Stop } from 'react-native-svg';
import { night } from '../night';
import { letters } from './letters';
import { useIds } from './Scenery';

const line = (() => { let x = 0; return [...'Gua Naga'].flatMap((c) => { if (c === ' ') { x += 16; return []; } const l = letters[c as keyof typeof letters], at = x; x += l.w; return [{ l, x: at }]; }); })();
const BOX = [-22, -132, 602, 190];
export const TITLE = BOX[3] / BOX[2]; // height over width

/** Our own lettering, cut from gold. See scripts/draw-naga-title.mjs. */
export const Title = memo(function Title({ width }: { width: number }) {
  const id = useIds();
  const all = (draw: (l: (typeof line)[number]['l']) => ReactNode, y = 0) => line.map(({ l, x }) => <G key={x} transform={`translate(${x} ${y})`}>{draw(l)}</G>);
  return (
    <Svg width={width} height={width * TITLE} viewBox={BOX.join(' ')}>
      <Defs><LinearGradient id={id('t')} gradientUnits="userSpaceOnUse" x1={0} y1={-110} x2={0} y2={34}><Stop offset={0} stopColor="#FFDF98" /><Stop offset={0.55} stopColor={night.gilt} /><Stop offset={1} stopColor="#B06A2A" /></LinearGradient></Defs>
      {all((l) => <Path d={l.d} fill={night.ink} stroke={night.ink} strokeWidth={17} strokeLinejoin="round" />, 5)}
      {all((l) => <Path d={l.d} fill="#6A2342" stroke="#6A2342" strokeWidth={8} strokeLinejoin="round" />, 5)}
      {all((l) => <><Path d={l.d} fill={`url(#${id('t')})`} stroke={night.giltDark} strokeWidth={3} strokeLinejoin="round" /><Path d={l.dark} fill="#A25C2B" /><Path d={l.lit} fill="#FFF0C4" /></>)}
    </Svg>
  );
});
