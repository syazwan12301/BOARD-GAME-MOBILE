import type { ComponentType } from 'react';

import type { CoatName } from '../components/cat/coats';
import { color } from '../theme';
import {
  CheckersArt,
  ChessArt,
  CongkakArt,
  FiveInARowArt,
  LudoArt,
  SnakesAndLaddersArt,
} from './art/ComingSoonArt';

export type ComingSoonGame = {
  id: string;
  title: string;
  tint: string;
  cat: CoatName; // who has moved into the box
  Art: ComponentType<{ width: number | string; height: number | string }>;
};

/** Shelf order for the games that are not playable yet. */
export const comingSoon: ComingSoonGame[] = [
  { id: 'congkak', title: 'Congkak', tint: color.blush, cat: 'putih', Art: CongkakArt },
  { id: 'checkers', title: 'Checkers', tint: color.sand, cat: 'kelabu', Art: CheckersArt },
  { id: 'five-in-a-row', title: 'Five in a Row', tint: color.leaf, cat: 'belang', Art: FiveInARowArt },
  { id: 'snakes-and-ladders', title: 'Snakes & Ladders', tint: color.sky, cat: 'siam', Art: SnakesAndLaddersArt },
  { id: 'ludo', title: 'Ludo', tint: color.lilac, cat: 'oyen', Art: LudoArt },
  { id: 'chess', title: 'Chess', tint: color.clay, cat: 'tompok', Art: ChessArt },
];
