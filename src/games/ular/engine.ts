import { landing, LAST } from './board.ts';
import type { Race, Seat } from './types';

export const newRace = (seats: Seat[], sixes = false): Race => ({
  seats, sixes, at: seats.map(() => 0), turn: 0, phase: 'order', order: { n: seats.map(() => null), left: seats.map((_, i) => i) }, last: null,
});

/** Play whatever the die shows for whoever's turn it is. */
export function roll(s: Race, n: number): Race {
  if (s.phase === 'over' || !Number.isInteger(n) || n < 1 || n > 6) return s;
  const who = s.turn;
  if (s.phase === 'order') {
    const got = s.order.n.map((v, i) => (i === who ? n : v)), { left } = s.order, last = { kind: 'order', who, n } as const;
    const next = left[left.indexOf(who) + 1];
    if (next !== undefined) return { ...s, order: { n: got, left }, turn: next, last };
    const top = Math.max(...left.map((i) => got[i]!)), tied = left.filter((i) => got[i] === top);
    if (tied.length === 1) return { ...s, order: { n: got, left: tied }, turn: tied[0], phase: 'play', last };
    return { ...s, order: { n: got.map((v, i) => (tied.includes(i) ? null : v)), left: tied }, turn: tied[0], last };
  }
  const from = s.at[who], over = from + n > LAST, to = over ? from : from + n, end = over ? from : landing(to);
  const won = end === LAST, again = s.sixes && n === 6 && !won;
  return {
    ...s, at: s.at.map((v, i) => (i === who ? end : v)), phase: won ? 'over' : 'play',
    turn: won || again ? who : (who + 1) % s.seats.length,
    last: { kind: over ? 'stay' : end > to ? 'ladder' : end < to ? 'snake' : 'walk', who, n, from, to, end, again },
  };
}
export const die = () => 1 + Math.floor(Math.random() * 6);
