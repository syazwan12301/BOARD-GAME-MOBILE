import { SIZE, legalMoves } from './engine.ts';
import type { GameState, Level, Move, Player } from './types.ts';

/**
 * The search runs on a compact copy of the game, because the engine's object
 * states are too slow to expand thousands of times. ai.test.ts checks that
 * `successors` agrees with the engine.
 *
 * Pos: cells 0..35 hold 0 (empty) or a piece code, owner * 2 + (cat ? 2 : 1);
 * then the hand counts [kittens 0, cats 0, kittens 1, cats 1].
 */
export type Pos = Int8Array;
type Child = { pos: Pos; move: Move; score: number };

const CELLS = SIZE * SIZE;
const HARD_BUDGET_MS = 200;
const NORMAL_BUDGET_MS = 150;
const WIN = 1_000_000;
const WIN_THRESHOLD = WIN - 1000;
const BEAM = 14;
const MAX_DEPTH = 10;
const MAX_RESTLESSNESS = 200;

/** Per cell: flat pairs [neighbour, cell behind it or -1]. */
const neighbours: number[][] = [];
/** Flat triples of cells. */
const lines: number[] = [];

for (let cell = 0; cell < CELLS; cell++) {
  const at = (dr: number, dc: number) => {
    const r = Math.floor(cell / SIZE) + dr;
    const c = (cell % SIZE) + dc;
    return r < 0 || r >= SIZE || c < 0 || c >= SIZE ? -1 : r * SIZE + c;
  };
  const pairs: number[] = [];
  for (let dr = -1; dr <= 1; dr++) {
    for (let dc = -1; dc <= 1; dc++) {
      if ((dr || dc) && at(dr, dc) >= 0) pairs.push(at(dr, dc), at(2 * dr, 2 * dc));
    }
  }
  neighbours.push(pairs);
  for (const [dr, dc] of [[0, 1], [1, 0], [1, 1], [1, -1]]) {
    if (at(2 * dr, 2 * dc) >= 0) lines.push(cell, at(dr, dc), at(2 * dr, 2 * dc));
  }
}

export function toPos(state: GameState): Pos {
  const pos = new Int8Array(CELLS + 4);
  state.board.forEach((piece, cell) => {
    if (piece) pos[cell] = piece.owner * 2 + (piece.kind === 'cat' ? 2 : 1);
  });
  for (const piece of [...state.hand[0], ...state.hand[1]]) {
    pos[CELLS + piece.owner * 2 + (piece.kind === 'cat' ? 1 : 0)]++;
  }
  return pos;
}

/** The position after `me` places and the splash settles, before lines are checked. */
function place(before: Pos, me: Player, cell: number, cat: number): Pos {
  const pos = before.slice();
  pos[CELLS + me * 2 + cat]--;
  pos[cell] = me * 2 + 1 + cat;
  const pairs = neighbours[cell];
  for (let i = 0; i < pairs.length; i += 2) {
    const from = pairs[i];
    const piece = before[from];
    if (piece === 0) continue;
    const to = pairs[i + 1];
    if (to >= 0 && before[to] !== 0) continue;
    const isCat = (piece - 1) & 1;
    if (cat < isCat) continue;
    pos[from] = 0;
    if (to >= 0) pos[to] = piece;
    else pos[CELLS + piece - 1]++;
  }
  return pos;
}

function growCells(before: Pos, me: Player, cells: number[]): Pos {
  const pos = before.slice();
  for (const cell of cells) pos[cell] = 0;
  pos[CELLS + me * 2 + 1] += cells.length;
  return pos;
}

/** `me`'s end-of-turn check: 'win', or the grow options (empty if none). */
function settle(pos: Pos, me: Player): 'win' | number[][] {
  const kitten = me * 2 + 1;
  const cat = kitten + 1;
  const options: number[][] = [];
  for (let i = 0; i < lines.length; i += 3) {
    const a = pos[lines[i]];
    if (a !== kitten && a !== cat) continue;
    const b = pos[lines[i + 1]];
    if (b !== kitten && b !== cat) continue;
    const c = pos[lines[i + 2]];
    if (c !== kitten && c !== cat) continue;
    if (a === cat && b === cat && c === cat) return 'win';
    options.push([lines[i], lines[i + 1], lines[i + 2]]);
  }
  if (pos[CELLS + me * 2] + pos[CELLS + me * 2 + 1] > 0) return options;
  const kittens: number[][] = [];
  for (let cell = 0; cell < CELLS; cell++) if (pos[cell] === kitten) kittens.push([cell]);
  if (kittens.length === 0) return 'win';
  return options.length > 0 ? options : kittens;
}

/** Every position `me` can pass on (a grow choice counts as part of the turn), or a winning move. */
export function successors(pos: Pos, me: Player): Move | Child[] {
  const children: Child[] = [];
  for (let cat = 1; cat >= 0; cat--) {
    if (pos[CELLS + me * 2 + cat] === 0) continue;
    for (let cell = 0; cell < CELLS; cell++) {
      if (pos[cell] !== 0) continue;
      const move: Move = { type: 'place', cell, kind: cat ? 'cat' : 'kitten' };
      const after = place(pos, me, cell, cat);
      const result = settle(after, me);
      if (result === 'win') return move;
      if (result.length === 0) children.push({ pos: after, move, score: 0 });
      for (const cells of result) children.push({ pos: growCells(after, me, cells), move, score: 0 });
    }
  }
  return children;
}

function canWin(pos: Pos, me: Player): boolean {
  // Both ways to win take at least three cats, which saves the full look most of the time.
  let cats = pos[CELLS + me * 2 + 1];
  for (let cell = 0; cell < CELLS; cell++) if (pos[cell] === me * 2 + 2) cats++;
  return cats >= 3 && !Array.isArray(successors(pos, me));
}

/** Static value for `me`, with the opponent to move. A cat is worth 100. */
function evaluate(pos: Pos, me: Player): number {
  const them = 1 - me;
  let score = 100 * (pos[CELLS + me * 2 + 1] - pos[CELLS + them * 2 + 1]);
  for (let cell = 0; cell < CELLS; cell++) {
    const piece = pos[cell];
    if (piece === 0) continue;
    const cat = (piece - 1) & 1;
    const r = Math.floor(cell / SIZE);
    const c = cell % SIZE;
    const edge = r === 0 || c === 0 || r === SIZE - 1 || c === SIZE - 1;
    const value = cat * 100 + (edge ? 0 : 6 + 4 * cat);
    score += piece > 2 === (me === 1) ? value : -value;
  }
  for (let i = 0; i < lines.length; i += 3) {
    const a = pos[lines[i]];
    const b = pos[lines[i + 1]];
    const c = pos[lines[i + 2]];
    // Two of one colour and a gap.
    if ((a === 0 ? 1 : 0) + (b === 0 ? 1 : 0) + (c === 0 ? 1 : 0) !== 1) continue;
    const x = a || b;
    const y = c || b;
    const owner = x > 2 ? 1 : 0;
    if (y > 2 !== (owner === 1)) continue;
    const cats = ((x - 1) & 1) + ((y - 1) & 1);
    // Filling the middle splashes both ends apart, so an open middle is worth less.
    let value = b === 0 ? 6 : 16;
    if (cats === 2) value = pos[CELLS + owner * 2 + 1] > 0 ? value * 5 : value * 2;
    score += owner === me ? value : -value * 2;
  }
  return score;
}

function scoreAndSort(children: Child[], me: Player): void {
  for (const child of children) child.score = evaluate(child.pos, me);
  children.sort((a, b) => b.score - a.score);
}

const other = (player: Player): Player => (player === 0 ? 1 : 0);

/**
 * How much luck to mix into the score of each move. The rules have no repetition
 * rule, and two steady players can knock the same two cats back and forth for
 * ever, so a long game makes the AI steadily more willing to try something else.
 */
function wobble(state: GameState, base: number): number {
  return base + Math.min(MAX_RESTLESSNESS, Math.max(0, state.moveCount - 40) * 3);
}

/** The moves open to the player at `state`; a winning move comes back alone. */
function rootMoves(state: GameState): Move | Child[] {
  const pos = toPos(state);
  if (state.phase === 'place') return successors(pos, state.turn);
  return state.growOptions.map((cells, option) => ({
    pos: growCells(pos, state.turn, cells),
    move: { type: 'grow', option },
    score: 0,
  }));
}

export function chooseMove(state: GameState, level: Level, rng: () => number = Math.random): Move {
  if (state.phase === 'over') throw new Error('The game is over');
  if (level === 'hard') return searchMove(state, rng, HARD_BUDGET_MS);

  const root = rootMoves(state);
  // A casual player misses some wins, and sometimes just drops a piece anywhere.
  if (level === 'easy' && rng() < 0.15) {
    const moves = legalMoves(state);
    return moves[Math.floor(rng() * moves.length)];
  }
  if (!Array.isArray(root)) return root;

  const noise = wobble(state, level === 'easy' ? 120 : 10);
  const deadline = Date.now() + NORMAL_BUDGET_MS;
  let best = root[0];
  let bestScore = -Infinity;
  for (const child of root) {
    let score = evaluate(child.pos, state.turn) + rng() * noise;
    if (level === 'normal' && Date.now() < deadline && canWin(child.pos, other(state.turn))) score -= WIN;
    if (score > bestScore) {
      best = child;
      bestScore = score;
    }
  }
  return best.move;
}

/** Iterative-deepening alpha-beta with a beam, stopped after `budgetMs`. */
export function searchMove(state: GameState, rng: () => number, budgetMs: number): Move {
  const root = rootMoves(state);
  if (!Array.isArray(root)) return root;
  if (root.length === 1) return root[0].move;

  const me = state.turn;
  const deadline = Date.now() + budgetMs;
  let timedOut = false;

  /** Value for `player`, who is to move. Meaningless once `timedOut` is set. */
  const search = (pos: Pos, player: Player, depth: number, ply: number, alpha: number, beta: number): number => {
    if (Date.now() >= deadline) {
      timedOut = true;
      return 0;
    }
    const children = successors(pos, player);
    if (!Array.isArray(children)) return WIN - ply;
    scoreAndSort(children, player);
    if (depth <= 1) return children[0].score;
    let best = -Infinity;
    for (let i = 0; i < children.length && i < BEAM; i++) {
      const value = -search(children[i].pos, other(player), depth - 1, ply + 1, -beta, -Math.max(alpha, best));
      if (timedOut) return 0;
      if (value > best) best = value;
      if (best >= beta) break;
    }
    return best;
  };

  // A little noise per root move, so equal positions are not always played alike.
  scoreAndSort(root, me);
  const luck = wobble(state, 6);
  const noise = new Map(root.map((child) => [child, rng() * luck]));
  let best = root[0];
  for (let depth = 1; depth <= MAX_DEPTH; depth++) {
    let bestValue = -Infinity;
    let bestSoFar = best;
    for (const child of root) {
      const bonus = noise.get(child)!;
      const value = bonus - search(child.pos, other(me), depth, 1, -Infinity, bonus - bestValue);
      // Last depth's best was searched first, so the best of a partial round is still sound.
      if (timedOut) return bestSoFar.move;
      child.score = value;
      if (value > bestValue) {
        bestValue = value;
        bestSoFar = child;
      }
    }
    best = bestSoFar;
    if (Math.abs(bestValue) > WIN_THRESHOLD) break;
    // Next round: best first (cut-off moves may tie with it), then the rest by score.
    best.score = Infinity;
    root.sort((a, b) => b.score - a.score);
  }
  return best.move;
}
