import * as THREE from 'three';
import { clamp, damp, lerp, plural, smooth } from '../../shared/rng';
import type { Game, Round } from '../game';
import type { Player } from '../players';
import { makeCutout, type Cutout } from '../world/cutout';
import { cutShape, paint } from '../world/kit';
import type { Puppet } from '../world/puppet';
import { Cheese, CHEESES, type Bite } from './_sumo-cheese';
import { Custard } from './_sumo-custard';
import { Mouse } from './_sumo-mouse';
import { coated, kitchen, Middle } from './_sumo-set';

/**
 * Slingshot Sumo. Everybody aims in secret on their own phone, all the arrows appear at once,
 * everybody launches at once. Fall in the custard and you fight on from there with cabbages.
 * A mouse eats the arena, and anybody who is standing on that bit.
 */
type Cause = 'self' | 'shove' | 'jelly' | 'cabbage' | 'mouse';
interface Fighter {
  p: Player; u: Puppet; x: number; z: number; y: number; vx: number; vz: number; vy: number; r: number; m: number;
  /** 0 while on the cheese, otherwise the order in which they left it */ out: number;
  /** inside the mouse */ eaten: boolean; /** in the custard */ wet: boolean; coat: Cutout; clean: Cutout;
  by: Player | null; cause: Cause; kos: number; wins: number; score: number; angle: number; aim: { a: number; p: number };
  /** their worst exit so far, for the prize */ shame: { v: number; why: string }; /** how bad the latest one was */ how: number;
}
interface Veg { by: Fighter; o: THREE.Object3D; x: number; z: number; y: number; vx: number; vz: number; vy: number; r: number; m: number; live: number }

const TOP = 2.4, LEVEL = 0.62, CUSTARD = ['#ffdf6b', '#ffe99a', '#f7c93e'];
const isF = (b: Fighter | Veg): b is Fighter => 'p' in b;

function cabbage(size: number): THREE.Object3D { const g = new THREE.Group(); const c = new THREE.Mesh(new THREE.IcosahedronGeometry(0.42, 1), paint('#6fae4b')); c.castShadow = true; g.add(c); for (let i = 0; i < 5; i++) { const l = new THREE.Mesh(new THREE.SphereGeometry(0.44, 8, 6, 0, 2, 0.4, 1.4), paint(i % 2 ? '#8cc765' : '#5d9a3f')); l.rotation.set(i, i * 1.7, i * 0.6); l.castShadow = true; g.add(l); } g.scale.setScalar(size); return g; }

/** everything that set() builds and play() needs */
interface Stage { R: number; D: number; sc: number; custard: Custard; cheese: Cheese; middle: Middle; mouse: Mouse; judges: Puppet[]; arrows: THREE.Group }
let S: Stage;
/** the camera, closer when `k` is smaller */
const frame = (k: number) => { const d = (5.9 + S.D * 1.9) * k * (0.99 + S.sc * 0.06); return { x: 0, y: 2 + d * 0.54, z: d * 0.92, lx: 0, ly: 1.75 + Math.max(0, S.sc - 1.28) * 2.2, lz: lerp(1.2, 0.5, k), fov: 31 }; };

const sumo: Round = {
  id: 'sumo', name: 'Slingshot Sumo', how: 'Pull back, let go, stay on the cheese.', mood: 'chaos', thumb: 'sling', min: 2, max: 40, secs: 65, music: 'chaos', light: 'day',
  lines: {
    'sumo.title': [{ w: 'R', t: 'Slingshot Sumo. The rules are simple. The cheese is not.' }, { w: 'R', t: 'Sumo wrestling. On cheese. As the ancients intended.' }, { w: 'D', t: 'Somebody is about to end up in the custard. I can feel it.' }],
    'sumo.one': [{ w: 'R', t: '{p} is in the custard.' }, { w: 'R', t: '{p} has left the cheese.' }, { w: 'D', t: 'Oh no! Straight in the custard!' }, { w: 'R', t: 'Goodbye, {p}.' }, { w: 'D', t: 'That is a very sticky exit.' }, { w: 'R', t: '{p} will be tasting that for weeks.' }],
    'sumo.many': [{ w: 'R', t: 'Good heavens. That is half the field.' }, { w: 'D', t: 'They just keep falling in!' }, { w: 'R', t: 'It is raining contestants.' }, { w: 'D', t: 'Custard everywhere, Reginald!' }],
    'sumo.self': [{ w: 'R', t: '{p} left without any help at all.' }, { w: 'R', t: 'Nobody touched {p}. Nobody.' }, { w: 'D', t: 'Did they just throw themselves off?' }],
    'sumo.mouse': [{ w: 'D', t: 'Reginald, that is not a contestant.' }, { w: 'R', t: 'Remain calm. It is only here for the cheese.' }, { w: 'D', t: 'Do not stand on the red bit!' }, { w: 'R', t: 'The caretaker assured me there were no mice.' }],
    'sumo.eaten': [{ w: 'R', t: 'The mouse has eaten {p}.' }, { w: 'D', t: 'It spat them out! That is almost ruder!' }, { w: 'R', t: 'Returned to sender: {p}.' }, { w: 'D', t: 'They have seen the inside of a mouse!' }, { w: 'R', t: 'Too salty, apparently.' }],
    'sumo.two': [{ w: 'R', t: 'Two remain. One cheese.' }, { w: 'D', t: 'It is just the two of them now!' }, { w: 'R', t: 'A duel. On dairy.' }],
    'sumo.fresh': [{ w: 'R', t: 'Bring out another cheese.' }, { w: 'D', t: 'Fresh cheese! Everybody back on!' }, { w: 'R', t: 'We have plenty of cheese. We planned for this.' }],
    'sumo.feast': [{ w: 'R', t: 'We shall be needing a new champion.' }, { w: 'D', t: 'Well. They did win.' }, { w: 'R', t: 'A short reign, but a good one.' }, { w: 'D', t: 'Congratulations! Oh. Oh no.' }],
  },

  set(g) {
    const n = g.players.length, R = 3 + Math.sqrt(n) * 0.85, D = R + 2.5, w = g.world;
    const { judges } = kitchen(g, D);
    const custard = new Custard(w, D, LEVEL), cheese = new Cheese(R, TOP, CHEESES[0]!), arrows = new THREE.Group();
    w.add(cheese.group, 0, TOP, 0); w.set.add(arrows);
    S = { R, D, sc: clamp(1.86 - 0.25 * Math.log(n), 0.98, 1.6), custard, cheese, middle: new Middle(g, false, R, TOP), mouse: new Mouse(g, R * 1.02), judges, arrows };
    w.look(frame(1), 0); w.spread(R + 7);
  },

  async play(g) {
    const w = g.world, n = g.players.length, { R, D, sc, custard, mouse, arrows, judges } = S, veg: Veg[] = [], began = g.now, best3 = n <= 5;
    let outs = 0, round = 0, stop = 0, zones: Bite[] = [], urgent = 0, live = true, duel = false, met = false, boomed = 0;
    const fs: Fighter[] = g.players.map((p, i) => {
      const u = w.puppet(p); u.scale = sc;
      return { p, u, x: 0, z: 0, y: TOP, vx: 0, vz: 0, vy: 0, r: 0.6 * sc, m: p.body.heft ** 1.6, out: 0, eaten: false, wet: false, clean: u.cut, coat: makeCutout(coated(p.look ?? p.d ?? { s: [], e: [] }, i), 256), by: null, cause: 'self', kos: 0, wins: 0, score: 0, angle: 0, aim: { a: 0, p: 0 }, shame: { v: 0, why: '' }, how: 0 };
    });
    const on = () => fs.filter(f => !f.out), of = (p: Player | null) => fs.find(f => f.p === p);

    /** Nobody may stand behind anybody: shuffle people sideways until everyone can be seen. */
    const spread = (list: Fighter[]) => {
      const q = list.map(f => ({ x: f.x, z: f.z, x0: f.x, z0: f.z })), wide = 1.45 * sc, deep = (n > 12 ? 1.8 : 2.4) * sc;
      const roomy = (x: number, z: number) => S.cheese.room(x, z);
      for (let k = 0; k < 60; k++) {
        const part = (a: { x: number; z: number }, b: { x: number; z: number } | null, bx: number, bz: number, wd: number, dp: number) => { const dx = bx - a.x || 0.01, dz = bz - a.z, ox = wd - Math.abs(dx), oz = dp - Math.abs(dz); if (ox <= 0 || oz <= 0) return; const s = b ? 0.25 : 0.5; if (ox < oz * 1.4) { a.x -= Math.sign(dx) * ox * s; if (b) b.x += Math.sign(dx) * ox * s; } else { const d = Math.sign(dz) || 1; a.z -= d * oz * s; if (b) b.z += d * oz * s; } };
        for (let i = 0; i < q.length; i++) { for (let j = i + 1; j < q.length; j++) part(q[i]!, q[j]!, q[j]!.x, q[j]!.z, wide, deep); const a = q[i]!; if (a.z < 0.2) part(a, null, 0, 0, S.middle.r + 0.55 * sc, 2.2 * sc); }
        for (const a of q) { const d = Math.hypot(a.x, a.z) || 1, need = Math.min(0.75 * sc, Math.max(0.1, roomy(a.x0, a.z0))), over = need - roomy(a.x, a.z); if (over > 0) { a.x -= (a.x / d) * over * 0.7; a.z -= (a.z / d) * over * 0.7; } const mid = S.middle.r + 0.65 * sc, e = Math.hypot(a.x, a.z) || 1; if (e < mid) { a.x *= mid / e; a.z *= mid / e; } }
      }
      return q;
    };
    /** everybody walks to a spot of their own */
    const shuffle = async () => {
      const a = on(), to = spread(a), from = a.map(f => ({ x: f.x, z: f.z })); if (!to.some((q, i) => Math.hypot(q.x - a[i]!.x, q.z - a[i]!.z) > 0.12)) return;
      for (const f of a) f.vx = f.vz = 0;
      await g.loop((_, t) => { const k = smooth(t / 0.45); a.forEach((f, i) => { if (f.out) return; const nx = lerp(from[i]!.x, to[i]!.x, k), nz = lerp(from[i]!.z, to[i]!.z, k); f.u.vx = (nx - f.x) * 30; f.x = nx; f.z = nz; }); return k >= 1; });
    };
    const deal = () => { fs.forEach((f, i) => { const inner = n > 14 && i % 3 === 0, a = (i / n) * Math.PI * 2 + Math.PI / 2 + round * 0.7, q = R * (inner ? 0.42 : 0.74); f.x = Math.cos(a) * q; f.z = Math.sin(a) * q; }); const to = spread(fs); return to.map(q => ({ x: q.x, z: q.z })); };
    const face = (f: Fighter) => { f.u.face = f.x > 0 ? -1 : 1; };
    deal().forEach((q, i) => { const f = fs[i]!; f.x = q.x; f.z = q.z; f.u.place(q.x, TOP, q.z); face(f); });
    const names = () => { const a = on(); for (const f of fs) if (n <= 12 || (!f.out && a.length <= 12)) w.tag(f.u, f.p.name, { c: f.p.c, size: f.out ? 0.72 : n > 12 ? 0.85 : 1 }); };
    if (n <= 12) names(); else for (const p of g.players) w.tag(w.puppet(p), p.name, { c: p.c, secs: 8, size: n > 20 ? 0.62 : 0.75 });

    const shame = (f: Fighter, v: number, why: string) => { if (v > f.shame.v) f.shame = { v, why }; };
    /** somebody has just stopped being on the cheese */
    const leave = (f: Fighter) => {
      f.out = ++outs; f.wet = false; const by = f.cause === 'shove' || f.cause === 'cabbage' ? of(f.by) : undefined; if (by && by !== f) by.kos++;
      const early = outs === 1 ? 0.5 : 0, luck = g.rng.range(0, 1.6), W = {
        self: [3.9, g.rng.pick(['Left the cheese without being touched', 'Aimed carefully. At the custard.', 'Resigned from the cheese at high speed'])],
        jelly: [3.9, S.middle.cow ? 'Kicked into custard by a sleeping cow' : g.rng.pick(['Thrown into custard by a jelly', 'Lost a fight with a jelly'])],
        cabbage: [3.6, by && by !== f ? `Defeated by a cabbage from ${by.p.name}` : 'Defeated by a cabbage'],
        mouse: [4.1, g.rng.pick(['Eaten by a mouse. Returned.', 'Swallowed whole, then sent back', 'Too salty for a mouse'])],
        shove: [outs === 1 ? 3 : 1, outs === 1 ? 'First into the custard, face first' : `Knocked into custard by ${by?.p.name ?? 'a relative'}`],
      } as const, base = W[f.cause], why = base[1], v = base[0] + luck;
      f.how = v + early; shame(f, f.how, why); if (f.cause !== 'mouse') g.moment(f.p, f.how);
      g.fx(f.p, { m: f.cause === 'mouse' ? 'CHOMP!' : 'SPLOSH!', sub: f.cause === 'mouse' ? 'You are inside a mouse' : by ? by.p.name + ' did that' : f.cause === 'jelly' ? (S.middle.cow ? 'The cow did that' : 'The jelly did that') : 'All your own work', v: [120, 40, 60], s: f.cause === 'mouse' ? 'munch' : 'hurt', ms: 1700 });
      if (by && by !== f) g.fx(by.p, { m: 'GOT ONE!', sub: f.p.name + ' is in the custard', s: 'coin', v: [40], ms: 1300 });
    };

    // ---- physics, running all the time
    const fell: Fighter[] = [];
    const step = (dt: number) => {
      const cheese = S.cheese, mid = S.middle, bodies: (Fighter | Veg)[] = [...fs.filter(f => !f.eaten && !f.wet), ...veg];
      if (live) for (let i = 0; i < bodies.length; i++) for (let j = i + 1; j < bodies.length; j++) {
        const a = bodies[i]!, b = bodies[j]!, dx = b.x - a.x, dz = b.z - a.z, d = Math.hypot(dx, dz) || 1e-4, min = a.r + b.r; if (d >= min || Math.abs(a.y - b.y) > 1.2 * sc) continue;
        const nx = dx / d, nz = dz / d, push = (min - d) / (a.m + b.m); a.x -= nx * push * b.m; a.z -= nz * push * b.m; b.x += nx * push * a.m; b.z += nz * push * a.m;
        const rel = (a.vx - b.vx) * nx + (a.vz - b.vz) * nz; if (rel <= 0) continue;
        const imp = (1.68 * rel) / (1 / a.m + 1 / b.m); a.vx -= (imp / a.m) * nx; a.vz -= (imp / a.m) * nz; b.vx += (imp / b.m) * nx; b.vz += (imp / b.m) * nz;
        for (const [q, o] of [[a, b], [b, a]] as const) if (isF(q)) { q.by = isF(o) ? o.p : o.by.p; q.cause = isF(o) ? 'shove' : 'cabbage'; }
        if (!isF(a) && !isF(b)) { if (rel > 4) g.play('pop', { vol: 0.2 }); }
        else if (rel > 2.4) {
          const big = rel > 8.5 && isF(a) && isF(b) && g.now - boomed > 0.12, at = { x: (a.x + b.x) / 2, y: Math.max(a.y, b.y), z: (a.z + b.z) / 2, tall: 1.4 * sc }; g.hit(at, big ? 2 : 1); g.play(big ? 'thud' : 'boing', { vol: clamp(rel / 10, 0.25, 0.9), pan: a.x / 12, rate: g.rng.range(0.88, 1.15) }); if (big) { if (g.now - boomed > 0.6) { stop = 0.05; w.punch(0.45); } boomed = g.now; }
          for (const q of [a, b]) if (isF(q)) { q.u.punch(-0.34); q.u.jolt(clamp((q === a ? -nx : nx) * rel * 0.09, -0.6, 0.6)); if (rel > 5 && !q.out && q.y < TOP + 0.1) q.vy = Math.min(6.5, 1 + rel * 0.36); }
        }
      }
      // the jelly in the middle gives back more than it gets
      if (live) for (const b of bodies) {
        const d = Math.hypot(b.x, b.z) || 1e-4, min = mid.r * 1.02 + b.r * 0.8; if (d >= min || b.y > TOP + mid.r * 1.1 || b.y < TOP - 0.3) continue;
        const nx = b.x / d, nz = b.z / d, into = -(b.vx * nx + b.vz * nz); b.x = nx * min; b.z = nz * min; if (into < 0.6) { if (into > 0) { b.vx += nx * into; b.vz += nz * into; } continue; }
        const kick = into + Math.max(into * 0.45, 3); b.vx += nx * kick; b.vz += nz * kick; mid.hit(-nx, into); g.play(mid.cow ? 'growl' : 'boing', { vol: 0.8, rate: mid.cow ? 1.5 : 0.62, pan: b.x / 12 }); w.bits.burst('star', b.x, TOP + 0.8, b.z, 5, { colours: ['#ff7dbb', '#ffffff'], speed: 4 });
        if (isF(b)) { b.vy = 4 + into * 0.32; b.y = Math.max(b.y, TOP + 0.02); b.u.punch(0.4); if (into > 3) { b.cause = 'jelly'; b.by = null; } }
      }
      for (const f of fs) {
        const u = f.u; if (f.eaten) { if (!u.visible && live) { u.x = mouse.mx; u.y = mouse.my - 0.8; u.z = mouse.mz + 0.4; } continue; }
        if (!f.out) {
          const s = Math.hypot(f.vx, f.vz), air = f.y > TOP + 0.01 || f.vy > 0, room = cheese.room(f.x, f.z);
          if (!air) { const k = Math.max(0, s - (4.4 * f.p.body.grip + s * 0.8) * dt) / (s || 1); f.vx *= k; f.vz *= k; }
          f.x += f.vx * dt; f.z += f.vz * dt;
          if (air) { f.vy -= 25 * dt; f.y += f.vy * dt; u.spin -= f.vx * dt * 0.75; if (f.y <= TOP && room > -0.12) { f.y = TOP; f.vy = 0; u.punch(-0.36); w.bits.burst('puff', f.x, TOP + 0.1, f.z, 3, { speed: 2 }); g.play('land', { vol: 0.35, pan: f.x / 12 }); } }
          if (room < -0.12 && live) { leave(f); f.vy = Math.max(f.vy, 3.4); fell.push(f); u.mood = 'flail'; g.play('whoosh', { pan: f.x / 12 }); if (n > 12) w.tag(u, f.p.name, { c: f.p.c, secs: 2.4, size: 0.85 }); }
          else if (!air) { f.y = TOP; u.mood = s > 1.3 ? 'run' : room < 0.5 * sc ? 'flail' : f.p.done && f.p.pad?.k === 'sling' ? 'brace' : zones.some(z => cheese.inBite(z, f.x, f.z)) ? 'dizzy' : 'idle'; if (s > 0.6) u.face = f.vx > 0 ? 1 : -1; u.spin = Math.atan2(Math.sin(u.spin), Math.cos(u.spin)); u.spin = damp(u.spin, 0, 11, dt); }
          else u.mood = 'flail';
        } else if (!f.wet) {
          f.vy -= 23 * dt; f.y += f.vy * dt; f.x += f.vx * dt; f.z += f.vz * dt; u.mood = 'flail'; u.spin += (f.vx > 0 ? -1 : 1) * 7.5 * dt;
          const a = Math.atan2(f.z, f.x), d = Math.hypot(f.x, f.z), lo = cheese.edge(a) + f.r, hi = D - 0.5; if (f.y < TOP && d < lo) { f.x *= lo / (d || 1); f.z *= lo / (d || 1); } if (f.y < TOP + 2 && d > hi) { f.x *= hi / d; f.z *= hi / d; f.vx *= -0.3; f.vz *= -0.3; }
          if (f.y <= LEVEL - 0.3) { f.wet = true; f.vy = 0; f.angle = Math.atan2(f.z, f.x); u.redraw(f.coat); custard.splash(f.x, f.z, 1.15 * f.m, sc); w.bits.burst('drop', f.x, LEVEL + 0.4, f.z, 16, { colours: CUSTARD, speed: 5, up: 8, size: 0.34 }); g.play('splash', { pan: f.x / 12, rate: g.rng.range(0.8, 1.05) }); g.play('bubble', { delay: 0.25, vol: 0.5, pan: f.x / 12 }); w.shake(0.2); u.punch(-0.5); for (const j of judges) j.jolt(g.rng.range(-0.3, 0.3)); }
        } else {
          // wade round to the front, where everybody can see you, and tread custard
          const back = Math.sin(f.angle) < 0.16; if (back) f.angle += (Math.cos(f.angle) >= 0 ? 1 : -1) * 1.25 * dt;
          const sw = fs.filter(q => q.wet), row = sw.length > 13 && sw.indexOf(f) % 2 ? 1.95 : 0.95, q = D - row * Math.min(1.15, sc), k = 1.9; f.x = damp(f.x, Math.cos(f.angle) * q, k, dt); f.z = damp(f.z, Math.sin(f.angle) * q, k, dt); f.vx = f.vz = 0;
          const sink = u.legLen * (u.mood === 'brace' ? 0.52 : 0.86) + u.h * 0.12; f.y = damp(f.y, custard.y(f.x, f.z) - sink * sc, 7, dt); u.spin = Math.atan2(Math.sin(u.spin), Math.cos(u.spin)); u.spin = damp(u.spin, Math.sin(g.now * 1.4 + f.angle * 3) * 0.13, 5, dt); u.mood = f.p.done && f.p.pad?.k === 'sling' ? 'brace' : 'float'; face(f);
        }
        u.x = f.x; u.y = f.y; u.z = f.z; u.vx = f.vx; u.vz = f.vz; u.vy = f.vy;
      }
      // the custard is crowded: keep swimmers apart
      const sw = fs.filter(f => f.wet), min = Math.min((1.5 * sc) / D, 2.75 / Math.max(1, sw.length)); for (let i = 0; i < sw.length; i++) for (let j = i + 1; j < sw.length; j++) { const a = sw[i]!, b = sw[j]!; let d = b.angle - a.angle; d = Math.atan2(Math.sin(d), Math.cos(d)); if (Math.abs(d) < min) { const m = (min - Math.abs(d)) * 2.4 * dt, s = d >= 0 ? 1 : -1; b.angle += s * m; a.angle -= s * m; } }
      for (const v of [...veg]) {
        v.live += dt; const room = cheese.room(v.x, v.z), rest = TOP + v.r; v.x += v.vx * dt; v.z += v.vz * dt;
        if (v.y > rest || room < 0) { v.vy -= 20 * dt; v.y += v.vy * dt; if (room >= 0 && v.y <= rest && v.y > TOP - 0.4) { v.y = rest; v.vy = v.vy < -4 ? -v.vy * 0.35 : 0; } } else { const k = 1 - 0.9 * dt; v.vx *= k; v.vz *= k; }
        v.o.position.set(v.x, v.y, v.z); v.o.rotation.z -= v.vx * dt * 1.8; v.o.rotation.x += v.vz * dt * 1.8;
        const wet = v.y < LEVEL; if (wet && Math.hypot(v.x, v.z) < D) { custard.splash(v.x, v.z, 0.4, 0.8); g.play('splash', { vol: 0.4 }); }
        if (wet || v.live > 6 || (v.live > 2.2 && Math.hypot(v.vx, v.vz) < 0.5)) { if (!wet) w.bits.burst('leaf', v.x, v.y, v.z, 7, { colours: ['#8cc765', '#5d9a3f'] }); v.o.removeFromParent(); veg.splice(veg.indexOf(v), 1); }
      }
    };
    g.during(real => { const dt = real * w.slow; if ((stop -= real) <= 0) { step(dt / 2); step(dt / 2); } S.middle.update(dt); mouse.update(dt); if (zones.length) S.cheese.throb(g.now, urgent); });
    // the replay shows people clean until they hit the custard
    let tape = false; w.every(() => { if (!w.replaying) return; if (!tape) { tape = true; mouse.jaw(true); } for (const f of fs) { const c = f.u.y < LEVEL - 0.15 ? f.coat : f.clean; if (f.u.cut !== c) f.u.redraw(c); } });

    g.botPlay = (p, dt, send) => {
      const f = of(p), b = p.bot!; if (!f || p.pad?.k !== 'sling') return false;
      if (b.plan !== p.padId) { b.plan = p.padId; b.t = g.rng.range(0.8, 4.2); }
      b.t -= dt; if (b.t > 0 || p.done) return true;
      const foes = on().filter(q => q !== f), inZone = !f.out && zones.some(z => S.cheese.inBite(z, f.x, f.z)), edge = 1 - S.cheese.room(f.x, f.z) / R; let tx = 0, tz = 0, pow = 0.6;
      if (inZone && g.rng.chance(0.35 + b.skill * 0.5)) { const z = zones[0]!, s = g.rng.chance(0.5) ? 1 : -1; tx = Math.cos(z.a + s * 1.9) * R * 0.6 - f.x; tz = Math.sin(z.a + s * 1.9) * R * 0.6 - f.z; pow = clamp(0.2 + Math.hypot(tx, tz) / 12, 0.25, 0.8); }
      else if (f.out || !foes.length || g.rng.chance(0.78)) { const t = foes.length ? g.rng.pick(foes) : f; tx = t.x - f.x; tz = t.z - f.z; pow = f.out ? clamp(Math.hypot(tx, tz) / (R * 1.7), 0.3, 1) : clamp(0.35 + Math.hypot(tx, tz) / 9, 0.4, 1) * (edge > 0.6 ? 0.9 : 1); }
      else { tx = -f.x; tz = -f.z; pow = 0.3 + edge * 0.3; }
      send({ a: Math.atan2(-tz, tx) + g.rng.bell() * (1 - b.skill) * 0.7, p: clamp(pow + g.rng.bell() * 0.2 * (1.2 - b.skill), 0.15, 1), t: g.ms }); return true;
    };

    /** the mouse chooses its next mouthfuls: plenty of cheese, somebody standing on it, never the same side twice */
    let side = g.rng.chance(0.5) ? 1 : -1;
    const choose = (count: number, big: number) => {
      zones = []; const b = R * big;
      for (let k = 0; k < count; k++) {
        side = -side; let top = -1e9, pick: Bite | null = null;
        for (let i = 0; i < 14; i++) { const q = g.rng.range(-1.25, 0.5), a = side > 0 ? q : Math.PI - q, e = S.cheese.edge(a), c = Math.max(e * 0.96, b + S.middle.r * 1.15 + 0.15), z = { a, c, b }, v = e * 1.4 + on().filter(f => S.cheese.inBite(z, f.x, f.z)).length * 1.3 + g.rng.range(0, 1.6); if (v > top) { top = v; pick = z; } }
        if (pick) { zones.push(pick); S.cheese.warn(pick); }
      }
    };
    /** peer over the back of the table */
    const lurk = (z: Bite) => { const s = Math.cos(z.a) >= 0 ? 1 : -1; if (!mouse.u.visible) { mouse.hide(s, -D - 1, R); mouse.u.visible = true; } mouse.u.face = -s; mouse.u.mood = 'idle'; mouse.jaw(false); mouse.aim(s * R * 0.36, TOP - mouse.size * 0.3, -D - 1, 5); };
    const eat = async (z: Bite) => {
      const s = Math.cos(z.a) >= 0 ? 1 : -1, mx = Math.cos(z.a) * z.c * 0.96, mz = Math.sin(z.a) * z.c; urgent = 1;
      mouse.u.face = -s; mouse.jaw(true); mouse.u.punch(0.25); mouse.aim(mx + s * 0.6, TOP + mouse.size * 0.62, Math.max(-D - 1, mz - 0.3), 9, -0.25); g.play('growl', { vol: 0.7, pan: s * 0.5 }); for (const f of on()) if (S.cheese.inBite(z, f.x, f.z)) f.u.mood = 'flail'; await g.wait(0.5);
      mouse.aim(mx, TOP + 0.25, mz - 0.15, 24, 0.12); g.play('whoosh', { rate: 0.7 }); await g.wait(0.15);
      // chomp
      const lunch = on().filter(f => S.cheese.inBite(z, f.x, f.z)); mouse.jaw(false); mouse.u.punch(-0.5);
      S.cheese.calm(); zones = zones.filter(q => q !== z); S.cheese.bite(z); for (const q of zones) S.cheese.warn(q);
      for (const f of lunch) { f.cause = 'mouse'; f.by = null; leave(f); f.eaten = true; f.u.visible = false; w.untag(f.u); }
      g.play('crack'); g.play('munch', { vol: 1, rate: 0.7 }); w.shake(0.55); w.hitstop(0.1); w.punch(1); stop = 0.08;
      w.bits.burst('paper', mx, TOP + 0.3, mz + 0.4, 34, { colours: [S.cheese.sort.top, S.cheese.sort.inside, S.cheese.sort.side], speed: 7, up: 7, size: 0.32 }); custard.splash(mx, mz, 1.4, 1.7);
      await g.wait(0.22); mouse.u.mood = 'cheer'; mouse.aim(s * R * 0.5, TOP + mouse.size * 0.06, Math.min(mz, -R * 0.9), 6);
      for (let i = 0; i < 3; i++) { await g.wait(0.2); mouse.u.punch(i % 2 ? 0.3 : -0.35); g.play('munch', { vol: 0.8, rate: 0.8 + i * 0.1 }); const u = mouse.u; w.bits.burst('dot', mouse.mx, TOP + mouse.size * 0.02, u.z + 0.5, 5, { colours: [S.cheese.sort.top, S.cheese.sort.inside], speed: 3, up: 2, size: 0.2 }); }
      if (!lunch.length) { if (g.rng.chance(0.4)) g.play('deflate', { rate: 0.6, vol: 0.5 }); return; }
      // on reflection, no
      mouse.u.mood = 'dizzy'; mouse.tilt = -0.2; g.play('inflate', { vol: 0.8 }); mouse.u.punch(0.5); await g.wait(0.5); mouse.jaw(true); mouse.tilt = 0.2;
      for (const f of lunch) {
        const a = g.rng.range(0.35, Math.PI - 0.35), q = (S.cheese.edge(a) + D) / 2 + 0.3, T = 0.95, u = f.u; f.x = mouse.mx - s * 0.3; f.y = mouse.my; f.z = mouse.mz + 0.6; f.vx = (Math.cos(a) * q - f.x) / T; f.vz = (Math.sin(a) * q - f.z) / T; f.vy = (LEVEL - f.y + 11.5 * T * T) / T; f.eaten = false; fell.push(f); u.place(f.x, f.y, f.z); u.visible = true; u.spin = 0; mouse.u.punch(-0.28);
        g.later(0.62, () => g.moment(f.p, f.how)); g.spot(f.p, f.p.name, 2.2); g.play('pop', { rate: 0.7 }); g.play('splat', { vol: 0.6 }); w.bits.burst('drop', f.x, f.y, f.z, 9, { colours: ['#cfe9e0', '#ffffff'], speed: 5 }); await g.wait(lunch.length > 4 ? 0.1 : 0.24);
      }
      void g.say('sumo.eaten', { p: lunch[0]!.p }).catch(() => {}); await g.wait(0.7); mouse.jaw(false); mouse.u.mood = 'idle'; mouse.tilt = 0;
    };

    /** one cheese, from the first launch until one contestant is left on it */
    const bout = async (): Promise<Fighter> => {
      const turns = best3 ? 4 : 6;
      for (let turn = 1; turn <= turns; turn++) {
        const alive = on(), late = g.now - began > (best3 ? 48 : 38), last = turn === turns || late, secs = turn === 1 ? (round ? 7 : 11) : turn === 2 ? 7 : 6;
        for (const f of fs) { f.by = null; f.cause = 'self'; } urgent = 0; names();
        // from the second launch on, the red part is about to be eaten
        if (turn > 1 || round) { choose(turn > 3 || (best3 && turn > 2) ? 2 : 1, best3 ? 0.5 : 0.44 + turn * 0.02); const fresh = !mouse.u.visible; if (zones[0]) lurk(zones[0]); if (fresh) { g.play('sting'); if (!round || turn > 1) { met = true; void g.say('sumo.mouse').catch(() => {}); } } g.play('growl', { vol: 0.4, rate: 1.4 }); }
        w.look(frame(alive.length <= 3 && n > 5 ? 0.86 : 1 - Math.min(0.08, turn * 0.02)), 1);
        g.pads(p => { const f = of(p)!, red = !f.out && zones.some(z => S.cheese.inBite(z, f.x, f.z)); return { k: 'sling', label: f.out ? 'Fire a cabbage!' : red ? 'You are on the menu!' : 'Pull back!', sub: f.out ? 'Knock them off' : red ? 'Get off the red bit' : turn === 1 && !round ? 'Everyone launches together' : 'Stay on the cheese', end: g.ms + secs * 1000 }; });
        g.hud.prompt(last ? 'Last launch!' : turn === 1 ? (round ? 'Pull back!' : 'Pull back and aim!') : alive.length === 2 ? 'Final two!' : `${plural(alive.length, 'contestant')} left`, turn === 1 && !round ? 'Everybody launches together' : zones.length ? 'The mouse eats the red bit' : undefined, true);
        if (alive.length === 2 && n > 2 && turn > 1 && !duel && !met) { duel = true; void g.say('sumo.two').catch(() => {}); } met = false;
        // done means aimed, and happy with it: not still dragging
        await g.gather({ secs, done: p => p.done && g.ms - (p.last?.t ?? 0) > (p.bot ? 0 : 900) });
        await g.wait(0.35); g.hud.prompt(null);

        // ---- all the arrows at once: now you know who betrayed you
        for (const f of fs) f.aim = { ...f.p.aim };
        for (const f of fs) if (f.aim.p > 0.06) { const L = (0.9 + f.aim.p * 2.6) * Math.max(1, sc * 0.95), a = cutShape([0, -0.19, L - 0.55, -0.19, L - 0.55, -0.48, L, 0, L - 0.55, 0.48, L - 0.55, 0.19, 0, 0.19], 0.07, f.p.c), o = new THREE.Group(); a.rotation.x = -Math.PI / 2; o.add(a); o.position.set(f.x, (f.out ? LEVEL + 0.25 : TOP) + 0.07, f.z); o.rotation.y = f.aim.a; o.scale.setScalar(0.01); arrows.add(o); }
        g.play('ding'); g.during((_, t) => { for (const o of arrows.children) { const k = clamp(t * 6 - (o.id % 5) * 0.08); o.scale.setScalar(Math.max(0.01, k * (1 + Math.sin(k * Math.PI) * 0.3))); } return t > 0.6; });
        for (const f of on()) if (f.aim.p > 0.06) f.u.face = Math.cos(f.aim.a) >= 0 ? 1 : -1;
        await g.wait(n > 15 ? 1.2 : 1);
        for (const o of [...arrows.children]) { o.traverse(m => (m as THREE.Mesh).geometry?.dispose()); o.removeFromParent(); }

        // ---- launch
        g.play('go', { vol: 0.5 }); g.play('whoosh'); fell.length = 0; g.fx(g.players, { v: [40] }); g.pads(p => ({ k: 'wait', msg: of(p)!.out ? 'Cabbage away!' : 'Hold on tight!', sub: 'Look at the TV!', up: true, boop: true }));
        for (const f of fs) {
          const dx = Math.cos(f.aim.a), dz = -Math.sin(f.aim.a); if (f.aim.p <= 0.06) continue;
          if (!f.out) { const v = ((2.8 + f.aim.p * 8.6) / Math.sqrt(f.m)) * Math.sqrt(R / 5.7); f.vx += dx * v; f.vz += dz * v; f.u.punch(0.45); w.bits.burst('puff', f.x, TOP + 0.2, f.z, 5); }
          else { const o = cabbage(sc), dist = 1.5 + f.aim.p * (R * 1.9), T = 0.75; w.set.add(o); veg.push({ by: f, o, x: f.x, z: f.z, y: 2, vx: (dx * dist) / T, vz: (dz * dist) / T, vy: 9, r: 0.42 * sc, m: 0.6 * clamp(9 / (outs || 1), 0.35, 1), live: 0 }); f.u.punch(0.4); custard.splash(f.x, f.z, 0.35, 0.7); g.play('pop', { vol: 0.5 }); }
        }
        let quiet = 0, slowed = false; const inPlay = on().length;
        await g.loop((dt, t) => {
          const a = on(), busy = a.some(f => Math.hypot(f.vx, f.vz) > 0.5 || f.y > TOP + 0.05) || fs.some(f => f.out && !f.wet) || veg.some(v => v.live < 1.5);
          // somebody important is teetering: savour it
          if (!slowed && a.length <= 3 && inPlay > 1) { const f = a.find(q => S.cheese.room(q.x, q.z) < 0.7 && Math.hypot(q.vx, q.vz) > 1.5 && q.vx * q.x + q.vz * q.z > 0); if (f) { slowed = true; w.slow = 0.32; const c = frame(0.8); w.look({ ...c, x: c.x + f.x * 0.4, lx: f.x * 0.5, lz: f.z * 0.4 }, 0.35); g.play('ooh'); g.later(0.85, () => { w.slow = 1; w.look(frame(0.96), 0.7); }); } }
          quiet = busy ? 0 : quiet + dt; return quiet > 0.25 || t > 6;
        });
        w.slow = 1;
        const now = [...fell], self = now.find(f => f.cause === 'self');
        if (now.length >= 3) void g.say('sumo.many').catch(() => {}); else if (self) void g.say('sumo.self', { p: self.p }).catch(() => {}); else if (now[0]) void g.say('sumo.one', { p: now[0].p }).catch(() => {});
        for (const f of now) { const by = of(f.by)?.p.name, me = f.p.name; g.spot(f.p, now.length > 4 ? me : f.cause === 'shove' && by ? `${by} got ${me}!` : f.cause === 'cabbage' && by ? `Cabbage from ${by}!` : f.cause === 'jelly' ? `${me} met the ${S.middle.cow ? 'cow' : 'jelly'}` : `${me}. Unassisted.`, 1.8); }
        if (now.length) { for (const j of judges) { j.mood = 'cheer'; j.punch(0.3); } g.play(now.length > 2 ? 'laugh' : 'ooh', { vol: 0.6 }); await g.wait(0.9); for (const j of judges) j.mood = 'sit'; }
        fell.length = 0; if (on().length <= 1) break;

        // ---- lunch
        for (const z of [...zones]) { if (on().length <= 1) break; await eat(z); }
        if (on().length <= 1 || last) break;
        g.sound.hurry(1 + turn * 0.04); await shuffle();
      }
      S.cheese.calm(); zones = [];
      await g.loop((_, t) => fs.every(f => !f.out || f.wet) || t > 2.5);
      return on().sort((a, b) => Math.hypot(a.x, a.z) - Math.hypot(b.x, b.z))[0] ?? [...fs].sort((a, b) => b.out - a.out)[0]!;
    };

    /** everybody out, new cheese in, everybody back on */
    const fresh = async (f: Fighter) => {
      f.u.mood = 'cheer'; g.play('cheer', { vol: 0.7 }); g.hit(f.u, 2, f.p.c); g.rest('Another cheese is coming!'); g.hud.prompt(`${f.p.name} wins cheese number ${['one', 'two', 'three'][round - 1]}`, undefined, true); w.look({ ...frame(0.72), x: f.x * 0.5, lx: f.x * 0.7 }, 0.6); await g.wait(1.3); void g.say('sumo.fresh').catch(() => {});
      g.hud.prompt(null); w.look(frame(1), 0.7); live = false; mouse.aim(mouse.mx, -mouse.size, mouse.mz, 6); const old = S.cheese, mid = S.middle; g.play('bubble'); g.play('slide', { rate: 0.6 });
      const from = fs.map(q => ({ x: q.x, y: q.y, z: q.z })); for (const q of fs) { q.eaten = true; q.u.visible = true; }
      // up go the contestants, down goes the cheese
      await g.loop((_, t) => { const k = smooth(t / 0.7); old.group.position.y = TOP - k * 3.4; mid.group.position.y = -9; fs.forEach((q, i) => { q.u.mood = 'flail'; q.u.y = lerp(from[i]!.y, 7 + (i % 3), k); q.u.spin += 0.1; }); return k >= 1; });
      old.dispose(); mid.dispose(); S.cheese = new Cheese(R * (1 - round * 0.05), TOP, CHEESES[round % CHEESES.length]!); S.middle = new Middle(g, round === 1, R, TOP); w.add(S.cheese.group, 0, 14, 0);
      await g.loop((_, t) => { const k = clamp(t / 0.4); S.cheese.group.position.y = lerp(14, TOP, k * k); S.middle.group.position.y = -9; return k >= 1; });
      S.middle.group.position.y = TOP; for (let i = 0; i < 8; i++) custard.splash(Math.cos(i * 0.785) * (R + 1), Math.sin(i * 0.785) * (R + 1), 0.55, 1); g.play('splash', { rate: 0.6 }); g.play('thud', { rate: 0.6 }); w.shake(0.6);
      const to = deal(), at = fs.map(q => ({ x: q.u.x, y: q.u.y, z: q.u.z }));
      await g.loop((_, t) => { const k = clamp(t / 0.5); fs.forEach((q, i) => { q.u.x = lerp(at[i]!.x, to[i]!.x, smooth(k)); q.u.z = lerp(at[i]!.z, to[i]!.z, smooth(k)); q.u.y = lerp(at[i]!.y, TOP, k * k); q.u.spin *= 0.9; }); return k >= 1; });
      fs.forEach((q, i) => { Object.assign(q, { x: to[i]!.x, z: to[i]!.z, y: TOP, vx: 0, vz: 0, vy: 0, out: 0, wet: false, eaten: false }); q.u.spin = 0; q.u.punch(-0.45); face(q); }); outs = 0; live = true; g.play('land'); names(); await g.wait(0.35);
    };

    // ---- best of three for a small family, one long bout for a crowd
    let champ = fs[0]!;
    for (;;) {
      champ = await bout(); champ.wins++; for (const f of fs) f.score += f === champ ? 1000 : f.out ? (f.out / n) * 10 : 11; round++;
      const spent = g.now - began; if ((champ.wins >= 2 && spent > 32) || round >= 3 || spent > (best3 ? 39 : 27)) break;
      await fresh(champ);
    }
    if (round > 1) champ = [...fs].sort((a, b) => b.wins - a.wins || Number(b === champ) - Number(a === champ))[0]!;
    champ.score += 1e5;

    // ---- the winner, briefly
    const safe = !champ.out; champ.u.mood = 'cheer'; mouse.aim(mouse.mx, -mouse.size, mouse.mz, 6); g.rest('Look at the TV!');
    const cy = champ.u.y; w.look({ x: champ.x * 0.6, y: cy + 4.4 * sc, z: champ.z + 11 * sc, lx: champ.x, ly: cy + 1.6 * sc, lz: champ.z, fov: 31 }, 0.8); g.hit(champ.u, 3, champ.p.c); g.play('win'); g.play('cheer'); w.bits.confetti(champ.x, cy + 7, champ.z + 1, 10, 110); w.tag(champ.u, champ.p.name, { c: champ.p.c, size: 1.4 }); await g.wait(1.7);
    let feast = false;
    if (safe) {
      // a shadow falls
      const s = champ.x > 0 ? 1 : -1; feast = g.rng.chance(0.7); mouse.hide(s, champ.z - 0.8, R); mouse.mx = champ.x + s * 1.2; mouse.u.visible = true; mouse.jaw(true); mouse.u.mood = 'idle'; mouse.u.place(mouse.u.x + s * mouse.size * 0.4, -mouse.size * 2, champ.z - 0.8); mouse.aim(champ.x + s * 0.9, TOP + mouse.size * 0.42, champ.z - 0.8, 3.2, -0.15);
      w.look({ x: champ.x * 0.4, y: cy + 6, z: champ.z + 11 * sc + mouse.size * 1.1, lx: champ.x + s * mouse.size * 0.2, ly: cy + mouse.size * 0.36, lz: champ.z }, 1.1); void g.hush(1.1).catch(() => {}); await g.wait(1.25); champ.u.mood = 'freeze'; await g.wait(0.5);
      if (feast) { mouse.aim(champ.x, TOP + 0.5 * sc, champ.z - 0.4, 26, 0.12); await g.wait(0.13); mouse.jaw(false); mouse.u.punch(-0.5); champ.eaten = true; champ.u.visible = false; g.play('munch', { rate: 0.65 }); g.play('crack'); w.shake(0.5); w.bits.burst('star', champ.x, TOP + 1, champ.z + 0.5, 16, { colours: [champ.p.c, '#ffffff', '#ffc61a'] }); g.fx(champ.p, { m: 'CHOMP!', sub: 'You won. Then this happened.', s: 'munch', v: [200, 60, 80], ms: 1800 }); await g.wait(0.4); mouse.u.mood = 'cheer'; mouse.aim(champ.x + s * 0.6, TOP + mouse.size * 0.4, champ.z - 0.8, 6); for (let i = 0; i < 2; i++) { await g.wait(0.22); mouse.u.punch(i ? 0.3 : -0.3); g.play('munch'); } void g.say('sumo.feast').catch(() => {}); await g.wait(1.5); }
      else { mouse.jaw(false); mouse.aim(champ.x + s * 1.4 * sc, TOP + 1.2 * sc, champ.z - 0.4, 9); await g.wait(0.35); g.play('squeak'); g.play('aww'); champ.u.mood = 'dizzy'; champ.u.jolt(-s * 0.5); w.bits.burst('heart', champ.x, TOP + 2 * sc, champ.z + 0.4, 14, { colours: ['#f56fae', '#e5342b'], speed: 3, up: 5, gravity: 2, size: 0.4 }); await g.wait(1.5); }
    }
    // house players may win, but the prizes are read out for somebody who is really in the room
    const order = g.rank(p => of(p)!.score + of(p)!.kos * 0.01), real = (f: Fighter) => !f.p.bot?.npc, star = order.flat().map(p => of(p)!).find(real) ?? champ;
    const bad = fs.filter(f => f !== champ && f !== star && f.shame.v > 0).sort((a, b) => Number(real(b)) - Number(real(a)) || b.shame.v - a.shame.v)[0], swim = `Knocked ${star.kos} relatives into custard`;
    const best = star !== champ ? (star.kos > 1 ? swim : 'Last human on the cheese') : feast ? g.rng.pick(['Won. Was eaten. Still counts.', 'Champion for almost four seconds', 'Won the cheese, became the cheese course']) : round > 1 && champ.wins > 1 ? `Won ${champ.wins} of ${round} cheeses` : champ.kos > 1 ? swim : n > 2 ? `Outlasted ${n - 1} relatives and a ${S.middle.cow ? 'cow' : 'jelly'}` : 'Last one on the cheese';
    g.finish({ order, best, worst: bad ? { p: bad.p, why: bad.shame.why } : undefined });
  },
};
export default sumo;
