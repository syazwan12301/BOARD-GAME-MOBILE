import type { IconName } from './icons.ts';
import type { Count, Dragon, Fx, Price, Trait, When } from './types.ts';

/** A picture, or a word or number to stand between pictures. */
export type Bit = { icon: IconName } | string;
const RES = ['meat', 'gold', 'crystal', 'milk'] as const;
const i = (icon: IconName): Bit => ({ icon });
const many = (n: number, b: Bit): Bit[] => (n > 3 ? [String(n), b] : Array.from({ length: n }, () => b));
const s = (n: number, one: string, more = `${one}s`) => `${n} ${n === 1 ? one : more}`;
export const traitName: Record<Trait, string> = { shy: 'shy', fierce: 'aggressive', playful: 'playful', helpful: 'helpful' };
export const whenName: Record<When, string> = { play: 'When played', walk: 'When explored', round: 'End of round', end: 'End of game' };

function priceBits(p: Price): Bit[] {
  return [...many(p.coin ?? 0, i('coin')), ...many(p.egg ?? 0, i('egg')), ...many(p.res ?? 0, i('any')), ...many(p.dragon ?? 0, i('dragon')), ...many(p.cave ?? 0, i('cave')), ...(p.mix ? [String(p.mix), i('any'), '/', i('dragon'), '/', i('cave')] : [])];
}
export function priceText(p: Price): string {
  return [p.coin && s(p.coin, 'coin'), p.egg && s(p.egg, 'egg'), p.res && s(p.res, 'resource'), p.dragon && s(p.dragon, 'dragon card'), p.cave && s(p.cave, 'cave card'), p.mix && `any ${p.mix} resources or cards`].filter(Boolean).join(' and ');
}
export function countText(c: Count): string {
  switch (c.k) {
    case 'size': return c.v === 'hatchling' ? 'hatchling' : `${c.v} dragon`;
    case 'trait': return `${traitName[c.v]} dragon`;
    case 'when': return `“${c.v.map((w) => whenName[w].toLowerCase()).join('” or “')}” dragon`;
    case 'row': return 'dragon or cave card in that cave';
    case 'eggs': return 'egg'; case 'cached': return 'cached resource'; case 'tucked': return 'tucked card';
    case 'dragons': return 'dragon'; case 'caves': return 'cave card on your hill'; case 'columns': return 'column full of dragons';
    case 'goods': return 'resource'; case 'bare': return 'dragon without eggs';
    case 'eggsHere': return 'egg here'; case 'cachedHere': return 'resource cached here'; case 'tuckedHere': return 'card tucked here';
    case 'eggsCave': return 'egg in this cave'; case 'dragonsCave': return 'dragon in this cave'; case 'costCave': return 'resource printed as cost in one cave';
  }
}
function countBits(c: Count): Bit[] {
  switch (c.k) {
    case 'size': return [c.v]; case 'trait': return [traitName[c.v]]; case 'eggs': case 'eggsHere': case 'eggsCave': return [i('egg')]; case 'cached': case 'cachedHere': return [i('store')];
    case 'tucked': case 'tuckedHere': return [i('tuck')]; case 'caves': case 'row': return [i('cave')]; case 'columns': return ['column']; case 'goods': case 'costCave': return [i('any')]; default: return [i('dragon')];
  }
}
export function bits(f: Fx): Bit[] {
  switch (f.t) {
    case 'res': return many(f.n, i(f.r === undefined ? 'any' : RES[f.r]));
    case 'coin': return many(f.n, i('coin'));
    case 'card': return many(f.n, i(f.of));
    case 'guild': return many(f.n, i('guild'));
    case 'egg': return [...many(f.n, i('egg')), ...(f.at === 'here' ? [i('nest')] : [])];
    case 'cache': return [...many(f.n, i(f.r === undefined ? 'any' : RES[f.r])), i('store')];
    case 'tuck': return many(f.n, i('tuck'));
    case 'trade': return [...priceBits(f.pay), '→', ...f.get.flatMap(bits), ...(f.n > 1 ? [`×${f.n}`] : [])];
    case 'per': return [...countBits(f.of), ':', ...bits(f.get)];
    case 'all': return ['all', ...bits(f.fx)];
    case 'others': return ['+all', ...bits(f.fx)];
    case 'dig': return many(f.n, i('cave')).concat('free');
    case 'lure': case 'hatch': return [i('dragon'), 'free'];
    case 'pair': return [i('dragon'), '+', i('tuck')];
    case 'flip': return [f.size[0].toUpperCase(), i('tuck'), '/', ...bits(f.get)];
  }
}
export function text(f: Fx): string {
  switch (f.t) {
    case 'res': return `gain ${f.r === undefined ? `any ${s(f.n, 'resource')}` : `${f.n} ${RES[f.r]}`}`;
    case 'coin': return `gain ${s(f.n, 'coin')}`;
    case 'card': return `draw ${s(f.n, `${f.of} card`)}${f.from === 'deck' ? ' from the deck' : f.from === 'show' ? ' from the display' : ''}`;
    case 'guild': return `move ${s(f.n, 'space')} on the guild path`;
    case 'egg': return `lay ${s(f.n, 'egg')}${f.at === 'here' ? ' here' : f.at === 'cave' ? ' in this cave' : ''}`;
    case 'cache': { const r = f.r === undefined ? s(f.n, 'resource') : `${f.n} ${RES[f.r]}`; return f.free ? `cache ${r} from the supply here` : `cache up to ${r} of yours${f.here ? ' here' : ' on any dragons'}`; }
    case 'tuck': return f.deck ? `tuck the top ${f.n > 1 ? `${f.n} dragon cards` : 'dragon card'} here` : `tuck up to ${s(f.n, 'dragon card')} of yours${f.here ? ' here' : ' under any dragons'}`;
    case 'trade': return `pay ${priceText(f.pay)} to ${f.get.map(text).join(' and ')}${f.n > 1 ? `, up to ${f.n} times` : ''}`;
    case 'per': return `for each ${countText(f.of)}, up to ${f.max}, ${text(f.get)}`;
    case 'all': return `every player may ${text(f.fx)}`;
    case 'others': return `every other player may ${text(f.fx)}`;
    case 'dig': return `excavate ${f.n > 1 ? `up to ${f.n} times` : 'once'} for nothing${f.show ? ', also with a card from the display' : ''}`;
    case 'lure': return f.free === 'goods' ? 'entice a dragon from your hand or the display without its resources' : f.top ? 'entice a dragon for nothing, on top of another' : 'entice a dragon for nothing';
    case 'pair': return 'draw 2 dragon cards, keep one and tuck the other here';
    case 'flip': return `turn over the top dragon card. If it is ${f.size}, tuck it here, otherwise ${text(f.get)}`;
    case 'hatch': return 'draw the top dragon card and entice it for nothing';
  }
}
export const upper = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);
export const list = (fx: readonly Fx[]) => fx.map(text).join(', then ');

export function ability(d: Dragon): { when: When; bits: Bit[]; text: string } {
  if (d.food !== undefined) {
    const food = d.food === 'card' ? 'tuck a dragon card here' : `cache 1 ${RES[d.food]} here`;
    return { when: 'walk', bits: [i(d.food === 'card' ? 'tuck' : RES[d.food]), '→', ...d.bite!.flatMap(bits)], text: `${food}. Every time it eats: ${list(d.bite!)}. The third time also: ${list(d.grown!)}` };
  }
  if (d.end) return { when: 'end', bits: [String(d.end.each), i('point'), ':', ...(d.end.per ? [String(d.end.per)] : []), ...countBits(d.end.of)], text: `${s(d.end.each, 'point')} for every ${d.end.per ? `${d.end.per} ` : ''}${countText(d.end.of)}${d.end.per ? 's' : ''}` };
  return { when: d.when, bits: d.fx.flatMap((f, n) => (n && 'n' in f ? bits(f) : bits(f))), text: list(d.fx) };
}
export const costBits = (d: Dragon): Bit[] => [...many(d.coin, i('coin')), ...many(d.egg, i('egg')), ...d.cost.flatMap((n, r) => Array.from({ length: n }, () => i(RES[r])))];
export const costText = (d: Dragon) => ['1 coin', ...(d.coin ? [`${d.coin} more`] : []), ...(d.egg ? [s(d.egg, 'egg')] : []), ...d.cost.flatMap((n, r) => (n ? [`${n} ${RES[r]}`] : []))].join(', ');
