// Bot against bot: node --experimental-strip-types scripts/sim-tangga.ts [games] [skill,skill,...]
import { finish, mulberry, decide, pickPerch, type Skill } from '../src/games/tangga/ai.ts';
import { build, newTower, rest, score, seatLotong, winners } from '../src/games/tangga/engine.ts';

const games = Number(process.argv[2] ?? 20), skills = (process.argv[3] ?? 'normal,normal').split(',') as Skill[];
const wins = skills.map(() => 0), points = skills.map(() => 0);
let rounds = 0, rests = 0, turns = 0, peak = 0, bridges = 0, slow = 0; const ends: Record<string, number> = {};
for (let i = 0; i < games; i++) {
  const rand = mulberry(i * 77 + 5);
  let s = newTower(skills.map(() => 'bot'), true, i % 4, i);
  while (s.phase !== 'over') {
    const skill = skills[(s.turn + i) % skills.length], t = performance.now(), idea = decide(s, skill, rand);
    slow = Math.max(slow, performance.now() - t); turns++;
    if (idea) { s = build(idea.from, idea.path); bridges += idea.path.steps.length; } else { s = rest(s); rests++; }
    s = finish(s, skill);
    if (s.phase === 'lotong') s = seatLotong(s, pickPerch(s, rand));
    if (s.round > 60) { console.log('stuck', i); break; }
  }
  rounds += s.round; peak += Math.max(...s.pieces.map((p) => p.y));
  for (const k of ['block', 'bridge', 'tall'] as const) if (!s.supply[k]) ends[k] = (ends[k] ?? 0) + 1;
  for (const w of winners(s)) wins[(w + i) % skills.length] += 1 / winners(s).length;
  skills.forEach((_, p) => { points[(p + i) % skills.length] += score(s, p); });
}
console.log({ skills, wins, avgPoints: points.map((p) => +(p / games).toFixed(1)), rounds: rounds / games, rests: +(rests / turns).toFixed(3), bridges: +(bridges / turns).toFixed(2), peak: peak / games, ends, slowestMs: Math.round(slow) });
