import { SAMPLES } from '../content/sketch';
import type { Doodle } from '../shared/doodle';
import type { Input } from '../shared/proto';
import type { Rng } from '../shared/rng';
import type { Bot, Player } from './players';

/** Names and drawings for computer players. The cast members come back every night. */
export const CAST: { name: string; d: number }[] = [
  { name: 'Gary', d: 1 }, { name: 'Brenda', d: 3 }, { name: 'Clive', d: 4 }, { name: 'Mister Beans', d: 7 }, { name: 'Pam', d: 5 }, { name: 'Lance', d: 0 }, { name: 'Old Kevin', d: 2 }, { name: 'Doris', d: 8 },
];
const TESTERS = ['Mum', 'Dad', 'Grandma', 'Theo', 'Uncle Rob', 'Mia', 'Auntie Jo', 'Sam', 'Grandpa', 'Zoe', 'Leo', 'Priya', 'Marcus', 'Ellie', 'Noah', 'Olivia', 'James', 'Sophie', 'Ben', 'Chloe', 'Max', 'Ruth', 'Dave', 'Kate', 'Finn', 'Ivy', 'Oscar', 'Lily', 'Hugo', 'Nina', 'Jack', 'Ava'];
export const testerName = (i: number) => TESTERS[i % TESTERS.length]!;

/** The house plays for fun and rather badly: it may win now and then, which is a joke, but not four events out of five, which is not. */
export function newBot(r: Rng, npc: boolean): Bot { return { skill: npc ? r.range(0.12, 0.5) : r.range(0.25, 0.95), nerve: r.range(0.2, 0.95), speed: npc ? r.range(0.3, 0.66) : r.range(0.3, 1), mood: r.next(), t: 0, plan: 0, npc }; }

/** A house drawing, stretched and recoloured a little so no two are the same. */
export function botDoodle(r: Rng, base = r.int(0, SAMPLES.length - 1)): Doodle {
  const d = SAMPLES[base]!, sx = r.range(0.78, 1.18), sy = r.range(0.78, 1.18), k = r.range(-0.16, 0.16), col = r.int(1, 9), f = (x: number, y: number) => [500 + (x - 500) * sx + (y - 500) * k, 500 + (y - 500) * sy] as const;
  return { s: d.s.map(s => { const p: number[] = []; for (let i = 0; i < s.p.length; i += 2) p.push(...f(s.p[i]!, s.p[i + 1]!)); return { c: s.c === 0 || r.chance(0.45) ? s.c : col, w: s.w, p: p.map(Math.round) }; }), e: d.e.map(([x, y, q]) => { const [a, b] = f(x, y); return [Math.round(a), Math.round(b), q] as [number, number, number]; }) };
}

export interface Fake { (p: Player, i: Input): void }
/**
 * What a computer player does with whatever pad it has been given, unless the round supplies something cleverer.
 * It goes through the same door as real phones, so every automated test exercises the real input path.
 */
export function botThink(p: Player, dt: number, now: number, r: Rng, send: Fake, drawing: (p: Player) => Doodle) {
  const b = p.bot!, pad = p.pad; if (!pad) return;
  const fresh = b.plan !== p.padId; if (fresh) { b.plan = p.padId; b.t = r.range(0.4, 1.2) + (1 - b.speed) * 1.4; }
  b.t -= dt;
  const late = (end?: number) => end !== undefined && now > end - 400;
  switch (pad.k) {
    case 'draw': if (fresh) b.t = Math.max(0.4, Math.min((pad.end - now) / 1000 - 0.6, r.range(3, 9) + (1 - b.speed) * 14)); if (!p.done && (b.t <= 0 || late(pad.end))) send(p, { d: drawing(p), done: 1 }); break;
    case 'btn':
      if (pad.lock) break;
      if (pad.mode === 'tap') { if (b.t <= 0) { send(p, { n: 1, t: now }); b.t = r.range(0.11, 0.2) + (1 - b.speed) * 0.12; } }
      else if (pad.mode === 'hold') { if (b.t <= 0) { send(p, { v: p.held ? 0 : 1, t: now }); b.t = p.held ? r.range(0.7, 2.2) : r.range(0.3, 1); } }
      else if (!p.done && b.t <= -r.range(0, 6)) send(p, { v: 1, t: now });
      break;
    case 'puff': if (pad.lock || p.fainted) break; if (fresh) b.t = r.range(0, 0.3); if (b.t <= 0) { const run = !p.held; if (p.held && r.chance((1 - b.skill) * 0.22)) { send(p, { v: 2, t: now }); b.t = pad.faint + 0.1; } else { send(p, { v: run ? 1 : 0, t: now }); b.t = run ? pad.drain * r.range(0.55, 0.92) : pad.fill * r.range(0.3, 0.7) * (1.5 - b.skill * 0.6); } } break;
    case 'sling': if (b.t <= 0 && !late(pad.end)) { send(p, { a: r.range(0, Math.PI * 2), p: r.range(0.35, 1), t: now }); b.t = r.range(1.2, 3); } break;
    case 'pick': if (b.t <= 0 && !p.touched) { const ok = pad.opts.map((o, i) => (o.off ? -1 : i)).filter(i => i >= 0); if (!ok.length) break; if ((pad.max ?? 1) > 1) send(p, { m: r.shuffle(ok).slice(0, r.int(1, pad.max!)), t: now }); else send(p, { i: r.pick(ok), t: now }); } break;
    case 'throw': if (b.t <= 0) { send(p, { w: r.pick(pad.things), x: r.range(-0.7, 0.7), y: r.range(0.5, 1), t: now }); b.t = r.range(0.7, 3.4); } break;
    case 'slide': if (b.t <= 0) { send(p, { v: r.next(), t: now }); b.t = r.range(0.6, 1.8); } break;
    case 'cut': if (b.t <= 0 && !p.touched) { const a = r.range(0, Math.PI), q = r.range(-120, 120) * (1.3 - b.skill), x = 500 + q, y = 500 + q; send(p, { c: [x - Math.cos(a) * 600, y - Math.sin(a) * 600, x + Math.cos(a) * 600, y + Math.sin(a) * 600].map(Math.round), t: now }); } break;
    case 'text': if (b.t <= -2 && !p.done) send(p, { s: r.pick(pad.ideas?.length ? pad.ideas : ['A sad potato', 'Two geese', 'Grandma, but faster', 'Soup', 'The moon', 'A hat for a horse']), done: 1 }); break;
    case 'beat': { const n = pad.beats.filter(x => now > pad.t0 + x * pad.gap + 320).length; if (n !== (p.last?.n ?? 0)) send(p, { n, e: pad.beats.slice(0, n).map((_, i) => ((i * 37 + p.slot * 11) % 10 < 9 - b.skill * 4 ? Math.round(((i * 53 + p.slot * 29) % 100 - 50) * (2.6 - b.skill * 2)) : null)) }); break; }
    default: break;
  }
}
