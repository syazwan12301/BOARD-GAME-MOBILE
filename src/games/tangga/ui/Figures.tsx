import type { ReactNode } from 'react';
import Svg, { Circle, ClipPath, Defs, Ellipse, G, Path, Rect, Text as SvgText } from 'react-native-svg';
import { color, font } from '../../../theme';
import { MAPS } from '../engine';
import { tints } from '../look';
import type { Tint } from '../types';

/* ---------- Flat drawings of the pieces, seen from the same corner as the 3D board ---------- */
type Glaze = { top: string; left: string; right: string; shine: string };
const clay: Glaze = { top: '#DD7048', left: '#C4552D', right: '#97391D', shine: '#F6AE8C' };
const sand: Glaze = { top: '#EAD5AE', left: '#D9BC8C', right: '#B7955F', shine: '#FFF6E0' };
const brown: Glaze = { top: '#99533C', left: '#7A3B26', right: '#56261A', shine: '#CC8C70' };
const shaded: Glaze = { top: '#7F412D', left: '#66301F', right: '#4A2015', shine: '#A8694F' }; // middle studs: nothing stands on these
const hollow = '#34140D', cream = '#FFF9E2', hedge = '#79AC83', hedgeDark = '#4F8060';
const plant = [{ base: '#8CC63F', dark: '#55851C' }, { base: '#1F7A4D', dark: '#0F4F31' }, { base: '#D9962B', dark: '#9A6212' }] as const;

const U = 20; // one square of the board
/** Square x,z at level y, to the page. +x runs down to the right, +z down to the left. */
const at = (x: number, y: number, z: number) => [(x - z) * 0.866 * U, (x + z) * 0.5 * U - y * 0.62 * U].map((v) => Math.round(v * 100) / 100);
const p = (x: number, y: number, z: number) => at(x, y, z).join(' ');
const face = (...pts: string[]) => `M${pts.join('L')}Z`;

type Cell = { x?: number; y?: number; z?: number };

/** The round button on top of a piece, at the middle of square x,z on height y. */
function Stud({ x = 0, y = 0, z = 0, c, r = 6.2 }: Cell & { c: Glaze; r?: number }) {
  const [cx, cy] = at(x, y, z), ry = r * 0.577, up = r * 0.55;
  return (
    <G transform={`translate(${cx} ${cy})`}>
      <Path d={`M${-r} ${-up}V0A${r} ${ry} 0 0 0 ${r} 0V${-up}Z`} fill={c.right} />
      <Path d={`M${-r} ${-up}V0A${r} ${ry} 0 0 0 ${r * 0.1} ${ry}V${-up}Z`} fill={c.left} />
      <Ellipse cx={0} cy={-up} rx={r} ry={ry} fill={c.top} />
      <Path d={`M${-r * 0.8} ${-up - ry * 0.2}A${r * 0.86} ${ry * 0.86} 0 0 1 ${r * 0.25} ${-up - ry * 0.82}`} stroke={c.shine} strokeWidth={r * 0.17} strokeLinecap="round" fill="none" />
    </G>
  );
}
/** Three visible sides with soft corners. The gloss shows where they meet. */
const Sides = ({ c, left, right, top, inner }: { c: Glaze; left: string; right: string; top: string; inner?: string }) => (
  <G strokeLinejoin="round">
    {inner && <Path d={inner} fill={hollow} />}
    <Path d={left + right + top} fill={c.shine} stroke={c.shine} strokeWidth={4} />
    <Path d={right} fill={c.right} stroke={c.right} strokeWidth={3.4} /><Path d={left} fill={c.left} stroke={c.left} strokeWidth={3.4} /><Path d={top} fill={c.top} stroke={c.top} strokeWidth={3} />
  </G>
);
/** A chunky one-stud brick: clay, or a sandstone one three levels high. */
function Block({ x = 0, y = 0, z = 0, tall, n = tall ? 3 : 1 }: Cell & { tall?: boolean; n?: number }) {
  const h = 0.45, i = 0.1, e = 0.15, c = tall ? sand : clay, lo = y + e, hi = y + n - e;
  const joint = (v: number) => `M${p(x - h, v, z + h)}L${p(x + h, v, z + h)}L${p(x + h, v, z - h)}`;
  return (
    <G>
      <Sides c={c}
        left={face(p(x - h + i, hi, z + h), p(x + h - i, hi, z + h), p(x + h - i, lo, z + h), p(x - h + i, lo, z + h))}
        right={face(p(x + h, hi, z + h - i), p(x + h, hi, z - h + i), p(x + h, lo, z - h + i), p(x + h, lo, z + h - i))}
        top={face(p(x - h + i, y + n, z + h - i), p(x + h - i, y + n, z + h - i), p(x + h - i, y + n, z - h + i), p(x - h + i, y + n, z - h + i))} />
      {tall && <Path d={joint(y + n / 3) + joint(y + n / 1.5)} stroke={c.right} strokeWidth={1.1} strokeLinejoin="round" fill="none" opacity={0.6} />}
      <Stud x={x} y={y + n} z={z} c={c} />
    </G>
  );
}

/* ---------- Icons, drawn to read at 22 points ---------- */
type IconProps = { size?: number };
const Icon = ({ size = 28, box, children }: IconProps & { box: string; children: ReactNode }) => (
  <Svg width={size} height={size} viewBox={box} accessible={false}>{children}</Svg>
);
export const BlockIcon = ({ size }: IconProps) => <Icon size={size} box="-19.500 -28.300 39 39"><Block n={1.300} /></Icon>;
export const TallIcon = ({ size }: IconProps) => <Icon size={size} box="-32.500 -54.500 65 65"><Block tall n={3.300} /></Icon>;

/** An arch from the side, in a 24 x 24 box: four studs on a flat top, a round opening under the middle two. */
const Arch = () => (
  <G>
    {[3.900, 9.300, 14.700, 20.100].map((x) => <G key={x}><Rect x={x - 1.900} y={3} width={3.800} height={5} rx={1} fill={brown.top} /><Path d={`M${x - 0.900} 4.200h1.600`} stroke={brown.shine} strokeWidth={1} strokeLinecap="round" /></G>)}
    <Path d="M2.600 6.200H21.400A1.900 1.900 0 0 1 23.300 8.100V19.100A1.700 1.700 0 0 1 21.600 20.800H19.200A1.600 1.600 0 0 1 17.600 19.200 5.600 6 0 0 0 6.400 19.200 1.600 1.600 0 0 1 4.800 20.800H2.400A1.700 1.700 0 0 1 .7 19.100V8.100A1.900 1.900 0 0 1 2.600 6.200Z" fill={brown.left} />
    <Path d="M2.900 8.400H21.100" stroke={brown.shine} strokeWidth={1.400} strokeLinecap="round" />
  </G>
);
export const BridgeIcon = ({ size }: IconProps) => <Icon size={size} box="0 0 24 24"><Arch /></Icon>;

/** What tops a staircase, about 22 tall with its foot at 0,10: bamboo, a fern, or a round gold pot. */
export function Sprout({ t }: { t: Tint }) {
  const { base, dark } = plant[t];
  if (t === 2) return (
    <G>
      <Path d="M-4-6.500h8c-.4 2 .6 2.800 2.400 4C8.600-1 9.800 1 9.800 3.200 9.800 7.600 6 10.200 0 10.200S-9.800 7.600-9.800 3.200C-9.800 1-8.600-1-6.400-2.500-4.600-3.700-3.600-4.500-4-6.500Z" fill={base} stroke={dark} strokeWidth={1.200} />
      <Path d="M-5.200-7.500H5.200" stroke={dark} strokeWidth={4.600} strokeLinecap="round" /><Path d="M-5.200-7.500H5.200" stroke="#EDB44C" strokeWidth={2.400} strokeLinecap="round" />
      <Path d="M-6.200 3.500c0-1.800.8-3 2.200-4" stroke="#FFE2A0" strokeWidth={2.200} strokeLinecap="round" fill="none" />
    </G>
  );
  return (
    <G>
      {[-56, 56, 0].map((a) => t === 0
        ? <G key={a} transform={`translate(0 9) rotate(${a})`}>
          <Path d="M0 0C-5-5-5.200-12 0-19.500 5.200-12 5-5 0 0Z" fill={base} stroke={dark} strokeWidth={1.200} strokeLinejoin="round" />
          <Path d="M0-3v-10" stroke={dark} strokeWidth={1.100} strokeLinecap="round" />
        </G>
        : <G key={a} transform={`translate(0 9) rotate(${a})`} strokeLinecap="round" fill="none">
          <Path d="M0-6l-3.700-2.700M0-6l3.700-2.700M0-10.500l-3.300-2.500M0-10.500l3.300-2.500M0-14.500l-2-1.800M0-14.500l2-1.800M0 0v-18" stroke={dark} strokeWidth={4.400} />
          <Path d="M0-6l-3.700-2.700M0-6l3.700-2.700M0-10.500l-3.300-2.500M0-10.500l3.300-2.500M0-14.500l-2-1.800M0-14.500l2-1.800M0-2v-16" stroke={base} strokeWidth={2.600} />
          <Path d="M0-2v-13" stroke="#6CC08F" strokeWidth={0.900} />
        </G>)}
    </G>
  );
}
export const FlowerIcon = ({ tint, size }: IconProps & { tint: Tint }) => <Icon size={size} box="-12 -12 24 24"><G transform={tint === 2 ? 'translate(0 .5)' : 'translate(0 2.500) scale(0.74)'}><Sprout t={tint} /></G></Icon>;

/** What everybody is climbing for. */
const Fruit = () => (
  <G strokeLinejoin="round">
    <Path d="M-8.700-6.500C-9.800 4 0 11.500 9.400 6.600 10.800 5.800 10.400 3.400 8.800 3.300 2.200 3-2.600-.8-4.300-7.200-5-9.600-8.400-9.200-8.700-6.500Z" fill="#FFD23F" stroke="#C98A0C" strokeWidth={1.400} />
    <Path d="M-6.200-3.500C-4.800 2.400.6 6 6.200 5.600" stroke="#E5A91A" strokeWidth={1.500} strokeLinecap="round" fill="none" />
    <Path d="M-6.600-8.200l-.5-2.300" stroke="#6B4A1E" strokeWidth={3} strokeLinecap="round" /><Path d="M9.300 4.900l.4-.1" stroke="#6B4A1E" strokeWidth={2.800} strokeLinecap="round" />
  </G>
);
export const Banana = ({ size }: IconProps) => <Icon size={size} box="-12 -12.500 24 24"><Fruit /></Icon>;

/* ---------- Bigger pieces, for the lesson pictures ---------- */
/** An arch: four squares long, four studs on a flat top, open under the middle two. */
function Span({ x = 0, y = 0, z = 0, d = 'x' }: Cell & { d?: 'x' | 'z' }) {
  const w = 0.45, i = 0.1, e = 0.15, q = (a: number, h: number, b: number) => (d === 'x' ? p(x + a, y + h, z + b) : p(x + b, y + h, z + a));
  const long = `M${q(-0.35, 1 - e, w)}L${q(3.35, 1 - e, w)}L${q(3.35, e, w)}L${q(2.64, e, w)}C${q(2.6, 0.5, w)} ${q(2.1, 0.8, w)} ${q(1.5, 0.8, w)}C${q(0.9, 0.8, w)} ${q(0.4, 0.5, w)} ${q(0.36, e, w)}L${q(-0.35, e, w)}Z`;
  const end = face(q(3.45, 1 - e, -w + i), q(3.45, 1 - e, w - i), q(3.45, e, w - i), q(3.45, e, -w + i));
  const inner = `M${q(0.45, 0, w)}C${q(0.5, 0.45, w)} ${q(0.95, 0.72, w)} ${q(1.5, 0.72, w)}L${q(1.5, 0.72, -w)}C${q(0.95, 0.72, -w)} ${q(0.5, 0.45, -w)} ${q(0.45, 0, -w)}Z`;
  return (
    <G>
      <Sides c={brown} inner={inner} left={d === 'x' ? long : end} right={d === 'x' ? end : long}
        top={face(q(-0.35, 1, -w + i), q(3.35, 1, -w + i), q(3.35, 1, w - i), q(-0.35, 1, w - i))} />
      {[0, 1, 2, 3].map((a) => <Stud key={a} x={d === 'x' ? x + a : x} y={y + 1} z={d === 'x' ? z : z + a} c={a % 3 ? shaded : brown} />)}
    </G>
  );
}
/** A sprout standing on level y. */
const Top = ({ x = 0, y = 0, z = 0, t }: Cell & { t: Tint }) => <G transform={`translate(${at(x, y, z)[0]} ${at(x, y, z)[1] - (t === 2 ? 10 : 9.500)}) scale(${t === 2 ? 0.86 : 1.1})`}><Sprout t={t} /></G>;

type Hole = readonly [x: number, z: number, t: Tint];
/** Patches of ground as one outline per colour. Where two sides of a patch meet the same neighbour, the corner is rounded off. */
function patches(tint: (x: number, z: number) => Tint | undefined, w: number, d: number, pt: (x: number, z: number) => string) {
  const flat = ['', '', ''], round = ['', '', ''];
  for (let z = 0; z < d; z++) for (let x = 0; x < w; x++) {
    const t = tint(x, z)!;
    flat[t] += face(pt(x, z), pt(x + 1, z), pt(x + 1, z + 1), pt(x, z + 1));
    for (const i of [0, 1]) for (const j of [0, 1]) {
      const by = tint(x + (i ? 1 : -1), z), of = tint(x, z + (j ? 1 : -1)), cx = x + i, cz = z + j, r = 0.45;
      if (by === undefined || by === t || by !== of) continue;
      round[by] += `M${pt(cx, cz)}L${pt(cx + (i ? -r : r), cz)}Q${pt(cx, cz)} ${pt(cx, cz + (j ? -r : r))}Z`;
    }
  }
  return [...flat, ...round].map((path, i) => <Path key={i} d={path} fill={tints[(i % 3) as Tint].base} stroke={tints[(i % 3) as Tint].base} strokeWidth={0.5} strokeLinejoin="round" />);
}
/** One of the four grounds, seen from above. */
export const GroundMap = ({ map }: { map: number }) => (
  <Svg width="100%" height="100%" viewBox="0 0 80 80" accessible={false}>
    {patches((x, z) => { const i = 'LDG'.indexOf(MAPS[map][z]?.[x] ?? '-'); return i < 0 ? undefined : i as Tint; }, 8, 8, (x, z) => `${x * 10} ${z * 10}`)}
  </Svg>
);
/** A corner of the board: a coloured patch of 3 by 3 squares round every hole. `squares` draws them, for counting. */
function Ground({ holes, lit, squares }: { holes: readonly Hole[]; lit?: number; squares?: boolean }) {
  const e = 1.5, xs = holes.map((h) => h[0]), zs = holes.map((h) => h[1]);
  const x0 = Math.min(...xs) - e, x1 = Math.max(...xs) + e, z0 = Math.min(...zs) - e, z1 = Math.max(...zs) + e;
  const edge = face(p(x0, 0, z0), p(x1, 0, z0), p(x1, 0, z1), p(x0, 0, z1));
  const lines: string[] = [];
  if (squares) {
    for (let x = x0 + 1; x < x1; x++) lines.push(`M${p(x, 0, z0)}L${p(x, 0, z1)}`);
    for (let z = z0 + 1; z < z1; z++) lines.push(`M${p(x0, 0, z)}L${p(x1, 0, z)}`);
  }
  return (
    <G strokeLinejoin="round">
      <Path d={edge} transform="translate(0 6)" fill={hedgeDark} stroke={hedgeDark} strokeWidth={11} />
      <Path d={edge} fill={hedge} stroke={hedge} strokeWidth={11} />
      {patches((x, z) => holes.find((h) => h[0] === x0 + e + x * 3 && h[1] === z0 + e + z * 3)?.[2], (x1 - x0) / 3, (z1 - z0) / 3, (x, z) => p(x0 + x * 3, 0, z0 + z * 3))}
      {squares && <Path d={lines.join('')} stroke={color.ink} strokeWidth={0.9} opacity={0.18} />}
      {holes.map(([x, z], i) => {
        const [cx, cy] = at(x, 0, z);
        return (
          <G key={`${x},${z}`}>
            <Ellipse cx={cx} cy={cy} rx={9.500} ry={5.500} fill={color.ink} opacity={0.26} />
            {i === lit && <Ellipse cx={cx} cy={cy} rx={18} ry={10.400} fill="none" stroke={cream} strokeWidth={4} />}
          </G>
        );
      })}
    </G>
  );
}

const Num = ({ x, y, s = 14, c = color.ink, children }: { x: number; y: number; s?: number; c?: string; children: string | number }) => (
  <SvgText x={x} y={y + s * 0.36} fontSize={s} fontFamily={font.display} fill={c} textAnchor="middle">{children}</SvgText>
);
const Put = ({ x, y, k = 1, turn = 0, children }: { x: number; y: number; k?: number; turn?: number; children: ReactNode }) => <G transform={`translate(${x} ${y}) rotate(${turn}) scale(${k})`}>{children}</G>;

/* ---------- The animals ---------- */
/** Lotong, a dusky leaf monkey: spectacles, a pale mouth, a quiff. Sits with his feet at 0,0. */
function Lotong({ x, y, k = 1 }: { x: number; y: number; k?: number }) {
  const fur = '#626977', deep = '#4A505D', pale = '#8F96A3';
  return (
    <Put x={x} y={y} k={k}>
      <Path d="M8-8C22-6 27 4 24 16c-2 8-10 9-11 3" stroke={deep} strokeWidth={5} strokeLinecap="round" fill="none" />
      <Path d="M-14-6c-1-14 4-26 14-26S15-20 14-6C13 1-13 1-14-6Z" fill={fur} />
      <Path d="M-7-6c0-10 2-17 7-17s7 7 7 17c0 4-14 4-14 0Z" fill={pale} />
      <Path d="M-11-24c-6 5-7 11-3 16M11-24c6 5 7 11 3 16" stroke={deep} strokeWidth={5.500} strokeLinecap="round" fill="none" />
      <Ellipse cx={-9} cy={-2} rx={6.500} ry={3.800} fill={deep} /><Ellipse cx={9} cy={-2} rx={6.500} ry={3.800} fill={deep} />
      <Path d="M-5-56c-1-7 2-12 8-13-2 3 0 5 3 5-1 4-3 7-5 9Z" fill={deep} />
      <Circle cx={-17} cy={-42} r={4.500} fill={deep} /><Circle cx={17} cy={-42} r={4.500} fill={deep} />
      <Path d="M-18-40c0-11 7-18 18-18s18 7 18 18c0 9-8 14-18 14s-18-5-18-14Z" fill={fur} />
      <Path d="M-13-43a6.500 7 0 1 1 13 1a6.500 7 0 1 1 13-1a6.500 7 0 1 1-13 1a6.500 7 0 1 1-13-1Z" fill="#F4F1EA" />
      <Circle cx={-6.300} cy={-42.500} r={3.900} fill="#2A2028" /><Circle cx={6.300} cy={-42.500} r={3.900} fill="#2A2028" />
      <Circle cx={-7.500} cy={-44} r={1.300} fill="#fff" /><Circle cx={5.100} cy={-44} r={1.300} fill="#fff" />
      <Ellipse cx={0} cy={-32.500} rx={6.500} ry={4.600} fill="#F6CFC4" />
      <Path d="M-3-32.500c1.500 2.200 4.500 2.200 6 0" stroke="#2A2028" strokeWidth={1.500} strokeLinecap="round" fill="none" />
      <Path d="M-1.500-36h3" stroke="#2A2028" strokeWidth={1.800} strokeLinecap="round" />
    </Put>
  );
}
/** The butterfly. Hovers around 0,0. */
const Butterfly = ({ x, y, k = 1 }: { x: number; y: number; k?: number }) => (
  <Put x={x} y={y} k={k}>
    {[1, -1].map((m) => <G key={m} transform={`scale(${m} 1)`}>
      <Path d="M1 1C4-10 15-16 19-10 22-4 15 3 1 3Z" fill="#FF8A2A" stroke="#4A241C" strokeWidth={2} strokeLinejoin="round" />
      <Path d="M1 3C9 2 16 6 14 11 12 16 4 13 1 5Z" fill="#FFC53A" stroke="#4A241C" strokeWidth={2} strokeLinejoin="round" />
      <Circle cx={13} cy={-6.500} r={2.600} fill="#fff" />
      <Path d="M1-6C2-10 4-12 6.500-12" stroke="#4A241C" strokeWidth={1.500} strokeLinecap="round" fill="none" />
    </G>)}
    <Path d="M0-5V9" stroke="#4A241C" strokeWidth={4.400} strokeLinecap="round" />
  </Put>
);
/** The frog, sitting, feet at 0,0. */
const Frog = ({ x, y, k = 1 }: { x: number; y: number; k?: number }) => (
  <Put x={x} y={y} k={k}>
    <Ellipse cx={-11} cy={-3} rx={8} ry={4} fill="#B22A6B" /><Ellipse cx={11} cy={-3} rx={8} ry={4} fill="#B22A6B" />
    <Ellipse cx={0} cy={-9} rx={13} ry={9} fill="#DB3885" /><Ellipse cx={0} cy={-6} rx={7.500} ry={6} fill="#FFC2D3" />
    <Circle cx={-8} cy={-31} r={7} fill="#DB3885" /><Circle cx={8} cy={-31} r={7} fill="#DB3885" />
    <Ellipse cx={0} cy={-21} rx={16} ry={11} fill="#DB3885" />
    <Circle cx={-7.500} cy={-31} r={4.700} fill="#FFF8E8" /><Circle cx={7.500} cy={-31} r={4.700} fill="#FFF8E8" />
    <Circle cx={-6.700} cy={-30.500} r={2.900} fill="#24121F" /><Circle cx={6.700} cy={-30.500} r={2.900} fill="#24121F" />
    <Path d="M-7-20q7 5 14 0" stroke="#24121F" strokeWidth={2} strokeLinecap="round" fill="none" />
    <Circle cx={-11} cy={-20} r={2.100} fill="#FF8FB0" /><Circle cx={11} cy={-20} r={2.100} fill="#FF8FB0" />
  </Put>
);

/* ---------- Order cards ---------- */
const land = [
  { sky: '#E3F2B4', far: '#BFE070', near: '#9CCB3B' }, { sky: '#6CBF9C', far: '#3E9C78', near: '#1C7F55' }, { sky: '#FCE0A0', far: '#EDB65C', near: '#D8922E' },
] as const;
const Plant = ({ x, y, t, k }: { x: number; y: number; t: Tint; k: number }) => <G transform={`translate(${x} ${y - 10 * k}) scale(${k})`}><Sprout t={t} /></G>;
/** The ground a card asks for, 56 x 40: a bamboo meadow, deep forest or golden ruins. Any-ground cards show all three. */
export function CardScene({ t, cost }: { t: Tint | null; cost: number }) {
  if (t === null) {
    const k = cost > 2 ? 0.95 : cost > 1 ? 0.76 : 0.62;
    return (
      <G>
        <Rect x={-20} y={-80} width={96} height={120} fill="#CDEBF2" />
        <Path d="M0 40V23C6 18 14 18 19 23V120H0Z" fill={land[0].near} /><Path d="M37 40V23C42 18 50 18 56 23V120H37Z" fill={land[2].near} /><Path d="M18.500 40V22C23 17 33 17 37.500 22V120H18.500Z" fill={land[1].near} />
        <Plant x={9} y={30} t={0} k={k * 0.900} /><Plant x={47.500} y={31} t={2} k={k * 0.760} /><Plant x={28} y={30} t={1} k={k * 0.900} />
      </G>
    );
  }
  const { sky, far, near } = land[t], spots = cost < 4 ? [[28, 36, 1]] : cost < 5 ? [[17, 35, 0.86], [39, 37, 0.94]] : [[11, 34, 0.76], [45, 34, 0.76], [28, 37, 1.040]];
  return (
    <G>
      <Rect x={-20} y={-80} width={96} height={120} fill={sky} />
      {t === 0 ? <Path d="M0 26C8 17 17 18 24 24 32 14 46 14 56 23V40H0Z" fill={far} />
        : t === 1 ? <Path d="M0 40V14C3 9 9 9 11 14 14 8 22 8 24 15 27 9 34 9 36 15 39 8 47 8 49 14 51 11 54 11 56 13V40Z" fill={far} />
        : <Path d="M4 40V30H11V24H18V18H24V13H32V18H38V24H45V30H52V40Z" fill={far} />}
      <Path d="M0 32C14 27 42 27 56 32V120H0Z" fill={near} />
      {spots.map(([x, y, k]) => <Plant key={x} x={x} y={y} t={t} k={t === 2 ? k * 0.860 : k} />)}
    </G>
  );
}
/** Credits, and what a card costs in them. */
const Coin = ({ x, y, n, r = 9 }: { x: number; y: number; n: number; r?: number }) => (
  <G><Circle cx={x} cy={y} r={r} fill={color.bell} stroke={color.paper} strokeWidth={r * 0.2} /><Num x={x} y={y} s={r * 1.4}>{n}</Num></G>
);
const Loop = ({ x, y }: { x: number; y: number }) => <Path d="M5-3a6 6 0 1 0 1 5.500M6-6.500v4.500h-4.500" transform={`translate(${x} ${y})`} stroke={color.pandan} strokeWidth={2.200} strokeLinecap="round" strokeLinejoin="round" fill="none" />;
type Good = 'block' | 'bridge' | 'either';
const Thing = ({ g, x, y, k = 1 }: { g: Good; x: number; y: number; k?: number }): ReactNode => (g === 'either'
  ? <G><Thing g="block" x={x - 7 * k} y={y - 2 * k} k={k * 0.8} /><Thing g="bridge" x={x + 6 * k} y={y + 2 * k} k={k * 0.84} /></G> : g === 'bridge'
  ? <Put x={x - 10 * k} y={y - 10 * k} k={0.84 * k}><Arch /></Put>
  : <Put x={x} y={y + 3 * k} k={0.5 * k}><Block /></Put>);
/** 54 x 72 from its top left. The bananas sit in the header, so they still show once the card is covered. */
function OrderCard({ x, y, t, cost, points, once, each }: { x: number; y: number; t: Tint | null; cost: number; points: number; once?: Good; each?: Good }) {
  const mid = once && each ? 0 : 11;
  return (
    <Put x={x} y={y}>
      <Rect x={0} y={2} width={54} height={72} rx={9} fill={color.ink} opacity={0.22} />
      <Rect width={54} height={72} rx={9} fill={color.paper} />
      <Defs><ClipPath id="card-head"><Path d="M2 24V9a7 7 0 0 1 7-7H45a7 7 0 0 1 7 7V24Z" /></ClipPath></Defs>
      <G clipPath="url(#card-head)"><G transform="translate(-1 -14)"><CardScene t={t} cost={cost} /></G></G>
      <Coin x={11.500} y={10.500} n={cost} />
      {points > 0 && <G><Rect x={27} y={2.500} width={24.500} height={15} rx={7.500} fill={color.paper} /><Num x={33.500} y={10} s={11.500}>{points}</Num><Put x={43.500} y={9.500} k={0.56}><Fruit /></Put></G>}
      {once && <G><Path d="M6.500 0 0.500 8.500H5L4 15l6.500-9H6Z" transform={`translate(8 ${26 + mid})`} fill={color.pandan} /><Thing g={once} x={34} y={33 + mid} k={0.95} /></G>}
      {each && <G>
        <Rect x={6} y={44 - mid} width={42} height={23} rx={8} fill="#DDF0DF" />
        <Loop x={17.500} y={55.500 - mid} />
        <Thing g={each} x={36} y={55.500 - mid} k={0.86} />
      </G>}
    </Put>
  );
}
/** Points won, on a pill. */
const Prize = ({ x, y, n }: { x: number; y: number; n: string }) => (
  <Put x={x} y={y}><Rect x={-23} y={-12} width={46} height={24} rx={12} fill={color.paper} /><Num x={-8} y={0} s={15}>{n}</Num><Put x={10.500} y={-0.500} k={0.78}><Fruit /></Put></Put>
);

/* ---------- The pictures, one for each lesson ---------- */
const Scene = ({ box, children }: { box: string; children: ReactNode }) => <Svg width="100%" height="100%" viewBox={box}>{children}</Svg>;
/** Words and signs sit on paper, so they read on any page colour. */
const Tag = ({ x, y, w, children }: { x: number; y: number; w: number; children: ReactNode }) => <Put x={x} y={y}><Rect x={-w / 2} y={-11} width={w} height={22} rx={11} fill={color.paper} />{children}</Put>;
const floor: readonly Hole[] = [[0, 3, 0], [0, 0, 1], [3, 0, 0], [6, 0, 2], [3, 3, 1], [6, 3, 0]];

const Start = () => (
  <Scene box="-114 -38 280 174">
    <Ground holes={floor} lit={0} />
    <Block x={6} /><Span x={3} d="z" /><Span x={3} y={1} /><Top x={6} y={2} t={2} />
    <Block z={3} /><Span z={3} y={1} />
  </Scene>
);
const Bridge = () => (
  <Scene box="-79 -75 191 151">
    <Ground holes={[[0, 0, 0], [3, 0, 2]]} squares />
    {[0, 1, 2, 3].map((i) => <Num key={i} x={at(i, 0, 1)[0]} y={at(i, 0, 1)[1]} s={14}>{i + 1}</Num>)}
    <Block tall />
    <Block x={3} /><Block x={3} y={1} /><Block x={3} y={2} />
    <Span y={3} />
    <G opacity={0.8}><Block x={1.5} y={4.5} /></G>
    <Put x={at(1.5, 5.6, 0)[0] + 16} y={at(1.5, 5.6, 0)[1] - 4}><Circle r={9} fill="#C2243A" stroke={color.paper} strokeWidth={1.500} /><Path d="M-3.600-3.600l7.200 7.200M3.600-3.600l-7.200 7.200" stroke="#fff" strokeWidth={3} strokeLinecap="round" /></Put>
    <Tag x={-46} y={-32} w={50}><Num x={-9} y={0} s={15}>3 ×</Num><Put x={12} y={2} k={0.46}><Block /></Put></Tag>
  </Scene>
);
const Climb = () => {
  const tag = (x: number, y: number, z: number, n: number) => { const [a, b] = at(x, y + 0.5, z); return <G><Circle cx={a} cy={b} r={9} fill={color.paper} /><Num x={a} y={b} s={13}>{n}</Num></G>; };
  return (
    <Scene box="-114 -38 280 174">
      <Ground holes={floor} lit={0} />
      <Block x={3} /><Span z={3} /><Span x={3} y={1} d="z" />
      <Block x={3} y={2} /><Block x={6} tall /><Span x={3} y={3} /><Top x={6} y={4} t={0} />
      {tag(1.5, 1, 3, 1)}{tag(3, 2, 1.5, 2)}{tag(4.5, 4, 0, 3)}
    </Scene>
  );
};
const Credits = () => (
  <Scene box="-127 -71 302 188">
    <Put x={0} y={0} k={0.780}>
      <Ground holes={[[0, 0, 0], [0, 3, 2], [0, 6, 1]]} />
      <Block /><Span z={3} d="z" /><Span y={1} d="z" /><Top y={2} t={1} />
    </Put>
    <Put x={-4} y={74} k={0.780}><Ground holes={[[0, 0, 1]]} /><Block /><Top y={1} t={1} /></Put>
    <Coin x={-61} y={9} n={1} r={11} /><Coin x={-27} y={-23} n={1} r={11} /><Coin x={0} y={-54} n={1} r={11} />
    <Tag x={62} y={-6} w={34}><Path d="M-9 0h17m-6-6 6 6-6 6" stroke={color.ink} strokeWidth={4} strokeLinecap="round" strokeLinejoin="round" fill="none" /></Tag>
    <OrderCard x={87} y={-64} t={1} cost={3} points={3} once="either" each="block" />
    <Tag x={114} y={23} w={30}><Num x={0} y={0} s={13}>or</Num></Tag>
    <OrderCard x={56} y={38} t={null} cost={1} points={1} once="either" />
    <OrderCard x={116} y={38} t={null} cost={2} points={2} once="either" />
  </Scene>
);
const Shelf = () => (
  <Scene box="0 6 272 166">
    <Rect x={10} y={52} width={252} height={96} rx={18} fill="#2C8A60" />
    <OrderCard x={16} y={63} t={null} cost={1} points={1} once="either" />
    <OrderCard x={78} y={40} t={1} cost={3} points={3} once="either" />
    <OrderCard x={78} y={63} t={0} cost={4} points={5} each="bridge" />
    <OrderCard x={140} y={63} t={2} cost={3} points={3} once="either" each="block" />
    <OrderCard x={202} y={63} t={null} cost={2} points={2} once="either" />
    <Rect x={4} y={132} width={264} height={38} rx={19} fill="#7A4B2C" /><Rect x={4} y={132} width={264} height={20} rx={10} fill="#A56C40" />
    <Ellipse cx={253} cy={151} rx={13} ry={18} fill={color.boxLip} /><Ellipse cx={253} cy={151} rx={7.500} ry={11} fill="none" stroke="#B97F4C" strokeWidth={2} /><Ellipse cx={253} cy={151} rx={2.200} ry={3.500} fill="#B97F4C" />
    <Path d="M12 137c0-6 8-8 13-5 8-5 18-4 22 1 8-3 14 0 14 5-6 0-7 6-13 4-6 4-12 3-17 0-8 3-18 2-19-5Z" fill="#7DBB5A" />
    <Rect x={78} y={147} width={116} height={20} rx={10} fill="#DDF0DF" />
    <Loop x={94} y={157} /><Thing g="block" x={118} y={157} /><Thing g="block" x={140} y={157} /><Thing g="bridge" x={168} y={158} />
    <Thing g="bridge" x={105} y={22} k={1.250} /><Thing g="block" x={167} y={44} k={1.250} />
  </Scene>
);
const Five = () => (
  <Scene box="4 28 164 156">
    <Put x={62} y={142}>
      <Ground holes={[[0, 0, 0]]} />
      {[0, 1, 2, 3, 4].map((i) => <Block key={i} y={i} />)}
    </Put>
    <Path d="M41 78c-8 0-2 32-10 32 8 0 2 32 10 32" stroke={color.ink} strokeWidth={2.500} strokeLinecap="round" strokeLinejoin="round" fill="none" />
    <Num x={17} y={110} s={22}>5</Num>
    <Put x={132} y={98} k={1.250}>
      <Rect x={-23} y={-30} width={46} height={62} rx={9} fill={color.ink} opacity={0.22} />
      <Rect x={-23} y={-32} width={46} height={62} rx={9} fill={color.bell} /><Rect x={-18} y={-27} width={36} height={52} rx={6} fill={color.paper} />
      {[0, 1, 2, 3, 4].map((i) => <Put key={i} x={0} y={1 - i * 3.720} k={0.300}><Block /></Put>)}
      <Num x={-7} y={15} s={14}>4</Num><Put x={7} y={14} k={0.660}><Fruit /></Put>
    </Put>
  </Scene>
);
const Visit = () => (
  <Scene box="-58 -92 168 164">
    <Ground holes={[[0, 0, 1], [3, 0, 2]]} />
    <Block /><Block x={3} /><Span y={1} /><Top x={3} y={2} t={2} />
    <Lotong x={0} y={-20} k={0.950} />
    <Prize x={62} y={-52} n="+2" />
  </Scene>
);
const pile = [[-16, 1], [16, 1], [0, 0], [-9, -11], [9, -11], [0, -21]];
const Win = () => (
  <Scene box="12 0 262 126">
    {[108, 230].map((x) => <G key={x}>
      {pile.map(([a, b], i) => <Put key={i} x={x + a} y={70 + b} k={1.150} turn={[-20, -75, -40, -10, -70, -38][i]}><Fruit /></Put>)}
      <Path d={`M${x - 36} 76h72c-2 20-14 30-26 30h-20c-12 0-24-10-26-30Z`} fill={x === 108 ? clay.left : sand.left} stroke={x === 108 ? clay.left : sand.left} strokeWidth={4} strokeLinejoin="round" />
    </G>)}
    <Tag x={169} y={84} w={34}><Num x={0} y={-1} s={26}>=</Num></Tag>
    <Lotong x={42} y={98} k={1.050} />
    <Put x={108} y={17}><Path d="M-13 7l-3-15 9 6 7-11 7 11 9-6-3 15Z" fill={color.bell} stroke="#B87A10" strokeWidth={2} strokeLinejoin="round" /></Put>
  </Scene>
);
const Guests = () => (
  <Scene box="6 4 190 126">
    <Put x={40} y={86} k={1.300}><Block /><Top y={1} t={1} /></Put><Butterfly x={40} y={28} k={1.150} />
    <Prize x={40} y={112} n="+2" />
    <Frog x={124} y={92} k={1.400} /><Put x={168} y={86} k={1.150}><Block tall /></Put>
    <Prize x={142} y={112} n="−3" />
  </Scene>
);

/** In page order. `label` is what a screen reader says for the picture. */
export const figures: { Art: () => ReactNode; label: string }[] = [
  { Art: Start, label: 'A ring marks a hole in light green ground, where a new staircase starts. The far end of its arch rests on the palace.' },
  { Art: Bridge, label: 'An arch four squares long, one foot on a tall block and the other on three blocks. A block over its middle is crossed out.' },
  { Art: Climb, label: 'Three arches, each higher than the last, turning two corners from light green ground up to a light green sprout.' },
  { Art: Credits, label: 'Two arches and the highest dark green sprout earn three credits. They buy one dark green card for three, or two any-colour cards for one and two.' },
  { Art: Shelf, label: 'A mossy log with a card in all four places that brings two blocks and an arch every turn. In the second place a light green card covers a dark green one, whose three bananas still show. The light green and gold cards deliver every turn.' },
  { Art: Five, label: 'A stack of five blocks beside a bonus card worth four bananas.' },
  { Art: Visit, label: 'Lotong the monkey sits on the free end of an arch, across from a gold sprout, worth two bananas.' },
  { Art: Win, label: 'Two equal bowls of bananas, with Lotong and a crown at the winning one.' },
  { Art: Guests, label: 'A butterfly over the highest sprout gives two bananas. A frog with a tall block costs three.' },
];
