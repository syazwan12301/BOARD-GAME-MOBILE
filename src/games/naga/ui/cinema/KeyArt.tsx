import { Image, View } from 'react-native';
import type { SharedValue } from 'react-native-reanimated';
import Svg, { Defs, Ellipse, Path } from 'react-native-svg';
import { art } from '../art';
import { Deep, Far, Front, Halo, Hill, Orb, Sky, times, useIds, type Look } from './Scenery';

const DUSK = 2, HOST = 31; // the dragon at the gate
/** The dragon in the mouth of the middle cave, with its light and its shadow. */
export function Host({ look, size }: { look: Look; size: number }) {
  const id = useIds();
  return (
    <>
      <Svg width={size * 2} height={size * 1.6} viewBox="-100 -120 200 160" style={{ position: 'absolute', left: look.w / 2 - size, top: look.ledge - size * 1.2 }}>
        <Defs><Halo id={id('q')} c="#FFE7A8" /></Defs>
        <Ellipse cx={0} cy={-44} rx={78} ry={70} fill={`url(#${id('q')})`} /><Ellipse cx={0} cy={1} rx={27} ry={4.5} fill="#3A1526" opacity={0.5} />
      </Svg>
      <Image source={art[HOST]} style={{ position: 'absolute', width: size, height: size, left: (look.w - size) / 2, top: look.ledge - size * 0.93 }} />
    </>
  );
}
const motes = 'M-150-60h0M-96-150h0M-60-20h0M-34-128h0M22-206h0M58-46h0M92-168h0M148-40h0M176-120h0M-182-128h0M-118 16h0M110 18h0M40-96h0';
export function Motes({ look }: { look: Look }) {
  const { w, h, u, ledge } = look;
  return <Svg width={w} height={h} viewBox={`${-w / 2 / u} ${-ledge / u} ${w / u} ${h / u}`}><Path d={motes} stroke="#FFD98A" strokeOpacity={0.25} strokeWidth={6} strokeLinecap="round" /><Path d={motes} stroke="#FFF3CF" strokeWidth={2.2} strokeLinecap="round" /></Svg>;
}
/** The mountain at dusk in seven depths. It only moves with the finger. */
export function KeyArt({ look, beast, x, y }: { look: Look; beast: number; x?: SharedValue<number>; y?: SharedValue<number> }) {
  return (
    <>
      <Deep by={0.06} x={x} y={y}><Sky round={DUSK} {...look} /></Deep>
      <Deep by={0.1} x={x} y={y}><OrbAt look={look} round={DUSK} /></Deep>
      <Deep by={0.16} x={x} y={y}><Far round={DUSK} {...look} /></Deep>
      <Deep by={0.27} x={x} y={y}><Far near round={DUSK} {...look} /></Deep>
      <Deep by={0.42} x={x} y={y}><Hill side={0} round={DUSK} {...look} /><Hill side={1} round={DUSK} {...look} /></Deep>
      <Deep by={0.6} x={x} y={y}><Host look={look} size={beast} /></Deep>
      <Deep by={0.78} x={x} y={y}><Motes look={look} /></Deep>
      <Deep by={1} x={x} y={y}><Front side={0} {...look} /><Front side={1} {...look} /></Deep>
    </>
  );
}
/** The sun or the moon at its place for this round. */
export function OrbAt({ look, round }: { look: Look; round: number }) {
  const [x, y] = times[round].at;
  return <View style={{ position: 'absolute', left: look.w * (0.5 + x), top: look.ledge * (1 - y) }}><Orb round={round} size={Math.min(64, look.w * 0.13)} /></View>;
}
