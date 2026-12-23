import type { Input } from '../../shared/proto';
import { clamp, damp, lerp, plural } from '../../shared/rng';
import type { Game, Round } from '../game';
import type { Player } from '../players';
import type { Puppet } from '../world/puppet';
import { makeBand } from './_chairs_band';
import { build, chair, LURES, REAL, SEATS, type Chair, type Stage } from './_chairs_set';

/**
 * Musical Chairs on a giant gramophone. Tap when the music stops: the quickest honest taps get the chairs.
 * The record throws the others onto the losers' bench, where they hide whoopee cushions for the next go.
 */
type State = 'prance' | 'fallen' | 'dive' | 'seated' | 'tumble' | 'arc' | 'bench' | 'gone' | 'stand';
interface Arc { x0: number; y0: number; z0: number; x1: number; y1: number; z1: number; h: number; t: number; T: number; spin: number; then: () => void }
interface Sitter {
  p: Player; u: Puppet; st: State; a: number; x: number; y: number; z: number; vx: number; vy: number; vz: number; sp: number; arc: Arc | null;
  /** milliseconds after the silence, null until they tap */ T: number | null; until: number; armed: number; at: Chair | null; side: number; granted: boolean; bounced: boolean;
  early: number; blown: number; seats: number; sum: number; best: number; slow: number; out: number; seat: number; think: number; pop: number; dizzy: number; alive: boolean; /** who hid the cushion */ foe: string; was: number; /** the furniture at their worst moment, put back for the replay */ how: number; then: { q: Chair; x: number; z: number }[]; sc: number; plat: number;
}

const GRACE = 385; // how late a tap may arrive and still count
let S: Stage, chairs: Chair[] = [], throne: Chair, sc0 = 1, lane0 = 4;

const scaleFor = (n: number) => (n > 22 ? 0.82 : n > 14 ? 0.92 : n > 9 ? 1.02 : n > 5 ? 1.14 : 1.26);
const ringFor = (c: number, s: number) => (c <= 1 ? 0 : c === 2 ? 0.95 * s : Math.max(1.35 * s, (c * 1.5 * s) / (Math.PI * 2)));
const laneFor = (n: number, c: number, s: number) => Math.max(3.1 * s, ringFor(c, s) + 2 * s, (n * 1.3 * s) / (Math.PI * 2));
/** how many chairs in each go */
function plan(n: number): number[] {
  if (n <= 5) return n === 2 ? [1, 1, 1, 1] : [n - 1, n - 1, Math.max(1, n - 2), 1];
  const K = n <= 14 ? 4 : 5; return Array.from({ length: K }, (_, i) => Math.max(1, Math.ceil(n ** (1 - (i + 1) / K) - 0.001)));
}

const chairsRound: Round = {
  id: 'chairs', name: 'Musical Chairs', how: 'Tap to sit when the music stops.', mood: 'nerve', thumb: 'btn', min: 2, max: 40, secs: 65, music: 'chairs', light: 'day',
  lines: {
    'chairs.title': [{ w: 'R', t: 'Musical Chairs. The oldest blood sport of them all.' }, { w: 'R', t: 'I lost a cousin to this game.' }, { w: 'D', t: 'So many bottoms. So few chairs.' }, { w: 'R', t: 'Kindly warm up your bottoms.' }],
    'chairs.early': [{ w: 'R', t: '{p} has sat on nothing at all.' }, { w: 'R', t: 'The band is still playing, {p}.' }, { w: 'D', t: 'There was no chair there, sweetheart!' }, { w: 'R', t: 'A bold seat on the floor from {p}.' }, { w: 'D', t: 'Oh, straight down on the tailbone!' }],
    'chairs.parp': [{ w: 'R', t: 'That was not the band.' }, { w: 'R', t: 'I shall pretend I did not hear {p}.' }, { w: 'D', t: 'Straight up the trumpet!' }, { w: 'R', t: 'Good heavens, {p}.' }, { w: 'D', t: 'Somebody open a window!' }],
    'chairs.heap': [{ w: 'R', t: 'We have more bottoms than chairs.' }, { w: 'D', t: 'That is not a chair, that is a person!' }, { w: 'R', t: 'Nowhere to sit for {p}.' }, { w: 'D', t: 'Look at that lovely heap!' }, { w: 'R', t: '{p} has been declined by the furniture.' }],
    'chairs.loo': [{ w: 'R', t: 'The smallest room goes to {p}.' }, { w: 'D', t: 'Somebody got the toilet!' }, { w: 'R', t: 'Do wash your hands, {p}.' }],
    'chairs.share': [{ w: 'D', t: 'Two on one chair! How cosy!' }, { w: 'R', t: 'One cheek each. It is allowed.' }, { w: 'D', t: 'Room for a little one!' }],
    'chairs.nobody': [{ w: 'R', t: 'The music has stopped. Hello?' }, { w: 'D', t: 'Is anybody going to sit down?' }, { w: 'R', t: 'I have seen quicker furniture.' }],
    'chairs.last': [{ w: 'R', t: 'One throne. Nobody breathe.' }, { w: 'D', t: 'Just one chair left, and it is a beauty!' }, { w: 'R', t: 'My own chair. Do be careful with it.' }],
    'chairs.back': [{ w: 'D', t: 'The record is going backwards!' }, { w: 'R', t: 'Somebody has wound it the wrong way.' }, { w: 'D', t: 'Everybody turn around!' }],
  },

  set(g) {
    const n = g.players.length, c = plan(n)[0]!; sc0 = scaleFor(n); lane0 = laneFor(n, c, sc0);
    S = build(g, lane0 + 1.15 * sc0, n > 5 ? n : 0, benchScale(n));
    const loo = g.rng.int(0, Math.min(c, 5) - 1); chairs = Array.from({ length: Math.max(c, 2) }, (_, i) => chair(i === loo && n > 2 ? 'loo' : i % 3 === 1 ? 'arm' : 'wood', i + 1, SEATS[i % SEATS.length]!));
    throne = chair('throne', 1, '#f5b52e'); throne.away = true; throne.o.visible = false;
    for (const q of [...chairs, throne]) { q.o.scale.setScalar(sc0); g.world.set.add(q.o); }
    g.world.spread(S.R + 6); const d = S.R * 3.1 + 5; g.world.look({ x: -d * 0.32, y: d * 0.5, z: d, lx: 0, ly: 1.4, lz: -1, fov: 31 }, 0);
  },

  async play(g) {
    const w = g.world, n = g.players.length, cosy = n <= 5, goes = plan(n), band = makeBand(g);
    const fs: Sitter[] = g.players.map((p, i) => ({ p, u: w.puppet(p), st: 'prance', a: (i / n) * Math.PI * 2, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, sp: 0, arc: null, T: null, until: 0, armed: 0, at: null, side: 0, granted: false, bounced: false, early: 0, blown: 0, seats: 0, sum: 0, best: Infinity, slow: 0, out: 0, seat: -1, think: 0, pop: 0, dizzy: 0, alive: true, foe: '', was: 0, how: 0, then: [], sc: 1, plat: 1 }));
    const of = new Map(fs.map(f => [f.p, f])), living = () => fs.filter(f => f.alive), sittable = () => live;
    let live: Chair[] = [], sc = sc0, lane = lane0, dir = 1, omega = 0, wantOmega = 0, playing = false, stop = 0, open = false, spinUp = 0, plat = 1, wantPlat = 1, benched = 0, go = 0, shared = 0, honk = 0, stopped = 0, beatPop = 0, over = false;
    let sign: { m: import('three').Mesh; t: number; T: number } | null = null, spokeEarly = 0;
    const Y = 0.2; // height of the middle platform

    let told = 0; const tell = (text: string, secs = 2) => { const k = ++told; g.hud.prompt(text, undefined, true); g.later(secs, () => { if (k === told) g.hud.prompt(null); }); };
    // ------------------------------------------------ furniture
    const layout = (c: number, final: boolean) => {
      live = final ? [throne] : chairs.slice(0, c); const r = ringFor(live.length, sc), turn = live.length === 2 ? 0 : -Math.PI / 2 + (live.length % 2 ? Math.PI / live.length : 0.2);
      live.forEach((q, i) => { const a = turn + (i / live.length) * Math.PI * 2; q.tx = Math.cos(a) * r; q.tz = Math.sin(a) * r; if (q.away) { q.away = false; q.o.visible = true; q.x = q.tx; q.z = q.tz; q.hop = -1; } else q.hop = 0.001; q.by = []; q.cushion.visible = false; q.puff = 0; });
      for (const q of [...chairs, throne]) if (!live.includes(q) && !q.away) { q.away = true; q.hop = 0.001; q.tx = (q.x >= 0 ? 1 : -1) * (S.R + 14); q.tz = q.z - 5; }
      wantPlat = Math.max(1.35 * sc, r + 0.95 * sc);
    };
    const seatOf = (f: Sitter, q: Chair) => ({ x: q.x + f.side * 0.42 * sc, y: Y + (q.seat - 0.05) * sc, z: q.z + 0.14 * sc });

    // ------------------------------------------------ bodies
    const fly = (f: Sitter, x: number, y: number, z: number, h: number, T: number, spin: number, then: () => void, st: State = 'arc') => { f.st = st; f.arc = { x0: f.x, y0: f.y, z0: f.z, x1: x, y1: y, z1: z, h, t: 0, T, spin, then }; f.sp = Math.atan2(Math.sin(f.sp), Math.cos(f.sp)); };
    const floorOf = (f: Sitter) => -(0.53 + f.u.h * 0.42 - f.u.w * 0.5) * f.u.scale;
    const knock = (f: Sitter, from: { x: number; z: number }, v: number) => { const a = Math.atan2(f.z - from.z || 0.6, f.x - from.x || g.rng.range(-0.5, 0.5)) + g.rng.range(-0.5, 0.5); f.st = 'tumble'; f.arc = null; f.vx = Math.cos(a) * v / f.p.body.heft; f.vz = Math.sin(a) * v * 0.8 / f.p.body.heft; f.vy = g.rng.range(5, 7.5); f.bounced = true; f.u.punch(-0.35); };
    const oops = (f: Sitter, how: number) => { if (how < f.how) return; f.how = how; f.then = live.map(q => ({ q, x: q.tx, z: q.tz })); f.sc = sc; f.plat = wantPlat; g.moment(f.p, how); };
    const sit = (f: Sitter, q: Chair) => {
      f.st = 'seated'; f.at = q; f.arc = null; f.sp = 0; const s = seatOf(f, q); f.x = s.x; f.y = s.y; f.z = s.z; f.u.punch(-0.42); q.shake = 0.5; g.play('land', { pan: f.x / 9 }); g.play('squeak', { vol: 0.5, pan: f.x / 9 }); w.bits.burst('puff', f.x, f.y - 0.3 * sc, f.z + 0.3, 4, { speed: 3, up: 0.8, size: 0.26, life: 0.7 });
      if (q.kind === 'loo') { w.bits.burst('drop', f.x, f.y, f.z + 0.3, 12, { colours: ['#6cc3e6', '#bfe8f7'], speed: 2.5, up: 5 }); g.play('splash', { vol: 0.6 }); }
      g.fx(f.p, { m: q.kind === 'loo' ? 'You got the toilet!' : 'Got a seat!', f: '#23994a', v: [30, 40, 30], s: 'pop', ms: 1300 }); g.up(f.p, { lock: true, label: 'Seated!', sub: q.kind === 'loo' ? 'It still counts' : 'Do not move' });
    };
    const dive = (f: Sitter) => {
      const taken = new Set(fs.filter(o => o !== f && (o.st === 'dive' || o.st === 'seated')).map(o => o.at)), free = sittable().filter(q => !taken.has(q)), pool = free.length ? free : sittable();
      const q = pool.slice().sort((a, b) => Math.hypot(a.x - f.x, a.z - f.z) - Math.hypot(b.x - f.x, b.z - f.z))[0]!; f.at = q; f.side = 0; const s = seatOf(f, q);
      f.u.punch(0.4); g.play('whoosh', { vol: 0.35, pan: f.x / 9 }); fly(f, s.x, s.y, s.z, 1.5 * sc, 0.62, 0, () => landed(f), 'dive');
    };
    const landed = (f: Sitter) => {
      const q = f.at!; if (f.granted) { sit(f, q); return; }
      // somebody is already in it, or will be: bounce off
      const sat = fs.find(o => o !== f && o.at === q && (o.st === 'seated' || o.st === 'dive')); if (sat) { sat.u.jolt(f.x > sat.x ? -0.4 : 0.4); sat.u.punch(-0.2); }
      f.at = null; g.play('boing', { pan: f.x / 9, vol: 0.8 }); g.hit({ x: f.x, y: f.y, z: f.z, tall: 1.4 * sc }, 1); knock(f, q, g.rng.range(4.5, 7)); oops(f, 1);
      g.fx(f.p, { m: 'No chair!', sub: 'Somebody was quicker', v: [90, 40, 40], s: 'hurt', ms: 1400 }); g.up(f.p, { lock: true, label: 'No chair!', sub: 'Too many bottoms' });
    };
    const early = (f: Sitter) => {
      f.early++; f.st = 'fallen'; f.arc = null; f.until = g.now + 1.35; f.pop = 0; f.u.punch(-0.5); f.dizzy = 0; w.bits.burst('puff', f.x, 0.3, f.z + 0.2, 7, { speed: 3 }); w.bits.burst('star', f.x, 1.6 * sc, f.z + 0.3, 5, { speed: 3 });
      g.play('thud', { pan: f.x / 9 }); g.play('squeak', { rate: 0.7, vol: 0.6 }); w.shake(0.08); oops(f, 1 + f.early * 0.5);
      g.fx(f.p, { m: 'Too soon!', sub: 'The music is still playing', f: '#e5342b', v: [120, 50, 60], s: 'hurt', ms: 1200 }); g.up(f.p, { lock: true, label: 'Ouch!', sub: 'Getting up again' }); if (n > 12) w.tag(f.u, f.p.name, { c: f.p.c, secs: 1.6 });
      if (g.now - spokeEarly > 9) { spokeEarly = g.now; g.play('laugh', { vol: 0.6 }); }
    };

    // ------------------------------------------------ thumbs
    g.onInput = (p: Player, i: Input) => {
      const f = of.get(p); if (!f || p.pad?.k !== 'btn' || i.v !== 1) return; const t = i.t ?? g.ms;
      if (f.st === 'seated' || f.st === 'dive' || f.st === 'tumble' || f.T !== null) return;
      if (g.now < f.armed || (!playing && !open)) { if (!f.p.bot) g.up(p, { lock: false }); return; }
      if (f.st === 'fallen') return;
      if (playing || t < stop) { early(f); return; }
      // nobody hears a silence faster than a sixth of a second, so a lucky guess gains nothing; long legs arrive a hair sooner
      f.T = Math.max(170, t - stop) - (p.body.stride - 1) * 110; dive(f);
    };
    g.botPlay = (p, _dt, send) => {
      const f = of.get(p); if (!f || p.pad?.k !== 'btn') return false;
      if (f.think && g.ms >= f.think && f.st !== 'fallen' && !p.pad.lock) { const t = f.think; f.think = 0; send({ v: 1, t }); } return true;
    };
    const tempt = (pull: number) => { for (const f of living()) if (f.p.bot && f.st === 'prance' && g.rng.chance((1.15 - f.p.bot.nerve) * pull)) f.think = g.ms + g.rng.range(240, 620); };
    const wake = () => { for (const f of living()) if (f.p.bot) { const b = f.p.bot; f.think = g.ms + 250 + (1 - b.speed) * 420 + Math.abs(g.rng.bell()) * 260 * (1.3 - b.skill) + (g.rng.chance(0.05) ? 1300 : 0); } };

    // ------------------------------------------------ signs in the horn
    const show = (text: string, secs: number) => { if (sign) sign.m.visible = false; const m = S.signs.get(text)!; m.visible = true; sign = { m, t: 0, T: secs }; };

    // ------------------------------------------------ every frame
    g.during((dt, t) => {
      const beat = band.tick(dt); if (beat) { beatPop = 1; if (band.beat % 4 === 0) w.bits.burst('note', S.mouth.x + g.rng.range(-1.4, 1.4), S.mouth.y + 0.6, S.mouth.z + 1.4, 1, { colours: ['#24305e', '#a5282f', '#fff3dd', '#ffc61a'], speed: 1.6, up: 3.5, dz: 1.3, gravity: -0.4, drag: 0.7, size: 0.62, life: 2 }); }
      beatPop = damp(beatPop, 0, 9, dt); const moving = band.on ? band.tempo : 0;
      omega = damp(omega, playing ? wantOmega * dir * clamp(moving, 0.2, 2) : spinUp, playing ? 6 : spinUp ? 3 : 22, dt); S.rec.rotation.y -= omega * dt;
      S.horn.scale.set(1 + beatPop * 0.03 * Math.min(1, moving) + honk * 0.16, 1 + beatPop * 0.03 * Math.min(1, moving) + honk * 0.16, 1 + honk * 0.1); honk = damp(honk, 0, 5, dt); S.crank.rotation.x += moving * dt * 5; S.arm.rotation.y = 0.12 * Math.sin(t * 0.3) + (playing ? Math.sin(t * 23) * 0.006 : 0);
      for (const u of S.judges) u.mood = playing ? 'dance' : over ? 'cheer' : 'idle';
      plat = damp(plat, wantPlat, 6, dt); S.plat.scale.set(plat, 1, plat); S.plat.position.y = Y;
      if (sign) { sign.t += dt; const k = clamp(sign.t * 9) * clamp((sign.T - sign.t) * 8), s = k * (1 + Math.sin(clamp(sign.t * 5) * Math.PI) * 0.18) * Math.max(1, S.R / 5.4); sign.m.scale.setScalar(Math.max(0.01, s)); sign.m.position.set(S.mouth.x, S.mouth.y - 1.15 * s, S.mouth.z + 0.4 + k * 1.2); sign.m.rotation.z = Math.sin(sign.t * 17) * 0.05; if (sign.t > sign.T) { sign.m.visible = false; sign = null; } }
      for (const q of [...chairs, throne]) {
        if (q.hop < 0) { q.hop = Math.min(0, q.hop + dt * 1.7); q.o.position.y = Y + (-q.hop) ** 2 * 13; if (q.hop === 0) { q.shake = 0.6; g.play('thud', { vol: q === throne ? 1 : 0.5, rate: q === throne ? 0.7 : 1 }); if (q === throne) { w.shake(0.3); w.bits.burst('puff', q.x, 0.4, q.z + 0.6, 14, { speed: 5 }); } } }
        else if (q.hop > 0) { q.hop = Math.min(1, q.hop + dt * (q.away ? 1.1 : 2.2)); const k = q.hop; q.x = lerp(q.x, q.tx, k * (q.away ? 0.12 : 0.3)); q.z = lerp(q.z, q.tz, k * (q.away ? 0.12 : 0.3)); q.o.position.y = Y + Math.sin(k * Math.PI) * (q.away ? 6 : 1.1); q.o.rotation.z = q.away ? k * 5 : 0; if (k >= 1) { q.hop = 0; q.x = q.tx; q.z = q.tz; q.o.position.y = Y; q.o.rotation.z = 0; if (q.away) q.o.visible = false; else q.shake = 0.3; } }
        q.shake = damp(q.shake, 0, 6, dt); q.o.position.x = q.x; q.o.position.z = q.z; q.o.scale.set(sc * (1 + q.shake * 0.14), sc * (1 - q.shake * 0.2), sc); if (!q.hop) q.o.rotation.z = Math.sin(t * 40) * q.shake * 0.08;
        if (q.cushion.visible) { const b = q.puff; q.cushion.scale.set(0.9 + b * 0.5, 0.24 + b * 0.85, 0.9 + b * 0.3); q.cushion.position.y = q.seat + 0.1 + b * 0.35; }
      }
      const al = living();
      for (const f of fs) {
        const u = f.u, px = f.x, pz = f.z, py = f.y; u.scale = damp(u.scale, f.st === 'bench' || (f.st === 'arc' && !f.alive) ? benchScale(n) : sc, 6, dt); let grounded = true;
        if (f.st === 'prance') {
          f.a += omega * dt; const tx = Math.cos(f.a) * lane, tz = Math.sin(f.a) * lane; f.x = damp(f.x, tx, 11, dt); f.z = damp(f.z, tz, 11, dt);
          f.pop = Math.max(0, f.pop - dt * 2.4); f.y = (playing ? Math.abs(Math.sin(band.beat * 0.5 * Math.PI + f.p.slot * 1.3 + t * 6)) * 0.24 * sc : 0) + Math.sin(f.pop * Math.PI) * 1.3 * sc; f.sp = damp(f.sp, playing ? Math.sin(t * 7 + f.p.slot) * 0.13 : 0, 10, dt);
          u.mood = f.pop > 0 ? 'flail' : playing ? (go > 1 && (f.p.slot + go) % 3 === 0 ? 'dance' : 'run') : Math.abs(omega) > 0.4 ? 'flail' : 'brace'; if (playing) u.face = -Math.sin(f.a) * omega > 0 ? 1 : -1;
        } else if (f.st === 'fallen') {
          f.a += omega * dt; f.x = damp(f.x, Math.cos(f.a) * lane, 11, dt); f.z = damp(f.z, Math.sin(f.a) * lane, 11, dt); f.y = 0; f.sp = damp(f.sp, 0, 10, dt); u.mood = g.now < f.until - 0.9 ? 'sit' : 'dizzy';
          if (g.now > f.until && (playing || open)) { f.st = 'prance'; f.armed = 0; if (f.alive && f.p.pad?.k === 'btn') { f.p.done = false; g.up(f.p, { lock: false, label: 'SIT!', sub: 'When the music stops' }); if (f.p.bot && open) f.think = g.ms + g.rng.range(150, 500); } }
        } else if (f.st === 'dive' || f.st === 'arc') {
          const a = f.arc!; a.t += dt; const k = clamp(a.t / a.T); if (f.st === 'dive' && f.at) { const s = seatOf(f, f.at); a.x1 = damp(a.x1, s.x, 14, dt); a.y1 = s.y + (f.granted ? 0 : 0.7 * sc); a.z1 = damp(a.z1, s.z, 14, dt); }
          f.x = lerp(a.x0, a.x1, k); f.z = lerp(a.z0, a.z1, k); f.y = lerp(a.y0, a.y1, k) + 4 * a.h * k * (1 - k); f.sp = a.spin ? f.sp + a.spin * dt : damp(f.sp, (a.x1 > a.x0 ? -1 : 1) * Math.sin(k * Math.PI) * 0.7, 14, dt); u.mood = f.st === 'dive' ? 'air' : 'flail'; u.face = a.x1 >= a.x0 ? 1 : -1; grounded = false; if (k >= 1) a.then();
        } else if (f.st === 'seated') { const s = seatOf(f, f.at!); f.x = s.x; f.z = s.z; f.y = s.y + f.at!.puff * 0.85 * sc; f.sp = damp(f.sp, f.at!.puff ? Math.sin(t * 38) * 0.07 * f.at!.puff : f.side * -0.14, 14, dt); u.mood = over ? 'cheer' : 'sit'; u.face = f.x > 0 ? -1 : 1; }
        else if (f.st === 'tumble' && playing && f.alive) f.st = 'prance';
        else if (f.st === 'tumble') {
          const fl = floorOf(f), r = Math.hypot(f.x, f.z), low = f.y <= fl + 0.02; f.x += f.vx * dt; f.z += f.vz * dt; f.vy -= 23 * dt; f.y += f.vy * dt;
          if (f.y < fl) { f.y = fl; if (f.vy < -4) { g.play('thud', { vol: 0.4, pan: f.x / 9 }); w.bits.burst('puff', f.x, 0.2, f.z, 4); u.punch(-0.25); } f.vy = f.vy < -3 ? -f.vy * 0.36 : 0; }
          if (low) { const k = Math.exp(-3.2 * dt); f.vx *= k; f.vz *= k; if (spinUp) { f.a = Math.atan2(f.z, f.x) + omega * dt; const q = Math.min(Math.max(r, S.R + 0.5), r + Math.abs(omega) * 0.4 * dt); f.x = Math.cos(f.a) * q; f.z = Math.sin(f.a) * q; } }
          // nobody lies in front of the people on the chairs
          if (low && !spinUp && f.z > 0 && Math.abs(f.x) < 2 * sc) f.x += (f.x < 0 ? -1 : 1) * 3.4 * dt;
          const rim = Math.min(S.R - 0.7, lane + 0.9 * sc); if (r > rim && !spinUp) { const k = damp(1, rim / r, 14, dt); f.x *= k; f.z *= k; }
          const lie = (f.p.slot % 2 ? 1 : -1) * 1.5; f.sp = low && Math.abs(f.vy) < 1 ? damp(f.sp, lie, 9, dt) : f.sp + (f.vx > 0 ? -7 : 7) * dt; u.mood = low && !spinUp ? 'dizzy' : 'flail';
          for (const o of fs) if (o !== f && o.st === 'tumble') { const dx = o.x - f.x, dz = o.z - f.z, d = Math.hypot(dx, dz) || 0.01; if (d < 0.7 * sc) { const m = (0.7 * sc - d) * 0.5 * Math.min(1, dt * 8); f.x -= (dx / d) * m; f.z -= (dz / d) * m; o.x += (dx / d) * m; o.z += (dz / d) * m; } }
          grounded = low;
        } else if (f.st === 'bench') { const b = S.bench(f.seat); f.x = b.x; f.z = b.z; f.y = b.y; f.sp = damp(f.sp, 0, 9, dt); u.mood = f.pop > 0 ? 'cheer' : 'sit'; f.pop = Math.max(0, f.pop - dt); u.face = f.x > 0 ? -1 : 1; }
        else if (f.st === 'stand') { f.y = damp(f.y, 0, 9, dt); f.sp = damp(f.sp, 0, 9, dt); u.mood = over ? 'cheer' : 'sad'; }
        u.visible = f.st !== 'gone'; u.x = f.x; u.y = f.y; u.z = f.z; u.spin = f.sp; const h = Math.max(dt, 1e-3); u.vx = clamp((f.x - px) / h, -14, 14); u.vz = clamp((f.z - pz) / h, -14, 14); u.vy = grounded ? 0 : clamp((f.y - py) / h, -14, 14);
      }

      // ---- who gets which chair. Nobody is told before every honest tap has had time to arrive
      if (open) {
        const order = al.filter(f => f.T !== null).sort((a, b) => a.T! - b.T!), c = live.length;
        order.forEach((f, i) => {
          if (f.granted || g.ms < stop + f.T! + GRACE) return;
          const near = order[c - 1], tie = i === c && c > 1 && shared < 2 && al.length > c + 1 && !!near && f.T! - near.T! <= 50;
          if (i >= c && !tie) return;
          const taken = new Set(order.filter(o => o !== f && o.granted).map(o => o.at)), free = live.filter(q => !taken.has(q)).sort((a, b) => Math.hypot(a.x - f.x, a.z - f.z) - Math.hypot(b.x - f.x, b.z - f.z));
          // a dead heat, or an honest tap that got lost in the post: two bottoms, one chair
          if (tie || !free.length) { const host = tie ? near! : order.filter(o => o !== f && o.granted).pop()!; shared++; f.granted = true; f.at = host.at; host.side = -1; f.side = 1; void g.say('chairs.share', { p: f.p }).catch(() => {}); tell(`${host.p.name} and ${f.p.name} share!`); if (f.st === 'tumble') dive2(f, host.at!); return; }
          f.granted = true; if (!f.at || taken.has(f.at)) f.at = free[0]!;
          if (f.st === 'tumble') dive2(f, f.at);
        });
      }
    });
    const dive2 = (f: Sitter, q: Chair) => { f.at = q; const s = seatOf(f, q); f.sp = 0; fly(f, s.x, s.y, s.z, 1.8 * sc, 0.6, 0, () => landed(f), 'dive'); };
    const benchIt = (f: Sitter, delay = 0) => { f.alive = false; if (!f.out) f.out = go * 100; f.seat = benched++; g.later(delay, () => { const b = S.bench(f.seat); g.play('whoosh', { vol: 0.5, pan: f.x / 9 }); fly(f, b.x, b.y, b.z, 4 + g.rng.range(0, 2.4), 0.95, g.rng.range(7, 12) * (f.x > 0 ? -1 : 1), () => { f.arc = null; f.st = 'bench'; f.u.punch(-0.4); w.untag(f.u); w.tag(f.u, f.p.name, { c: f.p.c, secs: 2.4, size: 0.75 }); g.play('land', { vol: 0.5, pan: f.x / 9 }); }); }); };

    const shoot = (secs: number) => { const more = S.R - lane, d = Math.max(15, lane * 2.8 + 5.3 * sc + more * 0.45); w.look({ x: 0, y: 1.6 + d * 0.4, z: d * 0.93, lx: 0, ly: 1.35 + lane * 0.12, lz: -lane * 0.22 - more * 0.2, fov: 33 }, secs); };
    const stars = (f: Sitter) => f.p.name + (f.seats ? ' ' + '★'.repeat(Math.min(6, f.seats)) : '');
    const label = () => { const al = living(); if (al.length <= 12) for (const f of al) w.tag(f.u, cosy ? stars(f) : f.p.name, { c: f.p.c, size: al.length > 8 ? 0.85 : 1 }); };

    // ------------------------------------------------ curtain up
    fs.forEach(f => { f.x = Math.cos(f.a) * lane; f.z = Math.sin(f.a) * lane; f.u.scale = sc; f.u.place(f.x, 0, f.z); });
    plat = wantPlat; layout(goes[0]!, false); for (const q of live) { q.x = q.tx; q.z = q.tz; q.hop = 0; q.o.position.set(q.x, Y, q.z); }
    w.tagAll(g.players, 12); shoot(2.6);
    const t0 = g.now; let rematch = false; lost.clear();

    for (let i = 0; i < goes.length; i++) {
      go++; const final = i === goes.length - 1, al = living(), c = final ? 1 : Math.min(goes[i]!, al.length - 1);
      if (al.length < 2) break;
      if (go > 1) { sc = scaleFor(al.length); lane = laneFor(al.length, c, sc); layout(c, final); shoot(1.2); g.play('slide'); label(); }
      al.forEach(f => { f.T = null; f.at = null; f.side = 0; f.granted = false; f.bounced = false; f.think = 0; f.a = f.st === 'prance' && go === 1 ? f.a : 0; f.armed = g.now + 0.7; });
      if (go > 1) { const by = al.map(f => ({ f, a: Math.atan2(f.z, f.x) })).sort((a, b) => a.a - b.a), a0 = by[0]!.a; by.forEach((q, k) => { q.f.a = a0 + (k / by.length) * Math.PI * 2; }); for (const f of al) { if (f.st === 'seated' || f.st === 'stand') { const f0 = f; fly(f, Math.cos(f.a) * lane, 0, Math.sin(f.a) * lane, 1.2 * sc, 0.5, 0, () => { f0.arc = null; f0.st = 'prance'; }); } else if (f.st !== 'arc') f.st = 'prance'; } }
      told++; g.hud.prompt(final ? 'One chair. One bottom.' : `${plural(al.length, 'bottom')}, ${plural(c, 'chair')}`, go === 1 ? 'Sit when the music stops' : undefined, true);
      if (final) { g.play('sting'); if (!rematch) void g.say('chairs.last').catch(() => {}); await g.wait(rematch ? 0.8 : 1.5); }

      // ---- phones: dancers get the button, everybody else gets revenge
      const ghosts = fs.filter(f => !f.alive), rig = final ? 0 : cosy ? (go > 1 && c > 1 ? 1 : 0) : c >= 7 ? 2 : c >= 3 && go > 1 ? 1 : 0;
      const button = (f: Sitter) => g.pad(f.p, { k: 'btn', mode: 'once', label: 'SIT!', sub: 'When the music stops', tone: f.p.c, note: final ? 'This is for the throne' : go === 1 ? 'Not before!' : undefined });
      const revenge = cosy && rig ? fs.filter(f => lost.has(f)) : []; for (const f of al) if (!revenge.includes(f)) button(f);
      const cushionPad = { k: 'pick' as const, ask: 'Hide a whoopee cushion!', opts: live.map(q => ({ t: q.kind === 'loo' ? `${q.no} (toilet)` : `Chair ${q.no}`, c: q.c })), cols: live.length > 8 ? 3 : live.length > 2 ? 2 : 1 };
      if (rig) for (const f of [...ghosts, ...revenge]) g.pad(f.p, cushionPad); else if (ghosts.length) for (const f of ghosts) g.pad(f.p, { k: 'pick', ask: final ? 'Who gets the throne?' : 'Who will get a chair?', opts: al.slice(0, 9).map(q => ({ t: q.p.name, d: al.length <= 4 ? q.p.d ?? undefined : undefined, c: q.p.c })), cols: al.length <= 4 && al.length > 1 ? 1 : 2 });

      // ---- the band
      for (let k = 0; k < 8 && g.talk.busy; k++) await g.wait(0.15);
      const tempo = 0.94 + go * 0.07; dir = go === 3 ? -dir : dir; wantOmega = 0.5 + go * 0.06 + 1.1 / lane; playing = true; band.start(tempo);
      if (go === 1) { await g.wait(0.2); }
      const brisk = n > 14 ? 0.86 : 1, M = brisk * (final ? g.rng.range(6, 7.4) : go === 1 ? g.rng.range(4.6, 5.8) : g.rng.range(4.2, 6.6)), fakes = go === 1 ? 0 : go === 2 ? 1 : 2, kit = g.rng.shuffle(go === 2 ? ['skip', 'word'] : ['skip', 'word', 'wind', 'goose']).slice(0, fakes), begin = g.now;
      if (go === 3) { band.scratch(0.5); if (!final) void g.say('chairs.back').catch(() => {}); }
      if (revenge.length) { await g.loop(() => g.now - begin > 3 || revenge.every(f => f.p.done)); for (const f of revenge) { if (f.p.choice >= 0) live[f.p.choice]?.by.push(f.p.slot); button(f); f.armed = g.now + 0.8; } }
      const from = Math.max(1.5, g.now - begin + 0.9); let hidden = false;
      for (let k = 0; k < kit.length; k++) {
        const at = begin + from + ((M - from) * (k + g.rng.range(0.25, 0.6))) / (kit.length + 0.35); await g.wait(Math.max(0.35, at - g.now)); if (!hidden) { g.hud.prompt(null); hidden = true; }
        const f = kit[k]!;
        if (f === 'skip') { band.gap(0.3); band.scratch(0.45); g.play('bubble', { vol: 0.8 }); w.shake(0.14); S.rec.position.y = 0.12; g.later(0.12, () => { S.rec.position.y = 0; }); for (const q of living()) if (q.st === 'prance') q.pop = 1; tempt(0.3); }
        else if (f === 'word') { show(g.rng.pick(LURES), 0.95); honk = 1; g.play('horn', { vol: 0.5, rate: 1.3 }); tempt(0.3); }
        else if (f === 'wind') { g.play('creak', { vol: 0.7 }); for (const s of [0.8, 0.6, 0.42, 0.3]) { band.bend(tempo * s); await g.wait(0.24); } tempt(0.34); await g.wait(0.35); band.bend(tempo * 1.12); g.play('stretch', { vol: 0.6 }); }
        else { const u = S.goose; u.visible = true; u.mood = 'flail'; honk = 1; for (const k2 of [0, 0.22, 0.44]) g.play('horn', { rate: 1.7, vol: 0.55, delay: k2 }); const y0 = S.mouth.y - 1.8; g.during((_, t) => { u.y = y0; u.x = S.mouth.x + Math.sin(t * 19) * 0.12; u.z = S.mouth.z - 0.6 + Math.sin(clamp(t / 1.1) * Math.PI) * 2.6; u.spin = Math.sin(t * 14) * 0.12; if (t > 1.1) { u.visible = false; return true; } return false; }); tempt(0.26); }
      }
      const end = begin + M; await g.wait(Math.max(kit.length ? 0.9 : 0.4, end - g.now)); g.hud.prompt(null);

      // ---- silence
      band.cut(); stop = g.ms; stopped = g.now; playing = false; open = true; wake(); honk = 0.7; show(REAL, 1.1);
      for (const f of ghosts) { if (rig && f.p.choice >= 0) live[f.p.choice]?.by.push(f.p.slot); }
      const bets = new Map(ghosts.filter(f => !rig && f.p.choice >= 0).map(f => [f, al[f.p.choice]!]));
      for (const f of ghosts) g.pad(f.p, { k: 'wait', msg: rig ? (f.p.choice >= 0 ? `Watch chair ${live[f.p.choice]!.no}!` : 'Look at the TV!') : bets.has(f) ? `Go on, ${bets.get(f)!.p.name}!` : 'Look at the TV!', up: true });
      let full = 0, nagged = false;
      await g.loop(() => {
        const t = g.now - stopped, seated = al.filter(f => f.st === 'seated').length; if (seated >= c && !full) full = g.now;
        if (!nagged && t > 1.7 && !al.some(f => f.T !== null)) { nagged = true; void g.say('chairs.nobody').catch(() => {}); }
        const waiting = al.filter(f => f.T === null), busy = al.some(f => f.st === 'dive' || (f.st === 'tumble' && f.vy !== 0)); if (busy) return t > 5;
        return (full > 0 && (!waiting.length || g.now > full + 0.9)) || t > (nagged ? 3.6 : 2.6);
      });
      open = false; await g.wait(0.05);
      // sleepers fill what is left, very slowly
      const spare = live.filter(q => !al.some(f => f.st === 'seated' && f.at === q)), dozy = g.rng.shuffle(al.filter(f => f.T === null)); for (const q of spare) { const f = dozy.pop(); if (!f) break; f.T = 9000; f.granted = true; f.at = q; const s = seatOf(f, q); fly(f, s.x, s.y, s.z, 0.7, 0.8, 0, () => { sit(f, q); w.bits.burst('zed', f.x, f.y + 1.6, f.z, 3, { speed: 1, up: 2, gravity: -0.5 }); }, 'arc'); }
      if (spare.length) await g.wait(1);
      let seated = al.filter(f => f.st === 'seated'), losers = al.filter(f => f.st !== 'seated').sort((a, b) => (a.T ?? 99999) - (b.T ?? 99999));
      for (const f of losers) { if (f.T === null) g.up(f.p, { lock: true, label: 'No chair!', sub: 'You never sat down' }); if (f.st !== 'tumble') f.st = 'stand'; f.slow = Math.max(f.slow, f.T ?? 9999); }
      for (const f of seated) if (f.T! < 9000) { f.sum += f.T!; f.best = Math.min(f.best, f.T!); }

      // a dead heat for the throne is settled by another go
      const top = al.filter(f => f.T !== null && f.T < 9000).sort((a, b) => a.T! - b.T!);
      if (final && !rematch && g.now - t0 < 58 && top.length > 1 && top[1]!.T! - top[0]!.T! <= 50) { rematch = true; const f = seated[0]!; g.hud.prompt('A dead heat!', 'Once more for the throne', true); g.play('gasp'); throne.puff = 0; knock(f, throne, 5); g.play('boing'); for (const q of al.slice()) if (!top.slice(0, 2).includes(q) && !cosy) benchIt(q, 0.2); await g.wait(1.6); lost.clear(); goes.push(1); continue; }

      if (al.length <= 12) for (const f of seated.slice(0, 1)) g.spot(f.p, cosy ? undefined : f.p.name, 1.4);
      const daft = al.filter(f => f.early > f.was).sort((a, b) => b.early - a.early)[0]; for (const f of al) f.was = f.early;
      const loo = seated.find(f => f.at?.kind === 'loo'), first = losers.find(f => f.st === 'tumble') ?? losers[0];
      if (!final) { if (daft && !g.talk.busy) void g.say('chairs.early', { p: daft.p }).catch(() => {}); else if (loo && go !== 3) void g.say('chairs.loo', { p: loo.p }).catch(() => {}); else if (first) void g.say('chairs.heap', { p: first.p }).catch(() => {}); }

      // ---- somebody is sitting on something
      if (rig) {
        const hot = g.rng.shuffle(live.filter(q => q.by.length && seated.some(f => f.at === q))).sort((a, b) => b.by.length - a.by.length).slice(0, Math.min(rig, losers.length));
        await g.wait(hot.length ? 0.9 : 0.3);
        const vs = hot.map(q => ({ q, v: seated.find(f => f.at === q)! })), one = vs.length === 1 ? vs[0]!.v : null;
        if (one) { const d = 9.5 + lane * 0.4; w.look({ x: one.x * 0.55, y: 5.2, z: one.z + d, lx: one.x * 0.8, ly: 2.2 * sc, lz: one.z, fov: 31 }, 0.55); }
        if (vs.length) {
          g.play('inflate'); for (const { q, v } of vs) { q.cushion.visible = true; q.puff = 0.02; g.fx(v.p, { v: [30, 30, 30, 30, 30, 30, 30], m: 'Uh oh', ms: 800 }); g.spot(v.p, undefined, 1.4); }
          await g.loop((_, t) => { for (const q of hot) q.puff = clamp(t / 0.85) ** 1.6; return t > 0.95; });
          w.slow = 0.5; g.later(0.45, () => { w.slow = 1; });
          for (const [k, { q, v }] of vs.entries()) {
            // the raspberry
            if (k) await g.wait(0.22); band.parp(1 + k * 0.4); q.puff = 0; q.cushion.visible = false; q.shake = 1; honk = 0.3; oops(v, 4); v.blown++; g.hit({ x: v.x, y: v.y, z: v.z, tall: 1 }, 2, '#ff5f9e'); w.bits.burst('puff', v.x, v.y + 0.3, v.z + 0.4, 22, { colours: ['#b7d66b', '#d6e88f', '#94bb52'], speed: 5, size: 0.62, life: 1.8 });
            g.fx(v.p, { m: 'PARP!', sub: 'Somebody hid a cushion', f: '#ff5f9e', v: [260, 60, 160], s: 'hurt', ms: 1700 }); const who = q.by.map(s => fs.find(f => f.p.slot === s)!).filter(Boolean); const own = who.length === 1 && who[0] === v; for (const s of who) { if (s !== v) g.bonus(s.p, 60, `You got ${v.p.name}`); if (s.st === 'bench') { s.pop = 1.8; if (who.length < 4) w.tag(s.u, s.p.name, { c: s.p.c, secs: 2.2, size: 0.9 }); } }
            v.foe = own ? 'their own cushion' : who.length > 1 ? `${who.length} relatives` : who[0]?.p.name ?? 'nobody'; if (!k) tell(vs.length > 1 ? `${v.p.name} and ${vs[1]!.v.p.name} sat on cushions!` : own ? `${v.p.name} sat on their own cushion!` : who.length > 1 ? `${who[0]!.p.name} and ${plural(who.length - 1, 'other')} got ${v.p.name}!` : `${v.foe} got ${v.p.name}!`, 2.6);
            v.at = null; v.granted = false; seated = seated.filter(f => f !== v);
            fly(v, S.mouth.x, S.mouth.y - 1, S.mouth.z + 0.4, 3.4, 1.05, 11, () => { v.arc = null; v.st = 'gone'; honk = 1.4; g.play('munch'); g.play('thud', { rate: 0.6 }); w.bits.burst('note', S.mouth.x, S.mouth.y, S.mouth.z + 1.5, 9, { speed: 5, up: 4, size: 0.5, colours: ['#24305e', '#a5282f', '#ffc61a'] }); });
          }
          shoot(0.7); await g.wait(1.0); void g.say('chairs.parp', { p: vs[0]!.v.p }).catch(() => {});
          // the empty chair goes to the quickest of the unlucky
          for (const { q } of vs) { const luck = losers.shift(); if (luck) { luck.granted = true; luck.T ??= 9000; dive2(luck, q); g.play('ooh', { vol: 0.6 }); g.fx(luck.p, { m: 'A free chair!', v: [40, 40, 40], s: 'chime', ms: 1300 }); seated.push(luck); } }
          await g.wait(1.1);
          // and the horn gives back what it cannot digest
          g.play('horn', { rate: 0.6 }); honk = 1.5;
          for (const { v } of vs) { losers.push(v); v.x = S.mouth.x; v.y = S.mouth.y - 0.8; v.z = S.mouth.z + 0.6; if (cosy) fly(v, g.rng.range(-1, 1) * lane, 0, lane * 0.9, 2.5, 0.95, 10, () => { knock(v, { x: 0, z: 0 }, 2); }); else benchIt(v); }
        }
      } else await g.wait(final ? 0.2 : 0.75);
      for (const q of live) q.by = [];
      for (const f of seated) f.seats += final && cosy ? 2 : 1;
      for (const [f, q] of bets) if (seated.includes(q)) { g.bonus(f.p, 50, `${q.p.name} did it`); f.pop = 1.4; }
      losers.sort((a, b) => (a.T ?? 99999) - (b.T ?? 99999)); if (!cosy) for (const f of losers) f.out = go * 100 - losers.indexOf(f);
      lost.clear(); for (const f of losers) lost.add(f);
      if (final) break;

      // ---- the record goes round at seventy eight and gets rid of everybody without a chair
      if (!cosy) {
        const off = losers.filter(f => f.alive); for (const f of off) if (f.st === 'stand') { f.st = 'tumble'; f.vx = f.vz = 0; f.vy = 3; }
        spinUp = 11 * dir; g.play('zap', { vol: 0.5 }); g.play('wind', { vol: 0.7 }); g.fx(off.map(f => f.p), { m: 'Wheee!', v: [40, 30, 40, 30, 40], ms: 900 });
        if (al.length > 12) for (const f of off) w.tag(f.u, f.p.name, { c: f.p.c, secs: 2.2, size: 0.72 });
        off.forEach((f, k) => benchIt(f, 0.55 + (k / Math.max(5, off.length)) * 0.6)); await g.wait(1.35); spinUp = 0; await g.wait(0.45);
      } else { label(); await g.wait(1); for (const f of losers) if (f.st === 'tumble' || f.st === 'gone') { f.sp = 0; } }
      if (living().length <= 1) break;
    }

    // ------------------------------------------------ the throne
    const score = (f: Sitter) => (cosy ? f.seats * 1e5 - f.sum / Math.max(1, f.seats) : f.out ? f.out : 1e6 - f.sum);
    const champ = [...fs].sort((a, b) => score(b) - score(a))[0]!; over = true;
    await g.hush(0.9);
    if (champ.at !== throne || champ.st !== 'seated') { for (const f of fs) if (f.at === throne && f !== champ) knock(f, throne, 5); champ.granted = true; dive2(champ, throne); await g.wait(0.75); }
    w.look({ x: 2.4, y: 4.6, z: 11.5, lx: 0, ly: 2.6, lz: 0, fov: 32 }, 0.8); g.hit(champ.u, 3, champ.p.c); g.play('win'); g.play('cheer'); w.bits.confetti(0, 8, 1, 13); w.tag(champ.u, champ.p.name, { c: champ.p.c, size: 1.4 }); g.fx(champ.p, { m: 'The throne is yours!', v: [60, 40, 60, 40, 160], s: 'win', ms: 2200 }); dir = 1; band.start(1.1); playing = true; wantOmega = 0.4; for (const f of fs) if (f.st === 'bench') f.pop = 9;
    await g.wait(2.1);
    const order = g.rank(p => score(of.get(p)!)), rest = fs.filter(f => f !== champ), by = (v: (f: Sitter) => number) => [...rest].sort((a, b) => v(b) - v(a))[0]!;
    const e = by(f => f.early), b = by(f => f.blown * 10 + f.out / 1000), z = by(f => Math.min(9999, f.slow)), secs = (z.slow / 1000).toFixed(1);
    const worst = e && e.early > 2 ? { p: e.p, why: `Sat on thin air ${e.early} times` } : b?.blown ? { p: b.p, why: b.blown > 1 ? `Blown up the horn ${b.blown} times` : b.foe.length < 18 ? `Blown up the horn by ${b.foe}` : 'Sat on a cushion, finished in the horn' } : e?.early ? { p: e.p, why: e.early > 1 ? 'Sat on thin air. Then did it again' : 'Sat down with great confidence on nothing' } : z.slow > 9000 ? { p: z.p, why: 'The music stopped. Nobody told the legs' } : { p: z.p, why: `Heard the silence ${secs} seconds later` };
    // the replay happens where it happened: put the furniture of that go back
    const bad = of.get(worst.p)!; if (bad.how) { for (const q of [...chairs, throne]) q.o.visible = false; for (const { q, x, z } of bad.then) { q.o.visible = true; q.o.position.set(x, Y, z); q.o.rotation.z = 0; q.o.scale.setScalar(bad.sc); } S.plat.scale.set(bad.plat, 1, bad.plat); }
    g.finish({ order, best: champ.best < 3000 ? `Fastest sit: ${(champ.best / 1000).toFixed(2)} seconds` : 'Dozed off in exactly the right place', worst });
  },
};
const benchScale = (n: number) => (n > 20 ? 0.66 : n > 11 ? 0.74 : 0.84);
const lost = new Set<Sitter>();
export default chairsRound;
