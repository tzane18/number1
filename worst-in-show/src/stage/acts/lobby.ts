import type { Lines } from '../../content/lines';
import { clamp, damp } from '../../shared/rng';
import type { Game } from '../game';
import type { Player } from '../players';
import { arrivals, Jobs } from './_lobby_arrive';
import { lobbyLines as art } from './_lobby_art';
import { life } from './_lobby_life';
import { buildGreen, shot, span, TENT } from './_lobby_set';
import { Toy, type Body } from './_lobby_toy';

/** What the show tells the green about while people arrive. */
export interface Lobby { /** somebody has drawn, or drawn again */ drawn(p: Player): void; gone(p: Player): void; renamed(): void; /** somebody tapped their creature on the phone */ tap(p: Player): void; /** somebody pressed Start: everybody into the tent, in two and a half seconds */ ready?(): Promise<void> }
export const lobbyLines: Lines = art;

/**
 * The green before the show, where everybody lands. The panel with the code covers the left third, so everybody gathers right of centre.
 * `g.all` is who is here, and it changes. One verb, tap. Everything else people find out by themselves: heads can be stood on,
 * the ball stays up while somebody jumps, and the cow on the roof can be woken.
 */
export function lobby(g: Game): Lobby {
  const w = g.world, sound = g.sound, rng = g.rng;
  const set = buildGreen(g), jobs = new Jobs(), toy = new Toy(g, set), come = arrivals(g, toy, set, jobs);
  sound.music('lobby'); w.look(shot(1), 0);
  let t = 0, leaving = false, spoke = -20, zoom = 1;

  /** The commentary box speaks at most once in 25 seconds, and never over a welcome. */
  const say = (key: string, p?: Player) => { const last = g.talk.log[g.talk.log.length - 1]; if (leaving || t - spoke < 25 || g.talk.busy || (last && g.now - last.at < 4)) return false; spoke = t; void g.talk.say(key, { p }).catch(() => {}); return true; };
  const village = life(g, toy, set, jobs, say);
  const names = () => { for (const b of toy.bodies) if (b.st !== 'act' && b.nameAt === Infinity) toy.name(b); };

  // ---------------------------------------------------------------- people
  let queue = 0;
  const drawn = (p: Player) => {
    if (!p.d || leaving) return; const b = toy.of(p), before = w.puppetOf(p);
    if (b && before) { const o = { x: before.x, y: before.y, z: before.z, vx: before.vx, vy: before.vy, vz: before.vz, face: before.face, scale: before.scale, mood: before.mood }, u = w.puppet(p, p.look); Object.assign(u, o); u.place(o.x, o.y, o.z); b.u = u; if (b.st !== 'act') come.costume(b); else toy.name(b); return; }
    const u = w.puppet(p, p.look), was = toy.bodies.length, n = toy.add(p, u); u.visible = false; u.place(0, -20, 0); toy.seats(); u.scale = n.sc;
    // ten people may arrive at once: nobody waits, but they do not all fall in the same instant
    queue = Math.max(queue, t); n.at = t - queue; queue += g.all.length > 12 ? 0.16 : 0.24; come.next(n);
    if (toy.bodies.length !== was && [5, 7, 13, 19].includes(toy.bodies.length)) names();
  };
  const gone = (p: Player) => { const b = toy.of(p); if (!b) return; const u = b.u; w.bits.burst('puff', u.x, u.y + 1, u.z, 14); toy.drop(b); w.removePuppet(u); toy.seats(); names(); };

  // ---------------------------------------------------------------- what the village notices
  const records = () => set.score(toy.best.ball ? `${Math.floor(toy.best.ball)} seconds` : 'not yet', toy.best.tower ? `${toy.best.tower} high` : 'not yet', toy.best.who);
  toy.onBall = (_, record) => { if (record) { records(); g.play('win', { vol: 0.28 }); w.bits.burst('paper', toy.ball.x, 2, toy.ball.z, 30, { speed: 6, up: 9 }); if (toy.best.ball > 8) say('lob.ball'); } else g.play('deflate', { vol: 0.22 }); };
  toy.onTower = (n, record) => { const u = toy.tower.top!.u; g.play('ding', { vol: 0.3, rate: 0.8 + n * 0.08 }); w.bits.burst('star', u.x, u.y + u.tall, u.z + 0.3, 6 + n * 2, { speed: 4 }); if (record) { records(); if (n >= 4) { g.play('ooh', { vol: 0.35 }); say('lob.tower'); } } };
  toy.onFall = (n, who) => { if (n >= 4 && who) say('lob.fall', who); };

  // ---------------------------------------------------------------- house contestants have thumbs too
  const thumbs = new Map<Player, { at: number; left: number }>();
  const robots = () => { for (const b of toy.bodies) { if (!b.p.bot) continue; let k = thumbs.get(b.p); if (!k) thumbs.set(b.p, (k = { at: t + rng.range(2, 9), left: 0 })); if (t < k.at) continue; const still = (b.on || b.rider) && toy.tower.n >= 3; if (k.left <= 0) { if (still && rng.chance(0.82)) { k.at = t + rng.range(1, 3); continue; } k.left = rng.chance(0.55) ? 1 : rng.int(2, 5); } toy.tap(b.p); k.left--; k.at = t + (k.left > 0 ? rng.range(0.2, 0.3) : rng.range(2, 6) * (0.7 + toy.bodies.length * 0.05)); } };

  records();
  let chat = 16, serve = 7, cow = 0; const jumped = new Set<Body>();
  const Q = new URLSearchParams(location.search), eager = Number(Q.get('thumbs') ?? 0); village.force = Q.get('life') ?? undefined; come.only = Q.get('come') ?? undefined; t = Number(Q.get('late') ?? 0); if (Q.has('go')) jobs.later(Number(Q.get('go')), () => void self.ready!()); // TEMP
  for (const p of g.all) drawn(p);
  w.every(dt => {
    if (dt <= 0) return; t += dt; jobs.tick(dt); set.tick(dt, t); toy.tick(dt);
    if (leaving) return;
    village.tick(dt, t); robots(); for (const b of toy.bodies.slice(0, eager)) if (Math.random() < dt * 3) toy.tap(b.p); // TEMP
    if (t > chat) { chat = t + 6; if (toy.bodies.length && say(toy.bodies.length > 11 && rng.chance(0.25) ? 'lobby.full' : rng.chance(0.4) ? 'lobby.idle' : 'lob.idle')) chat = t + rng.range(27, 40); }
    // the ball turns up once somebody is here, and comes back when it has been left alone
    const s = toy.ball; if (!s.on && t > serve && toy.bodies.some(b => b.st !== 'act')) { toy.serve(span(s.z)[1] - 1.5, 8.5, -2.6, 1); g.play('whoosh', { vol: 0.3 }); } else if (s.on && s.rest > 7) { s.rest = 0; s.vy = 9.5; s.vx = clamp((toy.bodies.length ? rng.pick(toy.bodies).u.x : 2) - s.x, -4, 4) * 0.7; g.play('boing', { vol: 0.25, rate: 0.6 }); w.bits.burst('puff', s.x, 0.2, s.z, 6); }
    // enough people in the air at once and the cow turns over
    jumped.clear(); for (const b of toy.bodies) if (toy.t - b.hopAt < 0.7) jumped.add(b); if (t > cow && jumped.size >= Math.max(3, Math.ceil(toy.bodies.length * 0.45))) { cow = t + 7; set.stir(); }
    // stand back when something tall is going on
    const T = toy.tower.top, high = T ? T.u.y + T.u.tall + 1.6 : 0; zoom = damp(zoom, clamp(1 + (high - 9.6) / 13, 1, 1.55), 1.6, dt); w.chase(shot(zoom), 6);
  });

  const self: Lobby = { drawn, gone, renamed: names, tap: p => { if (!leaving) toy.tap(p); },
    ready() {
      leaving = true; const l = [...toy.bodies].sort((a, b) => b.hz - a.hz || Math.abs(a.u.x - TENT.x) - Math.abs(b.u.x - TENT.x)), n = Math.max(1, l.length), door = { x: TENT.x, y: TENT.y + 0.1, z: TENT.z + 0.75 }; g.play('cheer', { vol: 0.6 }); g.play('whistle', { vol: 0.35 });
      w.look({ x: TENT.x - 0.6, y: 6.2, z: 17.5, lx: TENT.x, ly: 4.1, lz: -4, fov: 31 }, 2);
      l.forEach((b, i) => {
        const u = b.u, from = 0.32 + (i / n) * 0.85, T = 0.72; b.st = 'act'; b.on = b.rider = null; b.at = 0; u.spin = 0; u.punch(0.3); w.untag(u); let x0 = 0, y0 = 0, z0 = 0, set1 = false, in1 = false;
        b.act = (_, s) => { if (s < from) { u.mood = 'cheer'; return false; } if (!set1) { set1 = true; x0 = u.x; y0 = u.y; z0 = u.z; u.face = door.x > x0 ? 1 : -1; u.vx = (door.x - x0) / T; } const k = clamp((s - from) / T); u.mood = k < 0.3 ? 'run' : 'air'; u.x = x0 + (door.x - x0) * k; u.z = z0 + (door.z - z0) * k; u.y = y0 + (door.y - y0) * k + Math.sin(k * Math.PI) * 2.4; u.spin = Math.sin(k * Math.PI) * -0.5 * u.face;
          if (k >= 1 && !in1) { in1 = true; set.bump(i % 2 ? 0.16 : -0.2); g.play(i % 3 ? 'pop' : 'squeak', { vol: 0.35, rate: 0.8 + (i % 5) * 0.12 }); w.bits.burst('puff', door.x, door.y + 1, door.z + 0.2, 3, { speed: 3 }); }
          if (in1) { const j = clamp((s - from - T) / 0.22); u.spin = 0; u.mood = 'flail'; b.sc = u.scale = Math.max(0.01, b.sc * (1 - j * 0.25)); u.z = door.z - j * 0.9; if (j >= 1) { u.visible = false; b.act = () => { u.visible = false; return false; }; } } return false; };
      });
      jobs.later(2.05, () => { set.bump(0.3); w.bits.confetti(); g.play('pop', { vol: 0.6, rate: 0.6 }); });
      return g.wait(2.4);
    } };
  return self;
}
