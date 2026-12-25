import * as THREE from 'three';
import { DOT, REGINALD } from '../../content/cast';
import { clamp, damp, lerp, ordinal } from '../../shared/rng';
import type { Game, Round } from '../game';
import type { Player } from '../players';
import type { Puppet } from '../world/puppet';
import { paint, slab } from '../world/kit';
import { CAKES, calmer, dress, fine, outline, perfect, pose, share, sideOf, slice, type Jig, type Order } from './_cake';
import { cakePiece, creamHat, CY, DEEP, dog, finery, GOOSE, knife, label, LOOKS, room, S, scrap, ticker, wx, wy } from './_cakeshop';

/**
 * Cut the Cake. Everybody cuts the same cake on their own phone with one straight swipe.
 * Two dogs get the pieces. A dog that is given too little eats whoever held the knife.
 * In the end the small dog, who is no longer small, chooses the fairest of them all by smell.
 */
interface Guest {
  p: Player; u: Puppet; hx: number; hz: number; x: number; y: number; z: number; vx: number; vy: number; vz: number; spin: number; vs: number;
  state: 'home' | 'fly' | 'dizzy' | 'show' | 'in'; t: number; hat: THREE.Group; cream: number; blade: THREE.Group;
  cut: number[] | null; at: number; share: number; err: number; extra: number; total: number; eaten: number; low: { err: number; why: string } | null; flung: number; knocked: number;
}
interface Dog { /** a dog behind a crowd on steps sits on a taller chair */ lift: number; shut: Puppet; open: Puppet; side: 1 | -1; x: number; y: number; z: number; hx: number; hz: number; size: number; goal: number; mouth: boolean; pant: number; busy: boolean; mood: Puppet['mood'] }
interface Blob { o: THREE.Object3D; x0: number; y0: number; z0: number; t: number; secs: number; high: number; to: () => { x: number; y: number; z: number }; hit: () => void }

const HEAD = { x: 0, y: 0, z: 0 };
const LOST = 50; // what no cut, or a cut through thin air, costs
const PLATE = { x: 0, y: 0.18, z: 3.5 };
const pct = (v: number) => Math.round(v * 100);
const MANY = ['No', 'One', 'Two', 'Three', 'Four', 'Five'];

// ---- what this evening has already seen, so that nothing comes round twice
const TIERS = [['bitten', 'heart', 'pants', 'moustache', 'star'], ['swan', 'boot', 'teapot', 'nowhere', 'fish', 'banana', 'dachs', 'snail', 'toilet', 'cactus'], ['rabbit', 'ghost', 'octopus', 'judge']];
const tonight = (g: Game) => g.memo('cake.tonight', () => ({ eaten: [] as string[], drawers: {} as Record<string, number[]> }));
/** Something from a drawer. Nothing comes out twice until the drawer is empty, and in a long event whatever `here` has had goes to the bottom of a full one. */
function draw<T>(g: Game, name: string, all: T[], here: Record<string, number[]>): T {
  const chest = tonight(g).drawers, had = (here[name] ??= []); let l = chest[name];
  if (!l?.length) { l = g.rng.shuffle(all.map((_, i) => i)); if (g.length > 0) l = [...l.filter(i => had.includes(i)), ...l.filter(i => !had.includes(i))]; chest[name] = l; }
  const i = l.pop()!; had.push(i); return all[i]!;
}
/** A cake that nobody has met tonight, and never one that has been on this very table. */
function bake(g: Game, tier: number, here: string[]): string {
  const m = tonight(g), left = () => TIERS[tier]!.filter(id => !m.eaten.includes(id)); let l = left();
  if (!l.length) { m.eaten = m.eaten.filter(id => !TIERS[tier]!.includes(id) || here.includes(id)); l = left(); }
  const id = g.rng.pick(l); m.eaten.push(id); here.push(id); return id;
}

const WIDE = { x: 0, y: 6.6, z: 21.5, lx: 0, ly: 3.2, lz: 0, fov: 30 };
let dogs: [Dog, Dog], judge: Puppet, hats: THREE.Group[] = [], jy = 0;
const sizeFor = (n: number) => (n > 22 ? 0.95 : n > 14 ? 1.02 : n > 8 ? 1.2 : n > 5 ? 1.4 : 1.8);
const rowsFor = (n: number) => { const half = Math.ceil(n / 2); return half > 10 ? 3 : half > 4 ? 2 : 1; };
const STEP = 0.95, DEEPEST = 1.45, FRONT = 4.1;
/** A crowd stands on steps, so that everybody can be seen over everybody else. */
const floorAt = (n: number, x: number, z: number) => { const rows = rowsFor(n), a = Math.abs(x); if (rows === 1 || a < 2.7 || a > 9) return 0; return clamp(Math.ceil((FRONT - DEEPEST / 2 - z) / DEEPEST), 0, rows - 1) * STEP; };
/** Left and right of the cake, in rows, nearest the front so the dogs can loom behind. */
function seat(i: number, n: number): { hx: number; hz: number } {
  const side = i % 2 ? 1 : -1, k = Math.floor(i / 2), per = Math.ceil((n - (i % 2)) / 2), rows = rowsFor(n), row = k % rows, col = Math.floor(k / rows), cols = Math.ceil(per / rows);
  // a small family stands either side of the dogs, never in front of them
  if (rows === 1 && cols < 3) return { hx: side * (col ? 7.6 : 4), hz: 3 };
  if (rows === 1) return { hx: side * lerp(3.5, 7.4, col / (cols - 1)), hz: 3.1 };
  return { hx: side * lerp(3.35, 7.75, clamp((col + (row % 2) * 0.5) / (cols - 0.5))), hz: FRONT - (rows - 1 - row) * DEEPEST };
}

const cake: Round = {
  id: 'cake', name: 'Cut the Cake', how: 'Swipe once to cut the cake. Make it fair.', mood: 'wits', thumb: 'cut', min: 2, max: 40, secs: 62, music: 'gentle', light: 'day',
  editions: [
    { id: 'birthday', name: 'The Birthday Cake', note: 'Every candle you cut through costs you five.' },
    { id: 'wedding', name: 'The Wedding Cake', note: 'Part the happy couple and it costs you ten.' },
    { id: 'jelly', name: 'The Jelly', note: 'It wobbles. It will not stop wobbling.' },
  ],
  lines: {
    'cake.title': [{ w: 'R', t: 'Cut the Cake. Wars have started over less.' }, { w: 'D', t: 'Two hungry dogs, one cake. What could go wrong?' }, { w: 'R', t: 'A steady hand and a fair mind. We have neither.' }, { w: 'R', t: 'The dogs have been told there will be justice.' }],
    'cake.odd': [{ w: 'R', t: 'I dare you to find the middle of that.' }, { w: 'D', t: 'I do not even know which way up it goes!' }, { w: 'R', t: 'The chef has been asked to leave.' }, { w: 'D', t: 'Somebody was paid to bake that!' }],
    'cake.rule': [{ w: 'D', t: 'New rule! The small dog gets the small piece this time!' }],
    'cake.fifth': [{ w: 'D', t: 'New rule! Only one fifth for the small dog this time!' }],
    'cake.tenth': [{ w: 'D', t: 'New rule! Only one tenth for the small dog this time!' }],
    'cake.eaten': [{ w: 'R', t: 'The dog has eaten {p}.' }, { w: 'R', t: 'That was not fair. Goodbye, {p}.' }, { w: 'D', t: 'He wanted cake. He got a contestant.' }, { w: 'D', t: 'Chew nicely! That one has shoes on!' }],
    'cake.other': [{ w: 'D', t: 'That is not the dog that ate them!' }, { w: 'R', t: 'The dogs appear to be connected.' }, { w: 'R', t: 'I shall not be asking how.' }],
    'cake.miss': [{ w: 'R', t: '{p} has missed an entire cake.' }, { w: 'D', t: 'That was the tablecloth, honey.' }, { w: 'R', t: 'The cake is unharmed. Well done, {p}.' }],
    'cake.best': [{ w: 'R', t: '{p} cuts like a surgeon.' }, { w: 'R', t: 'Perfectly fair. How very dull, {p}.' }, { w: 'D', t: 'I would trust that one with my pension!' }],
    'cake.judge': [{ w: 'R', t: 'It is very dark in here. Carry on.' }, { w: 'D', t: 'He ate the judge! Is that allowed?' }, { w: 'R', t: 'I appear to be inside the dog.' }],
    'cake.goose': [{ w: 'D', t: 'Who gave the goose a knife?' }, { w: 'R', t: 'That goose is not on the list.' }, { w: 'R', t: 'Let the goose through. It is armed.' }],
    'cake.none': [{ w: 'R', t: 'Nobody cut it. The dogs are insulted.' }, { w: 'D', t: 'No knives at all? The dogs will manage.' }],
    'cake.final': [{ w: 'R', t: 'The small dog will now choose.' }, { w: 'D', t: 'Stand very still. He can smell fairness.' }, { w: 'R', t: 'Nobody move. He is thinking.' }],
  },

  set(g) {
    const w = g.world; const look = LOOKS[g.edition] ?? LOOKS['']!; w.light('day', { sky: look.b, spread: 15 }); room(w, look, g.edition);
    const mk = (big: boolean, side: 1 | -1): Dog => { const shut = w.extra(dog(big, false), big ? '#8b5a34' : '#ff7f1f', 512), open = w.extra(dog(big, true), big ? '#8b5a34' : '#ff7f1f', 512); open.visible = false; const size = big ? 3.8 : 2; return { lift: jy * (big ? 0.6 : 1), shut, open, side, x: side * 7.6, y: 0, z: -2.9, hx: side * 7.6, hz: -2.9, size, goal: size, mouth: false, pant: big ? 0 : 1.3, busy: false, mood: 'idle' }; };
    jy = rowsFor(g.players.length) > 1 ? 1.5 : 0;
    dogs = [mk(true, -1), mk(false, 1)];
    hats = g.edition === 'birthday' ? [finery('cone', '#ef5a6a'), finery('cone', '#3fb6d8')] : g.edition === 'wedding' ? [finery('topper', '#e8c96a'), finery('veil', '#f56fae')] : []; for (const h of hats) w.set.add(h);
    for (const [d, c, x, f] of [[DOT, '#f56fae', -4.35, 1], [REGINALD, '#1d1a26', 4.35, -1]] as const) { const u = w.extra(d, c); u.scale = 1.05; u.place(x * (jy ? 0.92 : 1), jy, -1.9 - (jy ? 0 : 0.5)); if (jy) w.add(slab(1.5, jy, 1, look.rail), x * 0.92, 0, -1.9); u.face = f; judge = u; }
    for (const d of dogs) for (const u of [d.shut, d.open]) { u.scale = d.size; u.place(d.x, d.lift - 0.3 * (0.53 + u.h) * d.size, d.z); }
    g.players.forEach((p, i) => { const { hx, hz } = seat(i, g.players.length), u = g.puppet(p); u.scale = sizeFor(g.players.length); u.place(hx, floorAt(g.players.length, hx, hz), hz); u.face = hx > 0 ? -1 : 1; });
    for (const s of [-1, 1]) for (let r = 1; r < rowsFor(g.players.length); r++) { const m = slab(6.2, STEP * r, DEEPEST, r % 2 ? look.b : look.rail); w.add(m, s * 5.75, 0, FRONT - r * DEEPEST); m.castShadow = false; }
    w.look(WIDE, 0);
  },

  async play(g) {
    const w = g.world, n = g.players.length, sc = sizeFor(n), gs: Guest[] = [], blobs: Blob[] = [];
    const [big, small] = dogs; let phase: 'cut' | 'judge' | 'over' = 'over', star: Guest | null = null, order!: Order, poly: number[] = [];
    let whole: THREE.Group | null = null, calm = 0; const ed = g.edition;
    /** cakes */ const N = g.span(2, 3, 5), LAST = N - 1, shapes: string[] = [], here: Record<string, number[]> = {};
    /** how far out a cut may be before a dog minds, before a pie comes, and how strictly everything else is judged */
    const FAIR = g.tough(8, 5, 3), PIE = g.tough(13, 8, 5), mild = g.tough(1.6, 1, 0.6);
    let crowned = false, finals = false, finalists: Guest[] = []; const lines = new THREE.Group(); w.set.add(lines);
    const wide = WIDE, near = { x: 0, y: 5.6, z: 19, lx: 0, ly: 3.05, lz: 0, fov: 30 };

    const names = ['Big dog', 'Small dog', 'Small dog?'].map((t, i) => { const l = label(t, 0.8, i ? '#c4540a' : '#7a3b1c', true); l.visible = false; w.set.add(l); return l; });
    // ---- everybody finds a place at the table, left and right of the cake
    g.players.forEach((p, i) => {
      const { hx, hz } = seat(i, n);
      const u = g.puppet(p); u.scale = sc; const hy = floorAt(n, hx, hz); u.place(hx, hy, hz); u.face = hx > 0 ? -1 : 1; const hat = creamHat(); hat.visible = false; w.set.add(hat); const blade = knife(0.42 * sc, p.c); blade.visible = false; w.set.add(blade);
      gs.push({ p, u, hx, hz, x: hx, y: hy, z: hz, vx: 0, vy: 0, vz: 0, spin: 0, vs: 0, state: 'home', t: 0, hat, cream: 0, blade, cut: null, at: 0, share: 0, err: LOST, extra: 0, total: 0, eaten: 0, low: null, flung: 0, knocked: 0 });
    });
    w.every(dt => { for (const q of gs) {
        const u = q.u;
        // cream stays on. The more pies, the taller the hat
        q.hat.visible = q.cream > 0 && u.visible; if (q.hat.visible) { const h = u.scale * (0.6 + 0.2 * q.cream), k = u as unknown as { hip: number; uni: { uStretch: { value: number }; uBend: { value: number } } }, m = u.toWorld(u.h * k.uni.uBend.value, k.hip + u.h * k.uni.uStretch.value * 0.93, 0.12, HEAD); q.hat.scale.setScalar(damp(q.hat.scale.x, h, 9, dt)); q.hat.position.set(m.x, m.y, m.z); q.hat.rotation.z = q.spin; }
    } });
    const of = new Map(gs.map(q => [q.p, q]));
    // a crowd is named one step at a time, back row first, so that no name lies on top of another
    const steps = rowsFor(n), rollCall = () => { for (let k = 0; k < steps; k++) g.later(k * 2.3, () => { gs.forEach((q, i) => { if (Math.floor(i / 2) % steps === k && q.state !== 'show' && q.state !== 'in') w.tag(q.u, q.p.name, { c: q.p.c, secs: 2.3, size: 0.9 }); }); }); };
    if (steps === 1) w.tagAll(g.players, 10);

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
          q.y = damp(q.y, floorAt(n, q.x, q.z), 14, dt); q.vy = 0; q.spin = damp(q.spin, 0, 9, dt); u.mood = d > 0.3 ? 'run' : phase === 'cut' ? (q.cut ? 'brace' : 'idle') : phase === 'over' ? 'idle' : u.mood === 'cheer' ? 'cheer' : 'idle'; u.face = d > 0.3 ? (dx > 0 ? 1 : -1) : q.hx > 0 ? -1 : 1;
        } else if (q.state === 'fly') {
          q.vy -= 22 * dt; q.x += q.vx * dt; q.y += q.vy * dt; q.z = clamp(q.z + q.vz * dt, 0.4, 5.6); q.spin += q.vs * dt; u.mood = 'flail';
          if (Math.abs(q.x) > 10.2) { q.x = 10.2 * Math.sign(q.x); q.vx *= -0.6; }
          // whoever is standing where they come down gets it too
          if (q.eaten && q.vy < 0 && q.y < 1.6 && q.knocked < 4) for (const o of gs) if (o !== q && o.state === 'home' && Math.hypot(o.x - q.x, (o.z - q.z) * 0.6) < 1.1 * sc) { q.knocked++; toss(o, q.vx * 0.5 + g.rng.range(-1.5, 1.5), 5 + g.rng.next() * 2.5); o.u.punch(-0.3); g.play('boing', { vol: 0.5, pan: o.x / 12 }); }
          const fl = floorAt(n, q.x, q.z); if (q.y <= fl && q.vy < 0) { q.y = fl; u.punch(-0.35); w.bits.burst('puff', q.x, fl + 0.2, q.z, 4); if (q.vy < -5) { q.vy *= -0.38; q.vx *= 0.55; q.vs *= 0.6; g.play('land', { vol: 0.5, pan: q.x / 12 }); } else { q.state = 'dizzy'; q.t = 0.9; q.vx = q.vy = q.vz = 0; g.play('thud', { vol: 0.35, pan: q.x / 12 }); } }
        } else if (q.state === 'dizzy') { q.t -= dt; u.mood = 'dizzy'; const full = Math.round(q.spin / 6.2832) * 6.2832; q.spin = damp(q.spin, full, 10, dt); if (Math.abs(q.spin - full) < 0.05) q.spin = 0; if (q.t <= 0) q.state = 'home'; }
        u.visible = q.state !== 'in'; u.x = q.x; u.y = q.y; u.z = q.z; u.vx = q.vx; u.vy = q.vy; u.vz = q.vz; u.spin = q.spin;
        const armed = phase === 'cut' && !!q.cut && q.state === 'home'; q.blade.visible = armed; if (armed) { q.blade.position.set(q.x + u.face * 0.85 * u.scale, q.y + 2.05 * u.scale, q.z + 0.25); q.blade.rotation.z = Math.PI / 2 - u.face * 0.35 + Math.sin(t * 9 + q.hx) * 0.09; }
      }
      for (const d of dogs) {
        d.size = damp(d.size, d.goal, 3, dt);
        if (!d.busy) { d.x = damp(d.x, d.hx, 7, dt); d.z = damp(d.z, d.hz, 7, dt); d.y = damp(d.y, d.lift - 0.3 * (0.53 + d.shut.h) * d.size, 8, dt); d.pant += dt; d.mouth = d.pant % 3.4 > 2.2 && Math.sin(d.pant * 17) > 0; }
        for (const u of [d.shut, d.open]) { u.visible = (u === d.open) === d.mouth; u.x = d.x; u.y = d.y; u.z = d.z; u.scale = d.size; u.face = 1; u.mood = d.mood; }
      }
      for (const l of names) l.visible = false; dogs.forEach((d, i) => { const l = names[i && d.goal > 3.4 ? 2 : i]!, top = d.y + (0.53 + d.shut.h) * d.size; l.position.set(d.x, Math.min(8.5, top + 0.35), d.z + 0.2); l.visible = !hats.length && !d.busy && !crowned && !star && !finals; const h = hats[i]; if (h) { h.position.set(d.x, d.y + (0.53 + d.shut.h * (ed === 'wedding' && i ? 0.8 : 0.9)) * d.size, d.z + 0.14); h.scale.setScalar(d.size); h.visible = !(crowned && i); } });
      for (const b of [...blobs]) {
        b.t += dt / b.secs; const to = b.to(), k = Math.min(1, b.t); b.o.position.set(lerp(b.x0, to.x, k), lerp(b.y0, to.y, k) + Math.sin(k * Math.PI) * b.high, lerp(b.z0, to.z, k)); b.o.rotation.z += dt * 9;
        if (k >= 1) { blobs.splice(blobs.indexOf(b), 1); b.o.removeFromParent(); b.hit(); }
      }
      calm = damp(calm, phase === 'cut' ? 1 : 0, 4.5, dt);
      if (whole) {
        // the same sum as on the phones, turned into stage units
        const m = pose(order.jig, g.ms, calm), k = S / 1000, [a, b, c, d, e, f] = m; whole.children[0]!.matrix.set(a, -c, 0, (e - 500 + 500 * (a + c)) * k, -b, d, 0, -(f - 500 + 500 * (b + d)) * k, 0, 0, 1, 0, 0, 0, 0, 1);
      }
    });
    /** a whole cake, inside a holder that can drop and bounce while the cake itself misbehaves */
    const serve = () => { const o = new THREE.Group(), c = cakePiece(order, [poly]); c.matrixAutoUpdate = false; o.add(c); w.set.add(o); o.position.y = CY; w.film(o); whole = o; return o; };
    const ballGeo = new THREE.SphereGeometry(0.2, 9, 7);
    const lob = (from: { x: number; y: number; z: number }, size: number, colour: string, secs: number, high: number, to: Blob['to'], hit: Blob['hit']) => { const o = new THREE.Mesh(ballGeo, paint(colour, 0.6)); o.scale.setScalar(size); o.castShadow = true; w.set.add(o); o.position.set(from.x, from.y, from.z); blobs.push({ o, x0: from.x, y0: from.y, z0: from.z, t: 0, secs, high, to, hit }); };

    // ---- thumbs
    g.onInput = (p, i) => {
      const q = of.get(p); if (!q) return;
      if (phase === 'cut' && Array.isArray(i.c) && i.c.length === 4 && i.c.every(v => typeof v === 'number' && Number.isFinite(v) && Math.abs(v) < 20000) && Math.hypot(i.c[2]! - i.c[0]!, i.c[3]! - i.c[1]!) > 8) {
        const first = !q.cut; q.cut = i.c; q.at = g.now; if (first && i.done) { q.u.punch(0.35); g.play('pop', { vol: 0.35, pan: q.hx / 12, rate: 0.9 + g.rng.next() * 0.3 }); }
      } else if (phase === 'judge' && i.w === 'fling' && g.now - q.flung > 0.24 && blobs.length < 45) {
        q.flung = g.now; const at = star ?? (finals && finalists.length ? g.rng.pick(finalists) : null); if (at === q) return; q.u.punch(0.15);
        lob({ x: q.x, y: q.y + 1.6 * sc, z: q.z + 0.3 }, 0.95, p.c, 0.5, 1.5, () => (at && at.state !== 'in' ? { x: at.x, y: at.y + 1.1, z: at.z + 0.3 } : { x: PLATE.x + (q.hx > 0 ? 0.8 : -0.8), y: 0.4, z: 4.6 }), () => { const x = at && at.state !== 'in' ? at : { x: PLATE.x, y: 0, z: 4.6 }; splat(x.x, x.y + 1.1, x.z, [p.c, '#fffaf0']); if (at && at.state !== 'in') { at.u.punch(-0.12); at.u.jolt(q.hx > 0 ? -0.12 : 0.12); } g.play('splat', { vol: 0.3, rate: 1.2, pan: x.x / 12 }); });
      }
    };
    /** with less time on the clock, robots and mishaps are quicker too */ const rush = () => Math.min(1, order.secs / 7);
    g.botPlay = (p, dt, send) => {
      const b = p.bot!; if (p.pad?.k !== 'custom') return false;
      if (b.plan !== p.padId) { b.plan = p.padId; b.t = (g.rng.range(1.2, 3.4) + (1 - b.speed) * 2.4) * rush(); }
      b.t -= dt; if (b.t > 0) return true;
      if (phase === 'cut' && !p.done) {
        // good ones find the balance, hopeless ones wave the knife about
        const slip = (1 - b.skill) ** 1.4, look = () => { const a = g.rng.pick([Math.PI / 2, Math.PI / 2, 0, 0.8, -0.8]) + g.rng.bell() * 0.5; return { a, c: perfect(poly, a, g.rng.chance(0.5) ? order.want : 1 - order.want) }; };
        let go = look(); for (let k = 0; k < b.skill * 7 && fine(order.tops, go.c); k++) go = look();
        const { a, c } = go, off = g.rng.bell() * (10 + slip * 330) + (g.rng.chance(0.05 * (1.4 - b.skill)) ? 520 : 0);
        send({ c: [c[0]! - Math.sin(a) * off, c[1]! + Math.cos(a) * off, c[2]! - Math.sin(a) * off, c[3]! + Math.cos(a) * off].map(Math.round), t: g.ms, done: 1 }); b.t = 1;
      } else if (phase === 'judge') { send({ w: 'fling', t: g.ms }); b.t = g.rng.range(0.7, 3.2) * (n > 12 ? 1.8 : 1); }
      return true;
    };

    // ---- nobody is safe. One of these while people cut the second cake, another during the third, and so on
    const sneeze = () => {
      const d = big, x0 = d.x, z0 = d.z, y0 = d.y; let done = false; d.busy = true; d.mouth = true; g.play('inflate');
      g.during((_, t) => {
        if (t < 1) { d.x = x0 - t * 0.5; d.y = y0 + t * 0.5; d.shut.jolt(-0.02); d.open.jolt(-0.02); return; }
        if (!done) { done = true; d.open.punch(0.5); g.play('horn', { rate: 0.55 }); g.play('wind', { vol: 0.8 }); w.shake(0.45); const m = mouth(d); for (const k of [0, 0.4, 0.8]) w.bits.burst('drop', m.x + 1.4 + k, m.y - k, m.z + 1, 12, { colours: ['#bfe8f2', '#e3f4fa', '#ffffff'], speed: 9, up: 2, dx: 1.4, size: 0.34 }); for (const q of gs) g.later((q.x + 8) * 0.03, () => toss(q, g.rng.range(3, 6.5) / q.p.body.heft, g.rng.range(3.5, 7))); small.shut.jolt(0.3); small.shut.punch(-0.3); }
        const k = clamp((t - 1) / 0.12), b = clamp((t - 1.4) / 0.4); d.x = lerp(lerp(x0 - 0.5, x0 + 1.4, k), d.hx, b); d.z = lerp(lerp(z0, z0 + 1, k), d.hz, b); d.y = lerp(lerp(y0 + 0.5, y0 - 0.4, k), y0, b); if (t > 1.1) d.mouth = false;
        if (t > 1.8) { d.busy = false; return true; }
      });
    };
    const hiccups = () => { for (const at of [0, 0.85, 1.5, 2.6]) g.later(at, () => { if (small.busy) return; for (const u of [small.shut, small.open]) u.punch(0.4); small.pant = 2.3; small.y += 0.5 + at * 0.3; g.play('boing', { rate: 0.6 + at * 0.12, vol: 0.7 }); g.play('bubble', { vol: 0.5 }); w.shake(0.12 + at * 0.06); for (const q of gs) if (q.state === 'home') toss(q, g.rng.range(-0.6, 0.6), (q.hx > 0 ? 3 : 2) + at * 1.1); }); };
    const waddle = () => {
      const u = w.extra(GOOSE, '#ff7f1f'), kn = knife(0.5, '#ff7f1f'), dir = g.rng.chance(0.5) ? 1 : -1, seen = new Set<Guest>(); w.set.add(kn); u.scale = 1.15; g.play('horn', { rate: 1.5, vol: 0.6 }); g.later(2.5, () => { void g.say('cake.goose', { now: true }).catch(() => {}); });
      g.during((_, t) => { const x = dir * (-11.6 + t * 6.4); u.x = x; u.y = 0; u.z = 5.5; u.vx = dir * 6.4; u.mood = 'run'; u.face = dir; kn.position.set(x + dir * 1.75, 2.5 + Math.sin(t * 13) * 0.25, 5.8); kn.rotation.z = dir > 0 ? 0.35 : Math.PI - 0.35; kn.scale.y = dir * 0.5; for (const q of gs) if (!seen.has(q) && (x - q.x) * dir > -1.2 && q.state === 'home') { seen.add(q); toss(q, dir * 0.6, g.rng.range(3.4, 5.4), -0.6); g.play('squeak', { vol: 0.25, pan: q.x / 12 }); } if (Math.floor(t * 1.6) !== Math.floor((t - 0.034) * 1.6)) g.play('horn', { rate: 1.6, vol: 0.35, pan: x / 12 }); if (x * dir > 11.8) { w.removePuppet(u); scrap(kn); return true; } });
    };
    const gulp = () => {
      const d = small, x0 = d.x, y0 = d.y, z0 = d.z, tx = judge.x + 0.1, tz = judge.z + 0.5, ty = 1 + jy - mouthY(d); let bit = false, chew = 0; d.busy = true; d.mouth = true; judge.mood = 'flail'; g.play('growl');
      g.during((_, t) => {
        if (t < 0.5) { d.x = x0 + Math.sin(t * 60) * 0.08; return; } const k = clamp((t - 0.5) / 0.16), b = clamp((t - 0.9) / 0.35);
        if (b <= 0) { d.x = lerp(x0, tx, k * k); d.y = lerp(y0, ty, k * k); d.z = lerp(z0, tz, k * k); } else { d.x = lerp(tx, d.hx, b); d.y = lerp(ty, y0, b); d.z = lerp(tz, d.hz, b); }
        if (k >= 1 && !bit) { bit = true; judge.visible = false; d.mouth = false; d.shut.punch(-0.5); g.play('munch'); g.play('crack', { vol: 0.5 }); w.shake(0.35); w.bits.burst('star', tx, 1.6 + jy, tz + 0.5, 10, { speed: 5 }); g.later(0.8, () => { void g.say('cake.judge', { now: true }).catch(() => {}); }); }
        if (bit && t > 0.95 + chew * 0.2) { d.shut.punch(chew++ % 2 ? 0.12 : -0.16); g.play('munch', { vol: 0.4 }); }
        if (t > 1.7) { d.busy = false; return true; }
      });
    };
    const ungulp = () => {
      if (judge.visible) return; const d = small, m = mouth(d), x1 = jy ? 4 : 3.9; d.mouth = true; d.open.punch(0.5); g.play('horn', { rate: 0.45, vol: 0.6 }); g.play('pop', { rate: 0.6 }); judge.visible = true; judge.place(m.x, m.y - 0.8, 0.9); judge.mood = 'flail';
      w.bits.burst('drop', m.x, m.y, m.z + 0.6, 20, { colours: ['#bfe8f2', '#e3f4fa', '#ffffff'], speed: 6, up: 4, dx: -0.8, size: 0.34 });
      g.during((_, t) => { const k = clamp(t / 0.7); judge.x = lerp(m.x, x1, k); judge.y = lerp(m.y - 0.8, jy, k) + Math.sin(k * Math.PI) * 1.8; judge.spin = k * 12.566; if (k >= 1) { judge.spin = 0; judge.y = jy; if (jy) judge.z = -1.9; judge.mood = 'dizzy'; judge.punch(-0.4); g.play('thud', { vol: 0.5 }); return true; } });
    };

    // ---- a cut, shown to the whole room
    const cheated = (q: Guest): Dog => { if (order.want < 0.5) return Math.min(q.share, 1 - q.share) < order.want ? small : big; const [a] = sides(q); return (a === 'big') === (q.share < 0.5) ? big : small; };
    /** which dog gets the first piece */
    const sides = (q: Guest): ['big' | 'small', 'big' | 'small'] => {
      if (order.want < 0.5) return q.share < 0.5 ? ['small', 'big'] : ['big', 'small'];
      const c = q.cut!, nx = -(c[3]! - c[1]!); if (Math.abs(nx) < 1e-3) return ['big', 'small'];
      return nx < 0 ? ['big', 'small'] : ['small', 'big'];
    };
    const grumbled = new Set<string>(); /** how many cakes somebody never cut at all */ const idle = new Map<Guest, number>();
    const eat = async (q: Guest, d: Dog) => {
      const how = draw(g, 'exit', ['spit', 'other', 'sky'], here), out = how === 'other' ? (d === big ? small : big) : d;
      // a dog complains once an event. After that the name and the number stay up instead
      const moan = q.extra > q.err - q.extra ? (ed === 'birthday' ? 'You cut the candles!' : 'You split them up!') : d === big ? 'The big dog wanted more!' : 'The small dog wanted more!'; if (!grumbled.has(moan)) { grumbled.add(moan); g.hud.prompt(moan, undefined, true); }
      d.mood = 'brace'; d.busy = true; d.mouth = false; g.play('growl', { rate: d === small ? 1.2 : 0.85, pan: d.side * 0.5 }); q.u.mood = 'brace'; w.look({ x: d.side * 1.4, y: 4.6, z: 14.4, lx: d.side * 2.1, ly: 2.15, lz: 0.5, fov: 30 }, 0.4);
      const x0 = d.x, z0 = d.z, y0 = d.y; await g.loop((_, t) => { d.x = x0 + Math.sin(t * 60) * 0.08; return t > 0.42; });
      q.u.mood = 'flail'; d.mouth = true; g.play('whoosh', { rate: 0.7 }); d.mood = 'idle';
      // it comes right across the table, and everybody on that side goes up in the air
      for (const k of gs) if (k !== q && Math.sign(k.hx) === d.side) toss(k, d.side * g.rng.range(0, 1.6), g.rng.range(3.5, 7));
      await g.loop((_, t) => { const k = clamp(t / 0.2), e = k * k; d.x = lerp(x0, q.x + d.side * 0.1, e); d.z = lerp(z0, q.z + 0.35, e); d.y = lerp(y0, q.y + 0.95 - mouthY(d), e); return k >= 1; });
      g.moment(q.p, 2); q.state = 'in'; q.eaten++; d.mouth = false; d.shut.punch(-0.5); d.open.punch(-0.5); g.play('munch'); g.play('crack', { vol: 0.5 }); w.shake(0.5); w.hitstop(0.1); w.bits.burst('star', q.x, 1.4, q.z + 0.6, 12, { speed: 6 }); g.fx(q.p, { f: '#8d1f3c', m: 'EATEN!', sub: d === big ? 'The big dog was still hungry' : 'The small dog was still hungry', v: [200, 60, 80, 40, 80], s: 'hurt', ms: 1500 });
      if (how !== 'other') void g.say(q.err >= LOST ? 'cake.miss' : 'cake.eaten', { p: q.p }).catch(() => {});
      await g.wait(0.12); let chew = 0; const x1 = d.x, z1 = d.z, y1 = d.y, yh = d.lift - 0.3 * (0.53 + d.shut.h) * d.size;
      await g.loop((_, t) => { const k = clamp(t / 0.32), e = k * k * (3 - 2 * k); d.x = lerp(x1, d.hx, e); d.z = lerp(z1, d.hz, e); d.y = lerp(y1, yh, e); const c = Math.floor(t / 0.2); if (c > chew) { chew = c; d.shut.punch(c % 2 ? -0.16 : 0.12); d.shut.jolt(c % 2 ? 0.1 : -0.1); g.play('munch', { vol: 0.6, pan: d.side * 0.5 }); } const m = mouth(d); q.x = m.x; q.y = m.y; q.z = m.z; return t > 0.7; });
      // silence. Then it comes back up, though not always where it went down
      d.busy = false; d.mood = 'idle'; d.pant = 0; out.busy = true; if (how === 'other') { out.mouth = false; for (let i = 0; i < 2; i++) { out.shut.punch(0.3); g.play('bubble', { rate: 0.7 + i * 0.2 }); await g.wait(0.2); } } else await g.wait(0.24);
      out.mouth = true; out.open.punch(0.5); g.play('horn', { rate: how === 'sky' ? 0.35 : 0.5, vol: 0.7 }); g.play('bubble', { rate: 0.6 }); const m = mouth(out), heavy = q.p.body.heft; q.x = m.x; q.y = m.y - 0.8; q.z = 1.6; q.state = 'fly'; q.knocked = 0; q.u.scale = sc;
      if (how === 'sky') { q.vy = 14.5; const air = 1.32 + 0.09 * q.y; q.vx = (q.hx - q.x) / air; q.vz = (q.hz - q.z) / air; } else { q.vx = -out.side * g.rng.range(4.2, 7) / heavy; q.vy = 7.5 / heavy; q.vz = 1; } q.vs = out.side * 13; q.u.place(q.x, q.y, q.z);
      w.bits.burst('drop', m.x, m.y, m.z + 0.6, 24, { colours: ['#bfe8f2', '#e3f4fa', '#ffffff'], speed: 6, up: how === 'sky' ? 9 : 4, dx: how === 'sky' ? 0 : -out.side * 0.8, size: 0.34 }); w.look(wide, 0.5); g.play('pop', { rate: 0.6 }); if (how === 'other') void g.say('cake.other', { now: true }).catch(() => {});
      g.fx(q.p, how === 'other' ? { m: 'Wrong dog!', sub: 'Best not to think about it', v: [60], ms: 1100 } : how === 'sky' ? { m: 'BURP!', sub: 'You have been returned', v: [60, 40, 120], ms: 1100 } : { m: 'Spat out!', sub: 'You taste terrible', v: [60], ms: 900 });
      d.goal = Math.min(5, d.goal + 0.2); g.later(0.5, () => { out.busy = false; });
    };
    const reveal = async (q: Guest, top: boolean) => {
      const c = q.cut!, L = Math.hypot(c[2]! - c[0]!, c[3]! - c[1]!), ang = Math.atan2(-(c[3]! - c[1]!), c[2]! - c[0]!); let dx = Math.cos(ang), dy = Math.sin(ang);
      // always travel downwards, or to the right when the cut is flat
      if (dy > 0.2 || (Math.abs(dy) <= 0.2 && dx < 0)) { dx = -dx; dy = -dy; } const X = wx(c[0]!), Y = wy(c[1]!), k0 = -(X * dx + Y * dy), mx = X + dx * k0, my = Y + dy * k0, R = S * 0.6;
      const A = { x: mx - dx * R, y: CY + my - dy * R }, B = { x: mx + dx * R, y: CY + my + dy * R };
      star = q; q.state = 'show'; q.cut = c; g.spot(q.p, q.p.name, 9); w.look(near, 0.5); g.play('jump', { pan: q.x / 12 });
      const kn = knife(1, q.p.c); w.set.add(kn); w.film(kn); kn.position.set(A.x, A.y, 1.5); const na = Math.atan2(dy, dx); kn.rotation.z = na; kn.scale.set(1, Math.cos(na) < 0 ? -1 : 1, 1);
      const s1 = 1.45, hang = Math.atan2(-dx, dy), grip = (x: number, y: number) => ({ x: x - dx * 4.1, y: y - dy * 4.1 - 1.12 * s1 }), sx = q.x, sy = q.y, sz = q.z, s0 = q.u.scale, at0 = grip(A.x, A.y); q.u.face = dx >= 0 ? 1 : -1; q.u.mood = 'air';
      await g.loop((_, t) => { const k = clamp(t / (top ? 0.3 : 0.36)); q.x = lerp(sx, at0.x, k); q.y = lerp(sy, at0.y, k) + Math.sin(k * Math.PI) * 2; q.z = lerp(sz, 1.9, k); q.vy = 6 * (1 - 2 * k); q.u.scale = lerp(s0, s1, k); q.spin = hang * k; return k >= 1; });
      q.u.mood = 'float'; g.sound.dip(0.15, 0.1); if (!top) g.play('creak', { vol: 0.5 }); await g.wait(top ? 0.22 : 0.42);
      g.play('whoosh'); g.play('zap', { vol: 0.35, rate: 0.7 });
      await g.loop((_, t) => { const k = clamp(t / 0.34), x = lerp(A.x, B.x, k), y = lerp(A.y, B.y, k), s = grip(x, y); kn.position.set(x, y, 1.5); q.x = s.x; q.y = s.y; q.vx = dx * 14; q.vy = dy * 14; w.bits.burst('paper', x, y, 1.6, 3, { colours: ['#f6d58c', CAKES[order.id]!.icing, '#fffaf0', '#cf2f3a'], speed: 3, size: 0.22, floor: 0.02 }); return k >= 1; });
      g.play('crack'); w.shake(0.22); q.vx = q.vy = 0;
      // off the end of the knife and on to the plate
      q.u.mood = 'flail'; const fx = q.x, fy = q.y, fz = q.z; g.during((dt, t) => { const k = clamp(t / 0.42); if (q.state !== 'show') return true; q.x = lerp(fx, PLATE.x, k); q.y = lerp(fy, PLATE.y, k) + Math.sin(k * Math.PI) * 1.5; q.z = lerp(fz, PLATE.z, k); q.spin = lerp(hang, dx >= 0 ? -6.2832 : 6.2832, k); if (k >= 1) { q.spin = 0; q.u.punch(-0.45); q.u.mood = 'idle'; g.play('ding', { rate: 0.8, vol: 0.6 }); return true; } void dt; });
      g.during((dt, t) => { kn.position.x += dx * 9 * dt; kn.position.y += (dy * 9 - t * 26) * dt; kn.rotation.z += 7 * dt; if (kn.position.y < -5 || t > 1.4) { scrap(kn); return true; } });
      await g.wait(top ? 0.3 : 0.4);

      // ---- the two pieces, and the truth
      const [pa, pb] = slice(poly, c), nx = -(c[3]! - c[1]!) / L, ny = (c[2]! - c[0]!) / L, who = sides(q), parts: { o: THREE.Group; to: Dog; tag: ReturnType<typeof ticker>; v: number; cx: number; cy: number; dir: number }[] = [];
      ([pa, pb] as const).forEach((bits, i) => {
        if (!bits.length || (q.err >= LOST && (i ? 1 - q.share : q.share) < 0.5)) return; const sgn = i ? -1 : 1, o = cakePiece(order, bits, (x, y) => sideOf(c, x, y) * sgn > 0); o.position.set(0, CY, 0); w.set.add(o); w.film(o);
        let bx = 0, by = 0, m = 0; for (const b of bits) for (let j = 0; j < b.length; j += 2) { bx += wx(b[j]!); by += wy(b[j + 1]!); m++; } const v = i ? 1 - q.share : q.share, tag = ticker(1.75); tag.o.visible = false; w.set.add(tag.o); parts.push({ o, to: who[i] === 'big' ? big : small, tag, v, cx: bx / m, cy: by / m, dir: sgn });
      });
      // one number above the other, and both clear of the name of whoever stands on the plate
      const spread = (r: { cx: number; cy: number; dir: number }) => clamp(r.cx + nx * r.dir, -2.9, 2.9), stacked = parts.length > 1 && Math.abs(spread(parts[0]!) - spread(parts[1]!)) < 2.7, upper = stacked ? (parts[0]!.cy - ny * parts[0]!.dir > parts[1]!.cy - ny * parts[1]!.dir ? parts[0] : parts[1]) : null;
      if (whole) { scrap(whole); whole = null; } g.play('drum'); const gone = q.err >= LOST;
      // the numbers run before they tell the truth. The further out, the longer they run
      const f = (v: number) => (top ? (v * 100).toFixed(1) : String(pct(v))), bad = q.err >= FAIR, long = gone ? 0.25 : top ? 0.75 : 0.55 + Math.min(0.5, q.err / 60); let beat = 0;
      await g.loop((_, t) => {
        const k = clamp(t / 0.4), e = 1 - (1 - k) ** 3, pop = clamp(t / 0.22), run = clamp(t / long), said = clamp((t - long) / 0.24);
        for (const r of parts) {
          const m = r.dir * e * (gone ? 0 : 0.62); r.o.position.set(nx * m, CY - ny * m, 0); r.o.rotation.y = gone ? 0 : (nx * r.dir > 0 ? -1 : 1) * e * 0.34 * Math.abs(nx); r.o.rotation.x = gone ? 0 : (ny * r.dir > 0 ? -1 : 1) * e * 0.22 * Math.abs(ny); if (order.jelly) { const z = Math.sin(t * 24) * 0.09 * Math.exp(-t * 1.6); r.o.scale.set(1 + z, 1 - z, 1); }
          const fair = r.v < 0.5 ? order.want : 1 - order.want, now = gone ? r.v : run >= 1 ? r.v : top ? clamp(r.v + r.dir * Math.sin(t * 17) * 0.12 * (1 - run), 0.01, 0.99) : lerp(fair, r.v, run * run * (3 - 2 * run)); r.tag.set(run >= 1 ? f(r.v) : String(pct(now)), run >= 1 ? (bad ? '#d8202c' : '#1c8a3c') : undefined);
          r.tag.o.visible = true; const z = 1 + Math.sin(pop * Math.PI) * 0.4 + Math.sin(said * Math.PI) * 0.45; r.tag.o.scale.set(r.tag.o.userData.w * pop * z, r.tag.o.userData.h * pop * z, 1); r.tag.o.position.set(clamp(r.cx + nx * m * 1.6, -2.9, 2.9), CY + (stacked ? (r === upper ? 1.5 : -0.1) : clamp(r.cy - ny * m * 1.6, -0.1, 1.45)), 2);
        }
        if (run < 1 && t > beat) { beat = t + 0.075; g.play('tick', { vol: 0.5, rate: 0.9 + run * (top ? 0.3 : 0.9) }); } return t >= long;
      });
      const why = q.extra ? (ed === 'birthday' ? `${q.extra / 5 === 1 ? 'One candle' : `${q.extra / 5} candles`} cut: ${q.extra} extra` : 'They were happy together: 10 extra') : top && !gone ? 'Best cut of this cake' : undefined;
      g.hud.prompt(gone ? `${q.p.name} missed the cake!` : `${q.p.name}: ${q.err.toFixed(1)} out`, why, true); g.play(top && !bad ? 'chime' : 'gasp'); g.sound.dip(1, 0.6); const said = g.now; g.during(() => { const z = clamp((g.now - said) / 0.26); for (const r of parts) if (r.tag.o.parent) r.tag.o.scale.set(r.tag.o.userData.w * (1 + Math.sin(z * Math.PI) * 0.35), r.tag.o.userData.h * (1 + Math.sin(z * Math.PI) * 0.35), 1); return z >= 1; });
      if (q.extra && ed === 'birthday') w.bits.burst('puff', 0, CY + 0.4, 1.8, 14, { speed: 3, up: 3 }); if (q.extra && ed === 'wedding') { g.play('aww'); g.play('bell', { rate: 0.5, vol: 0.5 }); }
      if (top && !bad) g.sound.ladder(6); await g.wait(bad ? 0.7 : 0.55);

      // ---- dinner
      const victim = cheated(q); for (const d of dogs) { d.busy = true; d.mouth = true; }
      const from = parts.map(r => r.o.position.clone()); g.play('whoosh', { rate: 1.3 });
      await g.loop((_, t) => { const k = clamp(t / 0.34), e = k * k; parts.forEach((r, i) => { const m = mouth(r.to), z = lerp(1, 0.16, e); r.o.scale.setScalar(z); r.o.position.set(lerp(from[i]!.x, m.x - r.cx * z, e), lerp(from[i]!.y, m.y - r.cy * z, e) + Math.sin(k * Math.PI) * 1.2, lerp(0, m.z, e)); r.tag.o.visible = k < 0.35; }); return k >= 1; });
      for (const r of parts) { scrap(r.o); r.tag.bin(); r.to.shut.punch(-0.25); const m = mouth(r.to); w.bits.burst('paper', m.x, m.y, m.z + 0.5, 10, { colours: ['#f6d58c', CAKES[order.id]!.icing, '#fffaf0'], speed: 4, floor: 0.02 }); }
      for (const d of dogs) { d.mouth = false; d.busy = false; } g.play('munch'); g.play('munch', { delay: 0.18, rate: 1.2 });
      if (bad) await eat(q, victim);
      else {
        for (const d of dogs) d.mood = 'cheer'; q.u.mood = 'cheer'; g.hit({ x: q.x, y: q.y, z: q.z, tall: 2.4 }, 2, q.p.c); g.play('cheer', { vol: 0.8 }); w.bits.burst('petal', q.x, 5, q.z, 26, { colours: ['#e5342b', '#f56fae', '#ffc61a'], speed: 3, up: 1, floor: 0.02 });
        if (top) void g.say('cake.best', { p: q.p }).catch(() => {});
        if (q.err < mild) g.bonus(q.p, 80, 'Spot on!'); await g.wait(0.65); for (const d of dogs) d.mood = 'idle'; q.state = 'fly'; q.vx = q.hx / 0.75; q.vy = 8; q.vz = (q.hz - q.z) / 0.75; q.vs = 0; q.u.scale = sc;
      }
      const u = w.puppetOf(q.p); if (u) g.later(0.9, () => w.untag(u)); star = null; g.hud.prompt(null);
    };

    // ---- an easy cake, some awkward ones, and one that is trying to leave
    type Ask = Pick<Order, 'want' | 'ask' | 'sub'>; const halves = '50 for each dog', part = (want: number, name: string): Ask => ({ want, ask: `Cut off one ${name}!`, sub: `Small dog ${pct(want)}, big dog ${100 - pct(want)}` });
    const quarter = part(0.25, 'quarter'), third = part(1 / 3, 'third'), exact: Ask = { want: 0.5, ask: 'Exactly in half!', sub: halves }, jelly = ed === 'jelly', wob: Jig = jelly ? { wob: g.tough(0.55, 1, 1.2) } : {};
    // the last cake asks for the smallest piece, and in a long event the one before it does as well. Every difficulty has its own drawers
    const tiny = [part(0.1, 'tenth'), part(0.2, 'fifth')], middle = g.tough([exact], [quarter, exact, third], [quarter, third]), late = g.tough([quarter, third], tiny, tiny), own = String(g.level || '');
    const asks = Array.from({ length: N }, (_, i): Ask => (!i ? { want: 0.5, ask: 'Cut it in half!', sub: halves } : i > LAST - g.span(1, 1, 2) ? draw(g, 'third' + own, late, here) : draw(g, 'second' + own, middle, here)));
    const menu: Order[] = asks.map((a, i) => {
      const id = bake(g, !i ? 0 : i === LAST ? 2 : 1, shapes), p = outline(id), leaves = i === LAST ? 1 : i && i === LAST - 1 && Math.max(g.level, g.length) > 0 ? 0.5 : 0;
      return {
        ...a, id, secs: i === LAST ? g.tough(10, 7, 5) : i ? g.tough(10, 7.5, 5.5) : g.tough(10, 7.5, 6), jelly,
        jig: { fast: g.tough(1, 1, 1.35), ...wob, ...(leaves ? calmer(draw<Jig>(g, jelly ? 'jig2' : 'jig', jelly ? [{ hop: 1 }, { puff: 1 }] : [{ hop: 1 }, { swing: 1 }, { puff: 1 }], here), leaves * g.tough(0.5, 1, 1)) : {}) },
        tops: ed === 'birthday' ? dress('candles', p, a.want, g.rng, 3 + Math.round((i * 2) / LAST) + g.tough(-1, 0, 1)) : ed === 'wedding' ? dress('couple', p, a.want, g.rng) : [],
      };
    });
    const gags: Record<string, () => void> = { gulp, sneeze, hiccups, waddle }, gag = () => draw(g, 'gag', Object.keys(gags), here); let ruled = false;
    for (let round = 0; round < N; round++) {
      order = menu[round]!; poly = outline(order.id); star = null; const grown = (round * 2) / LAST;
      small.goal = Math.max(small.goal, grown < 1 ? lerp(2, 3.1, grown) : lerp(3.1, 4.4, grown - 1)); if (round === LAST) { g.sound.hurry(1); g.sound.music('tension', 0.5); } else if (round) g.sound.hurry(1.05 + 0.03 * round);
      // down it comes
      const o = serve(); o.position.y = CY + 9; calm = 0; w.look(wide, 0.6); g.play('slide', { vol: 0.5 });
      await g.loop((_, t) => { const k = clamp(t / 0.42); o.position.y = CY + 9 * (1 - k * k); return k >= 1; }); g.play('splat'); w.shake(0.25); w.bits.burst('puff', 0, CY - 2, 1.4, 12, { speed: 5 }); for (const q of gs) { q.u.punch(0.25); if (q.state === 'home') toss(q, 0, 2.6); q.vs = 0; }
      g.during((_, t) => { o.scale.set(1 + Math.sin(t * 24) * 0.1 * Math.exp(-t * 5), 1 - Math.sin(t * 24) * 0.13 * Math.exp(-t * 5), 1); return t > 1.2; });

      for (const q of gs) { q.cut = null; q.at = 0; q.err = LOST; q.extra = 0; q.share = 0; }
      phase = 'cut'; const end = g.ms + order.secs * 1000, bell = g.now + order.secs;
      g.pads(p => ({ k: 'custom', kind: 'cake', id: order.id, ask: order.ask, sub: order.sub, want: order.want, end, jig: g.kind(p, order.jig, calmer(order.jig, 0.7)), tops: order.tops, jelly: order.jelly }));
      // no longer a half: the TV and Dot both say who gets how much, whatever else is going on
      const uneven = order.want < 0.5; g.hud.prompt(order.ask, uneven ? order.sub : ed === 'birthday' ? 'Every candle you cut costs 5' : ed === 'wedding' ? 'Keep the couple on the same piece' : round ? CAKES[order.id]!.what : 'Swipe across your phone. Half for each dog!', true); if (steps > 1) rollCall();
      if (round) { const news = order.want === 0.2 ? 'cake.fifth' : order.want === 0.1 ? 'cake.tenth' : uneven && !ruled ? 'cake.rule' : 'cake.odd'; if (uneven) ruled = true; void g.say(news, { now: news !== 'cake.odd' }).catch(() => {}); const at = g.rng.range(2.4, 3.4) * rush(), k = gag(), now = round; g.later(at, () => { if (phase === 'cut' && order === menu[now]) gags[k]!(); }); }
      await g.gather({ secs: order.secs, done: p => p.done && g.now - of.get(p)!.at > 1 });
      // the bell cuts for everybody whose finger is still down, and that takes a moment to get here from a real phone
      await g.wait(g.now >= bell && g.players.some(p => !p.bot && p.on) ? 0.56 : 0.42); phase = 'over'; g.hud.prompt(null);

      // ---- sums
      const weigh = (c: number[]) => { const a = share(poly, c), m = Math.min(a, 1 - a), gone = m < 0.004, extra = gone ? 0 : fine(order.tops, c); return { c, a, m, gone, extra, err: gone ? LOST : Math.abs(m - order.want) * 100 + extra }; };
      for (const q of gs) {
        if (q.cut) {
          let r = weigh(q.cut); const { c: l, a } = r;
          // a helping hand moves the knife a third of the way to where it should have been, so that lines, pieces and numbers all still agree
          if (g.kind(q.p, false, true)) { const k = weigh(perfect(poly, Math.atan2(l[3]! - l[1]!, l[2]! - l[0]!), a + ((a < 0.5 ? order.want : 1 - order.want) - a) / 3)); if (k.err < r.err) r = k; }
          const { m, gone } = r; q.cut = r.c; q.share = r.a; q.extra = r.extra; q.err = r.err; const what = order.want === 0.5 ? 'half' : order.want === 0.25 ? 'a quarter' : order.want === 0.2 ? 'a fifth' : order.want === 0.1 ? 'a tenth' : 'a third', c = q.extra / 5;
          const why = gone ? 'Missed an entire cake' : q.extra > q.err - q.extra ? (ed === 'wedding' ? 'Divorced a couple made of sugar' : `Put out ${['', 'a candle', 'two candles', 'three candles', 'four candles', 'five candles'][c] ?? 'the candles'} with a knife`) : order.want === 0.5 ? `Called ${pct(m)} and ${100 - pct(m)} a fair half` : `Thought ${pct(m)} percent was ${what}`; if (!q.low || q.err > q.low.err) q.low = { err: q.err, why };
        }
        if (!q.cut) idle.set(q, (idle.get(q) ?? 0) + 1); q.total += q.err;
      }
      const table = [...gs].sort((a, b) => a.total - b.total), cutters = gs.filter(q => q.cut).sort((a, b) => a.err - b.err);

      if (!cutters.length) {
        for (const q of gs) g.up(q.p, { r: { c: null, a: 0, err: LOST, word: 'Nobody cut it!', note: 'Look at the TV!' } });
        void g.say('cake.none').catch(() => {}); const d = round % 2 ? small : big; d.busy = true; d.mouth = true; g.play('growl');
        const x0 = d.x, z0 = d.z, y0 = d.y; await g.loop((_, t) => { const k = clamp((t - 0.5) / 0.22), e = k * k; d.x = lerp(x0, 0, e); d.z = lerp(z0, 2, e); d.y = lerp(y0, CY - mouthY(d), e); return k >= 1; });
        d.mouth = false; d.shut.punch(-0.5); if (whole) { scrap(whole); whole = null; } g.play('munch'); g.play('crack'); w.shake(0.5); w.bits.burst('paper', 0, CY, 2.6, 40, { colours: ['#f6d58c', CAKES[order.id]!.icing, '#fffaf0'], speed: 7, floor: 0.02 }); d.goal = Math.min(5, d.goal + 0.4);
        for (const q of gs) toss(q, q.hx * 0.3, g.rng.range(4, 8)); await g.wait(0.5); d.busy = false; await g.wait(0.9); continue;
      }

      // ---- everybody's cut at once, then everybody's own result on their own phone
      const bar = new THREE.BoxGeometry(S * 1.24, 0.1, 0.04); g.play('ding');
      cutters.forEach((q, i) => { const c = q.cut!, dx = wx(c[2]!) - wx(c[0]!), dy = wy(c[3]!) - wy(c[1]!), m = Math.hypot(dx, dy), k = -((wx(c[0]!) * dx + wy(c[1]!) * dy) / m), b = new THREE.Mesh(bar, paint(q.p.c)); b.position.set(wx(c[0]!) + (dx / m) * k, CY + wy(c[1]!) + (dy / m) * k, DEEP + 0.2 + i * 0.006); b.rotation.z = Math.atan2(dy, dx); b.scale.x = 0.01; lines.add(b); });
      g.during((_, t) => { lines.children.forEach((b, i) => { b.scale.x = clamp(t * 5 - (i / cutters.length) * 1.4, 0.01, 1); }); return t > 0.7; });
      phase = 'judge';
      for (const q of gs) { const e = q.err, k = e / mild, place = table.findIndex(o => o.total >= q.total - 1e-6) + 1; g.up(q.p, { r: { c: q.cut, a: q.share, err: k, word: !q.cut ? 'You never cut it!' : e >= LOST ? 'You missed the cake!' : k < 1 ? 'Perfect!' : k < 3 ? 'Superb!' : k < 7 ? 'Quite fair' : k < 14 ? 'A bit greedy' : k < 25 ? 'Outrageous!' : 'Criminal!', note: `${e >= LOST ? 'Very far' : e.toFixed(1)} out${q.extra ? (ed === 'birthday' ? ', candles included' : ', divorce included') : ''}. You are ${ordinal(place)} ${round < LAST ? 'so far' : N === 2 ? 'over both' : `over all ${MANY[N]!.toLowerCase()}`}.` } }); }
      await g.wait(0.7);
      for (const b of [...lines.children]) b.removeFromParent(); bar.dispose();

      // ---- the worst of them. Only between cuts that are nearly equally bad does it count who has been dinner already
      // real people first: nobody in the room will cheer for a house contestant
      const real = cutters.filter(q => !g.extra(q.p)), field = real.length ? real : cutters, best = field.filter(q => q.err < field[0]!.err + 0.05).sort((a, b) => a.p.spot - b.p.spot)[0]!;
      const pool = field.some(q => q !== best && q.err >= FAIR) ? field : cutters, far = pool[pool.length - 1]!.err;
      const bads = pool.filter(q => q !== best && q.err >= FAIR && q.err >= far * 0.9), key = (q: Guest) => q.eaten * 100 + q.p.spot, m = Math.min(...bads.map(key)), shame = bads.filter(q => key(q) === m).sort((a, b) => b.err - a.err)[0];
      const brief = g.length < 0 && round < LAST && !!shame;
      if (shame) { await reveal(shame, false); if (!brief) { const again = serve(); again.scale.setScalar(0.01); g.play('pop'); g.during((_, t) => { again.scale.setScalar(clamp(t * 5, 0.01, 1)); return t > 0.3; }); } }
      if (!brief) await reveal(best, true);
      // no time to watch the best cut as well: they take a bow where they stand
      else { g.hud.prompt(`${best.p.name}: ${best.err.toFixed(1)} out`, 'Best cut of this cake', true); g.play('chime'); g.play('cheer', { vol: 0.6 }); best.u.mood = 'cheer'; best.u.punch(-0.3); w.bits.burst('petal', best.x, best.y + 3 * sc, best.z, 22, { colours: ['#e5342b', '#f56fae', '#ffc61a'], speed: 3, up: 1, floor: 0.02 }); if (best.err < mild) g.bonus(best.p, 80, 'Spot on!'); }

      // ---- seconds: the dogs have some left over, and they know who to thank
      w.look(wide, 0.5); phase = 'judge';
      const guilty = gs.filter(q => q !== shame && q !== best && q.err >= PIE).sort((a, b) => b.err - a.err).slice(0, 12);
      // a small crowd all get their number, a big one only the culprits, by name. The rest have it on their phones
      for (const q of n > 8 ? guilty.slice(0, 5) : gs) { const e = !q.cut ? 'No cut!' : q.err >= LOST ? 'Missed!' : q.err.toFixed(1) + ' out'; w.tag(q.u, n > 8 ? `${q.p.name}: ${e}` : e, { c: q.p.c, secs: 2.1, size: n > 8 ? 0.95 : 1.1 }); }
      guilty.forEach((q, i) => g.later(0.25 + i * 0.09, () => { const d = q.hx < 0 ? big : small, a = mouth(d); d.shut.punch(0.12); lob(a, 1.9, '#fffaf0', 0.55, 2.4, () => ({ x: q.x, y: q.y + 1.2 * sc, z: q.z + 0.3 }), () => { splat(q.x, q.y + 1.3 * sc, q.z); w.bits.burst('dot', q.x, q.y + 1.4 * sc, q.z + 0.4, 6, { colours: ['#fffaf0'], speed: 4, size: 0.3, floor: 0.03 }); q.cream = Math.min(5, q.cream + 1); q.u.punch(-0.5); g.play('splat', { pan: q.x / 12, vol: 0.6 }); g.moment(q.p, 1); toss(q, Math.sign(q.hx) * g.rng.range(1, 3), g.rng.range(3, 5.5)); g.fx(q.p, { f: '#fffaf0', m: 'SPLAT!', sub: 'Pie for you', v: [80, 30, 40], s: 'thud', ms: 900 }); }); }));
      await g.wait(round === LAST ? g.span(0.6, 0.9, 0.9) : (brief ? 0.8 : 0.6) + guilty.length * 0.03); phase = 'over';
    }

    // ---- the verdict. The dog that used to be small can smell who was fairest
    ungulp();
    const order2 = g.rank(p => -of.get(p)!.total, g.players, 0.05), row = [...gs].filter(q => !g.extra(q.p)).sort((a, b) => a.total - b.total), win = row[0]!, tops = new Set([...order2[0]!, win.p]);
    if (win.total < LOST * N) {
      finals = true; phase = 'judge'; star = null; const cast = finalists = g.rng.shuffle(row.slice(0, 3).filter(q => q.total < LOST * N)), gap = 3.3, s1 = 1.6;
      g.hud.prompt('Who was the fairest?', undefined, true); void g.say('cake.final').catch(() => {}); small.goal = 4.7; w.look({ x: 0, y: 4.6, z: 17.4, lx: 0, ly: 2.55, lz: 0, fov: 30 }, 0.7);
      for (const q of gs) if (!cast.includes(q)) { if (Math.abs(q.hx) < 5.4) q.hx = Math.sign(q.hx) * (5.4 + (Math.abs(q.hx) - 3.5) * 0.5); }
      cast.forEach((q, i) => { q.state = 'show'; q.spin = 0; const x0 = q.x, y0 = q.y, z0 = q.z, a0 = q.u.scale, x1 = (i - (cast.length - 1) / 2) * gap; w.untag(q.u); w.tag(q.u, q.p.name, { c: q.p.c, size: 1.25 }); g.fx(q.p, { m: 'Finalist!', sub: 'Do not look at the dog', v: [60, 40, 60], ms: 1300 }); g.play('jump', { delay: i * 0.08, vol: 0.6 }); g.during((_, t) => { const k = clamp(t / 0.55); q.x = lerp(x0, x1, k); q.y = lerp(y0, 0, k) + Math.sin(k * Math.PI) * 1.6; q.z = lerp(z0, 3.5, k); q.u.scale = lerp(a0, s1, k); q.u.mood = k < 1 ? 'air' : 'brace'; if (k >= 1) { q.u.punch(-0.25); q.u.face = 1; return true; } }); });
      const d = small; d.busy = true; d.mouth = false; d.mood = 'idle'; g.sound.dip(0.12, 0.3); g.play('roll', { vol: 0.8 });
      const over = async (x: number, secs: number, high = 4.2) => { const x0 = d.x, y0 = d.y, z0 = d.z; await g.loop((_, t) => { const k = clamp(t / secs), e = k * k * (3 - 2 * k); d.x = lerp(x0, x, e); d.z = lerp(z0, 1.9, e); d.y = lerp(y0, high - mouthY(d), e); return k >= 1; }); };
      await over(cast[cast.length - 1]!.x > 0 ? 4 : 3, 0.55);
      for (const q of [...cast].reverse()) { await over(q.x, 0.24, 3.5); for (let i = 0; i < 2; i++) { d.shut.punch(-0.14); g.play('deflate', { rate: 2.3 + i * 0.3, vol: 0.45 }); q.u.jolt(i ? 0.16 : -0.16); await g.wait(0.15); } }
      if (cast.length > 1 && g.length >= 0) for (const x of [0.8, -0.6]) await over(x * gap, 0.2);
      await over(win.x, 0.3, 4.4);
      // nobody breathes
      phase = 'over'; g.sound.dip(0, 0.05); d.mouth = true; g.play('creak', { rate: 0.7, vol: 0.5 }); g.hud.prompt(null); await g.wait(0.75);
      const y0 = d.y, z0 = d.z; await g.loop((_, t) => { const k = clamp(t / 0.12); d.y = lerp(y0, win.y + 1.2 - mouthY(d), k); d.z = lerp(z0, win.z + 0.4, k); return k >= 1; });
      win.state = 'in'; w.untag(win.u); d.mouth = false; d.shut.punch(-0.5); g.play('munch'); g.play('crack', { vol: 0.6 }); g.play('gasp'); w.shake(0.5); w.hitstop(0.1); w.bits.burst('star', win.x, 1.6, win.z + 0.8, 14, { speed: 6 }); for (const q of cast) if (q !== win) { q.u.scale = sc; q.u.mood = 'flail'; toss(q, Math.sign(q.x - win.x || 1) * g.rng.range(3, 5), 6); }
      await g.wait(0.55);
      // up through the top of the head, where the view is better
      crowned = true; phase = 'judge'; d.busy = false; d.lift = 0; d.mood = 'dance'; big.mood = 'sad'; star = win; const x2 = d.hx * 0.72; d.hx = x2; d.hz = 0; g.sound.dip(1, 0.2); w.look({ x: x2 - 1.5, y: 7.2, z: 16.6, lx: x2 - 1, ly: 6.9, lz: 0, fov: 34 }, 0.45);
      const t0 = g.now, head = () => d.y + (0.53 + d.shut.h * 0.88) * d.size; win.state = 'show'; win.spin = 0; g.during(() => { const t = g.now - t0; win.x = d.x; win.z = d.z + 0.14; win.y = head() + Math.max(0, Math.sin(clamp(t / 0.6) * Math.PI)) * 2.6; win.spin = clamp(t / 0.6) * 6.2832; win.u.scale = 1.45; win.u.mood = 'cheer'; if (t > 0.6) win.spin = 0; }); g.play('pop', { rate: 0.6 }); g.play('horn', { rate: 0.8, vol: 0.5 }); await g.wait(0.6);
      d.shut.punch(-0.25); w.tag(win.u, win.p.name, { c: win.p.c, size: 1.5 }); g.fx(win.p, { m: 'FAIREST!', sub: 'You live on the dog now', f: '#ffc61a', v: [80, 40, 80, 40, 200], s: 'win', ms: 1800 }); g.hud.prompt(`Only ${win.total.toFixed(1)} out`, N === 2 ? 'Both cakes together' : `All ${MANY[N]!.toLowerCase()} cakes together`, true); g.hit(win.u, 3, win.p.c); w.bits.confetti(d.hx, 9, 1, 12, 130); g.play('win'); g.play('cheer'); for (const q of gs) if (q !== win && q.state === 'home') toss(q, 0, g.rng.range(3, 5));
      await g.wait(g.span(1.5, 1.8, 1.8));
    } else await g.wait(0.6);
    // the largest total is the worst, just as the phones have been saying. Somebody who never cut at all was in the kitchen
    const flops = row.filter(q => !tops.has(q.p) && q.low).sort((a, b) => b.total - a.total || b.low!.err - a.low!.err), flop = flops[0], marks = new Map(row.filter(q => q.total < LOST * N).map(q => [q.p, q.total * (3 / N)] as const)), times = ['', 'once', 'twice', 'three times', 'four times', 'five times'], left = flop ? idle.get(flop) ?? 0 : 0;
    g.finish({ order: order2, best: win.total < LOST * N ? `${MANY[N]} cakes, only ${win.total.toFixed(1)} out` : 'Nobody touched a single cake', marks: marks.size ? { of: marks, less: true, say: v => (N === 3 ? `${v.toFixed(1)} percent out` : `${(v / 3).toFixed(1)} percent out per cake`) } : undefined, worst: flop ? { p: flop.p, why: flop.eaten > 1 ? `Eaten ${times[flop.eaten]} by hungry dogs` : left && flop.low!.err < LOST ? `Left ${MANY[left]!.toLowerCase()} whole ${left === 1 ? 'cake' : 'cakes'} uncut` : flop.low!.why + (flop.eaten && flop.low!.err >= LOST ? ' and got eaten' : '') } : undefined });
  },
};
export default cake;
