export type Res = 0 | 1 | 2 | 3; // meat, gold, crystal, milk
export type Four = [number, number, number, number];
export type Size = 'small' | 'medium' | 'large' | 'hatchling';
export type Trait = 'shy' | 'fierce' | 'playful' | 'helpful';
/** When a dragon's ability works: as it is played, as the explorer walks onto it, at the end of each round, or at the end of the game. */
export type When = 'play' | 'walk' | 'round' | 'end';
export type Deck = 'dragon' | 'cave';

/** Something that can be counted on one player's hill. `here` and `cave` need to know which dragon is asking. */
export type Count =
  | { k: 'size'; v: Size } | { k: 'trait'; v: Trait } | { k: 'when'; v: When[] } | { k: 'row'; v: number }
  | { k: 'eggs' | 'cached' | 'tucked' | 'dragons' | 'caves' | 'columns' | 'goods' | 'bare' }
  | { k: 'eggsHere' | 'cachedHere' | 'tuckedHere' | 'eggsCave' | 'dragonsCave' | 'costCave' };

/** One thing a card, a path or a guild square does. `r` left out means any resource, chosen by the player. */
export type Fx =
  | { t: 'res'; n: number; r?: Res }
  | { t: 'coin'; n: number }
  | { t: 'card'; of: Deck; n: number; from?: 'show' | 'deck' }
  | { t: 'guild'; n: number }
  | { t: 'egg'; n: number; at?: 'here' | 'cave' }
  | { t: 'cache'; n: number; r?: Res; here?: boolean; free?: boolean }
  | { t: 'tuck'; n: number; here?: boolean; deck?: boolean }
  | { t: 'trade'; pay: Price; get: Fx[]; n: number } // up to n times
  | { t: 'per'; of: Count; max: number; get: Fx }
  | { t: 'all' | 'others'; fx: Fx }
  | { t: 'dig'; n: number; show?: boolean }
  | { t: 'lure'; free: 'all' | 'goods'; show?: boolean; top?: boolean }
  | { t: 'pair' } // draw two dragons, keep one, tuck the other here
  | { t: 'flip'; size: Size; get: Fx } // turn over the top dragon: tuck it here if it is that size
  | { t: 'hatch' }; // draw the top dragon and play it for nothing, if it fits
export type Price = { res?: number; coin?: number; egg?: number; dragon?: number; cave?: number; mix?: number };

export type Dragon = {
  id: number; name: string; coat: number; kind: number; size: Size; trait: Trait;
  homes: number[]; cost: Four; coin: number; egg: number; points: number; nests: number;
  when: When; fx: Fx[];
  end?: { each: number; of: Count; per?: number };
  /** Hatchlings: what they eat, what every bite gives, and what the third one adds. */
  food?: Res | 'card'; bite?: Fx[]; grown?: Fx[];
};
export type Cave = { id: number; look: number; fx: Fx[] };

/** One space on a hill. `cave` is null until it is dug; the first of each row is dug from the start (-1). */
export type Room = { cave: number | null; dragon: number | null; under: number[]; eggs: number; cache: Four; bites: number; fresh: boolean };
export type Seat = 'person' | 'bot';
export type Keeper = {
  seat: Seat; coins: number; res: Four; dragons: number[]; caves: number[];
  rooms: Room[][]; nest: number; // eggs in the two nests by the camp
  walks: [number, number, number]; guild: number; markers: number; passed: boolean;
  goals: number[]; // points from each round's goal so far
};
export type At = { c: number; i: number };
/** Work still to do, newest last. */
export type Task =
  | { t: 'fx'; who: number; fx: Fx; at?: At }
  | { t: 'pay'; who: number; price: Price }
  | { t: 'then'; who: number; fx: Fx[]; at?: At }
  | { t: 'more'; who: number; fx: Extract<Fx, { t: 'trade' }>; at?: At }
  | { t: 'place'; who: number; id: number; c: number; i?: number }
  | { t: 'excavate'; who: number; id: number; c: number }
  | { t: 'order'; who: number; first: Task[]; second: Task[] }
  | { t: 'walk'; who: number; c: number; step: number }
  | { t: 'marker'; who: number }
  | { t: 'keep'; who: number; ids: number[]; at: At }
  | { t: 'offer'; who: number; id: number }
  | { t: 'nightly'; who: number; left: At[] }
  | { t: 'spot'; who: number; r?: Res; card?: number } // a resource or card already in hand, looking for a dragon
  | { t: 'trim'; who: number }
  | { t: 'start'; who: number; drop: number; pick: number }
  | { t: 'turn' | 'close' | 'night' | 'score' | 'dawn'; who: number };
/** Every single decision in the game is one of these. */
export type Pick =
  | { k: 'dig' | 'lure'; id: number; c: number; i?: number; show?: boolean }
  | { k: 'walk'; c: number } | { k: 'pass' }
  | { k: 'res'; r: Res }
  | { k: 'room'; c: number; i: number } | { k: 'nest' }
  | { k: 'card'; of: Deck; id: number; from: 'hand' | 'show' }
  | { k: 'deck'; of: Deck }
  | { k: 'square'; row: number }
  | { k: 'first' | 'second' | 'yes' | 'skip' };
/** What just happened, for the line the cats say. */
export type News = { who: number; text: string };
export type Hill = {
  keepers: Keeper[]; stack: Task[]; seed: number;
  decks: Record<Deck, number[]>; show: Record<Deck, number[]>; heap: Record<Deck, number[]>;
  tile: number; squares: number[][]; // who sits on each guild row, oldest first
  goals: number[]; round: number; start: number; turn: number; over: boolean; news: News[];
};
