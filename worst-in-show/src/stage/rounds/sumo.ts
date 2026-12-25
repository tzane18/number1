import * as THREE from 'three';
import { clamp, damp, lerp, plural, smooth } from '../../shared/rng';
import type { SlingPad } from '../../shared/proto';
import type { Game, Round } from '../game';
import { isHouse, type Player } from '../players';
import { makeCutout, type Cutout } from '../world/cutout';
import { cutShape, paint } from '../world/kit';
import type { Puppet } from '../world/puppet';
import { Cheese, CHEESES, SPECIAL, type Bite, type Spot } from './_sumo-cheese';
import { Custard } from './_sumo-custard';
import { Mouse } from './_sumo-mouse';
import { coated, kitchen, Middle, THINGS, type Thing } from './_sumo-set';

/**
 * Slingshot Sumo. Everybody aims in secret on their own phone, all the arrows appear at once,
 * everybody launches at once. Fall in the custard and you fight on from there with cabbages.
 * A mouse eats the arena, and anybody who is standing on that bit.
 * Return visits: Swiss (real holes), Fondue (the edge melts away all round), Blue (sticky mould).
 */
type Cause = 'self' | 'shove' | 'bounce' | 'jelly' | 'cabbage' | 'mouse' | 'hole' | 'melt';
interface Fighter {
  p: Player; u: Puppet; x: number; z: number; y: number; vx: number; vz: number; vy: number; r: number; m: number;
  /** 0 while on the cheese, otherwise the order in which they left it */ out: number;
  /** inside the mouse, or inside the cheese */ eaten: boolean; /** the hole they are falling down */ down: Spot | null; /** shoes in the mould */ stuck: boolean; /** in the custard */ wet: boolean; coat: Cutout; clean: Cutout;
  by: Player | null; cause: Cause; kos: number; wins: number; score: number; angle: number; aim: { a: number; p: number };
  /** their worst exit so far, for the prize */ shame: { v: number; why: string }; /** what they are acting out, whatever the physics thinks */ pose: Puppet['mood'] | null; /** how bad the latest one was */ how: number;
}
interface Veg { by: Fighter; o: THREE.Object3D; x: number; z: number; y: number; vx: number; vz: number; vy: number; r: number; m: number; live: number }

/** legs are tucked away in the custard, so that nobody sees them through the front of the dish */
const LEG = 0.62, STUMP = 0.1;
const TOP = 2.4, LEVEL = 0.62, CUSTARD = ['#ffdf6b', '#ffe99a', '#f7c93e'];
/** what this evening has already seen, so that the next visit gets the rest */
const seen = (g: Game) => g.memo('sumo.seen', () => ({ l: [] as string[] }));
const drawer = <T extends string>(g: Game, all: readonly T[], tag: string): T => { const m = seen(g); let l = all.filter(x => !m.l.includes(tag + x)); if (!l.length) { m.l = m.l.filter(y => !all.some(x => y === tag + x)); l = [...all]; } const x = g.rng.pick(l); m.l.push(tag + x); return x; };
const GAGS = ['feast', 'kiss', 'rug', 'pelt'] as const;
const isF = (b: Fighter | Veg): b is Fighter => 'p' in b;

function cabbage(size: number): THREE.Object3D { const g = new THREE.Group(); const c = new THREE.Mesh(new THREE.IcosahedronGeometry(0.42, 1), paint('#6fae4b')); c.castShadow = true; g.add(c); for (let i = 0; i < 5; i++) { const l = new THREE.Mesh(new THREE.SphereGeometry(0.44, 8, 6, 0, 2, 0.4, 1.4), paint(i % 2 ? '#8cc765' : '#5d9a3f')); l.rotation.set(i, i * 1.7, i * 0.6); l.castShadow = true; g.add(l); } g.scale.setScalar(size); return g; }

/** everything that set() builds and play() needs */
interface Stage { R: number; D: number; sc: number; custard: Custard; cheese: Cheese; middle: Middle; thing: Thing; mouse: Mouse; judges: Puppet[]; arrows: THREE.Group }
let S: Stage;
/** the camera, closer when `k` is smaller */
const frame = (k: number) => { const d = (3.4 + S.D * 2.03) * k * (0.99 + S.sc * 0.06); return { x: 0, y: 2 + d * 0.54, z: d * 0.92, lx: 0, ly: 1.75 + Math.max(0, S.sc - 1.28) * 2.2, lz: lerp(1.2, 0.5, k), fov: 31 }; };
/** a new cheese for this edition, with its holes or its mould somewhere else every time */
const wheel = (g: Game, R: number, sc: number, no: number, mid: number): Cheese => {
  const e = g.edition, spots: Spot[] = [], want = e === 'swiss' ? clamp(Math.round(R * 0.95 - 1.6), 3, 6) + g.tough(-1, 0, 0) : e === 'blue' ? clamp(Math.round(R * 0.8), 4, 7) : 0, r = () => (e === 'swiss' ? g.rng.range(0.86, 1.08) * sc * g.tough(0.85, 1, 1.12) : g.rng.range(1.1, 1.5) * Math.sqrt(sc) * (R / 6.2));
  for (let i = 0; i < 300 && spots.length < want; i++) { const q = r(), a = g.rng.range(0, 6.283), d = g.rng.range(mid + q + 0.35, R - q - 0.7); if (d < mid + q + 0.3) continue; const x = Math.cos(a) * d, z = Math.sin(a) * d; if (spots.every(h => Math.hypot(h.x - x, h.z - z) > h.r + q + (e === 'swiss' ? 1.25 * sc : 0.5))) spots.push({ x, z, r: q }); }
  return new Cheese(R, TOP, SPECIAL[e] ?? CHEESES[no % CHEESES.length]!, e === 'swiss' ? { holes: spots } : { mould: spots });
};

const sumo: Round = {
  id: 'sumo', name: 'Slingshot Sumo', how: 'Pull back, let go, stay on the cheese.', mood: 'chaos', thumb: 'sling', min: 2, max: 40, secs: 65, music: 'march', light: 'day',
  editions: [
    { id: 'swiss', name: 'Swiss Cheese Sumo', note: 'The holes are real. Mind your step!' },
    { id: 'fondue', name: 'Fondue Sumo', note: 'The edge melts. Get to the middle!' },
    { id: 'blue', name: 'Blue Cheese Sumo', note: 'The blue patches are horribly sticky!' },
  ],
  lines: {
    'sumo.title': [{ w: 'R', t: 'Slingshot Sumo. The rules are simple. The cheese is not.' }, { w: 'R', t: 'Sumo wrestling. On cheese. As the ancients intended.' }, { w: 'D', t: 'Somebody packed a towel. Smart.' }, { w: 'R', t: 'Breakfast has been cancelled. For sport.' }],
    'sumo.one': [{ w: 'R', t: '{p} has left the cheese.' }, { w: 'R', t: 'Goodbye, {p}.' }, { w: 'D', t: 'That is a very sticky exit.' }, { w: 'R', t: '{p} will be tasting that for weeks.' }, { w: 'D', t: 'Hold your breath, sweetie!' }],
    'sumo.many': [{ w: 'R', t: 'Good heavens. That is half the field.' }, { w: 'R', t: 'It is raining contestants.' }, { w: 'D', t: 'Is there a lifeguard for custard?' }, { w: 'D', t: 'I am going to need a bigger spoon.' }],
    'sumo.self': [{ w: 'R', t: '{p} left without any help at all.' }, { w: 'R', t: 'Nobody touched {p}. Nobody.' }, { w: 'D', t: 'Bold. Wrong, but bold.' }],
    'sumo.mouse': [{ w: 'D', t: 'Reginald, that is not a contestant.' }, { w: 'R', t: 'Remain calm. It is only here for the cheese.' }, { w: 'R', t: 'The caretaker assured me there were no mice.' }],
    'sumo.cabbage': [{ w: 'D', t: 'Splash! If you fell in, throw cabbages at the others!' }],
    'sumo.eaten': [{ w: 'R', t: 'Returned to sender: {p}.' }, { w: 'D', t: 'It spat them out! That is almost ruder!' }, { w: 'R', t: 'Too salty, apparently.' }, { w: 'D', t: 'They have seen the inside of a mouse!' }],
    'sumo.hole': [{ w: 'R', t: 'The cheese has declined {p}.' }, { w: 'D', t: 'There is a slide in there?' }, { w: 'R', t: 'In one hole, out of another.' }],
    'sumo.melt': [{ w: 'R', t: 'Kindly do not dip the contestants.' }, { w: 'D', t: 'Oh, that smells amazing.' }],
    'sumo.two': [{ w: 'R', t: 'A duel. On dairy.' }, { w: 'D', t: 'Somebody is going to smell of custard at breakfast.' }, { w: 'R', t: 'Silence for the cheese, please.' }],
    'sumo.fresh': [{ w: 'R', t: 'Bring out another cheese.' }, { w: 'R', t: 'We have plenty of cheese. We planned for this.' }, { w: 'D', t: 'There is more? There is more!' }],
    'sumo.feast': [{ w: 'R', t: 'We shall be needing a new champion.' }, { w: 'D', t: 'Well. They did win.' }, { w: 'R', t: 'A short reign, but a good one.' }, { w: 'D', t: 'Congratulations! Oh. Oh no.' }],
  },

  set(g) {
    const n = g.players.length, R = 3 + Math.sqrt(n) * 0.85, D = R + 2.5, w = g.world, sc = clamp(1.9 - 0.25 * Math.log(n), 1.2, 1.64), thing = drawer(g, ['jelly', 'cow', 'toaster'] as const, 'thing ');
    const { judges } = kitchen(g, D, g.edition), middle = new Middle(g, thing, R, TOP);
    const custard = new Custard(w, D, LEVEL), cheese = wheel(g, R, sc, 0, middle.r), arrows = new THREE.Group();
    w.add(cheese.group, 0, TOP, 0); w.set.add(arrows);
    S = { R, D, sc, custard, cheese, middle, thing, mouse: new Mouse(g, R * 1.02), judges, arrows };
    w.look(frame(1), 0); w.spread(R + 7);
  },

  async play(g) {
    const w = g.world, n = g.players.length, { R, D, sc, custard, mouse, arrows, judges } = S, veg: Veg[] = [], began = g.now, best3 = n <= 5;
    let outs = 0, round = 0, stop = 0, zones: Bite[] = [], urgent = 0, live = true, duel = false, met = false, boomed = 0, phase = 0, ended = false, told = false, savour: Fighter | null = null;
    const melts = g.edition === 'fondue', real = (f: Fighter) => !g.extra(f.p), who = (l: Fighter[]) => l.find(real) ?? l[0]!;
    const fs: Fighter[] = g.players.map((p, i) => {
      const u = w.puppet(p); u.scale = sc;
      return { p, u, x: 0, z: 0, y: TOP, vx: 0, vz: 0, vy: 0, r: 0.6 * sc, m: p.body.heft ** 1.6, out: 0, eaten: false, down: null, stuck: false, pose: null, wet: false, clean: u.cut, coat: makeCutout(coated(p.look ?? p.d ?? { s: [], e: [] }, i), 256), by: null, cause: 'self', kos: 0, wins: 0, score: 0, angle: 0, aim: { a: 0, p: 0 }, shame: { v: 0, why: '' }, how: 0 };
    });
    const on = () => fs.filter(f => !f.out), of = (p: Player | null) => fs.find(f => f.p === p);

    /** Nobody may stand behind anybody: shuffle people sideways until everyone can be seen. */
    const spread = (list: Fighter[]) => {
      const q = list.map(f => ({ x: f.x, z: f.z, x0: f.x, z0: f.z })), wide = 1.45 * sc, many = list.length, deep = (many > 20 ? 1.35 : many > 12 ? 1.8 : 2.4) * sc;
      const roomy = (x: number, z: number) => S.cheese.rim(x, z);
      for (let k = 0; k < (q.length > 12 ? 260 : 90); k++) {
        const part = (a: { x: number; z: number }, b: { x: number; z: number } | null, bx: number, bz: number, wd: number, dp: number) => { const dx = bx - a.x || 0.01, dz = bz - a.z, ox = wd - Math.abs(dx), oz = dp - Math.abs(dz); if (ox <= 0 || oz <= 0) return; const s = b ? 0.25 : 0.5; if (ox < oz * 1.4) { a.x -= Math.sign(dx) * ox * s; if (b) b.x += Math.sign(dx) * ox * s; } else { const d = Math.sign(dz) || 1; a.z -= d * oz * s; if (b) b.z += d * oz * s; } };
        for (let i = 0; i < q.length; i++) { for (let j = i + 1; j < q.length; j++) part(q[i]!, q[j]!, q[j]!.x, q[j]!.z, wide, deep); const a = q[i]!; if (a.z < 0.2) part(a, null, 0, 0, S.middle.r + 0.55 * sc, 2.2 * sc); }
        for (const a of q) { const d = Math.hypot(a.x, a.z) || 1, need = Math.min(0.75 * sc, Math.max(0.1, roomy(a.x0, a.z0))), over = need - roomy(a.x, a.z); if (over > 0) { a.x -= (a.x / d) * over * 0.7; a.z -= (a.z / d) * over * 0.7; } for (const h of S.cheese.holes) { const dx = a.x - h.x, dz = a.z - h.z, e = Math.hypot(dx, dz) || 0.1, w0 = h.r + 0.5 * sc; if (e < w0) { a.x = h.x + (dx / e) * w0; a.z = h.z + (dz / e) * w0; } } const mid = S.middle.r + 0.65 * sc, e = Math.hypot(a.x, a.z) || 1; if (e < mid) { a.x *= mid / e; a.z *= mid / e; } }
      }
      return q;
    };
    /** everybody walks to a spot of their own */
    const shuffle = async () => {
      const a = on(), mean = (k: 'x' | 'z') => a.reduce((s, f) => s + f[k], 0) / Math.max(1, a.length), sx = -mean('x') * 0.5, sz = clamp(R * 0.14 - mean('z'), 0, R * 0.42);
      // drift back towards the front of the cheese, where the light is better
      const at = a.map(f => { let x = f.x + sx, z = f.z + sz; const d = Math.hypot(x, z) || 1, e = S.cheese.edge(Math.atan2(z, x)) - 0.75 * sc; if (d > e) { x *= e / d; z *= e / d; } return S.cheese.room(x, z) > 0.5 ? { ...f, x, z } : f; }), to = spread(at), from = a.map(f => ({ x: f.x, z: f.z })); if (!to.some((q, i) => Math.hypot(q.x - a[i]!.x, q.z - a[i]!.z) > 0.12)) return;
      for (const f of a) f.vx = f.vz = 0;
      await g.loop((_, t) => { const k = smooth(t / 0.6); a.forEach((f, i) => { if (f.out) return; const nx = lerp(from[i]!.x, to[i]!.x, k), nz = lerp(from[i]!.z, to[i]!.z, k); f.u.vx = (nx - f.x) * 30; f.x = nx; f.z = nz; }); return k >= 1; });
    };
    const deal = () => { fs.forEach((f, i) => { const inner = n > 14 && i % 3 === 0, a = (i / n) * Math.PI * 2 + Math.PI / 2 + round * 0.7, q = R * (inner ? 0.44 : n > 14 ? 0.8 : 0.74); f.x = Math.cos(a) * q; f.z = Math.sin(a) * q; }); const to = spread(fs); return to.map(q => ({ x: q.x, z: q.z })); };
    const face = (f: Fighter) => { f.u.face = f.x > 0 ? -1 : 1; };
    /** How well shoes hold on cheese, above all on the way out. Whoever gets a helping hand holds better there, and may stand a little further over the edge */
    const grip = (f: Fighter) => (f.x * f.vx + f.z * f.vz > 0 ? g.tough(2.6, 1, 0.8) * g.kind(f.p, 1, 1.4) : g.tough(1.7, 1, 0.8)), toes = (f: Fighter) => -g.kind(f.p, 0.12, 0.3);
    deal().forEach((q, i) => { const f = fs[i]!; f.x = q.x; f.z = q.z; f.y = TOP + 4 + g.rng.range(0, 5); f.vy = -4; f.u.place(q.x, f.y, q.z); face(f); });
    /** a label with news on it is left alone until it has been read, and only then the name comes back */
    const news = new Map<Fighter, number>(), plain = (f: Fighter, my: number) => { if (my !== phase || f.eaten) return; const wait = (news.get(f) ?? 0) - g.now; if (wait > 0.05) g.later(wait, () => plain(f, my)); else w.tag(f.u, f.p.name, { c: f.p.c, size: f.out ? 0.8 : 1 }); };
    /** Up to twelve names stay up. A bigger crowd takes turns, so that every name is big enough to read and none covers another. */
    const names = () => {
      const a = on(), my = ++phase, few = n <= 12 || a.length <= 12; for (const f of fs) if (n <= 12) plain(f, my); else if (!f.out && few) w.tag(f.u, f.p.name, { c: f.p.c, size: 0.95 });
      if (n <= 12) return; const rest = (few ? fs.filter(f => f.out) : [...a, ...fs.filter(f => f.out)]).sort((p, q) => p.x - q.x), waves = clamp(Math.ceil(rest.length / 8), 1, 4), show = (k: number) => { if (my !== phase) return; rest.forEach((f, i) => { if (i % waves === k % waves && !f.eaten) w.tag(f.u, f.p.name, { c: f.p.c, secs: 2.1, size: 0.9 }); }); if (k < 7) g.later(2.15, () => show(k + 1)); }; show(0);
    };
    names();

    let inBout = false;
    const shame = (f: Fighter, v: number, why: string) => { if (v > f.shame.v) f.shame = { v, why }; };
    /** somebody has just stopped being on the cheese */
    const leave = (f: Fighter) => {
      f.out = ++outs; f.wet = false; const by = f.cause === 'shove' || f.cause === 'cabbage' || f.cause === 'bounce' ? of(f.by) : undefined, earned = by && by !== f && f.cause !== 'bounce' && !ended; if (earned) by.kos++;
      const early = outs === 1 ? 0.5 : 0, luck = g.rng.range(0, 1.6), W = {
        self: [3.9, g.rng.pick(['Left the cheese without being touched', 'Aimed carefully. At the custard.', 'Resigned from the cheese at high speed'])],
        jelly: [3.9, g.rng.pick(THINGS[S.middle.kind].why)],
        bounce: [3.3, `Charged at ${by?.p.name ?? 'a relative'}. Bounced off.`],
        hole: [4, g.rng.pick(['Posted through a hole in the cheese', 'Went in one hole, came out another', 'Looked everywhere except down'])],
        melt: [3.4, g.rng.pick(['Melted into the custard, very slowly', 'Dipped. Like bread.', 'Slid off the edge with great dignity'])],
        cabbage: [3.6, by && by !== f ? `Defeated by a cabbage from ${by.p.name}` : 'Defeated by a cabbage'],
        mouse: [4.1, g.rng.pick(['Eaten by a mouse. Returned.', 'Swallowed whole, then sent back', 'Too salty for a mouse'])],
        shove: [outs === 1 ? 3 : 1, outs === 1 ? 'First into the custard, face first' : `Knocked into custard by ${by?.p.name ?? 'a relative'}`],
      } as const, base = W[f.cause], why = base[1], v = base[0] + luck;
      f.how = v + early; if (!ended) shame(f, f.how, why); if (f.cause !== 'mouse' && !f.down) g.moment(f.p, f.how);
      if (on().length === 1 && inBout && f.cause !== 'mouse') savour = f;
      g.fx(f.p, { m: f.cause === 'mouse' ? 'CHOMP!' : 'SPLOSH!', sub: f.cause === 'mouse' ? 'You are inside a mouse' : f.down && !by ? 'You are inside the cheese' : f.cause === 'bounce' && by ? 'You bounced off ' + by.p.name : by ? by.p.name + ' did that' : f.cause === 'jelly' ? THINGS[S.middle.kind].did : f.cause === 'melt' ? 'The edge melted' : 'All your own work', v: [120, 40, 60], s: f.cause === 'mouse' ? 'munch' : 'hurt', ms: 1700 });
      if (earned) g.fx(by.p, { m: 'GOT ONE!', sub: f.p.name + ' is in the custard', s: 'coin', v: [40], ms: 1300 });
    };

    /** out of the side of the cheese, at the front, where everybody can enjoy it */
    const cork = (f: Fighter) => {
      if (!f.down) return; const a = g.rng.range(0.75, Math.PI - 0.75), e = S.cheese.edge(a), q = (e + D) / 2 + 0.35, T = 0.72, u = f.u; f.down = null; f.eaten = false; f.x = Math.cos(a) * (e + 0.35); f.z = Math.sin(a) * (e + 0.35); f.y = TOP - 1.5; f.vx = (Math.cos(a) * q - f.x) / T; f.vz = (Math.sin(a) * q - f.z) / T; f.vy = 7.4; u.place(f.x, f.y, f.z); u.visible = true; u.punch(0.6);
      g.play('pop', { rate: 0.55, vol: 1 }); g.play('whistle', { vol: 0.35, rate: 1.4 }); w.bits.burst('paper', f.x, f.y + 0.9, f.z + 0.2, 12, { colours: [S.cheese.sort.inside, S.cheese.sort.side], speed: 5, up: 4 }); w.shake(0.2); if (!savour) g.moment(f.p, f.how);
    };
    /** the one splash everybody has been waiting for */
    const climax = (f: Fighter) => {
      savour = null; w.slow = 1; g.sound.dip(1, 0.25); const last = on()[0]; g.hit({ x: f.x, y: LEVEL, z: f.z, tall: 2 }, !best3 || (last?.wins ?? 0) > 0 || round > 1 ? 3 : 2, f.p.c); if (last) last.pose = 'cheer'; custard.splash(f.x, f.z, 2.4, 1.7); w.bits.burst('drop', f.x, LEVEL + 0.6, f.z, 40, { colours: CUSTARD, speed: 9, up: 13, size: 0.42 }); g.play('crash', { vol: 0.7 }); g.play('cymbal', { vol: 0.8 }); g.play('cheer'); for (const q of fs) if (q !== f && q.out) q.u.punch(0.5);
    };

    // ---- physics, running all the time
    const fell: Fighter[] = [];
    const step = (dt: number) => {
      const cheese = S.cheese, mid = S.middle, bodies: (Fighter | Veg)[] = [...fs.filter(f => !f.eaten && !f.out), ...veg]; // nobody who is already on the way down may take somebody else along
      if (live) for (let i = 0; i < bodies.length; i++) for (let j = i + 1; j < bodies.length; j++) {
        const a = bodies[i]!, b = bodies[j]!, dx = b.x - a.x, dz = b.z - a.z, d = Math.hypot(dx, dz) || 1e-4, min = a.r + b.r; if (d >= min || Math.abs(a.y - b.y) > 1.2 * sc) continue;
        const nx = dx / d, nz = dz / d, push = (min - d) / (a.m + b.m); a.x -= nx * push * b.m; a.z -= nz * push * b.m; b.x += nx * push * a.m; b.z += nz * push * a.m;
        const rel = (a.vx - b.vx) * nx + (a.vz - b.vz) * nz; if (rel <= 0) continue;
        const va = a.vx * nx + a.vz * nz, vb = -(b.vx * nx + b.vz * nz), imp = (1.68 * rel) / (1 / a.m + 1 / b.m); a.vx -= (imp / a.m) * nx; a.vz -= (imp / a.m) * nz; b.vx += (imp / b.m) * nx; b.vz += (imp / b.m) * nz;
        // whoever was doing the running gets the credit. The one who ran into somebody and fell back did that to themselves
        if (rel > 1) for (const [q, o, mine, theirs] of [[a, b, va, vb], [b, a, vb, va]] as const) if (isF(q)) { if (theirs > mine * 0.55) { q.by = isF(o) ? o.p : o.by.p; q.cause = isF(o) ? 'shove' : 'cabbage'; } else if (q.cause === 'self' && isF(o)) { q.by = o.p; q.cause = 'bounce'; } }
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
        const kick = into + Math.max(into * 0.45, 3) * g.tough(0.4, 1, 1.35); b.vx += nx * kick; b.vz += nz * kick; mid.hit(-nx, into); { const T = THINGS[mid.kind]; g.play(T.snd, { vol: 0.8, rate: T.rate, pan: b.x / 12 }); if (mid.kind === 'toaster') g.play('boing', { vol: 0.6 }); } w.bits.burst('star', b.x, TOP + 0.8, b.z, 5, { colours: ['#ff7dbb', '#ffffff'], speed: 4 });
        if (isF(b)) { b.vy = 4 + into * 0.32; b.y = Math.max(b.y, TOP + 0.02); b.u.punch(0.4); if (into > 3) { b.cause = 'jelly'; b.by = null; } }
      }
      for (const f of fs) {
        const u = f.u; if (f.eaten) { if (!u.visible && live && !f.down) { u.x = mouse.mx; u.y = mouse.my - 0.8; u.z = mouse.mz + 0.4; } continue; }
        if (!f.out) {
          const s = Math.hypot(f.vx, f.vz), air = f.y > TOP + 0.01 || f.vy > 0, room = cheese.room(f.x, f.z), glue = !air && cheese.sticky(f.x, f.z);
          if (glue !== f.stuck) { f.stuck = glue; if (glue && s > 2.5) { g.play('stretch', { vol: 0.6, pan: f.x / 12 }); u.jolt(clamp(f.vx * 0.12, -0.6, 0.6)); w.bits.burst('puff', f.x, TOP + 0.2, f.z, 9, { colours: ['#4a86d8', '#a9d2f2', '#27549c'], speed: 3 }); } }
          if (!air) { const k = Math.max(0, s - ((glue ? (n > 14 ? 8 : 15) : 4.4) * f.p.body.grip + s * (glue ? (n > 14 ? 2 : 3.4) : 0.8)) * (glue ? 1 : grip(f)) * dt) / (s || 1); f.vx *= k; f.vz *= k; }
          f.x += f.vx * dt; f.z += f.vz * dt;
          if (air) { f.vy -= 25 * dt; f.y += f.vy * dt; u.spin -= f.vx * dt * 0.75; if (f.y <= TOP && room > toes(f) && f.vy <= 0) { f.y = TOP; f.vy = 0; u.punch(-0.36); w.bits.burst('puff', f.x, TOP + 0.1, f.z, 3, { speed: 2 }); g.play('land', { vol: n > 12 ? 0.18 : 0.35, pan: f.x / 12 }); } }
          if (room < toes(f) && live && f.y < TOP + 0.6) { f.down = cheese.rim(f.x, f.z) > 0 ? cheese.hole(f.x, f.z) ?? null : null; if (f.down && f.cause === 'self') f.cause = 'hole'; leave(f); f.vy = f.down ? 2.2 : Math.max(f.vy, 3.4); fell.push(f); u.mood = 'flail'; g.play('whoosh', { pan: f.x / 12 }); if (n > 12) w.tag(u, f.p.name, { c: f.p.c, secs: 2.4, size: 0.85 }); }
          else if (!air) { f.y = TOP; u.mood = f.pose ?? (s > 1.3 ? 'run' : room < 0.5 * sc ? 'flail' : f.p.done && f.p.pad?.k === 'sling' ? 'brace' : zones.some(z => cheese.inBite(z, f.x, f.z)) ? 'dizzy' : 'idle'); if (s > 0.6) u.face = f.vx > 0 ? 1 : -1; u.spin = Math.atan2(Math.sin(u.spin), Math.cos(u.spin)); u.spin = damp(u.spin, 0, 11, dt); }
          else u.mood = 'flail';
        } else if (f.down) {
          // down the hole, a short pause for thought, and out of the side like a cork
          const h = f.down; f.vy -= 24 * dt; f.y += f.vy * dt; const k = f.y < TOP ? 14 : 7; f.x = damp(f.x, h.x, k, dt); f.z = damp(f.z, h.z, k, dt); u.mood = 'flail'; u.spin = damp(u.spin, 0, 8, dt);
          if (f.y < TOP - 2.6 * sc) { f.eaten = true; u.visible = false; g.play('deflate', { vol: 0.5, rate: 1.4, pan: f.x / 12 }); g.later(0.45, () => S.middle.hit(0, 2)); g.later(savour === f ? 0.95 : 0.7, () => cork(f)); }
        } else if (!f.wet) {
          f.vy -= 23 * dt; f.y += f.vy * dt; f.x += f.vx * dt; f.z += f.vz * dt; u.mood = 'flail'; u.spin += (f.vx > 0 ? -1 : 1) * 7.5 * dt;
          const a = Math.atan2(f.z, f.x), d = Math.hypot(f.x, f.z), lo = cheese.edge(a) + f.r, hi = D - 0.5; if (f.y < TOP && d < lo) { f.x *= lo / (d || 1); f.z *= lo / (d || 1); } if (f.y < TOP + 2 && d > hi) { f.x *= hi / d; f.z *= hi / d; f.vx *= -0.3; f.vz *= -0.3; }
          if (f.y <= LEVEL - 0.3) { f.wet = true; f.vy = 0; f.angle = Math.atan2(f.z, f.x); u.redraw(f.coat); u.legLen = STUMP; custard.splash(f.x, f.z, 1.15 * f.m, sc); w.bits.burst('drop', f.x, LEVEL + 0.4, f.z, 16, { colours: CUSTARD, speed: 5, up: 8, size: 0.34 }); g.play('splash', { pan: f.x / 12, rate: g.rng.range(0.8, 1.05) }); g.play('bubble', { delay: 0.25, vol: 0.5, pan: f.x / 12 }); w.shake(0.2); u.punch(-0.5); if (savour === f) climax(f); for (const j of judges) j.jolt(g.rng.range(-0.3, 0.3)); }
        } else {
          // wade round to the front, where everybody can see you, and tread custard
          const back = Math.sin(f.angle) < 0.16; if (back) f.angle += (Math.cos(f.angle) >= 0 ? 1 : -1) * 1.25 * dt;
          const sw = fs.filter(q => q.wet), row = sw.length > 13 && sw.indexOf(f) % 2 ? 1.95 : sw.length > 13 ? 0.95 : 0.95 + 0.65 * Math.max(0, Math.sin(f.angle)) ** 4, q = D - row * Math.min(1.15, sc), k = 1.9; f.x = damp(f.x, Math.cos(f.angle) * q, k, dt); f.z = damp(f.z, Math.sin(f.angle) * q, k, dt); f.vx = f.vz = 0; f.stuck = false;
          const sink = u.legLen * (u.mood === 'brace' ? 0.52 : 0.86) + u.h * 0.16; f.y = damp(f.y, custard.y(f.x, f.z) - sink * sc, 7, dt); u.spin = Math.atan2(Math.sin(u.spin), Math.cos(u.spin)); u.spin = damp(u.spin, Math.sin(g.now * 1.4 + f.angle * 3) * 0.13, 5, dt); u.mood = f.p.done && f.p.pad?.k === 'sling' ? 'brace' : 'float'; face(f);
        }
        u.x = f.x; u.y = f.y; u.z = f.z; u.vx = f.vx; u.vz = f.vz; u.vy = f.vy;
      }
      // the custard is crowded: keep swimmers apart
      const sw = fs.filter(f => f.wet), min = Math.min((2.3 * sc) / D, 2.75 / Math.max(1, sw.length)); for (let i = 0; i < sw.length; i++) for (let j = i + 1; j < sw.length; j++) { const a = sw[i]!, b = sw[j]!; let d = b.angle - a.angle; d = Math.atan2(Math.sin(d), Math.cos(d)); if (Math.abs(d) < min) { const m = (min - Math.abs(d)) * 2.4 * dt, s = d >= 0 ? 1 : -1; b.angle += s * m; a.angle -= s * m; } }
      for (const v of [...veg]) {
        v.live += dt; const room = cheese.room(v.x, v.z), rest = TOP + v.r; v.x += v.vx * dt; v.z += v.vz * dt;
        if (v.y > rest || room < 0) { v.vy -= 20 * dt; v.y += v.vy * dt; if (room >= 0 && v.y <= rest && v.y > TOP - 0.4) { v.y = rest; v.vy = v.vy < -4 ? -v.vy * 0.35 : 0; } } else { const k = 1 - 0.9 * dt; v.vx *= k; v.vz *= k; }
        v.o.position.set(v.x, v.y, v.z); v.o.rotation.z -= v.vx * dt * 1.8; v.o.rotation.x += v.vz * dt * 1.8;
        const wet = v.y < LEVEL; if (wet && Math.hypot(v.x, v.z) < D) { custard.splash(v.x, v.z, 0.4, 0.8); g.play('splash', { vol: 0.4 }); }
        if (wet || v.live > 6 || (v.live > 2.2 && Math.hypot(v.vx, v.vz) < 0.5)) { if (!wet) w.bits.burst('leaf', v.x, v.y, v.z, 7, { colours: ['#8cc765', '#5d9a3f'] }); v.o.removeFromParent(); veg.splice(veg.indexOf(v), 1); }
      }
    };
    let close = false;
    g.during(real => { if (savour && !savour.wet) { if (!close) { g.sound.dip(0.04, 0.12); g.play('gasp'); } close = true; w.slow = 0.34; const f = savour, u = f.eaten && f.down ? { x: 0, z: S.cheese.R * 0.6, y: 2 } : f; w.chase({ x: u.x * 0.5, y: TOP + (u.z < 0 ? 8.4 : 4.6) * sc, z: u.z + (u.z < 0 ? 10 : 10.5) * sc, lx: u.x * 0.74, ly: Math.max(1.5, u.y * 0.75) + 0.6 * sc, lz: u.z, fov: 31 }, 5); } else close = false; const dt = real * w.slow; if ((stop -= real) <= 0) { step(dt / 2); step(dt / 2); } S.middle.update(dt); mouse.update(dt); if (zones.length) S.cheese.throb(g.now, urgent); });
    // the replay shows people clean until they hit the custard
    let tape = false; w.every(() => { if (!w.replaying) return; if (!tape) { tape = true; mouse.jaw(true); S.cheese.group.visible = S.middle.group.visible = true; } for (const f of fs) { const c = f.u.y < LEVEL - 0.15 ? f.coat : f.clean; if (f.u.cut !== c) f.u.redraw(c); f.u.legLen = c === f.coat ? STUMP : LEG; } });

    g.botPlay = (p, dt, send) => {
      const f = of(p), b = p.bot!; if (!f || p.pad?.k !== 'sling') return false;
      if (b.plan !== p.padId) { b.plan = p.padId; b.t = g.rng.range(0.8, 4.2); }
      b.t -= dt; if (b.t > 0 || p.done) return true;
      const foes = on().filter(q => q !== f), inZone = !f.out && zones.some(z => S.cheese.inBite(z, f.x, f.z)), edge = 1 - S.cheese.room(f.x, f.z) / R; let tx = 0, tz = 0, pow = 0.6;
      if (inZone && g.rng.chance(0.35 + b.skill * 0.5)) { const z = zones[0]!, s = g.rng.chance(0.5) ? 1 : -1; tx = Math.cos(z.a + s * 1.9) * R * 0.6 - f.x; tz = Math.sin(z.a + s * 1.9) * R * 0.6 - f.z; pow = clamp(0.2 + Math.hypot(tx, tz) / 12, 0.25, 0.8); }
      else if (f.out || !foes.length || g.rng.chance(0.78)) { const t = foes.length ? g.rng.pick(foes) : f; tx = t.x - f.x; tz = t.z - f.z; pow = f.out ? clamp(Math.hypot(tx, tz) / (R * 1.7), 0.3, 1) : clamp(0.35 + Math.hypot(tx, tz) / 9, 0.4, 1) * (edge > 0.6 ? 0.9 : 1); }
      else { tx = -f.x; tz = -f.z; pow = 0.3 + edge * 0.3; }
      if (!f.out) pow *= g.tough(1.25, 1, 0.88); // the same way on a cheese that holds, or on one that does not
      send({ a: Math.atan2(-tz, tx) + g.rng.bell() * (1 - b.skill) * 0.7, p: clamp(pow + g.rng.bell() * 0.2 * (1.2 - b.skill), 0.15, 1), t: g.ms }); return true;
    };

    /** the mouse chooses its next mouthfuls: plenty of cheese, somebody standing on it, never the same side twice */
    let side = g.rng.chance(0.5) ? 1 : -1;
    const choose = (count: number, big: number) => {
      zones = []; const b = R * big;
      if (melts) { const least = Math.min(...Array.from({ length: 24 }, (_, i) => S.cheese.edge(i * 0.262))), z: Bite = { a: g.rng.range(0, 6), c: 0, b: 0, ring: Math.max(S.middle.r + 1.9 * sc, least * (best3 ? g.tough(0.87, 0.8, 0.74) : g.tough(0.9, 0.85, 0.8))) }; if (z.ring! < least - 0.25) { zones.push(z); S.cheese.warn(z); } return; }
      for (let k = 0; k < count; k++) {
        side = -side; let top = -1e9, pick: Bite | null = null;
        for (let i = 0; i < 18; i++) { const q = g.rng.range(-1.25, 0.5), a = side > 0 ? q : Math.PI - q, e = S.cheese.edge(a), c = Math.max(e * 0.96, b + S.middle.r * 1.15 + 0.15), z = { a, c, b }, v = e * 1.4 + on().filter(f => S.cheese.inBite(z, f.x, f.z)).length * 1.3 + g.rng.range(0, 1.6) - S.cheese.holes.filter(h => Math.abs(Math.hypot(h.x - Math.cos(a) * c, h.z - Math.sin(a) * c) - b) < h.r).length * 3; if (v > top) { top = v; pick = z; } }
        if (pick) { zones.push(pick); S.cheese.warn(pick); }
      }
    };
    /** peer over the back of the table */
    const lurk = (z: Bite) => { const s = Math.cos(z.a) >= 0 ? 1 : -1; if (!mouse.u.visible) { mouse.hide(s, -D - 1, R); mouse.u.visible = true; } mouse.u.face = -s; mouse.u.mood = 'idle'; mouse.jaw(false); mouse.aim(s * R * 0.66, TOP - mouse.size * 0.3, -D - 1, 5); };
    const eat = async (z: Bite) => {
      const s = Math.cos(z.a) >= 0 ? 1 : -1, mx = Math.cos(z.a) * z.c * 0.96, mz = Math.sin(z.a) * z.c; urgent = 1;
      mouse.u.face = -s; mouse.jaw(true); mouse.u.punch(0.25); mouse.aim(mx + s * 0.6, TOP + mouse.size * 0.14, Math.max(-D - 1, mz - 0.3), 9, -0.25); { const c = frame(0.93); w.look({ ...c, x: s * R * 0.12, lx: mx * 0.3, ly: c.ly + 1.1 }, 0.45); } g.play('growl', { vol: 0.7, pan: s * 0.5 }); for (const f of on()) if (S.cheese.inBite(z, f.x, f.z)) f.u.mood = 'flail';
      const doomed = on().filter(f => S.cheese.inBite(z, f.x, f.z)), decides = doomed.length > 0 && on().length - doomed.length <= 1; await g.wait(0.5);
      // this mouthful settles it, so make them wait
      if (decides) { const f = doomed[0]!; g.sound.dip(0.08, 0.2); g.play('roll', { vol: 0.9 }); w.look({ x: mx * 0.6, y: TOP + 6.4 * sc, z: mz + 13 * sc, lx: lerp(mx, f.x, 0.5), ly: TOP + 1.7 * sc, lz: mz }, 0.9); await g.wait(1.15); g.sound.dip(0, 0.05); await g.wait(0.4); }
      mouse.aim(mx, TOP + 0.25, mz - 0.15, 24, 0.12); g.play('whoosh', { rate: 0.7 }); await g.wait(0.15);
      // chomp
      const lunch = on().filter(f => S.cheese.inBite(z, f.x, f.z)); mouse.jaw(false); mouse.u.punch(-0.5);
      S.cheese.calm(); zones = zones.filter(q => q !== z); S.cheese.bite(z); for (const q of zones) S.cheese.warn(q);
      for (const f of lunch) { f.cause = 'mouse'; f.by = null; leave(f); f.eaten = true; f.u.visible = false; w.untag(f.u); }
      g.play('crack'); g.play('munch', { vol: 1, rate: 0.7 }); w.shake(0.55); w.hitstop(0.1); w.punch(1); stop = 0.08; if (decides) { g.sound.dip(1, 0.3); g.hit({ x: mx, y: TOP, z: mz + 0.5, tall: 2 }, 3); g.play('crash', { vol: 0.7 }); g.play('cheer'); g.later(0.9, () => w.look(frame(0.92), 0.8)); }
      w.bits.burst('paper', mx, TOP + 0.3, mz + 0.4, 34, { colours: [S.cheese.sort.top, S.cheese.sort.inside, S.cheese.sort.side], speed: 7, up: 7, size: 0.32 }); custard.splash(mx, mz, 1.4, 1.7);
      await g.wait(0.22); mouse.u.mood = 'cheer'; mouse.aim(s * R * 0.56, TOP - mouse.size * 0.12, Math.min(mz, -R * 0.9), 6);
      for (let i = 0; i < 3; i++) { await g.wait(0.2); mouse.u.punch(i % 2 ? 0.3 : -0.35); g.play('munch', { vol: 0.8, rate: 0.8 + i * 0.1 }); const u = mouse.u; w.bits.burst('dot', mouse.mx, mouse.my, u.z + 0.5, 5, { colours: [S.cheese.sort.top, S.cheese.sort.inside], speed: 3, up: 2, size: 0.2 }); }
      if (!lunch.length) { if (g.rng.chance(0.4)) g.play('deflate', { rate: 0.6, vol: 0.5 }); return; }
      // on reflection, no
      mouse.u.mood = 'dizzy'; mouse.tilt = -0.2; g.play('inflate', { vol: 0.8 }); mouse.u.punch(0.5); await g.wait(0.5); mouse.jaw(true); mouse.tilt = 0.2;
      for (const f of lunch) {
        const a = g.rng.range(0.35, Math.PI - 0.35), q = (S.cheese.edge(a) + D) / 2 + 0.3, T = 0.95, u = f.u; f.x = mouse.mx - s * 0.3; f.y = mouse.my; f.z = mouse.mz + 0.6; f.vx = (Math.cos(a) * q - f.x) / T; f.vz = (Math.sin(a) * q - f.z) / T; f.vy = (LEVEL - f.y + 11.5 * T * T) / T; f.eaten = false; fell.push(f); u.place(f.x, f.y, f.z); u.visible = true; u.spin = 0; mouse.u.punch(-0.28);
        g.later(0.62, () => g.moment(f.p, f.how)); g.spot(f.p, f.p.name, 2.2); g.play('pop', { rate: 0.7 }); g.play('splat', { vol: 0.6 }); w.bits.burst('drop', f.x, f.y, f.z, 9, { colours: ['#cfe9e0', '#ffffff'], speed: 5 }); await g.wait(lunch.length > 4 ? 0.1 : 0.24);
      }
      void g.say('sumo.eaten', { p: who(lunch).p }).catch(() => {}); await g.wait(0.7); mouse.jaw(false); mouse.u.mood = 'idle'; mouse.tilt = 0;
    };

    /** fondue: the outside goes soft all the way round and slides off, with whoever is on it */
    const sag = async (z: Bite) => {
      urgent = 1; g.play('bubble', { vol: 1 }); g.play('creak', { rate: 0.7 }); await g.wait(0.45); const off = on().filter(f => S.cheese.inBite(z, f.x, f.z)), decides = off.length > 0 && on().length - off.length <= 1; for (const f of off) { f.cause = 'melt'; f.by = null; f.u.mood = 'flail'; }
      if (decides) { g.sound.dip(0.08, 0.2); g.play('roll', { vol: 0.9 }); w.look(frame(0.84), 1); await g.wait(1.1); g.sound.dip(0, 0.05); await g.wait(0.35); }
      S.cheese.calm(); zones = zones.filter(q => q !== z); g.play('slide', { rate: 0.5, vol: 0.9 }); g.play('bubble', { delay: 0.3, rate: 0.7 }); let done = 0; const T = 1.1;
      await g.loop((dt, t) => {
        const k = clamp(t / T), q = Math.floor(k * 11); if (q > done) { done = q; S.cheese.melt(z, q / 11); for (let i = 0; i < 5; i++) { const a = g.rng.range(0, 6.283), e = S.cheese.edge(a) + 0.5; custard.splash(Math.cos(a) * e, Math.sin(a) * e, 0.3, 0.9); } }
        for (const f of off) if (!f.out) { const d = Math.hypot(f.x, f.z) || 1; f.vx = damp(f.vx, (f.x / d) * 2.4, 6, dt); f.vz = damp(f.vz, (f.z / d) * 2.4, 6, dt); f.u.mood = 'flail'; }
        return k >= 1 && done >= 11;
      });
      w.shake(0.3); await g.loop((_, t) => (off.every(f => !f.out || f.wet) && !savour) || t > 3.5); for (const f of off) f.cause = 'self'; if (off.length) { fell.length = 0; for (const f of off) if (f.out) g.spot(f.p, off.length > 4 ? f.p.name : `${f.p.name} melted off`, 1.8); void g.say('sumo.melt').catch(() => {}); await g.wait(0.6); }
    };
    const gobble = (z: Bite) => (melts ? sag(z) : eat(z));
    /** Still too many after the last launch: everything goes except the ground under whoever is nearest the middle. */
    const settle = async () => {
      // safe means safe: no late cabbages
      for (const v of veg.splice(0)) { w.bits.burst('leaf', v.x, v.y, v.z, 5, { colours: ['#8cc765', '#5d9a3f'] }); v.o.removeFromParent(); } for (const f of on()) f.vx = f.vz = 0;
      for (let k = 0; k < 3 && on().length > 1; k++) {
        const l = on().sort((a, b) => Math.hypot(a.x, a.z) - Math.hypot(b.x, b.z)), keep = l[0]!; let best: Bite | null = null, top = 0; const d0 = Math.hypot(keep.x, keep.z), d1 = Math.hypot(l[1]!.x, l[1]!.z);
        if (melts) best = { a: 0, c: 0, b: 0, ring: lerp(d0, d1, 0.5) + 0.05 };
        else for (let i = 0; i < 260; i++) { const f = l[1 + (i % (l.length - 1))]!, a = Math.atan2(f.z, f.x) + g.rng.range(-0.7, 0.7), b = R * g.rng.range(0.35, 0.95), c = b + g.rng.range(0.7, 0.35 * R + 0.7), z = { a, b, c }; if (S.cheese.inBite(z, keep.x, keep.z)) continue; const v = l.filter(q => S.cheese.inBite(z, q.x, q.z)).length - b * 0.02; if (v > top) { top = v; best = z; } }
        if (!best || S.cheese.inBite(best, keep.x, keep.z)) { const f = l[l.length - 1]!; best = { a: Math.atan2(f.z, f.x), b: 1.1 * sc, c: Math.hypot(f.x, f.z) + 0.3 }; }
        zones = [best]; S.cheese.warn(best); urgent = 1; if (!k) g.hud.prompt(melts ? 'Melting to the middle!' : 'Pudding!', 'Nearest the middle is safe', true); if (!melts) lurk(best); g.play('sting'); w.look(frame(0.9), 0.6); await g.wait(k ? 0.6 : 1.5); g.hud.prompt(null); await gobble(best);
      }
    };

    /** true once an evening: a real person is in the custard for the first time and there is still somebody to throw at */
    const teach = (l: Fighter[]) => { const m = seen(g); if (m.l.includes('cabbage') || on().length < 2 || !l.some(f => f.out && !isHouse(f.p))) return false; m.l.push('cabbage'); return true; };
    /** one cheese, from the first launch until one contestant is left on it */
    const bout = async (): Promise<Fighter> => {
      const turns = best3 ? g.span(3, 4, 4) : g.span(2, n > 14 ? 5 : 6, round ? 3 : n > 14 ? 5 : 6); inBout = true;
      for (let turn = 1; turn <= turns; turn++) {
        for (const f of fs) f.stuck = f.stuck && !f.out; const alive = on(), late = g.now - began > (best3 ? g.span(24, 42, 70) : (n > 14 ? 33 : 36) * g.tough(0.8, 1, 1) + g.span(0, 0, round * 30)), last = turn === turns || late, secs = turn === 1 && !round ? g.tough(14, 11, 9) : turn < 3 ? g.tough(9, 7, 5.5) : g.tough(8, 6, 4.5), till = g.ms + secs * 1000;
        for (const f of fs) { f.by = null; f.cause = 'self'; } urgent = 0; names();
        if (teach(fs)) void g.say('sumo.cabbage', { queue: true }).catch(() => {}); // or here, if it was the mouse that put them there
        // from the second launch on, the red part is about to be eaten
        if (last && alive.length > 2) mouse.aim(mouse.mx, -mouse.size, mouse.mz, 6); else if (turn > 1 || round) { const hungry = turn + g.tough(-1, 0, 1); choose(hungry > 3 || (best3 && hungry > 2) || (n > 14 && hungry > 1) ? 2 : 1, (best3 ? 0.5 : 0.44 + turn * 0.02) * g.tough(0.86, 1, 1.1)); const fresh = !mouse.u.visible; if (zones[0] && !melts) lurk(zones[0]); if (fresh && !melts) { g.play('sting'); if (!round || turn > 1) { met = true; void g.say('sumo.mouse').catch(() => {}); } } g.play(melts ? 'bubble' : 'growl', { vol: 0.4, rate: 1.4 }); }
        w.look(frame(1.02), 1); // no closer, or the swimmers in front leave the picture
        g.pads(p => { const f = of(p)!, red = !f.out && zones.some(z => S.cheese.inBite(z, f.x, f.z)), pad: SlingPad = { k: 'sling', veg: !!f.out, label: f.out ? 'Fire a cabbage!' : red ? 'You are on the menu!' : 'Pull back!', sub: f.out ? 'Knock them off' : red ? 'Get off the red bit' : turn === 1 && !round ? (n > 12 && !f.p.bot ? `Look for the ${f.p.cn} shoes` : 'Everyone launches together') : 'Stay on the cheese', end: till }; return pad; });
        g.hud.prompt(last ? 'Last launch!' : turn === 1 ? (round ? 'Pull back!' : 'Pull back and aim!') : alive.length === 2 ? 'Final two!' : `${plural(alive.length, 'contestant')} left`, turn === 1 && !round ? 'Everybody launches together' : last && alive.length > 2 ? 'Nearest the middle is safe' : zones.length && !told ? (melts ? 'The red bit is melting' : 'The mouse eats the red bit') : undefined, true); if (zones.length) told = true; // said once: a tall card covers the back row
        const showdown = alive.length === 2 && n > 2, mine = phase; if (n > 6) g.later(3.4, () => { if (mine === phase && inBout) g.hud.prompt(null); }); if (showdown && !duel && !met) { duel = true; void g.say('sumo.two').catch(() => {}); } met = false;
        // done means aimed, and happy with it: not still dragging
        await g.gather({ secs, done: p => p.done && g.ms - (p.last?.t ?? 0) > (p.bot ? 0 : 900) });
        await g.wait(0.35);
        // every phone hands in its last aim when the time is up. From a slow one it may still be on its way
        const owing = () => g.ms >= till && g.ms < till + 700 && g.players.some(p => !p.bot && p.on && !p.last?.done); if (owing()) await g.loop(() => !owing()); g.hud.prompt(null);
        if (on().length < 2) break; // one of the last two has slipped off while they were still aiming

        // ---- all the arrows at once: now you know who betrayed you
        for (const f of fs) f.aim = { ...f.p.aim };
        for (const f of fs) if (f.aim.p > 0.06) { const L = (0.9 + f.aim.p * 2.6) * Math.max(1, sc * 0.95), shape = (e: number) => [-e, -0.23 - e, L - 0.62 - e, -0.23 - e, L - 0.62 - e, -0.6 - e * 1.6, L + e * 1.7, 0, L - 0.62 - e, 0.6 + e * 1.6, L - 0.62 - e, 0.23 + e, -e, 0.23 + e], a = cutShape(shape(0), 0.06, f.p.c), under = cutShape(shape(0.11), 0.05, '#fffdf6'), o = new THREE.Group(); a.position.y = 0.06; for (const m of [a, under]) { m.rotation.x = -Math.PI / 2; m.castShadow = false; o.add(m); } o.position.set(f.x, (f.out ? LEVEL + 0.25 : TOP) + 0.07, f.z); o.rotation.y = f.aim.a; o.scale.setScalar(0.01); arrows.add(o); }
        g.play('ding'); g.during((_, t) => { for (const o of arrows.children) { const k = clamp(t * 6 - (o.id % 5) * 0.08); o.scale.setScalar(Math.max(0.01, k * (1 + Math.sin(k * Math.PI) * 0.3))); } return t > 0.6; });
        for (const f of on()) if (f.aim.p > 0.06) f.u.face = Math.cos(f.aim.a) >= 0 ? 1 : -1;
        if (showdown) { const [a, b] = on(), cx = (a!.x + b!.x) / 2, cz = (a!.z + b!.z) / 2, d = clamp(Math.hypot(a!.x - b!.x, a!.z - b!.z) * 1.1 + 8.5 * sc, 9 * sc, 26); w.look({ x: cx * 0.8, y: TOP + d * 0.42, z: cz + d, lx: cx, ly: TOP + 1 * sc, lz: cz, fov: 31 }, 1); g.sound.dip(0.1, 0.2); g.play('roll', { vol: 0.9 }); await g.wait(1.35); g.sound.dip(0, 0.05); await g.wait(0.45); g.sound.dip(1, 0.5); w.look(frame(0.82), 0.5); }
        else await g.wait(n > 15 ? 1.2 : 1);
        for (const o of [...arrows.children]) { o.traverse(m => (m as THREE.Mesh).geometry?.dispose()); o.removeFromParent(); }

        // ---- launch
        g.play('go', { vol: 0.5 }); g.play('whoosh'); fell.length = 0; g.fx(g.players, { v: [40] }); g.pads(p => ({ k: 'wait', msg: of(p)!.out ? 'Cabbage away!' : 'Hold on tight!', sub: 'Look at the TV!', up: true, boop: true }));
        for (const f of fs) {
          const dx = Math.cos(f.aim.a), dz = -Math.sin(f.aim.a); if (f.aim.p <= 0.06) continue;
          if (!f.out) { const v = ((2.8 + f.aim.p * 8.6) / Math.sqrt(f.m)) * Math.sqrt(R / 5.7) * (f.stuck ? 0.72 : 1) * (n > 14 ? 1.2 : 1); if (f.stuck) { g.play('stretch', { vol: 0.5, rate: 1.3 }); f.x += dx * 0.2; f.z += dz * 0.2; } f.vx += dx * v; f.vz += dz * v; f.u.punch(0.45); w.bits.burst('puff', f.x, TOP + 0.2, f.z, 5); }
          else { const o = cabbage(sc), dist = 1.5 + f.aim.p * (R * 1.9), T = 0.75; w.set.add(o); veg.push({ by: f, o, x: f.x, z: f.z, y: 2, vx: (dx * dist) / T, vz: (dz * dist) / T, vy: 9, r: 0.42 * sc, m: 0.6 * clamp(9 / (outs || 1), 0.35, 1) * g.tough(0.6, 1, 1.3), live: 0 }); f.u.punch(0.4); custard.splash(f.x, f.z, 0.35, 0.7); g.play('pop', { vol: 0.5 }); }
        }
        let quiet = 0, slowed = false; if (showdown) { w.slow = 0.5; g.later(0.7, () => { if (!savour) w.slow = 1; }); } const inPlay = on().length;
        await g.loop((dt, t) => {
          const a = on(), busy = a.some(f => Math.hypot(f.vx, f.vz) > 0.5 || f.y > TOP + 0.05) || fs.some(f => f.out && !f.wet) || veg.some(v => v.live < 1.5);
          // somebody important is teetering: savour it
          if (!slowed && !savour && a.length <= 3 && a.length > 1 && inPlay > 1 && t > 0.7) { const f = a.find(q => S.cheese.room(q.x, q.z) < 0.7 && Math.hypot(q.vx, q.vz) > 1.5 && q.vx * q.x + q.vz * q.z > 0); if (f) { slowed = true; w.slow = 0.32; const c = frame(0.8); w.look({ ...c, x: c.x + f.x * 0.4, lx: f.x * 0.5, lz: f.z * 0.4 }, 0.35); g.play('ooh'); g.later(0.85, () => { if (savour) return; w.slow = 1; w.look(frame(0.96), 0.7); }); } }
          quiet = busy ? 0 : quiet + dt; return quiet > 0.25 || t > (savour ? 9 : 6);
        });
        savour = null; w.slow = 1; g.sound.dip(1, 0.4);
        const now = [...fell], self = who(now.filter(f => f.cause === 'self')), holed = who(now.filter(f => f.cause === 'hole'));
        // the first time somebody lands in the custard their job changes, so Dot says so before anybody makes a remark
        if (!last && teach(now)) void g.say('sumo.cabbage', { queue: true }).catch(() => {}); else if (now.length >= 3) void g.say('sumo.many').catch(() => {}); else if (holed) void g.say('sumo.hole', { p: holed.p }).catch(() => {}); else if (self) void g.say('sumo.self', { p: self.p }).catch(() => {}); else if (now.length) void g.say('sumo.one', { p: who(now).p }).catch(() => {});
        const crowd = now.length > 6; if (crowd) { // a landslide: small names in the custard, and one big label for whoever did most of it
          const tally = new Map<Fighter, number>(); for (const f of now) if (f.cause === 'shove' || f.cause === 'cabbage') { const b = of(f.by); if (b && b !== f) tally.set(b, (tally.get(b) ?? 0) + 1); } const [b, k] = [...tally].sort((p, q) => q[1] - p[1])[0] ?? []; for (const f of now) if (f !== b) w.tag(f.u, f.p.name, { c: f.p.c, secs: 1.8, size: 0.8 }); if (b && k! > 1) g.spot(b.p, `${b.p.name} got ${k}!`, 2.2); }
        // one after the other, so that each of them can be read
        if (!crowd) now.forEach((f, i) => { const by = of(f.by)?.p.name, me = f.p.name, text = f.cause === 'bounce' && by ? `${me} bounced off ${by}` : f.cause === 'hole' ? `${me} found a hole` : f.cause === 'shove' && by ? `${by} got ${me}!` : f.cause === 'cabbage' && by ? `Cabbage from ${by}!` : f.cause === 'jelly' ? `${me} ${THINGS[S.middle.kind].met}` : `${me}. Unassisted.`, tell = () => g.spot(f.p, text, 1.8); news.set(f, g.now + i * 0.25 + 1.8); if (i) g.later(i * 0.25, tell); else tell(); });
        if (now.length) { for (const j of judges) { j.mood = 'cheer'; j.punch(0.3); } g.play(now.length > 2 ? 'laugh' : 'ooh', { vol: 0.6 }); await g.wait(0.9); for (const j of judges) j.mood = 'sit'; }
        fell.length = 0; if (on().length <= 1) break;

        // ---- lunch
        for (const z of [...zones]) { if (on().length <= 1) break; await gobble(z); }
        if (last && on().length > 1) await settle();
        if (on().length <= 1 || last) break;
        g.sound.hurry(1 + turn * 0.04); await shuffle(); if (on().length < 2) break; // or while they walked back: nobody has to launch all alone
      }
      S.cheese.calm(); zones = []; inBout = false; phase++;
      await g.loop((_, t) => fs.every(f => !f.out || f.wet) || t > 2.5);
      return on().sort((a, b) => Math.hypot(a.x, a.z) - Math.hypot(b.x, b.z))[0] ?? [...fs].sort((a, b) => b.out - a.out)[0]!;
    };

    /** everybody out, new cheese in, everybody back on */
    const fresh = async (f: Fighter) => {
      f.pose = 'cheer'; g.play('cheer', { vol: 0.7 }); g.hit(f.u, 2, f.p.c); g.rest('Another cheese is coming!'); g.hud.prompt(`${f.p.name} wins cheese number ${['one', 'two', 'three', 'four'][round - 1]}`, undefined, true); w.look({ ...frame(0.72), x: f.x * 0.5, lx: f.x * 0.7 }, 0.6); await g.wait(1.3); void g.say('sumo.fresh').catch(() => {});
      g.hud.prompt(null); w.look(frame(1), 0.7); live = false; mouse.aim(mouse.mx, -mouse.size, mouse.mz, 6); const old = S.cheese, mid = S.middle; g.play('bubble'); g.play('slide', { rate: 0.6 });
      const from = fs.map(q => ({ x: q.x, y: q.y, z: q.z })); for (const q of fs) { q.eaten = true; q.u.visible = true; }
      // up go the contestants, down goes the cheese
      await g.loop((_, t) => { const k = smooth(t / 0.7); old.group.position.y = TOP - k * 3.4; mid.group.position.y = -9; fs.forEach((q, i) => { q.down = null; q.u.legLen = LEG; q.u.mood = 'flail'; q.u.y = lerp(from[i]!.y, 7 + (i % 3), k); q.u.spin += 0.1; }); return k >= 1; });
      old.dispose(); mid.dispose(); S.thing = drawer(g, (['jelly', 'cow', 'toaster'] as const).filter(x => x !== S.thing), 'thing '); S.middle = new Middle(g, S.thing, R, TOP); S.cheese = wheel(g, R * (1 - round * g.span(0.05, 0.05, 0.03)), sc, round, S.middle.r); w.add(S.cheese.group, 0, 14, 0);
      await g.loop((_, t) => { const k = clamp(t / 0.4); S.cheese.group.position.y = lerp(14, TOP, k * k); S.middle.group.position.y = -9; return k >= 1; });
      S.middle.group.position.y = TOP; for (let i = 0; i < 8; i++) custard.splash(Math.cos(i * 0.785) * (R + 1), Math.sin(i * 0.785) * (R + 1), 0.55, 1); g.play('splash', { rate: 0.6 }); g.play('thud', { rate: 0.6 }); w.shake(0.6);
      const to = deal(), at = fs.map(q => ({ x: q.u.x, y: q.u.y, z: q.u.z }));
      await g.loop((_, t) => { const k = clamp(t / 0.5); fs.forEach((q, i) => { q.u.x = lerp(at[i]!.x, to[i]!.x, smooth(k)); q.u.z = lerp(at[i]!.z, to[i]!.z, smooth(k)); q.u.y = lerp(at[i]!.y, TOP, k * k); q.u.spin *= 0.9; }); return k >= 1; });
      fs.forEach((q, i) => { Object.assign(q, { x: to[i]!.x, z: to[i]!.z, y: TOP, vx: 0, vz: 0, vy: 0, out: 0, wet: false, eaten: false, down: null, stuck: false, pose: null }); q.u.spin = 0; q.u.punch(-0.45); face(q); }); outs = 0; live = true; g.play('land'); names(); await g.wait(0.35);
    };

    // ---- best of three for a small family, one long bout for a crowd. With more time it is best of five, or two bouts
    let champ = fs[0]!;
    for (;;) {
      champ = await bout(); champ.wins++; for (const f of fs) f.score += f === champ ? 1000 : f.out ? (f.out / n) * 10 : 11; round++;
      const spent = g.now - began; if ((champ.wins >= g.span(2, 2, 3) && spent > g.span(13, 32, 54)) || round >= g.span(2, 3, best3 ? 5 : 2) || spent > (best3 ? g.span(17, 34, 58) : g.span(13, 25, 99))) break;
      await fresh(champ);
    }
    if (round > 1) champ = [...fs].sort((a, b) => b.wins - a.wins || Number(b === champ) - Number(a === champ))[0]!;
    champ.score += 1e5;

    // ---- the winner, briefly
    const safe = !champ.out; ended = true; champ.pose = 'cheer'; champ.u.mood = 'cheer'; mouse.aim(mouse.mx, -mouse.size, mouse.mz, 6); g.rest('Look at the TV!'); g.sound.dip(1, 0.3);
    const cy = champ.u.y; w.look({ x: champ.x * 0.6, y: cy + (safe ? 3.7 : 7) * sc, z: champ.z + 9 * sc, lx: champ.x, ly: cy + 1.5 * sc, lz: champ.z, fov: 31 }, 0.7); g.hit(champ.u, 2, champ.p.c); g.play('win'); g.play('cheer'); w.bits.confetti(champ.x, cy + 7, champ.z + 1, 10, 130); w.tag(champ.u, `${champ.p.name} wins!`, { c: champ.p.c, size: 1.5 }); g.fx(champ.p, { m: 'YOU WIN!', sub: 'Enjoy it. Quickly.', s: 'coin', v: [60, 40, 120], ms: 1600 }); await g.wait(1.9);
    const swimmers = fs.filter(f => f.wet), gag = safe ? drawer(g, swimmers.length ? GAGS : GAGS.filter(x => x !== 'pelt'), 'gag ') : null;
    if (gag) {
      const s = champ.x > 0 ? 1 : -1, wide = { x: champ.x * 0.4, y: cy + 6, z: champ.z + 11 * sc + mouse.size * 1.4, lx: champ.x + s * mouse.size * 0.2, ly: cy + mouse.size * 0.46, lz: champ.z };
      if (gag !== 'pelt') {
        // a shadow falls
        mouse.hide(s, champ.z - 0.8, R); mouse.mx = champ.x + s * 1.2; mouse.u.visible = true; mouse.jaw(true); mouse.u.mood = 'idle'; mouse.u.place(mouse.u.x + s * mouse.size * 0.4, -mouse.size * 2, champ.z - 0.8); mouse.aim(champ.x + s * 0.9, TOP + mouse.size * 0.42, champ.z - 0.8, 3.2, -0.15);
        w.look(wide, 1.1); void g.hush(1.1).catch(() => {}); await g.wait(1.25); champ.pose = 'freeze'; await g.wait(0.5);
      }
      if (gag === 'feast') { mouse.aim(champ.x, TOP + 0.5 * sc, champ.z - 0.4, 26, 0.12); await g.wait(0.13); mouse.jaw(false); mouse.u.punch(-0.5); champ.eaten = true; champ.u.visible = false; g.play('munch', { rate: 0.65 }); g.play('crack'); w.shake(0.5); w.bits.burst('star', champ.x, TOP + 1, champ.z + 0.5, 16, { colours: [champ.p.c, '#ffffff', '#ffc61a'] }); g.fx(champ.p, { m: 'CHOMP!', sub: 'You won. Then this happened.', s: 'munch', v: [200, 60, 80], ms: 1800 }); await g.wait(0.4); mouse.u.mood = 'cheer'; mouse.aim(champ.x + s * 0.6, TOP + mouse.size * 0.05, champ.z - 0.8, 6); for (let i = 0; i < 2; i++) { await g.wait(0.22); mouse.u.punch(i ? 0.3 : -0.3); g.play('munch'); } void g.say('sumo.feast').catch(() => {}); await g.wait(1.5); }
      else if (gag === 'kiss') { mouse.jaw(false); mouse.aim(champ.x + s * 1.4 * sc, TOP + 1.2 * sc, champ.z - 0.4, 9); await g.wait(0.35); g.play('squeak'); g.play('aww'); champ.pose = 'dizzy'; champ.u.jolt(-s * 0.5); w.bits.burst('heart', champ.x, TOP + 2 * sc, champ.z + 0.4, 14, { colours: ['#f56fae', '#e5342b'], speed: 3, up: 5, gravity: 2, size: 0.4 }); await g.wait(1.6); }
      else if (gag === 'rug') {
        // it only ever wanted the cheese. All of it
        champ.eaten = true; champ.u.mood = 'freeze'; mouse.aim(champ.x + s * R * 0.45, TOP - 0.4, champ.z - 0.6, 24, 0.12); await g.wait(0.16); mouse.jaw(false); mouse.u.punch(-0.5); S.cheese.group.visible = false; S.middle.group.visible = false; g.play('crack'); g.play('munch', { rate: 0.6, vol: 1 }); w.shake(0.6); for (const k of [-1, 0, 1]) w.bits.burst('paper', champ.x * 0.5 + k * R * 0.5, TOP - 0.4, 0.8, 22, { colours: [S.cheese.sort.top, S.cheese.sort.inside, S.cheese.sort.side], speed: 7, up: 6, size: 0.32 });
        mouse.aim(champ.x + s * mouse.size * 0.62, TOP - mouse.size * 0.05, champ.z - 0.8, 6); g.sound.dip(0, 0.05); w.look({ x: champ.x * 0.5, y: 5.4 * sc + 1, z: champ.z + 13 * sc, lx: champ.x + s * 0.8, ly: TOP + 0.9 * sc, lz: champ.z }, 0.6);
        // nothing under the shoes. A moment to notice
        await g.wait(0.95); champ.u.punch(0.3); g.play('squeak', { rate: 0.8 }); await g.wait(0.5); g.sound.dip(1, 0.2); g.play('whistle', { vol: 0.5 }); champ.u.mood = 'flail'; let vy = 1.5;
        await g.loop(dt => { vy -= 24 * dt; champ.u.y += vy * dt; return champ.u.y <= LEVEL - 0.3; });
        champ.u.redraw(champ.coat); champ.u.legLen = STUMP; custard.splash(champ.x, champ.z, 2, 1.5); w.bits.burst('drop', champ.x, LEVEL + 0.5, champ.z, 30, { colours: CUSTARD, speed: 7, up: 11, size: 0.4 }); g.play('splash'); g.play('laugh'); w.shake(0.4); g.fx(champ.p, { m: 'SPLOSH!', sub: 'You won. The cheese is gone.', s: 'hurt', v: [160, 60, 80], ms: 1800 }); champ.u.mood = 'float'; mouse.u.mood = 'cheer'; g.during(dt => { champ.u.y = damp(champ.u.y, custard.y(champ.x, champ.z) - (champ.u.legLen * 0.8 + champ.u.h * 0.1) * sc, 7, dt); champ.u.spin = damp(champ.u.spin, 0, 6, dt); }); void g.say('sumo.feast').catch(() => {}); await g.wait(1.7);
      } else {
        // the losers have been holding on to something
        w.look({ ...frame(0.8), x: champ.x * 0.3, lx: champ.x * 0.55 }, 0.8); for (const j of judges) j.mood = 'freeze'; void g.hush(0.9).catch(() => {}); await g.wait(1.1);
        const lob = (f: Fighter) => { const o = cabbage(sc), T = 0.8; w.set.add(o); veg.push({ by: f, o, x: f.x, z: f.z, y: 2, vx: (champ.x - f.x) / T, vz: (champ.z - f.z) / T, vy: 9, r: 0.42 * sc, m: 0.5 * clamp(9 / swimmers.length, 0.4, 1), live: 0 }); f.u.punch(0.4); g.play('pop', { vol: 0.5 }); };
        const order = g.rng.shuffle([...swimmers]); lob(order[0]!); await g.wait(0.75); champ.pose = 'dizzy'; g.play('ding'); g.play('aww'); await g.wait(0.75); champ.pose = 'freeze';
        g.fx(swimmers.map(f => f.p), { m: 'FIRE!', sub: `At ${champ.p.name}`, s: 'pop', v: [80], ms: 1300 }); g.play('horn', { vol: 0.6 }); const gap = Math.min(0.09, 1 / swimmers.length); for (const f of [...order, ...(order.length < 6 ? order : [])]) { lob(f); await g.wait(gap); }
        await g.wait(0.7); g.play('laugh'); champ.pose = 'dizzy'; for (const j of judges) j.mood = 'cheer'; void g.say('sumo.feast').catch(() => {}); await g.wait(1.7);
      }
    }
    else {
      // the last two went in together, so nobody is using that cheese any more
      mouse.hide(1, -0.6, R); mouse.u.visible = true; mouse.jaw(true); mouse.aim(R * 0.45, TOP + mouse.size * 0.2, -0.6, 4, -0.15); w.look({ ...frame(1), ly: 3.4 }, 0.7); g.sound.dip(0.1, 0.2); await g.wait(1); mouse.aim(R * 0.2, TOP - 0.3, -0.4, 24, 0.12); await g.wait(0.16); mouse.jaw(false); mouse.u.punch(-0.5); S.cheese.group.visible = S.middle.group.visible = false; g.sound.dip(1, 0.3); g.play('crack'); g.play('munch', { rate: 0.6 }); g.play('laugh'); w.shake(0.6); for (const k of [-1, 0, 1]) w.bits.burst('paper', k * R * 0.5, TOP - 0.4, 0.8, 22, { colours: [S.cheese.sort.top, S.cheese.sort.inside, S.cheese.sort.side], speed: 7, up: 6, size: 0.32 }); custard.splash(0, 0, 2, 2); mouse.u.mood = 'cheer'; mouse.aim(R * 0.5, TOP, -1, 6); for (let i = 0; i < 3; i++) { await g.wait(0.3); mouse.u.punch(i % 2 ? 0.3 : -0.3); g.play('munch', { rate: 0.8 + i * 0.1 }); } await g.wait(0.6);
    }
    // house players may win, but the prizes are read out for somebody who is really in the room
    const order = g.rank(p => of(p)!.score + of(p)!.kos * 0.01), star = order.flat().map(p => of(p)!).find(real) ?? champ;
    // Worst is for somebody in the lower half, and never for one of the last two standing: whoever nearly won has not earned that
    const last2 = [...fs].sort((a, b) => (b.out || 1e3) - (a.out || 1e3)).slice(0, 2), line = order.flat().map(p => of(p)!), folk = line.filter(real), field = folk.length > 2 ? folk : line, may = (f: Fighter) => f !== champ && f !== star && !last2.includes(f) && f.shame.v > 0, low = field.slice(Math.ceil(field.length / 2)).filter(may);
    const bad = (folk.length === 2 ? folk.filter(f => f !== star && f.shame.v > 0) : low.length ? low : field.filter(may).slice(-1)).sort((a, b) => Number(real(b)) - Number(real(a)) || b.shame.v - a.shame.v)[0], swim = `Knocked ${star.kos} relatives into custard`;
    const best = star !== champ ? (star.kos > 1 ? swim : g.people.length < 2 ? 'Fell off with more grace than all the others' : 'Last human on the cheese') : !safe ? g.rng.pick(['Last one into the custard. It counts', 'Fell in slightly later than everybody else']) : gag === 'feast' ? g.rng.pick(['Won. Was eaten. Still counts.', 'Champion for almost four seconds', 'Won the cheese, became the cheese course']) : gag === 'rug' ? g.rng.pick(['Won the cheese. There is no cheese', 'Last one standing, on nothing']) : gag === 'pelt' && swimmers.length > 1 ? g.rng.pick([`Won, and received ${swimmers.length} cabbages`, 'A popular winner. Mostly with cabbages']) : round > 1 && champ.wins > 1 ? `Won ${champ.wins} of ${round} cheeses` : champ.kos > 1 ? swim : n > 2 ? `Outlasted ${n - 1} relatives and a ${S.middle.kind}` : 'Last one on the cheese';
    g.finish({ order, best, worst: bad ? { p: bad.p, why: bad.shame.why } : undefined, marks: fs.some(f => real(f) && f.kos) ? { of: new Map(g.cast.map(p => [p, of(p)!.kos])), say: k => `${plural(k, 'relative')} dunked` } : undefined });
  },
};
export default sumo;
