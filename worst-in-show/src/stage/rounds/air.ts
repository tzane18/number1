import * as THREE from 'three';
import { DOT, REGINALD } from '../../content/cast';
import { clamp, damp, lerp, ordinal, plural, smooth } from '../../shared/rng';
import type { Game, Round } from '../game';
import type { Player } from '../players';
import type { Puppet } from '../world/puppet';
import { blame, GOOSE, leaders, nasties, PIANO, rider, rivals, slowed, trapJelly, type Nasty } from './_final';
import { Bunches, cloudWall, jet, nameBanner, namesBelow, PIGEON, sky, WHALE, type Sky } from './_air-set';

/**
 * Hot Air, a grand final. Everybody hangs from two balloons in the golden light of a summer morning. Hold to rise, let go to sink, and that is all:
 * the drift is even, half of them go one way and half the other, and whoever comes down on somebody's head takes half of their balloons.
 * So the richest head is always the best one to land on, and one landing in the last second can turn two into eight.
 *
 * At the end the wind stops, and every balloon lifts its owner by one length: a living chart of the whole family,
 * until one floats on alone into an armchair on a cloud.
 */
type State = /** in the air */ 'fly' | /** no balloons left */ 'fall' | /** on the back of the whale */ 'whale' | /** on the way up again */ 'shot' | /** a creature of the house that has gone home */ 'home' | /** part of the chart */ 'chart';
interface Flyer {
  p: Player; u: Puppet; st: State; x: number; y: number; z: number; /** which way they drift */ dir: number; xv: number; vy: number; /** a shove, on top of the drift */ push: number; n: number; room: number;
  /** clock until which nobody can rob them */ safe: number; /** seconds without control */ daze: number; /** seconds at the ceiling */ top: number; /** what a late press is still owed */ owe: number;
  t: number; from: [number, number]; to: [number, number]; charge: number; slot: number; drag: number;
  /** when they stole their last one */ stole: number; thefts: number; took: number; robbed: number; lost: number; falls: number; pecks: number; best: number; how: number; why: string;
  foe: Flyer | null; foeAt: number; tone: string; note: string; label: string; upAt: number; tagAt: number;
  // only for the eyes
  bx: number; by: number; bvx: number; bvy: number; due: number; col: THREE.Color;
}
interface Loose { x: number; y: number; to: Flyer | null; t: number; secs: number; k: number; col: THREE.Color; ph: number }
interface Beast { n: Nasty; u: Puppet; boss: Puppet | null; x: number; y: number; vx: number; vy: number; st: string; t: number; target: Flyer | null; bites: number; o: THREE.Group | null; hit: Set<Flyer> }

const L = { A: 13, S: 1, V: 16, TOP: 10, ROOMS: 1, LEN: 150, CHAIR: 14, WS: 5 };
const FLOOR = -2, SEA = 0, WHALE_H = 1.46;
let place: Sky, bunches: Bunches, walls: THREE.Group[] = [], sides: THREE.Group[] = [], whale: Puppet, pigeon: Puppet, crew: Puppet[] = [], jets: { j: ReturnType<typeof jet>; t: number; secs: number; h: number; x: number }[] = [], snaps = new Map<Player, Map<Player, number>>();

/** how far a bunch reaches above the hands that hold it, for somebody of size 1 */
const reach = (n: number) => { const big = Math.floor(n / 5), small = n % 5, count = big + small; return 1.35 + 0.375 * Math.sqrt(big * 2.6 + small) + (count > 1 ? Math.sqrt(count - 0.65) * (big ? 0.7 : 0.5) : 0) + (big ? 1.08 : 0.63); };
const shot = (mid: number, h: number, x = 0, tilt = 1.2) => { const d = h / 2 / Math.tan((13 * Math.PI) / 180); return { x, y: mid + tilt, z: d, lx: x, ly: mid, lz: 0, fov: 26 }; };

const air: Round = {
  id: 'air', final: true, name: 'Hot Air', how: 'Hold to fly. Land on heads. Steal balloons.', mood: 'chaos', thumb: 'btn', min: 2, max: 40, secs: 72, music: 'waltz', light: 'day',
  editions: [
    { id: 'gold', name: 'The Golden Bunch', note: 'Five golden balloons belong to nobody. Yet.' },
    { id: 'boots', name: 'Lead Boots', note: 'Everybody falls twice as fast.' },
    { id: 'gusts', name: 'The Moody Wind', note: 'Now and then the wind turns everybody round.' },
  ],
  lines: {
    'air.title': [{ w: 'R', t: 'Balloons. Theft. Altitude. A gentleman\'s sport.' }, { w: 'D', t: 'It is so peaceful up there! Give it a second.' }, { w: 'R', t: 'I supplied the hot air myself.' }, { w: 'D', t: 'I brought the armchair! And a blanket!' }],
    'air.up': [{ w: 'D', t: 'Up you go, my little lampshades!' }, { w: 'R', t: 'Kindly look down before you land.' }, { w: 'D', t: 'That whale is such a good sport!' }, { w: 'R', t: 'Launched by a whale. As tradition demands.' }],
    'air.steal': [{ w: 'R', t: 'Robbed in broad daylight: {p}.' }, { w: 'R', t: 'I saw that, {p}!' }, { w: 'D', t: 'Right on the head! Lovely manners!' }, { w: 'R', t: 'Half of it, gone. Like my hair.' }, { w: 'D', t: 'They did not even say thank you!' }],
    'air.fall': [{ w: 'R', t: 'No balloons left for {p}.' }, { w: 'D', t: 'Splash! The whale will sort them out.' }, { w: 'R', t: 'From riches to wet socks.' }, { w: 'D', t: 'Down they go! Wave, everybody!' }],
    'air.whale': [{ w: 'D', t: 'Reginald, the whale wants to join in!' }, { w: 'R', t: 'Nobody move. It thinks it is a bird.' }, { w: 'D', t: 'She has been practising all week!' }],
    'air.home': [{ w: 'D', t: 'The house creatures left the oven on!' }, { w: 'R', t: 'Family only from here, I am afraid.' }, { w: 'D', t: 'Bye, little ones! Mind the whale!' }],
    'air.count': [{ w: 'R', t: 'And now, in silence, we count.' }, { w: 'D', t: 'One balloon, one step. Hold my hand!' }, { w: 'R', t: 'Let us see what theft is worth.' }],
    'air.equal': [{ w: 'R', t: 'Equal! Then the last thief wins.' }, { w: 'D', t: 'The same! Who stole last? Who was it?' }, { w: 'R', t: 'A tie. Crime will have to decide.' }],
    'air.win': [{ w: 'R', t: 'Do not wake {p}!' }, { w: 'R', t: 'Tucked in, and champion of the sky: {p}!' }, { w: 'R', t: 'The armchair belongs to {p}!' }],
  },

  set(g) {
    const w = g.world, n = g.players.length, r = g.rng;
    L.ROOMS = n > 20 ? 3 : n > 12 ? 2 : 1; L.S = n > 20 ? 1.02 : n > 12 ? 1.18 : n > 6 ? 1.4 : 1.6; L.V = n > 20 ? 21 : n > 12 ? 19 : n > 6 ? 17.8 : 16.4; L.A = (L.V * 16) / 18 - 0.7 - L.S * 0.9; L.TOP = L.V + FLOOR - 3.7 * L.S; L.LEN = 150; L.CHAIR = n > 20 ? 21 : n > 12 ? 19 : 17; L.WS = n > 20 ? 7.4 : n > 12 ? 6.2 : 4.8;
    snaps = new Map(); jets = []; walls = []; sides = []; crew = [];
    place = sky(w, r, L.V, (L.V * 16) / 18, L.LEN, L.CHAIR);
    // ---- walls of cloud between the rooms, and two more that wait outside until few are left
    for (let i = 1; i < L.ROOMS; i++) walls.push(w.add(cloudWall(L.V + 3, 1.5, 50 + i), -L.A + (i * 2 * L.A) / L.ROOMS, L.V + 8, 0));
    for (const s of [-1, 1]) sides.push(w.add(cloudWall(L.V + 3, 5, 60 + s), s * (L.A + 9), FLOOR, 0));
    for (const q of [...walls, ...sides]) q.traverse(o => { o.castShadow = false; });
    bunches = new Bunches(w);
    whale = w.extra(WHALE, '#e5342b', 512); whale.scale = n > 12 ? 14 : n > 6 ? 9.6 : 7.4; whale.mood = 'idle'; whale.place(0, -WHALE_H * whale.scale - 6, -0.6);
    pigeon = w.extra(PIGEON, '#ff7f1f'); pigeon.scale = L.S * 0.95; pigeon.mood = 'idle'; pigeon.place(L.A * 0.4, L.V + FLOOR - 1.9, -0.9);
    for (const [d, c, x] of [[REGINALD, '#24305e', -1], [DOT, '#f56fae', 1]] as const) { const u = w.extra(d, c); u.scale = 1.4; u.mood = 'sit'; u.face = -x; u.place(x, 0, -3.5); crew.push(u); }
    for (let i = 0; i < 9; i++) { const j = jet(); w.set.add(j.o); jets.push({ j, t: 9, secs: 1, h: 1, x: 0 }); }
    w.light('day', { sky: '#ffcf96', spread: 24 }); w.sun.color.set('#ffeccb'); w.sun.intensity = 2.7; w.cam.far = 280;
    w.look({ x: 1.2 * L.S, y: 2.2, z: 11, lx: 0, ly: 1.2, lz: 0, fov: 30 }, 0);
  },

  async play(g) {
    const w = g.world, r = g.rng, n = g.players.length, { S, V, TOP } = L, { A } = L;
    /** how long they fly. Everything else is a share of it */
    const F = g.span(26, 44, 78), OPEN = F - Math.min(20, F * 0.44), LEAP = F * 0.47, HOME = F - Math.min(10, F * 0.32);
    const RISE = 5.2, SINK = 4.3 * (g.edition === 'boots' ? 1.9 : 1), K = 2.8, SPEED = (n > 20 ? 2.9 : n > 12 ? 3.2 : 3.9) * g.tough(0.84, 1, 1.16), /** above this it is the pigeon's */ ZONE = TOP * (n > 20 ? 0.7 : n > 12 ? 0.74 : 0.8), W = 1.12 * S, H = 2.05 * S, few = n <= 12, /** one person against the house: the house is a clumsy opponent then */ alone1 = g.people.length === 1 && n > 1, CEIL = V + FLOOR - 0.15;
    let phase: 'pre' | 'fly' | 'still' | 'chart' | 'done' = 'pre', clock = 0, mile = 0, open = L.ROOMS === 1, /* two or three people would miss each other in a wide sky */ bound = n <= 2 ? A * 0.5 : n === 3 ? A * 0.82 : A, shut = false, wide = A, lastSay = -9, lastTag = 0, lastHit = -9, lastPeck = -9, richest: Flyer | null = null, gustAt = 7, champ: Flyer | null = null, sat = false, leapt = 0, leapDir = 1, wx = 0, wy = -WHALE_H * L.WS + 0.9, homeAt = 0, rankAt = 0, slowSun = 0;
    const fs: Flyer[] = [], of = new Map<Player, Flyer>(), loose: Loose[] = [], beasts: Beast[] = [], real = new Set(rivals(g)), first = leaders(g), hitByWhale = new Set<Flyer>();
    /** the names under the chart */ let labels: THREE.Object3D | null = null; /** the last string of all, when it snaps */ const snap = { on: false, x0: 0, y: 0, t: 0 }; let h = 0, base = 1.4, UNIT = 1, BEND = 1, /** seconds since the winner has let go of the strings */ freed = -1, /** seconds since the big name came down */ hung = -1;
    /** how high so many balloons lift you. Where somebody has a great many, every further one lifts a little less, or the rest of the family would hang in one flat row */ const high = (q: number) => base + UNIT * (q <= 0 ? 0 : BEND === 1 ? q : Math.pow(q, BEND));
    const gold = { on: false, x: 0, y: 0, t: 5, dir: 1 }, watch = { of: null as Flyer | null, x: pigeon.x, busy: 0 };
    const say = (key: string, p?: Player, gap = 5) => { if (g.now - lastSay < gap) return; lastSay = g.now; void g.say(key, p ? { p } : {}).catch(() => {}); };
    const left = (f: Flyer) => (open ? -bound : -A + (f.room * 2 * A) / L.ROOMS + 0.9), right = (f: Flyer) => (open ? bound : -A + ((f.room + 1) * 2 * A) / L.ROOMS - 0.9);
    const back = () => wy + WHALE_H * L.WS, pan = (x: number) => clamp(x / A, -1, 1) * 0.7;
    const flying = () => fs.filter(f => f.st === 'fly');

    // ---------------------------------------------------------------- everybody on the back of the whale
    const order = r.shuffle(g.players), rows = n > 20 ? 3 : n > 8 ? 2 : 1, per = Math.ceil(n / rows);
    order.forEach((p, i) => {
      const u = w.puppet(p), k = i % per, row = Math.floor(i / per), many = Math.min(per, n - row * per), wideRow = Math.min(1.5 * whale.scale * 0.78, many * 2.1 * S), x = many === 1 ? 0 : (k / (many - 1) - 0.5) * wideRow, i0 = first.indexOf(p);
      const f: Flyer = { p, u, st: 'whale', x, y: 0, z: row * 0.55, dir: (i % L.ROOMS) % 2 === Math.floor(i / L.ROOMS) % 2 ? 1 : -1, xv: 0, vy: 0, push: 0, n: i0 === 0 ? 4 : i0 > 0 ? 3 : 2, room: 0, safe: 0, daze: 0, top: 0, owe: 0, t: 0, from: [0, 0], to: [0, 0], charge: 0, slot: 0, drag: 0, stole: -1 + r.next() * 0.001, thefts: 0, took: 0, robbed: 0, lost: 0, falls: 0, pecks: 0, best: 0, how: 0, why: '', foe: null, foeAt: -9, tone: '', note: '', label: '', upAt: 0, tagAt: 0, bx: x, by: 0, bvx: 0, bvy: 0, due: 0, col: new THREE.Color(p.c) };
      f.room = L.ROOMS === 1 ? 0 : Math.min(L.ROOMS - 1, Math.floor(((x / wideRow + 0.5) * 0.999) * L.ROOMS)); u.scale = S; u.mood = 'idle'; u.face = x < 0 ? 1 : -1; fs.push(f); of.set(p, f);
    });
    // the same number in every room, going both ways in each of them
    { const byX = [...fs].sort((a, b) => a.x - b.x || a.z - b.z); byX.forEach((f, i) => { f.room = Math.min(L.ROOMS - 1, Math.floor((i * L.ROOMS) / n)); f.dir = i % 2 ? 1 : -1; }); }
    const seatY = (f: Flyer, s = whale.scale) => { const q = clamp(f.x / (s * 0.86), -0.97, 0.97), base = s * (0.98 + 0.44 * Math.sqrt(1 - q * q)); return base - (f.z / 0.55) * 1.0 * S; };
    const PADS = { k: 'btn', mode: 'hold', label: 'HOLD', sub: 'Hold: up. Let go: down.' } as const;
    g.pads(p => ({ ...PADS, tone: p.c, note: of.get(p)!.n > 2 ? `You start with ${of.get(p)!.n} balloons` : 'You have 2 balloons' }));

    // ---------------------------------------------------------------- balloons on the move
    const fly = (from: Flyer | null, to: Flyer | null, k: number, x: number, y: number, col: THREE.Color) => { const m = Math.min(6, k); for (let i = 0; i < m; i++) { const share = Math.floor(k / m) + (i < k % m ? 1 : 0); if (to) to.due += share; loose.push({ x: x + (i - m / 2) * 0.3, y, to, t: -i * 0.05, secs: to ? 0.45 : 4, k: share, col, ph: i * 1.7 + x }); } while (loose.length > 90) { const q = loose.shift()!; if (q.to) q.to.due -= q.k; } };
    const pop = (f: Flyer, k = 1) => { const m = Math.min(k, f.n); f.n -= m; for (let i = 0; i < m; i++) { g.play('pop', { delay: i * 0.08, pan: pan(f.x) }); w.bits.burst('paper', f.x + r.range(-0.6, 0.6), f.y + 4 * S, 0.5, 5, { colours: [f.p.c, '#ffffff'], speed: 4, up: 3, size: 0.24 }); } if (f.n <= 0) drop(f); return m; };
    const shame = (f: Flyer, how: number, why: string) => { if (how < f.how) return; f.how = how; f.why = why; snaps.set(f.p, new Map(fs.map(q => [q.p, q.n]))); g.moment(f.p, how); };
    const drop = (f: Flyer) => {
      if (f.st !== 'fly') return; f.st = 'fall'; f.n = 0; f.falls++; f.vy = Math.max(f.vy, 3); f.foe = null; f.u.mood = 'flail'; f.drag = 0; g.play('whistle', { rate: 1.1, vol: 0.5, pan: pan(f.x) }); if (f.falls > 1) shame(f, 2 + f.falls * 0.5, `Fell into the sea ${times(f.falls)}`);
      g.fx(f.p, { m: 'NO BALLOONS!', sub: 'Down you go', v: [80, 40, 120], s: 'hurt', ms: 1200 }); g.up(f.p, { label: 'AAAH!', sub: 'The whale will help', note: '', tone: '#1f7389' }); f.label = f.note = f.tone = ''; if (f.p === g.leastSeen() || r.chance(0.5)) say('air.fall', f.p);
    };
    const rob = (a: Flyer, b: Flyer) => {
      const k = Math.ceil(b.n / 2), had = b.n; if (had >= 5) shame(b, 2 + had * 0.22, had >= 9 ? `Had ${had} balloons. Then met ${a.p.name}` : `Lost ${k} balloons to one pair of feet`);
      b.n -= k; a.n += k; a.stole = clock; a.thefts++; a.took += k; a.best = Math.max(a.best, a.n); b.robbed++; b.lost = Math.max(b.lost, k); if (b.robbed > 3 && b.how < 2.4) shame(b, 2 + b.robbed * 0.1, `Robbed ${times(b.robbed)}. Said thank you`);
      fly(b, a, k, b.x, b.y + 4 * S, b.col); a.vy = 8; a.owe = 0; a.u.punch(0.45); b.vy = -5; b.safe = clock + g.kind(b.p, g.tough(2, 1.5, 1.2), 2.6) + (n > 20 ? 0.9 : n > 12 ? 0.5 : 0); b.daze = 0.45; b.u.punch(-0.8); b.u.jolt(a.x < b.x ? 0.4 : -0.4); a.foe = b.foe = null;
      g.play('boing', { vol: few ? 0.8 : 0.5, pan: pan(a.x), rate: 1.05 }); g.sound.ladder(Math.min(12, k + 2), 0.35); w.bits.burst('star', a.x, a.y, 1.2, few ? 7 : 4, { speed: 4, up: 3 }); if (k >= 4) { if (g.now - lastHit > (few ? 3 : 7)) { lastHit = g.now; g.hit(b.u, k >= 6 ? 2 : 1, a.p.c); } g.play('gasp', { vol: 0.6 }); }
      const secs = 1.25; const mine = w.owner === a.p || w.owner === b.p; if (few || mine || (k >= 3 && g.now - lastTag > 0.8)) { lastTag = g.now; w.tag(a.u, k > 1 ? `${a.p.name} takes ${k}` : `${a.p.name} +1`, { c: a.p.c, secs, size: k >= 4 ? 1.25 : 0.95 }); if (few || mine || k >= 5) w.tag(b.u, k > 1 ? `from ${b.p.name}` : b.n ? `${b.p.name} ${b.n}` : `${b.p.name}!`, { c: b.p.c, secs, size: k >= 4 && few ? 1.15 : 0.85 }); a.tagAt = b.tagAt = g.now + secs; }
      g.fx(a.p, { m: `+${k}`, sub: `from ${b.p.name}`, v: [30, 20, 30], s: 'coin', ms: 900 }); g.fx(b.p, { m: 'ROBBED!', sub: `${a.p.name} took ${k}`, v: [90, 40, 60], s: 'hurt', ms: 1100 });
      if (b.n <= 0) drop(b); else if (k >= 3) say('air.steal', r.chance(0.5) ? b.p : a.p, 6);
    };
    const spray = (x: number, h: number, secs: number) => { const q = jets.reduce((a, b) => (a.t / a.secs > b.t / b.secs ? a : b)); q.t = 0; q.secs = secs; q.h = h; q.x = x; };
    /** the whale sends somebody back up */
    const fire = (f: Flyer) => {
      const k = clamp(f.charge), x1 = clamp(f.x + r.range(-3, 3), left(f), right(f)); f.st = 'shot'; f.t = 0; f.n = 1; f.from = [f.x, f.y]; f.to = [x1, lerp(0.4, 0.86, k) * TOP]; f.dir = r.chance(0.5) ? 1 : -1; f.safe = clock + 2.4; f.u.mood = 'flail';
      spray(f.x, f.to[1] * 0.85, 0.8); g.play('splash', { rate: 1.2, pan: pan(f.x) }); g.play('deflate', { rate: 0.7, vol: 0.5 }); whale.punch(-0.12); w.bits.burst('drop', f.x, 1, 1.4, 14, { colours: SPRAY, speed: 4, up: 15, size: 0.34 });
      for (const q of fs) if (q !== f && q.st === 'fly' && Math.abs(q.x - f.x) < 1.35 * S && q.y < f.to[1] + 1) { q.vy = 10; q.daze = 0.7; q.push += (q.x < f.x ? -1 : 1) * 3; q.u.punch(0.4); g.fx(q.p, { m: 'SPLOOSH!', sub: `That was ${f.p.name}`, v: [60, 30, 60], s: 'pop', ms: 900 }); if (few) w.tag(q.u, 'Sploosh!', { c: '#1f7389', secs: 0.9 }); }
      g.fx(f.p, { m: 'WHOOSH!', sub: 'One new balloon', v: [120], s: 'pop', ms: 900 }); g.up(f.p, { label: 'HOLD', sub: PADS.sub, tone: f.p.c, meter: 0, note: 'Land on somebody!' }); f.label = 'HOLD'; if (!few) { w.tag(f.u, f.p.name, { c: f.p.c, secs: 1.6, size: 0.9 }); f.tagAt = g.now + 1.6; }
    };

    // ---------------------------------------------------------------- traps
    const spots = nasties(g, F * 0.17, F * 0.8, 6); for (const q of spots) if (Math.abs(q.at - LEAP) < 2.6) q.at = q.at < LEAP ? LEAP - 3 : LEAP + 3.6; const todo = [...spots];
    const send = (q: Nasty) => {
      const live = flying(); if (q.what === 'jelly') {
        const o = trapJelly(q.by ? q.by.name : 'mistake'), dir = r.chance(0.5) ? 1 : -1, para = new THREE.Mesh(new THREE.SphereGeometry(1.7, 14, 6, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshStandardMaterial({ color: q.by ? q.by.c : '#fff3dc', side: THREE.DoubleSide, roughness: 0.9 })); para.scale.set(1, 0.7, 0.5); para.position.y = 3.6; o.add(para);
        for (const x of [-1.6, -0.6, 0.6, 1.6]) { const s = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 2.5, 4), new THREE.MeshBasicMaterial({ color: '#4a3a4e' })); s.position.set(x * 0.75, 2.45, 0); s.rotation.z = -x * 0.13; o.add(s); }
        o.scale.setScalar(S * 0.95); o.traverse(m => { m.castShadow = false; }); w.add(o, -dir * (wide + 4), TOP * 0.62, 0.7); w.film(o); const boss = q.by ? rider(g, q.by, 0.55 * S) : null; blame(g, q); beasts.push({ n: q, u: boss ?? whale, boss, x: -dir * (wide + 3), y: TOP * r.range(0.5, 0.75), vx: dir * 3.1, vy: 0, st: 'drift', t: 0, target: null, bites: 0, o, hit: new Set() }); g.play('ding', { rate: 0.8 });
      } else if (q.what === 'goose') {
        const u = w.extra(GOOSE, '#ff7f1f'), t = rich(live), dir = t && t.x > 0 ? 1 : -1; u.scale = 1.25 * S; u.mood = 'flail'; u.face = dir; const b: Beast = { n: q, u, boss: q.by ? rider(g, q.by, 0.55 * S) : null, x: -dir * (wide + 3), y: t ? t.y + 1 : TOP * 0.6, vx: 0, vy: 0, st: 'aim', t: 0, target: t, bites: 0, o: null, hit: new Set() }; u.place(b.x, b.y, 0.9); beasts.push(b); blame(g, q, u); for (const k of [0, 0.45, 0.8]) g.play('horn', { rate: 1.5 + k * 0.4, vol: 0.7, delay: k, pan: -dir * 0.8 });
      } else {
        const t = live.length ? r.pick(live.filter(f => f.n >= 2).length ? live.filter(f => f.n >= 2) : live) : null, u = w.extra(PIANO, '#6a3b1e'); u.scale = 1.45 * S; u.mood = 'float'; const b: Beast = { n: q, u, boss: q.by ? rider(g, q.by, 0.55 * S) : null, x: t ? t.x : 0, y: TOP + 3.2 * S, vx: 0, vy: 0, st: 'aim', t: 0, target: t, bites: 0, o: null, hit: new Set() }; u.place(b.x, TOP + 9 * S, 0.8); beasts.push(b); blame(g, q, u); g.play('creak'); g.play('whistle', { rate: 0.7, delay: 0.5 });
      }
    };
    const rich = (l: Flyer[]) => l.reduce((a: Flyer | null, b) => (!a || b.n > a.n || (b.n === a.n && b.stole > a.stole) ? b : a), null);
    const gone = (b: Beast) => { if (b.u !== whale) { b.u.visible = false; w.untag(b.u); } if (b.boss) { b.boss.visible = false; w.untag(b.boss); } if (b.o) b.o.visible = false; beasts.splice(beasts.indexOf(b), 1); };
    const beast = (b: Beast, dt: number) => {
      b.t += dt; const u = b.u, whose = b.n.by, by = whose ? whose.name : '';
      if (b.n.what === 'goose') {
        const t = b.target && b.target.st === 'fly' ? b.target : (b.target = rich(flying()));
        if (b.st === 'aim') { b.x = damp(b.x, Math.sign(b.x) * (wide - 1.2), 3, dt); if (t) b.y = damp(b.y, t.y + 1, 4, dt); u.spin = Math.sin(clock * 24) * 0.07; if (b.t > g.tough(2, 1.6, 1.3)) { b.st = 'go'; b.t = 0; g.play('whoosh'); } }
        else if (b.st === 'go' && t) { const dx = t.x - b.x, dy = t.y + 1.2 * S - b.y, d = Math.sqrt(dx * dx + dy * dy) || 1, v = g.tough(8, 9.5, 11); b.vx = damp(b.vx, (dx / d) * v, 3.4, dt); b.vy = damp(b.vy, (dy / d) * v, 2.6, dt); b.x += b.vx * dt; b.y += b.vy * dt; u.spin = -Math.sign(b.vx) * 0.12;
          if (d < 1.35 * S) { b.bites++; if (t.n > 1) pop(t); t.pecks++; t.daze = 0.4; t.push += Math.sign(b.vx) * 5; t.u.punch(-0.5); g.play('horn', { rate: 1.8 }); g.play('bang', { vol: 0.35 }); w.bits.burst('feather', b.x, b.y + 1, 1.3, 7, { colours: ['#ffffff'], speed: 4 }); w.tag(t.u, 'HONK!', { c: '#ff7f1f', secs: 1 }); t.tagAt = g.now + 1; g.fx(t.p, { m: 'HONK!', sub: whose ? (whose === t.p ? 'Your own goose bit you' : `${by}'s goose bit you`) : 'A goose bit you', v: [90, 40, 90], s: 'hurt', ms: 1000 }); shame(t, whose ? 3 : 2.3, whose ? (whose === t.p ? 'Bitten by their own goose' : `Popped by ${by}'s goose`) : 'Lost two balloons to one goose'); if (b.bites > 1) { b.st = 'off'; b.vx = Math.sign(b.vx || 1) * 10; b.vy = 4; g.play('laugh', { vol: 0.5 }); } else { b.st = 'turn'; b.t = 0; b.vy = 5; } }
          else if (b.t > 6) { b.st = 'off'; b.vx = Math.sign(b.vx || 1) * 10; b.vy = 3; } }
        else if (b.st === 'turn') { b.x += b.vx * dt; b.y += b.vy * dt; b.vx = damp(b.vx, 0, 2, dt); if (b.t > 0.8) { b.st = 'go'; b.t = 0; } }
        else { b.vx ||= 9; b.x += b.vx * dt; b.y += b.vy * dt; if (Math.abs(b.x) > wide + 6) { gone(b); return; } }
        u.x = b.x; u.y = b.y + Math.sin(clock * 9) * 0.15; u.z = 0.9; u.vx = b.vx; if (b.st !== 'aim' && Math.abs(b.vx) > 0.6) u.face = b.vx > 0 ? 1 : -1; if (r.chance(dt * 6)) w.bits.burst('feather', b.x, b.y + 1, 0.8, 1, { colours: ['#ffffff'], speed: 1 });
      } else if (b.n.what === 'jelly') {
        b.x += b.vx * dt; const y = b.y + Math.sin(b.t * 1.3) * 1.1 - b.t * 0.2, o = b.o!; o.position.set(b.x, y, 0.5); o.rotation.z = Math.sin(b.t * 1.7) * 0.09; b.bites = damp(b.bites, 0, 6, dt); const q = o.getObjectByName('wob'); if (q) { const s = 1 + Math.sin(clock * 7) * 0.05 + b.bites; q.scale.set(1 / Math.sqrt(s), s, 1 / Math.sqrt(s)); }
        for (const f of fs) if (f.st === 'fly' && !b.hit.has(f) && Math.abs(f.x - b.x) < 1.35 * S && f.y - y < 1.6 * S && f.y - y > -1.6 * S) { b.hit.add(f); b.bites = -0.5; f.vy = 17; f.daze = 0.55; f.safe = Math.max(f.safe, clock + 0.8); f.u.punch(0.8); g.play('boing', { rate: 0.7, pan: pan(f.x) }); w.bits.burst('dot', f.x, y + 1, 1.2, 8, { colours: ['#d31b8f', '#ff8fd0'], speed: 5 }); w.tag(f.u, 'BOING!', { c: '#d31b8f', secs: 0.9 }); f.tagAt = g.now + 0.9; g.fx(f.p, { m: 'BOING!', sub: 'Now drop on somebody!', v: [60, 30, 90], s: 'pop', ms: 900 }); if (f.p === whose) shame(f, 2.6, 'Bounced off their own jelly'); }
        if (b.boss) { b.boss.x = b.x; b.boss.y = y + 3.6 * S; b.boss.z = 0.4; } if (Math.abs(b.x) > wide + 6) { gone(b); return; }
      } else {
        const t = b.target; if (b.st === 'aim') { if (t && t.st === 'fly') b.x = damp(b.x, t.x + t.xv * 0.5, 2.4, dt); u.y = damp(u.y, TOP + 2.2 * S, 3, dt); b.y = u.y; u.spin = Math.sin(clock * 5) * 0.12; if (r.chance(dt * 8)) w.bits.burst('note', b.x, b.y, 1, 1, { colours: ['#1d1a26'], speed: 1, up: -3, gravity: 5 }); if (b.t > g.tough(2, 1.7, 1.4)) { b.st = 'fall'; b.vy = -2; g.play('crack'); } }
        else if (b.st === 'fall') { b.vy = Math.max(-15, b.vy - 24 * dt); b.y += b.vy * dt; u.spin = Math.sin(b.y * 0.7) * 0.25; for (const f of fs) if (f.st === 'fly' && Math.abs(f.x - b.x) < 1.6 * S && b.y < f.y + 3.4 * S && b.y > f.y - 1.5) { b.st = 'hang'; b.t = 0; b.target = f; f.drag = g.tough(2.6, 3.6, 4.4); f.vy = -7; f.u.punch(-0.7); g.play('crash'); w.shake(0.3); w.tag(f.u, `${f.p.name}, on the piano`, { c: f.p.c, secs: 2 }); f.tagAt = g.now + 2; g.fx(f.p, { m: 'PLONK!', sub: whose ? (whose === f.p ? 'That was your piano' : `${by}'s piano is on your strings`) : 'A piano is on your strings', v: [160, 40, 160], s: 'hurt', ms: 1500 }); shame(f, whose ? 3.4 : 2.7, whose ? (whose === f.p ? 'Dragged down by their own piano' : `Went down with ${by}'s piano`) : 'Played a waltz all the way down'); break; } }
        else if (b.st === 'hang') { const f = b.target!; b.x = damp(b.x, f.x, 10, dt); b.y = f.y - 2.9 * S; u.spin = Math.sin(b.t * 3) * 0.2; const beat = Math.floor(b.t * 3.6); if (beat !== b.bites) { b.bites = beat; g.sound.ladder([2, 5, 5, 1, 4, 4, 0, 3, 3, 1, 4, 4][beat % 12]!, beat % 3 ? 0.3 : 0.6); w.bits.burst('note', b.x, b.y + 2, 1.2, 1, { colours: ['#1d1a26'], speed: 1.5, up: 3 }); } if (f.st !== 'fly' || f.drag <= 0) { b.st = 'loose'; b.vy = 1; g.play('zap', { vol: 0.4 }); } }
        else { b.vy -= 22 * dt; b.y += b.vy * dt; u.spin += dt * 2; u.mood = 'flail'; }
        u.x = b.x; u.y = b.y; u.z = b.st === 'hang' ? 0.6 : 0.9; u.vy = b.vy;
        if (b.y < -1.6 && b.st !== 'aim') { if (b.st === 'hang' && b.target) b.target.drag = 0; g.play('splash', { rate: 0.7 }); g.sound.ladder(0, 0.6); g.sound.ladder(1, 0.6); w.bits.burst('drop', b.x, 0.4, 1.6, 34, { colours: SPRAY, speed: 7, up: 12, size: 0.42 }); w.shake(0.25); for (const f of fs) if (f.st === 'whale' && Math.abs(f.x - b.x) < 3) f.u.punch(-0.6); gone(b); return; }
      }
      if (b.boss && b.n.what !== 'jelly') { const m = b.boss; m.x = u.x; m.y = u.y + u.tall * (b.n.what === 'goose' ? 0.62 : 0.84); m.z = u.z - 0.05; m.face = u.face; m.spin = u.spin; m.vx = u.vx; }
    };

    // ---------------------------------------------------------------- one body
    const step = (f: Flyer, dt: number) => {
      f.t += dt; f.daze = Math.max(0, f.daze - dt); f.push = damp(f.push, 0, 2.2, dt);
      if (f.st === 'fly') {
        const heavy = f.p.body.heft, up = f.p.held && f.daze <= 0, boot = f.drag > 0; f.drag = Math.max(0, f.drag - dt);
        const vt = boot ? (up ? -1.6 : -5) : up ? RISE / Math.sqrt(heavy) : -SINK * Math.sqrt(heavy) * (1 - Math.min(0.22, f.n * 0.014)); f.vy = damp(f.vy, vt, f.daze > 0 ? 1.4 : K, dt);
        const pay = f.owe * Math.min(1, dt / 0.2); f.owe -= pay; f.y += f.vy * dt + pay;
        f.xv = damp(f.xv, f.dir * SPEED * (0.55 + 0.45 * f.p.body.stride), 3.5, dt); f.x += (f.xv + f.push) * dt; const a = left(f), b = right(f);
        if (f.x < a) { f.x = Math.max(f.x, a - 0.6); f.dir = 1; f.push = Math.max(0, f.push); f.xv = Math.max(f.xv, -0.5); } else if (f.x > b) { f.x = Math.min(f.x, b + 0.6); f.dir = -1; f.push = Math.min(0, f.push); f.xv = Math.min(f.xv, 0.5); }
        if (f.y > TOP) { f.y = TOP; f.vy = Math.min(f.vy, 0); } f.top = f.y > ZONE ? f.top + dt : Math.max(0, f.top - dt * 2);
        if (f.y < 0.15) { f.y = 0.15; f.vy = 13.5; f.daze = 0.45; f.owe = 0; if (f.drag <= 0) { spray(f.x, 1.7, 0.5); g.play('splash', { vol: few ? 0.4 : 0.2, rate: 1.5, pan: pan(f.x) }); w.bits.burst('drop', f.x, 0.3, 1.6, 6, { colours: SPRAY, speed: 3, up: 8, size: 0.26 }); f.u.punch(0.5); g.fx(f.p, { v: [40] }); } }
      } else if (f.st === 'fall') { f.vy = Math.max(-13, f.vy - 17 * dt); f.y += f.vy * dt; f.x = clamp(f.x + f.xv * 0.4 * dt, -A, A); if (f.y < -0.6) { f.st = 'whale'; f.t = 0; f.charge = 0; f.from = [f.x, 0]; f.slot = slot(); g.play('splash', { pan: pan(f.x) }); w.bits.burst('drop', f.x, 0.3, 1.8, 20, { colours: SPRAY, speed: 5, up: 10, size: 0.36 }); w.shake(0.08); g.up(f.p, { label: 'HOLD', sub: 'Fill the whale, then let go!', tone: '#1f7389', meter: 0, note: 'The whale has you' }); } }
      else if (f.st === 'whale' && phase !== 'pre') { f.x = damp(f.x, whale.x + f.slot * 1.5 * S, 6, dt); const y = back() - 0.12 * Math.abs(f.slot); f.y = f.t < 0.35 ? lerp(-3, y, f.t / 0.35) : y; if (f.t > 0.5 && phase === 'fly') { const was = f.charge; if (f.p.held) f.charge += dt / 1.3; else if (f.charge < 0.25) f.charge = Math.max(f.charge, (f.t - 1.2) / 6); if (Math.floor(was * 5) !== Math.floor(f.charge * 5)) g.up(f.p, { meter: clamp(f.charge) }); const full = f.charge >= 1; if ((full || (!f.p.held && f.t > 1.1 && was > 0.12) || f.t > 2.7) && !leaping()) fire(f); } }
      else if (f.st === 'shot') { const k = clamp(f.t / 0.95); f.x = lerp(f.from[0], f.to[0], smooth(k)); f.y = lerp(f.from[1], f.to[1], 1 - (1 - k) ** 2) + Math.sin(k * Math.PI) * 0.8; if (k >= 1) { f.st = 'fly'; f.vy = 1; f.xv = f.dir * 1; f.owe = 0; f.u.punch(0.3); } }
      else if (f.st === 'home') { if (f.t < 9 && f.y > -5 && f.charge < 1) { f.vy = Math.max(-13, f.vy - 17 * dt); f.y += f.vy * dt; if (f.y < -0.5) { f.charge = 1; f.t = 0; g.play('splash', { vol: 0.6 }); w.bits.burst('drop', f.x, 0.3, 1.8, 14, { colours: SPRAY, speed: 5, up: 9, size: 0.34 }); } } else { f.x = damp(f.x, whale.x + f.slot * 1.35 * S, 3, dt); f.y = damp(f.y, back() - 0.12 * Math.abs(f.slot), 5, dt); } }
    };
    const slot = () => { const used = new Set(fs.filter(f => (f.st === 'whale' || (f.st === 'home' && f.charge)) && f.t >= 0).map(f => f.slot)); for (const k of [0, 1, -1, 2, -2, 3, -3, 4, -4, 5, -5]) if (!used.has(k)) return k; return 0; };
    const leaping = () => leapt > 0 && clock < LEAP + 2.5;

    // ---------------------------------------------------------------- who meets whom
    const meet = (dt: number) => {
      const l = flying(); for (const f of l) { f.foe = null; f.foeAt = 9; }
      for (let i = 0; i < l.length; i++) for (let j = i + 1; j < l.length; j++) {
        const p = l[i]!, q = l[j]!; if (!open && p.room !== q.room) continue; const dx = q.x - p.x, ad = Math.abs(dx), dy = q.y - p.y, shut = (p.xv - q.xv) * Math.sign(dx || 1);
        if (shut > 1.5 && Math.abs(dy) < 6 * S) { const t = (ad - W * 0.5) / shut; if (t > -0.1 && t < 1.15) { if (t < p.foeAt) { p.foe = q; p.foeAt = t; } if (t < q.foeAt) { q.foe = p; q.foeAt = t; } } }
        if (ad > W || Math.abs(dy) > H * 1.2) continue; const a = dy > 0 ? q : p, b = dy > 0 ? p : q, d = Math.abs(dy), edge = g.kind(a.p, 0.42, 0.3) * H;
        if (d > edge) { if (a.vy > b.vy + 0.8 || a.daze > 0.3) continue; if (clock < b.safe) { if (a.vy < 2) { a.vy = 4; a.u.punch(0.2); g.play('squeak', { vol: 0.25 }); } } else if (alone1 && !a.p.bot && !a.p.touched) { /* against the house nobody wins in their sleep: a pair of dangling feet takes nothing */ a.vy = 6; a.u.punch(0.3); g.play('squeak', { vol: 0.3 }); } else rob(a, b); }
        else { // side to side: a soft bump, and both turn round
          const s = Math.sign(dx || (i % 2 ? 1 : -1)); if (shut > 0) { p.dir = -s; q.dir = s; p.xv = -s * 2.4; q.xv = s * 2.4; p.u.punch(-0.22); q.u.punch(-0.22); p.u.jolt(-s * 0.2); q.u.jolt(s * 0.2); g.play('squeak', { vol: 0.3, pan: pan(p.x), rate: 0.8 }); const v = 1.4; a.vy += v; b.vy -= v; } p.x -= s * dt * 2.5; q.x += s * dt * 2.5;
        }
      }
    };

    // ---------------------------------------------------------------- the ceiling and its landlord
    const landlord = (dt: number) => {
      const l = flying().filter(f => f.top > 0.6).sort((a, b) => b.top - a.top), t = l[0] ?? null, limit = g.tough(4, 2.8, 2.3), hy = V + FLOOR - 1.75;
      if (watch.busy > 0) { watch.busy -= dt; pigeon.y = damp(pigeon.y, hy, 5, dt); pigeon.spin = damp(pigeon.spin, 0, 6, dt); }
      else if (t && phase === 'fly') { if (watch.of !== t) { watch.of = t; } watch.x = damp(watch.x, t.x + t.xv * 0.25, 4.5, dt); pigeon.spin = Math.sin(clock * 20) * 0.05; if (Math.abs(watch.x - t.x) < 2) pigeon.y = damp(pigeon.y, Math.min(hy, t.y + 4.6 * S - 0.3), 3, dt);
        for (const f of l) if (f.top > limit) { f.top = 0; f.vy = -6; f.daze = 0.5; f.pecks++; pop(f); g.fx(f.p, { m: 'PECK!', sub: 'The pigeon lives up there', v: [70, 30, 70], s: 'pop', ms: 1200 }); if (f.pecks > 2) shame(f, 2.1 + f.pecks * 0.12, `Pecked by the same pigeon ${times(f.pecks)}`); if (f === t) { watch.busy = 0.7; pigeon.punch(-0.5); g.play('squeak', { rate: 0.6 }); if (few || w.owner === f.p || g.now - lastPeck > 2.5) { lastPeck = g.now; w.tag(f.u, 'PECK!', { c: '#6c7785', secs: 1.1 }); f.tagAt = g.now + 1.1; } w.bits.burst('feather', f.x, f.y + 4 * S, 1, 5, { colours: ['#9aa3ad', '#dfe4ea'], speed: 3 }); } } }
      else { watch.x += Math.sin(clock * 0.4) * dt * 1.6; watch.x = clamp(watch.x, -wide + 2, wide - 2); pigeon.y = damp(pigeon.y, hy, 4, dt); pigeon.spin = 0; }
      const was = pigeon.x; pigeon.x = watch.x; pigeon.vx = (pigeon.x - was) / Math.max(dt, 1e-3); if (Math.abs(pigeon.vx) > 0.4) pigeon.face = pigeon.vx > 0 ? 1 : -1; pigeon.mood = pigeon.y < hy - 0.3 ? 'flail' : Math.abs(pigeon.vx) > 0.6 ? 'run' : 'idle';
    };

    // ---------------------------------------------------------------- the whale: a ferry most of the time, and once a comet
    const leapScale = Math.max(4.4, TOP * 0.56);
    const swim = (dt: number) => {
      const on = fs.filter(f => f.st === 'whale' || f.st === 'home' || f.st === 'fall');
      if (phase === 'fly' && !leapt && clock > LEAP - 1.7) { leapt = 1; leapDir = r.chance(0.5) ? 1 : -1; say('air.whale', undefined, 0); g.play('growl', { rate: 0.5 }); g.play('bubble'); for (const f of fs) if (f.st === 'whale') { f.charge = Math.max(f.charge, 0.6); fire(f); } }
      if (leapt === 1) { wy = damp(wy, -L.WS * WHALE_H - 7, 3, dt); if (r.chance(dt * 40)) { const x = -leapDir * wide * 0.66 + r.range(-3, 3); w.bits.burst('snow', x, 0.3, 1.8, 2, { colours: SPRAY, speed: 2, up: 5, size: 0.5 }); } if (r.chance(dt * 6)) w.shake(0.1); if (clock >= LEAP) { leapt = 2; whale.scale = leapScale; whale.face = leapDir; whale.mood = 'cheer'; whale.place(-leapDir * wide * 0.7, -leapScale * 1.6, 0.8); g.play('splash', { rate: 0.6 }); g.play('whoosh', { rate: 0.5 }); g.play('ooh'); g.play('horn', { rate: 0.35 }); w.shake(0.5); w.bits.burst('drop', -leapDir * wide * 0.66, 0.4, 2, 60, { colours: SPRAY, speed: 9, up: 18, size: 0.5 }); w.tag(whale, 'Excuse me!', { c: '#2f56d8', secs: 1.9, size: 1.25 }); } }
      else if (leapt === 2) { // right through the middle of the picture
        const k = clamp((clock - LEAP) / 2.2), x = lerp(-0.68, 0.68, k) * wide * leapDir, mid = lerp(-leapScale * 1.1, TOP * 0.62, Math.sin(k * Math.PI)); whale.x = x; whale.y = mid - leapScale * 0.95; whale.vx = 0; whale.z = 0.8; whale.spin = lerp(0.75, -0.75, k) * leapDir; if (r.chance(dt * 30)) w.bits.burst('drop', x - leapDir * leapScale * 0.7, mid, 1.2, 2, { colours: SPRAY, speed: 3, up: 1, size: 0.36 });
        const cs = Math.cos(whale.spin), sn = Math.sin(whale.spin); for (const f of fs) if (f.st === 'fly' && !hitByWhale.has(f)) { const dx = f.x - x, dy = f.y + S - mid, a = (dx * cs + dy * sn) / (leapScale * 0.95 + 0.4), b = (dy * cs - dx * sn) / (leapScale * 0.5 + 0.7); if (a * a + b * b < 1) { hitByWhale.add(f); const s = dx * leapDir > 0 ? leapDir : r.chance(0.5) ? 1 : -1; f.push = s * r.range(6, 11); f.dir = s; f.vy = dy > -1 ? r.range(9, 14) : -7; f.daze = 0.9; f.safe = Math.max(f.safe, clock + 1); f.u.punch(-0.8); g.play('boing', { rate: 0.55, vol: 0.6, pan: pan(f.x) }); w.bits.burst('star', f.x, f.y + S, 1.5, 4, { speed: 4 }); g.fx(f.p, { m: 'WHALE!', sub: 'It was only saying hello', v: [140, 40, 100], s: 'hurt', ms: 1100 }); shame(f, 1.9 + r.next() * 0.3, 'Flattened by a whale in red shoes'); } }
        for (const u of crew) u.y = Math.max(u.y, 0); if (k >= 1) { leapt = 3; w.untag(whale); g.play('splash', { rate: 0.5 }); g.play('crash', { vol: 0.5 }); g.play('cheer', { vol: 0.6, delay: 0.3 }); w.shake(0.6); w.bits.burst('drop', x, 0.5, 2, 80, { colours: SPRAY, speed: 11, up: 17, size: 0.5 }); whale.scale = L.WS; whale.mood = 'idle'; whale.spin = 0; whale.place(x, -L.WS * WHALE_H - 8, 1.1); wx = x; wy = -L.WS * WHALE_H - 8; } }
      if (leapt !== 2 && phase !== 'pre') { const want = on.length ? on.reduce((a, f) => a + (f.st === 'whale' ? f.from[0] : f.x), 0) / on.length : Math.sin(clock * 0.3) * wide * 0.6, x1 = phase === 'fly' ? clamp(want, -wide + 3, wide - 3) : 0; const was = wx; wx = damp(wx, x1, on.length ? 3 : 0.8, dt); if (leapt !== 1) wy = damp(wy, -WHALE_H * L.WS + (!few && (phase === 'chart' || phase === 'done') ? -3 : on.length ? 1.15 : 0.8), 3, dt); whale.scale = L.WS; whale.x = wx; whale.y = wy + Math.sin(g.now * 1.4) * 0.08; whale.z = 1.1; const v = (wx - was) / Math.max(dt, 1e-3); if (Math.abs(v) > 0.8) whale.face = v > 0 ? 1 : -1; }
    };

    // ---------------------------------------------------------------- everything, every step
    g.during(dt0 => {
      const dt = slowed(g, dt0); if (dt <= 0) return; if (phase === 'fly') { clock += dt; mile += (dt * L.LEN) / F; }
      if (phase === 'pre') for (const f of fs) if (f.st === 'whale') { f.y = whale.y + seatY(f); }
      swim(dt); for (const f of fs) if (f.st !== 'chart') step(f, dt);
      if (phase === 'fly') { meet(dt); for (const b of [...beasts]) beast(b, dt); landlord(dt); if (todo.length && clock > todo[0]!.at && flying().length) send(todo.shift()!); }
      else if (phase === 'still' || phase === 'chart') for (const b of [...beasts]) { b.u.mood = 'freeze'; }
      for (const f of fs) dress(f, dt);
      // ---- a bunch that belongs to nobody
      if (g.edition === 'gold' && phase === 'fly') { if (!gold.on) { gold.t -= dt; if (gold.t <= 0 && clock < F - 3) { gold.on = true; gold.dir = r.chance(0.5) ? 1 : -1; gold.x = -gold.dir * (wide + 1.5); gold.y = TOP * r.range(0.4, 0.8); gold.t = 0; g.play('chime'); } } else { gold.t += dt; gold.x += gold.dir * 2.5 * dt; const y = gold.y + Math.sin(gold.t * 1.1) * 1.8; if (r.chance(dt * 5)) w.bits.burst('spark', gold.x + r.range(-1, 1), y + 2 + r.range(-1, 1), 0.6, 1, { colours: ['#fff0a8'], speed: 0.6, up: 0.5, size: 0.4 }); for (const f of fs) if (gold.on && f.st === 'fly' && !(alone1 && !f.p.bot && !f.p.touched) && Math.abs(f.x - gold.x) < 1.7 * S && Math.abs(f.y + 1.6 * S - y - 1) < 2.6 * S) { gold.on = false; gold.t = 13; f.n += 5; f.stole = clock; f.best = Math.max(f.best, f.n); fly(null, f, 5, gold.x, y + 2, GOLD); g.play('coin'); g.sound.ladder(8); w.tag(f.u, `${f.p.name}: five more!`, { c: '#f5b52e', secs: 1.6, size: 1.15 }); f.tagAt = g.now + 1.6; g.fx(f.p, { m: '+5', sub: 'The golden bunch!', f: '#ffc61a', v: [60, 40, 60], s: 'coin', ms: 1200 }); } if (Math.abs(gold.x) > wide + 3) { gold.on = false; gold.t = 6; } } }
      if (g.edition === 'gusts' && phase === 'fly' && clock > gustAt && clock < F - 2.5) { gustAt = clock + r.range(6, 9); g.play('wind'); g.play('whoosh', { rate: 0.8, delay: 0.6 }); g.hud.toast('The wind is turning!', '#4fa9c4', 1.6); g.later(1, () => { if (phase !== 'fly') return; for (const f of flying()) { f.dir *= -1; f.u.jolt(f.dir * 0.4); } for (let i = 0; i < 16; i++) w.bits.burst('leaf', r.range(-wide, wide), r.range(1, TOP + 2), 0.5, 1, { colours: ['#fff3dc', '#ffd76a', '#f4a97e'], speed: 9, dx: r.chance(0.5) ? 1 : -1, up: 1, gravity: 2 }); }); }
      // ---- the judges row along
      const jump = leapt === 2 ? Math.sin(clamp((clock - LEAP) / 2.2) * Math.PI) * 3.4 : 0, bx = -L.A * 0.62 + Math.sin(g.now * 0.21) * 3, by = -0.5 + Math.sin(g.now * 1.3) * 0.12 + jump; place.boat.position.set(bx, by, -3.6); place.boat.rotation.z = Math.sin(g.now * 1.1) * 0.05 + jump * 0.12; crew.forEach((u, i) => { u.x = bx + (i ? 1.45 : -1.45); u.y = by + 0.55 + jump * 0.25; u.z = -3.45; u.spin = place.boat.rotation.z; u.mood = jump > 0.2 ? 'flail' : phase === 'done' ? 'cheer' : 'sit'; });
      // ---- who is on top, and what the phones say
      if (phase === 'fly' && g.now > rankAt) { rankAt = g.now + 0.45; tell(); }
    });

    /** what a body looks like while it does all that */
    const dress = (f: Flyer, dt: number) => {
      const u = f.u, st = f.st; if (st === 'chart') return; u.x = f.x; u.y = f.y; const row = phase === 'pre' ? f.z : st === 'whale' || st === 'home' ? 1.25 : st === 'fall' ? 1.4 : st === 'shot' ? 1.3 : (fs.indexOf(f) % 5) * 0.06; u.z = phase === 'pre' ? row : damp(u.z, row, 8, dt);
      if (st === 'fly') { const eye = f.foe; u.face = f.dir; u.vx = 0; u.vy = f.vy; u.mood = f.daze > 0.05 ? 'flail' : f.drag > 0 ? 'flail' : eye && eye.y < f.y - 0.5 ? 'air' : 'float'; const lean = f.daze > 0 ? 0.1 : eye ? 0.44 : 0.2; u.spin = damp(u.spin, -f.dir * lean * clamp(Math.abs(f.xv) / 2) - f.push * 0.05, eye ? 7 : 5, dt); u.ghost = clock < f.safe && f.n > 0 ? 0.35 + 0.25 * Math.sin(clock * 12) : 0; }
      else if (st === 'fall' || (st === 'home' && !f.charge)) { u.spin += dt * 7 * f.dir; u.vy = f.vy; u.mood = 'flail'; u.ghost = 0; }
      else if (st === 'whale' || st === 'home') { u.vx = u.vy = 0; if (phase !== 'pre') { u.spin = 0; u.mood = st === 'home' ? (phase === 'done' ? 'cheer' : 'sit') : f.p.held ? 'brace' : 'dizzy'; u.face = f.slot > 0 ? -1 : 1; } }
      else if (st === 'shot') { u.spin = Math.sin(f.t * 14) * 0.4; u.vy = 8; u.mood = 'flail'; }
    };
    const tell = () => {
      const all = fs.filter(f => f.st !== 'home').sort((a, b) => b.n - a.n || b.stole - a.stole), lead = all[0]!; if (lead !== richest && lead.n >= 6) { richest = lead; g.play('ding', { vol: 0.4 }); }
      all.forEach((f, i) => {
        // names: everybody in a small family, the three richest in a crowd, always with their number
        if (g.now > f.tagAt) { if (few) w.tag(f.u, f.st === 'fly' ? `${f.p.name} ${f.n}` : f.p.name, { c: f.p.c, size: w.owner === f.p ? 1.2 : i === 0 ? 1.05 : 0.86 }); else if (((i < 3 && clock > 3) || w.owner === f.p) && f.st === 'fly') w.tag(f.u, `${f.p.name} ${f.n}`, { c: f.p.c, secs: 0.6, size: w.owner === f.p ? 1.3 : 1 }); }
        if (f.st !== 'fly') return; const e = f.foe, near = e && clock > e.safe && f.y > e.y, danger = e && clock > f.safe && e.y > f.y + 0.6 * S, tone = danger ? '#e5342b' : near ? '#23994a' : f.p.c, label = f.p.touched ? String(f.n) : 'HOLD', note = f.drag > 0 ? 'Shake off the piano!' : f.top > 1 ? 'The pigeon is coming!' : danger ? `${e.p.name} is above you!` : near ? `Drop on ${e.p.name}!` : i === 0 && all.length > 1 ? `Most balloons of all. Look up!` : `${ordinal(i + 1)} of ${all.length}. ${lead.p.name} has ${lead.n}`;
        if ((tone !== f.tone || label !== f.label || note !== f.note) && g.now >= f.upAt) { f.upAt = g.now + 0.4; f.tone = tone; f.label = label; f.note = note; g.up(f.p, { tone, label, note, sub: f.p.touched ? 'Hold: up. Let go: down.' : PADS.sub }); }
      });
    };

    // ---------------------------------------------------------------- balloons, painted once for every picture
    const at = (f: Flyer, u: Puppet) => ({ x: u.x - Math.sin(u.spin) * u.tall * 0.42, y: u.y + u.tall * 0.96, z: u.z });
    w.paint(dt => {
      bunches.begin(); const worst = g.result?.worst?.p, old = w.replaying && worst ? snaps.get(worst) : null;
      for (const f of fs) {
        const u = f.u; if (!u.visible || (f.st === 'whale' && phase !== 'pre' && !old) || (f.st === 'home' && !old)) { f.bx = u.x; f.by = u.y + 3 * S; continue; }
        const m = old ? old.get(f.p) ?? 0 : f.n - f.due; if (m <= 0) continue; const a = at(f, u), s = f === champ && !w.replaying ? Math.min(S, 4.3 / reach(m)) : u.scale, big = Math.floor(m / 5), small = m % 5, count = big + small, size = 0.5 * Math.sqrt(big * 2.6 + small), sleepy = phase === 'pre', wantX = a.x - (f.st === 'fly' ? f.dir * 0.75 * s : 0) , wantY = a.y + (1.35 + size * 0.75) * s + (sleepy ? -0.25 * s : 0);
        if (f === champ && freed >= 0 && !w.replaying) { freed += dt; const rise = freed * freed * 2.6; if (rise > 14) continue; a.y += rise; a.x += Math.sin(freed * 2) * 0.5; }
        const lifted = f === champ && freed >= 0 && !w.replaying, wy1 = lifted ? a.y + (1.35 + size * 0.75) * s : wantY, k = Math.min(1, dt * 7); if (Math.abs(wantX - f.bx) + Math.abs(wy1 - f.by) > 9 || lifted) { f.bx = lifted ? a.x : wantX; f.by = wy1; } f.bx += (wantX - f.bx) * (lifted ? 0 : k); f.by += (wy1 - f.by) * Math.min(1, dt * 11); const bend = clamp((f.bx - a.x) * -0.12, -0.5, 0.5);
        for (let i = 0; i < count; i++) { const isBig = i < big, rr = (isBig ? 0.86 : 0.5) * s * (f.n === 1 && f.st !== 'chart' ? 0.86 : 1), q = count === 1 ? 0 : Math.sqrt(i + 0.35) * (big ? 0.74 : 0.52) * s, an = i * 2.4 + 0.5 + Math.sin(w.time * 1.3 + i) * 0.06, over = phase === 'fly' && !w.replaying ? Math.max(0, f.by + Math.sin(an) * q * 0.95 + rr * 1.3 - CEIL) : 0, /* against the ceiling a bunch goes flat and wide */ x = f.bx + Math.cos(an) * q * 1.05 + (i % 2 ? 1 : -1) * over * 0.55, y = f.by + Math.sin(an) * q * 0.95 - over + Math.sin(w.time * 2 + i * 2 + f.x) * 0.05, z = u.z - 0.25 + (count - i) * 0.03; bunches.put(x, y, z, rr, bend - (x - f.bx) * 0.12, f.col, isBig); bunches.tie(a.x, a.y, a.z - 0.02, x + bend * 0.5, y - rr * 1.2, z - 0.01); }
      }
      if (!w.replaying) for (const q of [...loose]) {
        q.t += dt; if (q.t < 0) { bunches.put(q.x, q.y, 1.2, 0.5 * S, 0, q.col); continue; } const k = clamp(q.t / q.secs);
        if (q.to) { const x = lerp(q.x, q.to.bx, smooth(k)), y = lerp(q.y, q.to.by, smooth(k)) + Math.sin(k * Math.PI) * 1.3; bunches.put(x, y, 1.2, (q.k >= 5 ? 0.8 : 0.5) * S, Math.sin(k * 9) * 0.3, q.col, q.k >= 5); if (k >= 1) { q.to.due -= q.k; loose.splice(loose.indexOf(q), 1); } }
        else { bunches.put(q.x + Math.sin(q.t * 2 + q.ph) * 0.7, q.y + q.t * 5, 0.4, 0.5 * S, Math.sin(q.t * 3 + q.ph) * 0.2, q.col); if (k >= 1) loose.splice(loose.indexOf(q), 1); }
      }
      if (gold.on && phase === 'fly' && !w.replaying) { const y = gold.y + Math.sin(gold.t * 1.1) * 1.8 + 2; for (let i = 0; i < 5; i++) { const a = i * 1.257, x = gold.x + Math.cos(a) * 0.62 * S, y1 = y + Math.sin(a) * 0.62 * S; bunches.put(x, y1, 0.3 + i * 0.03, 0.62 * S, 0, GOLD, true); bunches.tie(gold.x, y - 2.2 * S, 0.3, x, y1 - 0.7 * S, 0.29); } }
      if (phase === 'chart' || phase === 'done') if (!w.replaying) for (const f of fs) if (f.st === 'chart' && !(f === champ)) { const x0 = f.slot; bunches.tie(x0, -1.6, f.u.z - 0.1, f.u.x, f.u.y + 0.5 * S, f.u.z - 0.1, 0.045); for (let i = 1; i <= Math.min(f.n, Math.floor(h + 0.02)); i++) { const y = high(i) + 0.1, q = clamp((y + 1.6) / Math.max(0.1, f.u.y + 0.5 * S + 1.6)), x = lerp(x0, f.u.x, q); if (y < f.u.y + 0.4) bunches.tie(x - 0.24 * S, y, f.u.z - 0.08, x + 0.24 * S, y, f.u.z - 0.08, 0.06); } }
      if (hung >= 0 && champ && !w.replaying) { hung += dt; const k = clamp(hung / 0.75), y = L.CHAIR + 7.35 + 2.75 + (1 - k) ** 2 * 7, big = champ.n <= 10 ? 0 : Math.min(10, Math.floor(champ.n / 5)), all = big ? big + (champ.n % 5) : Math.max(2, champ.n); for (let i = 0; i < all; i++) { const s = i % 2 ? 1 : -1, j = Math.floor(i / 2), x = s * (6.1 - (j % 3) * 1.35), y1 = y + 1.5 + Math.floor(j / 3) * 0.8 + Math.sin(w.time * 1.8 + i * 2) * 0.12; bunches.put(x + Math.sin(w.time * 1.1 + i) * 0.1, y1, -0.6 + j * 0.03, i < big ? 0.86 : 0.62, Math.sin(w.time + i) * 0.08, champ.col, i < big); bunches.tie(s * (5.6 - j * 0.3), y - 0.2, -0.75, x, y1 - 0.9, -0.62, 0.03); } }
      if (snap.on && !w.replaying) { snap.t += dt; const y = Math.max(-2, snap.y - snap.t * snap.t * 9); if (y > -2) for (let i = 0; i < 7; i++) { const a = -2 + ((y + 2) * i) / 7, b = -2 + ((y + 2) * (i + 1)) / 7, q = snap.t * 2; bunches.tie(snap.x0 + Math.sin(i * 1.4 + q * 3) * q * 0.4, a, 0.8, snap.x0 + Math.sin((i + 1) * 1.4 + q * 3) * q * 0.4, b, 0.8, 0.045); } }
      bunches.end();
    });
    w.every(dt => {
      place.roll(mile, dt); if (w.replaying) { place.chair.visible = false; pigeon.visible = false; if (labels) labels.visible = false; } place.out.part = damp(place.out.part, slowSun && (phase === 'fly' || phase === 'still') ? 1 : 0, 1.5, dt); const up = clamp(mile / L.LEN); if (phase === 'pre' || phase === 'fly') place.sun.position.y = L.V * lerp(0.22, 0.5, up); place.sun.position.x = damp(place.sun.position.x, slowSun ? 0 : L.A * 0.2, 0.5, dt);
      for (const q of jets) { q.t += dt; const k = q.t / q.secs; q.j.set(k < 1 ? q.h * Math.min(1, k * 5) * (k > 0.6 ? (1 - k) / 0.4 : 1) : 0, k < 1 ? 1.1 * S * (1 - k * 0.6) : 0); q.j.o.position.set(q.x, 0, 1); }
      if (!open && phase === 'fly') for (const q of walls) q.position.y = damp(q.position.y, FLOOR, 3, dt);
      if (open && walls.length) for (const [i, q] of walls.entries()) { q.position.y -= dt * 11; q.position.x += (i % 2 ? 1 : -1) * dt * 2; if (q.position.y < -60) q.visible = false; }
      sides.forEach((q, i) => { const s = i ? 1 : -1, x = bound < A - 0.1 ? s * (bound + 3.4) : s * (A + 12); q.position.x = damp(q.position.x, phase === 'fly' || phase === 'still' ? x : s * (A + 18), 1.8, dt); });
    });

    // ---------------------------------------------------------------- thumbs
    g.onInput = (p, i) => {
      const f = of.get(p); if (!f) return; if (phase === 'chart' || phase === 'still' || phase === 'done') { f.u.jolt(r.chance(0.5) ? 0.3 : -0.3); return; }
      if (typeof i.v !== 'number' || f.st !== 'fly' || phase !== 'fly') return;
      // a press that comes late is owed what it would have done, and gets it back softly
      const late = clamp((g.ms - (i.t ?? g.ms)) / 1000, 0, 0.45), sign = p.held ? 1 : -1; f.owe += sign * late * (RISE + SINK) * (1 - Math.exp(-K * late)) * 0.6; f.vy = damp(f.vy, p.held ? RISE : -SINK, K, late);
    };
    g.botPlay = (p, dt, send) => {
      const f = of.get(p), b = p.bot!; if (!f || p.pad?.k !== 'btn') return false; if (phase !== 'fly') { if (phase === 'chart' && p.pad.mode === 'tap') { b.t -= dt; if (b.t < 0) { b.t = r.range(0.4, 1.5); send({ n: 1, t: g.ms }); } } return true; }
      b.t -= dt; if (b.t > 0) return true; b.t = r.range(0.08, 0.2) + (1 - b.speed) * 0.24; const set = (on: boolean) => { if (on !== p.held) send({ v: on ? 1 : 0, t: g.ms }); };
      if (f.st === 'whale') { set(f.charge < 0.35 + b.nerve * 0.6); return true; } if (f.st !== 'fly') return true;
      const skill = alone1 && b.npc ? b.skill * g.tough(0.4, 0.85, 1.1) : b.skill; if (skill < 0.3 && r.chance(0.5)) { set(Math.sin(clock * (0.8 + b.mood) + b.mood * 40) > -0.1); return true; }
      // whoever is met next decides everything: be above them when they pass, or well below
      let next: Flyer | null = null, when = 9; for (const q of fs) if (q !== f && q.st === 'fly' && (open || q.room === f.room) && Math.abs(q.y - f.y) < 7 * S) { const dx = q.x - f.x, ad = Math.abs(dx), shut = (f.xv - q.xv) * Math.sign(dx || 1), t = ad < W * 1.2 ? 0 : shut > 0.4 ? (ad - W) / shut : 9; if (t + (clock < q.safe && clock + t < q.safe ? 0.6 : 0) < when) { when = t; next = q; } }
      const noise = (1 - skill) * (alone1 && b.npc ? 2.7 : 2.4) * Math.sin(clock * 1.7 + b.mood * 50), cruise = ZONE * lerp(0.14 + b.mood * 0.6, 0.93, clamp(skill * 1.1 - 0.1)); let y = cruise + noise;
      if (next && when < 0.5 + skill * 1.6) { const q: Flyer = next, py = clamp(q.y + q.vy * Math.min(when, 0.45) * skill, 0, TOP), can = f.y + RISE * 0.85 * when; y = (can > py + 0.7 * H || f.y > py + 0.45 * H) && py + 0.8 * H < TOP ? py + (when < 0.15 ? 0.6 : 1.25) * H + noise : py - 2.2 * H + noise; if (alone1 && b.npc && !q.p.bot?.npc && q.p.touched) y += H * g.tough(0.7, 0.2, 0); if (y < 0.9) y = f.y > py ? py + 1.2 * H : 1.2; }
      y = clamp(y, 1.3, f.top > 1 + (1 - skill) ? ZONE - 1 : TOP); set(f.y + f.vy * 0.26 < y); return true;
    };

    // ---------------------------------------------------------------- curtain up: everybody rides in on the whale
    place.roll(0, 0); g.play('bubble'); g.play('growl', { rate: 0.45, vol: 0.7 }); { const a = g.now; await g.loop(dt => { if (r.chance(dt * 26)) w.bits.burst('snow', r.range(-5, 5), 0.2, 1.8, 2, { colours: SPRAY, speed: 2, up: 5, size: 0.42 }); return g.now - a > g.span(0.4, 0.8, 0.9); }); }
    g.play('splash', { rate: 0.55 }); g.play('horn', { rate: 0.35 }); g.play('ooh', { delay: 0.5 }); w.shake(0.35); w.bits.burst('drop', 0, 0.5, 2, 70, { colours: SPRAY, speed: 9, up: 15, size: 0.46 }); w.look(shot(V / 2 + FLOOR, V), g.span(1.8, 2.5, 3));
    const y0 = whale.y, y1 = n > 12 ? -14.2 : n > 6 ? -9.4 : -6.8; await g.loop((_, t) => { const k = clamp(t / 1.9), e = 1 + 2.2 * (k - 1) ** 3 + 1.2 * (k - 1) ** 2; whale.y = lerp(y0, y1, e); if (t < 1.2) w.bits.burst('drop', r.range(-6, 6), whale.y + whale.scale * 1.2, 1.4, 1, { colours: SPRAY, speed: 2, up: 1, size: 0.3 }); return k >= 1; });
    for (const f of fs) { f.u.mood = 'cheer'; } if (few) for (const f of fs) w.tag(f.u, first.includes(f.p) ? `${f.p.name} ${f.n}` : f.p.name, { c: f.p.c }); else fs.forEach((f, i) => g.later((i % 3) * 0.8, () => w.tag(f.u, f.p.name, { c: f.p.c, secs: 1.25, size: 0.85 })));
    g.hud.prompt('Hold to fly up. Let go to sink.', 'Land on heads and take their balloons!', false); await g.wait(few ? 1.1 : 2.2); await g.countdown('FLY!');

    // ---- up they go
    g.hud.prompt(null); whale.punch(-0.35); g.play('splash', { rate: 0.8 }); g.play('whoosh'); g.play('cheer', { vol: 0.6 }); w.shake(0.4); spray(0, TOP * 0.7, 1.3); spray(-L.A * 0.4, TOP * 0.5, 1); spray(L.A * 0.4, TOP * 0.5, 1); w.bits.burst('drop', 0, 2, 2, 60, { colours: SPRAY, speed: 10, up: 18, size: 0.4 });
    for (const rm of Array.from({ length: L.ROOMS }, (_, i) => i)) { const l = r.shuffle(fs.filter(f => f.room === rm)); l.forEach((f, i) => { f.st = 'shot'; f.t = -r.range(0, 0.15); f.from = [f.x, f.y]; const a = left(f), b = right(f); f.to = [lerp(a + 0.6, b - 0.6, l.length === 1 ? 0.5 : i / (l.length - 1)), TOP * (0.35 + 0.5 * ((i * 0.618 + 0.2) % 1))]; f.safe = 2.6; }); }
    phase = 'fly'; wx = 0; wy = whale.y; whale.scale = L.WS; whale.place(0, -L.WS * WHALE_H - 3, 1.1); wy = whale.y; w.chase(shot(V / 2 + FLOOR, V), 4);
    w.own = u => { const v = 8.4 * Math.max(1.25, S), h = clamp(u.y + 2.1 * S, FLOOR + v / 2, V + FLOOR - v / 2); return { x: clamp(u.x, -A + v * 0.55, A - v * 0.55), y: h + 0.8, z: v / 2 / Math.tan((15 * Math.PI) / 180), lx: clamp(u.x, -A + v * 0.55, A - v * 0.55), ly: h, lz: 0, fov: 30 }; };
    g.later(1.2, () => say('air.up')); let said = -1, sorted = false;
    await g.loop(() => {
      const togo = F - clock; if (!open && clock > OPEN) { open = true; g.play('whoosh', { rate: 0.6 }); g.play('ooh'); g.hud.toast('One big sky!', '#f2808a', 2); }
      // ---- creatures of the house remember that they have left something in the oven
      // against the house alone, the last ten seconds are for three: the richest creatures of the house are the most forgetful ones
      if (alone1 && !sorted && togo < F - HOME) { sorted = true; const l = fs.filter(f => f.p.bot?.npc).sort((a, b) => b.n - a.n || b.stole - a.stole); for (const f of l.slice(0, Math.max(0, l.length - 2))) real.delete(f.p); }
      if (togo < F - HOME && real.size < fs.length) { if (!homeAt) { homeAt = clock; if (!alone1) say('air.home', undefined, 1); } const l = fs.filter(f => !real.has(f.p) && f.st !== 'home'); if (l.length && clock > homeAt + (fs.length - real.size - l.length) * 0.35) { const f = l.reduce((a, b) => (b.n > a.n ? b : a)); if (f.n) { // the poorest of those who stay inherits half of them, and the rest is for the birds
            const heir = flying().filter(q => real.has(q.p) && !(alone1 && !q.p.bot && !q.p.touched)).reduce((a: Flyer | null, q) => (!a || q.n < a.n || (q.n === a.n && q.stole < a.stole) ? q : a), null), k = heir ? Math.min(4, Math.ceil(f.n / 2)) : 0;
            if (heir && k) { heir.n += k; heir.best = Math.max(heir.best, heir.n); fly(f, heir, k, f.x, f.y + 4 * S, f.col); w.tag(heir.u, `${heir.p.name} inherits ${k}`, { c: heir.p.c, secs: 1.4 }); heir.tagAt = g.now + 1.4; g.play('coin'); g.fx(heir.p, { m: `+${k}`, sub: `left behind by ${f.p.name}`, v: [30, 20, 30], s: 'coin', ms: 1000 }); }
            if (f.n > k) fly(f, null, f.n - k, f.x, f.y + 4 * S, f.col); g.play('zap', { vol: 0.4 }); } f.n = 0; f.st = 'home'; f.t = 0; f.charge = f.y < 0.8 ? 1 : 0; f.vy = 4; f.slot = slot(); f.foe = null; w.tag(f.u, 'The oven!', { c: '#6a3b73', secs: 1.4 }); f.tagAt = g.now + 1.4; g.play('gasp', { vol: 0.4 }); } }
      if (togo < 11 && real.size <= 5 && !shut) { shut = true; bound = Math.min(bound, A * (n <= 2 ? 0.42 : real.size <= 3 ? 0.55 : 0.75)); g.play('wind'); }
      const s = Math.ceil(togo); if (s <= 10 && s !== said && s > 0) { said = s; place.face(s); slowSun = 1; if (s === 10) { g.hud.timer(g.now + togo); g.play('bell'); } g.play(s <= 3 ? 'drum' : s % 2 ? 'tick' : 'tock', { vol: s <= 3 ? 1 : 0.6 }); g.fx(g.players, { v: [s <= 3 ? 40 : 14] }); place.sun.scale.setScalar(1.12); g.sound.hurry(1 + (11 - s) * 0.02); }
      place.sun.scale.setScalar(Math.max(1, place.sun.scale.x - 0.01)); return clock >= F;
    });

    // ================================================================ the whistle. Everybody hangs still
    phase = 'still'; g.hud.timer(null); g.sound.hurry(1); g.sound.dip(0, 0.04); g.play('whistle', { rate: 1.6, vol: 1 }); g.fx(g.players, { m: 'STOP!', v: [200], ms: 900 }); place.face('');
    for (const f of fs) if (f.st !== 'home') { f.n = Math.max(1, f.n); /* nobody wins in their sleep */ if (!f.p.bot && !f.p.touched && !f.thefts) f.stole = -2; f.st = 'chart'; f.u.mood = 'freeze'; f.u.ghost = 0; f.vy = 0; w.untag(f.u); } else w.untag(f.u);
    for (const q of loose) if (q.to) q.to.due = 0; for (let i = loose.length - 1; i >= 0; i--) if (loose[i]!.to) loose.splice(i, 1); for (const f of fs) f.due = 0;
    await g.wait(1.15); w.own = null; for (const b of [...beasts]) gone(b);

    // ---- the clouds open. There is a chair up there
    phase = 'chart'; say('air.count', undefined, 0); g.pads(p => ({ k: 'btn', mode: 'tap', label: String(of.get(p)!.n), sub: 'Tap to wriggle', tone: p.c, note: of.get(p)!.st === 'home' ? 'Wave from the whale' : 'Every balloon is one step up' }));
    const runners = fs.filter(f => f.st === 'chart'), N = runners.length, crowd = N > 12, H1 = L.CHAIR + 9.5, W1 = (H1 * 16) / 18 - 1.4, gap = Math.min((N <= 6 ? 3.7 : crowd ? 2.4 : 2.95) * S, (W1 * 2) / Math.max(1, N)), list = [...runners].sort((a, b) => a.n - b.n || a.stole - b.stole), win = list[N - 1]!, second = N > 1 ? list[N - 2]! : null, third = N > 2 ? list[N - 3]! : null, most = second ? second.n : win.n;
    base = crowd ? 4.6 : 0.5; BEND = most > 8 ? 0.62 : 1; UNIT = Math.min(BEND === 1 ? 1.5 : 9, (L.CHAIR - 5.6 * S - base) / (BEND === 1 ? Math.max(1, most) : Math.pow(most, BEND)));
    // a mountain: the richest in the middle, so that nobody ever has to pass in front of somebody else
    const cols: Flyer[] = []; { const top = second ? (second.x < win.x ? [second, win] : [win, second]) : [win]; cols.push(...top); const rest = list.slice(0, Math.max(0, N - 2)).reverse(); let l = 0, m = 0; for (const f of rest) if (l < m || (l === m && f.x < 0)) { cols.unshift(f); l++; } else { cols.push(f); m++; } }
    for (const f of runners) f.slot = 0; const homeX = new Map(cols.map((f, i) => [f, (i - (N - 1) / 2) * gap])), x0 = new Map(runners.map(f => [f, [f.x, f.y] as const])); place.chair.visible = true; pigeon.visible = false; const banner = nameBanner(win.p.name, win.p.c), rows1 = crowd ? namesBelow(cols.map(f => ({ name: f.p.name, c: f.p.c })), gap) : null; banner.visible = false; place.chair.add(banner); labels = rows1; if (rows1) { rows1.scale.y = 0.01; w.add(rows1, 0, 0.1, 1.5); } const roof0 = place.roof.position.y;
    g.play('chime'); g.play('chime', { rate: 1.26, delay: 0.18 }); g.play('chime', { rate: 1.5, delay: 0.36 }); w.look(shot(H1 / 2 + FLOOR + 0.2, H1, 0, 0.6), 1.7);
    for (const f of runners) { f.u.mood = 'float'; f.u.spin = 0; f.u.vx = f.u.vy = 0; }
    const pose = (f: Flyer) => { f.u.x = f.x; f.u.y = f.y; f.u.z = damp(f.u.z, 0.2 + (runners.indexOf(f) % 3) * 0.12, 0.2, 1); };
    await g.loop((_, t) => { const k = smooth(clamp(t / 1.7)); place.roof.position.y = roof0 + k * 22; place.sun.position.y = lerp(L.V * 0.5, L.CHAIR + 1.5, k); for (const f of runners) { const a = x0.get(f)!; f.x = lerp(a[0], homeX.get(f)!, k); f.y = lerp(a[1], base, k); f.slot = f.x; f.u.spin = damp(f.u.spin, 0, 0.1, 1); pose(f); } if (rows1) rows1.scale.y = Math.max(0.01, smooth(clamp(t / 0.8 - 1))); return t >= 1.75; });

    // ---- one balloon, one length. Whoever has no more to give stops
    { const tall = third ? high(third.n) + (2.2 + reach(third.n)) * S : 9, H = clamp(Math.max((N * gap + 2.4) * 0.5625, tall + 2.6), 13, H1); w.look(shot(H / 2 + FLOOR + 0.2, H, 0, 0.6), 1.5); }
    g.sound.dip(0, 0.1); const stop = (f: Flyer, quiet = false) => { f.u.punch(-0.35); f.u.mood = 'idle'; g.play('squeak', { vol: quiet ? 0.3 : 0.6, rate: 0.7, pan: pan(f.x) }); w.tag(f.u, N > 12 ? `${f.n}` : `${f.p.name} ${f.n}`, { c: f.p.c, size: N > 12 ? 0.8 : 0.95 }); if (crowd && alone(f)) w.tag(f.u, `${f.p.name} ${f.n}`, { c: f.p.c, secs: 1.1, size: 0.95 }); const place1 = N - list.indexOf(f); g.fx(f.p, { m: ordinal(place1), sub: plural(f.n, 'balloon'), v: [60], s: 'pop', ms: 1500 }); g.up(f.p, { note: `${ordinal(place1)} with ${plural(f.n, 'balloon')}` }); };
    function alone(f: Flyer) { return list.filter(q => q.n === f.n).length === 1; }
    const low = list.slice(0, Math.max(0, N - 2)), levels = [...new Set(low.map(f => f.n))]; h = 0; let step1 = 0; const each = clamp(g.span(2.8, 5, 6.5) / Math.max(1, levels.length), 0.3, 1.1);
    const raise = (to: number, secs: number, on?: (k: number) => void) => { const h0 = h; return g.loop((_, t) => { const k = clamp(t / secs); h = lerp(h0, to, k); for (const f of runners) { f.y = high(Math.min(h, f.n)); } on?.(k); for (const f of runners) pose(f); return k >= 1; }); };
    for (const lv of levels) { await raise(lv, each * (lv - h > 3 ? 1.3 : 1)); g.sound.ladder(step1++, 0.7); let i = 0; for (const f of low) if (f.n === lv) { const q = i++; if (q < 4) stop(f); else stop(f, true); } }

    // ---- the last two rise side by side
    if (second) {
      const sx = homeX.get(second)! < homeX.get(win)! ? -1 : 1, d = 2.1 * S, a0 = second.x, b0 = win.x; w.tag(second.u, second.p.name, { c: second.p.c, size: 1.15 }); w.tag(win.u, win.p.name, { c: win.p.c, size: 1.15 }); g.sound.dip(0, 0.05); g.play('roll', { vol: 0.55 }); g.play('ooh', { vol: 0.5 }); for (const f of [second, win]) g.fx(f.p, { m: 'THE LAST TWO!', v: [40, 60, 40, 60, 40], ms: 1400 });
      const h0 = h, y0a = high(h0), y1a = high(second.n), air1 = (2.1 + reach(Math.max(win.n, second.n))) * S + 0.7, H2 = Math.max(11.5, air1 + 2.4); { const lo = Math.min(y0a, y1a - 4 * S) - 1.2, hi = y1a + air1; w.look(shot((lo + hi) / 2, Math.max(H2, hi - lo)), 1.4); }
      await raise(second.n, g.span(2, 2.8, 3.4), k => { const q = smooth(clamp(k * 1.5)); /* everybody else makes room, so that these two are alone in the picture */ for (const f of runners) if (f !== second && f !== win) { const x = homeX.get(f)!; f.x = x + Math.sign(x) * q * Math.max(0, d + 2.3 * S - gap * 1.5); } second.x = lerp(a0, sx * d, q); win.x = lerp(b0, -sx * d, q); second.u.face = -sx; win.u.face = sx; second.u.z = win.u.z = 0.9; });
      { const H = Math.max(9.6 * Math.max(1, S), air1 + 1.6); w.look(shot(y1a + air1 - H / 2, H), 0.7); } if (win.n === second.n) { say('air.equal', undefined, 0); await g.wait(1.5); } else await g.wait(0.75);
      stop(second); g.play('stretch'); g.play('aww', { delay: 0.35, vol: 0.7 }); second.u.mood = 'sad'; g.fx(second.p, { m: 'SO CLOSE!', sub: `${plural(second.n, 'balloon')}. Second!`, v: [180], ms: 2200 }); await g.wait(0.45);
    } else await raise(win.n, 1.6);

    // ---- and one floats on alone
    champ = win; snap.on = true; snap.x0 = win.slot; snap.y = win.y; g.play('zap', { vol: 0.5 }); win.u.punch(0.3); win.u.mood = 'float'; w.tag(win.u, win.p.name, { c: win.p.c, size: 1.3 }); g.play('wind', { vol: 0.4 }); { const a = [win.x, win.y] as const, b1 = [second?.x ?? 0, second?.y ?? 0] as const, top = L.CHAIR + 3.2, cy = L.CHAIR + 1.75; w.look(shot(L.CHAIR + 3.9, 13.8), 2.3); let k0 = 0;
      await g.loop((_, t) => { const k = clamp(t / 2.3); if (second) { const q = smooth(k); second.x = lerp(b1[0], b1[0] + Math.sign(b1[0] || 1) * 5.4, q); second.y = lerp(b1[1], b1[1] - 2.2, q); second.u.z = lerp(0.9, 0.2, q); second.u.x = second.x; second.u.y = second.y; } win.x = lerp(a[0], 0, smooth(k)) + Math.sin(k * Math.PI * 2) * 0.4; win.y = lerp(a[1], top, smooth(k)); win.u.spin = Math.sin(t * 2.2) * 0.08; if (Math.floor(k * 6) !== k0) { k0 = Math.floor(k * 6); g.sound.ladder(k0 * 2, 0.4); } win.u.z = damp(win.u.z, 1.7, 0.1, 1); win.u.scale = lerp(S, 2.05, k); win.u.x = win.x; win.u.y = win.y; return k >= 1; });
      await g.loop((_, t) => { const k = clamp(t / 0.55); win.y = lerp(top, cy, k * k); win.u.y = win.y; win.u.z = lerp(1.7, 0.25, k); win.u.spin *= 0.9; return k >= 1; });
      win.u.mood = 'sit'; win.u.spin = 0; win.u.face = 1; win.u.punch(-0.6); g.play('deflate', { rate: 0.6, vol: 0.5 }); w.bits.burst('puff', 0, cy - 0.4, 1, 8, { speed: 2, colours: ['#fffaf0', '#f7cfc6'] }); }

    /** the big name comes down from above, under the balloons it was paid with, and swings to a stop */
    const BANNER = 7.35, bannerY = (t: number) => { const k = clamp(t / 0.75); return BANNER + (1 - k) ** 2 * 7 + Math.sin(Math.min(t, 3) * 9) * 0.35 * Math.exp(-t * 2.2) * k; };
    // ---- tucked in. A beat of silence. Good night
    await g.wait(0.35); place.blanket.visible = true; freed = 0; g.play('paper'); g.play('zap', { vol: 0.25 }); await g.loop((_, t) => { const k = clamp(t / 0.7), e = 1 + 2.7 * (k - 1) ** 3 + 1.7 * (k - 1) ** 2; place.blanket.scale.y = Math.max(0.02, e); return k >= 1; });
    win.u.mood = 'sit'; g.play('snore', { vol: 0.8 }); for (const k of [0, 0.35, 0.7]) g.later(k, () => w.bits.burst('zed', 1 + k, L.CHAIR + 4.4 + k, 1.6, 1, { colours: ['#24305e'], speed: 0.3, up: 1.6, gravity: -0.5, size: 0.6 + k * 0.4, life: 1.6 })); await g.wait(1.15);
    // the lamp goes on, and so does everything else
    sat = true; phase = 'done'; (place.lamp.material as THREE.MeshBasicMaterial).color.set('#fff0a0'); place.glow.visible = true; g.play('tick'); g.sound.dip(1, 0.1); g.play('win'); g.play('cheer'); g.play('fanfare', { delay: 0.3 }); win.u.mood = 'cheer'; g.hit(win.u, 3, win.p.c); w.punch(1); w.bits.confetti(0, L.CHAIR + 11.5, -7, 28, 260); w.look(shot(L.CHAIR + 4.7, 18.6), 0.9);
    w.untag(win.u); banner.visible = true; hung = 0; g.play('whoosh', { vol: 0.5 }); g.fx(win.p, { m: 'THE ARMCHAIR!', sub: 'You won the sky!', f: '#ffc61a', v: [80, 40, 80, 40, 240], s: 'win', ms: 3000 }); for (const f of fs) if (f !== win) { f.u.mood = 'cheer'; w.untag(f.u); } lastSay = -9; say('air.win', win.p, 0);
    pigeon.visible = true; pigeon.mood = 'flail'; g.during((_, t) => { const k = clamp((t - 0.5) / 1.1); place.glow.scale.setScalar(Math.min(1, t * 3)); place.glow.rotation.z = t * 0.2; pigeon.x = lerp(11, 0, smooth(k)); banner.position.y = bannerY(t); pigeon.y = lerp(L.CHAIR + 14, L.CHAIR + BANNER + 2.8, smooth(k)); pigeon.z = -1.2; pigeon.face = -1; if (k >= 1 && pigeon.mood !== 'dance') { pigeon.mood = 'dance'; g.play('squeak', { rate: 0.7, vol: 0.5 }); } return phase !== 'done'; });
    await g.wait(3);

    // ================================================================ the paperwork
    const by = [...runners].sort((a, b) => b.n - a.n || b.stole - a.stole), out: Player[][] = []; for (const f of by) { const l = out[out.length - 1], q = l && of.get(l[0]!)!; if (q && q !== win && q.n === f.n) l.push(f.p); else out.push([f.p]); } const home = fs.filter(f => f.st === 'home').map(f => f.p); if (home.length) out.push(home);
    const praise = win.took >= 8 ? [`Stole ${win.took} balloons before breakfast`, `Took ${win.took} balloons and one armchair`] : win.thefts ? [`Rose on ${plural(win.n, 'balloon')}, mostly other people's`, 'Landed on heads, then on a cushion'] : ['Never stole a thing. Won anyway', 'Hung about until everybody else had stopped'];
    const lot = fs.filter(f => f !== win && (g.cast.includes(f.p) || g.cast.length < 2)).sort((a, b) => b.how + b.falls * 0.3 - (a.how + a.falls * 0.3) || a.n - b.n), poor = lot[0] ?? fs.find(f => f !== win);
    const sad = poor ? poor.why || (poor.falls ? 'Went to see the whale. In person' : poor.robbed ? `Robbed ${times(poor.robbed)}. Still smiling` : 'Hung in the sky like washing') : '';
    g.finish({ order: out, best: r.pick(praise), worst: poor ? { p: poor.p, why: sad } : undefined, marks: { of: new Map(runners.map(f => [f.p, f.n])), say: q => plural(Math.round(q), 'balloon') } });
    void sat; void champ; void SEA;
  },
};
const SPRAY = ['#ffffff', '#d9f4f4', '#9fdcd9'], GOLD = new THREE.Color('#ffc61a');
const times = (n: number) => (n === 1 ? 'once' : n === 2 ? 'twice' : `${['', '', '', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'][n] ?? n} times`);
export default air;
