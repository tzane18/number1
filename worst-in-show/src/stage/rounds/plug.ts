import * as THREE from 'three';
import { clamp, damp, lerp, plural, smooth } from '../../shared/rng';
import type { Game, Round } from '../game';
import { isHouse, type Player } from '../players';
import type { Prop } from '../world/kit';
import type { Puppet } from '../world/puppet';
import type { Shot } from '../world/world';
import { h } from '../ui/hud';
import { DOT, REGINALD } from '../../content/cast';
import { blame, GOOSE, leaders, nasties, PIANO, rider, rivals, slowed, trapJelly, type Nasty } from './_final';
import { BOTTOM, Bubbles, DUCKY, ELEPHANT, FOAM, FOOT, goggle, Grip, lump, MOUTH, room, type Room, rubberRing, second, solid, SQ, Trunk, vessel, VESSELS, WIG } from './_plug-set';

/**
 * Down the Plughole. A person is an angle and a distance from the hole. Hold to paddle outwards, let go to breathe.
 * Until two thirds of the way being swallowed is a trip through the pipes and back out of the tap. Then an elephant gets in, everybody is at the edge again,
 * the tap is shut, and from there on down is down. The last one left goes into the hole too, gets stuck, and that is the winner.
 */
/** how fast a boat moves outwards by paddling, and how fast calm water pulls it in */
const ROW = 2.5, PULL = 0.97, RIM = 10.9;

type St = 'swim' | 'cling' | 'slurp' | 'pipe' | 'fly' | 'gone' | 'show';
interface Swimmer {
  p: Player; u: Puppet; boat: THREE.Mesh; gold: boolean; house: boolean; sc: number;
  st: St; t: number; a: number; r: number; vr: number; hop: number; vhop: number; spin: number; owed: number;
  lung: { drain: number; fill: number; faint: number }; air: number; out: number; held: boolean; over: number;
  trips: number; faints: number; wakes: number; bump: number; k: number; stuck: number; wig: Prop | null; wigT: number; body: Puppet | null;
  /** a flight from here to there */ fx: number; fy: number; fz: number; ta: number; tr: number; dur: number; turns: number; on: Swimmer | null;
  zone: number; told: number; lump: THREE.Mesh | null; pw: number; ph: number; swam: number; lastR: number; /** how far out they have kept themselves lately, 0 to 1 */ merit: number;
}
interface State { R: Room; sc: number; ele: Prop; trunk: Trunk; foot: Prop; bum: Prop; duck: Prop; bubbles: Bubbles; hole2: THREE.Group | null; froth: Prop[]; judges: Puppet[] }
const states = new WeakMap<Game, State>(), px = (n: number) => `calc(${n} * var(--u))`;

/** the shape of the bath: how far the water reaches when it stands this high */
const reach = (Y: number) => { const p = [[0.2, 12.2], [-0.2, 11.7], [-1.5, 9.4], [-2.75, 6.4], [-4.1, 3.4]] as const; for (let i = 1; i < p.length; i++) if (Y >= p[i]![0]) return lerp(p[i]![1], p[i - 1]![1], clamp((Y - p[i]![0]) / (p[i - 1]![0] - p[i]![0]))) + 0.12; return 3.4; };
/** where everybody sees everything */
const wide = (n: number): Shot => { const d = n <= 6 ? 24.2 : n <= 14 ? 24.8 : 25.6; return { x: 0, y: 1.2 + d * 0.4, z: d, lx: 0, ly: 1, lz: -0.8, fov: 35 }; };

const plug: Round = {
  id: 'plug', final: true, name: 'Down the Plughole', how: 'Hold to paddle. Stay out of the hole!', mood: 'nerve', thumb: 'puff', min: 2, max: 40, secs: 76, music: 'chaos', light: 'day',
  editions: [
    { id: 'foam', name: 'The Bubble Bath', note: 'Foam hides the plughole between two gulps.' },
    { id: 'two', name: 'Two Plugholes', note: 'A second plughole is wandering about.' },
    { id: 'turn', name: 'The Other Way Round', note: 'Every gulp turns the whirlpool round.' },
  ],
  lines: {
    'plug.title': [{ w: 'R', t: 'The grand final. Kindly wash behind the ears.' }, { w: 'D', t: 'Who is ready for a relaxing bath?' }, { w: 'R', t: 'One bath. One hole. No dignity whatsoever.' }, { w: 'D', t: 'I brought my own towel!' }],
    'plug.pull': [{ w: 'R', t: 'Somebody has pulled the plug. Splendid.' }, { w: 'D', t: 'Was that chain important?' }, { w: 'R', t: 'The water is leaving. So may you.' }, { w: 'D', t: 'Oh look, it is turning!' }],
    'plug.gulp': [{ w: 'R', t: 'The pipes are groaning. Save your puff.' }, { w: 'D', t: 'That is not my tummy. That is the drain!' }, { w: 'R', t: 'It is about to swallow. Breathe in.' }, { w: 'D', t: 'Uh oh. The bath is hungry!' }],
    'plug.down': [{ w: 'R', t: 'The plumbing has accepted {p}!' }, { w: 'R', t: 'A long, thin farewell to {p}!' }, { w: 'R', t: '{p}, do mind the bends!' }, { w: 'D', t: 'Down we go! Wave to the pipes!' }, { w: 'D', t: 'That was a very rude noise.' }],
    'plug.faint': [{ w: 'R', t: '{p} has fainted in the crockery!' }, { w: 'R', t: 'Somebody wake up {p}!' }, { w: 'D', t: 'Feet up is not a swimming style!' }, { w: 'R', t: 'Out of puff. Out of ideas. {p}!' }],
    'plug.tap': [{ w: 'R', t: 'Freshly rinsed: {p}!' }, { w: 'D', t: 'Nice wig! Very clean!' }, { w: 'R', t: 'The tap returns {p}!' }, { w: 'D', t: 'Hot, cold, or relative?' }],
    'plug.elephant': [{ w: 'R', t: 'Good heavens. The bath is taken.' }, { w: 'D', t: 'She did ring the bell. Nobody answered!' }, { w: 'R', t: 'Make room. Make a great deal of room.' }],
    'plug.last': [{ w: 'R', t: 'The tap is shut. Down now means down.' }, { w: 'D', t: 'Last water! Paddle like you mean it!' }, { w: 'R', t: 'No more second rinses.' }],
    'plug.win': [{ w: 'R', t: 'The finest plug in the land: {p}!' }, { w: 'R', t: 'The bath is saved by {p}!' }, { w: 'R', t: 'A perfect fit. Our champion, {p}!' }],
  },

  set(g) {
    const w = g.world, n = g.players.length, tape = new THREE.Object3D(); let sea: Room['water'] | null = null;
    // a replay shows the water as it was then: how high, how wide and how deep travels on the tape as the place and size of an empty thing
    w.paint(() => { const q = sea; if (!q) return; if (w.replaying) { q.Y = tape.position.x; q.R = tape.position.y; q.hole = tape.position.z; q.deep = tape.scale.x; } else { tape.position.set(q.Y, q.R, q.hole); tape.scale.set(q.deep, 1, 1); } });
    w.set.add(tape); const R = room(w), sc = n <= 6 ? 1.55 : n <= 10 ? 1.36 : n <= 16 ? 1.14 : n <= 23 ? 0.97 : 0.84;
    const ele = w.prop(ELEPHANT, 12.6, -15.6, -4.6, -8.6, { res: 512 }), foot = w.prop(FOOT, 17, -5.6, 30, -2.6, { res: 512 }), bum = w.prop(BOTTOM, 11, -6.4, 40, -4.4, { res: 512 }), duck = w.prop(DUCKY, 8.6, -40, -1, -5, { res: 512 }); foot.mesh.visible = bum.mesh.visible = duck.mesh.visible = false; ele.sway = 0.012;
    const looks = [goggle(ele), goggle(duck)]; w.every((_, t) => { looks[0]!(Math.sin(t * 0.7) * 0.3 + 0.55, -0.35 + Math.sin(t * 1.1) * 0.3); looks[1]!(0.5, -0.2); });
    const trunk = new Trunk(), bubbles = new Bubbles(); w.set.add(trunk.mesh, bubbles.mesh); w.paint(dt => { trunk.draw(); bubbles.draw(dt); });
    // the judges have taken a sponge, on the edge
    const sponge = solid([[new THREE.BoxGeometry(5, 1.1, 1.7), '#ffd84a', 0, 0.55], ...[0, 1, 2, 3, 4, 5, 6].map((i): [THREE.BufferGeometry, string, number, number, number] => [new THREE.SphereGeometry(0.17 + (i % 3) * 0.05, 8, 6), '#e0a91c', -2.1 + i * 0.7, 0.3 + (i % 2) * 0.45, 0.82])], 0.95); w.add(sponge, 8.6, 2.6, -9.2);
    const judges = [REGINALD, DOT].map((d, i) => { const u = w.extra(d, i ? '#f062a6' : '#24305e'); u.scale = 1.05; u.place(7.5 + i * 2.3, 3.6, -9); u.mood = 'sit'; u.face = -1; return u; });
    let hole2: THREE.Group | null = null; if (g.edition === 'two') { hole2 = second(); hole2.visible = false; w.add(hole2, 0, 0, 0); }
    const froth: Prop[] = []; if (g.edition === 'foam') for (let i = 0; i < 9; i++) froth.push(w.prop(FOAM, 2.7, 0, -50, 0, { res: 192 }));
    sea = R.water; w.film(tape, R.water.mesh, ele.mesh, duck.mesh); states.set(g, { R, sc, ele, trunk, foot, bum, duck, bubbles, hole2, froth, judges });
    w.look({ x: -7.5, y: 9.6, z: 6, lx: -15, ly: 5.8, lz: -8.6, fov: 34 }, 0);
  },

  async play(g) {
    const S = states.get(g)!, { R, sc, ele, trunk } = S, w = g.world, W = R.water, r = g.rng, ed = g.edition, N = g.players.length, all = g.players, main = wide(N);
    const K = g.span(0.5, 1, 1.55), T_A = 24.5 * K, T_L = clamp((N - 2) * 2.3 + 5, 14, 18.5) * g.span(0.5, 1, 1.4), brisk = g.span(0.72, 1, 1.1);
    /** one real person against the house: the house tires a little sooner when it gets serious */ const alone = all.filter(p => !isHouse(p)).length === 1 && N > 1 ? 1.05 : 1, champs = new Set(leaders(g)), real = new Set(rivals(g)), named = N <= 12;

    // ------------------------------------------------------------ everybody into something that floats
    const kinds = r.shuffle(VESSELS), seats = r.shuffle(all), sw: Swimmer[] = all.map(p => {
      const i = seats.indexOf(p), u = g.puppet(p), gold = champs.has(p), boat = vessel(gold ? 'duck' : kinds[i % kinds.length]!, p.c); w.set.add(boat); u.scale = sc; u.mood = 'sit'; boat.scale.setScalar(sc);
      const lung = { drain: g.tough(4.4, 3.5, 2.8) * g.kind(p, 1, 1.25), fill: g.tough(2.1, 2.6, 2.9), faint: g.tough(2.4, 4, 4.8) * g.kind(p, 1, 0.65) };
      return { p, u, boat, gold, house: g.extra(p), sc, st: 'swim', t: 0, a: Math.PI / 2 + ((i + 0.5) / N) * Math.PI * 2, r: RIM - 0.4, vr: 0, hop: 0, vhop: 0, spin: 0, owed: 0, lung, air: 1, out: 0, held: false, over: 0, trips: 0, faints: 0, wakes: 0, bump: 0, k: 0, stuck: 0, wig: null, wigT: 0, body: null, fx: 0, fy: 0, fz: 0, ta: 0, tr: 0, dur: 1, turns: 0, on: null, zone: -1, told: 0, lump: null, pw: u.w, ph: u.h, swam: 0, lastR: RIM, merit: 0.5 };
    });
    const of = new Map(sw.map(s => [s.p, s])), lumps = Array.from({ length: Math.min(12, N) }, () => { const m = lump(); m.visible = false; w.set.add(m); return m; }), wigs = Array.from({ length: Math.min(9, N) }, () => { const q = w.prop(WIG, 1.25, 0, -60, 0, { res: 128 }); q.mesh.visible = false; return q; }), grips = [0, 1, 2].map(() => { const q = new Grip(); w.set.add(q.mesh); return q; });

    // ------------------------------------------------------------ the state of the water
    let phase: 'bob' | 'play' | 'wave' | 'last' | 'duel' | 'end' = 'bob', began = 0, lastAt = 0, dir = ed === 'turn' && r.chance(0.5) ? -1 : 1, flow = 0, whirl = 0.06, pull = 0, rim = RIM, quiet = 0, blocked = 0, nextOut = 0, tapAt = 0;
    const G = { st: 'calm' as 'calm' | 'groan' | 'gulp', t: 4.6 * Math.max(0.8, K), n: 0, big: 1, len: 2.3 }, gone: Swimmer[] = [];
    let said = -9; const say = (key: string, p?: Player, gap = 5) => { if (g.now - said < gap) return; said = g.now; void g.say(key, p ? { p } : {}).catch(() => {}); };
    const alive = () => sw.filter(s => s.st !== 'gone' && s.st !== 'slurp' && !(s.st === 'cling' && phase !== 'play'));
    const spot = (s: Swimmer) => ({ x: Math.cos(s.a) * s.r, y: W.at(s.r), z: Math.sin(s.a) * s.r * SQ });
    const edge = () => W.hole + 0.12, close = (s: Swimmer) => clamp((s.r - edge()) / Math.max(1, rim - edge()));
    const name = (s: Swimmer, secs?: number, size = 1) => w.tag(s.u, s.p.name, { c: s.p.c, secs, size });
    const pan = (x: number) => clamp(x / 14, -0.8, 0.8);

    // ------------------------------------------------------------ thumbs. The phone runs the lungs itself, exactly as in the Derby
    const words = (s: Swimmer) => s.st === 'gone' ? { label: 'SUCK!', rest: 'when it gulps', tone: '#8a3fd1', note: 'Pull them all down!', free: false } : s.st === 'pipe' ? { label: 'SQUEEZE!', rest: 'hold to go faster', tone: '#b4602c', note: 'You are in the pipes', free: true } : null;
    g.pads(p => { const s = of.get(p)!; return { k: 'custom', kind: 'plug', label: 'PADDLE!', rest: 'let go to breathe', ...s.lung, lock: true, tone: '#0f7f8c', note: 'Stay out of the hole!' }; });
    const tell = (s: Swimmer, up: Record<string, unknown>) => { if (!s.p.bot) g.up(s.p, up); };
    const setAir = (s: Swimmer, v: number) => { if (s.out > 0) return; s.air = clamp(v, 0.08, 1); tell(s, { air: +s.air.toFixed(2) }); };
    /** awake again before the time is up, and the phone knows it */
    const rouse = (s: Swimmer, v: number) => { if (s.out > 0) { s.out = 0; s.wakes++; } s.air = v; tell(s, { wake: s.wakes, air: +v.toFixed(2) }); };
    const faint = (s: Swimmer) => {
      if (s.out > 0) return; s.out = s.lung.faint; s.air = 0; s.held = false; s.over = 0; if (s.st !== 'swim' || phase === 'end') return; s.faints++; /* not right at the hole: the replay would follow their feet down under the bath */ if (s.r > edge() + 2) g.moment(s.p, 1); g.play('deflate', { vol: 0.5, pan: pan(s.u.x) }); g.play('boing', { vol: 0.4, rate: 0.8 }); s.u.punch(-0.3); name(s, named ? undefined : 2.4); if (phase !== 'duel') say('plug.faint', s.p, 7);
    };
    g.onInput = (p, i) => {
      const s = of.get(p); if (!s || p.pad?.k !== 'custom' || p.pad.lock || typeof i.v !== 'number') return;
      const q = g.now - i.t! / 1000, late = q < 0.004 ? 0 : Math.min(q, 0.5), rows = s.st === 'swim' || s.st === 'cling';
      if (i.v === 1) { if (s.out > 0 && s.out < 0.7) { s.out = 0; s.air = 1; } if (!s.held && s.out <= 0) { s.air = Math.max(0.02, s.air - late / s.lung.drain); if (rows) s.owed += ROW * late; } s.held = true; }
      else if (i.v === 0) { if (s.held && s.out <= 0) { s.air = Math.min(1, s.air + late / s.lung.drain + late / s.lung.fill); if (rows) s.owed -= ROW * late; } s.held = false; }
      else { if (rows) s.owed -= ROW * late; faint(s); s.out = Math.max(0.1, s.out - late); s.held = false; }
    };
    const heed = new Map<Swimmer, { st: string; yes: boolean }>();
    g.botPlay = (p, dt, send) => {
      const s = of.get(p), b = p.bot; if (!s || !b || p.pad?.k !== 'custom') return false; if (p.pad.lock) return true; const t = g.ms, press = (on: boolean) => { if (on !== s.held) send({ v: on ? 1 : 0, t }); };
      if (s.out > 0) { b.t = r.range(0.1, 0.5); return true; } b.t -= dt;
      if (s.st === 'pipe') { if (b.t <= 0) { b.t = r.range(0.4, 1); press(r.chance(0.8)); } return true; }
      if (s.held && s.air <= 0.012 && s.st !== 'fly') { send({ v: 2, t }); return true; }
      if (s.st === 'gone') { if (b.t <= 0) { b.t = r.range(0.1, 0.4); press(G.st === 'gulp' && s.air > 0.1); } return true; }
      if (b.t > 0) return true; b.t = 0.08 + (1 - b.speed) * 0.3 + r.range(0, 0.12); /* do they listen to the pipes this time? the better ones nearly always do */ let q = heed.get(s); if (!q || q.st !== G.st) heed.set(s, q = { st: G.st, yes: G.st === 'gulp' && q ? q.yes : r.next() < clamp((b.skill - 0.15) / 0.6) }); const wise = phase === 'duel' ? b.skill > 0.42 : q.yes, k = close(s); if (b.plan < -1 || b.plan > 1) b.plan = 0;
      if (phase === 'duel' && wise) { if (s.held ? s.air < 0.05 + (1 - b.skill) * 0.12 : s.air > 0.3) press(!s.held); return true; }
      if (s.held) { if (s.air < b.plan || (wise && G.st === 'groan' && s.air < 0.85 && k > 0.2) || (wise && G.st === 'calm' && k > 0.94 && s.air < 0.8)) { press(false); b.plan = r.range(-0.12, 0.16) * (1.3 - b.skill) + (1 - b.nerve) * 0.07 + 0.05; } }
      else if (G.st === 'gulp' ? s.air > 0.2 : wise && G.st === 'groan' ? k < 0.12 && s.air > 0.6 : s.air > (k < 0.25 ? 0.4 : 0.5 + b.skill * 0.35)) if (k < 0.97 || G.st === 'gulp') press(true);
      return true;
    };

    // ------------------------------------------------------------ arms and legs that go wherever they are wanted
    type V3 = [number, number, number]; const insides = (u: Puppet) => u as unknown as { tips: { x: number; y: number; z: number }[]; uni: { uSize: { value: THREE.Vector2 } } };
    const reachFor = (u: Puppet, i: number, [wx, wy, wz]: V3) => { const piv = u.legLen * 0.86 + u.h * 0.42, X = (wx - u.x) / u.scale, Y = (wy - u.y) / u.scale - piv, c = Math.cos(u.spin), s = Math.sin(u.spin), t = insides(u).tips[i]!; t.x = X * c + Y * s; t.y = -X * s + Y * c + piv; t.z = (wz - u.z) / u.scale; };
    /** long and thin like spaghetti: 1 is as drawn */
    const noodle = (s: Swimmer, k: number) => { const u = s.u; u.h = s.ph * k; u.w = s.pw / Math.pow(k, 0.62); insides(u).uni.uSize.value.set(u.w, u.h); };
    /** hang somebody between the edge and the deep */
    const hang = (s: Swimmer, k: number, grip: Grip | null, one = false) => {
      const u = s.u, h = W.hole, ex = Math.cos(s.a) * (h + 0.1), ez = Math.sin(s.a) * (h + 0.1) * SQ, ey = W.at(h + 0.5) + 0.12, long = 1 + k * 1.15, wob = Math.sin(g.now * 21) * 0.04 * (1 + k); noodle(s, long); u.mood = 'freeze'; u.face = 1; u.turn = 0;
      // the head stays near the edge, the feet are already on their way
      const tx = ex * 0.62, ty = ey + 0.35 * s.sc - k * 0.35, dx = ex * 0.5 + wob * 2, L = u.tall * 0.98; u.spin = Math.atan2(-dx, L * 0.9) + wob; const piv = (u.legLen * 0.86 + u.h * 0.42) * s.sc, up = L - piv; u.x = tx - -Math.sin(u.spin) * up; u.y = ty - Math.cos(u.spin) * up - piv; u.z = ez * 0.55; u.vx = u.vy = u.vz = 0;
      const gap = 0.5 * s.sc, A: V3 = [ex - gap, ey, ez + 0.05], B: V3 = [ex + gap, ey, ez + 0.05]; if (one) { B[0] = ex + gap * 0.4 + Math.sin(g.now * 9) * 0.5; B[1] = ey + 1.5; }
      reachFor(u, 2, A); reachFor(u, 3, B); const f = g.now * 13, foot = (q: number): V3 => [u.x + dx * -0.2 + Math.cos(f + q) * 0.35, u.y + 0.1 + Math.sin(f + q) * 0.25, u.z + 0.1]; reachFor(u, 0, foot(0)); reachFor(u, 1, foot(3));
      const left = Math.ceil((1 - k) * 8); grip?.set(A[0], A[1], A[2], one ? A[0] : B[0], one ? A[1] : B[1], B[2], s.sc * 1.05, one ? Math.max(0, Math.min(8, left)) : left, g.now); return left;
    };

    // ------------------------------------------------------------ being swallowed, and coming back
    const freeGrip = () => grips.find(q => !q.mesh.visible) ?? null, holds = new Map<Swimmer, Grip>(), fingers = new Map<Swimmer, number>();
    const drop = (s: Swimmer) => { const q = holds.get(s); if (q) { q.mesh.visible = false; holds.delete(s); } fingers.delete(s); };
    const cling = (s: Swimmer) => { s.st = 'cling'; s.t = 0; s.r = edge(); if (s.out > 0) rouse(s, 0.6); const q = freeGrip(); if (q) holds.set(s, q); g.play('squeak', { vol: 0.6, pan: pan(s.u.x) }); g.play('gasp', { vol: 0.35 }); name(s, named ? undefined : 3); g.fx(s.p, { m: 'HOLD ON!', v: [40, 30, 40, 30, 40], ms: 800 }); };
    const slurp = (s: Swimmer) => {
      drop(s); fedAt = g.now; tell(s, { free: true }); s.st = 'slurp'; s.t = 0; s.boat.visible = false; s.fx = s.u.x; s.fy = s.u.y; s.fz = s.u.z; const q = r.range(0.42, 0.62);
      g.play('deflate', { rate: q, vol: 0.9 }); g.play('bubble', { rate: q, vol: 1 }); g.play('splash', { rate: 0.6, vol: 0.5, delay: 0.15 }); g.play('munch', { rate: 0.5, vol: 0.5, delay: 0.3 }); w.bits.burst('drop', 0, W.Y - 0.2, 0, 14, { colours: ['#d6fbf4', '#55cfd4', '#ffffff'], up: 8, speed: 3 }); w.shake(0.12); w.punch(0.25);
      g.fx(s.p, { m: 'SLURP!', sub: phase === 'last' || phase === 'duel' ? 'Down you go' : 'Enjoy the pipes', f: '#1c3a44', v: [160, 40, 60], s: 'hurt', ms: 1200 }); say('plug.down', s.p, 6);
    };
    const land = (s: Swimmer) => {
      const u = s.u; s.st = 'swim'; s.r = s.tr; s.a = s.ta; s.t = 0; rouse(s, 1); s.vr = 0; s.hop = 0; s.vhop = 1.6; s.zone = -1; s.boat.visible = true; u.punch(-0.4); w.bits.burst('drop', u.x, W.at(s.r) + 0.3, u.z, N > 14 ? 9 : 16, { colours: ['#d6fbf4', '#8fe3e2', '#ffffff'], up: 6, speed: 4 }); g.play('splash', { vol: 0.6, pan: pan(u.x) });
      tell(s, { free: false, label: 'PADDLE!', rest: 'let go to breathe', note: '' });
      if (s.on && s.on.st === 'swim') { const v = s.on; v.vhop = 3.4; v.r = Math.max(edge() + 0.8, v.r - 0.7); setAir(v, v.air - 0.12); v.u.punch(-0.5); g.play('boing', { vol: 0.6 }); g.fx(v.p, { m: 'OOF!', sub: `${s.p.name} landed on you`, v: [70], ms: 1000 }); } s.on = null;
    };
    const launch = (s: Swimmer, from: { x: number; y: number; z: number }, a: number, rr: number, dur: number, turns: number) => { s.st = 'fly'; s.t = 0; s.fx = from.x; s.fy = from.y; s.fz = from.z; s.ta = a; s.tr = rr; s.dur = dur; s.turns = turns; noodle(s, 1); s.u.scale = s.sc; s.u.visible = true; /* the wave also fetches those who are just inside the hole, and those cannot be seen */ };
    const sneeze = (s: Swimmer) => {
      if (s.lump) { s.lump.visible = false; s.lump = null; } const l = sw.filter(q => q.st === 'swim' && Math.abs(q.r - 6.5) < 3.4), v = l.length ? r.pick(l) : null, om = whirl * dir * Math.pow(11 / 6.5, 0.55), rr = lerp(edge(), rim, 0.56);
      s.on = v; launch(s, MOUTH, v ? v.a + om * 1.05 : 0.4 + r.range(-0.4, 0.7), rr, 1.05, 1); s.wig = wigs.find(q => !q.mesh.visible) ?? null; if (s.wig) { s.wig.mesh.visible = true; s.wigT = 5.5; } s.u.place(MOUTH.x, MOUTH.y - 1, MOUTH.z); g.later(0.95, () => { if (phase === 'play') g.moment(s.p, 1.3 + s.trips * 0.1); }); /* a replay starts most of a second before its moment, and nobody wants to look at a pipe */
      g.play('horn', { rate: 0.7, vol: 0.55 }); g.play('pop', { vol: 0.9 }); g.play('whoosh', { vol: 0.6 }); w.bits.burst('puff', MOUTH.x, MOUTH.y, MOUTH.z + 0.5, 14, { colours: ['#ffffff', '#ffd3df', '#d6fbf4'], speed: 6, size: 0.5 }); w.shake(0.14); name(s, named ? undefined : 3); say('plug.tap', s.p, 8);
    };

    // ------------------------------------------------------------ one step
    /** a drain that has had nobody for a while pulls harder, but only at whoever is nearest: the trip through the pipes is the best thing here, and nobody should miss it */ const prey = new Set<Swimmer>(); let hungry = 0, fedAt = 0, preyAt = 0, taken = false, pipeK = 0;
    let gurgle = 0, chooseAt = 0, tagAt = 0, turnV = dir, foamK = 1, h2a = 1, h2on = 0, lift = 0, coughAt = 0;
    const suckers = () => { if (!gone.length) return 0; let q = 0; for (const s of gone) if (s.held && s.out <= 0) q++; return q / gone.length; };
    const groan = (len = 1.35) => { G.st = 'groan'; G.t = len; g.play('creak', { rate: 0.5, vol: 0.9 }); g.play('growl', { rate: 0.55, vol: 0.8 }); g.play('rattle', { rate: 0.7, vol: 0.7, delay: 0.3 }); for (const s of sw) if (s.st === 'swim') tell(s, { note: 'Groaning pipes! Save your puff!' }); g.fx(all.filter(p => of.get(p)!.st !== 'gone'), { v: [25, 50, 25, 50, 25, 50, 25] }); if (G.n < 2 && phase === 'play') g.hud.prompt('The pipes are groaning!', 'Save your puff', true); else say('plug.gulp', undefined, 9); };
    const gulp = () => {
      G.st = 'gulp'; G.n++; const x = phase === 'last' ? clamp((g.now - lastAt) / T_L) : 0; G.t = G.len = (phase === 'last' ? lerp(2.2, 3.6, x) : g.tough(1.9, 2.3, 2.7)) * (G.big > 1 ? 1.4 : 1); if (ed === 'turn') { dir = -dir; g.play('whoosh', { rate: 0.6 }); }
      g.play('bubble', { rate: 0.45, vol: 1 }); g.play('deflate', { rate: 0.38, vol: 0.8 }); g.play('drum', { rate: 0.6, vol: 0.9 }); w.shake(0.22); for (const s of sw) if (s.st === 'swim') tell(s, { note: 'GULP! PADDLE!' }); else if (s.st === 'gone') tell(s, { note: 'NOW! SUCK!' }); g.fx(all, { v: [120] });
      if (G.n <= 2 && phase === 'play') g.hud.prompt('GULP! PADDLE!', undefined, true);
    };
    const water = (dt: number) => {
      const x = phase === 'last' ? clamp((g.now - lastAt) / T_L) : 0; let want = 0;
      if (phase === 'play' || phase === 'last') {
        if (blocked <= 0) G.t -= dt;
        if (G.st === 'calm' && G.t <= 0) groan(G.big > 1 ? 0.8 : 1.35); else if (G.st === 'groan' && G.t <= 0) gulp();
        else if (G.st === 'gulp' && G.t <= 0) { G.st = 'calm'; G.big = 1; G.t = phase === 'last' ? lerp(2.6, 0.7, x) : 4.7; g.hud.prompt(null); for (const s of sw) if (s.st === 'swim' || s.st === 'gone') { s.zone = -1; tell(s, { note: s.st === 'gone' ? 'Get your puff back' : '' }); } }
        const base = PULL * (phase === 'play' ? 1.1 + clamp((N - 10) / 20) * 0.12 : 1) * g.tough(0.85, 1, 1.1) * (phase === 'play' ? lerp(0.6, 1.14, clamp((g.now - began) / 6)) : g.span(1.45, 1, 1) * (0.8 + x * 0.7) * (1 + clamp((N - 10) / 20) * 0.22)); want = base * (G.st === 'gulp' ? (phase === 'last' ? 2.4 : 3) * G.big * (1 + 0.3 * suckers()) : 1); if (blocked > 0) want = -0.35;
      }
      pull = damp(pull, want, G.st === 'gulp' ? 7 : 5, dt); const run = phase === 'bob' ? 0.05 : phase === 'end' ? quiet : blocked > 0 ? 0.1 : (0.4 + x * 0.35) * (G.st === 'gulp' ? 1.9 : 1) * (phase === 'duel' ? 2 : 1); whirl = damp(whirl, run, 2.2, dt); turnV = damp(turnV, dir, 2, dt); W.turn += whirl * turnV * dt * 1.5; W.suck += (Math.max(0, pull) * 0.1 + (phase === 'duel' ? 0.2 : 0)) * dt;
      flow = damp(flow, phase === 'bob' ? 0 : blocked > 0 ? 0.12 : G.st === 'gulp' ? 2.7 : 1.5, 3, dt); if (phase !== 'end') W.deep = flow;
      if (phase === 'last' || phase === 'duel') { W.Y = lerp(0, -2.5, phase === 'duel' ? 1 : smooth(x)); W.R = reach(W.Y); rim = W.R - 1.05 * sc - 0.1; } else if (phase !== 'end') { W.R = 11.9; rim = RIM; }
      // needle and pipes
      const m = clamp(pull / (PULL * 4.2)), jit = G.st === 'groan' ? Math.sin(g.now * 60) * 0.05 : G.st === 'gulp' ? Math.sin(g.now * 47) * 0.03 : 0; R.needle.rotation.z = damp(R.needle.rotation.z, 2.05 - (G.st === 'groan' ? 0.55 : m * 0.95 + 0.05) * 4.1, 9, dt) + jit; R.gauge.rotation.z = jit; R.pipes.position.set(jit * 0.9, jit * 0.5, 0); R.gauge.scale.setScalar(0.82 + Math.abs(jit));
      gurgle -= dt; if (gurgle <= 0 && phase !== 'bob' && phase !== 'end') { gurgle = phase === 'duel' ? 0.42 : G.st === 'gulp' ? 0.4 : 1.5; g.play('bubble', { rate: G.st === 'gulp' || phase === 'duel' ? r.range(0.4, 0.55) : r.range(0.6, 0.8), vol: phase === 'duel' ? 0.8 : G.st === 'gulp' ? 0.6 : 0.25 }); }
      if (W.wave) { W.wt += dt * 15; W.wave = Math.max(0, W.wave - dt * 1.3); }
    };

    const paddle = (s: Swimmer) => s.held && s.out <= 0 && s.air > 0;
    const swim = (s: Swimmer, dt: number, real: number) => {
      // lungs, in real time, like the ones on the phone
      if (s.out > 0) { s.out -= real; s.air = 0; if (s.out <= 0) { s.air = 1; s.out = 0; } } else if (s.held) { s.air = Math.max(0, s.air - real / s.lung.drain); if (s.air <= 0) { s.over += real; if (s.over > 0.7) faint(s); } } else { s.over = 0; s.air = Math.min(1, s.air + real / s.lung.fill); }
      /* a stroke against the gulp is worth nearly twice as much as one in calm water: whoever has saved some puff for it shoots outwards, and everybody can see that */ const row = paddle(s) ? ROW * (phase === 'duel' ? 1 : G.st === 'gulp' ? 1.65 : 0.84) * lerp(0.97, 1.03, clamp((s.p.body.stride - 0.82) / 0.38)) * g.kind(s.p, 1, 1.06) : 0;
      let v: number;
      const tired = alone > 1 && isHouse(s.p) ? alone : 1; if (phase === 'duel') v = s.t < 0 ? 0 : (row ? -0.5 : -1.65) * tired * g.span(1.35, 1, 1); else { let c = pull * (s.gold ? 0.92 : 1); if (c > 0) c *= lerp(1.18, 0.84, close(s)); if (phase === 'play' && pull > 0 && prey.has(s)) c *= 1 + hungry; if (phase === 'last' && pull > 0) c *= (hurry < 1 || low.has(s) ? hurry : 1) * (s.house && crowd ? 1.35 : tired); v = row - c; }
      s.vr = damp(s.vr, v, 9, dt); s.r += s.vr * dt; if (s.owed) { const q = s.owed * Math.min(1, real * 6); s.r += q; s.owed -= q; if (Math.abs(s.owed) < 0.004) s.owed = 0; } if (s.r > rim) s.r = damp(s.r, rim, 8, dt);
      s.a += whirl * turnV * Math.pow(11 / Math.max(s.r, 2), 0.55) * dt * (phase === 'duel' ? 0.75 : 1); s.bump -= dt; s.swam += dt; s.merit = damp(s.merit, close(s), 0.16, dt);
      s.vhop -= 13 * dt; s.hop = Math.max(0, s.hop + s.vhop * dt); if (s.hop <= 0 && s.vhop < 0) s.vhop = 0;
    };
    /** how much harder it pulls when the end is late */ let hurry = 1; /** the two or three who are nearest to the hole: only they feel it */ const low = new Set<Swimmer>();
    const seat = (s: Swimmer, dt: number) => {
      const u = s.u, q = spot(s), near = clamp((5 - s.r) / 3), bob = Math.sin(g.now * 2.3 + s.a * 3) * 0.06, w0 = whirl * turnV * Math.pow(11 / Math.max(s.r, 2), 0.55) * s.r; s.spin = damp(s.spin, s.out > 0 ? Math.PI * 0.94 : 0, 7, dt); const pad = paddle(s);
      u.x = q.x; u.z = q.z; u.y = q.y + bob + s.hop + (s.out > 0 ? 0.42 * s.sc : 0.06); u.vx = -Math.sin(s.a) * w0 * 0.6 + (pad ? Math.cos(s.a) * 4.5 : 0); u.vz = 0; u.vy = 0; const f = pad ? Math.cos(s.a) : -Math.sin(s.a) * turnV; if (Math.abs(f) > 0.25) u.face = f > 0 ? 1 : -1;
      u.spin = s.spin + (s.out > 0 ? Math.sin(g.now * 3 + s.a) * 0.16 : near * -Math.cos(s.a) * 0.22); u.scale = s.sc; u.mood = s.out > 0 ? 'dizzy' : pad ? 'run' : close(s) < 0.16 ? 'flail' : cheerT > 0 ? 'cheer' : 'sit';
      s.boat.position.set(q.x, q.y + bob + s.hop, q.z); s.boat.rotation.set(near * Math.sin(s.a) * 0.2, (s.out > 0 ? g.now * 1.5 : 0) + (Math.abs(f) > 0.25 ? 0 : 0), near * -Math.cos(s.a) * 0.2 + Math.sin(g.now * 1.9 + s.a) * 0.04); s.boat.scale.set(s.sc * (u.face < 0 ? -1 : 1), s.sc, s.sc);
      if (pad && r.chance(dt * (N > 14 ? 1.4 : 4))) w.bits.burst('drop', q.x - Math.cos(s.a) * s.sc, q.y + 0.2, q.z + 0.5 * s.sc, 2, { colours: ['#ffffff', '#d6fbf4'], up: 3.4, speed: 1.6, size: 0.2, life: 0.6 });
    }; let cheerT = 0;
    const jostle = (dt: number) => { const beat60 = Math.min(3, dt * 60);
      const l = sw.filter(s => s.st === 'swim' && s.hop < 0.6), D = 1.95 * sc * (phase === 'last' ? 0.9 : 1);
      for (let i = 0; i < l.length; i++) for (let j = i + 1; j < l.length; j++) { const a = l[i]!, b = l[j]!, m = Math.max(1.6, (a.r + b.r) / 2); let da = (a.a - b.a) % (Math.PI * 2); if (da > Math.PI) da -= Math.PI * 2; if (da < -Math.PI) da += Math.PI * 2; const along = da * m, d = Math.hypot(along, a.r - b.r); if (d >= D) { if (d < D * 2.1) { const q = ((along >= 0 ? 1 : -1) * (D * 2.1 - d) * (N > 6 ? 0.03 : 0.014) * beat60) / m; a.a += q; b.a -= q; } continue; }
        const push = (D - d) * 0.13, sg = along >= 0 ? 1 : -1, up = a.r >= b.r ? a : b; if (up.r < rim * 0.8) up.r += push * (phase === 'last' ? (N > 14 ? 2 : 1.2) : 0.5); const wa = b.p.body.heft / (a.p.body.heft + b.p.body.heft); a.a += (sg * push * 2 * wa) / m; b.a -= (sg * push * 2 * (1 - wa)) / m;
        if (d < D * 0.82 && a.bump <= 0 && b.bump <= 0 && phase === 'play') { a.bump = b.bump = 2.6; for (const s of [a, b]) { setAir(s, s.air - 0.07); s.u.jolt(0.12); s.vhop = Math.max(s.vhop, 1.1); } if (r.chance(0.5)) g.play('thud', { vol: 0.22, rate: 1.3, pan: pan(a.u.x) }); } }
    };
    const actor = (s: Swimmer, dt: number, real: number) => {
      const u = s.u; s.t += dt;
      if (s.wig) { s.wigT -= dt; const m = s.wig.mesh, h = u.toWorld(0, u.legLen * 0.5 + u.h * 0.8, 0.14, { x: 0, y: 0, z: 0 }), k = s.sc * clamp(s.wigT * 2); m.position.set(h.x, h.y, h.z); m.rotation.z = u.spin; m.scale.set(k * Math.max(0.8, u.w), k, 1); if (s.wigT <= 0 || s.st === 'gone' || s.st === 'pipe') { m.visible = false; s.wig = null; } }
      if (s.st === 'swim') { swim(s, dt, real); seat(s, dt); }
      else if (s.st === 'cling') {
        const lim = phase === 'last' ? 1.15 : 1.5, back = Math.sin(s.a) < -0.2; if (!back) { s.a += whirl * turnV * 2.4 * dt; if (s.t > 0.3) s.t = 0.3; } if (s.held && s.out <= 0) s.air = Math.max(0, s.air - real / s.lung.drain); else s.air = Math.min(1, s.air + real / s.lung.fill);
        const k = clamp((s.t - 0.15) / (lim - 0.15)), left = hang(s, k, holds.get(s) ?? null); s.boat.position.set(Math.cos(s.a) * W.hole * 0.4, W.at(W.hole) - 0.5 - s.t * 3, Math.sin(s.a) * W.hole * 0.3); s.boat.rotation.z += dt * 6; if (s.t > 0.8) s.boat.visible = false;
        if (left < (fingers.get(s) ?? 8)) { fingers.set(s, left); g.play('tick', { vol: 0.6, rate: 0.8 + left * 0.08 }); }
        // a last kick, for whoever still has puff: out again
        if (phase === 'play' && s.t > 0.35 && s.held && s.air > 0.25 && pull < 1.4 && back) { drop(s); noodle(s, 1); s.st = 'swim'; s.r = edge() + 0.5; s.vr = 1.5; s.vhop = 3; s.boat.visible = true; g.play('boing', { vol: 0.6 }); g.fx(s.p, { m: 'PHEW!', v: [30], ms: 700 }); return; }
        if (blocked > 0) { drop(s); noodle(s, 1); s.st = 'swim'; s.r = edge() + 1.2; s.vhop = 3; s.boat.visible = true; return; }
        if (s.t >= lim) slurp(s);
      } else if (s.st === 'slurp') {
        const k = clamp(s.t / 0.42), e = k * k; u.mood = 'freeze'; noodle(s, lerp(2.15, 3.1, k)); u.scale = s.sc * lerp(1, 0.32, k); u.x = lerp(s.fx, 0, Math.min(1, k * 1.8)); u.z = lerp(s.fz, 0, Math.min(1, k * 1.8)); u.y = s.fy - e * 1.4; u.spin += dt * 11; u.visible = k < 1; if (k >= 1) u.y = s.fy; if (s.t > 1) {
          u.visible = true;
          noodle(s, 1); u.spin = 0; if (phase === 'play') { s.st = 'pipe'; s.t = s.k = s.stuck = 0; s.trips++; s.lump = lumps.find(m => !m.visible) ?? null; if (s.lump) s.lump.visible = true; if (!named) name(s); tell(s, { ...words(s)! }); } else away(s); }
      } else if (s.st === 'pipe') {
        const tight = s.k >= 0.93, hot = s.held ? 1.45 : 1; if (!tight) s.k = Math.min(0.93, s.k + (dt * hot) / 3.4); else { s.stuck += dt * hot; if (s.stuck > 0.75 && g.now > tapAt) { tapAt = g.now + 0.45; sneeze(s); return; } if (coughAt < g.now) { coughAt = g.now + 0.35; g.play('creak', { rate: 1.6, vol: 0.4 }); } }
        const q = R.way.getPointAt(clamp(s.k)), glass = s.k > R.glass[0] && s.k < R.glass[1], jam = tight ? Math.sin(g.now * 55) * 0.1 : 0, size = glass ? 0.6 : 0.22; u.scale = size; u.mood = glass ? 'flail' : 'freeze'; u.spin = glass ? s.k * 60 : 0; const piv = (u.legLen * 0.86 + u.h * 0.42) * size; u.place(q.x, q.y - piv, glass ? q.z : q.z - 0.1); u.vx = 2;
        if (s.lump) { const d = R.way.getTangentAt(clamp(s.k)), sw0 = 1 + (tight ? s.stuck * 0.55 : Math.sin(s.k * 90) * 0.1); s.lump.visible = !glass; s.lump.position.set(q.x + jam, q.y - jam * 0.6, q.z + 0.1); s.lump.rotation.z = Math.atan2(d.y, d.x); s.lump.scale.set(1.15 / sw0 ** 0.3, sw0, sw0); }
        if (r.chance(dt * 3)) g.play('rattle', { vol: 0.25, rate: r.range(0.9, 1.4), pan: pan(q.x) }); if (r.chance(dt * 1.2)) g.play('thud', { vol: 0.25, rate: 0.7, pan: pan(q.x) });
      } else if (s.st === 'fly') {
        const k = clamp(s.t / s.dur), x1 = Math.cos(s.ta) * s.tr, z1 = Math.sin(s.ta) * s.tr * SQ, y1 = W.at(s.tr), H = s.dur > 1.2 ? 6.5 : 3.2; u.mood = 'flail'; u.scale = s.sc; u.x = lerp(s.fx, x1, k); u.z = lerp(s.fz, z1, k); u.y = lerp(s.fy, y1, k) + Math.sin(k * Math.PI) * H; u.vx = (x1 - s.fx) / s.dur; u.spin = lerp(Math.PI, Math.PI * (1 + s.turns), smooth(k)) * (x1 < s.fx ? 1 : -1); u.face = x1 < s.fx ? -1 : 1;
        if (s.dur > 1.2) { s.boat.visible = true; s.boat.position.set(u.x + 0.8, u.y - 1.4 * s.sc, u.z - 0.4); s.boat.rotation.set(s.t * 4, 0, s.t * 6); }
        if (k >= 1) { s.spin = s.dur > 1.2 ? 0 : 2.4; land(s); }
      }
    };
    // behind the grille, in rows
    const away = (s: Swimmer) => { s.st = 'gone'; rouse(s, 1); const u = s.u, i = gone.indexOf(s), rows = N > 14 ? 2 : 1, per = Math.ceil((N - 1) / rows), c = i % per, q = Math.floor(i / per), size = rows > 1 ? 0.4 : Math.min(0.78, 9 / per / 1.75); u.scale = size; u.spin = 0; u.turn = 0; u.mood = 'cheer'; const col = c % 2 ? -Math.ceil(c / 2) : Math.ceil(c / 2); u.place(1.6 + (col - (per % 2 ? 0 : 0.5)) * Math.min(1.5, 9 / per), 0.58 + q * 1.02, -9.98 + q * -0.06); u.face = u.x < 0 ? 1 : -1; u.vx = u.vy = u.vz = 0; w.untag(u); if (phase === 'last') w.tag(u, s.p.name, { c: s.p.c, secs: 1.8, size: 0.75 }); tell(s, words(s)!); };
    /** from the last water on: who goes next, never two together */
    const crowd = sw.filter(s => !s.house).length > 1; // two real people or more: then the house is never one of the last two
    const choose = () => {
      if (phase !== 'last' || g.now < nextOut) return; const l = alive(), x = (g.now - lastAt) / T_L, men = l.filter(s => !s.house), pets = l.filter(s => s.house); if (l.length <= 2 && !(crowd && pets.length)) { hurry = 1; return; }
      const due = 2 + (N - 2) * (1 - clamp((x - 0.1) / 0.88)), late = l.length - due; hurry = clamp(1 + late * 0.6, 0.6, 2.8); low.clear(); for (const s of [...l].sort((a, b) => a.r - b.r).slice(0, N > 16 ? 3 : 2)) low.add(s); if (late < 0) return;
      let near = l.filter(s => s.r < edge() + 0.5 && s.st === 'swim'); if (crowd && men.length <= 2 && pets.length) { near = pets.filter(s => s.st === 'swim'); near.sort((a, b) => a.r - b.r); near.length = Math.min(1, near.length); }
      if (!near.length && late > 1.2 && x > 0.3) near = l.filter(s => s.st === 'swim').sort((a, b) => a.r - b.r).slice(0, 1).filter(s => s.r < edge() + 2.2); if (!near.length) return;
      // whoever has kept closest to the hole all this time and has least air left, and a wide bottom holds on a little longer
      const v = (s: Swimmer) => s.air + (paddle(s) ? 0.3 : 0) - (s.out > 0 ? 0.5 : 0) + s.pw * 0.02 + s.merit * 2.6; const s = near.reduce((a, b) => (v(b) < v(a) ? b : a)); gone.push(s); cling(s); nextOut = g.now + (N > 20 ? 0.45 : N > 10 ? 0.8 : 1.15) * g.span(0.6, 1, 1); if (l.length <= 5) nextOut = Math.max(nextOut, g.now + g.span(0.9, 1.3, 1.3)); s.p.spot++;
    };

    // ------------------------------------------------------------ traps
    interface Beast { n: Nasty; step(dt: number): boolean; }
    const beasts: Beast[] = [];
    const hurt = (s: Swimmer, by: string, inward: number, air: number, hop: number) => { s.r = Math.max(edge() + 0.05, s.r - inward); setAir(s, s.air - air); s.vhop = hop; s.bump = 1.4; s.u.jolt(0.3); s.u.flash = 0; g.fx(s.p, { m: by, v: [80, 30, 80], s: 'hurt', ms: 900 }); if (!named) name(s, 1.6); };
    const goose = (n: Nasty) => {
      const u = w.extra(GOOSE, '#ff8a1f'), tube = rubberRing(1.15), k = Math.max(1.25, sc * 1.3); w.set.add(tube); u.scale = k; u.mood = 'flail'; const ride = n.by ? rider(g, n.by, 0.62) : null; let t = 0, a = Math.PI / 2 + r.range(-0.5, 0.5), rr = 7.4, honk = 0; const turn0 = -Math.sign(turnV || 1), hit = new Map<Swimmer, number>(); blame(g, n, u, 5); g.play('horn', { rate: 1.7, vol: 0.7 }); g.play('splash');
      beasts.push({ n, step: dt => {
        t += dt; const go = clamp((t - 1.5) * 1.5), out = clamp((t - 10.5) / 0.9); a += turn0 * 0.62 * go * dt; rr = damp(rr, lerp(edge() + 2.2, rim - 0.8, 0.5 + 0.5 * Math.sin(t * 0.9)), 1.6, dt); const x = Math.cos(a) * rr, z = Math.sin(a) * rr * SQ, y = W.at(rr) + clamp(1 - t * 3) * 5 + out * out * 16; u.x = x; u.z = z; u.y = y + 0.1; u.vx = -Math.sin(a) * turn0 * 5; if (Math.abs(Math.sin(a)) > 0.2) u.face = u.vx > 0 ? 1 : -1; tube.position.set(x, y + 0.1, z); tube.scale.setScalar(k * 0.95); tube.rotation.y += dt; if (ride) { ride.x = x - u.face * 0.35; ride.y = y + u.tall * 0.72; ride.z = z - 0.05; ride.face = u.face; }
        honk -= dt; if (honk <= 0 && !out) { honk = 1.5; g.play(t < 1.5 ? 'deflate' : 'horn', { rate: t < 1.5 ? 1.8 : r.range(1.5, 1.9), vol: 0.4, pan: pan(x) }); }
        if (go > 0.3 && !out) for (const s of sw) if (s.st === 'swim' && (hit.get(s) ?? -9) < t - 3 && Math.hypot(s.u.x - x, (s.u.z - z) / SQ) < 1.5 * (k + sc) * 0.62) { hit.set(s, t); hurt(s, 'PECKED!', 1.5, 0.14, 3); u.punch(0.4); g.play('squeak', { rate: 1.3 }); g.play('horn', { rate: 2, vol: 0.5 }); w.bits.burst('feather', x, y + 1.5, z + 0.3, 6, { colours: ['#ffffff'] }); }
        if (out >= 1) { w.removePuppet(u); if (ride) w.removePuppet(ride); tube.visible = false; return true; } return false;
      } });
    };
    const jelly = (n: Nasty) => {
      const j = trapJelly(n.by?.name ?? 'itself'), sh = shade(); w.set.add(j); j.scale.setScalar(1.35); let t = 0, a = r.pick([0.9, 2.2]), rr = 7, wob = 0; const hit = new Map<Swimmer, number>(), ride = n.by ? rider(g, n.by, 0.7) : null; blame(g, n); g.play('whistle', { rate: 0.6, vol: 0.5 });
      beasts.push({ n, step: dt => {
        t += dt; const fall = clamp((t - 0.3) / 0.9), y0 = lerp(15, 0, fall * fall), out = clamp((t - 11) / 0.8); if (fall >= 1) { a += whirl * turnV * 0.9 * dt; rr = damp(rr, lerp(edge() + 2.4, rim - 1, 0.5 + 0.5 * Math.cos(t * 0.7)), 1, dt); } if (fall >= 1 && !wob) { wob = 1; g.play('splat', { rate: 0.7 }); g.play('splash'); w.shake(0.2); W.wave = 0.8; W.wx = j.position.x; W.wz = j.position.z; W.wt = 0; }
        if (wob) wob = Math.max(0.05, wob - dt * 0.8); const x = Math.cos(a) * rr, z = Math.sin(a) * rr * SQ, q = Math.sin(t * 13) * wob * 0.22; j.position.set(x, W.at(rr) + y0 - 0.5 - out * 4, z); j.scale.set(1.35 * (1 + q), 1.35 * (1 - q), 1.35); sh.position.set(x, W.at(rr) + 0.12, z); sh.scale.set(1 + fall, 1, (1 + fall) * SQ); sh.visible = fall < 1; if (ride) { ride.x = x; ride.y = j.position.y + 1.55 * (1 - q); ride.z = z; ride.mood = 'dance'; }
        if (fall >= 1 && !out) for (const s of sw) if (s.st === 'swim' && (hit.get(s) ?? -9) < t - 2 && Math.hypot(s.u.x - x, (s.u.z - z) / SQ) < 1.55 + sc * 0.7) { hit.set(s, t); wob = 1; hurt(s, 'BOING!', 1.7, 0, 5); s.a += (r.chance(0.5) ? 1 : -1) * 0.25; g.play('boing', { rate: 0.8 }); }
        if (out >= 1) { j.visible = sh.visible = false; if (ride) w.removePuppet(ride); return true; } return false;
      } });
    };
    const shade = () => { const m = new THREE.Mesh(new THREE.CircleGeometry(1, 28), new THREE.MeshBasicMaterial({ color: '#0a2a33', transparent: true, opacity: 0.42, depthWrite: false })); m.geometry.rotateX(-Math.PI / 2); w.set.add(m); return m; };
    const piano = (n: Nasty) => {
      const q = w.prop(PIANO, 5.6, 0, 20, 0.2, { res: 384 }), sh = shade(), ride = n.by ? rider(g, n.by, 0.95) : null, eyes = goggle(q); let t = 0, st = 0; blame(g, n, undefined, 2.6); g.play('whistle', { rate: 0.5, vol: 0.7 }); w.film(q.mesh);
      beasts.push({ n, step: dt => {
        t += dt; eyes(Math.sin(t * 9) * 0.4, st === 0 ? -0.6 : 0.5); const fall = clamp((t - 1.7) / 0.5); sh.position.set(0, W.Y + 0.25, 0); sh.scale.set(0.6 + clamp(t / 2) * 2.8, 1, (0.6 + clamp(t / 2) * 2.8) * SQ); sh.visible = st === 0;
        if (st === 0) { q.mesh.position.y = lerp(17, -1.7, fall * fall); q.mesh.rotation.z = Math.sin(t * 5) * 0.08; if (fall >= 1) { st = 1; blocked = 3.1; G.st = 'calm'; G.t = 1; cheerT = 2.8; g.hud.prompt(null); g.play('crash'); g.play('thud', { rate: 0.6 }); g.play('cheer', { delay: 0.5 }); w.shake(0.55); w.punch(0.7); w.bits.burst('drop', 0, 0, 0.6, 40, { colours: ['#ffffff', '#d6fbf4', '#55cfd4'], up: 12, speed: 7 }); w.bits.burst('note', 0, 1.6, 0.8, 8, { up: 7 }); W.wave = 1.2; W.wx = W.wz = W.wt = 0; for (const s of sw) if (s.st === 'swim') { s.vhop = 3; tell(s, { note: 'Blocked! Breathe!' }); } g.hud.prompt('Blocked! Breathe!', undefined, true); } }
        else if (st === 1) { q.mesh.rotation.z = -0.16 + Math.sin(t * 7) * 0.03; q.mesh.position.x = blocked < 0.9 ? Math.sin(t * 60) * 0.1 : 0; if (blocked <= 0) { st = 2; t = 0; G.big = 1.25; G.t = 0.3; G.st = 'calm'; g.hud.prompt(null); g.play('crash', { rate: 0.45 }); g.play('horn', { rate: 0.4, vol: 0.7 }); g.play('deflate', { rate: 0.35 }); g.play('ooh'); w.bits.burst('note', 0, 1.2, 0.6, 14, { up: 9 }); w.shake(0.5); } }
        else { q.mesh.position.y = -1.7 - t * t * 13; q.mesh.rotation.z += dt * 3; q.mesh.scale.setScalar(Math.max(0.2, 1 - t * 0.7)); if (t > 1) { q.mesh.visible = sh.visible = false; if (ride) w.removePuppet(ride); return true; } }
        if (ride) { ride.x = q.mesh.position.x; ride.y = q.mesh.position.y + 5.1 * q.mesh.scale.y; ride.z = 0; ride.mood = st === 2 ? 'flail' : 'cheer'; } return false;
      } });
    };

    // ------------------------------------------------------------ the elephant, who has a trunk of its own
    const E = { mode: 'wait' as 'wait' | 'none' | 'bath' | 'reach', tip: new THREE.Vector3(), k: 0 };
    const nose = (dt: number) => { const m = ele.mesh.position, t = g.now, rx = m.x, ry = m.y + 12.6 * 0.5, rz = m.z + 0.5; trunk.mesh.visible = E.mode !== 'none' && ele.mesh.visible; trunk.p[0]!.set(rx, ry, rz); const rest = new THREE.Vector3(rx + 3.1 + Math.sin(t * 1.3) * 0.5, ry - 0.9 + Math.sin(t * 1.9) * 0.45, rz + 2.4); if (E.mode === 'reach') { E.k = Math.min(1, E.k + dt * 0.9); rest.lerp(E.tip, smooth(E.k)); const lift0 = smooth(E.k); trunk.p[1]!.set(rx + 1, ry - 1 + lift0 * 2, rz + 2.6); trunk.p[2]!.set(lerp(rx + 1, rest.x, 0.85), rest.y + lerp(-0.8, 4.2, lift0), lerp(rz + 2.4, rest.z, 0.8)); } else { trunk.p[1]!.set(rx + 0.1, ry - 3, rz + 1.6); trunk.p[2]!.set(rx + 2.9, ry - 4.1, rz + 2.4); } trunk.p[3]!.copy(rest); };

    // ------------------------------------------------------------ everything that runs in the background
    const camera = (dt: number) => {
      if (phase === 'play' && !taken && g.now - began > 0.6) { pipeK = damp(pipeK, sw.some(s => s.st === 'pipe') ? 1 : 0, 1.6, dt); w.chase({ ...main, y: main.y + pipeK * 0.6, z: main.z + 0.5 + pipeK * 1.1, ly: main.ly + 0.35 + pipeK * 1.1 }, 3); return; }
      if (phase !== 'last') return; const x = smooth(clamp((g.now - lastAt) / T_L)), d = lerp(main.z, 16.5, x); w.chase({ x: 0, y: lerp(main.y, 6.4, x), z: d, lx: 0, ly: lerp(main.ly, -1.2, x), lz: -0.8, fov: 34 }, 2.5); void dt;
    };
    let tellAt = 0;
    const step = (dt0: number) => {
      const dt = slowed(g, dt0); water(dt); if (blocked > 0) blocked -= dt; cheerT -= dt; for (const s of sw) actor(s, dt, dt0); jostle(dt);
      for (let i = beasts.length - 1; i >= 0; i--) if (beasts[i]!.step(dt)) beasts.splice(i, 1);
      if (phase === 'play') { for (const s of sw) if (s.st === 'swim') { if (s.r < edge()) { if (blocked > 0) s.r = edge(); else cling(s); } if (S.hole2 && h2on >= 1 && s.hop < 0.4 && Math.hypot(s.u.x - S.hole2.position.x, (s.u.z - S.hole2.position.z) / SQ) < 1.7) slurp(s); } }
      else if (phase === 'last') for (const s of sw) if (s.st === 'swim' && s.r < edge() + 0.2) s.r = edge() + 0.2;
      if (S.hole2) { const on = phase === 'play' && g.now - began > 4 ? 1 : 0; h2on = clamp(h2on + (on ? dt * 0.7 : -dt * 2)); h2a -= turnV * dt * 0.16; const rr = 7.2 + Math.sin(g.now * 0.5) * 2, q = S.hole2; q.visible = h2on > 0; q.position.set(Math.cos(h2a) * rr, W.at(rr), Math.sin(h2a) * rr * SQ); q.scale.set(h2on * 1.45, 1, h2on * 1.45 * SQ); q.rotation.y -= turnV * dt * 3; }
      if (S.froth.length) { foamK = damp(foamK, G.st !== 'calm' || (phase !== 'play' && phase !== 'last') || blocked > 0 ? 0 : 1, 4, dt); S.froth.forEach((q, i) => { const a = i * 0.7 + W.turn * 0.7, rr = i ? 1.4 + (i % 3) * 0.75 : 0; q.mesh.position.set(Math.cos(a) * rr * (2 - foamK), W.Y - 1.1, Math.sin(a) * rr * SQ * (2 - foamK) + 0.8); q.mesh.scale.setScalar(Math.max(0.001, foamK)); q.mesh.visible = foamK > 0.02; }); }
      if (g.now > preyAt) { preyAt = g.now + 0.5; prey.clear(); hungry = phase === 'play' && blocked <= 0 ? clamp((g.now - Math.max(began, fedAt) - (N > 14 ? 1.5 : N > 7 ? 3 : 5) * Math.min(1, K)) * (0.12 / Math.min(1, K)), 0, g.span(1.6, 0.9, 0.9)) : 0; if (hungry) for (const s of sw.filter(q => q.st === 'swim').sort((a, b) => a.r - b.r).slice(0, N > 14 ? 3 : N > 7 ? 2 : 1)) prey.add(s); }
      choose(); nose(dt); camera(dt);
      if (!named && g.now > tagAt && (phase === 'play' || phase === 'last')) { tagAt = g.now + 0.6; for (const s of sw.filter(q => q.st === 'swim').sort((a, b) => a.r - b.r).slice(0, 5)) name(s, 0.9, 0.85); }
      if (g.now > tellAt) { tellAt = g.now + 0.3; for (const s of sw) if (s.st === 'swim' && !s.p.bot && (phase === 'play' || phase === 'last')) { const c = close(s), z = c > 0.55 ? 0 : c > 0.26 ? 1 : 2; if (z !== s.zone) { s.zone = z; tell(s, { tone: ['#0f7f8c', '#d9730d', '#d8261c'][z], ...(G.st === 'calm' ? { note: ['Safe, for now', 'Careful!', 'DANGER! PADDLE!'][z] } : {}) }); } } }
    }; void chooseAt; void lift;
    g.during(step);

    // ------------------------------------------------------------ 1. a very large bathroom
    w.own = null; w.look(main, 3.4); g.play('whoosh', { vol: 0.5, delay: 0.6 }); g.later(1.3, () => w.tagAll(all)); g.later(1.7, () => g.hud.prompt('Hold to paddle!', 'Let go to breathe', true)); for (const s of sw) if (s.gold && N > 12) g.later(4.6, () => name(s, 4));
    await g.wait(3.5); g.play('rattle'); g.play('creak', { rate: 1.3 });
    let pt = 0; g.during(dt => { pt += dt; R.plug.position.set(Math.sin(pt * 40) * 0.05 * clamp(1 - pt), pt < 0.7 ? Math.abs(Math.sin(pt * 13)) * 0.25 : (pt - 0.7) ** 2 * 34, 0); if (pt > 2) { R.plug.visible = false; return true; } });
    await g.wait(0.72); g.play('pop', { rate: 0.5 }); g.play('bubble', { rate: 0.4 }); g.play('splash', { rate: 0.7 }); w.shake(0.4); w.punch(0.6); w.bits.burst('drop', 0, 0.3, 0.4, 34, { colours: ['#ffffff', '#d6fbf4', '#55cfd4'], up: 12, speed: 6 }); W.wave = 0.9; W.wx = W.wz = W.wt = 0;
    void g.hud.big('GLUG!', { secs: 0.9, c: '#d6fbf4' }).catch(() => {}); phase = 'play'; began = g.now; g.ups({ lock: false }); g.fx(all, { m: 'GLUG!', sub: 'Hold to paddle', v: [90], ms: 1000 }); say('plug.pull', undefined, 0);
    w.own = (u, shot) => { const s = sw.find(q => q.u === u); if (!s || s.st === 'gone' || phase === 'wave' || phase === 'duel' || phase === 'end') return null; if (s.st === 'pipe' || s.st === 'fly' || s.st === 'slurp') return { x: u.x * 0.7, y: 9, z: 13, lx: u.x * 0.85, ly: s.st === 'pipe' ? 5.4 : 3, lz: -8, fov: 36 }; return { x: u.x * 0.6, y: W.Y + 7.2, z: u.z * 0.55 + 15, lx: u.x * 0.6, ly: W.Y + 0.7, lz: u.z * 0.42 - 0.6, fov: shot.fov }; };

    // ------------------------------------------------------------ 2. round and round, with visitors
    const traps = nasties(g, 7.5 * Math.min(1, K), T_A - 7.5, 5.5), duckAt = traps.length > 1 ? (traps[0]!.at + traps[1]!.at) / 2 + 1 : T_A * 0.5; for (const n of traps) g.later(n.at, () => { if (phase === 'play') (n.what === 'goose' ? goose : n.what === 'jelly' ? jelly : piano)(n); });
    g.later(3.2, () => { if (!G.n) g.hud.prompt(null); });
    g.later(duckAt, () => {
      const m = S.duck.mesh; m.visible = true; let t = 0; const got = new Set<Swimmer>(); g.play('horn', { rate: 0.42, vol: 0.9 }); g.play('horn', { rate: 0.42, vol: 0.7, delay: 0.7 });
      g.during(dt0 => { const dt = slowed(g, dt0); t += dt; const x = -20 + t * 5.4; m.position.set(x, W.Y - 1.5 + Math.sin(t * 2) * 0.25, -5.2); m.rotation.z = Math.sin(t * 1.6) * 0.04; if (r.chance(dt * 16)) w.bits.burst('drop', x + 3.6, 0.3, -4.4, 3, { colours: ['#ffffff', '#d6fbf4'], up: 5, speed: 3 });
        for (const s of sw) if (s.st === 'swim' && !got.has(s) && Math.abs(s.u.x - x - 2.6) < 1.1 && s.u.z < 3.4) { got.add(s); s.vhop = 6.2; s.r = Math.min(rim, s.r + 0.9); if (s.out > 0) rouse(s, 1); else setAir(s, s.air + 0.4); g.fx(s.p, { m: '+ PUFF!', sub: 'What a wave', v: [30, 30, 30], s: 'chime', ms: 900 }); w.bits.burst('puff', s.u.x, s.u.y + 2 * sc, s.u.z, 4, { colours: ['#ffffff'] }); g.play('pop', { rate: 1.3, vol: 0.4 }); }
        if (x > 22 || phase === 'last') { m.visible = false; return true; } });
    });
    await g.loop(() => g.now - began >= T_A && blocked <= 0 && G.st !== 'gulp');

    // ------------------------------------------------------------ 3. the bath is taken
    taken = true; G.st = 'calm'; G.t = 99; g.hud.prompt(null); w.look({ ...main, y: main.y + 1, ly: 3, fov: 37 }, 1); g.sound.dip(0.35, 0.3); ele.mesh.visible = false; E.mode = 'none';
    for (let i = 0; i < 2; i++) { g.play('stamp', { rate: 0.45 }); g.play('thud', { rate: 0.4 }); w.shake(0.35); g.fx(all, { v: [60] }); W.wave = 0.5; W.wx = -14; W.wz = -8; W.wt = 0; if (!i) say('plug.elephant', undefined, 2.5); await g.wait(0.55); }
    const foot = S.foot.mesh, bum = S.bum.mesh; foot.visible = true; let ft = 0; const shF = shade(), shB = shade(); shF.position.set(-5.6, 0.2, -2.4); shB.position.set(-1.5, 0.22, -2); shB.visible = false; shF.scale.set(3.2, 1, 2.2);
    g.during(dt => { ft += dt; foot.position.y = ft < 2.6 ? lerp(15, -2.6, smooth(ft / 0.62)) : foot.position.y + dt * 30; if (ft > 3.4) { foot.visible = false; return true; } });
    g.play('whoosh', { rate: 0.6 }); await g.wait(0.55); g.play('splash', { rate: 0.6 }); g.play('thud', { rate: 0.4 }); w.shake(0.6); w.bits.burst('drop', -5.6, 0.4, -1.6, 34, { colours: ['#ffffff', '#d6fbf4', '#55cfd4'], up: 13, speed: 7 }); W.wave = 0.9; W.wx = -5.6; W.wz = -2; W.wt = 0; shF.visible = false; for (const s of sw) if (s.st === 'swim') { s.vhop = 5; } g.play('gasp');
    await g.wait(0.75); bum.visible = true; shB.visible = true; bum.position.set(-1.5, 16, -1.6); let bt = 0; g.during(dt => { bt += dt; shB.scale.set(2 + bt * 4.5, 1, (2 + bt * 4.5) * 0.7); bum.position.y = lerp(12, 5.2, smooth(bt / 0.8)) - (bt > 0.95 ? (bt - 0.95) ** 2 * 110 : 0); bum.rotation.z = Math.sin(bt * 9) * 0.07; if (bum.position.y < -1.6) { bum.position.y = -1.6; return true; } }); g.play('slide', { rate: 0.5 }); g.fx(all, { m: 'UH OH', v: [40, 40, 40], ms: 900 });
    await g.wait(1.2);
    // everybody, wherever they are, goes up with the water and comes down at the edge
    phase = 'wave'; beasts.splice(0).forEach(b => b.step(99)); g.play('crash', { rate: 0.6 }); g.play('splash', { rate: 0.45 }); g.play('splash', { rate: 0.6, delay: 0.1 }); g.play('boing', { rate: 0.5 }); w.shake(1); w.hitstop(0.1); w.bits.burst('drop', -1.5, 0.6, 0, 110, { colours: ['#ffffff', '#d6fbf4', '#55cfd4', '#2bb5c3'], up: 17, speed: 13, size: 0.42 }); W.wave = 2.2; W.wx = -1.5; W.wz = -1; W.wt = 0; shB.visible = false; blocked = 0;
    const ringed = [...sw].sort((a, b) => (((a.a % 6.2832) + 6.2832) % 6.2832) - (((b.a % 6.2832) + 6.2832) % 6.2832)); ringed.forEach((s, i) => { const from = s.st === 'pipe' ? MOUTH : { x: s.u.x, y: Math.max(0, s.u.y), z: s.u.z }; drop(s); if (s.lump) { s.lump.visible = false; s.lump = null; } if (s.st === 'pipe') s.u.place(from.x, from.y, from.z); launch(s, from, ((i + 0.5) / N) * Math.PI * 2 + 0.2, RIM - 0.3, 1.5 + (i % 5) * 0.09, i % 2 ? 1 : 3); rouse(s, 1); tell(s, { free: true, label: 'PADDLE!', rest: 'let go to breathe', note: 'Wheeeee!' }); s.on = null; s.owed = 0; });
    g.fx(all, { m: 'WHOOSH!', v: [200], ms: 1200 }); g.play('cheer', { vol: 0.6, delay: 0.3 });
    let sink = 0; g.during(dt => { sink += dt; if (sink < 0.5) bum.position.y = -1.6 - Math.sin(sink * 6) * 0.6; else bum.position.y -= dt * 9; if (sink > 1.6) { bum.visible = false; return true; } });
    await g.wait(1.25); ele.mesh.visible = true; E.mode = 'bath'; let et = 0; g.during(dt => { et += dt; /* she sits behind everybody while the water is high, and follows it down */ const q = phase === 'wave' ? 0 : phase === 'last' ? smooth(clamp((g.now - lastAt) / T_L * 1.5)) : 1; ele.mesh.position.set(lerp(-8.5, -7.7, q), lerp(-14, lerp(-2.5, -4.4, q), smooth(et / 0.9)), lerp(-8, -6.9, q)); }); g.play('horn', { rate: 0.8, vol: 0.5 }); w.bits.burst('puff', -8.6, 1, -4.6, 12, { colours: ['#ffffff', '#ffd3df'], size: 0.6, speed: 5 });
    await g.wait(0.9); let sq = 0; g.during(dt => { sq += dt; R.wheel.rotation.z = -smooth(sq / 0.8) * 5; return sq > 0.8; }); g.play('squeak', { rate: 0.6 }); g.play('squeak', { rate: 0.8, delay: 0.3 }); g.play('creak', { rate: 1.6, delay: 0.5 });
    R.last.visible = true; R.last.position.x = 1.9; let lt = 0; g.during(dt => { lt += dt; const k = clamp(lt / 0.45), y = lt < 2.9 ? lerp(14, 4.6, k * k) + (k >= 1 ? Math.abs(Math.sin((lt - 0.45) * 9)) * 0.6 * Math.exp(-(lt - 0.45) * 4) : 0) : 4.6 + (lt - 2.9) ** 2 * 14; R.last.position.y = y; R.last.rotation.z = Math.sin(lt * 5) * 0.03; if (lt > 4) { R.last.visible = false; return true; } });
    await g.wait(0.5); g.play('bell'); g.play('stamp'); w.shake(0.25); g.sound.dip(1, 0.3); g.sound.hurry(1.1);

    // ------------------------------------------------------------ 4. last water
    // whoever is still in the air is there by now
    await g.loop(() => sw.every(s => s.st === 'swim')); phase = 'last'; lastAt = g.now; nextOut = g.now + 1.5; G.st = 'calm'; G.t = 2.2; for (const s of sw) { rouse(s, 1); s.zone = -1; s.merit = 0.5; tell(s, { note: 'LAST WATER!' }); } g.fx(all, { m: 'LAST WATER!', sub: 'Down is down now', v: [90, 40, 90], ms: 1300 }); say('plug.last', undefined, 1.5);
    let hurried = 0; await g.loop(() => { const x = (g.now - lastAt) / T_L; if (x > 0.5 && !hurried) { hurried = 1; g.sound.hurry(1.2); } const l = alive(); if (x < 0.65 && l.length <= 2) return false; return l.length <= 2 && !(crowd && l.some(s => s.house)) && !sw.some(s => s.st === 'cling'); });

    // ------------------------------------------------------------ 5. two are left
    const two = alive(); if (!two.length) { g.finish({ order: all.map(p => [p]) }); return; } G.st = 'calm'; G.t = 99; phase = 'duel'; g.hud.prompt(null); g.sound.dip(0, 0.15); g.sound.hurry(1); w.own = null; g.play('gasp'); for (const s of two) { s.t = -1.9; rouse(s, Math.max(s.air, 0.45)); s.owed = 0; tell(s, { note: 'TWO LEFT! PADDLE!', tone: '#d8261c' }); g.fx(s.p, { m: 'LAST TWO!', v: [60, 60, 60, 60], ms: 1300 }); }
    w.look({ x: 0, y: 1.7, z: 9.5, lx: 0, ly: -2.2, lz: -0.4, fov: 43 }, 1.7); for (const s of two) name(s, undefined, 1.3); for (const s of gone) w.untag(s.u);
    const mid = two[0]!.a; two.forEach((s, i) => { const a0 = s.a, r0 = s.r, sc0 = s.sc, a1 = mid + i * Math.PI, d = ((((a1 - a0) % 6.2832) + 9.4248) % 6.2832) - 3.1416, air = clamp((s.air - 0.45) * 0.5, 0, 0.25) + clamp(s.merit) * 0.45; let t = 0, was = 0; g.during(dt => { t += dt; const k = smooth(t / 1.7); s.a += d * (k - was); was = k; s.r = lerp(r0, 4.7 + air, k); s.sc = lerp(sc0, 1.15, k); s.boat.scale.setScalar(s.sc); return t >= 1.7; }); });
    let grow = 0; g.during(dt => { grow += dt; W.hole = lerp(1.9, 2.35, smooth(grow / 1.7)); return grow > 1.7; }); g.fx(all, { v: [40, 200, 40, 200, 40] });
    let first: Swimmer | null = null, beat = 0; const by = g.now + 9.5;
    if (two.length > 1) {
      await g.loop(dt => { beat -= dt; if (beat <= 0) { beat = 0.5; g.play('drum', { rate: 0.5, vol: 0.5 }); g.fx(two.map(s => s.p), { v: [18] }); } for (const s of two) { if (s.t >= 0 && s.r < edge() + 0.25) first ??= s; } return !!first || g.now > by; });
      // a press may still be on its way. Then the two of them are compared by what their phones say
      const till = g.now + 0.36; await g.loop(() => { for (const s of two) s.r = Math.max(edge() - 0.6, s.r); return g.now >= till; });
    }
    const far = (s: Swimmer) => s.r + s.owed, pair = [...two].sort((a, b) => (Math.abs(far(a) - far(b)) > 0.06 ? far(b) - far(a) : b.u.w - a.u.w || a.p.slot - b.p.slot)), win = pair[0]!, lose = pair[1] ?? null; phase = 'end'; quiet = 0.75; g.sound.dip(0, 0.1); win.u.visible = true;
    for (const p of all) if (!p.bot) g.up(p, { lock: true, note: '', label: p === win.p ? 'STILL THERE!' : 'Look!', rest: 'Look up' }); win.st = 'show'; win.r = Math.max(win.r, 4.3); win.out = 0; win.held = false;
    const orbit = (dt: number, om: number) => { win.a += om * dt * turnV; seat(win, dt); win.u.mood = 'flail'; };
    let spinBy = 1.0, riding = true, aside = !!lose; /* while the other one hangs there, they stay at the side: nobody may stand in front of that glove */ g.during(dt => { if (!riding) return true; if (aside) { const to = Math.cos(win.a) < 0 ? Math.PI + 0.2 : -0.2, d = ((((to - win.a) % 6.2832) + 9.4248) % 6.2832) - 3.1416; win.a += d * Math.min(1, dt * 1.6); orbit(slowed(g, dt), 0); win.r = damp(win.r, 4, 2, dt); return; } orbit(slowed(g, dt), spinBy); if (win.r > 4.3) win.r = damp(win.r, 4.3, 2, dt); });
    const gloves = grips[0]!;
    if (lose) {
      // one white glove, and then not even that
      drop(lose); for (const s of sw) if (s !== lose) drop(s); lose.st = 'show'; lose.r = edge(); g.play('squeak', { rate: 0.7 }); name(lose, undefined, 1.3); lose.sc *= 1.5; w.look({ x: 0, y: 1.4, z: 9.2, lx: 0, ly: -1.7, lz: -0.6, fov: 39 }, 1.2); let t = 0, had = 8;
      await g.loop(dt => { t += dt; const back = -Math.PI / 2, d = ((((back - lose.a) % 6.2832) + 9.4248) % 6.2832) - 3.1416; lose.a += d * Math.min(1, dt * 5); const left = hang(lose, clamp((t - 0.3) / 1.9), gloves, t > 0.9); lose.boat.position.y -= dt * 4; lose.boat.rotation.z += dt * 5; if (t > 0.6) lose.boat.visible = false; if (left < had) { had = left; g.play('tick', { rate: 0.7 + left * 0.07 }); g.fx(all, { v: [10] }); } return t > 2.25; });
      gloves.mesh.visible = false; gone.push(lose); lose.fx = lose.u.x; lose.fy = lose.u.y; lose.fz = lose.u.z; let z = 0; g.play('deflate', { rate: 0.4 }); g.play('munch', { rate: 0.5, delay: 0.25 }); g.play('bubble', { rate: 0.38 }); g.fx(lose.p, { m: 'SLURP!', sub: 'So very close', v: [200], s: 'hurt', ms: 1500 }); w.untag(lose.u);
      await g.loop(dt => { z += dt; const k = clamp(z / 0.6), u = lose.u; noodle(lose, lerp(2.15, 3.3, k)); u.scale = lose.sc * lerp(1, 0.28, k); u.x = lerp(lose.fx, 0, k); u.z = lerp(lose.fz, 0, k); u.y = lose.fy - k * k * 1.5; u.spin += dt * 14; u.visible = k < 1; return z >= 0.6; }); lose.u.y = lose.fy;
      quiet = 0.5; g.later(1, () => { noodle(lose, 1); lose.t = 0; lose.u.visible = true; away(lose); });
    }
    await g.wait(1); aside = false; // nothing at all

    // ------------------------------------------------------------ 6. the champion, on a finger of water
    w.look({ x: 0, y: 3, z: 11.6, lx: 0, ly: -1.9, lz: 0, fov: 38 }, 0.9); g.later(1.5 * brisk, () => w.look({ x: 0, y: 2.1, z: 8.8, lx: 0, ly: -2, lz: 0, fov: 37 }, 1.5)); W.deep = 1.8; let ride = 0, tock = 0; const r1 = win.r; g.play('slide', { rate: 0.5, vol: 0.6 });
    await g.loop(dt => { ride += dt; const k = clamp(ride / (2.3 * brisk)); spinBy = lerp(1, 5.4, k * k); win.r = lerp(r1, 2.15, k * k); quiet = 0.5 + k; W.R = lerp(W.R, 5.2, dt); tock -= dt; if (tock <= 0) { tock = lerp(0.5, 0.16, k); g.play('bubble', { rate: lerp(0.5, 1.1, k), vol: 0.5 }); g.fx(win.p, { v: [12] }); } return k >= 1; });
    riding = false; const u = win.u, a0 = { x: u.x, y: u.y, z: u.z }; let up = 0; g.play('jump'); win.boat.rotation.z = 0.5;
    // they lose the boat, they turn over once, they sit
    const big = Math.min(1.75, 1.55 * Math.sqrt(1.2 / Math.max(0.8, win.pw))), seatY = () => W.Y - 0.35 - (u.legLen + u.h * 0.3) * u.scale;
    const sit = (y: number, jig = 0) => { u.x = jig; u.y = y; u.z = 0.1; u.vx = u.vy = u.vz = 0; u.mood = 'freeze'; u.face = 1; u.spin = jig * 0.3; const s = u.scale, mx = u.x, my = u.y + (u.legLen + u.h * 0.3) * s, t = g.now; for (const q of [0, 1]) { const o = q ? 1 : -1; reachFor(u, q, [mx + o * (0.95 + Math.sin(t * 5 + q) * 0.05) * s, my + (1.2 + Math.sin(t * 6 + q * 2) * 0.07) * s, 0.75 * s]); reachFor(u, q + 2, [mx + o * (1.25 + Math.sin(t * 8 + q) * 0.09) * s, my + (0.35 + Math.cos(t * 7 + q) * 0.12) * s, 0.4 * s]); } };
    await g.loop(dt => { up += dt; const k = clamp(up / 0.62); u.scale = lerp(win.sc, big, k); u.x = lerp(a0.x, 0, k); u.z = lerp(a0.z, 0.1, k); u.y = lerp(a0.y, seatY(), k * k) + Math.sin(k * Math.PI) * 2.6; u.spin = (1 - k) * Math.PI * 2; u.mood = 'flail'; win.boat.position.y -= dt * 7; win.boat.position.x *= 1 - dt * 5; win.boat.position.z *= 1 - dt * 5; win.boat.rotation.x += dt * 7; W.hole = lerp(W.hole, 1.05 * u.w * big * 0.62, Math.min(1, dt * 7)); return k >= 1; });
    win.boat.visible = false; quiet = 0; whirl = 0; sit(seatY()); u.punch(-0.5); g.play('pop', { rate: 0.45 }); g.play('thud', { rate: 0.7 }); g.play('squeak', { rate: 0.5, delay: 0.05 }); w.shake(0.35); w.bits.burst('drop', 0, W.Y + 0.3, 0.8, 20, { colours: ['#ffffff', '#d6fbf4'], up: 6, speed: 4 }); g.fx(win.p, { m: 'PLUG!', sub: 'You are stuck', v: [250], ms: 1600 });
    let still = true, jig = 0, pulledUp = 0; const hole0 = u.w * big * 0.56; W.hole = hole0; g.during(dt => { if (!still) return true; W.deep = damp(W.deep, 0.35, 6, dt); W.hole = hole0; sit(seatY() + pulledUp, jig); });
    w.look({ x: 0.3, y: 0.9, z: 9.4, lx: 0, ly: -0.9, lz: 0, fov: 31 }, 1.5); w.untag(u); await g.wait(1.35 * brisk); g.play('tick', { rate: 1.6 }); w.bits.burst('drop', MOUTH.x * 0.2, 3, 1, 1, { up: 0, speed: 0 }); await g.wait(0.55);
    // a trunk comes down, feels about, and takes hold
    E.mode = 'reach'; E.k = 0; const top = () => E.tip.set(u.x + 0.1, u.y + u.tall * 0.96, 0.05); top(); g.play('creak', { rate: 0.8, vol: 0.6 }); await g.loop(() => { top(); return E.k >= 1; });
    for (const f of [0.28, 0.5]) { g.play('stretch', { rate: 0.7 + f }); g.play('squeak', { rate: 0.5 + f, vol: 0.5 }); let t = 0; await g.loop(dt => { t += dt; const k = Math.sin(clamp(t / 0.5) * Math.PI); pulledUp = k * f; jig = Math.sin(t * 50) * 0.05 * k; noodle(win, 1 + k * f * 0.9); top(); return t >= 0.5; }); }
    still = false; noodle(win, 1); pulledUp = 0;

    // ------------------------------------------------------------ 7. POP
    g.play('pop', { rate: 0.6 }); g.play('bang', { rate: 1.3, vol: 0.7 }); g.sound.dip(1, 0.1); g.play('win'); g.play('cheer'); g.play('fanfare', { delay: 0.35 }); g.hit(u, 3, win.p.c); w.punch(1.2); w.bits.burst('drop', 0, W.Y, 0.4, 60, { colours: ['#ffffff', '#d6fbf4', '#55cfd4'], up: 15, speed: 6 }); S.bubbles.x = 0; S.bubbles.y = 0; S.bubbles.z = 1; S.bubbles.on = 1; g.fx(all, { m: win.p.name + '!', sub: 'Saved the bath', f: win.p.c, v: [90, 50, 90, 50, 200], s: 'win', ms: 2600 });
    let cry: HTMLElement | null = null; const shout = () => { const e = cry = h('div', { style: `position:absolute;left:0;right:0;top:${px(46)};text-align:center;font:800 ${px(win.p.name.length > 9 ? 150 : 200)}/1 Shantell,sans-serif;color:#ffd34d;-webkit-text-stroke:${px(26)} #1d1a26;paint-order:stroke fill` }, win.p.name + '!'); g.hud.layer.append(e); e.animate([{ transform: 'scale(.2) rotate(-7deg)' }, { transform: 'scale(1.18) rotate(2deg)' }, { transform: 'none' }], { duration: 420, easing: 'ease-out' }); g.play('stamp', { vol: 0.6 }); }; g.later(0.35, () => say('plug.win', win.p, 0)); w.look({ x: 0.2, y: 3.3, z: 10.1, lx: -0.55, ly: 3.2, lz: 0, fov: 40 }, 0.5); W.hole = 1.9; let fly = 0; /* big, whatever they look like, and the head always stays below the name */ const h1 = u.tall / u.scale, full = clamp(3.4 / h1, big * 0.7, Math.min(big * 1.6, Math.max(big, 3.4 / u.w))), y0 = seatY(), y1 = 4.45 - h1 * full; for (const s of gone) s.u.mood = 'cheer'; for (const q of S.judges) q.mood = 'cheer';
    g.during(dt0 => { const dt = slowed(g, dt0); fly += dt; if (fly > 1.05 && !cry) shout(); /* the camera goes first */ const k = smooth(clamp((fly - 0.28) / 0.85)), y = lerp(y0, y1, k) + Math.sin(fly * 2.4) * 0.16 * k; u.mood = 'cheer'; u.scale = lerp(big, full, k); u.x = Math.sin(fly * 1.7) * 0.5 * k; u.y = y; u.z = lerp(0.1, 1.2, k); u.spin = Math.sin(fly * 1.7) * -0.16; u.vx = 0; E.tip.set(u.x, u.y + u.tall * 0.95, u.z - 0.08); W.deep = damp(W.deep, 1.5, 2, dt); quiet = 0.8; W.Y -= dt * 0.12; W.R = Math.max(3, W.R - dt * 0.5); });
    await g.wait(0.7); g.play('clap', { vol: 0.8 }); await g.wait(2.5); (cry as HTMLElement | null)?.remove();

    // ------------------------------------------------------------ who, and why
    const order = [win, ...[...gone].reverse()].map(s => [s.p]); for (const s of sw) if (!order.some(l => l[0] === s.p)) order.push([s.p]);
    const folk = sw.filter(s => !s.house && s !== win), wet = [...folk].sort((a, b) => b.trips - a.trips || b.faints - a.faints || gone.indexOf(a) - gone.indexOf(b))[0]!, NUM = ['No', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine'];
    g.finish({ order, best: 'Fitted the plughole perfectly. Saved the bath', worst: wet ? { p: wet.p, why: wet.trips > 1 ? `${NUM[wet.trips] ?? wet.trips} trips through the pipes, all enjoyed` : wet.trips ? 'Went down the pipes and came back clean' : wet.faints ? `Fainted ${plural(wet.faints, 'time')} in a bath` : 'Left the bath first, feet last' } : undefined });
  },
};
export default plug;
