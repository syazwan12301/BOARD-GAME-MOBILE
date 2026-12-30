/// <reference types="node" />
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { applyMove, legalMoves, newGame, previewPlace, SIZE } from './engine.ts';
import type { Cell, GameEvent, GameState, Kind, Piece, Player } from './types.ts';

/**
 * Six rows of six: o/O = player 0 kitten/cat, m/M = player 1, '.' = empty.
 * Pieces not drawn wait in hand; `handCats` says how many of those are cats.
 */
function setup(rows: string[], turn: Player = 0, handCats: [number, number] = [0, 0]): GameState {
  const state = newGame(turn);
  [...rows.join('')].forEach((char, cell) => {
    if (char === '.') return;
    const piece = state.hand[char.toLowerCase() === 'o' ? 0 : 1].shift()!;
    state.board[cell] = { ...piece, kind: char === char.toUpperCase() ? 'cat' : 'kitten' };
  });
  for (const player of [0, 1] as const) {
    state.hand[player] = state.hand[player].map((p, i) => (i < handCats[player] ? { ...p, kind: 'cat' } : p));
  }
  return state;
}

function draw(state: GameState): string[] {
  const chars = state.board.map((p) => {
    if (!p) return '.';
    const char = p.owner === 0 ? 'o' : 'm';
    return p.kind === 'cat' ? char.toUpperCase() : char;
  });
  return Array.from({ length: SIZE }, (_, r) => chars.slice(r * SIZE, (r + 1) * SIZE).join(''));
}

const put = (state: GameState, cell: Cell, kind: Kind = 'kitten') => applyMove(state, { type: 'place', cell, kind });
const types = (events: GameEvent[]) => events.map((e) => e.type);
const pieces = (state: GameState): Piece[] => [...state.board.filter((p) => p !== null), ...state.hand[0], ...state.hand[1]];
const catsInHand = (state: GameState, player: Player) => state.hand[player].filter((p) => p.kind === 'cat').length;

test('a new game has eight kittens each and an empty board', () => {
  const state = newGame();
  assert.equal(state.turn, 0);
  assert.equal(newGame(1).turn, 1);
  assert.equal(state.hand[1][3].id, 'p1-3');
  assert.deepEqual(state.hand.map((h) => h.length), [8, 8]);
  assert.equal(legalMoves(state).length, 36);
});

test('a splash pushes all eight neighbours directly away, whoever owns them', () => {
  const { state, events } = put(setup(['......', '......', '..omo.', '..m.m.', '..omo.', '......']), 21);
  assert.deepEqual(draw(state), ['......', '.o.m.o', '......', '.m.o.m', '......', '.o.m.o']);
  assert.equal(events[0].type, 'placed');
  assert.equal(types(events).filter((t) => t === 'pushed').length, 8);
});

test('a neighbour with something behind it stays put', () => {
  const { state, events } = put(setup(['......', '......', '......', '..mm..', '......', '......']), 19);
  assert.deepEqual(draw(state)[3], '.omm..');
  assert.equal(events.find((e) => e.type === 'blocked')?.reason, 'behind');
});

test('pushed pieces do not push others, and all pushes are judged at once', () => {
  // (3,2) moves to (3,1), next to (3,0) and (2,0), which must not react.
  const { state } = put(setup(['......', '......', 'm.....', 'm.m...', '......', '......']), 21);
  assert.deepEqual(draw(state).slice(2, 4), ['m.....', 'mm.o..']);
});

test('kittens cannot push cats; cats push both', () => {
  const push = (row: string, kind: Kind) => previewPlace(setup(['......', '......', row, '......', '......', '......'], 0, [1, 0]), 14, kind)[0];
  assert.equal(push('.m....', 'kitten').type, 'pushed');
  assert.equal(push('.m....', 'cat').type, 'pushed');
  assert.equal(push('.M....', 'cat').type, 'pushed');
  const blocked = push('.M....', 'kitten');
  assert.ok(blocked.type === 'blocked' && blocked.reason === 'weight');
});

test('a piece pushed off the edge returns to its owner as the kind it was', () => {
  const before = setup(['M.....', '......', '......', '......', '......', '......'], 0, [1, 0]);
  const { state, events } = put(before, 1, 'cat');
  assert.deepEqual(events[1], { type: 'fell', piece: before.board[0], from: 0, dr: 0, dc: -1 });
  assert.deepEqual(state.hand[1].at(-1), before.board[0]);
  assert.equal(state.hand[1].length, 8);
});

test('three in a line grow into cats in hand, keeping their ids', () => {
  const before = setup(['......', '......', 'oo....', '......', '......', '......']);
  const { state, events } = put(before, 14);
  assert.deepEqual(types(events), ['placed', 'blocked', 'grew']);
  assert.ok(state.board.every((p) => p === null));
  assert.equal(catsInHand(state, 0), 3);
  const grew = events[2];
  assert.ok(grew.type === 'grew');
  assert.deepEqual(grew.cells, [12, 13, 14]);
  assert.deepEqual(grew.pieces.map((p) => p.id), [before.board[12]!.id, before.board[13]!.id, 'p0-2']);
  assert.ok(grew.pieces.every((p) => p.kind === 'cat'));
  assert.equal(state.turn, 1);
  assert.equal(state.phase, 'place');
});

test('a mixed line of kittens and cats grows instead of winning', () => {
  const { state } = put(setup(['......', '......', 'OO....', '......', '......', '......']), 14);
  assert.equal(state.phase, 'place');
  assert.equal(catsInHand(state, 0), 3);
});

test('several lines: the player chooses one, then the turn passes', () => {
  const { state, events } = put(setup(['..o...', '..o...', 'oo....', '......', '......', '......']), 14);
  assert.deepEqual(state.growOptions, [[2, 8, 14], [12, 13, 14]]);
  assert.equal(state.phase, 'grow');
  assert.equal(state.turn, 0);
  assert.ok(!types(events).includes('grew'));
  assert.deepEqual(legalMoves(state), [{ type: 'grow', option: 0 }, { type: 'grow', option: 1 }]);
  assert.throws(() => put(state, 30));
  assert.throws(() => applyMove(state, { type: 'grow', option: 2 }));
  assert.deepEqual(previewPlace(state, 30, 'kitten'), []);

  const after = applyMove(state, { type: 'grow', option: 0 });
  assert.deepEqual(types(after.events), ['grew']);
  assert.deepEqual(draw(after.state), ['......', '......', 'oo....', '......', '......', '......']);
  assert.equal(after.state.turn, 1);
  assert.deepEqual(after.state.growOptions, []);
});

test('a line of four is two options', () => {
  // The m holds the far piece in place while the gap is filled.
  const four = put(setup(['......', '......', 'oo.om.', '......', '......', '......']), 14).state;
  assert.deepEqual(four.growOptions, [[12, 13, 14], [13, 14, 15]]);
  const after = applyMove(four, { type: 'grow', option: 1 }).state;
  assert.equal(draw(after)[2], 'o...m.');
});

test('an empty hand with no line picks up one kitten as a cat', () => {
  const rows = ['o.o.o.', '......', '......', 'o.o.o.', '......', 'o.....'];
  const { state, events } = put(setup(rows), 34);
  assert.deepEqual(types(events), ['placed']);
  assert.equal(state.phase, 'grow');
  assert.deepEqual(state.growOptions, [[0], [2], [4], [18], [20], [22], [30], [34]]);
  const after = applyMove(state, { type: 'grow', option: 2 }).state;
  assert.deepEqual(after.hand[0], [{ ...state.board[4]!, kind: 'cat' }]);
  assert.equal(after.board[4], null);
  assert.equal(after.turn, 1);
});

test('an empty hand with a single kitten picks it up automatically', () => {
  const rows = ['O.O.O.', '......', '......', 'O.O.O.', '......', 'O.....'];
  const { state, events } = put(setup(rows), 34);
  assert.deepEqual(types(events), ['placed', 'grew']);
  assert.equal(state.phase, 'place');
  assert.equal(catsInHand(state, 0), 1);
});

test('three cats in a line win at once', () => {
  const { state, events } = put(setup(['......', '......', 'OO....', '......', '......', '......'], 0, [1, 0]), 14, 'cat');
  assert.equal(state.phase, 'over');
  assert.equal(state.winner, 0);
  assert.deepEqual(state.winLine, [12, 13, 14]);
  assert.deepEqual(events.at(-1), { type: 'won', player: 0, cells: [12, 13, 14] });
  assert.deepEqual(legalMoves(state), []);
  assert.throws(() => put(state, 35));
});

test('a cat line wins even when another line could grow', () => {
  const { state } = put(setup(['..o...', '..o...', 'OO....', '......', '......', '......'], 0, [1, 0]), 14, 'cat');
  assert.equal(state.winner, 0);
});

test('eight cats on the board win without a line', () => {
  const rows = ['O.O.O.', '......', '......', 'O.O.O.', '......', 'O.....'];
  const { state, events } = put(setup(rows, 0, [1, 0]), 34, 'cat');
  assert.equal(state.winner, 0);
  assert.deepEqual(state.winLine, []);
  assert.deepEqual(types(events), ['placed', 'won']);
});

test("lining up the opponent does nothing until the end of the opponent's own turn", () => {
  // The splash at (3,2) knocks the cat at (4,2) down into the bottom row.
  const before = setup(['......', '......', '......', '......', '..M...', 'MM....'], 0, [1, 0]);
  const mine = put(before, 20, 'cat');
  assert.deepEqual(types(mine.events), ['placed', 'pushed']);
  assert.equal(draw(mine.state)[5], 'MMM...');
  assert.equal(mine.state.phase, 'place');
  assert.equal(mine.state.turn, 1);
  // Player 1 plays far away and their standing line now counts.
  assert.equal(put(mine.state, 9).state.winner, 1);
});

test('illegal placements throw and preview as nothing', () => {
  const state = setup(['m.....', '......', '......', '......', '......', '......']);
  for (const [cell, kind] of [[0, 'kitten'], [1, 'cat'], [-1, 'kitten'], [36, 'kitten'], [1.5, 'kitten']] as const) {
    assert.throws(() => put(state, cell, kind), /Illegal move/);
    assert.deepEqual(previewPlace(state, cell, kind), []);
  }
  assert.throws(() => applyMove(state, { type: 'grow', option: 0 }), /Illegal move/);
});

test('random games keep eight pieces each, never mutate, and preview truthfully', () => {
  let seed = 1;
  const rng = () => (seed = (seed * 48271) % 2147483647) / 2147483647;
  const ids = pieces(newGame()).map((p) => p.id).sort();
  let finished = 0;
  for (let game = 0; game < 300; game++) {
    let state = newGame(game % 2 === 0 ? 0 : 1);
    while (state.phase !== 'over' && state.moveCount < 500) {
      const moves = legalMoves(state);
      assert.ok(moves.length > 0);
      const move = moves[Math.floor(rng() * moves.length)];
      const snapshot = JSON.stringify(state);
      const { state: next, events } = applyMove(state, move);
      assert.equal(JSON.stringify(state), snapshot);
      if (move.type === 'place') {
        const splash = events.filter((e) => e.type === 'pushed' || e.type === 'fell' || e.type === 'blocked');
        assert.deepEqual(previewPlace(state, move.cell, move.kind), splash);
      }
      assert.deepEqual(pieces(next).map((p) => p.id).sort(), ids);
      assert.ok(pieces(next).every((p) => p.id.startsWith(`p${p.owner}-`)));
      assert.ok(next.hand.every((hand, owner) => hand.every((p) => p.owner === owner)));
      const order = ['placed', 'splash', 'grew', 'won'];
      const ranks = types(events).map((t) => Math.max(order.indexOf(t), t === 'placed' ? 0 : 1));
      assert.deepEqual(ranks, [...ranks].sort());
      state = next;
    }
    if (state.phase === 'over') finished++;
  }
  assert.ok(finished > 250, `${finished} finished`);
});
