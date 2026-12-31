export type Tint = 0 | 1 | 2; // pandan, telang, emas
export type Dir = 0 | 1 | 2 | 3; // +x, +z, -x, -z
export type Goods = { block: number; bridge: number; tall: number };
/** A bridge starts at x,z and reaches 3 cells along `d`; its feet and its top are all on level `y`. */
export type Piece = { k: 'block' | 'tall' | 'bridge' | 'flower'; x: number; z: number; y: number; d?: Dir; c: number; by: number };
export type Spot = { x: number; z: number; y: number };
/** One staircase: where it leaves the tray, then each bridge's direction and level. */
export type Path = { x: number; z: number; save?: boolean; steps: { d: Dir; y: number }[] };
/** `any` is the builder's choice of a block or a bridge. */
export type Gift = Goods & { any: number };
export type Card = { id: number; tint: Tint | null; cost: number; points: number; once: Gift; each: Gift };
export type Seat = 'person' | 'bot';
export type Builder = { seat: Seat; hand: Goods; slots: Card[][]; feasts: number };
export type Phase = 'build' | 'shop' | 'collect' | 'lotong' | 'over';
export type Built = { credits: number; tint: Tint; feast: boolean; ends: Spot[]; bridges: number; record: boolean };
export type Tower = {
  pieces: Piece[]; players: Builder[]; piles: Card[][]; supply: Goods;
  turn: number; round: number; phase: Phase;
  built: Built | null; gift: Gift; // what this turn's deliveries add up to
  lotong: Spot | null; lotongBy: number;
  guests: boolean; // the two optional visitors
  butterfly: Spot | null; butterflyBy: number; frog: Spot | null; frogBy: number;
  map: number; // which of the four grounds
  invited: boolean; // the frog lent a tall block this turn and wants a seat at the end of it
  ending: boolean;
};
