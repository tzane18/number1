import type { Lines } from '../../content/lines';
import { damp } from '../../shared/rng';
import type { Game } from '../game';
import type { Player } from '../players';
import { slab } from '../world/kit';
import type { Puppet } from '../world/puppet';
import { green } from '../world/sets';

/** What the show tells the green about while people arrive. */
export interface Lobby { /** somebody has drawn, or drawn again */ drawn(p: Player): void; gone(p: Player): void; renamed(): void; /** somebody tapped their creature on the phone */ tap(p: Player): void }
export const lobbyLines: Lines = {};

/** The green before the show, where everybody lands. The panel with the code covers the left third, so everybody gathers right of centre. `g.all` is who is here, and it changes. */
export function lobby(g: Game): Lobby {
  const w = g.world, sound = g.sound, rng = g.rng;
  w.light('day'); sound.music('lobby'); green(w, { width: 24 });
  w.look({ x: -2.4, y: 6.4, z: 25, lx: -3.1, ly: 3.7, lz: 0, fov: 31 }, 0);
  const spots = new Map<Player, { x: number; y: number; z: number }>(), hop = new Map<Puppet, { v: number }>();
  // hay bales to stand on, so the back row can see (and be seen)
  for (let r = 1; r < 4; r++) for (let i = 0; i < 6; i++) { const b = slab(2.95, 1.15 * r, 1.7, (i + r) % 2 ? '#e2bd62' : '#d8b055'); w.add(b, -5.2 + i * 3.02 + (r % 2) * 0.5, 0, 3.4 - r * 1.9); }
  const place = () => {
    const l = g.all.filter(p => w.puppetOf(p)), n = l.length, [per, sc] = n <= 4 ? [4, 1.8] : n <= 10 ? [5, 1.38] : n <= 18 ? [6, 1.12] : n <= 24 ? [8, 0.9] : [10, 0.8];
    l.forEach((p, i) => { const r = Math.floor(i / per), c = i % per, inRow = Math.min(per, n - r * per); spots.set(p, { x: 2.5 + ((c - (inRow - 1) / 2) * 16.4) / Math.max(per, 3.4) + (r % 2) * 0.5, y: r * 1.15, z: 3.7 - r * 1.9 }); w.puppetOf(p)!.scale = sc; });
    w.tagAll(l, 30);
  };
  const enter = (p: Player) => { if (!p.d) return; const had = w.puppetOf(p), at = had ? { x: had.x, y: had.y, z: had.z } : null; const u = w.puppet(p, p.look); hop.set(u, { v: at ? 6 : 0 }); place(); const s = spots.get(p)!; if (at) u.place(at.x, at.y, at.z); else { u.place(s.x, 13, s.z); u.mood = 'flail'; sound.play('whoosh'); } };
  const tap = (p: Player) => { const u = w.puppetOf(p), k = u && hop.get(u); if (u && k && u.y < (spots.get(p)?.y ?? 0) + 0.05) { k.v = 7.5; u.punch(0.2); sound.play('boing', { vol: 0.5, rate: 0.8 + (p.slot % 8) * 0.09 }); } };
  for (const p of g.all) enter(p);
  let next = 6, chat = 14;
  w.every((dt, t) => {
    if (t > chat) { chat = t + rng.range(20, 32); if (!g.talk.busy) void g.talk.say(spots.size > 11 && rng.chance(0.3) ? 'lobby.full' : 'lobby.idle').catch(() => {}); }
    for (const [p, s] of spots) {
      const u = w.puppetOf(p); if (!u) continue; const k = hop.get(u); if (!k) continue;
      const ox = u.x; u.x = damp(u.x, s.x, 3, dt); u.z = damp(u.z, s.z, 3, dt); u.vx = (u.x - ox) / Math.max(dt, 1e-3);
      k.v -= 24 * dt; u.y += k.v * dt; u.vy = k.v;
      if (u.y <= s.y && k.v <= 0) { if (k.v < -9) { w.bits.burst('puff', u.x, s.y + 0.2, u.z + 0.3, 8); u.punch(-0.35); sound.play('land', { vol: 0.6 }); sound.ladder(g.all.indexOf(p), 0.35); w.shake(0.12); } else if (k.v < -3) u.punch(-0.12); u.y = s.y; k.v = 0; u.vy = 0; u.mood = Math.abs(u.vx) > 0.8 ? 'run' : p.on || p.bot ? 'idle' : 'sad'; } else if (u.mood !== 'flail') u.mood = 'air';
    }
    if (t > next && spots.size) { next = t + rng.range(1.2, 3); const l = [...spots.keys()].filter(p => p.bot || rng.chance(0.2)); if (l.length) tap(rng.pick(l)); }
  });
  return { drawn: enter, renamed: place, tap, gone(p) { const u = w.puppetOf(p); if (u) { w.bits.burst('puff', u.x, 1, u.z, 14); hop.delete(u); w.removePuppet(u); } spots.delete(p); place(); } };
}
