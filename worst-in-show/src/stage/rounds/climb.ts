import { clamp } from '../../shared/rng';
import type { Round } from '../game';
import { green } from '../world/sets';

/** The Grand Final. (First version: keeps the show running while the real one is built.) */
const climb: Round = {
  id: 'climb', name: 'The Climb', how: 'Tap to climb. Do not get custarded.', mood: 'chaos', thumb: 'btn', min: 2, max: 40, secs: 40, music: 'finale', light: 'day',
  set(g) { green(g.world, { width: 24 }); g.world.look({ x: 0, y: 6, z: 24, lx: 0, ly: 4, lz: 0, fov: 32 }, 0); },
  async play(g) {
    const h = new Map(g.players.map(p => [p, 0])); g.players.forEach((p, i) => { const u = g.puppet(p); u.scale = 0.8; u.place((i - (g.players.length - 1) / 2) * Math.min(1.8, 22 / g.players.length), 0, 0); }); g.world.tagAll(g.players);
    await g.countdown(); g.pads({ k: 'btn', mode: 'tap', label: 'CLIMB!', tone: '#23994a' });
    await g.loop(() => { let top = 0; for (const p of g.players) { const v = h.get(p)! + p.taps * 0.12; p.taps = 0; h.set(p, v); const u = g.puppet(p); u.y = v; u.mood = 'run'; u.vx = 3; top = Math.max(top, v); } return top > 9; });
    const order = g.rank(h); g.hit(g.puppet(order[0]![0]!), 3); g.play('win'); await g.wait(clamp(1.5, 0, 3)); g.finish({ order, best: 'First to the top' });
  },
};
export default climb;
