import { barter, caves, dragons, GOAL_POINTS, goals, GUILD_POINTS, guildPath, guilds, mulberry, paths, shuffled } from './cards.ts';
import type { At, Count, Deck, Dragon, Four, Fx, Hill, Keeper, Pick, Price, Res, Room, Seat, Task } from './types.ts';

export const COLUMNS = 4, LIMIT = 9, ROUNDS = 4;
export const RES = [0, 1, 2, 3] as const;
const sum = (a: readonly number[]) => a.reduce((x, y) => x + y, 0);
const DECKS: Deck[] = ['dragon', 'cave'];

const room = (cave: number | null): Room => ({ cave, dragon: null, under: [], eggs: 0, cache: [0, 0, 0, 0], bites: 0, fresh: false });

export function newHill(seats: Seat[], seed = Math.floor(Math.random() * 2 ** 31)): Hill {
  const r = mulberry(seed), decks = { dragon: shuffled(dragons.map((d) => d.id), r), cave: shuffled(caves.map((c) => c.id), r) };
  const show = { dragon: decks.dragon.splice(-3), cave: decks.cave.splice(-3) };
  const keepers = seats.map((seat): Keeper => ({
    seat, coins: 6, res: [0, 0, 0, 0], dragons: decks.dragon.splice(-3), caves: decks.cave.splice(-3),
    rooms: [0, 1, 2].map(() => Array.from({ length: COLUMNS }, (_, i) => room(i ? null : -1))),
    nest: 1, walks: [0, 0, 0], guild: 0, markers: 4, passed: false, goals: [],
  }));
  const start = Math.floor(r() * seats.length);
  const s: Hill = {
    keepers, decks, show, heap: { dragon: [], cave: [] }, seed: Math.floor(r() * 2 ** 31),
    tile: Math.floor(r() * guilds.length), squares: Array.from({ length: 7 }, () => []),
    // Four of the ten tiles, each with either side up.
    goals: shuffled(Array.from({ length: 10 }, (_, i) => i), r).slice(0, ROUNDS).map((t) => t * 2 + (r() < 0.5 ? 0 : 1)),
    round: 0, start, turn: start, over: false, news: [], stack: [],
  };
  s.stack = [{ t: 'turn', who: start }, ...order(s, start).reverse().map((who): Task => ({ t: 'start', who, drop: 2, pick: 3 }))];
  return s;
}

/** Everyone once, clockwise from `from`. */
export const order = (s: Hill, from: number) => s.keepers.map((_, i) => (from + i) % s.keepers.length);
export const dragonAt = (r: Room): Dragon | null => (r.dragon === null ? null : dragons[r.dragon]);
export const rooms = (k: Keeper) => k.rooms.flatMap((row, c) => row.map((r, i) => ({ r, c, i })));
export const filled = (k: Keeper, c: number) => k.rooms[c].filter((r) => r.dragon !== null).length;
export const dug = (k: Keeper, c: number) => k.rooms[c].filter((r) => r.cave !== null).length;
export const eggsOf = (k: Keeper) => k.nest + sum(rooms(k).map(({ r }) => r.eggs));
const nestsAt = (r: Room) => (r.dragon === null ? 0 : dragons[r.dragon].nests);
/** Eggs to dig the second, third and fourth space. */
export const digEggs = (i: number) => Math.max(0, i - 1);
export const squaresFor = (s: Hill, row: number) => guilds[s.tile].rows[row].seats - (s.keepers.length < 4 ? 1 : 0);

export function count(k: Keeper, of: Count, at?: At): number {
  const all = rooms(k).flatMap(({ r }) => (r.dragon === null ? [] : [{ r, d: dragons[r.dragon] }]));
  const here = at && k.rooms[at.c][at.i], row = at ? k.rooms[at.c] : [];
  switch (of.k) {
    case 'size': return all.filter(({ d }) => d.size === of.v).length;
    case 'trait': return all.filter(({ d }) => d.trait === of.v).length;
    case 'when': return all.filter(({ d }) => of.v.includes(d.when)).length;
    case 'row': return k.rooms[of.v].filter((r) => (r.cave ?? -1) >= 0).length + filled(k, of.v);
    case 'eggs': return eggsOf(k);
    case 'cached': return sum(all.map(({ r }) => sum(r.cache)));
    case 'tucked': return sum(all.map(({ r }) => r.under.length));
    case 'dragons': return all.length;
    case 'caves': return rooms(k).filter(({ r }) => (r.cave ?? -1) >= 0).length;
    case 'columns': return [0, 1, 2, 3].filter((i) => k.rooms.every((r) => r[i].dragon !== null)).length;
    case 'goods': return sum(k.res);
    case 'bare': return all.filter(({ r }) => !r.eggs).length;
    case 'eggsHere': return here?.eggs ?? 0;
    case 'cachedHere': return sum(here?.cache ?? []);
    case 'tuckedHere': return here?.under.length ?? 0;
    case 'eggsCave': return sum(row.map((r) => r.eggs));
    case 'dragonsCave': return row.filter((r) => r.dragon !== null).length;
    case 'costCave': return at ? sum(row.map((r) => sum(dragonAt(r)?.cost ?? []))) : Math.max(...[0, 1, 2].map((c) => count(k, of, { c, i: 0 })));
  }
}

/** What to give up, two for one, so that `cost` can be paid. Null when even that is not enough. Takes from the biggest pile. */
export function swaps(res: Four, cost: readonly number[]): { give: Four; get: Four } | null {
  const get = cost.map((c, r) => Math.max(0, c - res[r])) as Four, spare = res.map((h, r) => Math.max(0, h - cost[r]));
  const give: Four = [0, 0, 0, 0];
  for (let n = sum(get) * 2; n > 0; n--) {
    const r = spare.indexOf(Math.max(...spare));
    if (spare[r] <= 0) return null;
    spare[r]--; give[r]++;
  }
  return { give, get };
}
/** What two others to give up when a hatchling's food is missing. Null when there is no need, or not enough. */
export const forFood = (k: Keeper, f: Fx): { give: Four; get: Four } | null => (f.t !== 'cache' || f.free || f.r === undefined || k.res[f.r] ? null : swaps(k.res, RES.map((r) => (r === f.r ? 1 : 0))));
/** Two of anything for one of another kind, whenever you like. */
export function exchange(s: Hill, who: number, a: Res, b: Res, to: Res): Hill {
  const n = clone(s), res = n.keepers[who].res;
  res[a]--; res[b]--; res[to]++;
  return res.some((v) => v < 0) || a === to || b === to ? s : n;
}

const canPay = (k: Keeper, p: Price) =>
  sum(k.res) >= (p.res ?? 0) && k.coins >= (p.coin ?? 0) && eggsOf(k) >= (p.egg ?? 0) && k.dragons.length >= (p.dragon ?? 0) && k.caves.length >= (p.cave ?? 0)
  && sum(k.res) + k.dragons.length + k.caves.length >= (p.mix ?? 0);
/** Where a dragon may go: the next dug space of each cave it likes. */
const fits = (k: Keeper, id: number) => dragons[id].homes.filter((c) => filled(k, c) < dug(k, c));
const mayDig = (k: Keeper) => [0, 1, 2].filter((c) => dug(k, c) < COLUMNS);
const affords = (k: Keeper, d: Dragon, free?: 'goods') => k.coins >= d.coin + (free ? 0 : 1) && eggsOf(k) >= d.egg && (!!free || !!swaps(k.res, d.cost));

/** Everything the player at the top of the stack may choose now. */
export function legal(s: Hill): Pick[] {
  const task = s.stack.at(-1);
  if (!task || s.over) return [];
  const k = s.keepers[task.who], skip: Pick = { k: 'skip' };
  const hand = (of: Deck): Pick[] => (of === 'dragon' ? k.dragons : k.caves).map((id) => ({ k: 'card', of, id, from: 'hand' }));
  const goods = (): Pick[] => RES.filter((r) => k.res[r] > 0).map((r) => ({ k: 'res', r }));
  const homes = (ok: (r: Room) => boolean): Pick[] => rooms(k).filter(({ r }) => r.dragon !== null && ok(r)).map(({ c, i }) => ({ k: 'room', c, i }));
  const nests = (c?: number): Pick[] => [...rooms(k).filter((o) => (c === undefined || o.c === c) && o.r.eggs < nestsAt(o.r)).map((o): Pick => ({ k: 'room', c: o.c, i: o.i })), ...(c === undefined && k.nest < 2 ? [{ k: 'nest' } as const] : [])];

  switch (task.t) {
    case 'turn': {
      const out: Pick[] = [];
      if (k.coins > 0) {
        for (const c of mayDig(k)) if (eggsOf(k) >= digEggs(dug(k, c))) for (const id of k.caves) out.push({ k: 'dig', id, c });
        for (const id of k.dragons) if (affords(k, dragons[id])) for (const c of fits(k, id)) out.push({ k: 'lure', id, c });
        for (const c of [0, 1, 2]) if (k.walks[c] < 3 && eggsOf(k) >= k.walks[c]) out.push({ k: 'walk', c });
      }
      return [...out, { k: 'pass' }];
    }
    case 'start': return task.drop ? [...hand('dragon'), ...hand('cave')] : RES.map((r) => ({ k: 'res', r }));
    case 'trim': return [...(k.dragons.length + k.caves.length > LIMIT ? [...hand('dragon'), ...hand('cave')] : []), ...(sum(k.res) > LIMIT ? goods() : [])];
    case 'pay': {
      const p = task.price;
      if (p.egg) return [...homes((r) => r.eggs > 0), ...(k.nest ? [{ k: 'nest' } as const] : [])];
      if (p.res) return goods();
      if (p.dragon) return hand('dragon');
      if (p.cave) return hand('cave');
      return [...goods(), ...hand('dragon'), ...hand('cave')];
    }
    case 'order': return [{ k: 'first' }, { k: 'second' }];
    case 'marker': return [0, 1, 2, 3, 4, 5, 6].filter((row) => (row < 4 ? s.squares[row].length < squaresFor(s, row) : row === 6 || !s.squares[row].length)).map((row) => ({ k: 'square', row }));
    case 'keep': return task.ids.map((id) => ({ k: 'card', of: 'dragon', id, from: 'show' }));
    case 'offer': return [...fits(k, task.id).map((c): Pick => ({ k: 'lure', id: task.id, c })), skip];
    case 'nightly': return [...task.left.map((a): Pick => ({ k: 'room', ...a })), { k: 'yes' }]; // yes: from left to right
    case 'spot': return homes(() => true);
    case 'more': return [{ k: 'yes' }, skip];
    case 'fx': {
      const f = task.fx;
      switch (f.t) {
        case 'res': return RES.map((r) => ({ k: 'res', r }));
        case 'card': return [...(f.from === 'deck' ? [] : s.show[f.of].map((id): Pick => ({ k: 'card', of: f.of, id, from: 'show' }))), ...(f.from === 'show' || !(s.decks[f.of].length + s.heap[f.of].length) ? [] : [{ k: 'deck', of: f.of } as const]), skip];
        case 'egg': return [...(f.at === 'here' && task.at ? nests(task.at.c).filter((p) => p.k === 'room' && p.i === task.at!.i) : nests(f.at === 'cave' ? task.at?.c : undefined)), skip];
        case 'cache': {
          // First what, then where, when there is a choice of either.
          const kinds = RES.filter((r) => (f.r === undefined || r === f.r) && (f.free || k.res[r] > 0 || !!forFood(k, f)));
          return kinds.length ? [...kinds.map((r): Pick => ({ k: 'res', r })), skip] : [skip];
        }
        case 'tuck': return f.deck ? [...homes(() => true), skip] : [...hand('dragon'), skip];
        case 'dig': return [...mayDig(k).flatMap((c) => [...k.caves.map((id): Pick => ({ k: 'dig', id, c })), ...(f.show ? s.show.cave.map((id): Pick => ({ k: 'dig', id, c, show: true })) : [])]), skip];
        case 'lure': {
          const from = [...k.dragons.map((id) => ({ id, show: undefined as true | undefined })), ...(f.show ? s.show.dragon.map((id) => ({ id, show: true as const })) : [])];
          return [...from.flatMap(({ id, show }) => {
            if (f.free === 'goods' && !affords(k, dragons[id], 'goods')) return [];
            if (f.top) return dragons[id].homes.flatMap((c) => k.rooms[c].flatMap((r, i): Pick[] => (r.dragon === null ? [] : [{ k: 'lure', id, c, i }])));
            return fits(k, id).map((c): Pick => ({ k: 'lure', id, c, show }));
          }), skip];
        }
        default: return [skip];
      }
    }
    default: return [];
  }
}

export function clone(s: Hill): Hill {
  return {
    ...s, stack: [...s.stack], news: [...s.news], squares: s.squares.map((q) => [...q]),
    decks: { dragon: [...s.decks.dragon], cave: [...s.decks.cave] }, show: { dragon: [...s.show.dragon], cave: [...s.show.cave] }, heap: { dragon: [...s.heap.dragon], cave: [...s.heap.cave] },
    keepers: s.keepers.map((k) => ({
      ...k, res: [...k.res] as Four, dragons: [...k.dragons], caves: [...k.caves], walks: [...k.walks] as Keeper['walks'], goals: [...k.goals],
      rooms: k.rooms.map((row) => row.map((r) => ({ ...r, under: [...r.under], cache: [...r.cache] as Four }))),
    })),
  };
}

const say = (s: Hill, who: number, text: string) => { s.news.push({ who, text }); };
/** The top card of a deck, shuffling what was thrown away once it is empty. */
function draw(s: Hill, of: Deck): number | undefined {
  if (!s.decks[of].length && s.heap[of].length) {
    s.decks[of] = shuffled(s.heap[of], mulberry(s.seed)); s.heap[of] = []; s.seed = (s.seed * 48271 + 11) % 2147483647;
  }
  return s.decks[of].pop();
}
const refill = (s: Hill) => { for (const of of DECKS) while (s.show[of].length < 3) { const id = draw(s, of); if (id === undefined) break; s.show[of].push(id); } };
const without = (list: number[], id: number) => { const i = list.indexOf(id); if (i >= 0) list.splice(i, 1); };
/** Put work on the stack so that the first in the list is done first. */
const queue = (s: Hill, list: Task[]) => { s.stack.push(...[...list].reverse()); };
const asTasks = (fx: readonly Fx[], who: number, at?: At): Task[] => fx.map((f) => ({ t: 'fx', who, fx: f, at }));

/** A hatchling had a bite. Every one gives something, and the third adds its present. */
function bite(s: Hill, who: number, at: At) {
  const r = s.keepers[who].rooms[at.c][at.i], d = dragonAt(r);
  if (!d?.bite) return;
  r.bites++;
  queue(s, asTasks([...d.bite, ...(r.bites === 3 ? d.grown! : [])], who, at));
  if (r.bites === 3) say(s, who, `${d.name} grew up!`);
}
function store(s: Hill, who: number, at: At, r: Res) {
  const o = s.keepers[who].rooms[at.c][at.i]; o.cache[r]++;
  if (dragonAt(o)?.food === r) bite(s, who, at);
}
function slide(s: Hill, who: number, at: At, id: number) {
  const o = s.keepers[who].rooms[at.c][at.i]; o.under.push(id);
  if (dragonAt(o)?.food === 'card') bite(s, who, at);
}

/** Do whatever needs no decision, until someone has to choose. */
function run(s: Hill): Hill {
  for (let guard = 0; guard < 2000 && s.stack.length && !s.over; guard++) if (!auto(s)) break;
  return s;
}
/** Does the newest task if there is nothing to choose. False when a player must. */
function auto(s: Hill): boolean {
  const task = s.stack.at(-1)!, k = s.keepers[task.who], { who } = task;
  const done = (): true => { s.stack.pop(); return true; };
  switch (task.t) {
    case 'fx': return autoFx(s, task, done);
    case 'then': done(); queue(s, asTasks(task.fx, who, task.at)); return true;
    case 'pay': {
      const p = task.price;
      if (p.coin) { k.coins -= p.coin; s.stack[s.stack.length - 1] = { ...task, price: { ...p, coin: 0 } }; return true; }
      if (!(p.egg || p.res || p.dragon || p.cave || p.mix)) return done();
      return only(s);
    }
    case 'place': { done(); settle(s, who, task.id, task.c, task.i); return true; }
    case 'excavate': {
      done();
      const i = dug(k, task.c); k.rooms[task.c][i].cave = task.id;
      const gift = asTasks(caves[task.id].fx, who, { c: task.c, i });
      const last = i === COLUMNS - 1 ? asTasks([barter], who) : [];
      // The card and the space it covers may be used in either order. Only ask when both orders are possible.
      if (last.length && canPay(k, { mix: 3 })) s.stack.push({ t: 'order', who, first: gift, second: last });
      else queue(s, [...gift, ...last]);
      return true;
    }
    case 'walk': {
      const { c, step } = task, i = (step - 1) / 2;
      done();
      if (step % 2) {
        const r = k.rooms[c][i], d = dragonAt(r);
        if (!d) return true; // a stop sign: the walk is over
        s.stack.push({ t: 'walk', who, c, step: step + 1 });
        if (d.when !== 'walk' || r.fresh) return true;
        if (d.food === undefined) queue(s, asTasks(d.fx, who, { c, i }));
        else queue(s, asTasks([d.food === 'card' ? { t: 'tuck', n: 1, here: true } : { t: 'cache', n: 1, r: d.food, here: true }], who, { c, i }));
        return true;
      }
      const stop = step / 2, fx: Fx = stop === 1 ? { t: 'guild', n: 1 } : stop === 3 ? { t: 'egg', n: 1 } : stop === 4 ? paths[c].end : paths[c].gain;
      if (stop < COLUMNS) s.stack.push({ t: 'walk', who, c, step: step + 1 });
      s.stack.push({ t: 'fx', who, fx });
      return true;
    }
    case 'marker': return k.markers ? false : done();
    case 'order': case 'start': case 'keep': case 'more': return false;
    case 'offer': if (fits(k, task.id).length) return false; done(); s.heap.dragon.push(task.id); say(s, who, `${dragons[task.id].name} had nowhere to stay.`); return true;
    case 'nightly': {
      if (task.left.length > 1) return false;
      if (task.left.length) act(s, { k: 'room', ...task.left[0] }); else done();
      return true;
    }
    case 'spot': { const h = legal(s); if (h.length > 1) return false; act(s, h[0]); return true; }
    case 'trim': {
      k.coins = Math.min(LIMIT, k.coins);
      return k.dragons.length + k.caves.length > LIMIT || sum(k.res) > LIMIT ? false : done();
    }
    case 'turn': return false;
    case 'close': {
      done(); refill(s);
      for (const { r } of rooms(k)) r.fresh = false;
      const next = order(s, (who + 1) % s.keepers.length).find((i) => !s.keepers[i].passed);
      if (next === undefined) s.stack.push({ t: 'night', who: s.start }); else { s.turn = next; s.stack.push({ t: 'turn', who: next }); }
      return true;
    }
    case 'night': {
      done();
      const nights = order(s, s.start).map((i): Task => ({ t: 'nightly', who: i, left: rooms(s.keepers[i]).filter(({ r }) => dragonAt(r)?.when === 'round').map(({ c, i: j }) => ({ c, i: j })) }));
      queue(s, [...nights, { t: 'score', who: s.start }]);
      return true;
    }
    case 'score': {
      done();
      const has = s.keepers.map((p) => count(p, goals[s.goals[s.round]].of)), steps = [...new Set(has.filter((n) => n > 0))].sort((a, b) => b - a);
      s.keepers.forEach((p, i) => p.goals.push(has[i] ? GOAL_POINTS[s.round][Math.min(3, steps.indexOf(has[i]))] : 0));
      if (s.round === ROUNDS - 1) { s.over = true; return true; }
      s.stack.push({ t: 'dawn', who: s.start });
      return true;
    }
    case 'dawn': {
      done(); s.round++;
      for (const of of DECKS) { s.heap[of].push(...s.show[of]); s.show[of] = []; }
      refill(s);
      for (const p of s.keepers) { for (const { r } of rooms(p)) r.fresh = false; p.coins += 6; p.walks = [0, 0, 0]; p.passed = false; }
      const from = s.start; s.start = s.turn = (s.start + 1) % s.keepers.length;
      queue(s, [...order(s, from).map((i): Task => ({ t: 'fx', who: i, fx: { t: 'egg', n: 1 } })), { t: 'turn', who: s.start }]);
      return true;
    }
  }
}
/** With a single thing to pay with, pay it. */
function only(s: Hill): boolean {
  const all = legal(s);
  if (!all.length) { s.stack.pop(); return true; }
  const task = s.stack.at(-1)!, forced = all.length === 1 || (task.t === 'pay' && task.price.egg === eggsOf(s.keepers[task.who]));
  if (forced) act(s, all[0]);
  return forced;
}
function autoFx(s: Hill, task: Extract<Task, { t: 'fx' }>, done: () => true): boolean {
  const { who, fx: f, at } = task, k = s.keepers[who];
  const everyone = order(s, who);
  switch (f.t) {
    case 'res': if (f.r === undefined) return f.n > 0 ? false : done(); k.res[f.r] += f.n; return done();
    case 'coin': k.coins += f.n; return done();
    case 'guild': {
      done();
      if (!f.n) return true;
      if (f.n > 1) s.stack.push({ t: 'fx', who, fx: { t: 'guild', n: f.n - 1 } });
      k.guild++;
      const gift = guildPath[k.guild % guildPath.length];
      s.stack.push(gift ? { t: 'fx', who, fx: gift } : { t: 'marker', who });
      return true;
    }
    case 'card': {
      if (!f.n || legal(s).length === 1) return done();
      if (f.from !== 'deck') return false;
      for (let n = 0; n < f.n; n++) { const id = draw(s, f.of); if (id !== undefined) (f.of === 'dragon' ? k.dragons : k.caves).push(id); }
      return done();
    }
    case 'egg': {
      const open = legal(s);
      if (!f.n || open.length === 1) return done();
      if (open.length === 2) { act(s, open[0]); return true; } // one nest left, and nobody turns down an egg
      return false;
    }
    case 'cache': return !f.n || legal(s).length === 1 || !rooms(k).some(({ r }) => r.dragon !== null) ? done() : false;
    case 'tuck': {
      if (!f.n || legal(s).length === 1 || !rooms(k).some(({ r }) => r.dragon !== null)) return done();
      if (f.deck && f.here && at) { const id = draw(s, 'dragon'); if (id === undefined) return done(); if (f.n > 1) s.stack[s.stack.length - 1] = { ...task, fx: { ...f, n: f.n - 1 } }; else done(); slide(s, who, at, id); return true; }
      return false;
    }
    case 'trade': done(); if (f.n && canPay(k, f.pay)) s.stack.push({ t: 'more', who, fx: f, at }); return true;
    case 'per': {
      const n = Math.min(f.max, count(k, f.of, at)); done();
      if (n) s.stack.push({ t: 'fx', who, at, fx: { ...f.get, n: n * ('n' in f.get ? f.get.n : 1) } as Fx });
      return true;
    }
    case 'all': done(); queue(s, everyone.map((i) => ({ t: 'fx', who: i, fx: f.fx, at: i === who ? at : undefined }))); return true;
    case 'others': done(); queue(s, everyone.slice(1).map((i) => ({ t: 'fx', who: i, fx: f.fx }))); return true;
    case 'dig': case 'lure': return ('n' in f && !f.n) || legal(s).length === 1 ? done() : false;
    case 'pair': {
      done();
      const ids = [draw(s, 'dragon'), draw(s, 'dragon')].filter((v): v is number => v !== undefined);
      if (ids.length < 2) k.dragons.push(...ids); else s.stack.push({ t: 'keep', who, ids, at: at! });
      return true;
    }
    case 'flip': {
      done();
      const id = draw(s, 'dragon');
      if (id === undefined) return true;
      const hit = dragons[id].size === f.size;
      say(s, who, `${dragons[id].name} turned up: ${dragons[id].size}.`);
      if (hit) slide(s, who, at!, id); else { s.heap.dragon.push(id); s.stack.push({ t: 'fx', who, fx: f.get }); }
      return true;
    }
    case 'hatch': { done(); const id = draw(s, 'dragon'); if (id !== undefined) s.stack.push({ t: 'offer', who, id }); return true; }
  }
}
/** A dragon moves in. Covering another one tucks it, and its things pass to the newcomer. */
function settle(s: Hill, who: number, id: number, c: number, over?: number) {
  const k = s.keepers[who], i = over ?? filled(k, c), r = k.rooms[c][i], d = dragons[id];
  if (r.dragon !== null) r.under.push(r.dragon);
  r.dragon = id; r.fresh = true; r.bites = 0; r.eggs = Math.min(r.eggs, d.nests);
  if (d.when === 'play') queue(s, asTasks(d.fx, who, { c, i }));
}

/** Carry out one choice, in place. */
function act(s: Hill, p: Pick) {
  const task = s.stack.at(-1)!, { who } = task, k = s.keepers[who];
  const swapTop = (t: Task) => { s.stack[s.stack.length - 1] = t; };
  const fewer = (t: Extract<Task, { t: 'fx' }>) => { const f = t.fx as Fx & { n: number }; if (f.n > 1) swapTop({ ...t, fx: { ...f, n: f.n - 1 } as Fx }); else s.stack.pop(); };
  const drop = (q: Extract<Pick, { k: 'card' }>) => { without(q.of === 'dragon' ? k.dragons : k.caves, q.id); s.heap[q.of].push(q.id); };
  const from = (q: Extract<Pick, { k: 'dig' | 'lure' }>) => { const of = q.k === 'dig' ? 'cave' : 'dragon'; without(q.show ? s.show[of] : of === 'cave' ? k.caves : k.dragons, q.id); };

  if (task.t === 'turn') {
    s.stack.pop(); s.stack.push({ t: 'close', who });
    if (p.k === 'pass') { k.passed = true; say(s, who, 'passed.'); return; }
    k.coins--;
    s.stack.push({ t: 'trim', who });
    if (p.k === 'dig') { from(p); queue(s, [{ t: 'pay', who, price: { egg: digEggs(dug(k, p.c)) } }, { t: 'excavate', who, id: p.id, c: p.c }]); say(s, who, `excavated the ${paths[p.c].name.toLowerCase()}.`); }
    if (p.k === 'lure') {
      const d = dragons[p.id], w = swaps(k.res, d.cost)!; from(p);
      k.res = k.res.map((v, r) => v - w.give[r] + w.get[r] - d.cost[r]) as Four; k.coins -= d.coin;
      queue(s, [{ t: 'pay', who, price: { egg: d.egg } }, { t: 'place', who, id: p.id, c: p.c }]); say(s, who, `enticed ${d.name}.`);
    }
    if (p.k === 'walk') { queue(s, [{ t: 'pay', who, price: { egg: k.walks[p.c] } }, { t: 'walk', who, c: p.c, step: 0 }]); k.walks[p.c]++; say(s, who, `explored the ${paths[p.c].name.toLowerCase()}.`); }
    return;
  }
  if (p.k === 'skip') {
    if (task.t === 'offer') s.heap.dragon.push(task.id);
    s.stack.pop(); return;
  }
  switch (task.t) {
    case 'start':
      if (p.k === 'card') { drop(p); swapTop({ ...task, drop: task.drop - 1 }); }
      if (p.k === 'res') { k.res[p.r]++; if (task.pick > 1) swapTop({ ...task, pick: task.pick - 1 }); else s.stack.pop(); }
      return;
    case 'trim': if (p.k === 'card') drop(p); if (p.k === 'res') k.res[p.r]--; return;
    case 'pay': {
      const price = { ...task.price };
      if (p.k === 'room') { k.rooms[p.c][p.i].eggs--; price.egg!--; }
      if (p.k === 'nest') { k.nest--; price.egg!--; }
      if (p.k === 'res') { k.res[p.r]--; if (price.res) price.res--; else price.mix!--; }
      if (p.k === 'card') { drop(p); if (price.dragon) price.dragon--; else if (price.cave) price.cave--; else price.mix!--; }
      swapTop({ ...task, price }); return;
    }
    case 'order': { const [a, b] = p.k === 'first' ? [task.first, task.second] : [task.second, task.first]; s.stack.pop(); queue(s, [...a, ...b]); return; }
    case 'marker': {
      if (p.k !== 'square') return;
      s.stack.pop(); s.squares[p.row].push(who); k.markers--;
      if (p.row < 4) { const q = guilds[s.tile].rows[p.row]; if (q.fx) queue(s, asTasks(q.fx, who)); }
      return;
    }
    case 'keep': if (p.k === 'card') { s.stack.pop(); k.dragons.push(p.id); slide(s, who, task.at, task.ids.find((i) => i !== p.id)!); } return;
    case 'offer': if (p.k === 'lure') { s.stack.pop(); settle(s, who, p.id, p.c); } return;
    case 'nightly': {
      const todo = p.k === 'room' ? [{ c: p.c, i: p.i }] : task.left;
      swapTop({ ...task, left: task.left.filter((a) => !todo.some((b) => a.c === b.c && a.i === b.i)) });
      queue(s, todo.flatMap((at) => asTasks(dragonAt(k.rooms[at.c][at.i])?.fx ?? [], who, at))); return;
    }
    case 'spot': if (p.k === 'room') {
      s.stack.pop();
      if (task.r !== undefined) store(s, who, { c: p.c, i: p.i }, task.r); else slide(s, who, { c: p.c, i: p.i }, task.card!);
    } return;
    case 'more': {
      s.stack.pop();
      const again: Task[] = task.fx.n > 1 ? [{ t: 'fx', who, fx: { ...task.fx, n: task.fx.n - 1 }, at: task.at }] : [];
      queue(s, [{ t: 'pay', who, price: { ...task.fx.pay } }, { t: 'then', who, fx: task.fx.get, at: task.at }, ...again]); return;
    }
    case 'fx': {
      const f = task.fx;
      if (f.t === 'res' && p.k === 'res') { k.res[p.r]++; fewer(task); }
      if (f.t === 'card') {
        const hand = f.of === 'dragon' ? k.dragons : k.caves;
        if (p.k === 'card') { without(s.show[f.of], p.id); hand.push(p.id); }
        if (p.k === 'deck') { const id = draw(s, f.of); if (id !== undefined) hand.push(id); }
        fewer(task);
      }
      if (f.t === 'egg') { if (p.k === 'room') k.rooms[p.c][p.i].eggs++; if (p.k === 'nest') k.nest++; fewer(task); }
      if (f.t === 'cache' && p.k === 'res') {
        const w = forFood(k, f);
        fewer(task);
        if (w) k.res = k.res.map((v, r) => v - w.give[r] + w.get[r]) as Four;
        if (!f.free) k.res[p.r]--;
        if (f.here && task.at) store(s, who, task.at, p.r); else s.stack.push({ t: 'spot', who, r: p.r });
      }
      if (f.t === 'tuck' && p.k === 'card') {
        fewer(task); without(k.dragons, p.id);
        if (f.here && task.at) slide(s, who, task.at, p.id); else s.stack.push({ t: 'spot', who, card: p.id });
      }
      if (f.t === 'tuck' && p.k === 'room') { const id = draw(s, 'dragon'); fewer(task); if (id !== undefined) slide(s, who, { c: p.c, i: p.i }, id); }
      if (f.t === 'dig' && p.k === 'dig') { from(p); fewer(task); s.stack.push({ t: 'excavate', who, id: p.id, c: p.c }); }
      if (f.t === 'lure' && p.k === 'lure') {
        from(p); s.stack.pop();
        const d = dragons[p.id];
        if (f.free === 'goods') { k.coins -= d.coin; queue(s, [{ t: 'pay', who, price: { egg: d.egg } }, { t: 'place', who, id: p.id, c: p.c }]); }
        else s.stack.push({ t: 'place', who, id: p.id, c: p.c, i: p.i });
        say(s, who, `enticed ${d.name}.`);
      }
      return;
    }
  }
}

const same = (a: Pick, b: Pick) => a.k === b.k && (['id', 'c', 'i', 'r', 'row', 'of', 'show', 'from'] as const).every((f) => (a as Record<string, unknown>)[f] === (b as Record<string, unknown>)[f]);
export const allowed = (s: Hill, p: Pick) => legal(s).some((o) => same(o, p));
/** One decision, and everything that follows from it by itself. Returns `s` untouched when it is not allowed. */
export function choose(s: Hill, p: Pick, checked = false): Hill {
  if (!checked && !allowed(s, p)) return s;
  const n = clone(s); n.news = [];
  act(n, p);
  return run(n);
}
/** Who decides next, and about what. */
export const asked = (s: Hill): Task | null => (s.over ? null : s.stack.at(-1) ?? null);

/** Points so far, as they would be counted if the game stopped now. */
export function tally(s: Hill, who: number) {
  const k = s.keepers[who], homes = rooms(k).filter(({ r }) => r.dragon !== null);
  const worth = (e: NonNullable<Dragon['end']>, at?: At) => Math.floor(count(k, e.of, at) / (e.per ?? 1)) * e.each;
  const guild = sum(s.squares.map((q, row) => q.filter((w) => w === who).length * (row < 4 ? (guilds[s.tile].rows[row].end ? worth(guilds[s.tile].rows[row].end!) : 0) : GUILD_POINTS[row - 4])));
  const parts = {
    guild, dragons: sum(homes.map(({ r }) => dragons[r.dragon!].points)),
    abilities: sum(homes.map(({ r, c, i }) => { const e = dragons[r.dragon!].end; return e ? worth(e, { c, i }) : 0; })),
    eggs: eggsOf(k), cached: count(k, { k: 'cached' }), tucked: count(k, { k: 'tucked' }), goals: sum(k.goals),
    spare: k.coins + Math.floor((sum(k.res) + k.dragons.length + k.caves.length) / 4),
  };
  return { ...parts, total: sum(Object.values(parts)) };
}
export function winners(s: Hill): number[] {
  const mark = s.keepers.map((k, i) => tally(s, i).total * 100 + count(k, { k: 'dragons' })), top = Math.max(...mark);
  return mark.flatMap((m, i) => (m === top ? [i] : []));
}
