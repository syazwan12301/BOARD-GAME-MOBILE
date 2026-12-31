import { memo } from 'react';
import Svg, { Circle, Defs, Ellipse, G, Path, Rect } from 'react-native-svg';
import { mulberry } from '../cards';
import { Fall, Glow } from './frames';

/** The land behind and in front of a dragon, 100 wide. Ruby, honey, violet, and one for dragons that live anywhere. */
type Land = { sky: [string, string, string]; far: string; mid: string; ground: [string, string]; fore: string; rim: string; gem: [string, string, string] };
export const lands: readonly Land[] = [
  { sky: ['#2B1034', '#8C2B52', '#FF9C80'], far: '#B4506C', mid: '#6E2549', ground: ['#D2566A', '#4C1635'], fore: '#260B22', rim: '#FF9A94', gem: ['#8E1F3C', '#E0455E', '#FFC2BE'] },
  { sky: ['#33183A', '#AE5D2E', '#FFDC8E'], far: '#C58348', mid: '#79432C', ground: ['#E2A243', '#5B3220'], fore: '#2B1516', rim: '#FFD27A', gem: ['#A5631C', '#F2A52E', '#FFE9AE'] },
  { sky: ['#130E33', '#4A3392', '#C7A5FF'], far: '#7258BC', mid: '#40307E', ground: ['#8F6CDD', '#2C1E5B'], fore: '#150E32', rim: '#CDB0FF', gem: ['#4D2F8E', '#9468E0', '#E6D5FF'] },
  { sky: ['#0D1A33', '#1D6472', '#A9F2D2'], far: '#419192', mid: '#20586A', ground: ['#53B8A4', '#17404D'], fore: '#0B1F2C', rim: '#A5F0DA', gem: ['#17605F', '#2F9C98', '#C5FBEB'] },
];
/** One home: that cave's land. Two: the sky of one over the ground of the other. All three: somewhere green. */
const mix = (homes: number[]): { key: string; l: Land } => {
  if (homes.length === 1) return { key: `${homes[0]}`, l: lands[homes[0]] };
  if (homes.length > 2) return { key: '3', l: lands[3] };
  const [a, b] = homes.map((h) => lands[h]);
  return { key: `${homes[0]}${homes[1]}`, l: { ...a, mid: b.mid, ground: b.ground, fore: b.fore, rim: b.rim, gem: b.gem } };
};
const far = [
  'M-2 66 6 48 11 55 19 33 25 47 31 41 40 60 49 50 56 58 66 30 73 46 79 39 88 57 95 45 102 60V104H-2Z', // needles
  'M-2 60C4 50 10 48 14 48h13c5 0 7 9 14 9 8 0 8-17 15-17h16c6 0 7 12 13 12 6 0 9-4 17-3V104H-2Z', // table mountains
  'M-2 64 8 40 17 44 22 60 34 50 41 28 51 33 56 57 66 50 78 36 87 41 92 58 102 50V104H-2Z', // leaning crystals
  'M-2 62C8 46 20 44 30 54 40 40 54 36 64 52 74 42 90 42 102 56V104H-2Z', // soft hills
];
const mid = [
  'M-2 76 7 58 13 68 22 55 30 72 44 76 58 72 70 56 77 67 86 53 94 68 102 62V106H-2Z', 'M-2 70C8 60 16 60 24 70 34 76 62 77 72 70 80 58 92 58 102 66V106H-2Z',
  'M-2 74 5 56 14 60 19 73 40 77 66 75 76 58 86 54 91 70 102 64V106H-2Z', 'M-2 72C10 58 22 64 30 73 48 78 66 77 74 70 84 58 94 62 102 68V106H-2Z',
];
/** A cluster of crystals growing up from (0, 0). */
export const Shard = ({ x, y, s, lean, c }: { x: number; y: number; s: number; lean: number; c: readonly [string, string, string] }) => (
  <G transform={`translate(${x} ${y}) rotate(${lean}) scale(${s})`}>
    <Path d="M0-24 5-16V6H-5V-16Z" fill={c[0]} /><Path d="M0-24V6H-5V-16Z" fill={c[1]} /><Path d="M0-24 5-16 0-13-5-16Z" fill={c[2]} />
    <Path d="M7-13 11-8 10 6H4V-8Z" fill={c[0]} /><Path d="M7-13 7 6H4V-8Z" fill={c[1]} />
  </G>
);
const Cap = ({ x, y, s, c, stem }: { x: number; y: number; s: number; c: readonly [string, string, string]; stem: string }) => (
  <G transform={`translate(${x} ${y}) scale(${s})`}><Path d="M-2 0c1-6 1-9 0-13h4c-1 5-1 8 0 13Z" fill={stem} /><Path d="M-10-12c0-13 20-13 20 0-6 2.500-14 2.500-20 0Z" fill={c[1]} /><Path d="M-10-12c0-7 5-10 9-10-4 3-5 6-5 11Z" fill={c[2]} opacity={0.7} /><Circle cx={4} cy={-16} r={1.5} fill={c[2]} /></G>
);
const Leaf = ({ x, y, lean, s, c, rim }: { x: number; y: number; lean: number; s: number; c: string; rim: string }) => (
  <G transform={`translate(${x} ${y}) rotate(${lean}) scale(${s})`}><Path d="M0 0C-9-10-8-24 0-34 8-24 9-10 0 0Z" fill={c} /><Path d="M0-2V-29M0-10l-4-5M0-16l4-5M0-21l-3-4" stroke={rim} strokeOpacity={0.5} strokeWidth={0.9} fill="none" /></G>
);

export const Behind = memo(function Behind({ homes, id, w, h }: { homes: number[]; id: number; w: number; h: number }) {
  const { key, l } = mix(homes), r = mulberry(id * 97 + 5), sky = homes.length > 2 ? 3 : homes[0], land = homes.length > 2 ? 3 : homes.at(-1)!;
  const flip = r() < 0.5, sun = 30 + r() * 40, stars = Array.from({ length: 11 }, () => [r() * 100, 4 + r() * 38, 0.4 + r() * 0.7]);
  return (
    <Svg width={w} height={h} viewBox="0 0 100 108" preserveAspectRatio="none" style={{ position: 'absolute', left: 0, top: 0 }}>
      <Defs><Fall id={`l-sky${key}`} stops={[[0, l.sky[0]], [0.42, l.sky[1]], [0.72, l.sky[2]]]} /><Fall id={`l-gr${key}`} stops={[[0, l.ground[0]], [1, l.ground[1]]]} /><Glow id={`l-sun${key}`} stops={[[0, '#FFFFFF', 0.95], [0.25, l.sky[2], 0.75], [1, l.sky[2], 0]]} /></Defs>
      <Rect width={100} height={108} fill={`url(#l-sky${key})`} />
      <G fill="#fff">{stars.map(([x, y, s], i) => <Circle key={i} cx={x} cy={y} r={s} opacity={0.75} />)}</G>
      <Circle cx={sun} cy={44} r={34} fill={`url(#l-sun${key})`} />
      {sky === 3 && <Path d="M-2 30C20 14 34 36 54 22S86 12 102 22V32C86 24 72 34 56 34S22 28-2 42Z" fill="#8CF5CE" opacity={0.35} />}
      {sky === 2 && <Path d={`M${flip ? 22 : 78} 14a9 9 0 1 0 6 15 8 8 0 0 1-6-15Z`} fill="#FBF0FF" />}
      <G transform={flip ? 'translate(100 0) scale(-1 1)' : undefined}>
        <Path d={far[sky]} fill={l.far} /><Path d={far[sky]} fill="none" stroke={l.sky[2]} strokeOpacity={0.55} strokeWidth={1.2} transform="translate(0 0.800)" />
        <Path d={mid[land]} fill={l.mid} /><Path d={mid[land]} fill="none" stroke={l.rim} strokeOpacity={0.4} strokeWidth={1} />
      </G>
      <Path d="M-2 82C20 74 78 73 102 81V110H-2Z" fill={`url(#l-gr${key})`} />
      <Ellipse cx={50} cy={89} rx={42} ry={8} fill={l.rim} opacity={0.42} /><Ellipse cx={51} cy={92} rx={31} ry={5} fill={l.fore} opacity={0.5} />
    </Svg>
  );
});
/** What grows in front of the dragon's feet. Goes inside the frame's own drawing. */
export function Before({ homes, id }: { homes: number[]; id: number }) {
  const { l } = mix(homes), land = homes.length > 2 ? 3 : homes.at(-1)!, r = mulberry(id * 31 + 9), a = r() * 0.25;
  return (
    <G>
      <Path d="M0 97C14 91 26 99 40 100S74 95 100 93V112H0Z" fill={l.fore} /><Path d="M0 97C14 91 26 99 40 100S74 95 100 93" fill="none" stroke={l.rim} strokeOpacity={0.7} strokeWidth={0.9} />
      {land === 0 && <><Shard x={88} y={99} s={0.72 + a} lean={16} c={l.gem} /><Shard x={15} y={101} s={0.5} lean={-14} c={l.gem} /></>}
      {land === 1 && <><Cap x={88} y={99} s={0.9 + a} c={l.gem} stem="#F4DDB0" /><Cap x={77} y={101} s={0.5} c={l.gem} stem="#F4DDB0" /><Cap x={13} y={102} s={0.55} c={l.gem} stem="#F4DDB0" /></>}
      {land === 2 && <><Shard x={90} y={100} s={0.95 + a} lean={12} c={l.gem} /><Shard x={78} y={101} s={0.45} lean={-10} c={l.gem} /><Shard x={13} y={102} s={0.6} lean={-16} c={l.gem} /></>}
      {land === 3 && <><Leaf x={92} y={106} lean={24} s={0.85 + a} c={l.gem[0]} rim={l.rim} /><Leaf x={86} y={107} lean={-14} s={0.7} c={l.gem[1]} rim={l.rim} /><Leaf x={10} y={107} lean={-22} s={0.7} c={l.gem[0]} rim={l.rim} /></>}
    </G>
  );
}
