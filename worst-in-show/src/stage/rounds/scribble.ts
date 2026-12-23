import * as THREE from 'three';
import { inkBox, measure, type Doodle } from '../../shared/doodle';
import type { Input } from '../../shared/proto';
import { clamp, damp } from '../../shared/rng';
import { DOT, REGINALD } from '../../content/cast';
import type { Round } from '../game';
import type { Player } from '../players';
import { paint, slab } from '../world/kit';
import type { Mood, Puppet } from '../world/puppet';
import { BLANKS, continueIt, IDEAS, light, SCRIBBLES, TITLES } from './_scribble_art';
import { barrier, CHAIN, column, GOLDS, lavatory, marble, priceTag, rotunda, SEAT, Stains, wall, Work } from './_scribble_set';

/**
 * You Do the Rest. Everybody gets the same scribble and thirty five seconds to make it into something.
 * Then it is art: framed, titled, priced, pelted with tomatoes and voted on. One work goes to the museum,
 * one goes above the toilet, and nobody finds out whose is whose until the votes are in.
 */
const STUDIO = 0, BAY = 60, GAP = 25, LOO = -60, HALL = -120;
const WALLS: [string, string][] = [['#2f7f86', '#215f68'], ['#8d3f63', '#6c2c4b'], ['#d08a2e', '#a96a1c'], ['#4c5aa8', '#364284'], ['#4f8a4c', '#386a38']];
const NUM = ['No', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten', 'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen', 'Seventeen', 'Eighteen', 'Nineteen', 'Twenty'];
const votes = (n: number) => `${NUM[n] ?? n} ${n === 1 ? 'vote' : 'votes'}`;

interface Walker { p: Player; u: Puppet; tx: number; ty: number; tz: number; sc: number; base: Mood; hold: boolean; n: number }
interface Shot3 { o: THREE.Object3D; x0: number; y0: number; z0: number; x1: number; y1: number; z1: number; t: number; T: number; up: number; hit: () => void }
interface Entry { p: Player; d: Doodle; w: Work; bay: number; title: string; museum: number; loo: number; rank: number }

/** used scribbles, so that a second show tonight starts from something else */
let seen: number[] = [];
let start: Doodle = SCRIBBLES[0]!, big: Work, stains: Stains, reg: Puppet, dot: Puppet, loo: ReturnType<typeof lavatory>, hall: ReturnType<typeof rotunda>, bays = 1;

const scribble: Round = {
  id: 'scribble', name: 'You Do the Rest', how: 'Turn this scribble into something.', mood: 'art', thumb: 'draw', min: 3, max: 40, secs: 85, music: 'draw', light: 'theatre',
  lines: {
    'scribble.title': [{ w: 'R', t: 'I started this drawing. Then I became important.' }, { w: 'R', t: 'Art. The only sport where I am always right.' }, { w: 'D', t: 'I love art! I have touched so much of it.' }],
    'scribble.draw': [{ w: 'R', t: 'Silence, please. Somebody is having an idea.' }, { w: 'D', t: 'They are getting it everywhere, Reginald!' }, { w: 'R', t: 'I smell genius. Or glue.' }, { w: 'D', t: 'Do not lick the paint! Again!' }],
    'scribble.flip': [{ w: 'D', t: 'Oh! It was upside down the whole time!' }, { w: 'R', t: 'We have hung it upside down. Nobody panic.' }, { w: 'D', t: 'Oops. That way up!' }],
    'scribble.open': [{ w: 'R', t: 'Welcome to the gallery. Breathe through your nose.' }, { w: 'R', t: 'Behold. Art. Please hold all tomatoes. Or do not.' }, { w: 'D', t: 'I wore my good bow for this!' }],
    'scribble.work': [
      { w: 'R', t: 'Regret, with Legs. Four million pounds.' }, { w: 'R', t: 'Monday, from Behind. Nine hundred pounds.' }, { w: 'R', t: 'My Lawyer, as Soup. Two million pounds.' }, { w: 'R', t: 'The Potato Remembers. Six million pounds.' },
      { w: 'R', t: 'Uncle, Approaching. Forty pounds. Final offer.' }, { w: 'R', t: 'Portrait of a Sneeze. Seven million pounds.' }, { w: 'R', t: 'Damp Ambition. Eleven pounds.' }, { w: 'R', t: 'Grief, but Bouncy. Three million pounds.' },
      { w: 'R', t: 'What the Goose Knew. Nine million pounds.' }, { w: 'R', t: 'Love, after Lunch. Eight million pounds.' }, { w: 'R', t: 'Mother, at Speed. Five million pounds.' }, { w: 'R', t: 'I Heard a Noise. Twelve pounds.' },
    ],
    'scribble.museum': [{ w: 'R', t: 'The museum will take one. Choose wisely.' }, { w: 'D', t: 'Pick the one that made you feel something!' }, { w: 'R', t: 'Vote with your heart. Not your eyes.' }],
    'scribble.loo': [{ w: 'R', t: 'And one for the smallest room.' }, { w: 'D', t: 'You will see that one every single day!' }, { w: 'R', t: 'The most visited gallery in any house.' }],
    'scribble.names': [{ w: 'R', t: 'And now, the guilty parties.' }, { w: 'D', t: 'Oh! It was you! I knew it! I did not know it!' }, { w: 'R', t: 'Artists. Kindly own up.' }],
    'scribble.flush': [{ w: 'R', t: 'A moving tribute to {p}.' }, { w: 'D', t: 'That is what I call a splash!' }, { w: 'R', t: 'Do come back up, {p}.' }],
  },

  set(g) {
    const w = g.world, n = g.players.length; bays = Math.max(1, Math.ceil(n / 10));
    if (seen.length >= SCRIBBLES.length) seen = seen.slice(-2);
    for (let i = 0; i < 5; i++) g.rng.next(); const at = g.rng.pick(SCRIBBLES.map((_, i) => i).filter(i => !seen.includes(i))); seen.push(at); start = SCRIBBLES[at]!;
    // the studio: a spotless white room, for now
    wall(w, STUDIO, 40, '#fbf6ea', '#eadfc8'); marble(w, STUDIO, 40, '#fff8ea', '#e6d3b4'); for (const s of [-1, 1]) column(w, STUDIO + s * 11.4);
    big = new Work(null, start, 4.9, GOLDS[0]!, 4, { res: 640 }).hang(w, STUDIO, 6.1); big.rest = 0;
    stains = new Stains(w);
    // the gallery, a bay for every ten works
    for (let k = 0; k < bays; k++) { const [a, b] = WALLS[k % WALLS.length]!; wall(w, BAY + k * GAP, GAP, a, b); marble(w, BAY + k * GAP, GAP); }
    for (let k = 0; k <= bays; k++) column(w, BAY + (k - 0.5) * GAP);
    wall(w, BAY - GAP, GAP, ...WALLS[4]!); marble(w, BAY - GAP, GAP); wall(w, BAY + bays * GAP, GAP, ...WALLS[3]!); marble(w, BAY + bays * GAP, GAP);
    for (let k = 0; k < bays; k++) barrier(w, BAY + k * GAP - 10, BAY + k * GAP + 10, 3, 8);
    // the smallest room, and the grandest
    wall(w, LOO, 34, '#f7bfca', '#e79aac', { tiles: true, high: 20 }); marble(w, LOO, 34, '#ffffff', '#f08fa4'); loo = lavatory(w, LOO); hall = rotunda(w, HALL);
    reg = w.extra(REGINALD, '#1d1a26'); dot = w.extra(DOT, '#f56fae'); reg.scale = dot.scale = 1.35; for (const s of [-1, 1]) { const b = slab(2.6, 2.3, 1.8, s < 0 ? '#3f8f94' : '#d9708f', { raw: true }); w.add(b, STUDIO + s * 7.2, 0, 1.1); const t = slab(3, 0.25, 2.1, '#fffaf0', { raw: true }); w.add(t, STUDIO + s * 7.2, 2.3, 1.1); } reg.place(STUDIO - 7.2, 2.55, 1.3); dot.place(STUDIO + 7.2, 2.55, 1.3); reg.face = 1; dot.face = -1;
    // the artists wait in the wings and come running when the curtain opens
    g.players.forEach((p, i) => { const u = w.puppet(p), side = i % 2 ? 1 : -1; u.scale = 0.9; u.place(STUDIO + side * (11 + (i >> 1) * 0.5), 0, 4 + (i % 3) * 1.3); u.face = -side; });
    w.spread(17); w.look({ x: STUDIO, y: 6.4, z: 23.4, lx: STUDIO, ly: 4.4, lz: 0, fov: 30 }, 0);
  },

  async play(g) {
    const w = g.world, n = g.players.length, r = g.rng, walkers: Walker[] = [], flying: Shot3[] = [], works: Work[] = [big]; let star: Work | null = null, phase: 'draw' | 'show' | 'vote' | 'end' = 'draw', victim: Puppet | null = null;
    const say = (k: string, o = {}) => void g.say(k, o).catch(() => {});

    // ------------------------------------------------------------ people
    /** three rows of a choir that never rehearsed */
    const stand = (cx: number, o: { z?: number; wide?: number; steps?: number; sc?: number; split?: number } = {}) => {
      const rows = n <= 9 ? 1 : n <= 20 ? 2 : 3, per = Math.ceil(n / rows), wide = Math.min(o.wide ?? 15.5, per * 2.5);
      walkers.forEach((f, i) => { const j = i % rows, k = Math.floor(i / rows), m = Math.ceil((n - j) / rows); let x = m > 1 ? (k / (m - 1) - 0.5) * wide : 0; if (rows > 1) x += (j % 2 ? 0.25 : -0.25) * (wide / Math.max(1, m - 1)); if (o.split) x = Math.sign(x || (i % 2 ? 1 : -1)) * (o.split + Math.abs(x) * 0.52); f.tx = cx + x; f.tz = (o.z ?? 2.4) + j * 1.35; f.ty = (rows - 1 - j) * (o.steps ?? 0); f.sc = o.sc ?? (n <= 5 ? 1.3 : n <= 12 ? 1.05 : n <= 20 ? 0.9 : 0.78); });
    };
    g.players.forEach(p => { const u = w.puppet(p); walkers.push({ p, u, tx: 0, ty: 0, tz: 0, sc: 1, base: 'idle', hold: false, n: 0 }); });
    stand(STUDIO, { z: n <= 9 ? 2.6 : 3.8, steps: 0.15, wide: n <= 9 ? 12.5 : 13.5 }); walkers.sort((a, b) => a.u.x - b.u.x); stand(STUDIO, { z: n <= 9 ? 2.6 : 3.8, steps: 0.15, wide: n <= 9 ? 12.5 : 13.5 }); g.play('gallop', { vol: 0.5 }); w.tagAll(g.players, 12);
    const of = (p: Player) => walkers.find(f => f.p === p)!;

    // ------------------------------------------------------------ things in the air
    const ball = new THREE.SphereGeometry(0.2, 12, 9), leaf = new THREE.ConeGeometry(0.15, 0.12, 5), stem = new THREE.CylinderGeometry(0.03, 0.03, 0.8, 5);
    const make = (kind: 'paint' | 'tomato' | 'rose', hex: string) => { const o = new THREE.Group(), b = new THREE.Mesh(ball, paint(hex, 0.5)); b.castShadow = true; o.add(b); if (kind === 'tomato') { b.scale.set(1.35, 1.15, 1.35); const l = new THREE.Mesh(leaf, paint('#3b8f3e')); l.position.y = 0.24; o.add(l); } if (kind === 'rose') { b.scale.setScalar(1.05); const s = new THREE.Mesh(stem, paint('#2f7d3a')); s.position.y = -0.45; o.add(s); } return o; };
    const fling = (kind: 'paint' | 'tomato' | 'rose', hex: string, from: { x: number; y: number; z: number }, x: number, y: number, z: number, hit: () => void) => { if (flying.length > 80) return; const o = make(kind, hex); w.set.add(o); flying.push({ o, x0: from.x, y0: from.y, z0: from.z, x1: x, y1: y, z1: z, t: 0, T: r.range(0.42, 0.6), up: r.range(1.4, 2.8), hit }); };
    const inside = (k: Work, x: number, y: number, m = 0.4) => Math.abs(x - k.x) < k.size / 2 + m && Math.abs(y - k.y) < k.size / 2 + m;
    const smack = (u: Puppet, hex: string) => { u.flashColour.set(hex); u.flash = 0.85; u.punch(-0.3); u.jolt(r.chance(0.5) ? 0.5 : -0.5); };

    g.during(dt => {
      for (const f of walkers) {
        const u = f.u; if (f.hold) continue; const dx = f.tx - u.x, dz = f.tz - u.z, d = Math.hypot(dx, dz), s = Math.min(d / Math.max(dt, 1e-3), 3 + d * 3.2) * f.p.body.stride;
        u.scale = damp(u.scale, f.sc, 6, dt); u.y = damp(u.y, f.ty, 8, dt);
        if (d > 0.08) { u.vx = (dx / d) * s; u.vz = (dz / d) * s; const k = Math.min(1, (s * dt) / d); u.x += dx * k; u.z += dz * k; u.mood = 'run'; if (Math.abs(u.vx) > 0.5) u.face = u.vx > 0 ? 1 : -1; } else { u.vx = u.vz = 0; u.mood = f.base; }
      }
      for (const u of [reg, dot, ...walkers.map(f => f.u)]) u.flash = damp(u.flash, 0, 1.6, dt);
      for (const s of [...flying]) { s.t += dt; const k = Math.min(1, s.t / s.T); s.o.position.set(s.x0 + (s.x1 - s.x0) * k, s.y0 + (s.y1 - s.y0) * k + Math.sin(k * Math.PI) * s.up, s.z0 + (s.z1 - s.z0) * k); s.o.rotation.z += dt * 9; s.o.rotation.x += dt * 6; if (k >= 1) { s.o.removeFromParent(); flying.splice(flying.indexOf(s), 1); s.hit(); } }
      for (const k of works) k.update(dt);
    });
    // water follows whoever is on top of it, so the replay gets its geyser for nothing
    w.every((_, t) => { const u = victim, on = !!u && Math.abs(u.x - LOO) < 1.5 && u.y > SEAT + 0.6 && u.vy > -1.2; loo.jet.visible = on; if (on && u) { loo.foam.position.set(u.x, u.y - 0.1, 2.3); loo.jet.scale.set(1 + Math.sin(t * 31) * 0.08, Math.max(0.1, u.y - 1.4), 1 + Math.cos(t * 27) * 0.08); w.bits.burst('drop', u.x, u.y + 0.2, 2.6, 2, { colours: ['#8fd6f2', '#d8f3ff', '#5fbfe6'], speed: 4, up: 3, size: 0.34, floor: 0.05 }); } });

    // ------------------------------------------------------------ thumbs
    g.onInput = (p, i: Input) => {
      const f = of(p); if (!f) return; const u = f.u, k = p.pad?.k;
      if (k === 'draw' && phase === 'draw') {
        if (i.done) { f.base = 'cheer'; g.play('ding', { vol: 0.4 }); w.bits.burst('star', u.x, u.y + 2, u.z, 5); g.later(1.4, () => { if (phase === 'draw') f.base = 'dance'; }); return; }
        if (typeof i.n !== 'number' || i.n <= f.n) { if (typeof i.n === 'number') f.n = i.n; return; }
        f.n = i.n; f.base = 'idle'; u.punch(0.3);
        // every stroke on a phone throws a blob of that person's colour at the nice clean wall
        let x = STUDIO + r.range(-9.6, 9.6), y = r.range(2.6, 9.6), who: Puppet | null = null; if (r.chance(0.12)) { who = r.chance(0.7) ? reg : dot; x = who.x; y = who.y + 1.5; }
        fling('paint', p.c, { x: u.x, y: u.y + 1.6 * u.scale, z: u.z }, x, y, who ? who.z + 0.2 : 0.1, () => { g.play('splat', { vol: 0.28, rate: 1.2, pan: x / 12 }); if (who) { smack(who, p.c); g.play('squeak', { vol: 0.5 }); w.bits.burst('dot', x, y, 2, 6, { colours: [p.c], size: 0.16 }); } else if (inside(big, x, y, 0.5)) { big.vr += r.range(-0.7, 0.7); stains.add(x, y, 0.36, r.range(0.4, 0.7), p.c, r.range(0, 6), 1.1); } else stains.add(x, y, 0.02, r.range(0.55, 1.25) * p.body.heft, p.c, r.range(0, 6)); });
      } else if (k === 'throw' && (i.w === 'rose' || i.w === 'tomato') && phase !== 'draw') {
        const s = w.shot, dist = Math.hypot(s.y - s.ly, s.z), hh = Math.tan((s.fov * Math.PI) / 360) * dist; let x = s.lx + clamp(i.x ?? 0, -1, 1) * hh * 1.55 + r.range(-0.5, 0.5); const y = Math.max(0.6, s.ly + ((i.y ?? 0.7) - 0.62) * 2.1 * hh + r.range(-0.4, 0.4)), near = Math.abs(u.x - s.lx) < hh * 2;
        // while a work is being read out, most of the fruit misses it, so that people can see what they are laughing at
        if (star && Math.abs(x - star.x) < star.size * 0.7 && r.chance(n > 12 ? 0.85 : 0.6)) x = star.x + (x < star.x ? -1 : 1) * star.size * r.range(0.75, 1.3);
        const from = near && !f.hold ? { x: u.x, y: u.y + 1.6 * u.scale, z: u.z } : { x: s.lx + r.range(-hh, hh), y: s.ly - hh * 1.1, z: 7 }; if (near && !f.hold) u.punch(0.3);
        const art = works.find(q => q !== big && inside(q, x, y)), who = [reg, dot].find(q => Math.abs(q.x - x) < 0.9 && y < q.y + q.tall), rose = i.w === 'rose';
        fling(rose ? 'rose' : 'tomato', '#e5342b', from, x, y, who ? who.z + 0.2 : art ? 0.5 : 0.2, () => {
          if (rose) { w.bits.burst('petal', x, y, 0.7, 7, { colours: ['#e5342b', '#f56fae', '#ff8fb0'], speed: 2.5, up: 2 }); g.play('pop', { vol: 0.25, rate: 1.4 }); if (art) art.vr += r.range(-0.3, 0.3); return; }
          g.play('splat', { vol: 0.4, pan: (x - s.lx) / 12 }); w.bits.burst('drop', x, y, 0.8, 6, { colours: ['#e5342b', '#ff6b4a'], speed: 3, up: 2, size: 0.2 });
          if (who) smack(who, '#e5342b'); else stains.add(x, y, art ? 0.4 : 0.03, art ? r.range(0.35, 0.6) : r.range(0.6, 0.95), '#e2382c', r.range(0, 6), art ? 0.75 : 5); if (art) art.vr += r.range(0.6, 1.3) * (r.chance(0.5) ? 1 : -1);
        });
      } else if (k === 'throw' && i.w === 'cheer') { u.punch(0.4); w.bits.burst('heart', u.x, u.y + 2 * u.scale, u.z + 0.3, 3, { up: 4, speed: 1.5, colours: [p.c, '#f56fae'] }); g.play('cheer', { vol: 0.12 });
      } else if (k === 'custom' && phase === 'vote' && Number.isInteger(i.i) && i.i! >= 0 && i.i! < (seenBy.get(p)?.length ?? 0)) { ballot.set(p, i.i!); f.base = 'cheer'; u.punch(0.35); g.play('pop', { vol: 0.35 }); g.later(0.9, () => { if (f.base === 'cheer') f.base = 'idle'; }); }
    };
    let taste = new Map<Player, number>(), looPad = false; const seenBy = new Map<Player, Entry[]>(), ballot = new Map<Player, number>();
    let deck: number[] = []; g.robotArt = p => { if (!deck.length) deck = r.shuffle(Array.from({ length: IDEAS }, (_, i) => i)); return continueIt(start, r, p.bot?.skill ?? 0.5, deck.pop()!); };
    const strokes = new Map<Player, { n: number; t: number }>();
    g.botPlay = (p, dt, send) => {
      const b = p.bot!, pad = p.pad!;
      if (pad.k === 'draw') {
        if (b.plan !== p.padId) { b.plan = p.padId; b.t = r.range(11, 20) + (1 - b.speed) * 12; strokes.set(p, { n: 0, t: r.range(0.8, 3) }); }
        if (p.done) return true; b.t -= dt; const s = strokes.get(p)!; s.t -= dt; if (s.t <= 0) { s.t = r.range(0.7, 2.6); send({ n: ++s.n }); }
        if (b.t <= 0 || g.ms > pad.end - 500) send({ d: g.robotArt!(p), done: 1 }); return true;
      }
      if (pad.k === 'custom') {
        if (b.plan !== p.padId) { b.plan = p.padId; b.t = r.range(1.4, 3) + (1 - b.speed) * 3; } b.t -= dt; if (b.t > 0 || ballot.has(p)) return true;
        const mine = seenBy.get(p) ?? []; let best = 0, v = -9; mine.forEach((e, i) => { const q = (taste.get(e.p) ?? 0) * (looPad ? -0.5 : 1) + r.range(0, 1.6); if (q > v) { v = q; best = i; } }); send({ i: best }); return true;
      }
      return false;
    };

    // ------------------------------------------------------------ 1. everybody draws
    g.hud.prompt('Turn this into something!', 'Draw on your phone', true); g.later(7, () => { if (phase === 'draw') g.hud.prompt('Turn this into something!', undefined, true); });
    g.later(5.5, () => { if (phase === 'draw') say('scribble.draw'); });
    g.later(15.5, () => {
      if (phase !== 'draw') return; g.play('creak'); big.vr = 1.4;
      g.later(0.7, () => { if (phase !== 'draw') return; let a = 0, v = 0; g.play('slide'); const B = big.body; g.during(dt => { v += ((Math.PI - a) * 34 - v * 2.9) * dt; a += v * dt; B.rotation.z = a; return phase !== 'draw'; }); g.later(0.45, () => { g.play('thud'); w.shake(0.25); w.bits.burst('puff', big.x, 4, 1, 14); reg.punch(-0.4); dot.punch(0.5); for (const f of walkers) f.u.punch(-0.25); say('scribble.flip', { now: true }); }); });
    });
    g.later(26, () => { if (phase === 'draw') { g.sound.hurry(1.14); say('scribble.draw'); } });
    g.during((_, t) => { if (phase !== 'draw') return true; reg.face = Math.sin(t * 0.7) > 0 ? 1 : -1; dot.mood = Math.sin(t * 0.5) > 0.3 ? 'dance' : 'idle'; });
    const drawn = await g.draw({ ask: 'Turn this scribble into something!', sub: 'Nobody will know it was you. Yet.', secs: n > 20 ? 32 : 35, under: () => start, what: 'Finished a perfectly good scribble' });
    phase = 'show'; g.hud.prompt(null); g.sound.hurry(1); g.play('bell'); for (const f of walkers) f.base = 'cheer'; await g.wait(0.7);

    // ------------------------------------------------------------ 2. hang it
    g.play('curtain'); g.hud.title('The Grand Opening', ''); await g.hud.close();
    const titles = r.shuffle(TITLES), order = r.shuffle(g.players), entries: Entry[] = []; let ti = 0, bi = r.int(0, 3);
    const per = Math.ceil(n / bays); let at = 0;
    const half: number[] = [];
    for (let b = 0; b < bays; b++) {
      const m = Math.ceil((n - at) / (bays - b)), cx = BAY + b * GAP, rows = m <= 4 ? 1 : 2, top = rows === 1 ? m : Math.floor(m / 2), bot = m - top, size = m <= 3 ? 4.5 : m === 4 ? 3.8 : 2.65, sp = size + (m <= 4 ? 1.5 : m <= 6 ? 2.6 : 1.25); half.push(m <= 3 ? 10.2 : 11.1);
      for (let i = 0; i < m; i++) {
        const p = order[at++]!, d = drawn.get(p)!, up = rows === 2 && i < top, c = up ? i : i - (rows === 2 ? top : 0), cnt = rows === 1 ? m : up ? top : bot;
        const x = cx + (c - (cnt - 1) / 2) * sp, y = rows === 1 ? 4.9 : up ? 7.3 : 3.15, blank = d.s.length <= start.s.length;
        const k = new Work(p, d, size, GOLDS[(at * 3) % GOLDS.length]!, at, { cloth: true }).hang(w, x, y); works.push(k);
        entries.push({ p, d, w: k, bay: b, title: blank ? BLANKS[bi++ % BLANKS.length]! : titles[ti++ % titles.length]!, museum: 0, loo: 0, rank: measure(d).ink / 4000 + measure(d).colours * 0.2 });
        if (at % 4 === 0) await g.wait(0.01);
      }
    }
    void per; taste = new Map(entries.map(e => [e.p, clamp(e.rank * 0.5) + r.range(0, 0.6)]));
    const shot = (b: number, secs: number) => { const H = half[b] ?? 10.4, z = (H / Math.tan((15 * Math.PI) / 180) / 1.7778); const low = H > 10.5; w.look({ x: BAY + b * GAP, y: 7, z, lx: BAY + b * GAP, ly: low ? 4.85 : 4.55, lz: 0, fov: 30 }, secs); };
    const gather = (b: number, run = true) => { stand(BAY + b * GAP, { z: 4.3, sc: n <= 5 ? 0.95 : n <= 12 ? 0.82 : 0.68, wide: 11.5 }); if (!run) for (const f of walkers) f.u.place(f.tx - 14 - Math.abs(f.tz), 0, f.tz); for (const f of walkers) f.base = 'idle'; reg.place(BAY + b * GAP - half[b]! * 0.69, 0, 5.4); dot.place(BAY + b * GAP + half[b]! * 0.69, 0, 5.4); reg.scale = dot.scale = 1.2; reg.face = 1; dot.face = -1; dot.mood = reg.mood = 'idle'; };
    for (const f of walkers) w.untag(f.u); gather(0, false); shot(0, 0); await g.wait(0.75);
    g.pads({ k: 'throw', ask: 'Throw something at the art!', things: ['rose', 'tomato'], note: 'Even your own. Look innocent.' });
    void g.hud.open().catch(() => {}); say('scribble.open', { now: true });

    // ------------------------------------------------------------ 3. look at it
    const shows = n <= 4 ? 3 : bays <= 2 ? 3 - bays : 1, fresh = [...entries].sort((a, b) => Number(!!a.p.bot) - Number(!!b.p.bot) || a.p.spot - b.p.spot || r.next() - 0.5);
    for (let b = 0; b < bays; b++) {
      const mine = entries.filter(e => e.bay === b), stars = fresh.filter(e => e.bay === b).slice(0, bays > 2 && b > 0 && b < bays - 1 ? 0 : shows), step = Math.min(0.3, (bays > 2 ? 0.9 : 1.5) / mine.length);
      if (b) { gather(b); shot(b, 0.9); await g.wait(0.75); } else await g.wait(0.9);
      for (const [i, e] of mine.entries()) { e.w.unveil(); g.sound.ladder(i); g.play('whoosh', { vol: 0.3, pan: (e.w.x - BAY - b * GAP) / 12 }); if (!stars.includes(e)) e.w.label(e.title); await g.wait(step); }
      g.play('ooh', { vol: 0.8 }); await g.wait(stars.length ? (bays > 2 ? 0.35 : 0.55) : 1.3);
      for (const e of stars) {
        const k = e.w; star = k; const z = k.size * 3.1 + 2.6; w.look({ x: k.x + 0.4, y: k.y - k.size * 0.16, z, lx: k.x, ly: k.y - k.size * 0.3, lz: 0, fov: 30 }, 0.5); await g.wait(0.3);
        const old = g.talk.log.at(-1), talking = g.say('scribble.work', { now: true }), line = g.talk.log.at(-1); let price = 'Not|for sale';
        if (line && line !== old) { const cut = line.text.indexOf('. '); e.title = line.text.slice(0, cut); price = line.text.slice(cut + 2).split('.')[0]!.replace(/ (\w+)$/, '|$1'); }
        await g.wait(0.45); k.label(e.title); g.play('ding'); await g.wait(0.75);
        const tag = priceTag(price, k.size * 0.2), tx = k.size * 0.5, ty = k.size * 0.44; k.body.add(tag); tag.position.set(tx, ty, 0.5); let landed = false;
        g.during((_, t) => { const q = clamp(t / 0.16); tag.scale.setScalar(2.6 - 1.6 * q); tag.position.z = 0.5 + (1 - q) * 3; if (q >= 1 && !landed) { landed = true; g.play('stamp'); g.play('coin', { delay: 0.1 }); k.vr += 1.1; w.shake(0.14); } return q >= 1; });
        await talking; await g.wait(0.25);
      }
      star = null;
      shot(b, 0.6);
    }
    await g.wait(0.45);

    // ------------------------------------------------------------ 4. two votes, never for your own
    // house contestants hang on the wall and get pelted, but only real people vote, and only real people can win or be flushed
    const jury = g.people, real = entries.filter(e => jury.includes(e.p)), runners = real.length > 1 ? real : entries;
    phase = 'vote'; const ring = r.shuffle(real.length > 2 ? real : entries), m = ring.length, K = Math.min(m - 1, 6), off = r.shuffle(Array.from({ length: m - 1 }, (_, i) => i + 1)).slice(0, K), thinned = new Map(entries.map(e => [e, light(e.d)]));
    // everybody looks the same distance round the ring, so each work is seen exactly as often as any other
    ring.forEach((e, i) => seenBy.set(e.p, off.map(o => ring[(i + o) % m]!)));
    const opts = (p: Player) => seenBy.get(p)!.map(e => ({ d: thinned.get(e), t: e.title }));
    let trip = 0; const tour = () => { if (bays < 2) return; const me = ++trip; let b = 0; const go = () => { if (phase !== 'vote' || me !== trip) return; b = (b + 1) % bays; shot(b, 1.1); gather(b); g.later(3, go); }; g.later(1.2, go); };
    const poll = async (ask: string, tv: string, secs: number) => { g.hud.prompt(tv, undefined, true); ballot.clear(); g.pads(p => ({ k: 'custom', kind: 'scribble', ask, opts: opts(p) }), jury); await g.gather({ secs, who: jury, done: p => ballot.has(p), grace: 0.35 }); };
    say('scribble.museum'); tour(); await poll('Which one belongs in a museum?', 'Which one for the museum?', 8);
    for (const p of jury) { const e = seenBy.get(p)![ballot.get(p) ?? -1]; if (e) e.museum++; }
    looPad = true; trip++;
    // a glimpse of the vacancy
    const asking = poll('Which one would you hang above the toilet?', 'Which one for the toilet?', 8); g.play('sting'); reg.place(LOO - 4.9, 0, 3); dot.place(LOO + 6.9, 0, 3); reg.scale = dot.scale = 1.4; const hook = new Work(null, null, 3.3, GOLDS[3]!, 9).hang(w, LOO, 7.9); hook.redraw(null, 'YOUR ART|HERE'); works.push(hook);
    w.look({ x: LOO, y: 5.8, z: 21.5, lx: LOO, ly: 5, lz: 0, fov: 30 }, 0); say('scribble.loo', { now: true }); g.later(2.6, () => { if (phase === 'vote') { shot(0, 0); gather(0); g.later(2, tour); } });
    await asking; for (const p of jury) { const e = seenBy.get(p)![ballot.get(p) ?? -1]; if (e) e.loo++; }
    phase = 'end'; g.hud.prompt(null);
    const throwing = (who: Player[]) => g.pads({ k: 'throw', ask: 'Votes are in. Keep throwing!', things: ['rose', 'tomato'], note: 'Reginald is a valid target' }, who); throwing(g.players);

    // ------------------------------------------------------------ 5. who did this
    say('scribble.names', { now: true });
    for (let b = 0; b < bays; b++) {
      const mine = entries.filter(e => e.bay === b); gather(b); shot(b, b ? 0.55 : 0); await g.wait(b ? 0.5 : 0.35);
      for (const [i, e] of mine.entries()) { e.w.label(e.p.name, e.p.c); e.w.vr += 0.35; g.sound.ladder(i); await g.wait(Math.min(0.16, 0.9 / mine.length)); }
      await g.wait(bays === 1 ? 1.5 : 0.8);
    }

    // ------------------------------------------------------------ 6. above the toilet
    const champs = [...runners].sort((a, b) => b.museum - a.museum || b.loo - a.loo || b.rank - a.rank), best = champs[0]!, tied = champs.filter(e => e.museum === best.museum).length > 1;
    const worst = runners.filter(e => e !== best).sort((a, b) => b.loo - a.loo || a.museum - b.museum || b.rank - a.rank)[0]!;
    const alive = (d: Doodle, c: string) => { const u = w.extra(inkBox(d) ? { s: d.s, e: d.e.filter(e => e[2] > 3) } : start, c); u.visible = false; return u; };
    {
      const f = of(worst.p), u = f.u; f.hold = true; u.visible = false; u.scale = 1.75; u.mood = 'air'; hook.redraw(null, 'YOUR ART|HERE'); reg.place(LOO - 5, 0, 3); dot.place(LOO + 6.9, 0, 3); reg.scale = dot.scale = 1.4;
      w.look({ x: LOO, y: 5.8, z: 21.5, lx: LOO, ly: 5, lz: 0, fov: 30 }, 0); g.sound.dip(0.15, 0.2); g.play('roll'); g.hud.prompt('Above the toilet...', undefined, true); await g.wait(0.75);
      hook.redraw(worst.d); hook.vr = 3.2; g.play('stamp'); g.play('bang', { vol: 0.5 }); w.shake(0.3); w.bits.burst('puff', LOO, 7.3, 0.8, 16); hook.label(worst.title); g.hud.prompt(null); await g.wait(0.75);
      // the artist drops in
      victim = u; u.visible = true; u.place(LOO, 13, 2.45); u.face = 1; let vy = -4; g.play('slide');
      await g.loop(dt => { vy -= 30 * dt; u.y += vy * dt; u.vy = vy; if (u.y > SEAT) return false; u.y = SEAT; u.vy = 0; return true; });
      u.mood = 'sit'; u.punch(-0.55); g.play('boing'); g.play('thud', { vol: 0.6 }); w.shake(0.2); w.bits.burst('drop', LOO, 2.2, 3.4, 12, { colours: ['#8fd6f2', '#d8f3ff'], speed: 3, up: 4 }); g.spot(worst.p, worst.p.name, 9); g.play('laugh', { delay: 0.15 });
      g.fx(worst.p, { f: '#f3a5b5', m: 'THE TOILET!', sub: 'An equal honour', v: [80, 40, 80], ms: 1800 }); await g.wait(1);
      // their own creation climbs out of the frame, sees a chain, and is only human
      const a = alive(worst.d, worst.p.c); a.scale = 1.25; a.visible = true; a.place(LOO, 6.6, 0.9); a.mood = 'air'; a.punch(0.6); a.face = 1; hook.redraw(null, 'BACK IN|5 MINUTES'); hook.vr = -1.6; g.play('pop'); let ay = 4;
      const gx = LOO + CHAIN + 0.55; await g.loop((dt, t) => { ay -= 17 * dt; a.y = Math.max(0, a.y + ay * dt); a.x = damp(a.x, gx, 4.5, dt); a.z = damp(a.z, 2.6, 5, dt); a.vx = 4; a.vy = ay; return a.y <= 0 && t > 0.3; });
      a.vx = a.vy = 0; a.mood = 'idle'; a.punch(-0.4); g.play('land'); a.face = -1; await g.wait(0.45);
      a.mood = 'cheer'; a.jolt(-0.5); g.play('creak'); let c = 0; g.during(dt => { c += dt; loo.chain.position.y = 6.6 - Math.sin(Math.min(1, c / 0.5) * Math.PI) * 0.8; return c > 0.5; }); await g.wait(0.42);
      g.play('bubble'); g.play('bubble', { delay: 0.16, rate: 0.8 }); u.mood = 'brace'; u.punch(-0.2); await g.wait(0.5);
      // silence. then plumbing.
      g.moment(worst.p, 3); g.sound.dip(1, 0.1); g.play('splash'); g.play('whoosh'); g.play('horn', { vol: 0.4 }); w.shake(0.55); u.mood = 'flail'; u.punch(0.6); let v = 17 / Math.sqrt(worst.p.body.heft); const roof = Math.min(6.3, 6 * worst.p.body.drag); hook.vr = 4; let wet = false;
      w.look({ x: LOO, y: 7.4, z: 25, lx: LOO, ly: 6.4, lz: 0, fov: 30 }, 0.4); say('scribble.flush', { p: worst.p, now: true });
      await g.loop((dt, t) => { const to = roof + Math.sin(t * 9) * 0.55; v += ((to - u.y) * 60 - v * 7) * dt; u.y += v * dt; u.vy = 2; u.x = LOO + Math.sin(t * 6) * 0.4; u.spin += dt * 7.5; if (!wet && t > 0.35) { wet = true; smack(reg, '#8fd6f2'); smack(dot, '#8fd6f2'); reg.mood = 'dizzy'; dot.mood = 'cheer'; } return t > 1.75; });
      const sunk = SEAT - 0.15 - (u.legLen * 0.86 + u.h * 0.42) * u.scale; v = 2; await g.loop(dt => { v -= 34 * dt; u.y += v * dt; u.vy = v; u.x = damp(u.x, LOO, 8, dt); u.spin = damp(u.spin, Math.PI * 3, 9, dt); return u.y <= sunk; });
      u.y = sunk; u.vy = 0; u.x = LOO; u.spin = Math.PI * 3; u.punch(-0.5); g.play('splash'); g.play('deflate', { delay: 0.25 }); w.shake(0.35); w.bits.burst('drop', LOO, 2.6, 3, 40, { colours: ['#8fd6f2', '#d8f3ff', '#5fbfe6'], speed: 6, up: 8, size: 0.36, floor: 0.05 }); a.mood = 'dance'; reg.mood = 'sad'; await g.wait(1.35);
    }

    // ------------------------------------------------------------ 7. in the museum
    {
      const f = of(best.p), u = f.u; f.hold = true; u.visible = false;
      const k = new Work(best.p, best.d, 5, GOLDS[2]!, 2, { cloth: true, res: 640 }).hang(w, HALL, 6.4, 0.2); k.rest = 0; works.push(k);
      stand(HALL, { split: 4.4, wide: 11, z: 3.2 }); for (const q of walkers) if (!q.hold || q.p === worst.p) { q.hold = false; q.u.spin = 0; q.u.place(q.tx + Math.sign(q.tx - HALL) * 7, 0, q.tz); q.base = 'idle'; } of(worst.p).base = 'dizzy';
      reg.place(HALL - 3.1, 0, 5.6); dot.place(HALL + 3.1, 0, 5.6); reg.mood = dot.mood = 'idle'; reg.scale = dot.scale = 1.05; reg.face = 1; dot.face = -1;
      w.look({ x: HALL, y: 6.6, z: 24, lx: HALL, ly: 4.9, lz: 0, fov: 30 }, 0); w.look({ z: 21.5, y: 6.4, ly: 4.75 }, 2); g.hud.prompt('And in the museum...', undefined, true); g.pads({ k: 'throw', ask: 'Roses only. This is a museum.', things: ['rose', 'cheer'], note: 'Best behaviour, please' }); await g.hush(1.4);
      g.hud.prompt(null); g.sound.dip(0, 0.05); await g.wait(0.35); k.unveil(); k.label(best.title); g.play('whoosh'); await g.wait(0.45); g.sound.dip(1, 0.2); hall.lights(true); g.play('gasp'); g.play('win', { delay: 0.1 });
      const a = alive(best.d, best.p.c); a.scale = 1.15; a.visible = true; a.place(HALL, 5.4, 0.9); a.mood = 'air'; a.punch(0.6); let ay = 5; await g.wait(0.35);
      u.visible = true; u.scale = 1.45; u.place(HALL - 1.6, 12, 3.7); u.face = 1; u.mood = 'air'; let uy = -9;
      await g.loop(dt => { ay -= 20 * dt; a.y = Math.max(0.9, a.y + ay * dt); a.x = damp(a.x, HALL + 1.7, 6, dt); a.z = damp(a.z, 3.8, 6, dt); uy -= 26 * dt; u.y = Math.max(0.9, u.y + uy * dt); u.vy = uy; return u.y <= 0.9 && a.y <= 0.9; });
      u.vy = 0; u.punch(-0.5); a.punch(-0.4); a.face = -1; const sold = priceTag('SOLD', 1.05); k.body.add(sold); sold.position.set(2.45, 2.2, 0.5); k.vr = 1.2; g.play('stamp'); g.hit(u, 3, best.p.c); g.play('cheer'); g.play('fanfare', { vol: 0.7 }); w.bits.confetti(HALL, 11, 4, 18); for (const q of walkers) if (!q.hold && q.p !== worst.p) q.base = 'cheer'; reg.mood = dot.mood = 'cheer'; g.spot(best.p, best.p.name, 9);
      for (const e of entries) g.rest(e === best ? 'The museum wants you!' : e === worst ? 'Above the toilet!' : 'Your work is loved', [e.p], `Museum: ${votes(e.museum).toLowerCase()}. Toilet: ${votes(e.loo).toLowerCase()}.`);
      g.fx(best.p, { f: '#f5b52e', m: 'SOLD!', sub: votes(best.museum), v: [60, 40, 160], s: 'win', ms: 1700 });
      // the bow. everybody has practised this in a mirror
      u.mood = a.mood = 'idle'; for (let i = 0; i < 2; i++) { await g.wait(0.55); u.jolt(1.1); a.jolt(1.1); u.punch(-0.35); a.punch(-0.35); g.play('squeak', { vol: 0.5 }); }
      u.mood = a.mood = 'cheer'; w.bits.burst('petal', HALL, 8, 4.5, 50, { speed: 6, life: 3, colours: ['#e5342b', '#f56fae', '#ffd34d'] }); await g.wait(1.3);
    }

    const rest = g.rank(p => { const e = entries.find(q => q.p === p)!; return e.museum + e.loo; }, entries.filter(e => e !== best).map(e => e.p));
    g.finish({
      order: [[best.p], ...rest],
      best: !best.museum ? 'Chosen by Sir Reginald, with his eyes closed' : tied ? `${votes(best.museum)}, and one from Sir Reginald` : `${votes(best.museum)}. The museum has paid in full`,
      worst: { p: worst.p, why: worst.loo === 0 ? 'An empty toilet wall needed a hero' : worst.loo === 1 ? 'One vote, one toilet, one enormous flush' : `${votes(worst.loo)} for the toilet, then flushed` },
    });
  },
};
export default scribble;


