import * as THREE from 'three';
import { clamp, damp, plural } from '../../shared/rng';
import type { Game, Round } from '../game';
import type { Player } from '../players';
import { cutShape, disc, paint } from '../world/kit';
import type { Puppet } from '../world/puppet';
import { green } from '../world/sets';

/**
 * Slingshot Sumo. Everybody aims in secret on their own phone, all the arrows appear at once,
 * everybody launches at once. Fall in the custard and you fight on from there with cabbages.
 */
interface Fighter { p: Player; u: Puppet; x: number; z: number; vx: number; vz: number; y: number; vy: number; r: number; m: number; out: number; touched: Player | null; kos: number; spin: number; angle: number; aim: { a: number; p: number } }
interface Veg { by: Fighter; o: THREE.Object3D; x: number; z: number; y: number; vx: number; vz: number; vy: number; r: number; m: number; live: number }

const TOP = 2.4; // height of the cheese
const MOAT = 0.25; // surface of the custard

function cabbage(): THREE.Object3D { const g = new THREE.Group(); const c = new THREE.Mesh(new THREE.IcosahedronGeometry(0.42, 1), paint('#6fae4b')); c.castShadow = true; g.add(c); for (let i = 0; i < 5; i++) { const l = new THREE.Mesh(new THREE.SphereGeometry(0.44, 8, 6, 0, 2, 0.4, 1.4), paint(i % 2 ? '#8cc765' : '#5d9a3f')); l.rotation.set(i, i * 1.7, i * 0.6); l.castShadow = true; g.add(l); } return g; }

let R = 6, cheese: THREE.Group, arrows: THREE.Group;

function buildCheese(g: Game, radius: number) {
  const o = new THREE.Group(); const wheel = disc(radius, TOP, '#f6c83f', 72); o.add(wheel);
  const side = new THREE.Mesh(new THREE.CylinderGeometry(radius + 0.02, radius + 0.02, TOP - 0.02, 72, 1, true), paint('#e8a92c')); side.position.y = -TOP / 2; side.receiveShadow = true; o.add(side);
  const rind = new THREE.Mesh(new THREE.TorusGeometry(radius - 0.12, 0.1, 8, 72), paint('#fff0b8')); rind.rotation.x = Math.PI / 2; rind.position.y = 0.0; o.add(rind);
  for (let i = 0; i < 16; i++) { const a = i * 2.4, q = Math.sqrt((i + 0.5) / 16) * radius * 0.86, s = 0.16 + ((i * 7) % 5) * 0.075; const h = new THREE.Mesh(new THREE.CircleGeometry(s, 20), paint('#dd9f22')); h.rotation.x = -Math.PI / 2; h.position.set(Math.cos(a) * q, 0.012, Math.sin(a) * q); h.receiveShadow = true; o.add(h); }
  for (let i = 0; i < 26; i++) { const a = (i / 26) * Math.PI * 2, s = 0.13 + ((i * 5) % 4) * 0.07; const h = new THREE.Mesh(new THREE.CircleGeometry(s, 16), paint('#cf8f1c')); h.position.set(Math.cos(a) * (radius + 0.035), -0.4 - ((i * 3) % 5) * 0.34, Math.sin(a) * (radius + 0.035)); h.rotation.y = Math.PI / 2 - a; o.add(h); }
  o.position.y = TOP; g.world.set.add(o); return o;
}

const sumo: Round = {
  id: 'sumo', name: 'Slingshot Sumo', how: 'Pull back, let go, stay on the cheese.', mood: 'chaos', thumb: 'sling', min: 2, max: 40, secs: 75, music: 'chaos', light: 'day',
  lines: {
    'sumo.title': [{ w: 'R', t: 'Slingshot Sumo. The rules are simple. The cheese is not.' }, { w: 'R', t: 'Sumo wrestling. On cheese. As the ancients intended.' }, { w: 'D', t: 'Somebody is about to end up in the custard. I can feel it.' }],
    'sumo.one': [{ w: 'R', t: '{p} is in the custard.' }, { w: 'R', t: '{p} has left the cheese.' }, { w: 'D', t: 'Oh no! Straight in the custard!' }, { w: 'R', t: 'Goodbye, {p}.' }, { w: 'D', t: 'That is a very sticky exit.' }, { w: 'R', t: '{p} will be tasting that for weeks.' }],
    'sumo.many': [{ w: 'R', t: 'Good heavens. That is half the field.' }, { w: 'D', t: 'They just keep falling in!' }, { w: 'R', t: 'It is raining contestants.' }, { w: 'D', t: 'Custard everywhere, Reginald!' }],
    'sumo.self': [{ w: 'R', t: '{p} left without any help at all.' }, { w: 'R', t: 'Nobody touched {p}. Nobody.' }, { w: 'D', t: 'Did they just throw themselves off?' }],
    'sumo.none': [{ w: 'R', t: 'Nobody fell. How disappointing.' }, { w: 'D', t: 'Everybody is still on! Somebody push somebody!' }],
    'sumo.nibble': [{ w: 'D', t: 'The cheese is getting smaller!' }, { w: 'R', t: 'Somebody has been eating the arena.' }],
    'sumo.two': [{ w: 'R', t: 'Two remain. One cheese.' }, { w: 'D', t: 'It is just the two of them now!' }],
  },

  set(g) {
    const n = g.players.length; R = 2.7 + Math.sqrt(n) * 0.95;
    green(g.world, { width: Math.max(24, R * 3.4), back: -R - 4.5 });
    const dish = disc(R + 3.4, 0.7, '#e9eef2', 72); g.world.add(dish, 0, 0.55, 0);
    const rim = new THREE.Mesh(new THREE.TorusGeometry(R + 3.4, 0.26, 10, 80), paint('#6fa8d6')); rim.rotation.x = Math.PI / 2; rim.castShadow = true; g.world.add(rim, 0, 0.55, 0);
    const custard = disc(R + 3.2, 0.1, '#ffdf6b', 72); g.world.add(custard, 0, MOAT + 0.42, 0);
    g.world.every((_, t) => { custard.position.y = MOAT + 0.42 + Math.sin(t * 1.4) * 0.03; });
    cheese = buildCheese(g, R); arrows = new THREE.Group(); g.world.set.add(arrows);
    const d = 7 + R * 2.55; g.world.look({ x: 0, y: 3 + d * 0.5, z: d * 0.92, lx: 0, ly: 1.7, lz: 0.5, fov: 31 }, 0); g.world.spread(R + 7);
  },

  async play(g) {
    const w = g.world, n = g.players.length, sc = n > 20 ? 0.78 : n > 9 ? 0.92 : 1.15, fs: Fighter[] = [], veg: Veg[] = [];
    let outs = 0, radius = R, solving = false;
    g.players.forEach((p, i) => {
      const ring = n <= 6 ? 0 : i % 3 === 0 && n > 12 ? 1 : 0, a = (i / n) * Math.PI * 2 + 0.4, q = R * (ring ? 0.36 : 0.68), u = w.puppet(p); u.scale = sc;
      const f: Fighter = { p, u, x: Math.cos(a) * q, z: Math.sin(a) * q, vx: 0, vz: 0, y: TOP, vy: 0, r: 0.62 * sc, m: p.body.heft ** 1.6, out: 0, touched: null, kos: 0, spin: 0, angle: a, aim: { a: 0, p: 0 } };
      u.place(f.x, TOP, f.z); u.face = f.x > 0 ? -1 : 1; fs.push(f);
    });
    w.tagAll(g.players, 12);
    const on = () => fs.filter(f => !f.out);

    // ---- physics, running all the time
    const fell: Fighter[] = [];
    g.during(dt => {
      const bodies: (Fighter | Veg)[] = [...fs.filter(f => !f.out || f.y > MOAT + 0.5), ...veg];
      for (const b of bodies) { b.x += b.vx * dt; b.z += b.vz * dt; }
      for (let i = 0; i < bodies.length; i++) for (let j = i + 1; j < bodies.length; j++) {
        const a = bodies[i]!, b = bodies[j]!, dx = b.x - a.x, dz = b.z - a.z, d = Math.hypot(dx, dz) || 1e-4, min = a.r + b.r; if (d >= min || Math.abs(a.y - b.y) > 1.1) continue;
        const nx = dx / d, nz = dz / d, push = (min - d) / (a.m + b.m); a.x -= nx * push * b.m; a.z -= nz * push * b.m; b.x += nx * push * a.m; b.z += nz * push * a.m;
        const rel = (a.vx - b.vx) * nx + (a.vz - b.vz) * nz; if (rel <= 0) continue;
        const imp = (1.86 * rel) / (1 / a.m + 1 / b.m); a.vx -= (imp / a.m) * nx; a.vz -= (imp / a.m) * nz; b.vx += (imp / b.m) * nx; b.vz += (imp / b.m) * nz;
        const pa = 'p' in a ? a.p : a.by.p, pb = 'p' in b ? b.p : b.by.p; if ('p' in a) a.touched = pb; if ('p' in b) b.touched = pa;
        if (rel > 2.4) { const at = { x: (a.x + b.x) / 2, y: Math.max(a.y, b.y), z: (a.z + b.z) / 2, tall: 1.4 * sc }; g.hit(at, rel > 9 ? 2 : 1); g.play(rel > 9 ? 'thud' : 'boing', { vol: clamp(rel / 10, 0.25, 0.9), pan: a.x / 12 }); for (const q of [a, b]) if ('p' in q) { q.u.punch(-0.3); q.u.jolt(clamp((q === a ? -nx : nx) * rel * 0.09, -0.6, 0.6)); } }
      }
      for (const f of fs) {
        if (!f.out) {
          const s = Math.hypot(f.vx, f.vz), k = Math.max(0, s - (3.6 * f.p.body.grip + s * 0.62) * dt) / (s || 1); f.vx *= k; f.vz *= k;
          const d = Math.hypot(f.x, f.z);
          if (d > radius + 0.12) { f.out = ++outs; f.vy = 3.2; fell.push(f); f.u.mood = 'flail'; g.moment(f.p, f.touched ? 1 : 2); g.play('whoosh', { pan: f.x / 12 }); const by = fs.find(q => q.p === f.touched); if (by) by.kos++; g.fx(f.p, { m: 'SPLOSH!', sub: by ? by.p.name + ' did that' : 'All your own work', v: [120, 40, 60], s: 'hurt', ms: 1500 }); if (n > 12) w.tag(f.u, f.p.name, { c: f.p.c, secs: 2.2 }); }
          else { const fast = s > 1.4; f.u.mood = fast ? 'run' : d > radius - 0.55 ? 'flail' : f.p.done && f.p.pad?.k === 'sling' ? 'brace' : 'idle'; if (s > 0.6) f.u.face = f.vx > 0 ? 1 : -1; f.y = TOP; f.u.spin = damp(f.u.spin, 0, 8, dt); }
        } else if (f.y > MOAT + 0.45 || f.vy > 0) {
          f.vy -= 24 * dt; f.y += f.vy * dt; f.vx *= 1 - 0.4 * dt; f.vz *= 1 - 0.4 * dt; f.u.spin += (f.vx > 0 ? -1 : 1) * 5 * dt;
          const d = Math.hypot(f.x, f.z); if (d < radius + f.r) { const k = (radius + f.r) / (d || 1); f.x *= k; f.z *= k; }
          if (f.y <= MOAT + 0.1) { f.y = MOAT; f.vy = 0; w.bits.burst('drop', f.x, 1, f.z, 22, { colours: ['#ffdf6b', '#ffe99a', '#f7c93e'], speed: 5, up: 7, size: 0.32 }); g.play('splash', { pan: f.x / 12 }); w.shake(0.16); f.angle = Math.atan2(f.z, f.x); }
        } else {
          // bobbing about in the custard at the edge of the dish
          const q = radius < R ? R + 1.7 : R + 1.7, tx = Math.cos(f.angle) * q, tz = Math.sin(f.angle) * q; f.x = damp(f.x, tx, 1.6, dt); f.z = damp(f.z, tz, 1.6, dt); f.vx = f.vz = 0; f.y = MOAT - 0.28 + Math.sin(g.now * 2 + f.angle * 5) * 0.09; f.u.spin = damp(f.u.spin, Math.sin(g.now * 1.4 + f.angle * 3) * 0.12, 5, dt); f.u.mood = f.p.done && f.p.pad?.k === 'sling' ? 'brace' : 'float'; f.u.face = f.x > 0 ? -1 : 1;
        }
        const u = f.u; u.x = f.x; u.y = f.y; u.z = f.z; u.vx = f.vx; u.vz = f.vz; u.vy = f.vy;
      }
      // the custard is crowded: keep swimmers apart
      const sw = fs.filter(f => f.out && f.y < 1); for (const a of sw) for (const b of sw) if (a !== b) { let d = b.angle - a.angle; d = Math.atan2(Math.sin(d), Math.cos(d)); const min = Math.min(0.3, (Math.PI * 1.9) / Math.max(1, sw.length)); if (Math.abs(d) < min) { const m = (min - Math.abs(d)) * 0.5 * dt * 4; b.angle += d >= 0 ? m : -m; } }
      for (const v of [...veg]) {
        v.live += dt; const d = Math.hypot(v.x, v.z);
        if (v.y > TOP + 0.4 || d > radius) { v.vy -= 20 * dt; v.y += v.vy * dt; if (d <= radius && v.y <= TOP + 0.4) { v.y = TOP + 0.4; v.vy = 0; } } else { const k = 1 - 0.9 * dt; v.vx *= k; v.vz *= k; }
        v.o.position.set(v.x, v.y, v.z); v.o.rotation.z -= v.vx * dt * 1.8; v.o.rotation.x += v.vz * dt * 1.8;
        if (v.y < MOAT) { w.bits.burst('drop', v.x, 1, v.z, 8, { colours: ['#ffdf6b', '#ffe99a'], up: 5 }); g.play('splash', { vol: 0.4 }); }
        if (v.y < MOAT || v.live > 6 || (v.live > 2.5 && Math.hypot(v.vx, v.vz) < 0.4)) { v.o.removeFromParent(); veg.splice(veg.indexOf(v), 1); }
      }
      void solving;
    });

    g.botPlay = (p, dt, send) => {
      const f = fs.find(q => q.p === p), b = p.bot!; if (!f || p.pad?.k !== 'sling') return false;
      if (b.plan !== p.padId) { b.plan = p.padId; b.t = g.rng.range(0.6, 3.6); }
      b.t -= dt; if (b.t > 0 || p.done) return true;
      const foes = on().filter(q => q !== f), edge = Math.hypot(f.x, f.z) / radius; let tx = 0, tz = 0, pow = 0.6;
      if (f.out || !foes.length || g.rng.chance(0.75)) { const t = foes.length ? g.rng.pick(foes) : f; tx = t.x - f.x; tz = t.z - f.z; pow = f.out ? clamp(Math.hypot(tx, tz) / (R * 1.7), 0.3, 1) : clamp(0.35 + Math.hypot(tx, tz) / 9, 0.4, 1) * (edge > 0.6 ? 0.9 : 1); }
      else { tx = -f.x; tz = -f.z; pow = 0.3 + edge * 0.3; }
      send({ a: Math.atan2(-tz, tx) + g.rng.bell() * (1 - b.skill) * 0.7, p: clamp(pow + g.rng.bell() * 0.2 * (1.2 - b.skill), 0.15, 1), t: g.ms }); return true;
    };

    // ---- turns
    for (let turn = 1; turn <= 9; turn++) {
      const alive = on(), secs = turn === 1 ? 11 : 7;
      for (const f of fs) { f.touched = null; f.kos += 0; }
      const end = g.ms + secs * 1000;
      g.pads(p => { const f = fs.find(q => q.p === p)!; return { k: 'sling', label: f.out ? 'Fire a cabbage!' : 'Pull back!', sub: f.out ? 'Knock them off' : turn === 1 ? 'Everyone launches together' : 'Stay on the cheese', end }; });
      g.hud.prompt(turn === 1 ? 'Pull back and aim!' : alive.length === 2 ? 'Final two!' : `${plural(alive.length, 'contestant')} left`, turn === 1 ? 'Everybody launches together' : undefined, true);
      if (alive.length === 2 && turn > 1) void g.say('sumo.two').catch(() => {});
      await g.gather({ secs, done: p => p.done });
      await g.wait(0.28); g.hud.prompt(null);

      // ---- all the arrows at once: now you know who betrayed you
      for (const f of fs) f.aim = { ...f.p.aim };
      for (const f of fs) if (f.aim.p > 0.06) { const L = 0.9 + f.aim.p * 2.5, a = cutShape([0, -0.17, L - 0.5, -0.17, L - 0.5, -0.42, L, 0, L - 0.5, 0.42, L - 0.5, 0.17, 0, 0.17], 0.07, f.p.c); const o = new THREE.Group(); a.rotation.x = -Math.PI / 2; o.add(a); o.position.set(f.x, (f.out ? 0.75 : TOP) + 0.05, f.z); o.rotation.y = f.aim.a; o.scale.setScalar(0.01); o.userData.t = 0; arrows.add(o); }
      g.play('ding'); g.during((dt, t) => { for (const o of arrows.children) { const k = clamp(t * 6 - (o.id % 5) * 0.08); o.scale.setScalar(Math.max(0.01, k * (1 + Math.sin(k * Math.PI) * 0.3))); } return t > 0.6; });
      await g.wait(n > 15 ? 1.15 : 0.95);
      for (const o of [...arrows.children]) { o.traverse(m => (m as THREE.Mesh).geometry?.dispose()); o.removeFromParent(); }

      // ---- launch
      g.play('go', { vol: 0.5 }); g.play('whoosh'); fell.length = 0; g.fx(g.players, { v: [40] }); g.rest('Look at the TV!');
      for (const f of fs) {
        const dx = Math.cos(f.aim.a), dz = -Math.sin(f.aim.a); if (f.aim.p <= 0.06) continue;
        if (!f.out) { const v = (3 + f.aim.p * 12.5) / Math.sqrt(f.m); f.vx += dx * v; f.vz += dz * v; f.u.punch(0.45); w.bits.burst('puff', f.x, TOP + 0.2, f.z, 5); }
        else { const o = cabbage(); w.set.add(o); const dist = 1.5 + f.aim.p * (R * 1.9), T = 0.75; veg.push({ by: f, o, x: f.x, z: f.z, y: 2, vx: (dx * dist) / T, vz: (dz * dist) / T, vy: 9, r: 0.42, m: 0.62, live: 0 }); f.u.punch(0.3); g.play('pop', { vol: 0.5 }); }
      }
      let quiet = 0, slowed = false; const inPlay = on().length;
      await g.loop((dt, t) => {
        const a = on(), busy = a.some(f => Math.hypot(f.vx, f.vz) > 0.5) || fs.some(f => f.out && f.y > MOAT + 0.5) || veg.some(v => v.live < 1.6);
        // somebody important is teetering: savour it
        if (!slowed && a.length <= 3 && inPlay > 1 && a.some(f => Math.hypot(f.x, f.z) > radius - 0.7 && Math.hypot(f.vx, f.vz) > 1.5)) { slowed = true; w.slow = 0.35; g.play('ooh'); g.later(0.7, () => { w.slow = 1; }); }
        quiet = busy ? 0 : quiet + dt; return quiet > 0.25 || t > 6;
      });
      const now = [...fell], self = now.find(f => !f.touched);
      if (now.length >= 3) void g.say('sumo.many').catch(() => {}); else if (self) void g.say('sumo.self', { p: self.p }).catch(() => {}); else if (now[0]) void g.say('sumo.one', { p: now[0].p }).catch(() => {}); else if (turn > 1) void g.say('sumo.none').catch(() => {});
      for (const f of now) g.spot(f.p, f.p.name, 1.4);
      if (now.length) await g.wait(1.1);
      if (on().length <= 1) break;

      // ---- something nibbles the arena
      const to = Math.max(1.5, radius * (turn > 4 ? 0.66 : 0.8)), from = radius; g.play('munch'); g.play('munch', { delay: 0.22 }); g.play('munch', { delay: 0.44 });
      for (let i = 0; i < 30; i++) { const a = g.rng.range(0, 6.3); w.bits.burst('paper', Math.cos(a) * from, TOP, Math.sin(a) * from, 2, { colours: ['#f6c83f', '#e8a92c', '#fff0b8'], speed: 3, floor: MOAT }); }
      if (turn === 2) void g.say('sumo.nibble').catch(() => {});
      await g.loop((_, t) => { const k = clamp(t / 0.6), step = Math.floor(k * 4) / 4; radius = from + (to - from) * step; const s = radius / R; cheese.scale.set(s, 1, s); return k >= 1; });
      await g.wait(0.25); if (on().length <= 1) break;
    }

    // ---- decide
    const left = on(), last = left.sort((a, b) => Math.hypot(a.x, a.z) - Math.hypot(b.x, b.z)), champ = last[0] ?? [...fs].sort((a, b) => b.out - a.out)[0]!;
    champ.u.mood = 'cheer'; w.look({ x: champ.x * 0.6, y: champ.y + 5, z: champ.z + 11, lx: champ.x, ly: champ.y + 1.2, lz: champ.z }, 0.8); g.hit(champ.u, 3, champ.p.c); g.play('win'); g.play('cheer'); w.tag(champ.u, champ.p.name, { c: champ.p.c, size: 1.4 }); await g.wait(1.7);
    const order = g.rank(p => { const f = fs.find(q => q.p === p)!; return f === champ ? 1e6 : f.out ? f.out * 10 + f.kos : 1e5; });
    const first = [...fs].filter(f => f.out).sort((a, b) => a.out - b.out)[0], solo = fs.filter(f => f.out && !f.touched && f !== champ).sort((a, b) => a.out - b.out)[0];
    g.finish({ order, best: champ.kos > 1 ? `Knocked ${champ.kos} relatives into custard` : 'Last one on the cheese', worst: solo ? { p: solo.p, why: 'Jumped in the custard without being touched' } : first && first !== champ ? { p: first.p, why: 'First into the custard, face first' } : undefined });
  },
};
export default sumo;
