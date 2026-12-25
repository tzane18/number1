import * as THREE from 'three';
import { clamp, damp, lerp, plural, smooth } from '../../shared/rng';
import type { Game, Round } from '../game';
import { isHouse, type Player } from '../players';
import type { Shot } from '../world/world';
import type { Puppet } from '../world/puppet';
import { dish, type Dish } from './_loot_food';
import { hall, Kecks, plan, type Hall, type Plan, type Skin } from './_loot_set';

/**
 * Trouser Buffet. The butler blows out the candles and everybody fills their trousers in the dark.
 * When the lantern comes on all trousers swell at the same speed, and each pair stops where its owner stopped.
 * The fullest pair is caught, shaken out over the others, and plays on in a barrel.
 * Nothing here depends on being quick: only the last amount before the light counts, by the stamp of the phone.
 */
interface Guest {
  p: Player; u: Puppet; k: Kecks; x: number; y: number; z: number; row: number; at: number;
  /** what the slider said, and when */ hist: { t: number; n: number }[]; /** bites taken from this dish */ n: number; /** when they had made up their minds */ since: number; cap: number;
  total: number; got: number; share: number; caught: number; /** the dish after which they are sorry */ hurt: number; /** the most that ever fell out, and what it was */ worst: { n: number; d: Dish } | null; safe: number; peak: number;
  st: 'stand' | 'dark' | 'walk' | 'held' | 'fall' | 'top'; t: number; tx: number; tz: number; ty: number; arm: number; hop: number; wig: number; stopped: boolean; vy: number; /** how wide a whole helping is meant to be just now */ gw: number;
  /** characters of the house, and of robots */ kind: 'greedy' | 'shy' | 'copy' | 'plain'; plan: { at: number; n: number }[];
}
const BITES = 20;
let H: Hall, P: Plan, menu: Dish[] = [];
const pickMenu = (g: Game): Dish[] => g.span(['sausage', 'lobster', 'swan'], ['sausage', 'trifle', 'lobster', 'swan'], ['sausage', 'jelly', 'lobster', 'cheese', 'swan']).map(dish);
const wide = (): Shot => { const ly = P.ty * 0.55 + P.d * 0.095; return { x: 0, y: ly + P.d * 0.1, z: P.front + P.d, lx: 0, ly, lz: 0, fov: 30 }; };

const loot: Round = {
  id: 'loot', name: 'Trouser Buffet', how: 'Fill your trousers. The fullest pair gets caught.', mood: 'nerve', thumb: 'slide', min: 2, max: 40, secs: 70, music: 'sneaky', light: 'theatre',
  editions: [
    { id: 'mean', name: 'The Mean Butler', note: 'He catches one more tonight.', min: 4 },
    { id: 'peek', name: 'The Nosy Buffet', note: 'You can see what one other person takes.' },
    { id: 'both', name: 'The Fussy Butler', note: 'The emptiest trousers get caught as well.', min: 4 },
  ],
  lines: {
    'loot.title': [{ w: 'R', t: 'The palace counts its spoons tonight.' }, { w: 'D', t: 'I wore my stretchy ones!' }, { w: 'R', t: 'Black tie. Enormous trousers.' }, { w: 'D', t: 'I am only here for the swan.' }],
    'loot.dark': [{ w: 'D', t: 'Somebody is chewing.' }, { w: 'R', t: 'I hear zips.' }, { w: 'D', t: 'That was a plate.' }, { w: 'R', t: 'We see nothing. We hear lobster.' }, { w: 'D', t: 'Who just said moo?' }],
    'loot.light': [{ w: 'R', t: 'Nobody move.' }, { w: 'D', t: 'Such honest faces!' }, { w: 'R', t: 'Observe the trousers.' }, { w: 'D', t: 'That is a lot of trouser.' }],
    'loot.caught': [{ w: 'R', t: '{p}!' }, { w: 'R', t: 'The butler would like a word with {p}.' }, { w: 'R', t: 'Turn out the trousers of {p}!' }, { w: 'R', t: '{p} said it was only one.' }, { w: 'D', t: 'I knew it! I knew it all along!' }],
    'loot.last': [{ w: 'R', t: '{p} was caught. The most timid was {q}.' }, { w: 'R', t: '{p} went too far. Not far enough: {q}.' }, { w: 'R', t: '{p} is in a barrel. Barely hungry: {q}.' }],
    'loot.swan': [{ w: 'R', t: 'The butter swan. Everything counts double.' }, { w: 'D', t: 'Not the swan. Oh, please, the swan!' }, { w: 'R', t: 'It took nine men and a cow.' }],
    'loot.level': [{ w: 'D', t: 'I cannot look. I am looking.' }, { w: 'R', t: 'Those seams were sewn by my mother.' }, { w: 'D', t: 'Hold on, little buttons!' }],
    'loot.shake': [{ w: 'D', t: 'There is more! There is still more!' }, { w: 'R', t: 'He shakes from the wrist. Beautiful.' }, { w: 'D', t: 'Open your mouths, everybody!' }, { w: 'R', t: 'One spoon. Two spoons. My watch.' }],
    'loot.end': [{ w: 'R', t: 'The butler bows to {p}.' }, { w: 'R', t: 'The finest trousers in the land: {p}!' }, { w: 'D', t: 'And nobody saw a thing!' }],
  },

  set(g) {
    P = plan(g.players.length); menu = pickMenu(g); H = hall(g, P, menu);
    g.world.look({ x: -P.half * 0.5, y: P.ty + 2.6, z: P.tz + 8, lx: -P.half * 0.4, ly: P.ty + 1.6, lz: P.tz, fov: 34 }, 0);
  },

  async play(g) {
    const w = g.world, r = g.rng, n = g.players.length, { sc, gap } = P, folk = new Set(g.cast), W = wide(), few = n <= 12, mean = g.edition === 'mean', peek = g.edition === 'peek', both = g.edition === 'both';
    const MAX = BITES, /** how wide a full pair is in the row, so that the neighbours still have faces */ FULL = n <= 6 ? 1.9 : n <= 12 ? 1.5 : 1.1;
    const kilos = (d: Dish, c: number) => d.kilo * c;
    let phase: 'open' | 'dark' | 'hush' | 'lit' | 'level' | 'shake' | 'end' = 'open', deadline = 0, d: Dish = menu[0]!, turn = 0, lastTop = Math.round(MAX * 0.55), lastWin = Math.round(MAX * 0.45), finalists: Guest[] = [], star: Guest | null = null, cheat = 0;
    const barrel: Partial<Record<Skin, THREE.MeshStandardMaterial>> = {}; { const k = new Kecks(w.crew.puppets[0]!, '#a8662f', {}); k.wear('barrel'); barrel.barrel = (k.o.children[0] as THREE.Mesh).material as THREE.MeshStandardMaterial; }

    // ---- who is who. People meet the same characters every time: one is greedy, one is frightened, one copies
    const spots = r.shuffle(g.players.map((_, i) => i)), bots = r.shuffle(g.players.filter(p => p.bot)), role = new Map<Player, Guest['kind']>(); { const l = [...bots.filter(isHouse), ...bots.filter(p => !isHouse(p))], kinds = ['greedy', 'shy', 'copy'] as const; l.forEach((p, i) => role.set(p, i < 3 && l.length > 1 ? kinds[i]! : i % 7 === 5 ? 'greedy' : 'plain')); }
    const gs: Guest[] = g.players.map((p, i) => {
      const u = w.puppet(p), q = spots[i]!, row = Math.floor(q / P.per), here = Math.min(P.per, n - row * P.per), x = ((q % P.per) - (here - 1) / 2) * gap + (P.rows > 1 ? (row % 2 ? 0.25 : -0.25) * gap : 0), y = row * P.step + 0.05, z = P.front - row * P.deep + ((q % 2) * 0.24 - 0.12) * sc;
      u.scale = sc; u.place(x, y, z); u.face = x > 0 ? -1 : 1; const k = new Kecks(u, p.c, barrel); k.grow = FULL; w.set.add(k.o);
      return { p, u, k, x, y, z, row, at: i, hist: [], n: 1, since: 0, cap: 1, total: 0, got: 0, share: 0, caught: 0, hurt: -1, worst: null, safe: 0, peak: 0, st: 'stand', t: 0, tx: x, ty: y, tz: z, arm: -1, hop: 0, wig: 0, stopped: false, vy: 0, gw: FULL, kind: role.get(p) ?? 'plain', plan: [] };
    });
    const of = new Map(gs.map(q => [q.p, q])), real = gs.filter(q => folk.has(q.p));
    for (const q of gs) w.film(q.k.o); // the last 24 of them at least

    // ---- the food that peeps out of the belts, and what rains down
    const o = new THREE.Object3D(), PEEP = 5, plane = new THREE.PlaneGeometry(1, 1), peeps = new Map<string, THREE.InstancedMesh>(); for (const q of menu) { const m = new THREE.InstancedMesh(plane, H.mats.get(q.id)!, n * PEEP + 90); m.count = 0; m.frustumCulled = false; w.set.add(m); peeps.set(q.id, m); }
    const size = (id: string, s: number) => { const a = H.ratio.get(id)!; o.scale.set(s * Math.min(1, a), s * Math.min(1, 1 / a), 1); };
    interface Drop { m: THREE.Mesh; t: number; T: number; x0: number; y0: number; z0: number; to: Guest | null; tx: number; tz: number; up: number; rot: number }
    const drops: Drop[] = Array.from({ length: 26 }, () => { const m = new THREE.Mesh(plane, H.mats.get(menu[0]!.id)!); m.visible = false; m.castShadow = true; w.set.add(m); return { m, t: 0, T: 0, x0: 0, y0: 0, z0: 0, to: null, tx: 0, tz: 0, up: 0, rot: 0 }; }); let next = 0;
    const toss = (from: Guest, to: Guest | null) => { const q = drops[next++ % drops.length]!; q.m.material = H.mats.get(d.id)!; q.t = 0; q.T = r.range(0.75, 1.05); q.x0 = from.u.x + r.range(-0.3, 0.3) * sc; q.y0 = from.u.y + 1.7 * sc; q.z0 = from.u.z + 0.3; q.to = to; q.tx = from.u.x + r.range(-3, 3) * sc; q.tz = from.u.z + r.range(0.5, 2); q.up = r.range(1.5, 3.4) * sc; q.rot = r.range(-9, 9); size(d.id, 0.95 * sc); q.m.scale.copy(o.scale); q.m.visible = true; };
    const heapUp = { on: false, l: [] as { q: Guest; x: number; h: number }[] };

    // ---- everything that moves
    g.during(dt => {
      const now = g.now; let k0 = 0;
      for (const q of gs) {
        const u = q.u; q.t += dt; q.k.grow = damp(q.k.grow, q.gw, 7, dt); q.hop = Math.max(0, q.hop - dt * 3.2); let lift = Math.sin(Math.min(1, q.hop) * Math.PI) * 0.5 * sc;
        if (q.st === 'stand' || q.st === 'dark' || q.st === 'walk') {
          const tx = q.st === 'stand' ? q.x : q.tx, tz = q.st === 'stand' ? q.z : q.tz, ty = q.st === 'walk' ? q.ty : q.y, sp = (q.st === 'dark' ? 6.5 : q.st === 'walk' ? 11 : 9) * sc * lerp(1, q.p.body.stride, 0.4), dx = tx - u.x, dz = tz - u.z, far = Math.hypot(dx, dz), m = Math.min(far, sp * dt);
          if (far > 0.02) { u.x += (dx / far) * m; u.z += (dz / far) * m; } u.y = damp(u.y - 0, ty + lift, 14, dt); u.vx = far > 0.05 ? (dx / far) * 5 : 0; u.vz = 0; u.vy = 0; u.spin = damp(u.spin, 0, 12, dt); if (far > 0.3) u.face = dx > 0 ? 1 : -1;
          const cheer = q.wig > now; u.mood = far > 0.12 ? 'run' : phase === 'dark' ? 'idle' : cheer ? 'cheer' : phase === 'lit' || phase === 'level' ? 'freeze' : 'idle';
        } else if (q.st === 'held') { // by the braces, upside down
          const a = smooth(q.t / 0.38), sh = q.t > 0.42 ? Math.sin((q.t - 0.42) * 23) : 0; u.x = q.tx + sh * 0.55 * sc * (1 - k0); u.y = lerp(q.vy, q.vy + 2.05 * sc, a) + (q.t > 0.42 ? Math.abs(Math.sin((q.t - 0.42) * 23)) * 0.5 * sc : 0); u.spin = Math.PI * smooth((q.t - 0.12) / 0.3) + sh * 0.3; u.mood = 'flail'; u.vx = sh * 6; u.vy = 3;
        } else if (q.st === 'fall') { q.vy -= 26 * dt; u.y += q.vy * dt; u.spin = damp(u.spin, Math.PI * 2, 9, dt); u.mood = 'flail'; if (u.y <= q.ty) { u.y = q.ty; u.spin = 0; u.mood = 'dizzy'; u.punch(-0.55); q.st = 'walk'; q.tx = u.x; q.tz = u.z; q.ty = u.y; g.play('thud', { vol: 0.7 }); w.bits.burst('puff', u.x, u.y + 0.2, u.z + 0.3, 6, { speed: 2.5 }); // and a barrel for the walk home
          g.later(0.16, () => { q.k.wear('barrel'); q.k.a = 0.1; q.k.punch(1.4); u.punch(-0.35); g.play('land', { rate: 0.7 }); g.play('creak', { vol: 0.5 }); g.later(0.45, () => { if (q.st === 'walk') q.st = 'stand'; }); }); } }
        else if (q.st === 'top') { const a = clamp(q.t / 0.55); u.x = lerp(q.x, q.tx, a); u.z = lerp(q.z, q.tz, a); u.y = lerp(q.y, q.ty, a) + Math.sin(a * Math.PI) * 2.6 * sc; u.spin = a < 1 ? a * Math.PI * 2 : damp(u.spin % (Math.PI * 2) > 3 ? 0 : u.spin, 0, 12, dt); u.mood = a < 1 ? 'air' : q.wig > now ? 'cheer' : 'idle'; u.vx = 0; }
        k0 = 0;
      }
      for (const q of drops) if (q.m.visible) {
        q.t += dt; const k = q.t / q.T, to = q.to?.u, tx = to ? to.x : q.tx, ty = to ? to.y + to.tall * 0.72 : 0.1, tz = to ? to.z + 0.5 : q.tz; q.m.position.set(lerp(q.x0, tx, k), lerp(q.y0, ty, k) + q.up * 4 * k * (1 - k), lerp(q.z0, tz, k)); q.m.rotation.z += q.rot * dt;
        if (k >= 1) { q.m.visible = false; if (q.to) { q.to.wig = now + 0.7; q.to.u.punch(0.22); q.to.k.punch(0.8); } g.play(r.chance(0.3) ? 'splat' : 'pop', { vol: 0.3, rate: r.range(0.9, 1.3), pan: tx / P.half }); w.bits.burst('dot', tx, ty, tz, 3, { colours: d.crumbs, speed: 3, size: 0.2 }); }
      }
    });
    // what follows the puppets, also in the replay
    let gt = 0; const V = new THREE.Vector3();
    w.every(dt => {
      gt += dt;
      if (w.replaying) for (const q of gs) { const me = q === star; if (me) { q.k.wear('pants'); q.k.a = 0; } else q.k.a = Math.min(q.k.a, 0.2); }
      for (const q of gs) { q.k.creak = phase === 'level' && finalists.includes(q) && !w.replaying ? 1 : 0; q.k.update(dt); }
      for (const [id, m] of peeps) {
        let c = 0; if (id === d.id && !heapUp.on && !w.replaying && (phase === 'lit' || phase === 'level')) for (const q of gs) {
          if (q.st !== 'stand' && q.st !== 'walk') continue; const a = q.k.a; for (let i = 0; i < PEEP; i++) { const need = (((i * 3) % PEEP) + 0.6) / 6, k = clamp((a - need) * 9); if (k <= 0) continue; const s = [-0.92, 0.92, -0.62, 0.62, 1.16][i]! * (i === 4 && q.at % 2 ? -1 : 1), out = clamp(Math.abs(s)); o.position.set(q.u.x + s * (q.k.h0 * 1.25 + a * q.k.grow * 0.42) * sc, q.k.belt + (0.02 + 0.2 * k + q.k.lift * out * 0.3) * sc, q.u.z + (0.07 + (i % 2) * 0.02) * sc); o.rotation.set(0, 0, -s * 0.5 + Math.sin(gt * 9 + i * 2 + q.at) * 0.2); size(id, 0.7 * sc * k); o.updateMatrix(); m.setMatrixAt(c++, o.matrix); }
        }
        // the towers at the end
        if (heapUp.on && menu.some(q => q.id === id)) { const j = menu.findIndex(q => q.id === id); for (const t of heapUp.l) { const rows = Math.ceil(t.h / (0.42 * sc)); for (let i = 0; i < rows * 2 && c < m.instanceMatrix.count; i++) if (i % menu.length === j) { const y = Math.min(t.h, (i >> 1) * 0.42 * sc + 0.3 * sc); o.position.set(t.x + (i % 2 ? 0.42 : -0.42) * sc + Math.sin(i * 5.1) * 0.2 * sc, P.ty + y - 0.12 * sc, P.tz + 0.95 + Math.sin(i * 3.3) * 0.16); o.rotation.set(0, 0, Math.sin(i * 9.7) * 0.5); size(id, 1.15 * sc); o.updateMatrix(); m.setMatrixAt(c++, o.matrix); } } }
        o.rotation.set(0, 0, 0); m.count = c; m.visible = c > 0; if (c) m.instanceMatrix.needsUpdate = true;
      }
      // the long arms of the butler
      for (const q of gs) if (q.st === 'held' && !w.replaying) { H.shoulder(V); H.arms.reach(V.x, V.y, V.z, q.u.x, q.u.y + 1.95 * sc, q.u.z - 0.05, 1.6 * sc); }
      H.arms.end();
    });

    // ---- phones
    const place = (q: Guest) => 1 + gs.filter(x => x.total > q.total).length, foot = (q: Guest) => `${q.total} kilos. You are number ${place(q)} of ${n}`;
    const tell = (q: Guest, up: Record<string, unknown>) => g.up(q.p, up), spied = new Map<Guest, Guest>();
    g.onInput = (p, i) => {
      const q = of.get(p); if (!q || p.pad?.k !== 'custom') return;
      if (typeof i.n === 'number' && Number.isFinite(i.n) && (phase === 'dark' || phase === 'hush')) {
        const c = clamp(Math.round(i.n), 1, MAX); if (!q.hist.length || q.hist[q.hist.length - 1]!.n !== c) { q.hist.push({ t: i.t!, n: c }); if (q.hist.length > 60) q.hist.shift(); }
        // a thumb that moves can be seen in the dark: a pair of eyes jumps, and something falls
        if (phase === 'dark' && q.wig < g.now) { q.wig = g.now + 0.32; q.hop = 1; q.u.jolt(r.range(-0.3, 0.3)); g.play(r.pick(['paper', 'munch', 'bubble', 'squeak', 'rattle'] as const), { vol: 0.32, rate: r.range(0.7, 1.3), pan: q.u.x / P.half }); if (H.lamp < 0.5) w.bits.burst('dot', q.u.x, q.u.y + 1.6 * sc, q.u.z + 0.3, 2, { colours: d.crumbs, speed: 2, size: 0.13 }); }
      } else if (i.w === 'wig' && q.wig < g.now + 0.35) { const s = i.d2 === -1 ? -1 : 1; q.wig = g.now + 0.5; q.u.jolt(s * 0.35); q.k.punch(1.1 * s); if (phase === 'end' || phase === 'shake') q.hop = Math.max(q.hop, 1); if (r.chance(0.4)) g.play('squeak', { vol: 0.16, rate: r.range(0.8, 1.4) }); }
    };

    // ---- robots, each with a weakness
    g.botPlay = (p, _dt, send) => { const q = of.get(p); if (!q || p.pad?.k !== 'custom') return true; if (phase === 'dark') while (q.plan.length && g.now >= q.plan[0]!.at) { const s = q.plan.shift()!; send({ n: s.n, t: g.ms }); } else if ((phase === 'shake' || phase === 'end') && r.chance(0.012)) send({ w: 'wig', d2: r.chance(0.5) ? 1 : -1, t: g.ms }); return true; };
    const scheme = (q: Guest, from: number, till: number) => {
      const b = q.p.bot; if (!b) return; const wise = isHouse(q.p) ? 0.35 : b.skill; let want: number;
      const burnt = turnCaught && q.hurt === turn;
      // the greedy one is sorry for exactly one dish, the frightened one stays frightened, the copycat is a sloppy copycat
      if (q.kind === 'greedy') want = MAX * (burnt && r.chance(0.6) ? r.range(0.2, 0.45) : r.range(0.55, 1)); else if (q.kind === 'shy') want = MAX * r.range(0.05, 0.3); else if (q.kind === 'copy') want = turn ? lastWin * r.range(0.62, 1.22) : MAX * r.range(0.3, 0.6);
      else { const guess = lerp(MAX * r.range(0.35, 0.85), lastTop * r.range(0.66, 1.04), turn ? 0.35 + wise * 0.45 : 0); want = guess * (0.6 + b.nerve * 0.42) * (burnt ? 0.8 : 1) + r.bell() * MAX * 0.2; }
      if (both) want = lerp(want, MAX * 0.45, 0.35); const c = clamp(Math.round(want), 1, MAX), a = from + r.range(0.4, 2.2) + (1 - b.speed) * 1.2; q.plan = [{ at: a, n: clamp(Math.round(c * r.range(0.5, 1.3)), 1, MAX) }, { at: Math.min(till - 0.25, a + r.range(0.8, 2.2)), n: c }]; if (r.chance(0.3)) q.plan.splice(1, 0, { at: a + 0.5, n: clamp(c + r.int(-4, 5), 1, MAX) });
    };

    const say = (key: string, p?: Player, q?: Player, now = false) => { if ((p && !folk.has(p)) || (q && !folk.has(q))) return; void g.say('loot.' + key, { p, q, now } as Parameters<Game['say']>[1]).catch(() => {}); };
    const names = (secs?: number) => { for (const q of gs) w.tag(q.u, q.p.name, { c: q.p.c, secs, size: few ? 1 : 0.8 }); };
    const hide = () => { for (const q of gs) w.untag(q.u); };
    /** on a phone of one's own: close to one's own trousers */
    const mine = () => { const edge = P.half - 2.4 * sc; w.own = u => ({ x: clamp(u.x, -edge, edge), y: u.y + 2.9 * sc, z: u.z + 7.4 * sc, lx: clamp(u.x, -edge, edge), ly: u.y + 1.55 * sc, lz: u.z, fov: 32 }); };
    const WHISPERS = r.shuffle(['Is this a lobster?', 'That is my foot.', 'Only three. Honest.', 'Pass the custard.', 'It is moving.', 'Who has cold hands?', 'Mmmf.', 'Sorry, madam.', 'This one bit me.', 'More trousers!', 'Shh. Shhhh.', 'Is that your elbow?']);
    const amount = (c: number) => plural(c, d.one, d.many);

    // ---- one dish
    const serve = async (last: boolean) => {
      const first = turn === 0, choose = (first ? 5.3 : g.span(4.1, 4.4, 5)) + g.tough(1.3, 0, -0.9) + (last ? 0.5 : 0), light = first ? 1.2 : 1.25;
      phase = 'dark'; finalists = []; { const was = gs.map(q => q.k.a); g.during((_, t) => { const k = Math.min(1, t / 0.4); if (phase === 'dark' && H.lamp) gs.forEach((q, i) => { q.k.a = lerp(was[i]!, 0.04, k); }); return k >= 1; }); if (turn) g.play('deflate', { vol: 0.35 }); } for (const q of gs) { q.hist = []; q.n = 1; q.since = 0; q.stopped = false; q.gw = FULL; q.got = q.share = 0; q.st = 'stand'; if (q.k.skin === 'pants') q.k.wear('barrel'); }
      H.serve(d); H.lid = 1; H.lamp = 1; H.lantern = 1; g.play('bell'); g.play('whoosh', { delay: 0.1, vol: 0.5 }); H.butler.punch(0.2); w.look({ ...W, y: W.y + 0.3, z: W.z - P.d * 0.06, ly: W.ly + 0.4 }, 0.9); if (last) { w.punch(1); g.play('fanfare', { vol: 0.7 }); }
      deadline = g.ms + (light + choose) * 1000; const till = g.now + light + choose; for (const q of gs) scheme(q, g.now + (first ? 0.8 : 0.3), till);
      if (peek) { const l = r.shuffle(real.length > 1 ? real : gs); gs.forEach(q => { let i = l.indexOf(q); if (i < 0) i = r.int(0, l.length - 1); spied.set(q, l[(i + 1) % l.length]!); }); }
      g.pads(p => ({ k: 'custom', kind: 'loot', i: dishNo(d), max: MAX, end: deadline, st: 'dark', barrel: of.get(p)?.k.skin === 'barrel', foot: turn && of.has(p) ? foot(of.get(p)!) : undefined, peek: peek ? `${spied.get(of.get(p)!)?.p.name ?? 'Nobody'}: nothing yet` : undefined }));
      if (first) { g.hud.prompt('Fill your trousers!', both ? 'The fullest and the emptiest get caught.' : 'The fullest pair gets caught.'); g.later(light + 2.6, () => { g.hud.prompt(null); }); } else { if (turnCaught && turnShy) say('last', turnCaught.p, turnShy.p); if (last) g.later(2.4, () => say('swan')); }
      await g.wait(light); // out go the candles
      hide(); g.play('wind', { vol: 0.5 }); g.play('gasp', { vol: 0.5 }); H.lamp = 0; H.lantern = 0; g.sound.dip(0.22, 0.3); g.hud.timer(till); mine(); w.look({ ...W, z: W.z - P.d * 0.09, y: W.y - P.d * 0.02, ly: W.ly - P.d * 0.04 }, choose);
      let nextWalk = 0, nextNoise = 0.5, nextWord = 0.9, crash = r.range(2, 3.6), nextPeek = 0, said = last;
      await g.loop((_, t) => {
        const left = till - g.now;
        if (t > nextWalk && left > 0.9) { nextWalk = t + (n > 12 ? 0.12 : 0.22); const q = r.pick(gs); q.st = 'dark'; q.tx = clamp(q.x + r.range(-0.75, 0.75) * gap, 2 - P.half, P.half - 2); q.tz = q.z - r.range(0, 0.5) * P.deep; q.hop = Math.max(q.hop, 0.8); }
        if (t > nextNoise) { nextNoise = t + r.range(0.25, 0.7); g.play(r.pick(['paper', 'munch', 'splat', 'bubble', 'squeak', 'step', 'rattle', 'creak'] as const), { vol: 0.34, rate: r.range(0.7, 1.35), pan: r.range(-0.8, 0.8) }); }
        if (t > nextWord && left > 1.3) { nextWord = t + r.range(1.2, 1.9); const l = gs.filter(q => q.hop < 0.2), q = r.pick(l.length ? l : gs); w.tag(q.u, WHISPERS[cheat++ % WHISPERS.length]!, { c: '#4a4470', secs: 1.5, size: 1 }); }
        if (crash && t > crash) { crash = 0; g.play('crash', { vol: 0.7 }); w.shake(0.12); for (const q of gs) q.hop = Math.max(q.hop, r.range(0.5, 1)); if (!said) { said = true; say('dark'); } }
        if (peek && t > nextPeek) { nextPeek = t + 0.34; for (const [q, s] of spied) { const c = s.hist.length ? s.hist[s.hist.length - 1]!.n : 0; if (q.cap !== c) { q.cap = c; tell(q, { peek: `${s.p.name}: ${c ? amount(c) : 'nothing yet'}` }); } } }
        return left <= 0;
      });
      // ---- half a second in the dark, for thumbs whose news is still on the way
      phase = 'hush'; g.hud.timer(null); for (const q of gs) { q.st = 'stand'; w.tag(q.u, ' ', { secs: 0.01 }); } g.play('tock'); await g.wait(0.5);
      for (const q of gs) { const l = q.hist.filter(s => s.t <= deadline + 40), e = l[l.length - 1]; q.n = e ? e.n : 1; q.since = e ? e.t : 0; q.peak = Math.max(q.peak, q.n); }
      const luck = new Map(r.shuffle(gs).map((q, i) => [q, i])), byMost = [...gs].sort((a, b) => b.n - a.n || b.since - a.since || luck.get(a)! - luck.get(b)!), many = Math.min(n - 1, Math.ceil(n / 8) + (mean ? 1 : 0)), bad = byMost.slice(0, many), runner = byMost[many]!;
      const least = both ? [...byMost].reverse().filter(q => !bad.includes(q) && q !== runner) : [], thin = least.length ? least.filter(q => q.n === least[0]!.n).sort((a, b) => b.since - a.since || luck.get(a)! - luck.get(b)!)[0]! : null;
      const third = Math.max(0, ...byMost.slice(many + 1).map(q => q.n)), R = runner.n, F = (c: number) => (c - 1) / (MAX - 1), tied = bad.some(q => q.n === R);

      // ---- let there be light
      phase = 'lit'; H.lantern = 1; H.lamp = 0.42; g.play('pop', { rate: 0.6 }); g.play('sting', { vol: 0.7 }); g.sound.dip(0.35, 0.3); w.punch(0.6); w.look(W, 0.7); for (const q of gs) { q.u.punch(0.25); q.k.a = 0.04; } names(few ? undefined : 1.5); say('light'); g.ups({ st: 'lit', word: 'Look innocent!', sub: 'Wobble if you must' });
      await g.wait(0.35);
      const swell = last ? g.span(2.3, 2.7, 3.2) : g.span(1.6, 1.75, 2); let calm = 0, walked = false, near = 0; const pair = [...bad, runner]; let creakAt = 0;
      const gather = () => { walked = true; w.own = null; finalists = r.shuffle(pair); const m = finalists.length, full = 0.05 + F(R), zz = P.front + 3 * sc;
        // side by side with air between them, and exactly as wide as each other: level has to look level
        const H1 = Math.min(0.62 + full * 3, (P.half * (m > 3 ? 0.7 : m > 2 ? 0.8 : 0.88)) / m / sc), G = Math.max(2.7, 2 * H1 + 0.4) * sc; finalists.forEach((q, i) => { q.st = 'walk'; q.tx = (i - (m - 1) / 2) * G; q.tz = zz; q.ty = 0.05; q.gw = clamp((H1 - q.k.h0) / full, 0.8, 4); });
        // with few people the others look on through the gaps, so that nobody disappears behind a pair of trousers
        if (P.rows === 1) { const l = gs.filter(q => !pair.includes(q)).sort((a, b) => a.u.x - b.u.x), at = [[], [0], [-0.17, 0.17], [-0.95, 0, 0.95], [-0.95, -0.17, 0.17, 0.95]][m === 2 ? l.length : 9]; if (at) l.forEach((q, i) => { q.st = 'walk'; q.tx = at[i]! * G; q.tz = q.z; q.ty = q.y; }); }
        const hw = ((m - 1) / 2) * G + H1 * sc + 0.7, dd = (near = Math.max(hw / 0.476, 9 * sc)); w.look({ x: 0, y: dd * 0.19 + 0.7, z: zz + dd, lx: 0, ly: dd * 0.172, lz: zz, fov: 30 }, 0.9); for (const q of gs) if (!pair.includes(q)) w.untag(q.u); else w.tag(q.u, q.p.name, { c: q.p.c, size: 1.15 }); g.sound.dip(0.08, 0.6); };
      await g.loop((_, t) => {
        const k = clamp(t / swell), lv = 1 + (R - 1) * (1 - (1 - k) ** 1.7);
        for (const q of gs) { const c = Math.min(lv, q.n); q.k.a = 0.05 + F(c); if (!q.stopped && c >= q.n - 1e-6 && !pair.includes(q)) { q.stopped = true; q.k.punch(0.5); q.wig = 0; g.sound.ladder(calm++, n > 12 ? 0.3 : 0.55); if (few && !walked) w.tag(q.u, `${q.p.name}: ${q.n}`, { c: q.p.c }); } }
        if (t > creakAt) { creakAt = t + r.range(0.16, 0.34); g.play(r.chance(0.5) ? 'stretch' : 'creak', { vol: 0.4, rate: 0.8 + k * 0.6 + r.range(-0.1, 0.1) }); }
        if (!walked && ((lv >= Math.min(R - 0.01, third) && t > swell * 0.4) || k > 0.62)) gather();
        return k >= 1 && walked && t > swell;
      });
      await g.loop((_, t) => t > 0.9 || finalists.every(q => Math.hypot(q.u.x - q.tx, q.u.z - q.tz) < 0.1));

      // ---- level, and both creaking
      phase = 'level'; H.focus = P.front + 3 * sc; H.lamp = 0.24; g.sound.dip(0.02, 0.2); if (last) say('level'); if (tied) g.hud.toast('Level! Whoever moved last is caught.', '#8a3fd1', 2.4);
      const hold = last ? g.span(1.4, 2.1, 2.4) : 0.8; w.look({ fov: last ? 26.5 : 28.5 }, hold + 0.7); let cr = 0; await g.loop((_, t) => { if (t > cr) { cr = t + lerp(0.34, 0.14, t / hold); g.play('creak', { vol: 0.35 + t * 0.15, rate: 0.9 + t * 0.35 }); g.fx(finalists.map(q => q.p), { v: [30] }); } return t > hold; });
      // it was only a button
      const joker = r.chance(0.62) ? runner : r.pick(bad); g.play('pop', { rate: 1.4 }); g.play('gasp', { delay: 0.05 }); w.bits.burst('coin', joker.u.x, joker.k.belt, joker.u.z + 0.8, 1, { colours: ['#ffc61a'], speed: 5, up: 7, size: 0.5 }); joker.k.punch(1.6); joker.u.punch(0.35); for (const q of gs) if (q !== joker) q.u.jolt(0.2); await g.wait(last ? 0.95 : 0.5);
      // and now the other one tells the truth
      const f0 = bad.map(q => q.k.a), over = last ? 0.55 : 0.42; g.play('inflate', { rate: 0.9 }); runner.k.creak = 0; for (const q of bad) { q.u.mood = 'flail'; } finalists = bad.slice();
      await g.loop((_, t) => { const k = clamp(t / over); bad.forEach((q, i) => { q.k.a = lerp(f0[i]!, Math.max(f0[i]! + 0.16, 0.2 + F(q.n) * 1.22), k * k); }); for (const q of [runner]) for (const b of bad) { const dx = q.u.x - b.u.x, need = b.k.half + 0.35 * sc; if (Math.abs(dx) < need) q.tx = clamp(b.u.x + Math.sign(dx || 1) * need, -P.half * 0.9, P.half * 0.9); } runner.st = 'walk'; return k >= 1; });
      const sum = bad.reduce((s, q) => s + kilos(d, q.n), 0) + (thin ? kilos(d, thin.n) : 0), out = thin ? [...bad, thin] : bad, free = gs.filter(q => !out.includes(q)), each = free.length ? Math.round((sum * g.tough(0.9, 1, 1)) / free.length) : 0;
      phase = 'shake'; H.focus = 0; H.lamp = 1; if (last) w.slow = 0.4; g.play('bang'); g.play('crack'); g.sound.dip(1, 0.5);
      for (const q of out) {
        q.caught++; q.hurt = turn + 1; q.got = -1; if (!q.worst || q.n * d.kilo > q.worst.n * q.worst.d.kilo) q.worst = { n: q.n, d }; w.bits.burst('paper', q.u.x, q.k.belt - 0.3, q.u.z + 0.5, n > 16 ? 14 : 24, { colours: q.k.skin === 'barrel' ? ['#a8662f', '#c0803f', '#9aa3b2'] : [q.p.c, '#fff4dc'], speed: 8, up: 7, size: 0.42 }); w.bits.burst('bang', q.u.x, q.k.belt, q.u.z + 0.9, 1, { colours: ['#ffc61a'], speed: 0.1, up: 0, gravity: 0, life: 0.35, size: Math.min(3.1, 2.3 * sc) });
        q.k.wear('pants'); q.k.a = 0; q.st = 'held'; q.t = -0.3; q.tx = q.u.x; q.ty = q.y === undefined ? 0 : q === thin ? q.y : 0.05; q.vy = q.u.y; q.u.punch(0.5); g.later(0.72, () => g.moment(q.p, q.n * d.kilo)); w.tag(q.u, `${q.p.name}: ${out.length > 2 ? q.n : amount(q.n)}!`, { c: q.p.c, secs: out.length > 2 ? 2 : 2.6, size: out.length > 2 ? 1.1 : 1.35 });
        const keep = Math.round(kilos(d, q.n) * g.tough(0.25, 0, 0) * 1) + g.kind(q.p, 0, Math.round(kilos(d, q.n) * 0.3)); q.total += keep; tell(q, { st: 'caught', word: 'CAUGHT!', sub: `with ${amount(q.n)}`, foot: foot(q) });
      }
      w.shake(0.45); w.hitstop(0.1); g.play('laugh', { delay: 0.5 }); const who = out.find(q => folk.has(q.p)); if (who) say('caught', who.p, undefined, true);
      for (const q of free) { q.got = kilos(d, q.n); q.share = each; q.total += q.got + each; q.safe++; }
      if (last) { await g.wait(0.3); w.slow = 1; const b = bad[0]!, s = H.swan; s.visible = true; w.film(s); g.play('horn', { rate: 0.7 }); g.during((dt, t) => { const k = t / 1.5; s.position.set(lerp(b.u.x, -P.half * 1.1, k), 1.4 * sc + Math.sin(k * Math.PI) * 4.4 * sc, lerp(b.u.z + 0.6, b.u.z + 5, k)); s.rotation.z += dt * 4.5; s.scale.setScalar(0.5 + k * 0.7); if (k >= 1) { s.visible = false; g.play('splat', { rate: 0.6 }); g.play('crash', { vol: 0.5 }); } return k >= 1; }); }
      // ---- upside down it goes, and it rains
      if (n > 12) w.look({ x: 0, y: near * 0.19 + 1.4, z: P.front + 3 * sc + near * 1.03, lx: 0, ly: near * 0.172 + 1, lz: P.front, fov: 30 }, 0.45); else w.look({ ...W, z: W.z + (bad.length > 2 || n <= 6 ? 3.2 : 2) * sc, y: W.y + 0.3, ly: W.ly + (n > 6 ? 0.35 : 1.25) }, 0.45); for (const q of free) tell(q, { st: 'safe', word: 'Got away!', sub: `+${q.got} kilos${each ? `, and ${each} from the sky` : ''}`, foot: foot(q) });
      g.later(1.1, () => say('shake')); let rain = 0, tick = 0, swing = 0; const span = last ? 1.9 : 1.5, lucky = r.shuffle(free), count = clamp(free.length * 2, 12, 26);
      await g.loop((_, t) => {
        if (t > 0.65 && t < span) while (rain < count * clamp((t - 0.65) / (span - 0.9))) { const q = out[rain % out.length]!; if (q.st === 'held') toss(q, lucky.length ? lucky[rain % lucky.length]! : null); rain++; if (++tick % 2) g.play('whoosh', { vol: 0.18, rate: 1.4 }); }
        if (t > 0.7 && t > swing && t < span) { swing = t + 0.27; g.play('rattle', { vol: 0.5, rate: 1.1 }); for (const q of out) w.bits.burst('dot', q.u.x, q.u.y + 1.5 * sc, q.u.z + 0.4, 4, { colours: d.crumbs, speed: 3.4, up: 2, size: 0.24 }); }
        return t > span + 0.05;
      });
      for (const q of out) { q.st = 'fall'; q.vy = 2; } runner.st = 'stand'; for (const q of free) if (q.st === 'walk') q.st = 'stand';
      // what everybody has by now
      if (few) for (const q of gs) w.tag(q.u, `${q.p.name}: ${q.total} kg`, { c: q.p.c, secs: 1.9 }); else { const t3 = [...real].sort((a, b) => b.total - a.total).slice(0, 3); for (const q of t3) w.tag(q.u, `${q.p.name}: ${q.total} kg`, { c: q.p.c, secs: 1.9 }); }
      lastTop = bad[0]!.n; lastWin = runner.n; turnCaught = bad.find(q => folk.has(q.p)) ?? bad[0]!; turnShy = [...free].sort((a, b) => a.n - b.n)[0] ?? null; if (turnShy && !folk.has(turnShy.p)) turnShy = real.filter(q => q !== turnCaught).sort((a, b) => a.n - b.n)[0] ?? null;
      await g.wait(last ? 0.8 : 0.55);
    };
    let turnCaught: Guest | null = null, turnShy: Guest | null = null; const dishNo = (q: Dish) => ALL.indexOf(q.id);

    try {
      // ---- in they come
      names(few ? undefined : 4.2); g.play('curtain', { vol: 0.4 }); H.butler.mood = 'idle'; w.look(W, 2.1); await g.wait(0.7); g.play('bell', { vol: 0.7 }); await g.wait(0.5);
      for (turn = 0; turn < menu.length; turn++) { d = menu[turn]!; H.lid = 0; if (turn) { g.play('ding', { vol: 0.5 }); await g.wait(0.18); } await serve(turn === menu.length - 1); }

      // ---- the towers: everybody empties their trousers, and the same thing happens once more, upwards
      phase = 'end'; H.lamp = 1; H.lantern = 1; H.serve(null); H.lid = 1; w.own = null; finalists = []; hide(); g.sound.dip(0.5, 0.3);
      const order = g.rank(p => of.get(p)!.total), flat = [...gs].sort((a, b) => b.total - a.total || a.caught - b.caught), stars = [...flat.filter(q => folk.has(q.p)), ...flat.filter(q => !folk.has(q.p))].slice(0, Math.min(3, n)), best = stars[0]!, topKg = Math.max(1, best.total), low = 0.72 * stars[stars.length - 1]!.total, high = 2.6 * sc;
      for (const q of gs) { q.k.a = 0.04; q.st = 'stand'; } H.aside = 5.7 * sc + 0.8; g.ups({ st: 'end', word: 'Whose heap is biggest?', sub: 'Slide to cheer' });
      stars.forEach((q, i) => { q.st = 'top'; q.t = 0; q.x = q.u.x; q.y = q.u.y; q.z = q.u.z; q.tx = [0, -1, 1][i]! * 3.3 * sc; q.tz = P.tz + 0.85; q.ty = P.ty; heapUp.l.push({ q, x: q.tx, h: 0 }); }); g.play('jump'); w.look({ x: 0.9 * sc, y: P.ty + 3.4 * sc, z: P.tz + 14.5 * sc + 1, lx: 0.9 * sc, ly: P.ty + 2.5 * sc, lz: P.tz, fov: 32 }, 0.9); await g.wait(0.75); heapUp.on = true; g.play('roll', { vol: 0.8 }); let rung = 0; const done = new Set<Guest>();
      const T = g.span(1.6, 2, 2.4); await g.loop((_, t) => { const lv = lerp(low, topKg, smooth(t / T)); for (const s of heapUp.l) { const c = Math.min(lv, s.q.total); s.h = (Math.max(0, c - low) / Math.max(1, topKg - low)) * high; s.q.ty = P.ty + s.h; if (!done.has(s.q) && (lv >= s.q.total || t >= T)) { done.add(s.q); s.q.u.punch(-0.3); g.play(s.q === best ? 'coin' : 'thud'); w.tag(s.q.u, `${s.q.p.name}: ${s.q.total} kg`, { c: s.q.p.c, size: s.q === best ? 1.35 : 1 }); } } if (t * 9 > rung) g.sound.ladder(rung++, 0.45); return t > T + 0.05; });
      g.sound.dip(0.04, 0.05); await g.wait(0.4); best.wig = g.now + 9; g.play('win'); g.play('cheer'); g.sound.dip(1, 0.3); g.hit(best.u, 3, best.p.c); w.bits.confetti(0, P.ty + 7 * sc, P.tz + 3, 13, 150); H.bow = 1; for (const q of gs) if (q !== best) q.wig = g.now + 9; if (folk.has(best.p)) say('end', best.p, undefined, true);
      w.look({ z: P.tz + 13.4 * sc, ly: P.ty + 3.1 * sc, y: P.ty + 3.8 * sc }, 1.3); await g.wait(g.span(1.6, 2.4, 2.8));

      // ---- prizes
      const first = new Set([...order[0]!, best.p]), losers = real.filter(q => !first.has(q.p)), heavy = (q: Guest) => (q.worst ? q.worst.n * q.worst.d.kilo : 0) + q.caught * MAX * 1.2, sad = losers.filter(q => q.caught).sort((a, b) => heavy(b) - heavy(a))[0] ?? [...losers].sort((a, b) => a.total - b.total)[0];
      star = sad ?? null; const NUM = ['no', 'one', 'two', 'three', 'four', 'five', 'six'], times = (c: number) => (c === 1 ? 'once' : c === 2 ? 'twice' : `${NUM[c] ?? c} times`);
      const why = !sad ? '' : sad.worst ? (sad.caught > 1 ? r.pick([`Shaken out ${times(sad.caught)}. Owns the barrel now.`, `Caught ${times(sad.caught)}, last with a straight face`]) : sad.worst.n === 1 ? `Arrested over one ${sad.worst.d.one}` : r.pick([`${sad.worst.n} ${sad.worst.d.many} down the trousers. Swore it was three.`, `Exploded with ${sad.worst.n} ${sad.worst.d.many} on board`, `Hid ${sad.worst.n} ${sad.worst.d.many}. Not very well.`])) : r.pick([`Came to a banquet and left with ${sad.total} kilos`, 'Too polite for a royal buffet']);
      g.finish({ order, best: best.caught ? r.pick([`${best.total} kilos of supper, some of it in a barrel`, `Caught ${times(best.caught)}, and still left with ${best.total} kilos`]) : r.pick([`${best.total} kilos in the trousers, never caught`, `Walked out with ${best.total} kilos and an honest face`]), worst: sad ? { p: sad.p, why } : undefined, marks: { of: new Map(gs.map(q => [q.p, q.total])), say: c => `${Math.round(c)} kilos of supper` } });
    } finally { H.tidy(); }
  },
};
const ALL = ['sausage', 'trifle', 'jelly', 'lobster', 'cheese', 'swan'];
export default loot;
