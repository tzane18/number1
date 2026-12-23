import { DOT, REGINALD } from '../../content/cast';
import { Skip } from '../clock';
import type { Game } from '../game';
import type { Player } from '../players';
import { fence, sign, slab, TINT } from '../world/kit';
import type { Puppet } from '../world/puppet';
import { crowd, theatre } from '../world/sets';

/** The people at the bottom of the result get a red button. Resolves with whoever presses it first, or null. */
export async function anyObjections(g: Game, who: Player[], secs: number): Promise<Player | null> {
  let first: Player | null = null; const old = g.onInput;
  g.onInput = (p, i) => { if (!first && who.includes(p) && i.v === 1) first = p; else old?.(p, i); };
  g.pads({ k: 'btn', mode: 'once', label: 'THAT DID NOT COUNT!', sub: 'Object to the result', tone: '#d8392f', calm: true }, who);
  try { const end = g.now + secs; await g.loop(() => !!first || g.now > end); } finally { g.onInput = old; for (const p of who) if (p !== first) g.rest('Look at the TV!', [p]); }
  return first;
}

/** The bench is far too tall and the dock is far too small. */
async function court(g: Game, dock: Player[]): Promise<Puppet[]> {
  const w = g.world, duo = dock.length > 1, out: Puppet[] = [];
  g.sound.music(null, 0.1); g.play('zap'); g.play('gasp', { delay: 0.25 }); g.rest('OBJECTION!', g.all);
  await Promise.all([g.hud.big('OBJECTION!', { secs: 1.5, c: '#ffd34d' }), (async () => {
    await g.hud.close(); w.strike(); g.hud.clear(); w.light('theatre');
    theatre(w, { width: 22, wall: '#7c4a3a' });
    w.add(slab(6.6, 3.4, 1.6, '#8a5a34'), 4.6, 0, -0.6); w.add(slab(7.2, 0.35, 2, '#a8723f'), 4.6, 3.4, -0.6); w.add(sign('The Village Court', 5.6, 1.1, { font: 'Abril, serif' }), 4.6, 1.2, 0.3);
    const cx = duo ? -3.7 : -4.4, wide = duo ? 8.2 : 4.8; w.add(slab(wide, 0.8, 2.8, '#a8723f'), cx, 0, 1.6); w.add(fence(cx - wide / 2 + 0.1, cx + wide / 2 - 0.1, 1, TINT.paper), 0, 0.8, 3);
    const judge = w.extra(REGINALD, '#1d1a26'), aide = w.extra(DOT, '#d8392f'); judge.scale = 1.75; judge.place(3.7, 3.3, -1.6); judge.face = -1; aide.scale = 0.95; aide.place(7, 3.7, -1.2); aide.face = -1;
    crowd(w, Math.min(12, g.all.length + 4), { x0: -11, x1: 1, z: -3.5, rows: 2, scale: 0.7, art: g.all.filter(q => !dock.includes(q) && q.d).map(q => q.d!) });
    dock.forEach((p, i) => { const u = w.puppet(p, p.look); u.scale = duo ? 1.8 : 2.05; u.place(duo ? cx + (i ? 2 : -2) : cx, 0.8, 1.4); u.face = i ? -1 : 1; u.mood = 'brace'; w.tag(u, p.name, { c: p.c, size: 1.2 }); out.push(u); });
    w.look({ x: 0, y: 4.6, z: 18, lx: 0, ly: 4.5, lz: 0, fov: 35 }, 0);
  })()]);
  await g.hud.open(); g.sound.music('tension'); await g.say('objection', { p: dock[0], now: true }); g.play('stamp'); w.shake(0.25);
  return out;
}

async function outcome(g: Game, p: Player, u: Puppet, won: boolean, tally: string) {
  const w = g.world;
  g.play('stamp'); w.shake(0.5); void g.say(won ? 'objection.yes' : 'objection.no', { now: true }).catch(() => {});
  w.look({ x: -0.6, y: 4.4, z: 16, lx: -0.8, ly: 4.1, lz: 0 }, 0.5);
  if (won) {
    // the whole picture goes over, like the piece of paper the judges were holding
    u.mood = 'cheer'; w.bits.confetti(-3, 9, 3, 9, 90); g.play('win'); g.fx(p, { f: '#f5b52e', m: 'YOU WON!', sub: 'Against all reason', s: 'win', v: [60, 40, 60, 40, 200], ms: 1800 });
    const c = w.canvas.style; c.transition = 'transform .7s cubic-bezier(.5,-.3,.4,1.4)'; c.transform = 'rotate(180deg)'; g.play('slide');
    try { await g.hud.big('UPSIDE DOWN!', { secs: 1.8, c: '#6ff09a', sub: tally }); } finally { c.transform = ''; }
    await g.wait(1.1);
  } else {
    // trapdoor
    let v = 0; const hole = g.loop(dt => { v += 30 * dt; u.y -= v * dt; u.vy = -v; return u.y < -9; }); u.mood = 'flail'; g.play('slide'); g.fx(p, { f: '#1d1a26', m: 'DENIED!', sub: 'Lovely speech, though', s: 'hurt', v: [300], ms: 1800 });
    await Promise.all([hole, g.hud.big('DENIED!', { secs: 1.9, c: '#ff5a4d', sub: tally })]); g.play('splat'); await g.wait(0.7);
  }
}

/** The host may skip the celebration, but the judgement stands. */
const decided = (e: unknown) => { if (!(e instanceof Skip)) throw e; };

/** Ten seconds to plead out loud while the room votes. `what` says what happened. Resolves true when the result must be turned upside down. */
export async function trial(g: Game, p: Player, what: string): Promise<boolean> {
  const w = g.world, jury = g.all.filter(q => q !== p && !q.bot?.npc && (q.bot || q.on) && !q.late), [u] = await court(g, [p]) as [Puppet];
  g.pads({ k: 'pick', ask: `Did it count? Listen to ${p.name}`, cols: 1, opts: [{ t: 'It counted', c: '#23994a', e: '👍' }, { t: 'It did NOT count', c: '#d8392f', e: '👎' }], change: true, end: g.ms + 13500 }, jury);
  g.rest('SPEAK!', [p], 'Out loud. Convince the room!'); g.fx(p, { m: 'SPEAK!', sub: 'Convince the room!', v: [200, 60, 200], ms: 1500 });
  g.hud.prompt('Did it count?', `${what}. ${p.name} says no!`);
  let k = 0; g.during((dt, t) => { k -= dt; if (k < 0) { k = g.rng.range(0.35, 0.9); u.punch(0.22); u.jolt(g.rng.range(-0.3, 0.3)); u.mood = g.rng.pick(['flail', 'brace', 'cheer', 'sad'] as const); u.face = g.rng.chance(0.3) ? -1 : 1; g.play('squeak', { vol: 0.35, rate: g.rng.range(0.7, 1.4) }); } u.x = -4.4 + Math.sin(t * 3.1) * 0.5; });
  void g.say('objection.plead', { now: true }).catch(() => {});
  await Promise.all([g.gather({ secs: 13, who: jury, done: q => q.choice >= 0 }), g.wait(8)]);
  await g.wait(0.35); const no = jury.filter(q => q.choice === 1).length, yes = jury.filter(q => q.choice === 0).length, won = no > yes;
  g.rest('The judge has decided', g.all); g.hud.prompt(null); w.look({ x: 2.4, y: 4.4, z: 12.5, lx: 2.6, ly: 4, lz: 0 }, 1.4); await g.hush(1.7);
  await outcome(g, p, u, won, won ? `${no} to ${yes}! ${p.name} is first and the winner is last` : `${yes} to ${no}: it counted`).catch(decided); return won;
}

const FIVE = 5000;
/**
 * With only a handful of people a jury is two cousins, so the argument is settled by counting instead:
 * whoever lets go nearest to exactly five seconds is right. No clock on screen, and the room is encouraged to interfere.
 */
export async function duel(g: Game, p: Player, rival: Player): Promise<boolean> {
  const w = g.world, two = [p, rival], us = await court(g, two), at = new Map(two.map((q, i) => [q, { u: us[i]!, down: 0, up: 0 }])), oldIn = g.onInput, oldBot = g.botPlay;
  await g.say('objection.duel', { now: true });
  // the gallery has a horn each
  let horn = 0; const honk = (q: Player) => { if (g.now < horn) return; horn = g.now + 0.22; g.play('horn', { vol: 0.32, rate: 1.7 + (q.slot % 7) * 0.12, pan: -0.6 + (q.slot % 5) * 0.2 }); w.bits.burst('feather', -9.4 + (q.slot % 7) * 1.5, 3, -2.6, 2); };
  g.onInput = (q, i) => { const s = at.get(q); if (!s && q.pad?.k === 'btn') honk(q); if (!s || s.up || q.pad?.k !== 'btn') return; const t = i.t ?? g.ms; if (i.v === 1 && !s.down) { s.down = t; s.u.mood = 'brace'; s.u.punch(-0.25); g.play('inflate', { vol: 0.5 }); w.tag(s.u, 'counting…', { c: q.c, size: 1.2 }); } else if (i.v !== 1 && s.down) {
    // a tap is not an answer: a slow thumb gets to start again
    if (t - s.down < 800) { s.down = 0; s.u.mood = 'brace'; s.u.punch(0.2); g.play('squeak', { vol: 0.5 }); w.tag(s.u, q.name, { c: q.c, size: 1.2 }); g.up(q, { sub: 'Keep holding! Five whole seconds' }); return; }
    s.up = Math.max(t, s.down + 1); s.u.mood = 'idle'; s.u.punch(0.4); g.play('deflate', { vol: 0.6 }); w.tag(s.u, '?', { c: q.c, size: 1.6 }); g.rest('Locked in. Look up!', [q]); } };
  g.botPlay = (q, dt, send) => { const s = at.get(q), b = q.bot!; if (!s) return false; b.t -= dt; if (b.plan !== q.padId) { b.plan = q.padId; b.t = g.rng.range(0.6, 1.8); } if (b.t <= 0) { send({ v: s.down ? 0 : 1, t: g.ms }); b.t = s.down && !s.up ? 5 + g.rng.bell() * (1.3 - b.skill) * 2 : 99; } return true; };
  try {
    g.pads({ k: 'btn', mode: 'hold', label: 'HOLD', sub: 'Let go after exactly 5 seconds', tone: '#d8392f' }, two); g.pads({ k: 'btn', mode: 'tap', label: 'HONK!', sub: 'Put them off', tone: '#ff7f1f', note: 'And count out loud. Badly!' }, g.all.filter(q => !two.includes(q) && !q.bot?.npc && !q.late));
    g.hud.prompt('Exactly five seconds!', 'Nearest wins. Everybody else: honk!');
    const from = g.now; await g.loop((_, t) => { for (const s of at.values()) if (s.down && !s.up) s.u.spin = Math.sin(t * 22) * 0.05; const l = [...at.values()]; return l.every(s => s.up) || g.now - from > (l.some(s => s.down && !s.up) ? 22 : 14); });
  } finally { g.onInput = oldIn; g.botPlay = oldBot; for (const s of at.values()) s.u.spin = 0; }
  const off = (q: Player) => { const s = at.get(q)!; return s.up ? Math.abs(s.up - s.down - FIVE) : 1e9; }, say = (q: Player) => { const s = at.get(q)!; return s.up ? ((s.up - s.down) / 1000).toFixed(2) : s.down ? 'for ever' : 'nothing'; }, won = off(p) < off(rival);
  g.rest('The judge has decided', g.all); g.hud.prompt(null); await g.hush(1.5); for (const q of two) { const s = at.get(q)!; w.tag(s.u, s.up ? say(q) + ' s' : s.down ? 'never let go' : 'never pressed', { c: q.c, size: 1.6 }); g.play('ding', { rate: q === p ? 1 : 1.2 }); await g.wait(0.7); }
  await outcome(g, p, at.get(p)!.u, won, `${p.name} ${say(p)}, ${rival.name} ${say(rival)}`).catch(decided); return won;
}
