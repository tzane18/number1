import { DOT, REGINALD } from '../../content/cast';
import type { Game } from '../game';
import type { Player } from '../players';
import { fence, sign, slab, TINT } from '../world/kit';
import { crowd, theatre } from '../world/sets';

/** The people at the bottom of the result get a red button. Resolves with whoever presses it first, or null. */
export async function anyObjections(g: Game, who: Player[], secs: number): Promise<Player | null> {
  let first: Player | null = null; const old = g.onInput;
  g.onInput = (p, i) => { if (!first && who.includes(p) && i.v === 1) first = p; };
  g.pads({ k: 'btn', mode: 'once', label: 'THAT DID NOT COUNT!', sub: 'Object to the result', tone: '#d8392f' }, who);
  try { const end = g.now + secs; await g.loop(() => !!first || g.now > end); } finally { g.onInput = old; for (const p of who) if (p !== first) g.rest('Look at the TV!', [p]); }
  return first;
}

/** Ten seconds to plead out loud while the room votes. Resolves true when the result must be turned upside down. */
export async function trial(g: Game, p: Player): Promise<boolean> {
  const w = g.world, jury = g.all.filter(q => q !== p && (q.bot || q.on));
  g.sound.music(null, 0.1); g.play('zap'); g.play('gasp', { delay: 0.25 }); g.rest('OBJECTION!', g.all);
  await Promise.all([g.hud.big('OBJECTION!', { secs: 1.5, c: '#ffd34d' }), (async () => {
    await g.hud.close(); w.strike(); g.hud.clear(); w.light('theatre');
    theatre(w, { width: 22, wall: '#7c4a3a' });
    // the bench, far too tall, and the dock, far too small
    w.add(slab(6.6, 3.4, 1.6, '#8a5a34'), 4.6, 0, -0.6); w.add(slab(7.2, 0.35, 2, '#a8723f'), 4.6, 3.4, -0.6); w.add(sign('The Village Court', 5.6, 1.1, { font: 'Abril, serif' }), 4.6, 1.2, 0.3);
    w.add(slab(4.8, 0.8, 2.8, '#a8723f'), -4.4, 0, 1.6); w.add(fence(-6.7, -2.1, 1, TINT.paper), 0, 0.8, 3);
    const judge = w.extra(REGINALD, '#1d1a26'), aide = w.extra(DOT, '#d8392f'); judge.scale = 1.75; judge.place(3.7, 3.3, -1.6); judge.face = -1; aide.scale = 0.95; aide.place(7, 3.7, -1.2); aide.face = -1;
    crowd(w, Math.min(12, g.all.length + 4), { x0: -11, x1: 1, z: -3.5, rows: 2, scale: 0.7, art: g.all.filter(q => q !== p && q.d).map(q => q.d!) });
    const u = w.puppet(p, p.look); u.scale = 2.05; u.place(-4.4, 0.8, 1.4); u.face = 1; u.mood = 'brace'; w.tag(u, p.name, { c: p.c, size: 1.2 });
    w.look({ x: 0, y: 4.6, z: 18, lx: 0, ly: 4.5, lz: 0, fov: 35 }, 0);
  })()]);
  await g.hud.open(); g.sound.music('tension'); await g.say('objection', { p, now: true });
  const u = g.puppet(p); g.play('stamp'); w.shake(0.25);
  g.pads({ k: 'pick', ask: `Did it count? Listen to ${p.name}`, cols: 1, opts: [{ t: 'It counted', c: '#23994a' }, { t: 'It did NOT count', c: '#d8392f' }], change: true, end: g.ms + 13500 }, jury);
  g.rest('SPEAK!', [p], 'Out loud. Convince the room!'); g.fx(p, { m: 'SPEAK!', sub: 'Convince the room!', v: [200, 60, 200], ms: 1500 });
  g.hud.prompt('Did it count?', `${p.name} has ten seconds to convince you`);
  let k = 0; g.during((dt, t) => { k -= dt; if (k < 0) { k = g.rng.range(0.35, 0.9); u.punch(0.22); u.jolt(g.rng.range(-0.3, 0.3)); u.mood = g.rng.pick(['flail', 'brace', 'cheer', 'sad'] as const); u.face = g.rng.chance(0.3) ? -1 : 1; g.play('squeak', { vol: 0.35, rate: g.rng.range(0.7, 1.4) }); } u.x = -4.4 + Math.sin(t * 3.1) * 0.5; });
  void g.say('objection.plead', { now: true }).catch(() => {});
  await Promise.all([g.gather({ secs: 13, who: jury, done: q => q.choice >= 0 }), g.wait(8)]);
  await g.wait(0.35); const no = jury.filter(q => q.choice === 1).length, yes = jury.filter(q => q.choice === 0).length, won = no > yes;
  g.rest('The judge has decided', g.all); g.hud.prompt(null); w.look({ x: 2.4, y: 4.4, z: 12.5, lx: 2.6, ly: 4, lz: 0 }, 1.4); await g.hush(1.7);
  g.play('stamp'); w.shake(0.5); void g.say(won ? 'objection.yes' : 'objection.no', { now: true }).catch(() => {});
  const tally = `${no} said no, ${yes} said yes`;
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
  return won;
}
