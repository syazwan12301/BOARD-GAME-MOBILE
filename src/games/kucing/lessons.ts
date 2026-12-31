import type { Cell, GameState, Kind, Player } from './types';

type Put = [cell: Cell, owner: Player, kind: Kind];
export type Lesson = { title: string; body: string; after: string; put: Put[]; kind: Kind; target: Cell };

export const lessons: Lesson[] = [
  { title: 'Drop and wobble', body: 'Hold the glowing square to preview, then let go.', after: 'Every neighbour slid one square away, your own cats too.',
    put: [[14, 1, 'kitten'], [20, 0, 'kitten'], [16, 1, 'kitten']], kind: 'kitten', target: 15 },
  { title: 'Over the edge', body: 'Drop next to a cat on the rim.', after: 'It fell off the tray and went back to its owner.',
    put: [[2, 1, 'kitten'], [13, 0, 'kitten']], kind: 'kitten', target: 8 },
  { title: 'Stuck tight', body: 'A cat with another right behind it cannot move. Try to push one.', after: 'Two in a row hold each other in place. For a closer look, drag to turn the board, or pinch and slide with two fingers.',
    put: [[15, 1, 'kitten'], [16, 1, 'kitten']], kind: 'kitten', target: 14 },
  { title: 'Kittens respect cats', body: 'A kitten cannot push a cat. Drop a cat here instead.', after: 'Cats push kittens and other cats.',
    put: [[14, 1, 'kitten'], [21, 1, 'cat']], kind: 'cat', target: 15 },
  { title: 'Three in a row graduate', body: 'Finish the line. A cat in the mix still counts.', after: 'All three came back to you, and the kittens are cats now.',
    put: [[13, 0, 'kitten'], [14, 0, 'cat'], [12, 1, 'kitten']], kind: 'kitten', target: 15 },
  { title: 'Three cats win', body: 'One more cat in the line, in any direction.', after: 'That wins. So does having all 8 of your cats on the board.',
    put: [[20, 0, 'cat'], [21, 0, 'cat'], [19, 1, 'cat']], kind: 'cat', target: 22 },
];

export function lessonState(l: Lesson): GameState {
  const board: GameState['board'] = Array(36).fill(null);
  l.put.forEach(([c, owner, kind], i) => { board[c] = { id: `l${owner}-${i}`, owner, kind }; });
  const rest = (owner: Player) => Array.from({ length: 8 - l.put.filter((p) => p[1] === owner).length }, (_, i) => ({ id: `h${owner}-${i}`, owner, kind: l.kind }));
  return { board, hand: [rest(0), rest(1)], turn: 0, phase: 'place', growOptions: [], winner: null, winLine: [], moveCount: 0 };
}
