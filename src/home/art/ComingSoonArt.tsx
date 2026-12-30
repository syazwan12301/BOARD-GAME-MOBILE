import type { ComponentType, ReactNode } from 'react';
import Svg, { Circle, Ellipse, G, Line, Path, Rect } from 'react-native-svg';

import { color } from '../../theme';

/**
 * Box-lid art for games still at the printer: one ink, one flat second tone (paper),
 * on whatever tint the tile supplies. Everything is drawn in a 160x120 box and is
 * meant to bleed off its edges.
 */
export type ArtProps = { width: number | string; height: number | string };
export type Art = ComponentType<ArtProps>;

const INK = color.ink;
const PAPER = color.paper;
const STROKE = 3.5;

function Plate({ width, height, children }: ArtProps & { children: ReactNode }) {
  return (
    <Svg width={width} height={height} viewBox="0 0 160 120" preserveAspectRatio="xMidYMid slice">
      <G fill="none" stroke={INK} strokeWidth={STROKE} strokeLinecap="round" strokeLinejoin="round">
        {children}
      </G>
    </Svg>
  );
}

type Dot = readonly [x: number, y: number];

function Seeds({ at, r = 3, fill = INK }: { at: readonly Dot[]; r?: number; fill?: string }) {
  return (
    <>
      {at.map(([x, y]) => (
        <Circle key={`${x},${y}`} cx={x} cy={y} r={r} fill={fill} stroke="none" />
      ))}
    </>
  );
}

/** The boat-shaped board, prow and storehouse in view, the stern sailing off the tile. */
export function CongkakArt(props: ArtProps) {
  const pits: { x: number; y: number; seeds: Dot[] }[] = [
    { x: 80, y: 43, seeds: [[76, 40], [84, 41], [79, 47]] },
    { x: 109, y: 40, seeds: [[105, 37], [113, 37], [105, 44], [113, 44]] },
    { x: 138, y: 39, seeds: [[134, 37], [142, 41]] },
    { x: 167, y: 39, seeds: [[162, 37]] },
    { x: 80, y: 71, seeds: [[76, 68], [84, 68], [76, 75], [84, 75]] },
    { x: 109, y: 73, seeds: [] },
    { x: 138, y: 74, seeds: [[134, 71], [142, 72], [137, 78]] },
    { x: 167, y: 74, seeds: [[162, 72]] },
  ];
  return (
    <Plate {...props}>
      <G transform="rotate(-9 80 60)">
        <Path d="M4 50 C20 96 62 116 190 114 V60 H20 Z" fill={INK} />
        <Path d="M4 50 C22 26 62 19 190 19 V95 C78 95 28 88 4 50 Z" fill={PAPER} />
        <Circle cx={45} cy={56} r={16.5} fill={INK} />
        <Seeds
          fill={PAPER}
          at={[[38, 50], [46, 47], [53, 53], [42, 58], [50, 62], [37, 65], [45, 67]]}
        />
        {pits.map(({ x, y, seeds }) => (
          <G key={`${x},${y}`}>
            <Circle cx={x} cy={y} r={11.5} />
            <Seeds at={seeds} />
          </G>
        ))}
      </G>
      <Seeds r={3.6} at={[[18, 100], [31, 109], [13, 113]]} />
    </Plate>
  );
}

/** A draughtsman seen at a low angle: a drum with a milled edge and a ringed top. */
function Draught({ x, y, dark = false }: { x: number; y: number; dark?: boolean }) {
  const face = dark ? INK : PAPER;
  const line = dark ? PAPER : INK;
  return (
    <G>
      <Path
        d={`M${x - 31} ${y} v13 a31 17 0 0 0 62 0 v-13`}
        fill={face}
      />
      <Path
        d={`M${x - 19} ${y + 18} v7 M${x - 7} ${y + 21.5} v7 M${x + 7} ${y + 21.5} v7 M${x + 19} ${y + 18} v7`}
        stroke={line}
        strokeWidth={3}
      />
      <Ellipse cx={x} cy={y} rx={31} ry={17} fill={face} stroke={line} />
      <Ellipse cx={x} cy={y} rx={18} ry={9} stroke={line} />
    </G>
  );
}

/** Three men on a big slanted board, one of them crowned. */
export function CheckersArt(props: ArtProps) {
  const squares: string[] = [];
  for (let row = -4; row < 6; row++) {
    for (let col = -4; col < 6; col++) {
      if ((row + col) % 2 === 0) continue;
      const x = 80 + (col - row) * 32;
      const y = 44 + (col + row) * 18;
      squares.push(`M${x} ${y} l32 18 l-32 18 l-32 -18 Z`);
    }
  }
  return (
    <Plate {...props}>
      <Path d={squares.join(' ')} fill={PAPER} />
      <Draught x={112} y={56} />
      <Draught x={112} y={40} />
      <Draught x={48} y={70} dark />
    </Plate>
  );
}

/** Five ink stones run corner to corner; paper stones arrive a move too late. */
export function FiveInARowArt(props: ArtProps) {
  const step = 25;
  const lines = [-3, -2, -1, 0, 1, 2, 3, 4];
  const at = (i: number) => i * step;
  return (
    <Plate {...props}>
      <G transform="translate(80 60) rotate(-8)">
        {lines.map((i) => (
          <G key={i} strokeWidth={2.5}>
            <Line x1={at(i)} y1={-110} x2={at(i)} y2={110} />
            <Line x1={-120} y1={at(i)} x2={120} y2={at(i)} />
          </G>
        ))}
        {[[-1, -2], [1, -1], [2, 0], [-1, 1], [0, 1], [-3, 0], [3, -2]].map(([c, r]) => (
          <Circle key={`${c},${r}`} cx={at(c)} cy={at(r)} r={10.5} fill={PAPER} />
        ))}
        {[-2, -1, 0, 1, 2].map((i) => (
          <Circle key={i} cx={at(i)} cy={at(i)} r={11} fill={INK} />
        ))}
      </G>
    </Plate>
  );
}

/** A ladder up, a snake down, over the numbered-board grid. */
export function SnakesAndLaddersArt(props: ArtProps) {
  const body = 'M172 92 C140 122 112 104 122 78 C132 54 104 40 88 58 C70 78 44 66 50 46';
  const head = 'M46 60 C30 46 36 25 52 25 C68 25 72 44 56 58 Z';
  return (
    <Plate {...props}>
      <Path d="M-4 38 H164 M-4 82 H164 M36 -4 V124 M80 -4 V124 M124 -4 V124" strokeWidth={2.5} />
      <G transform="rotate(32 100 60)">
        <Path d="M84 -40 V160 M112 -40 V160" strokeWidth={9} />
        <Path d="M84 -10 H112 M84 10 H112 M84 30 H112 M84 50 H112 M84 70 H112 M84 90 H112 M84 110 H112 M84 130 H112" strokeWidth={6} />
      </G>
      <Path d="M52 26 V13 M52 13 L45 6 M52 13 L59 6" />
      <Path d={body} strokeWidth={21} />
      <Path d={head} fill={PAPER} />
      <Path d={body} stroke={PAPER} strokeWidth={14} />
      <Path d={body} strokeWidth={14} strokeLinecap="butt" strokeDasharray="6 13" strokeDashoffset={7} />
    </Plate>
  );
}

/** The cross-shaped track, cropped hard, with a pawn on its way home. */
export function LudoArt(props: ArtProps) {
  const c = 17;
  const pawn =
    'M110 58 A22 22 0 1 1 132 58 C133 78 141 90 151 97 C158 103 157 126 150 126 H92 C85 126 84 103 91 97 C101 90 109 78 110 58 Z';
  return (
    <Plate {...props}>
      <G transform="translate(58 58)">
        <Path
          d={`M${-1.5 * c} -90 H${1.5 * c} V${-1.5 * c} H130 V${1.5 * c} H${1.5 * c} V90 H${-1.5 * c} V${1.5 * c} H-90 V${-1.5 * c} H${-1.5 * c} Z`}
          fill={PAPER}
        />
        <Path d={`M${-0.5 * c} -90 h${c} V${-1.5 * c} h${-c} Z M${-0.5 * c} 90 h${c} V${1.5 * c} h${-c} Z`} fill={INK} />
        {[2.5, 3.5, 4.5, 5.5].map((k) => (
          <Path
            key={k}
            strokeWidth={2.5}
            d={`M${-1.5 * c} ${k * c} h${3 * c} M${-1.5 * c} ${-k * c} h${3 * c} M${k * c} ${-1.5 * c} v${3 * c} M${-k * c} ${-1.5 * c} v${3 * c}`}
          />
        ))}
        <Path d={`M-90 ${-0.5 * c} H${-1.5 * c} M-90 ${0.5 * c} H${-1.5 * c} M130 ${-0.5 * c} H${1.5 * c} M130 ${0.5 * c} H${1.5 * c}`} strokeWidth={2.5} />
        <Rect x={-1.5 * c} y={-1.5 * c} width={3 * c} height={3 * c} />
        <Path d={`M${-1.5 * c} ${-1.5 * c} L0 0 L${1.5 * c} ${-1.5 * c} Z M${-1.5 * c} ${1.5 * c} L0 0 L${1.5 * c} ${1.5 * c} Z`} fill={INK} />
      </G>
      <Circle cx={8} cy={8} r={15} />
      <Circle cx={8} cy={108} r={15} />
      <Seeds r={5} at={[[8, 8], [8, 108]]} />
      {/* Paper keyline first, so the ink pawn stays clear of the ink track. */}
      <Path d={pawn} stroke={PAPER} strokeWidth={10} />
      <Path d={pawn} fill={INK} />
      <Path d="M108 64 H134 M94 104 H148" stroke={PAPER} />
    </Plate>
  );
}

/** A knight filling the lid, with an ink rook standing guard behind. */
export function ChessArt(props: ArtProps) {
  return (
    <Plate {...props}>
      <Path d="M-4 90 H164" />
      <Path
        d="M118 22 h11 v9 h9 v-9 h12 v9 h9 v-9 h11 v24 h-52 Z M126 46 C126 64 125 74 120 84 V126 H170 V46 Z"
        fill={INK}
      />
      <Path
        d="M34 104 C34 84 58 76 56 60 C48 64 42 65 37 72 C32 77 24 75 20 68 C17 62 19 57 23 52 L38 26 L42 8 L56 18 C86 18 104 46 102 104 Z"
        fill={PAPER}
      />
      <Path d="M56 18 C86 18 104 46 102 104 H86 C90 62 80 36 56 18 Z" fill={INK} />
      <Path d="M56 60 C64 57 69 52 70 45 M27 63 L31 61" />
      <Rect x={24} y={102} width={88} height={26} rx={5} fill={PAPER} />
    </Plate>
  );
}
