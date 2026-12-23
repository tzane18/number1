import * as THREE from 'three';
import { DOT, REGINALD } from '../../content/cast';
import { clamp, damp, lerp, ordinal } from '../../shared/rng';
import type { Game, Round } from '../game';
import type { Player } from '../players';
import type { Puppet } from '../world/puppet';
import { paint } from '../world/kit';
import { CAKES, outline, perfect, share, sideOf, slice, type Order } from './_cake';
import { cakePiece, creamHat, CY, DEEP, dog, knife, label, room, S, scrap, wx, wy } from './_cakeshop';

/**
 * Cut the Cake. Everybody cuts the same cake on their own phone with one straight swipe.
 * Two dogs get the pieces. A dog that is given too little eats whoever held the knife.
 */
interface Guest {
  p: Player; u: Puppet; hx: number; hz: number; x: number; y: number; z: number; vx: number; vy: number; vz: number; spin: number; vs: number;
  state: 'home' | 'fly' | 'dizzy' | 'show' | 'in'; t: number; hat: THREE.Group; cream: number; blade: THREE.Group;
  cut: number[] | null; at: number; share: number; err: number; total: number; eaten: number; low: { err: number; why: string } | null; flung: number; knocked: number;
}
interface Dog { shut: Puppet; open: Puppet; side: 1 | -1; x: number; y: number; z: number; hx: number; hz: number; size: number; goal: number; mouth: boolean; pant: number; busy: boolean; mood: Puppet['mood'] }
interface Blob { o: THREE.Object3D; x0: number; y0: number; z0: number; t: number; secs: number; high: number; to: () => { x: number; y: number; z: number }; hit: () => void }

const HEAD = { x: 0, y: 0, z: 0 };
const LOST = 50; // what no cut, or a cut through thin air, costs
const PLATE = { x: 0, y: 0.18, z: 3.5 };
const pct = (v: number) => Math.round(v * 100);

const WIDE = { x: 0, y: 6.6, z: 21.5, lx: 0, ly: 3.2, lz: 0, fov: 30 };
let dogs: [Dog, Dog], judge: Puppet;
const sizeFor = (n: number) => (n > 22 ? 0.8 : n > 14 ? 0.92 : n > 8 ? 1.12 : n > 5 ? 1.3 : 1.55);
/** Left and right of the cake, in rows, nearest the front so the dogs can loom behind. */
function seat(i: number, n: number): { hx: number; hz: number } {
  const side = i % 2 ? 1 : -1, k = Math.floor(i / 2), per = Math.ceil((n - (i % 2)) / 2), rows = Math.ceil(n / 2) > 10 ? 3 : Math.ceil(n / 2) > 4 ? 2 : 1, row = k % rows, col = Math.floor(k / rows), cols = Math.ceil(per / rows);
  // a small family stands either side of the dogs, never in front of them
  if (rows === 1 && cols < 3) return { hx: side * (col ? 7.9 : 3.9), hz: 3 };
  return { hx: side * lerp(3.5, 7.7, cols < 2 ? 0.5 : clamp((col + (row % 2) * 0.5) / (cols - (rows > 1 ? 0.5 : 1)))), hz: rows === 1 ? 3.1 : 1.7 + row * (rows === 3 ? 1.55 : 2.5) };
}

const cake: Round = {
  id: 'cake', name: 'Cut the Cake', how: 'Swipe once to cut the cake. Make it fair.', mood: 'wits', thumb: 'cut', min: 2, max: 40, secs: 72, music: 'nerve', light: 'day',
  lines: {
    'cake.title': [{ w: 'R', t: 'Cut the Cake. Wars have started over less.' }, { w: 'D', t: 'Two hungry dogs, one cake. What could go wrong?' }, { w: 'R', t: 'A steady hand and a fair mind. We have neither.' }, { w: 'R', t: 'The dogs have been told there will be justice.' }],
    'cake.odd': [{ w: 'R', t: 'Find the middle of that. I dare you.' }, { w: 'D', t: 'I do not even know which way up it goes!' }, { w: 'R', t: 'The chef has been asked to leave.' }],
    'cake.quarter': [{ w: 'R', t: 'The small dog wants one quarter. Exactly.' }, { w: 'D', t: 'Just a quarter. He is watching his figure.' }, { w: 'R', t: 'One quarter. The small dog has brought a ruler.' }],
    'cake.last': [{ w: 'D', t: 'That cake is moving. Nobody panic.' }, { w: 'R', t: 'One tenth. From a cake that is leaving.' }, { w: 'R', t: 'I was promised a cake that stands still.' }],
    'cake.eaten': [{ w: 'R', t: 'The dog has eaten {p}.' }, { w: 'R', t: 'That was not fair. Goodbye, {p}.' }, { w: 'D', t: 'He wanted cake. He got a contestant.' }, { w: 'D', t: 'Chew nicely! That one has shoes on!' }, { w: 'R', t: '{p} has made up the difference personally.' }],
    'cake.miss': [{ w: 'R', t: '{p} has missed an entire cake.' }, { w: 'D', t: 'That was the tablecloth, honey.' }, { w: 'R', t: 'The cake is unharmed. Well done, {p}.' }],
    'cake.best': [{ w: 'R', t: '{p} cuts like a surgeon.' }, { w: 'D', t: 'Look at that! Both dogs are happy!' }, { w: 'R', t: 'Perfectly fair. How very dull, {p}.' }, { w: 'D', t: 'I would trust that one with my pension!' }],
    'cake.grow': [{ w: 'D', t: 'Is it me, or is the small dog bigger?' }, { w: 'R', t: 'The small dog is no longer small.' }, { w: 'D', t: 'Keep your hands away from the small dog!' }],
    'cake.judge': [{ w: 'R', t: 'It is very dark in here. Carry on.' }, { w: 'D', t: 'He ate the judge! Is that allowed?' }, { w: 'R', t: 'I appear to be inside the dog.' }],
    'cake.none': [{ w: 'R', t: 'Nobody cut it. The dogs are insulted.' }, { w: 'D', t: 'No knives at all? The dogs will manage.' }, { w: 'R', t: 'An untouched cake. The dogs shall see to it.' }],
  },

  set(g) {
    const w = g.world; w.light('day', { sky: '#39a099', spread: 15 }); room(w);
    const mk = (big: boolean, side: 1 | -1): Dog => { const shut = w.extra(dog(big, false), big ? '#8b5a34' : '#ff7f1f', 512), open = w.extra(dog(big, true), big ? '#8b5a34' : '#ff7f1f', 512); open.visible = false; const size = big ? 3.8 : 2; return { shut, open, side, x: side * 7.6, y: 0, z: -2.9, hx: side * 7.6, hz: -2.9, size, goal: size, mouth: false, pant: big ? 0 : 1.3, busy: false, mood: 'idle' }; };
    dogs = [mk(true, -1), mk(false, 1)];
    for (const [d, c, x, f] of [[DOT, '#f56fae', -4.35, 1], [REGINALD, '#1d1a26', 4.35, -1]] as const) { const u = w.extra(d, c); u.scale = 1.05; u.place(x, 0, -2.4); u.face = f; judge = u; }
    for (const d of dogs) for (const u of [d.shut, d.open]) { u.scale = d.size; u.place(d.x, -0.3 * (0.53 + u.h) * d.size, d.z); }
    g.players.forEach((p, i) => { const { hx, hz } = seat(i, g.players.length), u = g.puppet(p); u.scale = sizeFor(g.players.length); u.place(hx, 0, hz); u.face = hx > 0 ? -1 : 1; });
    w.look(WIDE, 0);
  },

  async play(g) {
    const w = g.world, n = g.players.length, sc = sizeFor(n), gs: Guest[] = [], blobs: Blob[] = [];
    const [big, small] = dogs; let phase: 'cut' | 'judge' | 'over' = 'over', star: Guest | null = null, order!: Order, poly: number[] = [];
    let whole: THREE.Group | null = null, hop = 0;
    let crowned = false; const lines = new THREE.Group(); w.set.add(lines);
    const wide = WIDE, near = { x: 0, y: 5.6, z: 18, lx: 0, ly: 2.95, lz: 0, fov: 30 };

    const names = dogs.map(d => { const l = label(d === big ? 'Big dog' : 'Small dog', 0.74, d === big ? '#7a3b1c' : '#c4540a', true); w.set.add(l); return l; });
    // ---- everybody finds a place at the table, left and right of the cake
    g.players.forEach((p, i) => {
      const { hx, hz } = seat(i, n);
      const u = g.puppet(p); u.scale = sc; u.place(hx, 0, hz); u.face = hx > 0 ? -1 : 1; const hat = creamHat(); hat.visible = false; w.set.add(hat); const blade = knife(0.36 * sc); blade.visible = false; w.set.add(blade);
      gs.push({ p, u, hx, hz, x: hx, y: 0, z: hz, vx: 0, vy: 0, vz: 0, spin: 0, vs: 0, state: 'home', t: 0, hat, cream: 0, blade, cut: null, at: 0, share: 0, err: LOST, total: 0, eaten: 0, low: null, flung: 0, knocked: 0 });
    });
    w.every(dt => { for (const q of gs) {
        const u = q.u;
        // cream stays on. The more pies, the taller the hat
        q.hat.visible = q.cream > 0 && u.visible; if (q.hat.visible) { const h = u.scale * (0.6 + 0.2 * q.cream), k = u as unknown as { hip: number; uni: { uStretch: { value: number }; uBend: { value: number } } }, m = u.toWorld(u.h * k.uni.uBend.value, k.hip + u.h * k.uni.uStretch.value * 0.93, 0.12, HEAD); q.hat.scale.setScalar(damp(q.hat.scale.x, h, 9, dt)); q.hat.position.set(m.x, m.y, m.z); q.hat.rotation.z = q.spin; }
    } });
    const of = new Map(gs.map(q => [q.p, q]));
    w.tagAll(g.players, 10);

    const toss = (q: Guest, vx: number, vy: number, vz = 0) => { if (q.state === 'show' || q.state === 'in') return; q.state = 'fly'; q.vx = vx; q.vy = vy; q.vz = vz; q.vs = (vx > 0 ? -1 : 1) * (4 + Math.abs(vx)); q.knocked = 0; };
    const mouthY = (d: Dog) => (0.53 + d.shut.h * 0.46) * d.size;
    const mouth = (d: Dog) => ({ x: d.x, y: d.y + mouthY(d), z: d.z + 0.3 });
    const splat = (x: number, y: number, z: number, c = ['#fffaf0', '#fff3dd', '#f79ab8']) => { w.bits.burst('splat', x, y, z + 0.3, 4, { colours: c, speed: 3.6, up: 3, size: 0.32, life: 0.7 }); };

    // ---- everything that moves, all the time
    g.during((dt, t) => {
      for (const q of gs) {
        const u = q.u;
        if (q.state === 'home') {
          const dx = q.hx - q.x, dz = q.hz - q.z, d = Math.hypot(dx, dz), v = Math.min(d * 5, 6.5 * q.p.body.stride);
          if (d > 0.04) { q.vx = (dx / d) * v; q.vz = (dz / d) * v; q.x += q.vx * dt; q.z += q.vz * dt; } else q.vx = q.vz = 0;
          q.y = 0; q.vy = 0; q.spin = damp(q.spin, 0, 9, dt); u.mood = d > 0.3 ? 'run' : phase === 'cut' ? (q.cut ? 'brace' : 'idle') : phase === 'over' ? 'idle' : u.mood === 'cheer' ? 'cheer' : 'idle'; u.face = d > 0.3 ? (dx > 0 ? 1 : -1) : q.hx > 0 ? -1 : 1;
        } else if (q.state === 'fly') {
          q.vy -= 22 * dt; q.x += q.vx * dt; q.y += q.vy * dt; q.z = clamp(q.z + q.vz * dt, 0.4, 5.6); q.spin += q.vs * dt; u.mood = 'flail';
          if (Math.abs(q.x) > 10.2) { q.x = 10.2 * Math.sign(q.x); q.vx *= -0.6; }
          // whoever is standing where they come down gets it too
          if (q.eaten && q.vy < 0 && q.y < 1.6 && q.knocked < 4) for (const o of gs) if (o !== q && o.state === 'home' && Math.hypot(o.x - q.x, (o.z - q.z) * 0.6) < 1.1 * sc) { q.knocked++; toss(o, q.vx * 0.5 + g.rng.range(-1.5, 1.5), 5 + g.rng.next() * 2.5); o.u.punch(-0.3); g.play('boing', { vol: 0.5, pan: o.x / 12 }); }
          if (q.y <= 0 && q.vy < 0) { q.y = 0; u.punch(-0.35); w.bits.burst('puff', q.x, 0.2, q.z, 4); if (q.vy < -5) { q.vy *= -0.38; q.vx *= 0.55; q.vs *= 0.6; g.play('land', { vol: 0.5, pan: q.x / 12 }); } else { q.state = 'dizzy'; q.t = 0.9; q.vx = q.vy = q.vz = 0; g.play('thud', { vol: 0.35, pan: q.x / 12 }); } }
        } else if (q.state === 'dizzy') { q.t -= dt; u.mood = 'dizzy'; const full = Math.round(q.spin / 6.2832) * 6.2832; q.spin = damp(q.spin, full, 10, dt); if (Math.abs(q.spin - full) < 0.05) q.spin = 0; if (q.t <= 0) q.state = 'home'; }
        u.visible = q.state !== 'in'; u.x = q.x; u.y = q.y; u.z = q.z; u.vx = q.vx; u.vy = q.vy; u.vz = q.vz; u.spin = q.spin;
        const armed = phase === 'cut' && !!q.cut && q.state === 'home'; q.blade.visible = armed; if (armed) { q.blade.position.set(q.x + u.face * 0.85 * u.scale, q.y + 2.05 * u.scale, q.z + 0.25); q.blade.rotation.z = Math.PI / 2 - u.face * 0.35 + Math.sin(t * 9 + q.hx) * 0.09; }
      }
      for (const d of dogs) {
        d.size = damp(d.size, d.goal, 3, dt);
        if (!d.busy) { d.x = damp(d.x, d.hx, 7, dt); d.z = damp(d.z, d.hz, 7, dt); d.y = damp(d.y, -0.3 * (0.53 + d.shut.h) * d.size, 8, dt); d.pant += dt; d.mouth = d.pant % 3.4 > 2.2 && Math.sin(d.pant * 17) > 0; }
        for (const u of [d.shut, d.open]) { u.visible = (u === d.open) === d.mouth; u.x = d.x; u.y = d.y; u.z = d.z; u.scale = d.size; u.face = 1; u.mood = d.mood; }
      }
      dogs.forEach((d, i) => { const l = names[i]!; l.position.set(d.x, d.y + (0.53 + d.shut.h) * d.size + (d.mood === 'cheer' ? 1.3 : 0.35), d.z + 0.2); l.visible = !d.busy && !crowned; });
      for (const b of [...blobs]) {
        b.t += dt / b.secs; const to = b.to(), k = Math.min(1, b.t); b.o.position.set(lerp(b.x0, to.x, k), lerp(b.y0, to.y, k) + Math.sin(k * Math.PI) * b.high, lerp(b.z0, to.z, k)); b.o.rotation.z += dt * 9;
        if (k >= 1) { blobs.splice(blobs.indexOf(b), 1); b.o.removeFromParent(); b.hit(); }
      }
      if (whole) {
        const jig = phase === 'cut' ? order.jig : 0, tt = g.ms / 1000; hop = damp(hop, jig, 4, dt);
        whole.position.x = Math.sin(tt / 0.52) * 0.62 * hop; whole.position.y = whole.userData.y + Math.abs(Math.sin(tt / 0.26)) * 0.34 * hop; whole.rotation.z = Math.sin(tt / 0.52 + 0.8) * 0.1 * hop;
      }
    });
    const ballGeo = new THREE.SphereGeometry(0.2, 9, 7);
    const lob = (from: { x: number; y: number; z: number }, size: number, colour: string, secs: number, high: number, to: Blob['to'], hit: Blob['hit']) => { const o = new THREE.Mesh(ballGeo, paint(colour, 0.6)); o.scale.setScalar(size); o.castShadow = true; w.set.add(o); o.position.set(from.x, from.y, from.z); blobs.push({ o, x0: from.x, y0: from.y, z0: from.z, t: 0, secs, high, to, hit }); };

    // ---- thumbs
    g.onInput = (p, i) => {
      const q = of.get(p); if (!q) return;
      if (phase === 'cut' && Array.isArray(i.c) && i.c.length === 4 && i.c.every(v => typeof v === 'number' && Number.isFinite(v) && Math.abs(v) < 20000) && Math.hypot(i.c[2]! - i.c[0]!, i.c[3]! - i.c[1]!) > 8) {
        const first = !q.cut; q.cut = i.c; q.at = g.ms; if (first && i.done) { q.u.punch(0.35); g.play('pop', { vol: 0.35, pan: q.hx / 12, rate: 0.9 + g.rng.next() * 0.3 }); }
      } else if (phase === 'judge' && i.w === 'fling' && g.ms - q.flung > 240 && blobs.length < 45) {
        q.flung = g.ms; const at = star; q.u.punch(0.15);
        lob({ x: q.x, y: q.y + 1.6 * sc, z: q.z + 0.3 }, 0.95, p.c, 0.5, 1.5, () => (at && at.state !== 'in' ? { x: at.x, y: at.y + 1.1, z: at.z + 0.3 } : { x: PLATE.x + (q.hx > 0 ? 0.8 : -0.8), y: 0.4, z: 4.6 }), () => { const x = at && at.state !== 'in' ? at : { x: PLATE.x, y: 0, z: 4.6 }; splat(x.x, x.y + 1.1, x.z, [p.c, '#fffaf0']); if (at && at.state !== 'in') { at.u.punch(-0.12); at.u.jolt(q.hx > 0 ? -0.12 : 0.12); } g.play('splat', { vol: 0.3, rate: 1.2, pan: x.x / 12 }); });
      }
    };
    g.botPlay = (p, dt, send) => {
      const b = p.bot!; if (p.pad?.k !== 'custom') return false;
      if (b.plan !== p.padId) { b.plan = p.padId; b.t = g.rng.range(1.2, 3.4) + (1 - b.speed) * 2.4; }
      b.t -= dt; if (b.t > 0) return true;
      if (phase === 'cut' && !p.done) {
        // good ones find the balance, hopeless ones wave the knife about
        const slip = (1 - b.skill) ** 1.4, a = g.rng.pick([Math.PI / 2, Math.PI / 2, 0, 0.8, -0.8]) + g.rng.bell() * 0.5, c = perfect(poly, a, g.rng.chance(0.5) ? order.want : 1 - order.want), off = g.rng.bell() * (10 + slip * 330) + (g.rng.chance(0.05 * (1.4 - b.skill)) ? 520 : 0);
        send({ c: [c[0]! - Math.sin(a) * off, c[1]! + Math.cos(a) * off, c[2]! - Math.sin(a) * off, c[3]! + Math.cos(a) * off].map(Math.round), t: g.ms, done: 1 }); b.t = 1;
      } else if (phase === 'judge') { send({ w: 'fling', t: g.ms }); b.t = g.rng.range(0.7, 3.2) * (n > 12 ? 1.8 : 1); }
      return true;
    };

    // ---- nobody is safe
    const gulp = () => {
      const d = small, x0 = d.x, y0 = d.y, z0 = d.z, tx = judge.x + 0.1, tz = judge.z + 0.5, ty = 1 - mouthY(d); let bit = false, chew = 0; d.busy = true; d.mouth = true; judge.mood = 'flail'; g.play('growl');
      g.during((_, t) => {
        if (t < 0.5) { d.x = x0 + Math.sin(t * 60) * 0.08; return; } const k = clamp((t - 0.5) / 0.16), b = clamp((t - 0.9) / 0.35);
        if (b <= 0) { d.x = lerp(x0, tx, k * k); d.y = lerp(y0, ty, k * k); d.z = lerp(z0, tz, k * k); } else { d.x = lerp(tx, d.hx, b); d.y = lerp(ty, y0, b); d.z = lerp(tz, d.hz, b); }
        if (k >= 1 && !bit) { bit = true; judge.visible = false; d.mouth = false; d.shut.punch(-0.5); g.play('munch'); g.play('crack', { vol: 0.5 }); w.shake(0.35); w.bits.burst('star', tx, 1.6, tz + 0.5, 10, { speed: 5 }); g.later(0.8, () => { void g.say('cake.judge', { now: true }).catch(() => {}); }); }
        if (bit && t > 0.95 + chew * 0.2) { d.shut.punch(chew++ % 2 ? 0.12 : -0.16); g.play('munch', { vol: 0.4 }); }
        if (t > 1.7) { d.busy = false; return true; }
      });
    };
    const ungulp = () => {
      if (judge.visible) return; const d = small, m = mouth(d), x1 = 3.9; d.mouth = true; d.open.punch(0.5); g.play('horn', { rate: 0.45, vol: 0.6 }); g.play('pop', { rate: 0.6 }); judge.visible = true; judge.place(m.x, m.y - 0.8, 0.9); judge.mood = 'flail';
      w.bits.burst('drop', m.x, m.y, m.z + 0.6, 20, { colours: ['#bfe8f2', '#e3f4fa', '#ffffff'], speed: 6, up: 4, dx: -0.8, size: 0.34 });
      g.during((_, t) => { const k = clamp(t / 0.7); judge.x = lerp(m.x, x1, k); judge.y = lerp(m.y - 0.8, 0, k) + Math.sin(k * Math.PI) * 1.8; judge.spin = k * 12.566; if (k >= 1) { judge.spin = 0; judge.y = 0; judge.mood = 'dizzy'; judge.punch(-0.4); g.play('thud', { vol: 0.5 }); return true; } });
    };

    // ---- a cut, shown to the whole room
    const cheated = (q: Guest): Dog => { if (order.want < 0.5) return Math.min(q.share, 1 - q.share) < order.want ? small : big; const [a] = sides(q); return (a === 'big') === (q.share < 0.5) ? big : small; };
    /** which dog gets the first piece */
    const sides = (q: Guest): ['big' | 'small', 'big' | 'small'] => {
      if (order.want < 0.5) return q.share < 0.5 ? ['small', 'big'] : ['big', 'small'];
      const c = q.cut!, nx = -(c[3]! - c[1]!); if (Math.abs(nx) < 1e-3) return ['big', 'small'];
      return nx < 0 ? ['big', 'small'] : ['small', 'big'];
    };
    const eat = async (q: Guest, d: Dog) => {
      g.hud.prompt(d === big ? 'The big dog wanted more!' : 'The small dog wanted more!', undefined, true); d.mood = 'brace'; d.busy = true; d.mouth = false; g.play('growl', { rate: d === small ? 1.2 : 0.85, pan: d.side * 0.5 }); q.u.mood = 'brace'; w.look({ x: d.side * 1.4, y: 4.6, z: 14.4, lx: d.side * 2.1, ly: 2.15, lz: 0.5, fov: 30 }, 0.4);
      const x0 = d.x, z0 = d.z, y0 = d.y; await g.loop((_, t) => { d.x = x0 + Math.sin(t * 60) * 0.08; return t > 0.42; });
      q.u.mood = 'flail'; d.mouth = true; g.play('whoosh', { rate: 0.7 }); d.mood = 'idle';
      // it comes right across the table, and everybody on that side goes up in the air
      for (const k of gs) if (k !== q && Math.sign(k.hx) === d.side) toss(k, d.side * g.rng.range(0, 1.6), g.rng.range(3.5, 7));
      await g.loop((_, t) => { const k = clamp(t / 0.2), e = k * k; d.x = lerp(x0, q.x + d.side * 0.1, e); d.z = lerp(z0, q.z + 0.35, e); d.y = lerp(y0, q.y + 0.95 - mouthY(d), e); return k >= 1; });
      g.moment(q.p, 2); q.state = 'in'; q.eaten++; d.mouth = false; d.shut.punch(-0.5); d.open.punch(-0.5); g.play('munch'); g.play('crack', { vol: 0.5 }); w.shake(0.5); w.hitstop(0.1); w.bits.burst('star', q.x, 1.4, q.z + 0.6, 12, { speed: 6 }); g.fx(q.p, { f: '#8d1f3c', m: 'EATEN!', sub: d === big ? 'The big dog was still hungry' : 'The small dog was still hungry', v: [200, 60, 80, 40, 80], s: 'hurt', ms: 1500 });
      void g.say(q.err >= LOST ? 'cake.miss' : 'cake.eaten', { p: q.p }).catch(() => {});
      await g.wait(0.12); let chew = 0; const x1 = d.x, z1 = d.z, y1 = d.y, yh = -0.3 * (0.53 + d.shut.h) * d.size;
      await g.loop((_, t) => { const k = clamp(t / 0.32), e = k * k * (3 - 2 * k); d.x = lerp(x1, d.hx, e); d.z = lerp(z1, d.hz, e); d.y = lerp(y1, yh, e); const c = Math.floor(t / 0.2); if (c > chew) { chew = c; d.shut.punch(c % 2 ? -0.16 : 0.12); d.shut.jolt(c % 2 ? 0.1 : -0.1); g.play('munch', { vol: 0.6, pan: d.side * 0.5 }); } const m = mouth(d); q.x = m.x; q.y = m.y; q.z = m.z; return t > 0.7; });
      // silence. Then it comes back up
      await g.wait(0.24); d.mouth = true; d.open.punch(0.5); g.play('horn', { rate: 0.5, vol: 0.6 }); g.play('bubble', { rate: 0.6 }); const m = mouth(d); q.x = m.x; q.y = m.y - 0.8; q.z = 1.6; q.state = 'fly'; const heavy = q.p.body.heft; q.vx = -d.side * g.rng.range(4.2, 7.5) / heavy; q.vy = 7.5 / heavy; q.vz = 1; q.vs = d.side * 13; q.knocked = 0; q.u.place(q.x, q.y, q.z);
      w.bits.burst('drop', m.x, m.y, m.z + 0.6, 24, { colours: ['#bfe8f2', '#e3f4fa', '#ffffff'], speed: 6, up: 4, dx: -d.side * 0.8, size: 0.34 }); w.look(wide, 0.5); g.play('pop', { rate: 0.6 }); g.fx(q.p, { m: 'Spat out!', sub: 'You taste terrible', v: [60], ms: 900 });
      d.goal = Math.min(5.6, d.goal + 0.2); g.later(0.5, () => { d.busy = false; d.mood = 'idle'; });
    };
    const reveal = async (q: Guest, top: boolean) => {
      const c = q.cut!, L = Math.hypot(c[2]! - c[0]!, c[3]! - c[1]!), ang = Math.atan2(-(c[3]! - c[1]!), c[2]! - c[0]!); let dx = Math.cos(ang), dy = Math.sin(ang);
      // always travel downwards, or to the right when the cut is flat
      if (dy > 0.2 || (Math.abs(dy) <= 0.2 && dx < 0)) { dx = -dx; dy = -dy; } const X = wx(c[0]!), Y = wy(c[1]!), k0 = -(X * dx + Y * dy), mx = X + dx * k0, my = Y + dy * k0, R = S * 0.6;
      const A = { x: mx - dx * R, y: CY + my - dy * R }, B = { x: mx + dx * R, y: CY + my + dy * R };
      star = q; q.state = 'show'; q.cut = c; g.spot(q.p, q.p.name, 9); w.look(near, 0.5); g.play('jump', { pan: q.x / 12 });
      const kn = knife(1); w.set.add(kn); kn.position.set(A.x, A.y, 1.5); const na = Math.atan2(dy, dx); kn.rotation.z = na; kn.scale.set(1, Math.cos(na) < 0 ? -1 : 1, 1);
      const s1 = 1.2, hang = Math.atan2(-dx, dy), grip = (x: number, y: number) => ({ x: x - dx * 4.1, y: y - dy * 4.1 - 1.12 * s1 }), sx = q.x, sy = q.y, sz = q.z, s0 = q.u.scale, at0 = grip(A.x, A.y); q.u.face = dx >= 0 ? 1 : -1; q.u.mood = 'air';
      await g.loop((_, t) => { const k = clamp(t / (top ? 0.3 : 0.36)); q.x = lerp(sx, at0.x, k); q.y = lerp(sy, at0.y, k) + Math.sin(k * Math.PI) * 2; q.z = lerp(sz, 1.9, k); q.vy = 6 * (1 - 2 * k); q.u.scale = lerp(s0, s1, k); q.spin = hang * k; return k >= 1; });
      q.u.mood = 'float'; g.sound.dip(0.15, 0.1); await g.wait(top ? 0.05 : 0.15);
      g.play('whoosh'); g.play('zap', { vol: 0.35, rate: 0.7 });
      await g.loop((_, t) => { const k = clamp(t / 0.34), x = lerp(A.x, B.x, k), y = lerp(A.y, B.y, k), s = grip(x, y); kn.position.set(x, y, 1.5); q.x = s.x; q.y = s.y; q.vx = dx * 14; q.vy = dy * 14; w.bits.burst('paper', x, y, 1.6, 3, { colours: ['#f6d58c', CAKES[order.id]!.icing, '#fffaf0', '#cf2f3a'], speed: 3, size: 0.22, floor: 0.02 }); return k >= 1; });
      g.play('crack'); w.shake(0.22); q.vx = q.vy = 0;
      // off the end of the knife and on to the plate
      q.u.mood = 'flail'; const fx = q.x, fy = q.y, fz = q.z; g.during((dt, t) => { const k = clamp(t / 0.42); if (q.state !== 'show') return true; q.x = lerp(fx, PLATE.x, k); q.y = lerp(fy, PLATE.y, k) + Math.sin(k * Math.PI) * 1.5; q.z = lerp(fz, PLATE.z, k); q.spin = lerp(hang, dx >= 0 ? -6.2832 : 6.2832, k); if (k >= 1) { q.spin = 0; q.u.punch(-0.45); q.u.mood = 'idle'; g.play('ding', { rate: 0.8, vol: 0.6 }); return true; } void dt; });
      g.during((dt, t) => { kn.position.x += dx * 9 * dt; kn.position.y += (dy * 9 - t * 26) * dt; kn.rotation.z += 7 * dt; if (kn.position.y < -5 || t > 1.4) { scrap(kn); return true; } });
      await g.wait(top ? 0.3 : 0.4);

      // ---- the two pieces, and the truth
      const [pa, pb] = slice(poly, c), nx = -(c[3]! - c[1]!) / L, ny = (c[2]! - c[0]!) / L, who = sides(q), parts: { o: THREE.Group; to: Dog; tag: THREE.Sprite; cx: number; cy: number; dir: number }[] = [];
      ([pa, pb] as const).forEach((bits, i) => {
        if (!bits.length || (q.err >= LOST && (i ? 1 - q.share : q.share) < 0.5)) return; const sgn = i ? -1 : 1, o = cakePiece(order.id, bits, (x, y) => sideOf(c, x, y) * sgn > 0); o.position.set(0, CY, 0); w.set.add(o);
        let bx = 0, by = 0, m = 0; for (const b of bits) for (let j = 0; j < b.length; j += 2) { bx += wx(b[j]!); by += wy(b[j + 1]!); m++; } const v = i ? 1 - q.share : q.share, tag = label(String(pct(v)), 1.5); tag.visible = false; w.set.add(tag); parts.push({ o, to: who[i] === 'big' ? big : small, tag, cx: bx / m, cy: by / m, dir: sgn });
      });
      if (whole) { scrap(whole); whole = null; } g.play('drum'); const gone = q.err >= LOST;
      await g.loop((_, t) => { const k = clamp(t / 0.4), e = 1 - (1 - k) ** 3, pop = clamp(t / 0.22); for (const r of parts) { const m = r.dir * e * (gone ? 0 : 0.62); r.o.position.set(nx * m, CY - ny * m, 0); r.o.rotation.y = gone ? 0 : (nx * r.dir > 0 ? -1 : 1) * e * 0.34 * Math.abs(nx); r.o.rotation.x = gone ? 0 : (ny * r.dir > 0 ? -1 : 1) * e * 0.22 * Math.abs(ny); r.tag.visible = true; const z = 1 + Math.sin(pop * Math.PI) * 0.4; r.tag.scale.set(r.tag.userData.w * pop * z, r.tag.userData.h * pop * z, 1); r.tag.position.set(clamp(r.cx + nx * m * 1.6, -2.9, 2.9), CY + clamp(r.cy - ny * m * 1.6, -1.35, 2.1), 2); } return k >= 1; });
      const lo = Math.min(q.share, 1 - q.share), hi = 1 - lo, f = (v: number) => (top ? (v * 100).toFixed(1) : String(pct(v)));
      g.hud.prompt(gone ? 'Missed the cake!' : `${f(lo)} and ${f(hi)}`, top && !gone ? `Best cut of this cake: ${q.p.name}` : q.p.name, true); g.play(top ? 'chime' : 'gasp'); g.sound.dip(1, 0.6);
      const bad = q.err >= 5; if (top && !bad) g.sound.ladder(6); await g.wait(bad ? 0.75 : 0.5);

      // ---- dinner
      const victim = cheated(q); for (const d of dogs) { d.busy = true; d.mouth = true; }
      const from = parts.map(r => r.o.position.clone()); g.play('whoosh', { rate: 1.3 });
      await g.loop((_, t) => { const k = clamp(t / 0.34), e = k * k; parts.forEach((r, i) => { const m = mouth(r.to), z = lerp(1, 0.16, e); r.o.scale.setScalar(z); r.o.position.set(lerp(from[i]!.x, m.x - r.cx * z, e), lerp(from[i]!.y, m.y - r.cy * z, e) + Math.sin(k * Math.PI) * 1.2, lerp(0, m.z, e)); r.tag.visible = k < 0.35; }); return k >= 1; });
      for (const r of parts) { scrap(r.o); r.tag.material.map?.dispose(); r.tag.material.dispose(); r.tag.removeFromParent(); r.to.shut.punch(-0.25); const m = mouth(r.to); w.bits.burst('paper', m.x, m.y, m.z + 0.5, 10, { colours: ['#f6d58c', CAKES[order.id]!.icing, '#fffaf0'], speed: 4, floor: 0.02 }); }
      for (const d of dogs) { d.mouth = false; d.busy = false; } g.play('munch'); g.play('munch', { delay: 0.18, rate: 1.2 });
      if (bad) { await eat(q, victim); q.u.scale = sc; }
      else {
        for (const d of dogs) d.mood = 'cheer'; q.u.mood = 'cheer'; g.hit({ x: q.x, y: q.y, z: q.z, tall: 2.4 }, 2, q.p.c); g.play('cheer', { vol: 0.8 }); w.bits.burst('petal', q.x, 5, q.z, 26, { colours: ['#e5342b', '#f56fae', '#ffc61a'], speed: 3, up: 1, floor: 0.02 });
        if (top) void g.say('cake.best', { p: q.p }).catch(() => {});
        if (q.err < 1) g.bonus(q.p, 80, 'Spot on!'); await g.wait(0.8); for (const d of dogs) d.mood = 'idle'; q.state = 'fly'; q.vx = q.hx / 0.75; q.vy = 8; q.vz = (q.hz - q.z) / 0.75; q.vs = 0; q.u.scale = sc;
      }
      const u = w.puppetOf(q.p); if (u) g.later(0.9, () => w.untag(u)); star = null; g.hud.prompt(null);
    };

    // ---- four cakes
    const pick = (a: string[]) => g.rng.pick(a);
    const menu: Order[] = [
      { id: pick(['bitten', 'heart']), want: 0.5, ask: 'Cut it in half!', sub: '50 for each dog', secs: 8, jig: 0 },
      { id: pick(['swan', 'boot', 'teapot', 'nowhere']), want: 0.5, ask: 'Exactly in half!', sub: '50 for each dog', secs: 7, jig: 0 },
      { id: pick(['star', 'fish', 'banana']), want: 0.25, ask: 'Cut off one quarter!', sub: 'Small dog 25, big dog 75', secs: 7, jig: 0 },
      { id: pick(['rabbit', 'ghost']), want: 0.1, ask: 'Cut off one tenth!', sub: 'Small dog 10, big dog 90', secs: 6.6, jig: 1 },
    ];
    let missed = false;
    for (let round = 0; round < menu.length; round++) {
      order = menu[round]!; poly = outline(order.id); star = null;
      small.goal = Math.max(small.goal, [2, 2.9, 3.9, 4.9][round]!); if (round > 1) g.sound.hurry(1 + (round - 1) * 0.08);
      // down it comes
      const o = cakePiece(order.id, [poly]); o.userData.y = CY + 9; w.set.add(o); o.position.y = CY + 9; whole = o; hop = 0; w.look(wide, 0.6); g.play('slide', { vol: 0.5 });
      await g.loop((_, t) => { const k = clamp(t / 0.42); o.userData.y = CY + 9 * (1 - k * k); return k >= 1; }); g.play('splat'); w.shake(0.25); w.bits.burst('puff', 0, CY - 2, 1.4, 12, { speed: 5 }); for (const q of gs) { q.u.punch(0.25); if (q.state === 'home') toss(q, 0, 2.6); q.vs = 0; }
      g.during((_, t) => { o.scale.set(1 + Math.sin(t * 24) * 0.1 * Math.exp(-t * 5), 1 - Math.sin(t * 24) * 0.13 * Math.exp(-t * 5), 1); return t > 1.2; });

      for (const q of gs) { q.cut = null; q.at = 0; q.err = LOST; q.share = 0; }
      phase = 'cut'; const end = g.ms + order.secs * 1000;
      g.pads({ k: 'custom', kind: 'cake', id: order.id, ask: order.ask, sub: order.sub, want: order.want, end, jig: order.jig });
      g.hud.prompt(order.ask, round ? order.sub : 'Half for each dog, or they get cross', true);
      if (round) void g.say(round === 1 ? 'cake.odd' : round === 2 ? 'cake.quarter' : 'cake.last').catch(() => {});
      if (round === 3) g.later(2.9, () => { if (phase === 'cut') gulp(); });
      await g.gather({ secs: order.secs, done: p => p.done && g.ms - of.get(p)!.at > 1000 });
      await g.wait(0.42); phase = 'over'; g.hud.prompt(null);

      // ---- sums
      for (const q of gs) {
        if (q.cut) { q.share = share(poly, q.cut); const m = Math.min(q.share, 1 - q.share); q.err = m < 0.004 ? LOST : Math.abs(m - order.want) * 100; const what = order.want === 0.5 ? 'half' : order.want === 0.25 ? 'a quarter' : 'a tenth', why = q.err >= LOST ? 'Missed an entire cake' : order.want === 0.5 ? `Called ${pct(m)} and ${100 - pct(m)} a fair half` : `Thought ${pct(m)} percent was ${what}`; if (!q.low || q.err > q.low.err) q.low = { err: q.err, why }; }
        q.total += q.err;
      }
      const table = [...gs].sort((a, b) => a.total - b.total), cutters = gs.filter(q => q.cut).sort((a, b) => a.err - b.err);

      if (!cutters.length) {
        for (const q of gs) g.up(q.p, { r: { c: null, a: 0, err: LOST, word: 'Nobody cut it!', note: 'Look at the TV!' } });
        void g.say('cake.none').catch(() => {}); const d = round % 2 ? small : big; d.busy = true; d.mouth = true; g.play('growl');
        const x0 = d.x, z0 = d.z, y0 = d.y; await g.loop((_, t) => { const k = clamp((t - 0.5) / 0.22), e = k * k; d.x = lerp(x0, 0, e); d.z = lerp(z0, 2, e); d.y = lerp(y0, CY - mouthY(d), e); return k >= 1; });
        d.mouth = false; d.shut.punch(-0.5); if (whole) { scrap(whole); whole = null; } g.play('munch'); g.play('crack'); w.shake(0.5); w.bits.burst('paper', 0, CY, 2.6, 40, { colours: ['#f6d58c', CAKES[order.id]!.icing, '#fffaf0'], speed: 7, floor: 0.02 }); d.goal = Math.min(5.6, d.goal + 0.4);
        for (const q of gs) toss(q, q.hx * 0.3, g.rng.range(4, 8)); await g.wait(0.5); d.busy = false; await g.wait(0.9); continue;
      }

      // ---- everybody's cut at once, then everybody's own result on their own phone
      const bar = new THREE.BoxGeometry(S * 1.24, 0.1, 0.04); g.play('ding');
      cutters.forEach((q, i) => { const c = q.cut!, dx = wx(c[2]!) - wx(c[0]!), dy = wy(c[3]!) - wy(c[1]!), m = Math.hypot(dx, dy), k = -((wx(c[0]!) * dx + wy(c[1]!) * dy) / m), b = new THREE.Mesh(bar, paint(q.p.c)); b.position.set(wx(c[0]!) + (dx / m) * k, CY + wy(c[1]!) + (dy / m) * k, DEEP + 0.2 + i * 0.006); b.rotation.z = Math.atan2(dy, dx); b.scale.x = 0.01; lines.add(b); });
      g.during((_, t) => { lines.children.forEach((b, i) => { b.scale.x = clamp(t * 5 - (i / cutters.length) * 1.4, 0.01, 1); }); return t > 0.7; });
      phase = 'judge';
      for (const q of gs) { const e = q.err, place = table.findIndex(k => k.total >= q.total - 1e-6) + 1; g.up(q.p, { r: { c: q.cut, a: q.share, err: e, word: !q.cut ? 'You never cut it!' : e >= LOST ? 'You missed the cake!' : e < 1 ? 'Perfect!' : e < 3 ? 'Superb!' : e < 7 ? 'Quite fair' : e < 14 ? 'A bit greedy' : e < 25 ? 'Outrageous!' : 'Criminal!', note: `${e >= LOST ? 'Very far' : e.toFixed(1)} out. You are ${ordinal(place)}.` } }); }
      await g.wait(0.7);
      for (const b of [...lines.children]) b.removeFromParent(); bar.dispose();

      // ---- the worst of them, or nearly the worst if we have seen a lot of them already
      const best = cutters.filter(q => q.err < cutters[0]!.err + 0.05).sort((a, b) => a.p.spot - b.p.spot)[0]!;
      // missing the whole cake is funny once. After that, somebody who hit it comes first
      const hits = cutters.filter(q => q.err < LOST), pool = missed && hits.some(q => q !== best && q.err >= 5) ? hits : cutters, far = pool[pool.length - 1]!.err;
      const bads = pool.filter(q => q !== best && q.err >= 5 && q.err >= far * 0.55), m = Math.min(...bads.map(q => q.p.spot)), shame = bads.filter(q => q.p.spot === m).sort((a, b) => b.err - a.err)[0];
      if (shame) { if (shame.err >= LOST) missed = true; await reveal(shame, false); const again = cakePiece(order.id, [poly]); again.position.y = CY; again.userData.y = CY; w.set.add(again); whole = again; again.scale.setScalar(0.01); g.play('pop'); g.during((_, t) => { again.scale.setScalar(clamp(t * 5, 0.01, 1)); return t > 0.3; }); }
      await reveal(best, true);

      // ---- seconds: the dogs have some left over, and they know who to thank
      w.look(wide, 0.5); phase = 'judge';
      const guilty = gs.filter(q => q !== shame && q !== best && q.err >= 8).sort((a, b) => b.err - a.err).slice(0, 12);
      // a small crowd all get their number, a big one only the culprits, by name. The rest have it on their phones
      for (const q of n > 14 ? guilty.slice(0, 5) : gs) { const e = !q.cut ? 'No cut!' : q.err >= LOST ? 'Missed!' : q.err.toFixed(1) + ' out'; w.tag(q.u, n > 14 ? `${q.p.name}: ${e}` : e, { c: q.p.c, secs: 2.3, size: n > 14 ? 0.8 : n > 8 ? 0.82 : 1 }); }
      guilty.forEach((q, i) => g.later(0.25 + i * 0.09, () => { const d = q.hx < 0 ? big : small, a = mouth(d); d.shut.punch(0.12); lob(a, 1.9, '#fffaf0', 0.55, 2.4, () => ({ x: q.x, y: q.y + 1.2 * sc, z: q.z + 0.3 }), () => { splat(q.x, q.y + 1.3 * sc, q.z); w.bits.burst('dot', q.x, q.y + 1.4 * sc, q.z + 0.4, 6, { colours: ['#fffaf0'], speed: 4, size: 0.3, floor: 0.03 }); q.cream = Math.min(5, q.cream + 1); q.u.punch(-0.5); g.play('splat', { pan: q.x / 12, vol: 0.6 }); g.moment(q.p, 1); toss(q, Math.sign(q.hx) * g.rng.range(1, 3), g.rng.range(3, 5.5)); g.fx(q.p, { f: '#fffaf0', m: 'SPLAT!', sub: 'Pie for you', v: [80, 30, 40], s: 'thud', ms: 900 }); }); }));
      if (round === 1) void g.say('cake.grow').catch(() => {});
      await g.wait(round === 3 ? 1 : 0.45 + guilty.length * 0.03); phase = 'over';
    }

    // ---- the winner rides the dog that used to be small
    ungulp();
    const order2 = g.rank(p => -of.get(p)!.total, g.players, 0.05), win = of.get(order2[0]![0]!)!, tops = new Set(order2[0]);
    if (win.total < LOST * 4) {
      crowned = true; phase = 'judge'; star = win; small.goal = 4.4; win.state = 'show'; win.u.mood = 'air'; const x0 = win.x, y0 = win.y, z0 = win.z, s0 = win.u.scale; g.play('jump'); w.look({ x: small.hx - 2, y: 6.6, z: 14.5, lx: small.hx - 0.9, ly: 5.1, lz: -1, fov: 34 }, 0.8);
      const head = () => small.y + (0.53 + small.shut.h * 0.9) * small.size; await g.loop((_, t) => { const k = clamp(t / 0.65); win.x = lerp(x0, small.x, k); win.y = lerp(y0, head(), k) + Math.sin(k * Math.PI) * 2.2; win.z = lerp(z0, small.z + 0.12, k); win.u.scale = lerp(s0, 1.25, k); return k >= 1; });
      small.shut.punch(-0.2); win.u.mood = 'cheer'; small.mood = 'dance'; big.mood = 'sad'; w.untag(win.u); w.tag(win.u, win.p.name, { c: win.p.c, size: 1.4 }); g.hit(win.u, 3, win.p.c); w.bits.confetti(small.hx - 1, 9, 1, 12, 130); g.play('win'); g.play('cheer'); for (const q of gs) if (q !== win && q.state === 'home') toss(q, 0, g.rng.range(3, 5)); g.during(() => { win.y = head(); });
      await g.wait(1.7);
    } else await g.wait(0.6);
    const flops = gs.filter(q => !tops.has(q.p) && q.low).sort((a, b) => (b.eaten ? 100 : 0) + b.low!.err - ((a.eaten ? 100 : 0) + a.low!.err)), flop = flops[0];
    g.finish({ order: order2, best: win.total < LOST * 4 ? `Four cakes, only ${win.total.toFixed(1)} out` : 'Nobody touched a single cake', worst: flop ? { p: flop.p, why: flop.eaten > 1 ? `Eaten ${['', '', 'twice', 'three times', 'four times'][flop.eaten]} by hungry dogs` : flop.low!.why + (flop.eaten && flop.low!.err >= LOST ? ', then got eaten' : '') } : undefined });
  },
};
export default cake;
