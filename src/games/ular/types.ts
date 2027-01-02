export type Seat = 'person' | 'bot';
/** What one roll did. `to` is where the count ended, `end` where a ladder or snake then left the pawn. */
export type Step =
  | { kind: 'order'; who: number; n: number }
  | { kind: 'walk' | 'ladder' | 'snake' | 'stay'; who: number; n: number; from: number; to: number; end: number; again: boolean };
export type Race = {
  seats: Seat[];
  at: number[]; // 0 is beside the board, next to square 1
  turn: number;
  phase: 'order' | 'play' | 'over';
  order: { n: (number | null)[]; left: number[] }; // the roll for who starts, and who is still in it
  sixes: boolean; // house rule: a six rolls again
  last: Step | null;
};
