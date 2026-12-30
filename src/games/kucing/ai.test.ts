/// <reference types="node" />
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { chooseMove, searchMove, successors, toPos } from './ai.ts';
import { applyMove, legalMoves, newGame } from './engine.ts';
import type { GameState, Kind, Level, Move, Player } from './types.ts';

const LEVELS: Level[] = ['easy', 'normal', 'hard'];

function seeded(seed: number): () => number {
  return () => (seed = (seed * 48271) % 2147483647) / 2147483647;
}

/** Place cats (moved out of the hands) and leave `handCats` cats waiting per player. */
function setup(turn: Player, cats: [number[], number[]], handCats: [number, number]): GameState {
  const state = newGame(turn);
  for (const player of [0, 1] as const) {
    for (const cell of cats[player]) state.board[cell] = { ...state.hand[player].shift()!, kind: 'cat' };
    state.hand[player] = state.hand[player].map((p, i) => ({ ...p, kind: (i < handCats[player] ? 'cat' : 'kitten') as Kind }));
  }
  return state;
}

/** 'easy' picks for realistic positions, random moves for odd ones. */
function samplePositions(games: number, rng: () => number): GameState[] {
  const states: GameState[] = [];
  for (let game = 0; game < games; game++) {
    let state = newGame();
    while (state.phase !== 'over' && state.moveCount < 200) {
      states.push(state);
      const moves = legalMoves(state);
      const move = game % 2 ? moves[Math.floor(rng() * moves.length)] : chooseMove(state, 'easy', rng);
      state = applyMove(state, move).state;
    }
  }
  return states;
}

test('the fast rules agree with the engine', () => {
  for (const state of samplePositions(40, seeded(7))) {
    if (state.phase !== 'place') continue;
    const wins: Move[] = [];
    const expected: string[] = [];
    for (const move of legalMoves(state)) {
      const after = applyMove(state, move).state;
      if (after.phase === 'over') wins.push(move);
      const ends = after.phase === 'grow' ? legalMoves(after).map((m) => applyMove(after, m).state) : [after];
      for (const end of ends) expected.push(JSON.stringify(move) + toPos(end).join());
    }
    const actual = successors(toPos(state), state.turn);
    if (Array.isArray(actual)) {
      assert.equal(wins.length, 0);
      assert.deepEqual(actual.map((c) => JSON.stringify(c.move) + c.pos.join()).sort(), expected.sort());
    } else {
      assert.ok(wins.some((m) => JSON.stringify(m) === JSON.stringify(actual)));
    }
  }
});

test('every level plays legal moves, grow choices included', () => {
  const rng = seeded(11);
  const states = samplePositions(30, rng);
  const grow = states.filter((s) => s.phase === 'grow');
  assert.ok(grow.length > 5);
  const check = (state: GameState, move: Move) =>
    assert.ok(legalMoves(state).some((m) => JSON.stringify(m) === JSON.stringify(move)), JSON.stringify(move));
  for (const state of states) {
    check(state, chooseMove(state, 'easy', rng));
    check(state, chooseMove(state, 'normal', rng));
    check(state, searchMove(state, rng, 2));
  }
  for (const state of [states[0], ...grow.slice(0, 5)]) check(state, chooseMove(state, 'hard', rng));
});

test('choosing a move leaves the state alone', () => {
  const state = samplePositions(1, seeded(3))[8];
  const before = JSON.stringify(state);
  for (const level of LEVELS) chooseMove(state, level);
  assert.equal(JSON.stringify(state), before);
});

test('normal and hard take a win and block one', () => {
  const winning = setup(0, [[12, 13], []], [1, 0]);
  // Player 1 threatens (2,2) with the same pair.
  const threatened = setup(0, [[], [12, 13]], [2, 1]);
  for (const level of ['normal', 'hard'] as const) {
    assert.equal(applyMove(winning, chooseMove(winning, level)).state.winner, 0);
    const after = applyMove(threatened, chooseMove(threatened, level)).state;
    for (const reply of legalMoves(after)) assert.notEqual(applyMove(after, reply).state.winner, 1, level);
  }
});

test('hard stays inside its time box', () => {
  for (const state of samplePositions(2, seeded(5)).filter((_, i) => i % 8 === 0)) {
    const start = performance.now();
    chooseMove(state, 'hard');
    const took = performance.now() - start;
    // The search stops itself at 200 ms; the slack is for a busy test machine.
    assert.ok(took < 400, `${took} ms`);
  }
});

test('stronger levels win more', () => {
  const rng = seeded(21);
  let normalWins = 0;
  for (let game = 0; game < 40; game++) {
    let state = newGame();
    while (state.phase !== 'over') {
      const level = state.turn === game % 2 ? 'normal' : 'easy';
      state = applyMove(state, chooseMove(state, level, rng)).state;
    }
    if (state.winner === game % 2) normalWins++;
  }
  assert.ok(normalWins >= 28, `${normalWins} of 40`);
});

test('a finished game has no move to choose', () => {
  const state = setup(0, [[12, 13], []], [1, 0]);
  const over = applyMove(state, { type: 'place', cell: 14, kind: 'cat' }).state;
  for (const level of LEVELS) assert.throws(() => chooseMove(over, level));
});
