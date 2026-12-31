import { memo } from 'react';
import Svg, { Circle, Defs, Ellipse, G, LinearGradient, Path, Rect, Stop } from 'react-native-svg';
import { CardScene, Sprout } from './Figures';
import type { Tint } from '../types';

const CANOPY = 34, STEP = 38;
/** Always the same "random" number for the same leaf, so nothing shifts between drawings. */
const wild = (i: number) => { const v = Math.sin(i * 12.9898 + 4.1) * 43758.5453; return v - Math.floor(v); };

/** A long banana leaf, its stem at 0,0 and its tip straight up. */
const Blade = ({ x, y, turn, k = 1, c, rib }: { x: number; y: number; turn: number; k?: number; c: string; rib: string }) => (
  <G transform={`translate(${x} ${y}) rotate(${turn}) scale(${k})`}>
    <Path d="M0 0C-17-16-20-58 0-92 20-58 17-16 0 0Z" fill={c} />
    <Path d="M0 4V-82M0-20l-11-9M0-20l11-9M0-38l-13-10M0-38l13-10M0-56l-10-9M0-56l10-9" stroke={rib} strokeWidth={2.2} strokeLinecap="round" fill="none" />
  </G>
);
const Vine = ({ x, y, long, c }: { x: number; y: number; long: number; c: string }) => (
  <G>
    <Path d={`M${x} ${y}q5 ${long / 4} 0 ${long / 2}t0 ${long / 2}`} stroke={c} strokeWidth={2.4} strokeLinecap="round" fill="none" />
    {Array.from({ length: Math.floor(long / 13) }, (_, i) => <Ellipse key={i} cx={x + (i % 2 ? 6 : -4)} cy={y + 10 + i * 13} rx={5.5} ry={3.2} fill={c} transform={`rotate(${i % 2 ? 28 : -28} ${x + (i % 2 ? 6 : -4)} ${y + 10 + i * 13})`} />)}
  </G>
);
const Mushroom = ({ x, y, k = 1 }: { x: number; y: number; k?: number }) => (
  <G transform={`translate(${x} ${y}) scale(${k})`}>
    <Path d="M-3.500 0C-3-4-3-6-3.500-9H3.500C3-6 3-4 3.500 0Z" fill="#FFF3DC" />
    <Path d="M-9.500-8C-9.500-15-5-18 0-18S9.500-15 9.500-8C6-6.500-6-6.500-9.500-8Z" fill="#E4603F" />
    <Circle cx={-4} cy={-12} r={1.700} fill="#FFF3DC" /><Circle cx={2.500} cy={-14} r={2} fill="#FFF3DC" /><Circle cx={5.500} cy={-9.800} r={1.300} fill="#FFF3DC" />
  </G>
);

/**
 * The forest the cards and the deck live in: a ragged canopy on top, dim trunks in the middle where the cards are,
 * and `floor` points of bright grass under the buttons. Two ropes end at `rope`, where the basket hangs.
 * A still picture, busiest at its edges.
 */
export const Jungle = memo(function Jungle({ width, height, floor, inner = width, rope }: { width: number; height: number; floor: number; inner?: number; rope?: number }) {
  const ground = height - floor, clumps = Array.from({ length: Math.ceil(width / STEP) + 2 }, (_, i) => i);
  const blades = Array.from({ length: Math.ceil(width / 9) + 1 }, (_, i) => `L${i * 9 + 4} ${-6 - wild(i) * 7}L${i * 9 + 9} 0`).join('');
  return (
    <Svg width={width} height={height} accessible={false} style={{ position: 'absolute', left: 0, bottom: 0 }} pointerEvents="none">
      <Defs><LinearGradient id="tangga-jungle" x1="0" y1="0" x2="0" y2="1"><Stop offset="0" stopColor="#1C6B4A" /><Stop offset="0.55" stopColor="#2C8A60" /><Stop offset="1" stopColor="#3C9D6B" /></LinearGradient></Defs>
      {clumps.map((i) => <Circle key={i} cx={(i - 0.5) * STEP} cy={CANOPY - 3 + wild(i) * 6} r={21 + wild(i + 40) * 7} fill={i % 2 ? '#5DB86A' : '#49A65F'} />)}
      {clumps.filter((i) => i % 3 === 1).map((i) => <G key={i} transform={`translate(${i * STEP - 6} ${CANOPY - 8}) scale(1.250)`}><Sprout t={0} /></G>)}
      {clumps.map((i) => <Circle key={i} cx={i * STEP} cy={CANOPY + 13 + wild(i + 9) * 5} r={22 + wild(i + 70) * 5} fill={i % 2 ? '#23774F' : '#1C6B4A'} />)}
      <Rect y={CANOPY + 14} width={width} height={ground - CANOPY} fill="url(#tangga-jungle)" />
      {[0.09, 0.34, 0.63, 0.88].map((u, i) => {
        const x = u * width, w = 9 + wild(i + 3) * 8;
        return <Path key={u} d={`M${x - w} ${CANOPY + 30}C${x - w + 4} ${ground * 0.6} ${x - w} ${ground - 30} ${x - w - 9} ${ground + 8}H${x + w + 9}C${x + w} ${ground - 30} ${x + w - 4} ${ground * 0.6} ${x + w} ${CANOPY + 30}Z`} fill="#237A53" opacity={0.6} />;
      })}
      {[[0.03, 0.5], [0.2, 0.22], [0.49, 0.16], [0.79, 0.24], [0.97, 0.42]].map(([u, l]) => <Vine key={u} x={u * width} y={CANOPY + 26} long={l * ground} c="#57B071" />)}
      <Blade x={-6} y={ground + 14} turn={18} k={1.150} c="#1F7650" rib="#2F8E63" /><Blade x={-10} y={ground + 16} turn={46} c="#66B95E" rib="#8BD07A" k={0.780} />
      <Blade x={width + 6} y={ground + 14} turn={-18} k={1.150} c="#1F7650" rib="#2F8E63" /><Blade x={width + 10} y={ground + 16} turn={-46} c="#66B95E" rib="#8BD07A" k={0.780} />
      {!!rope && [(width - inner) / 2 + 30, (width + inner) / 2 - 30].map((x) => <Path key={x} d={`M${x} ${CANOPY + 20}V${rope}`} stroke="#C79560" strokeWidth={4} strokeLinecap="round" />)}
      <Path d={`M0 0${blades}V${floor}H0Z`} transform={`translate(0 ${ground})`} fill="#7DBB5A" />
      <Path d={`M0 0${blades}V${floor}H0Z`} transform={`translate(-4 ${ground + 7})`} fill="#A5D67C" /><Rect x={width - 9} y={ground + 7} width={9} height={floor} fill="#A5D67C" />
      <Mushroom x={9} y={ground + 13} k={0.700} />
    </Svg>
  );
});

/** The ground a card asks for, as a little landscape. Dearer cards have more growing on them. */
export const CardArt = memo(function CardArt({ tint, cost, width, height }: { tint: Tint | null; cost: number; width: number; height: number }) {
  if (width < height * 1.4) return ( // a whole card: the scene stands in its upper half, the ground runs on below
    <Svg width={width} height={height} viewBox={`0 0 56 ${(56 * height) / width}`} accessible={false}>
      <G transform={`translate(0 ${(23 * height) / width - 38})`}><CardScene t={tint} cost={cost} /></G>
    </Svg>
  );
  return <Svg width={width} height={height} viewBox="0 0 56 40" preserveAspectRatio="xMidYMax slice" accessible={false}><CardScene t={tint} cost={cost} /></Svg>;
});

/** The deck: a fallen, mossy trunk for the cards to stand on. */
export const Log = memo(function Log({ width }: { width: number }) {
  return (
    <Svg width={width} height={22} accessible={false} style={{ position: 'absolute', left: 0, bottom: 0 }}>
      <Rect y={6} width={width - 2} height={16} rx={8} fill="#7A4B2C" />
      <Rect y={6} width={width - 2} height={9} rx={4.500} fill="#A56C40" />
      <Path d={[0.14, 0.33, 0.52, 0.71, 0.86].map((u, i) => `M${u * width} ${16 + (i % 2) * 2}h${14 + wild(i) * 18}`).join('')} stroke="#5C3620" strokeWidth={1.800} strokeLinecap="round" />
      <Ellipse cx={width - 8} cy={14} rx={7.500} ry={8} fill="#F0C993" /><Ellipse cx={width - 8} cy={14} rx={4.600} ry={5} fill="none" stroke="#B97F4C" strokeWidth={1.600} /><Ellipse cx={width - 8} cy={14} rx={1.400} ry={1.600} fill="#B97F4C" />
      <Path d={`M4 9C4 5 9 5 12 6c5-3 11-3 15 0 5-2 9-1 10 3-4 0-5 4-9 3-4 3-8 2-11 0-6 2-12 1-13-3Z`} fill="#7DBB5A" />
      <Path d={`M${width * 0.6} 8c1-3 6-4 10-2 5-2 11-1 13 2-4 1-5 3-9 2-5 2-11 2-14-2Z`} fill="#7DBB5A" />
    </Svg>
  );
});
