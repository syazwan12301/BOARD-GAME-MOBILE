/** Contract shared by engine, AI and UI. Pure data, JSON-serialisable. */
export type Player = 0 | 1;
export type Kind = 'kitten' | 'cat';
export type Piece = { id: string; owner: Player; kind: Kind };
export type Cell = number; // 0..35, row * 6 + col

export type GameState = {
  board: (Piece | null)[]; // length 36
  /** Pieces waiting beside the board, per player. */
  hand: [Piece[], Piece[]];
  turn: Player;
  /** 'grow': `turn` must choose one of `growOptions` before play passes on. */
  phase: 'place' | 'grow' | 'over';
  growOptions: Cell[][]; // each option is 1 or 3 cells
  winner: Player | null;
  winLine: Cell[]; // the three winning cells, [] if none
  moveCount: number;
};

export type Move =
  | { type: 'place'; cell: Cell; kind: Kind }
  | { type: 'grow'; option: number };

/** What happened, in order, for the UI to animate. */
export type GameEvent =
  | { type: 'placed'; piece: Piece; cell: Cell }
  | { type: 'pushed'; piece: Piece; from: Cell; to: Cell }
  | { type: 'fell'; piece: Piece; from: Cell; dr: number; dc: number }
  | { type: 'blocked'; piece: Piece; cell: Cell; reason: 'behind' | 'weight' }
  | { type: 'grew'; pieces: Piece[]; cells: Cell[] }
  | { type: 'won'; player: Player; cells: Cell[] };

export type Result = { state: GameState; events: GameEvent[] };
export type Level = 'easy' | 'normal' | 'hard';
