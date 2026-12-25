import * as THREE from 'three';
import { clamp, damp, hash, lerp, smooth } from '../../shared/rng';
import type { Game, Round } from '../game';
import type { Player } from '../players';
import type { Puppet } from '../world/puppet';
import { box, CIRCLE, crossing, ELSE, even, gap, judge, length, lookalike, PLAIN, SILLY, type Fit, type Shape } from './_skate_match';
import { card, frame, Groove, lake, patch, plan, shore, SWAN, type Lake, type Plan } from './_skate_set';

/**
 * The Ice Judge. Everybody draws the shape on the mountain with one line, and then their own body has to skate that line.
 * A nervous wobble is a nervous wobble at forty kilometres an hour, and whoever did not close the shape leaves it at full speed.
 * The best three skate their last line again under the spotlights, and the ice does not wait for the others.
 */
interface Skater {
  p: Player; u: Puppet; cx: number; cz: number; x: number; y: number; z: number; vx: number; vz: number; spin: number; st: 'stand' | 'hop' | 'skate' | 'shoot' | 'flat' | 'bury' | 'sunk'; t: number; tw: number; face: 1 | -1;
  hop: { x0: number; y0: number; z0: number; x1: number; y1: number; z1: number; secs: number; high: number; turns: number; s0: number; then?: () => void } | null;
  /** the line that was handed in, on 1000 by 1000 */ line: number[] | null; /** the line that `fit` is about */ seenBy: number[] | null; fit: Fit | null; pcs: number[]; word: string; /** the last line there was, for the final */ keep: { line: number[]; fit: Fit } | null;
  /** the line on the ice */ path: number[]; secs: number; k: number; turnAt: number[]; rough: boolean[]; cross: number; open: number; far: boolean; dx: number; dz: number; v: number; left: number; from: { x: number; z: number }; last: number;
  groove: Groove | null; gold: Groove | null; hole: ReturnType<Lake['hole']> | null; busy: boolean; scare: { how: number; why: string }; seen: boolean; falls: number;
}
const MANY = ['No', 'One', 'Two', 'Three', 'Four', 'Five', 'Six'], PROUD = ['noble', 'proud', 'handsome', 'mighty', 'graceful', 'royal'], GOLD = '#ffc531', NP = 120;
const tonight = (g: Game) => g.memo('skate.tonight', () => ({ had: [] as string[] }));
/** a shape that nobody has met tonight */
function pickShape(g: Game, l: Shape[], here: string[]): Shape { const m = tonight(g); let left = l.filter(s => !m.had.includes(s.id)); if (!left.length) { m.had = m.had.filter(id => !l.some(s => s.id === id)); left = l.filter(s => !here.includes(s.id)); } const s = m.had.length || l === SILLY ? g.rng.pick(left) : left[0]!; m.had.push(s.id); here.push(s.id); return s; }
let L: Plan, K: Lake;

const skate: Round = {
  id: 'skate', name: 'The Ice Judge', how: 'Draw it in one line. Then skate it.', mood: 'art', thumb: 'custom', min: 2, max: 40, secs: 68, music: 'waltz', light: 'dusk',
  editions: [
    { id: 'thin', name: 'Thin Ice', note: 'Cross your own line and you fall in.' },
    { id: 'mirror', name: 'The Mirror Lake', note: 'Your finger goes left. The line goes right.' },
    { id: 'dark', name: 'The Power Cut', note: 'The lanterns only last two seconds. Every time.' },
  ],
  lines: {
    'skate.title': [{ w: 'R', t: 'I have waited all winter to be disappointed.' }, { w: 'D', t: 'Fresh ice! Nobody has fallen on it yet!' }, { w: 'R', t: 'The ice is thin. My patience is thinner.' }, { w: 'D', t: 'He is wearing his good fur coat for this!' }],
    'skate.circle': [{ w: 'R', t: 'A circle. Surely you can all manage a circle.' }, { w: 'D', t: 'How hard can a circle be?' }, { w: 'R', t: 'Round. I should like it round.' }],
    'skate.dark': [{ w: 'D', t: 'Oh! Who turned off the lanterns?' }, { w: 'R', t: 'You did look at it, I trust.' }, { w: 'D', t: 'From memory, everybody!' }],
    'skate.odd': [{ w: 'R', t: 'And now something quite simple. For a genius.' }, { w: 'D', t: 'In one line? Is he serious?' }, { w: 'R', t: 'I chose this one personally.' }, { w: 'D', t: 'I could not draw that in a week!' }],
    'skate.go': [{ w: 'D', t: 'Now skate it!' }, { w: 'R', t: 'You drew it. Now live with it.' }, { w: 'R', t: 'Every wobble, please. At full speed.' }, { w: 'D', t: 'Hold on to your hats!' }],
    'skate.drift': [{ w: 'R', t: 'I believe that was {p}.' }, { w: 'R', t: 'Do close your shapes, {p}.' }, { w: 'D', t: 'Straight into the snow! Still smiling!' }, { w: 'D', t: 'Legs up! Beautiful legs!' }, { w: 'R', t: 'The snowdrift gives that a ten.' }],
    'skate.good': [{ w: 'R', t: 'I have nothing to complain about, {p}.' }, { w: 'R', t: 'Remarkable. Do not let it go to your head, {p}.' }, { w: 'D', t: 'Would you look at that line!' }],
    'skate.final': [{ w: 'R', t: 'One spotlight each. The budget is now gone.' }, { w: 'D', t: 'The best of the evening, one more time!' }, { w: 'R', t: 'Once more, with feeling. And with cracks.' }],
    'skate.sink': [{ w: 'R', t: 'The ice has reached a decision.' }, { w: 'D', t: 'Keep waving, sweetie!' }, { w: 'R', t: 'Down you go. Very elegantly done.' }],
  },

  set(g) { L = plan(g.players.length); K = lake(g, L); g.players.forEach((p, i) => { const c = patch(L, i), u = g.puppet(p); u.scale = L.sc * Math.min(1.36, 2.5 / L.sc); u.place(c.x, 0, c.z); u.face = c.x > 0 ? -1 : 1; }); g.world.look(views(L).far, 0); },

  async play(g) {
    const w = g.world, n = g.players.length, { P, sc, A, B } = L, V = views(L), ed = g.edition, N = g.span(2, 3, 5), D = P * 0.8, loud = n > 14 ? 0.35 : n > 7 ? 0.55 : 0.8;
    const TALL = Math.min(1.36, 2.5 / sc); let size = TALL;
    let phase: 'rest' | 'draw' | 'skate' | 'marks' | 'final' = 'rest', shape: Shape = CIRCLE, big = 1, ended = 0; const jobs: (() => void)[] = [], here: string[] = [], cards: ReturnType<typeof card>[] = [], litter: { bin(): void }[] = [], balls: { o: THREE.Mesh; t: number; a: number[]; to: Skater }[] = [];
    const ss: Skater[] = g.players.map((p, i) => { const c = patch(L, i), u = g.puppet(p); return { p, u, cx: c.x, cz: c.z, x: c.x, y: 0, z: c.z, vx: 0, vz: 0, spin: 0, st: 'stand', t: 0, tw: 0, face: c.x > 0 ? -1 : 1, hop: null, line: null, seenBy: null, fit: null, pcs: [], word: '', keep: null, path: [], secs: 3, k: 0, turnAt: [], rough: [], cross: 1, open: 0, far: false, dx: 0, dz: 0, v: 0, left: 0, from: { x: 0, z: 0 }, last: 0, groove: null, gold: null, hole: null, busy: false, scare: { how: 0, why: '' }, seen: false, falls: 0 }; });
    const of = new Map(ss.map(s => [s.p, s])), cast = g.cast.map(p => of.get(p)!), star = new Set<Skater>();

    // ---- everybody wears skates, whatever is on their feet
    const steel = new THREE.InstancedMesh(new THREE.BoxGeometry(0.46, 0.11, 0.05), new THREE.MeshStandardMaterial({ color: '#f1f6ff', roughness: 0.25, metalness: 0.1 }), n * 2), o3 = new THREE.Object3D(), T3 = { x: 0, y: 0, z: 0 }; steel.frustumCulled = false; w.set.add(steel);
    w.every(() => { ss.forEach((s, i) => { const q = s.u as unknown as { tips: { x: number; y: number; z: number }[]; yaw: number }; for (const f of [0, 1]) { const t = q.tips[f]!, a = s.u.toWorld(t.x + 0.04, t.y - 0.115, t.z, T3); o3.position.set(a.x, a.y, a.z); o3.rotation.order = 'YXZ'; o3.rotation.set(0, q.yaw, s.u.spin); o3.scale.setScalar(s.u.visible ? s.u.scale : 0); o3.updateMatrix(); steel.setMatrixAt(i * 2 + f, o3.matrix); } }); steel.instanceMatrix.needsUpdate = true; });

    const jump = (s: Skater, x: number, z: number, secs: number, high: number, turns = 0, then?: () => void, y1 = 0) => { s.hop = { x0: s.x, y0: s.y, z0: s.z, x1: x, y1, z1: z, secs, high, turns, s0: s.spin, then }; s.st = 'hop'; s.t = 0; };
    const hold = (x: number, z: number): [number, number] => { const r = shore(L, x, z); return r > 0.86 ? [(x * 0.86) / r, (z * 0.86) / r] : [x, z]; };
    const scare = (s: Skater, how: number, why: string) => { if (how > s.scare.how) s.scare = { how, why }; };

    // ---- the line becomes a way across the ice
    const lay = (s: Skater, line: number[], x: number, z: number, size: number) => {
      const b = box(line), f = size / Math.max(b.w, b.h, 1), put = (p: readonly number[]) => p.map((v, i) => (i % 2 ? z + (v - b.y) * f : x + (v - b.x) * f)), full = even(line, NP); s.path = put(full); s.cross = 1;
      if (ed === 'thin') { const c = crossing(even(line)); s.cross = c; if (c < 1) s.path = s.path.slice(0, Math.max(8, Math.round(c * (NP - 1)) * 2)); }
      s.secs = clamp(2.5 + (length(line) / Math.max(b.w, b.h, 1) - 3.1) * 0.26, 2.1, 3.9) * Math.max(0.35, s.cross); s.open = gap(line); s.turnAt = []; s.rough = [];
      const m = s.path.length >> 1, dir = (i: number) => { const a = Math.max(0, i - 1), c = Math.min(m - 1, i + 1); return Math.atan2(s.path[c * 2 + 1]! - s.path[a * 2 + 1]!, s.path[c * 2]! - s.path[a * 2]!); }, wrap = (a: number) => a - 6.28318531 * Math.round(a / 6.28318531); let was = -9;
      for (let i = 0; i < m; i++) { const t = Math.abs(wrap(dir(Math.min(m - 1, i + 2)) - dir(Math.max(0, i - 2)))); if (t > 0.95 && i - was > 8 && i > 3 && i < m - 4) { s.turnAt.push(i); was = i; } let net = 0, sum = 0; for (let j = Math.max(1, i - 6); j < Math.min(m, i + 6); j++) { const d = wrap(dir(j) - dir(j - 1)); net += d; sum += Math.abs(d); } s.rough.push(sum - Math.abs(net) > 1); }
      const e = m - 1, q = Math.max(0, e - 6), dx = s.path[e * 2]! - s.path[q * 2]!, dz = s.path[e * 2 + 1]! - s.path[q * 2 + 1]!, l = Math.hypot(dx, dz) || 1; s.dx = dx / l; s.dz = dz / l;
      s.groove?.bin(); s.groove = new Groove(s.path, size * (n > 14 ? 0.056 : 0.044), s.p.c, '#ffffff', 0.02); w.set.add(s.groove.mesh); s.gold?.bin(); s.gold = null; if (s.fit) { s.gold = new Groove(put(s.fit.gold), size * 0.02, GOLD, '#4a2d12', 0.06, true); w.set.add(s.gold.mesh); }
    };
    const tumble = (s: Skater, vx: number, vz: number) => { const [x, z] = hold(s.x + vx, s.z + vz); jump(s, x, z, 0.75, 2.4 * sc, vx > 0 ? -1 : 1, () => { s.st = 'flat'; s.t = 0.7; g.play('thud', { vol: 0.35 * loud, pan: s.x / 18 }); }); s.u.mood = 'flail'; };
    const bury = (s: Skater) => {
      const m = Math.max(3, Math.round(Math.hypot(s.x - s.from.x, s.z - s.from.z) / sc * 1.4)); s.st = 'bury'; s.t = 0; s.busy = false; s.falls++; s.x += s.dx * 0.5 * L.k; s.z += s.dz * 0.4 * L.k; s.spin = s.dx > 0 ? -Math.PI : Math.PI; s.y = -0.25 * sc; s.vx = s.vz = 0; g.moment(s.p, m + 1); K.thump(s.x, s.z);
      w.bits.burst('snow', s.x, 0.7 * sc, s.z + 0.3, n > 14 ? 10 : 22, { colours: ['#ffffff', '#e8f1ff'], speed: 6, up: 7, size: 0.5 * sc, life: 1.2 }); g.play('thud', { vol: 0.8 * loud, pan: s.x / 18 }); g.play('splat', { vol: 0.6 * loud, rate: 0.7, pan: s.x / 18 }); w.shake(n > 14 ? 0.1 : 0.2);
      g.fx(s.p, { m: m + ' METRES!', sub: 'Snowdrift. Head first.', v: [160, 50, 60], s: 'thud', ms: 1300 }); scare(s, m + 2, `Flew ${m} metres into a snowdrift, legs up`); ended++;
    };
    const splash = (s: Skater) => { s.st = 'sunk'; s.t = 0; s.busy = false; s.falls++; s.vx = s.vz = 0; s.hole = K.hole(s.x, s.z, 0.95 * s.u.scale); w.film(s.hole.o); litter.push({ bin: () => s.hole?.o.removeFromParent() }); g.moment(s.p, 14); g.play('crack', { vol: loud }); g.play('splash', { vol: 0.8 * loud, pan: s.x / 18 }); w.bits.burst('drop', s.x, 0.6, s.z + 0.3, 14, { colours: ['#bfe8f2', '#5cb8d6', '#ffffff'], speed: 4, up: 8, size: 0.34 * sc }); g.fx(s.p, { m: 'SPLASH!', sub: 'You crossed your own line', v: [120, 40, 120], s: 'thud', ms: 1300 }); scare(s, 13 + s.falls, s.falls > 1 ? `Fell through the ice ${['', '', 'twice', 'three times', 'four times', 'five times'][s.falls] ?? 'again'}` : 'Crossed the line. The line won'); ended++; };
    const arrive = (s: Skater) => {
      if (s.cross < 1) { splash(s); return; } const slides = phase !== 'final' && (s.far || s.open > 0.07); s.vx = s.vz = 0;
      if (!slides) { s.st = 'stand'; s.busy = false; s.u.mood = 'cheer'; s.tw = 1; s.u.punch(0.25); ended++; w.bits.burst('star', s.x, 1.6 * sc, s.z, 4, { speed: 3, size: 0.26 * sc }); return; }
      s.st = 'shoot'; s.t = 0; s.from = { x: s.x, z: s.z }; s.left = s.far || s.open > 0.42 ? Infinity : Math.max(1.6 * sc, D * s.open * 4.4); s.v = Math.max(7, (length(s.path) / s.secs) * 1.5); g.play('whoosh', { vol: 0.6 * loud, pan: s.x / 18 });
    };

    // ---- everything that moves, all the time
    g.during((dt, t) => {
      jobs.shift()?.(); if (phase !== 'final') for (const s of ss) s.u.scale = damp(s.u.scale, sc * size, 7, dt);
      for (const s of ss) {
        const u = s.u; s.t += dt; let turn = 0, lift = 0, tilt = 0; if (s.tw > 0) { s.tw = Math.max(0, s.tw - dt * 1.7); turn = s.tw * 12.566; lift = Math.sin(s.tw * Math.PI) * 0.75 * u.scale; }
        if (s.st === 'hop' && s.hop) { const h = s.hop, k = clamp(s.t / h.secs), e = k; s.vx = (h.x1 - h.x0) / h.secs; s.vz = (h.z1 - h.z0) / h.secs; s.x = lerp(h.x0, h.x1, e); s.z = lerp(h.z0, h.z1, e); s.y = lerp(h.y0, h.y1, e) + Math.sin(k * Math.PI) * h.high; s.spin = lerp(h.s0, h.turns * 6.28318531, k); if (!h.turns && Math.abs(h.s0) < 0.2) u.mood = 'air'; if (k >= 1) { s.y = h.y1; s.spin = 0; s.st = 'stand'; s.vx = s.vz = 0; s.hop = null; s.t = 0; u.punch(-0.2); u.mood = 'idle'; h.then?.(); } }
        else if (s.st === 'skate') {
          const m = (s.path.length >> 1) - 1, k0 = clamp(s.t / s.secs), f = (0.45 * k0 + 0.55 * k0 * k0) * m, i = Math.min(m - 1, Math.floor(f)), q = f - i, x = lerp(s.path[i * 2]!, s.path[i * 2 + 2]!, q), z = lerp(s.path[i * 2 + 1]!, s.path[i * 2 + 3]!, q); const vx = (x - s.x) / Math.max(dt, 1e-3), vz = (z - s.z) / Math.max(dt, 1e-3), turned = (s.vx * vz - s.vz * vx) / Math.max(4, vx * vx + vz * vz); s.vx = vx; s.vz = vz; s.x = x; s.z = z; s.y = 0; s.k = f / m; s.groove?.show(s.k);
          u.mood = s.rough[i] ? 'flail' : i % 60 < 36 ? 'air' : 'float'; tilt = clamp(turned * 5, -0.4, 0.4) + clamp(-vx * 0.02, -0.25, 0.25); if (Math.abs(vx) > 1.4) s.face = vx > 0 ? 1 : -1;
          if (s.turnAt[0] !== undefined && i >= s.turnAt[0]) { s.turnAt.shift(); if (s.tw < 0.35) s.tw = 0.62; w.bits.burst('snow', x, 0.15, z, n > 14 ? 2 : 6, { colours: ['#ffffff'], speed: 4, up: 3, dx: vx * 0.05, dz: vz * 0.05, size: 0.22 * sc, life: 0.6 }); if (t - s.last > 0.3) { s.last = t; g.play('squeak', { vol: 0.25 * loud, rate: 0.8 + g.rng.next() * 0.5, pan: x / 18 }); } }
          if (k0 >= 1) arrive(s);
        } else if (s.st === 'shoot') {
          if (s.left < Infinity) s.v = Math.min(s.v, Math.max(1.4, s.left * 3)); else s.v = Math.min(24, s.v + 26 * dt); const d = s.v * dt; s.x += s.dx * d; s.z += s.dz * d; s.vx = s.dx * s.v; s.vz = s.dz * s.v; s.left -= d; const r = shore(L, s.x, s.z); s.y = Math.max(0, r - 0.82) * 6 * sc; u.mood = s.left < Infinity ? 'flail' : 'air'; tilt = -s.dx * 0.4; if (Math.abs(s.dx) > 0.15) s.face = s.dx > 0 ? 1 : -1;
          for (const o of ss) if (o !== s && !o.busy && (o.st === 'stand' || o.st === 'flat') && s.t > 0.05 && Math.hypot(o.x - s.x, o.z - s.z) < 1.05 * sc) { tumble(o, s.dx * 1.6 + g.rng.range(-0.6, 0.6), s.dz * 1.4 + g.rng.range(-0.6, 0.6)); scare(s, s.scare.how + 1, s.scare.why || 'Bowled over the neighbours without stopping once'); g.play('boing', { vol: 0.5 * loud, pan: o.x / 18 }); w.bits.burst('star', o.x, 1.3 * sc, o.z + 0.2, 5, { speed: 5 }); }
          if (r >= 0.985) bury(s); else if (s.left <= 0) { s.st = 'flat'; s.t = -0.3; s.v = 0; s.vx = s.vz = 0; ended++; s.busy = false; g.play('thud', { vol: 0.4 * loud, pan: s.x / 18 }); u.punch(-0.35); }
        } else if (s.st === 'flat') { u.mood = 'dizzy'; const want = s.t < 0.9 ? s.face * -1.45 : 0; s.spin = damp(s.spin, want, 12, dt); s.y = damp(s.y, s.t < 0.9 ? -0.42 * u.scale : 0, 12, dt); if (s.t > 1.9) { s.st = 'stand'; s.spin = s.y = 0; u.mood = 'idle'; } }
        else if (s.st === 'bury') { u.mood = 'flail'; s.spin += Math.sin(t * 9 + s.cx) * dt * 0.6; }
        else if (s.st === 'sunk') { s.hole?.grow(clamp(s.t * 6)); s.y = damp(s.y, -1.05 * u.scale + Math.sin(t * 3 + s.cx) * 0.07, 9, dt); s.spin = Math.sin(t * 2.1 + s.cx) * 0.1; u.mood = 'cheer'; }
        else if (s.st === 'stand') { s.y = damp(s.y, 0, 14, dt); s.spin = damp(s.spin, 0, 10, dt); }
        u.x = s.x; u.y = s.y + lift + 0.07 * u.scale; u.z = s.z; u.vx = s.vx; u.vy = 0; u.vz = s.vz; u.spin = s.spin + tilt; u.turn = turn; u.face = s.face;
      }
      for (const b of [...balls]) { b.t += dt / 0.6; const k = Math.min(1, b.t), y = b.to; b.o.position.set(lerp(b.a[0]!, y.x, k), lerp(b.a[1]!, y.y + 1.2 * big, k) + Math.sin(k * Math.PI) * 3, lerp(b.a[2]!, y.z + 0.2, k)); if (k >= 1) { balls.splice(balls.indexOf(b), 1); b.o.removeFromParent(); y.u.jolt(b.a[0]! > y.x ? 0.12 : -0.12); w.bits.burst('snow', y.x, y.y + 1.2 * big, y.z + 0.4, 5, { colours: ['#ffffff'], speed: 4, up: 3, size: 0.3 }); g.play('splat', { vol: 0.16, rate: 1.4 }); } }
      if (Math.floor(t * 0.9) !== Math.floor((t - dt) * 0.9)) { const p = K.pens[Math.floor(t * 0.9) % 2]!; p.punch(0.22); }
    });
    const snow = new THREE.SphereGeometry(0.24, 9, 7), white = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.9 });

    /** Sir Reginald looks at one line. That takes a moment, so he does it one by one while they come in, and only the stragglers at the end */
    const weigh = (s: Skater) => { if (!s.line || s.seenBy === s.line) return; const c = ed === 'thin' ? crossing(even(s.line)) : 1; s.fit = judge(c < 1 ? s.line.slice(0, Math.max(8, Math.round(c * NP) * 2)) : s.line, shape); s.seenBy = s.line; };

    // ---- thumbs
    g.onInput = (p, i) => {
      const s = of.get(p); if (!s) return;
      if (phase === 'draw') {
        if (i.n === 2) p.done = false; // a second try has begun, and nobody skates before it is finished or the time is up
        if (i.n && !s.line) { s.u.punch(-0.25); s.u.mood = 'brace'; }
        if (Array.isArray(i.l) && i.l.length >= 4 && i.l.length <= 800 && i.l.length % 2 === 0 && i.l.every(v => typeof v === 'number' && Number.isFinite(v))) { const l = (i.l as number[]).map(v => clamp(v, -400, 1400)); if (length(l) < 150) return; s.line = even(l, NP).map(Math.round); if (i.done) { jobs.push(() => { if (phase === 'draw') weigh(s); }); s.tw = 1; s.u.mood = 'cheer'; g.play('pop', { vol: 0.4, rate: 0.85 + g.rng.next() * 0.4, pan: s.x / 18 }); w.bits.burst('star', s.x, 2 * sc, s.z, 3, { speed: 3, colours: [p.c, '#ffffff'], size: 0.3 * sc }); } }
      } else if (i.w === 'tw') {
        if (phase === 'final' && !star.has(s)) { if (balls.length > 26 || !star.size) return; const l = [...star], to = l[g.rng.int(0, l.length - 1)]!, o = new THREE.Mesh(snow, white); o.castShadow = true; w.set.add(o); balls.push({ o, t: 0, a: [s.x, s.y + 1.6 * sc, s.z], to }); s.u.punch(0.2); }
        else if (s.tw <= 0.1 && s.st !== 'bury' && s.st !== 'sunk') { s.tw = 1; g.play('whoosh', { vol: 0.2, rate: 1.5, pan: s.x / 18 }); } else s.u.punch(0.25);
      }
    };
    /** a house creature, or somebody in a test: good ones are nearly right, and everybody has a fault of their own */
    const scrawl = (p: Player): number[] => {
      const q = p.bot!.skill, e = (0.2 + (1 - q) * 0.85) * g.tough(1.15, 1, 0.8), r = g.rng, f = hash(p.name) % 5, way = r.chance(0.07 * e) ? r.pick(ELSE).p : shape.ways[shape.ways.length > 1 && r.chance(ed === 'thin' ? 0.15 : 0.5) ? 1 : 0]!, l = even(way, 60, true), at = r.int(0, 59), dir = r.chance(0.5) ? 1 : -1, sx = Math.exp((f === 0 ? -0.34 : r.range(-0.22, 0.22)) * e), a = r.bell() * 0.45 * e, amp = (f === 3 ? 95 : 62) * e, jit = (f === 2 ? 46 : 18) * e, f1 = r.range(0, 6), f2 = r.range(0, 6), end = 60 - Math.round(60 * (f === 1 ? r.range(0.05, 0.3) : r.chance(0.3) ? r.range(0, 0.16) : r.range(-0.06, 0.04)) * e), out: number[] = [];
      for (let i = 0; i <= end; i++) { const j = (((at + dir * i) % 60) + 60) % 60, x = (l[j * 2]! - 500) * sx + Math.sin(i * 0.33 + f1) * amp + r.range(-jit, jit), y = (l[j * 2 + 1]! - 500) / sx + Math.cos(i * 0.27 + f2) * amp + r.range(-jit, jit); out.push(Math.round(500 + x * Math.cos(a) - y * Math.sin(a)), Math.round(500 + x * Math.sin(a) + y * Math.cos(a))); } return out;
    };
    g.botPlay = (p, dt, send) => {
      const b = p.bot!; if (p.pad?.k !== 'custom') return false; if (b.plan !== p.padId) { b.plan = p.padId; b.t = g.rng.range(0.5, 1.3); b.mood = 0; }
      b.t -= dt; if (b.t > 0) return true;
      if (phase === 'draw') { if (p.done) return true; if (!b.mood) { b.mood = 1; send({ n: 1, t: g.ms }); b.t = g.rng.range(1.5, 2.8) + (1 - b.speed) * 1.4; } else send({ l: scrawl(p), done: 1, t: g.ms }); }
      else { b.t = g.rng.range(0.9, 3.2) * (n > 12 ? 1.8 : 1); send({ w: 'tw', t: g.ms }); } return true;
    };
    const own = (deg: number, far: number, live: boolean) => (u: Puppet) => { const s = ss.find(q => q.u === u); if (!s) return null; const x = live ? s.x : s.cx, z = live ? s.z : s.cz, e = (deg * Math.PI) / 180, d = Math.max(P * far, 12.5); const X = clamp(x, 3.5 - A, A - 3.5), Z = clamp(z, 2.6 - B, B - 2.6); return { x: X, y: Math.sin(e) * d, z: Z + Math.cos(e) * d, lx: X, ly: 0.8 * sc, lz: Z, fov: 30 }; };
    /** while everybody draws, a phone shows its own creature in front, and behind it the mountain with the lanterns */
    const seat = new Map<Skater, ReturnType<typeof frame>>(), mine = (u: Puppet) => { const s = ss.find(q => q.u === u); if (!s) return null; let q = seat.get(s); if (!q) { const e = 1.3 * sc * TALL, k = L.k, side = s.cz > (L.rows - 1.5) * P * 0.5 ? 0 : (s.cx > 0 ? -1 : 1) * P * 0.5, f = frame([[s.cx - e, 0, s.cz + 0.6], [s.cx + e, 0, s.cz + 0.6], [-4.4 * k, K.top, K.mz], [4.4 * k, K.top, K.mz]], 17, 46, { top: 0.72, foot: 0.8 }); q = { ...f, x: f.x + side }; seat.set(s, q); } return q; };
    let told: string[] = []; const a1 = (s: string) => (s.startsWith('Sir') ? s : 'a ' + s), wordFor = (s: Skater): string => {
      if (!s.fit || !s.line) return 'For the bruise'; if (s.cross < 1) return 'Fell in halfway'; const c = s.fit.pc, nm = shape.name; if (c >= 88) return `Perfect ${nm}. Almost`; if (c >= 70) return `Very nearly ${a1(nm)}`; if (c >= 66) return `Clearly ${a1(nm)}`;
      if (told.length > 9) told = []; const q = lookalike(s.line, told), a = PROUD[(s.p.slot + s.pcs.length) % PROUD.length]!; told.push(q); return /^(splendid|slice|pair)/.test(q) ? `A ${q}` : `A ${a} ${q}`;
    };
    const total = (s: Skater) => { let a = 0, b = 0; s.pcs.forEach((v, i) => { const f = i === N - 1 ? 2 : 1; a += v * f; b += f; }); return b ? a / b : 0; };
    const clear = () => { for (const c of cards.splice(0)) c.bin(); for (const l of litter.splice(0)) l.bin(); };

    // ---- curtain up
    w.look(V.far, 0); w.look(V.draw, 1.9); w.own = mine; w.tagAll(g.players, 12); await g.wait(1.1);
    const circle = new Map<Player, number>();
    for (let go = 0; go < N; go++) {
      const lastGo = go === N - 1; shape = go === 0 ? CIRCLE : lastGo || go === 3 ? pickShape(g, SILLY, here) : pickShape(g, PLAIN, here);
      // everybody is dug out and flies home, and the ice is swept
      if (go) { clear(); g.play('whistle', { vol: 0.5 }); for (const s of ss) { s.groove?.bin(); s.gold?.bin(); s.groove = s.gold = null; s.hole = null; if (s.st === 'bury' || s.st === 'sunk') { K.thump(s.x, s.z); w.bits.burst('snow', s.x, 0.6, s.z + 0.3, 8, { colours: ['#ffffff'], speed: 4, up: 6, size: 0.4 * sc }); } s.u.mood = 'flail'; jump(s, s.cx, s.cz, g.rng.range(0.65, 0.95), (s.st === 'stand' ? 0.8 : 4) * sc, s.st === 'stand' ? 0 : s.x > s.cx ? 1 : -1, () => { s.face = s.cx > 0 ? -1 : 1; }); } w.own = mine; w.look(V.draw, 1); }
      K.dots(true); K.light(shape.ways[0]!, 0.9);
      const secs = (go === 0 ? 6.2 : 5.9 * shape.slow) * g.tough(1.35, 1, 0.8) * g.span(0.92, 1, 1), brief = ed === 'dark' ? 2.2 : go === 1 && !lastGo ? 3.2 : 0, end = g.ms + (secs + 0.3) * 1000, flat = even(shape.ways[0]!, 64, true).map(Math.round);
      for (const s of ss) { s.line = s.seenBy = null; s.fit = null; s.word = ''; s.busy = false; s.far = false; }
      phase = 'draw'; size = TALL; g.hud.prompt(shape.ask.replace('!', '') + ' in one line!', lastGo && N > 1 ? 'The last one counts double' : ed === 'thin' ? 'Never cross your own line' : undefined, true);
      g.pads(p => ({ k: 'custom', kind: 'skate', go: 'draw', ask: shape.ask, sub: ed === 'thin' ? 'Never cross your line!' : ed === 'mirror' ? 'It comes out backwards!' : lastGo ? 'It counts double!' : brief ? 'Look quickly!' : 'One line!', shape: flat, ...(brief ? { hide: g.ms + g.kind(p, brief, brief * 1.5) * 1000 } : {}), ...(p.help || g.level < 0 ? { faint: true } : {}), ...(ed === 'mirror' ? { flip: true } : {}), end }));
      if (n > 12) for (const s of ss) w.tag(s.u, s.p.name, { c: s.p.c, secs: secs + 6, size: 0.8 });
      if (go === 0) void g.say('skate.circle').catch(() => {}); else if (lastGo) void g.say('skate.odd').catch(() => {});
      let out = false; const t0 = g.now; if (brief) g.during(() => { if (phase !== 'draw') return true; if (!out && g.now - t0 > brief) { out = true; K.out(); g.play('deflate', { vol: 0.5 }); if (go !== 0) void g.say('skate.dark').catch(() => {}); return true; } });
      await g.gather({ secs: secs + 0.3, last: false, grace: 0.75 });
      phase = 'skate'; size = 1; g.hud.prompt(null); ended = 0;

      // ---- judged in secret, and then everybody skates what they drew
      for (const s of ss) { weigh(s); if (s.line && s.fit) s.keep = { line: s.line, fit: s.fit }; const pc = s.fit ? Math.round(s.fit.pc) : 3; s.pcs.push(s.fit ? s.fit.pc : 3); if (go === 0) circle.set(s.p, pc); }
      let wild: Skater | null = null; for (const s of ss) if (s.line) { lay(s, s.line, s.cx, s.cz, D); if (s.cross >= 1 && s.open > 0.03 && (!wild || s.open > wild.open)) wild = s; } if (wild) wild.far = true;
      for (const s of ss) { s.word = ''; jobs.push(() => { s.word = wordFor(s); }); } K.light(shape.ways[0]!, 0.5);
      w.own = own(47, 2.3, true); w.look(V.skate, 0.9); g.ups(p => { const s = of.get(p)!; return { go: 'skate', mine: s.line, secs: s.secs, r: null }; });
      for (const s of ss) { s.u.mood = 'idle'; if (s.path.length && s.line) jump(s, s.path[0]!, s.path[1]!, 0.5, 0.9 * sc); }
      g.play('drum', { vol: 0.7 }); await g.wait(0.75); void g.say('skate.go', { now: true }).catch(() => {}); g.sound.hurry(1 + go * 0.05); g.play('go', { vol: 0.8 }); g.play('slide', { vol: 0.7, rate: 0.8 });
      let going = 0; for (const s of ss) if (s.line) { s.st = 'skate'; s.t = 0; s.busy = true; s.tw = 0; going++; } else { tumble(s, 0.3, 0.1); s.falls++; scare(s, 2 + s.falls, s.falls > 1 ? `Fell over on the spot ${s.falls} times` : 'Fell over without even moving'); g.fx(s.p, { m: 'OOF!', sub: 'No line? Then you fall over.', v: [120], s: 'thud', ms: 1200 }); }
      let rose = false; await g.loop((_, t) => { if (!rose && (t > 3 || ended >= going * 0.7)) { rose = true; w.look(V.above, 1.7); g.play('wind', { vol: 0.35 }); } return ended >= going ? t > 1 : t > 4.4; });
      if (!rose) w.look(V.above, 1.5); const flew = cast.filter(s => s.st === 'bury').sort((a, b) => b.open - a.open)[0]; if (flew) { g.spot(flew.p, undefined, 2); void g.say('skate.drift', { p: flew.p }).catch(() => {}); }
      w.own = own(66, 2.25, false); await g.wait(0.7);

      // ---- never a number before the crash. The worst comes first, everybody's own is on their phone
      phase = 'marks'; const best = [...cast].sort((a, b) => total(b) - total(a)).slice(0, 3); if (lastGo && cast.length > 1) for (const s of best) star.add(s);
      g.ups(p => { const s = of.get(p)!; if (star.has(s)) return { go: 'star' }; return { go: 'mark', note: '', r: { pc: Math.round(s.pcs[go]!), gold: s.fit ? even(s.fit.gold, 64, true).map(Math.round) : [], word: s.word } }; });
      const able = cast.filter(s => !star.has(s)), rank = [...able].sort((a, b) => a.pcs[go]! - b.pcs[go]!), show: Skater[] = []; if (rank.length <= 4) show.push(...rank); else { const mid = rank.slice(1, -1), fresh = [...mid].sort((a, b) => +a.seen - +b.seen); show.push(rank[0]!, ...fresh.slice(0, 2), rank[rank.length - 1]!); show.sort((a, b) => a.pcs[go]! - b.pcs[go]!); }
      const note = w.owner ? 0.56 : 1, high = Math.max(P * (L.rows > 1 ? 0.56 : 0.4), 0.082 * Math.hypot(V.above.y - V.above.ly, V.above.z - V.above.lz));
      for (const [i, s] of show.entries()) {
        const pc = Math.round(s.pcs[go]!), at = g.now; if (s.gold) { const G = s.gold; g.during(() => { const k = (g.now - at) / 0.5; G.show(k); return k >= 1; }); g.play('chime', { vol: 0.4, rate: 0.8 + i * 0.12 }); } await g.wait(0.32); s.seen = true;
        const c = card(high); c.o.position.set(clamp(s.cx, high * 0.8 - A, A - high * 0.8), 0.6 * sc, s.cz + P * (L.rows > 1 ? 0.44 : 0.7)); c.set(pc + '%', s.word, s.p.c); w.set.add(c.o); cards.push(c); g.during((_, t) => { const k = Math.min(1, t * 5), v = high * (1 + Math.sin(k * Math.PI) * 0.35) * k; c.o.scale.set(v * c.wide * note, v * note, 1); return k >= 1; });
        g.play(i === show.length - 1 && pc > 60 ? 'ding' : 'stamp', { vol: 0.8 }); if (n <= 12 || !lastGo) g.spot(s.p, undefined, 2.4); if (i === show.length - 1 && pc >= 75 && !lastGo) void g.say('skate.good', { p: s.p }).catch(() => {}); if (pc < 45) g.play('laugh', { vol: 0.35 }); await g.wait(lastGo ? 0.3 : 0.36);
      }
      await g.wait(lastGo ? (show.length ? 0.55 : 0.1) : 0.8);
    }

    // ---- the last skate: the best three, their last line, one spotlight each
    clear(); w.own = null; for (const s of ss) { s.groove?.bin(); s.gold?.bin(); s.groove = s.gold = null; s.hole = null; }
    if (!star.size) for (const s of [...cast].sort((a, b) => total(b) - total(a)).slice(0, 3)) star.add(s);
    const fin = [...star].sort((a, b) => a.cx - b.cx), F = Math.min(A * 0.62, 9.4), S = F * 0.72, fx = (i: number) => (i - (fin.length - 1) / 2) * F, fz = 1.2; big = Math.min(1.6, Math.max(sc, F * 0.165)); phase = 'final'; K.dots(false); K.light(null); K.night(true); g.sound.hurry(1); g.sound.dip(0.35, 0.4); g.play('cymbal', { vol: 0.5 });
    const rest = ss.filter(s => !star.has(s)), rows = rest.length > 16 ? 2 : 1, per = Math.ceil(rest.length / rows); w.look(views(L, F, S, fin.length).final, 1.5); for (const u of ss) w.untag(u.u);
    rest.forEach((s, i) => { const r = Math.floor(i / per), m = r === rows - 1 ? rest.length - r * per : per, x = ((i % per) - (m - 1) / 2) * Math.min(2.2 * sc, (A * 1.7) / Math.max(1, m)), z = -B * 0.72 + r * 1.5 * sc; s.u.mood = 'flail'; jump(s, x + (r ? 0.6 * sc : 0), z, 0.9, 2.4 * sc, s.st === 'bury' ? 1 : 0, () => { s.face = s.x > 0 ? -1 : 1; }); });
    fin.forEach((s, i) => { jump(s, fx(i), fz, 1, 4 * sc, s.st === 'bury' ? 1 : 0); s.hop!.high = 2.2 * sc; K.spot(i, fx(i), fz, true, F * 0.46); });
    g.ups(p => (star.has(of.get(p)!) ? { go: 'star', note: '' } : { go: 'crowd', note: '' })); void g.say('skate.final').catch(() => {});
    g.during(() => { for (const s of fin) s.u.scale = damp(s.u.scale, big, 5, 1 / 60); return Math.abs(fin[0]!.u.scale - big) < 0.004; });
    await g.wait(1); for (const s of fin) w.tag(s.u, s.p.name, { c: s.p.c });
    fin.forEach((s, i) => { s.fit = s.keep?.fit ?? null; if (s.keep) { lay(s, s.keep.line, fx(i), fz, S); s.cross = 1; jump(s, s.path[0]!, s.path[1]!, 0.4, 1); } }); await g.wait(0.5);
    g.play('go', { vol: 0.7 }); g.sound.dip(1, 0.3); for (const s of fin) if (s.keep) { s.st = 'skate'; s.t = 0; s.busy = true; s.tw = 0; } ended = 0; await g.loop((_, t) => fin.every(s => !s.busy) || t > 4.6);
    fin.forEach((s, i) => { jump(s, fx(i), fz, 0.45, 1.2, 0, () => { s.face = s.x > 0 ? -1 : 1; }); }); const g0 = g.now; g.during(() => { const k = (g.now - g0) / 0.8; for (const s of fin) s.gold?.show(k); return k >= 1; });

    // the music stops, the numbers climb together, and one after the other stops
    const marks = new Map(ss.map(s => [s, total(s)])), order = [...fin].sort((a, b) => marks.get(a)! - marks.get(b)!), champ = order[order.length - 1]!, vals = order.map(s => marks.get(s)!), close = vals.some((v, i) => i > 0 && Math.round(v) === Math.round(vals[i - 1]!)), txt = (v: number) => (close ? v.toFixed(1) : String(Math.round(v))) + '%';
    const board = fin.map((_, i) => { const c = card(2.5); c.o.position.set(fx(i), 0.25, fz + S * 0.62); w.set.add(c.o); cards.push(c); c.set('0%'); return c; }), alive = new Set(fin), pits: THREE.Object3D[] = []; g.sound.dip(0.06, 0.2); let v = 0, tick = 0;
    const climb = async (to: number, secs: number) => { const from = v; await g.loop((_, t) => { const k = clamp(t / secs), e = 1 - (1 - k) ** 2.4; v = lerp(from, to, e); fin.forEach((s, i) => { if (alive.has(s)) board[i]!.set(txt(v), '', s.p.c); }); if (Math.floor(v / 3) > tick) { tick = Math.floor(v / 3); g.sound.ladder(Math.floor(tick / 3), 0.32); g.play('tick', { vol: 0.3 }); } return k >= 1; }); };
    /** one skater, big, with room for the bird that is coming */
    const close3 = (x: number, far: number) => { const q = frame([[-3.3 * big * far, 0, fz + 1], [3.3 * big * far, 0, fz + 1], [0, 4.7 * big * far, fz], [0, 0, fz + S * 0.7]], 15, 30, { foot: 0.96, top: 0.93 }), o = x * 0.94; return { ...q, x: q.x + o, lx: q.lx + o }; };
    g.play('roll', { vol: 0.8 });
    for (const [i, s] of order.entries()) {
      const to = marks.get(s)!, last = s === champ && fin.length > 1; if (last) { w.look(close3(s.x, 1), 2.2); } await climb(to, last ? clamp((to - v) * 0.1, 1.3, 2) : i ? clamp((to - v) * 0.09, 0.8, 1.6) : 1.7); if (s === champ) break;
      // the ice does not wait
      const at = fin.indexOf(s); alive.delete(s); star.delete(s); board[at]!.set(txt(to), 'Goodbye!', s.p.c); K.spot(at, fx(at), fz, false); g.play('buzz', { vol: 0.5 }); const c = K.crack(s.x, s.z, 1.35 * big); pits.push(c.o); g.play('crack', { vol: 1 }); w.shake(0.25); s.u.mood = 'brace'; g.fx(s.p, { m: 'CRACK!', sub: txt(to), v: [80, 40, 160], s: 'thud', ms: 1500 });
      g.during((_, t) => { c.grow(clamp(t * 3.4)); return t > 0.5; }); if (i === 0) void g.say('skate.sink').catch(() => {}); await g.wait(0.55); const h = K.hole(s.x, s.z, 1.32 * big); pits.push(h.o); g.play('bubble', { vol: 0.7 }); w.bits.burst('drop', s.x, 0.4, s.z + 0.6, 14, { colours: ['#bfe8f2', '#ffffff'], speed: 4, up: 5, size: 0.4 }); s.st = 'sunk'; s.t = 0; s.u.mood = 'cheer'; g.during((_, t) => { h.grow(clamp(t * 4)); return t > 0.4; }); await g.wait(i ? 0.6 : 0.5);
    }
    // a beat of silence, and then the swan
    await g.wait(0.6); const cx = champ.x, cz = champ.z, hole = (h => (pits.push(h.o), h))(K.hole(cx, cz + 0.2, 2 * big)), bird = w.prop(SWAN, 4.6 * big, cx, -6 * big, cz + 0.35); w.film(bird.mesh); g.sound.dip(1, 0.2); g.play('win'); g.play('cheer', { vol: 0.9 }); g.play('splash', { vol: 0.7 }); board[fin.indexOf(champ)]!.set(txt(marks.get(champ)!), 'Best on ice!', champ.p.c); g.fx(champ.p, { m: 'YOU WIN!', sub: txt(marks.get(champ)!), v: [60, 40, 60, 40, 200], s: 'win', f: GOLD, ms: 2200 }); w.bits.confetti(cx, 9, cz + 1, 13, 170); w.bits.burst('drop', cx, 0.6, cz + 0.8, 26, { colours: ['#bfe8f2', '#ffffff'], speed: 6, up: 9, size: 0.45 }); w.shake(0.4);
    champ.st = 'hop'; champ.hop = null; for (const s of rest) if (s.st === 'stand') s.u.mood = 'cheer'; for (const u of [K.reg, K.dot, ...K.pens]) u.mood = 'cheer'; w.look(close3(cx + 0.4 * big, 1.12), 0.9);
    await g.loop((_, t) => { hole.grow(clamp(t * 5)); const k = smooth(t / 0.9), bob = Math.sin(t * 3.2) * 0.12; bird.mesh.position.y = lerp(-5.2 * big, -0.5 * big, k) + bob; bird.mesh.rotation.z = Math.sin(t * 2.1) * 0.05; champ.y = lerp(0, 1.75 * big, k) + bob; champ.x = cx + 0.35 * big * k; champ.z = cz; champ.spin = Math.sin(t * 2.1) * 0.05; champ.u.mood = 'cheer'; if (t > 1.4 && Math.floor(t * 2.5) !== Math.floor((t - 0.0167) * 2.5)) w.bits.burst('star', cx, 6, cz + 0.5, 4, { speed: 5 }); return t > 2.7; });

    // ---- the prizes. Nothing may hang in front of the replay
    clear(); if (cast.some(s => s !== champ && s.scare.how > 0)) { bird.mesh.removeFromParent(); w.set.remove(...pits); for (const s of fin) { s.groove?.bin(); s.gold?.bin(); } fin.forEach((_, i) => K.spot(i, 0, 0, false)); K.night(false); K.dots(true); }
    const drew = ss.some(s => s.keep), first = champ, second = [...order].reverse(), others = [...rest].sort((a, b) => marks.get(b)! - marks.get(a)!), all = drew ? [...second, ...others] : ss, list: Player[][] = []; let prev: Skater | null = null;
    for (const s of all) { if (prev && Math.abs(marks.get(s)! - marks.get(prev)!) < 0.05) list[list.length - 1]!.push(s.p); else list.push([s.p]); prev = s; }
    const flop = cast.filter(s => s !== first && s.scare.how > 0).sort((a, b) => b.scare.how - a.scare.how || marks.get(a)! - marks.get(b)!)[0] ?? cast.filter(s => s !== first).sort((a, b) => marks.get(a)! - marks.get(b)!)[0], odd = first.pcs[N - 1]!, top = odd >= 70 ? odd : Math.max(...first.pcs), done = first.pcs.lastIndexOf(top), nm = [CIRCLE, ...PLAIN, ...SILLY].find(s => s.id === ['circle', ...here][done])?.name ?? 'circle', drawn = ss.filter(s => circle.get(s.p)! > 3);
    g.finish({ order: list, best: drew ? `Skated ${a1(nm)}, ${Math.round(top)} percent perfect` : 'Nobody drew a thing, beautifully', marks: drawn.length ? { of: new Map(drawn.map(s => [s.p, circle.get(s.p)!])), say: v => `a ${Math.round(v)} percent circle` } : undefined, worst: flop && drew ? { p: flop.p, why: flop.scare.why || `${MANY[N]} shapes, all of them ${flop.word.replace(/^A /, 'a ').toLowerCase()}`.slice(0, 60) } : undefined });
  },
};

/** the four pictures of the event: the first glimpse, the mountain, the ice, the balloon, and the three spotlights */
function views(q: Plan, F = 9, S = 6.5, nf = 3) {
  const X = (q.cols * q.P) / 2, Z = (Math.ceil(q.n / q.cols) * q.P) / 2, s = q.sc, k = q.k;
  const draw = frame([[-X - 0.4, 0, Z * 0.55], [X + 0.4, 0, Z * 0.55], [0, 0, Z * 0.62 + 0.8], [-5 * k, K.top + 0.6 * k, K.mz], [5 * k, K.top + 0.6 * k, K.mz]], 15, 30, { top: 0.74, foot: 0.78 });
  const all = (h: number): [number, number, number][] => [[-q.A, 0, q.B * 0.6], [q.A, 0, q.B * 0.6], [0, 0, q.B * 1.04], [0, h, -q.B * 1.06]], f = ((nf - 1) / 2) * F + S * 0.66;
  return { draw, far: { ...draw, y: draw.y + 7 * k, z: draw.z + 9 * k, x: -6 * k }, skate: frame(all(2.4 * s), 31, 30, { sky: 0.9, side: 0.98, foot: 0.9 }), above: frame(all(0.3), 64, 30, { top: 0.96, foot: 0.93, side: 0.98 }), final: frame([[-f, 0, 1.2 + S * 0.8], [f, 0, 1.2 + S * 0.8], [0, 0.2, 1.2 + S * 0.86], [0, 5, -q.B * 0.72], [-f, 3.6, 0]], 27, 30, { foot: 0.76, sky: 0.85 }) };
}
export default skate;
