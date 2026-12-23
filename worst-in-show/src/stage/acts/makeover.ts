import { cleanDoodle } from '../../shared/doodle';
import type { Game } from '../game';
import type { Player } from '../players';
import { green } from '../world/sets';

/**
 * Half time. Everybody adds one thing to their creature, then shows it off.
 * `dress` puts the new drawing on the contestant (p.look) and changes how it performs (p.body).
 */
export async function makeover(g: Game, ps: Player[], dress: (p: Player) => void): Promise<void> {
  const w = g.world;
  await g.hud.close(); w.strike(); g.hud.clear(); w.light('day'); green(w, { width: 24 }); w.look({ x: 0, y: 5.4, z: 21, lx: 0, ly: 2.5, lz: 0, fov: 30 }, 0);
  g.sound.music('draw'); g.hud.title('The Makeover', 'Add one thing to your contestant.', 'Half time'); void g.talk.say('makeover', { now: true }).catch(() => {});
  const per = ps.length > 16 ? 10 : 8, sc = ps.length > 16 ? 0.72 : ps.length > 8 ? 0.85 : 1.1;
  const stand = (p: Player, i: number) => { const r = Math.floor(i / per), c = i % per, n = Math.min(per, ps.length - r * per), u = w.puppet(p, p.look); u.scale = sc; u.place((c - (n - 1) / 2) * 2.5 * sc + (r % 2) * 0.8, 0, 3 - r * 2.3); u.mood = 'idle'; return u; };
  ps.forEach(stand); w.tagAll(ps, 30); await g.wait(2.2); await g.hud.open();
  for (const p of ps) if (p.d) p.d = { s: p.d.s.slice(0, 120), e: p.d.e };
  g.hud.prompt('Add one thing!', 'A hat. Wings. A bigger bottom.');
  const out = await g.draw({ who: ps.filter(p => p.extra !== 'walk'), ask: 'Add one thing!', sub: 'It changes how they perform', secs: 25, under: p => p.d ?? undefined, eyes: false, keep: false, done: 'Lovely!' });
  g.hud.prompt(null);
  for (const [p, d] of out) { p.d = cleanDoodle({ s: d.s, e: p.d?.e ?? d.e }); dress(p); }
  let i = 0; for (const p of ps) { const u = stand(p, i); w.bits.burst('puff', u.x, 1, u.z + 0.3, 10); u.punch(0.4); g.sound.ladder(i, 0.4); u.mood = 'cheer'; w.tag(u, p.name, { c: p.c }); await g.wait(Math.min(0.14, 1.8 / ps.length)); i++; }
  void g.talk.say('makeover.done', { now: true }).catch(() => {}); await g.wait(3.2);
}
