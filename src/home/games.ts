import type { ComponentType } from 'react';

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
  Art: ComponentType<{ width: number | string; height: number | string }>;
};

/** Shelf order for the games that are not playable yet. */
export const comingSoon: ComingSoonGame[] = [
  { id: 'congkak', title: 'Congkak', tint: color.blush, Art: CongkakArt },
  { id: 'checkers', title: 'Checkers', tint: color.sand, Art: CheckersArt },
  { id: 'five-in-a-row', title: 'Five in a Row', tint: color.leaf, Art: FiveInARowArt },
  { id: 'snakes-and-ladders', title: 'Snakes & Ladders', tint: color.sky, Art: SnakesAndLaddersArt },
  { id: 'ludo', title: 'Ludo', tint: color.lilac, Art: LudoArt },
  { id: 'chess', title: 'Chess', tint: color.clay, Art: ChessArt },
];
