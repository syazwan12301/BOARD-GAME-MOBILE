import type { Hill } from '../types';

/** Full-screen set pieces, laid over the table. Each calls `onDone` when it is over or when it is tapped away. */
export type IntroProps = { hill: Hill; name: (i: number) => string; onDone: () => void };
export type RoundProps = { hill: Hill; round: number; points: number[] | null; name: (i: number) => string; onDone: () => void };
export type DragonProps = { id: number; who: string; onDone: () => void };
export function Intro(_: IntroProps) { return null; }
/** Between rounds: the goal just scored, then the round that begins. */
export function RoundTurn(_: RoundProps) { return null; }
/** A large dragon arrives. Short: under a second and a half. */
export function DragonArrives(_: DragonProps) { return null; }
