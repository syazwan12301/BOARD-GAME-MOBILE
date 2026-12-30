import type { Cell, GameEvent, GameState, Kind, Move, Piece, Player, Result } from './types.ts';

export const SIZE = 6;

const PIECES_PER_PLAYER = 8;
const DIRS = [
  [-1, -1], [-1, 0], [-1, 1],
  [0, -1], [0, 1],
  [1, -1], [1, 0], [1, 1],
] as const;

/** The cell one step away, or -1 off the board. */
function step(cell: Cell, dr: number, dc: number): Cell {
  const r = Math.floor(cell / SIZE) + dr;
  const c = (cell % SIZE) + dc;
  return r < 0 || r >= SIZE || c < 0 || c >= SIZE ? -1 : r * SIZE + c;
}

/** Every line of three on the board. */
const LINES: Cell[][] = [];
for (let cell = 0; cell < SIZE * SIZE; cell++) {
  for (const [dr, dc] of [[0, 1], [1, 0], [1, 1], [1, -1]]) {
    const b = step(cell, dr, dc);
    const c = b < 0 ? -1 : step(b, dr, dc);
    if (c >= 0) LINES.push([cell, b, c]);
  }
}

export function newGame(starter: Player = 0): GameState {
  const hand = (owner: Player): Piece[] =>
    Array.from({ length: PIECES_PER_PLAYER }, (_, i) => ({ id: `p${owner}-${i}`, owner, kind: 'kitten' }));
  return {
    board: Array<Piece | null>(SIZE * SIZE).fill(null),
    hand: [hand(0), hand(1)],
    turn: starter,
    phase: 'place',
    growOptions: [],
    winner: null,
    winLine: [],
    moveCount: 0,
  };
}

export function legalMoves(state: GameState): Move[] {
  if (state.phase === 'over') return [];
  if (state.phase === 'grow') return state.growOptions.map((_, option) => ({ type: 'grow', option }));
  const moves: Move[] = [];
  for (const kind of ['kitten', 'cat'] as const) {
    if (!state.hand[state.turn].some((p) => p.kind === kind)) continue;
    state.board.forEach((piece, cell) => {
      if (!piece) moves.push({ type: 'place', cell, kind });
    });
  }
  return moves;
}

/** The waiting piece a placement would use, or undefined if the placement is illegal. */
function pieceToPlace(state: GameState, cell: Cell, kind: Kind): Piece | undefined {
  // `=== null` also rejects cells outside the board, which read as undefined.
  if (state.phase !== 'place' || state.board[cell] !== null) return undefined;
  return state.hand[state.turn].find((p) => p.kind === kind);
}

/** What a splash does to its neighbours, all judged against `board` as given. */
function splash(board: GameState['board'], cell: Cell, kind: Kind): GameEvent[] {
    const events: GameEvent[] = [];
  for (const [dr, dc] of DIRS) {
    const from = step(cell, dr, dc);
    const piece = from < 0 ? null : board[from];
    if (!piece) continue;
    const to = step(from, dr, dc);
    if (to >= 0 && board[to]) events.push({ type: 'blocked', piece, cell: from, reason: 'behind' });
    else if (kind === 'kitten' && piece.kind === 'cat') events.push({ type: 'blocked', piece, cell: from, reason: 'weight' });
    else if (to < 0) events.push({ type: 'fell', piece, from, dr, dc });
    else events.push({ type: 'pushed', piece, from, to });
  }
  return events;
}

export function previewPlace(state: GameState, cell: Cell, kind: Kind): GameEvent[] {
  return pieceToPlace(state, cell, kind) ? splash(state.board, cell, kind) : [];
}

export function applyMove(state: GameState, move: Move): Result {
  const next: GameState = {
    ...state,
    board: state.board.slice(),
    hand: [state.hand[0].slice(), state.hand[1].slice()],
    moveCount: state.moveCount + 1,
  };
  const events: GameEvent[] = [];

  if (move.type === 'grow') {
    const cells = state.phase === 'grow' ? state.growOptions[move.option] : undefined;
    if (!cells) throw new Error(`Illegal move: ${JSON.stringify(move)}`);
    grow(next, cells, events);
    return { state: next, events };
  }

  const piece = pieceToPlace(state, move.cell, move.kind);
  if (!piece) throw new Error(`Illegal move: ${JSON.stringify(move)}`);
  const me = state.turn;
  next.hand[me].splice(next.hand[me].indexOf(piece), 1);
  next.board[move.cell] = piece;
  events.push({ type: 'placed', piece, cell: move.cell });

  for (const event of splash(next.board, move.cell, move.kind)) {
    events.push(event);
    if (event.type === 'pushed') {
      next.board[event.from] = null;
      next.board[event.to] = event.piece;
    } else if (event.type === 'fell') {
      next.board[event.from] = null;
      next.hand[event.piece.owner].push(event.piece);
    }
  }

  settle(next, events);
  return { state: next, events };
}

/** End-of-turn checks for the player who just placed: win, then lines, then empty hand. */
function settle(state: GameState, events: GameEvent[]): void {
  const me = state.turn;
  const own = (cell: Cell) => state.board[cell]?.owner === me;
  const ownKind = (cell: Cell, kind: Kind) => own(cell) && state.board[cell]?.kind === kind;
  const cells = state.board.map((_, cell) => cell);

  const lines = LINES.filter((line) => line.every(own));
  const catLine = lines.find((line) => line.every((cell) => ownKind(cell, 'cat')));
  const allCats = cells.filter((cell) => ownKind(cell, 'cat')).length === PIECES_PER_PLAYER;
  if (catLine || allCats) {
    state.phase = 'over';
    state.winner = me;
    state.winLine = catLine ? catLine.slice() : [];
    events.push({ type: 'won', player: me, cells: state.winLine.slice() });
    return;
  }

  let options = lines.map((line) => line.slice());
  if (options.length === 0 && state.hand[me].length === 0) {
    options = cells.filter((cell) => ownKind(cell, 'kitten')).map((cell) => [cell]);
  }
  if (options.length > 1) {
    state.phase = 'grow';
    state.growOptions = options;
  } else if (options.length === 1) {
    grow(state, options[0], events);
  } else {
    passTurn(state);
  }
}

/** Take `cells` off the board as cats, then pass the turn. */
function grow(state: GameState, cells: Cell[], events: GameEvent[]): void {
  const pieces = cells.map((cell): Piece => ({ ...state.board[cell]!, kind: 'cat' }));
  for (const cell of cells) state.board[cell] = null;
  state.hand[state.turn].push(...pieces);
  events.push({ type: 'grew', pieces, cells: cells.slice() });
  passTurn(state);
}

function passTurn(state: GameState): void {
  state.turn = state.turn === 0 ? 1 : 0;
  state.phase = 'place';
  state.growOptions = [];
}
