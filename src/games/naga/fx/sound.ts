import type { Moment } from './moments.ts';

/** Sound and touch for what just happened, timed to the hits on the hill. */
export function playMoments(_list: Moment[]): void {}
/** The cave's quiet background for a round (0 to 3), or null to fade it out. */
export function ambience(_round: number | null): void {}
