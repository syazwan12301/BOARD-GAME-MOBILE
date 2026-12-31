import type { Cave, Count, Dragon, Four, Fx, Res, Size, Trait, When } from './types.ts';

/** Every dragon is a colour and a body, so its name says what it looks like. */
export const coats: readonly { name: string; body: string; belly: string; trim: string }[] = [
  { name: 'Moss', body: '#5FAE4E', belly: '#E4F2B8', trim: '#2F7A3B' },
  { name: 'Dusk', body: '#4C6FD0', belly: '#CFE0FF', trim: '#2B3F93' },
  { name: 'Thistle', body: '#9A6CC4', belly: '#EBD9F7', trim: '#65408F' },
  { name: 'Ember', body: '#E2506B', belly: '#FFD5D3', trim: '#A32B4B' },
  { name: 'Honey', body: '#F0B429', belly: '#FFF0B8', trim: '#C27710' },
  { name: 'Frost', body: '#F3EBDC', belly: '#FFFFFF', trim: '#B79E7C' },
  { name: 'Umber', body: '#7A5138', belly: '#E3C8A4', trim: '#472C1F' },
  { name: 'Rust', body: '#A9552F', belly: '#F6CFA0', trim: '#6B2F1C' },
  { name: 'Blossom', body: '#F29DB4', belly: '#FFECEF', trim: '#CB5F85' },
  { name: 'Lichen', body: '#A8B545', belly: '#FBF3B4', trim: '#6A7423' },
  { name: 'Amber', body: '#EF8F3C', belly: '#FFE2A8', trim: '#B8571B' },
  { name: 'Lagoon', body: '#6CC7A4', belly: '#E3FAE6', trim: '#2F8A74' },
  { name: 'Plum', body: '#6C3557', belly: '#F6E7EE', trim: '#3E1A33' },
  { name: 'Reed', body: '#C4D93B', belly: '#F9FCCB', trim: '#7E9A1B' },
  { name: 'Coral', body: '#D8675C', belly: '#FFF3EC', trim: '#8E3A3A' },
  { name: 'Rain', body: '#7FA6B8', belly: '#E6F2F4', trim: '#48707F' },
];
export const kinds: readonly { name: string; size: Size }[] = [
  { name: 'Hillback', size: 'medium' }, { name: 'Serpent', size: 'large' }, { name: 'Cliffwing', size: 'large' }, { name: 'Puffdrake', size: 'small' },
  { name: 'Shellback', size: 'medium' }, { name: 'Ruffneck', size: 'medium' }, { name: 'Ramhorn', size: 'large' }, { name: 'Finling', size: 'small' },
  { name: 'Leafling', size: 'small' }, { name: 'Thornback', size: 'medium' },
  { name: 'Peeper', size: 'hatchling' }, { name: 'Wiggler', size: 'hatchling' },
];
export const TRAITS: readonly Trait[] = ['shy', 'fierce', 'playful', 'helpful'];

/** Small whole-number randomness, always the same for the same seed. */
export function mulberry(seed: number) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
export function shuffled<T>(list: readonly T[], r: () => number): T[] {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}

const res = (n: number, r?: Res): Fx => ({ t: 'res', n, r }), coin = (n = 1): Fx => ({ t: 'coin', n }), guild = (n = 1): Fx => ({ t: 'guild', n });
const dragon = (n = 1, from?: 'show' | 'deck'): Fx => ({ t: 'card', of: 'dragon', n, from }), cave = (n = 1, from?: 'show' | 'deck'): Fx => ({ t: 'card', of: 'cave', n, from });
const egg = (n = 1, at?: 'here' | 'cave'): Fx => ({ t: 'egg', n, at });
const cache = (n: number, r?: Res): Fx => ({ t: 'cache', n, r, here: true }), stash = (n: number, r?: Res): Fx => ({ t: 'cache', n, r, here: true, free: true });
const tuck = (n = 1): Fx => ({ t: 'tuck', n, here: true }), slip = (n = 1): Fx => ({ t: 'tuck', n, here: true, deck: true });
const trade = (pay: Extract<Fx, { t: 'trade' }>['pay'], get: Fx[], n = 1): Fx => ({ t: 'trade', pay, get, n });
const per = (of: Count, get: Fx, max: number): Fx => ({ t: 'per', of, get, max });
const all = (fx: Fx): Fx => ({ t: 'all', fx }), others = (fx: Fx): Fx => ({ t: 'others', fx });

/** An ability and roughly how many points it is worth, which is taken off the dragon's printed points. `egg`: it needs nests of its own. */
type Gift = { when: When; fx?: Fx[]; end?: Dragon['end']; worth: number; nests?: number };
const gifts: Gift[] = [
  // As it is played
  { when: 'play', fx: [res(3)], worth: 2 }, { when: 'play', fx: [egg(3)], worth: 2.5 }, { when: 'play', fx: [dragon(3, 'deck')], worth: 2 },
  { when: 'play', fx: [coin(2)], worth: 2.5 }, { when: 'play', fx: [guild(2)], worth: 2.5 }, { when: 'play', fx: [cave(2), res(1)], worth: 2 },
  { when: 'play', fx: [{ t: 'dig', n: 1 }], worth: 2.5 }, { when: 'play', fx: [egg(2, 'here'), dragon()], worth: 2, nests: 2 },
  { when: 'play', fx: [slip(3)], worth: 3 }, { when: 'play', fx: [stash(3)], worth: 3 }, { when: 'play', fx: [all(res(2))], worth: 0.5 },
  { when: 'play', fx: [egg(2), others(egg(1))], worth: 1 }, { when: 'play', fx: [per({ k: 'dragonsCave' }, egg(1), 4)], worth: 2 },
  { when: 'play', fx: [per({ k: 'trait', v: 'playful' }, res(1), 4)], worth: 1.5 }, { when: 'play', fx: [trade({ mix: 2 }, [coin()], 2)], worth: 1.5 },
  { when: 'play', fx: [coin(1), others(dragon(1, 'deck'))], worth: 0.5 }, { when: 'play', fx: [cave(1, 'show'), dragon(1, 'show'), guild()], worth: 2.5 },
  // As the explorer walks onto it
  { when: 'walk', fx: [res(1, 0)], worth: 2.5 }, { when: 'walk', fx: [res(1, 1)], worth: 2.5 }, { when: 'walk', fx: [res(1, 2)], worth: 2.5 }, { when: 'walk', fx: [res(1, 3)], worth: 2.5 },
  { when: 'walk', fx: [egg(1)], worth: 3.5 }, { when: 'walk', fx: [egg(1, 'here')], worth: 2.5, nests: 3 }, { when: 'walk', fx: [dragon()], worth: 2.5 }, { when: 'walk', fx: [cave()], worth: 2 },
  { when: 'walk', fx: [guild()], worth: 3.5 }, { when: 'walk', fx: [cache(1)], worth: 1.5 }, { when: 'walk', fx: [tuck()], worth: 1.5 }, { when: 'walk', fx: [slip()], worth: 3.5 },
  { when: 'walk', fx: [stash(1, 3)], worth: 3.5 }, { when: 'walk', fx: [trade({ dragon: 1 }, [egg(2)])], worth: 2.5 }, { when: 'walk', fx: [trade({ egg: 1 }, [res(2), dragon()])], worth: 2 },
  { when: 'walk', fx: [trade({ res: 1 }, [slip(1), dragon(1, 'deck')])], worth: 3 }, { when: 'walk', fx: [trade({ mix: 1 }, [guild()])], worth: 2 },
  { when: 'walk', fx: [{ t: 'flip', size: 'medium', get: res(1, 0) }], worth: 2.5 }, { when: 'walk', fx: [{ t: 'flip', size: 'small', get: res(1, 2) }], worth: 2.5 },
  { when: 'walk', fx: [all(dragon(1, 'deck'))], worth: 1 }, { when: 'walk', fx: [trade({ res: 1 }, [egg(1)], 2)], worth: 2.5 }, { when: 'walk', fx: [res(1), others(res(1, 3))], worth: 1.5 },
  // At the end of every round
  { when: 'round', fx: [egg(1)], worth: 2.5 }, { when: 'round', fx: [coin()], worth: 3 }, { when: 'round', fx: [{ t: 'pair' }], worth: 3.5 }, { when: 'round', fx: [stash(1), res(1)], worth: 3.5 },
  { when: 'round', fx: [trade({ dragon: 1 }, [slip(2)])], worth: 2.5 }, { when: 'round', fx: [per({ k: 'trait', v: 'shy' }, egg(1), 3)], worth: 2.5 }, { when: 'round', fx: [guild(), others(res(1))], worth: 2 },
  { when: 'round', fx: [trade({ coin: 1 }, [res(2), egg(1)])], worth: 1.5 },
  // At the end of the game
  { when: 'end', end: { each: 1, of: { k: 'eggsCave' } }, worth: 3, nests: 1 }, { when: 'end', end: { each: 1, of: { k: 'size', v: 'medium' } }, worth: 3 }, { when: 'end', end: { each: 2, of: { k: 'size', v: 'hatchling' } }, worth: 2 },
  { when: 'end', end: { each: 1, of: { k: 'trait', v: 'fierce' } }, worth: 2.5 }, { when: 'end', end: { each: 1, of: { k: 'cached' }, per: 2 }, worth: 2 },
];

const HOMES = [[0], [1], [2], [0, 1], [1, 2], [0, 2], [0], [1], [2], [0, 1, 2]];
const size = { small: 1.4, medium: 2.4, large: 3.5, hatchling: 0 };

function adults(): Dragon[] {
  const r = mulberry(1801), out: Dragon[] = [];
  const looks = shuffled(Array.from({ length: 160 }, (_, i) => i), r).slice(0, 153).sort((a, b) => a - b);
  const deal = shuffled(looks.map((_, i) => i % gifts.length), r), trait = shuffled(looks.map((_, i) => i % 4), r);
  looks.forEach((look, id) => {
    const kind = look % 10, coat = Math.floor(look / 10), g = gifts[deal[id]], big = kinds[kind].size, homes = HOMES[Math.floor(r() * HOMES.length)];
    const cost: Four = [0, 0, 0, 0], many = Math.max(1, Math.round(size[big] + (r() - 0.5) * 1.6));
    // Mostly what its own cave is known for: meat in the ruby cave, gold in the honey cave, crystal in the violet one.
    for (let n = 0; n < many; n++) cost[r() < 0.62 ? homes[Math.floor(r() * homes.length)] : r() < 0.88 ? Math.floor(r() * 3) : 3]++;
    const extra = r(), coins = extra < 0.1 ? 1 : 0, eggs = extra > 0.92 ? 1 : 0;
    const nests = Math.max(g.nests ?? 0, big === 'small' ? Math.floor(r() * 3) : 1 + Math.floor(r() * 3));
    const points = many * 1.55 + (coins + eggs) * 1.5 + 2.1 - homes.length * 0.45 - nests * 0.4 - g.worth;
    out.push({ id, name: `${coats[coat].name} ${kinds[kind].name}`, coat, kind, size: big, trait: TRAITS[trait[id]], homes, cost, coin: coins, egg: eggs, points: Math.max(0, Math.min(9, Math.round(points))), nests, when: g.when, fx: g.fx ?? [], end: g.end });
  });
  return out;
}
const bites: Fx[][] = [[res(1, 1)], [res(1, 2)], [egg(1)], [dragon(1, 'deck')], [cave()], [guild()], [res(1)], [trade({ res: 1 }, [egg(1)])]];
const grown: Fx[][] = [[egg(2)], [dragon(2)], [guild(2)], [coin(2)], [slip(2)]];
function babies(): Dragon[] {
  const r = mulberry(77), looks = shuffled(Array.from({ length: 32 }, (_, i) => i), r).slice(0, 30);
  return looks.map((look, i) => {
    const kind = 10 + (look % 2), coat = look >> 1, bite = bites[i % 8], milk = 1 + (i % 3), food = ([0, 3, 'card'] as const)[Math.floor(i / 2) % 3];
    const homes = i % 10 === 4 ? [1] : i % 10 === 9 ? [0] : i % 10 === 7 ? [1, 2] : [2];
    const worth = ('t' in bite[0] && (bite[0].t === 'egg' || bite[0].t === 'guild') ? 1 : 0);
    return { id: 153 + i, name: `${coats[coat].name} ${kinds[kind].name}`, coat, kind, size: 'hatchling', trait: TRAITS[(i * 3 + Math.floor(i / 4)) % 4], homes, cost: [0, 0, 0, milk], coin: 0, egg: 1, points: Math.max(1, milk + 1 - worth), nests: i % 4 === 0 ? 1 : 0, when: 'walk', fx: [], food, bite, grown: grown[(i * 2 + Math.floor(i / 5)) % 5] } satisfies Dragon;
  });
}
/** 183 dragons, 30 of them hatchlings. */
export const dragons: readonly Dragon[] = [...adults(), ...babies()];

const finds: Fx[][] = [
  [res(2)], [res(1, 0), res(1, 1)], [res(1, 1), res(1, 2)], [res(1, 0), res(1, 2)], [res(3, 3)], [egg(2)], [egg(1), res(1)], [egg(1), dragon()],
  [dragon(2)], [dragon(1), res(1)], [dragon(1, 'show'), dragon(1, 'deck')], [cave(2)], [cave(1), res(1)], [guild(), res(1)], [guild(2)], [guild(), egg(1)], [coin(1)], [coin(1), others(res(1))],
  [{ t: 'cache', n: 2, r: 3, free: true }], [{ t: 'tuck', n: 2, deck: true }], [{ t: 'tuck', n: 2 }, dragon(1)], [all(res(2)), egg(1)], [all(dragon()), dragon()], [trade({ egg: 1 }, [{ t: 'dig', n: 1 }])], [trade({ res: 1 }, [egg(1)], 3)],
];
/** 75 cave cards. Their colours are only for looks. */
export const caves: readonly Cave[] = Array.from({ length: 75 }, (_, id) => ({ id, look: (id * 7) % 5, fx: finds[id % finds.length] }));

/** What the first and third stops on each path give, and the far end of it. */
export const paths: readonly { name: string; short: string; color: string; gain: Fx; end: Fx }[] = [
  { name: 'Ruby cave', short: 'Ruby', color: '#D9465F', gain: res(1), end: { t: 'cache', n: 2 } },
  { name: 'Honey cave', short: 'Honey', color: '#EFA32B', gain: dragon(), end: { t: 'tuck', n: 2 } },
  { name: 'Violet cave', short: 'Violet', color: '#8A63C9', gain: cave(), end: trade({ cave: 1 }, [egg(2)], 2) },
];
/** The last space of every cave: three things for a coin. */
export const barter: Fx = trade({ mix: 3 }, [coin()]);
/** The guild path, clockwise from the start. Null is a brown space, where a marker goes on the guild tile. */
export const guildPath: readonly (Fx | null)[] = [null, egg(), res(1, 0), dragon(), cave(), res(1, 2), null, egg(), res(1, 1), dragon(), coin(), res(1, 3)];

/** Four guilds. Each has four rows of squares, then 6, 3 and as many 1s as you like. */
export type Square = { fx?: Fx[]; end?: NonNullable<Dragon['end']>; seats: number };
export const guilds: readonly { name: string; soft: string; dark: string; rows: Square[] }[] = [
  { name: 'Guild of Tides', soft: '#CFE5F5', dark: '#2F6C93', rows: [
    { fx: [{ t: 'dig', n: 1 }], seats: 2 }, { fx: [trade({ res: 2 }, [{ t: 'lure', free: 'all' }])], seats: 2 }, { fx: [coin(), egg(2)], seats: 3 }, { end: { each: 3, of: { k: 'columns' } }, seats: 2 }] },
  { name: 'Guild of Peaks', soft: '#F3E3A9', dark: '#8A6A1E', rows: [
    { fx: [trade({ coin: 1 }, [{ t: 'dig', n: 2 }])], seats: 2 }, { fx: [trade({ cave: 1 }, [{ t: 'lure', free: 'all', top: true }])], seats: 3 }, { fx: [coin(), cave(2)], seats: 2 }, { end: { each: 1, of: { k: 'caves' } }, seats: 2 }] },
  { name: 'Guild of Meadows', soft: '#FBD9CF', dark: '#A8503C', rows: [
    { fx: [trade({ egg: 1 }, [{ t: 'hatch' }])], seats: 3 }, { fx: [{ t: 'lure', free: 'goods', show: true }], seats: 2 }, { fx: [coin(), dragon(2)], seats: 2 }, { end: { each: 1, of: { k: 'eggs' }, per: 2 }, seats: 2 }] },
  { name: 'Guild of Leaves', soft: '#CDE9D3', dark: '#2C7353', rows: [
    { fx: [trade({ res: 1 }, [{ t: 'dig', n: 1, show: true }])], seats: 2 }, { fx: [trade({ dragon: 1 }, [{ t: 'lure', free: 'all' }])], seats: 2 }, { fx: [coin(), res(2)], seats: 2 }, { end: { each: 1, of: { k: 'costCave' } }, seats: 3 }] },
];
export const GUILD_POINTS = [6, 3, 1] as const;

/** Twenty round goals. Two share a tile, front and back, so they never meet in one game. */
export const goals: readonly { of: Count; name: string }[] = [
  { of: { k: 'size', v: 'small' }, name: 'Small dragons' }, { of: { k: 'size', v: 'medium' }, name: 'Medium dragons' },
  { of: { k: 'size', v: 'large' }, name: 'Large dragons' }, { of: { k: 'size', v: 'hatchling' }, name: 'Hatchlings' },
  { of: { k: 'trait', v: 'shy' }, name: 'Shy dragons' }, { of: { k: 'trait', v: 'fierce' }, name: 'Aggressive dragons' },
  { of: { k: 'trait', v: 'playful' }, name: 'Playful dragons' }, { of: { k: 'trait', v: 'helpful' }, name: 'Helpful dragons' },
  { of: { k: 'row', v: 0 }, name: 'Dragons and cards in your ruby cave' }, { of: { k: 'eggs' }, name: 'Eggs on your hill' },
  { of: { k: 'row', v: 1 }, name: 'Dragons and cards in your honey cave' }, { of: { k: 'cached' }, name: 'Cached resources' },
  { of: { k: 'row', v: 2 }, name: 'Dragons and cards in your violet cave' }, { of: { k: 'tucked' }, name: 'Tucked cards' },
  { of: { k: 'when', v: ['play', 'round'] }, name: 'Dragons that act when played or every round' }, { of: { k: 'when', v: ['walk'] }, name: 'Dragons that act when explored' },
  { of: { k: 'dragons' }, name: 'Dragons on your hill' }, { of: { k: 'caves' }, name: 'Cave cards on your hill' },
  { of: { k: 'columns' }, name: 'Columns full of dragons' }, { of: { k: 'bare' }, name: 'Dragons with no egg' },
];
/** Points for first, second, third and everyone else, round by round. */
export const GOAL_POINTS = [[4, 1, 0, 0], [5, 2, 1, 0], [6, 3, 2, 0], [7, 4, 3, 0]] as const;
