/** The classic 10 by 10 board: where every ladder starts and ends, and every snake. */
export const LADDERS: readonly (readonly [foot: number, top: number])[] = [[1, 38], [4, 14], [9, 31], [21, 42], [28, 84], [36, 44], [51, 67], [71, 91], [80, 100]];
export const SNAKES: readonly (readonly [head: number, tail: number])[] = [[16, 6], [48, 26], [49, 11], [56, 53], [62, 19], [64, 60], [87, 24], [93, 73], [95, 75], [98, 78]];
export const LAST = 100;

const jumps = new Map<number, number>([...LADDERS, ...SNAKES]);
/** Where a pawn that stops on `n` ends up. */
export const landing = (n: number) => jumps.get(n) ?? n;

/** The middle of square `n`, one unit a square, board centred on 0. 1 is near left; rows run right, then left, and so on up. */
export function spot(n: number): { x: number; z: number } {
  const row = Math.floor((n - 1) / 10), along = (n - 1) % 10;
  return { x: (row % 2 ? 9 - along : along) - 4.5, z: 4.5 - row };
}
