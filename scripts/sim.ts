/// <reference types="node" />
/**
 * Kucing Jeli balance simulation, on 3 worker threads: `node scripts/sim.ts [scale]`.
 * Scale 1 (the default) stays under a minute; 5 plays five times the games.
 */
import { isMainThread, parentPort, Worker, workerData } from 'node:worker_threads';
import { chooseMove, searchMove } from '../src/games/kucing/ai.ts';
import { applyMove, legalMoves, newGame } from '../src/games/kucing/engine.ts';
import type { GameState, Move, Player } from '../src/games/kucing/types.ts';

const WORKERS = 3;
const MOVE_CAP = 400;
const SCALE = Number(process.argv[2] ?? 1);

const bots: Record<string, (state: GameState) => Move> = {
  random: (state) => {
    const moves = legalMoves(state);
    return moves[Math.floor(Math.random() * moves.length)];
  },
  easy: (state) => chooseMove(state, 'easy'),
  normal: (state) => chooseMove(state, 'normal'),
  /** Hard's search with a tenth of its time: enough games for a rate, and closer to a phone's speed. */
  'hard/10': (state) => searchMove(state, Math.random, 20),
  hard: (state) => chooseMove(state, 'hard'),
};

/** [bot a, bot b, games]; a starts every other game. */
const matchups: [string, string, number][] = [
  ['hard', 'normal', 15],
  ['hard/10', 'hard/10', 60],
  ['hard/10', 'normal', 60],
  ['hard/10', 'easy', 60],
  ['normal', 'normal', 900],
  ['normal', 'easy', 900],
  ['easy', 'easy', 900],
  ['easy', 'random', 900],
  ['random', 'random', 900],
];

type Outcome = { matchup: number; aStarted: boolean; winner: Player | null; moves: number; slowest: number };

function play(matchup: number, aStarted: boolean): Outcome {
  const [a, b] = matchups[matchup];
  let state = newGame();
  let slowest = 0;
  while (state.phase !== 'over' && state.moveCount < MOVE_CAP) {
    const start = performance.now();
    const move = bots[(state.turn === 0) === aStarted ? a : b](state);
    slowest = Math.max(slowest, performance.now() - start);
    state = applyMove(state, move).state;
  }
  return { matchup, aStarted, winner: state.winner, moves: state.moveCount, slowest };
}

function report(outcomes: Outcome[]): void {
  const percent = (part: number, whole: number) => (whole ? `${((100 * part) / whole).toFixed(1)}%` : '-');
  console.table(
    matchups.map(([a, b], matchup) => {
      const games = outcomes.filter((o) => o.matchup === matchup);
      const decided = games.filter((o) => o.winner !== null);
      const lengths = games.map((o) => o.moves).sort((x, y) => x - y);
      return {
        matchup: `${a} v ${b}`,
        games: games.length,
        'a wins': a === b ? '-' : percent(decided.filter((o) => (o.winner === 0) === o.aStarted).length, decided.length),
        'starter wins': percent(decided.filter((o) => o.winner === 0).length, decided.length),
        'median moves': lengths[Math.floor(lengths.length / 2)],
        'p90 moves': lengths[Math.floor(lengths.length * 0.9)],
        '>200 moves': percent(games.filter((o) => o.moves > 200).length, games.length),
        [`no result in ${MOVE_CAP}`]: games.length - decided.length,
        'slowest ms': Math.round(Math.max(...games.map((o) => o.slowest))),
      };
    }),
  );
}

if (isMainThread) {
  const started = performance.now();
  const jobs = matchups.flatMap(([, , games], matchup) =>
    Array.from({ length: Math.round(games * SCALE) }, (_, i) => ({ matchup, aStarted: i % 2 === 0 })),
  );
  const outcomes: Outcome[] = [];
  for (let w = 0; w < WORKERS; w++) {
    const worker = new Worker(new URL(import.meta.url), { workerData: jobs.filter((_, i) => i % WORKERS === w) });
    worker.on('message', (outcome: Outcome) => outcomes.push(outcome));
  }
  process.on('exit', () => {
    report(outcomes);
    console.log(`${outcomes.length} games in ${((performance.now() - started) / 1000).toFixed(1)} s`);
  });
} else {
  for (const job of workerData as { matchup: number; aStarted: boolean }[]) {
    parentPort!.postMessage(play(job.matchup, job.aStarted));
  }
}
