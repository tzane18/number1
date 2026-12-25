import * as THREE from 'three';
import { BUSH, CLOUD, DOT, REGINALD } from '../../content/cast';
import { clamp, damp, lerp, Rng, smooth } from '../../shared/rng';
import type { Game, Round } from '../game';
import type { Player } from '../players';
import { h } from '../ui/hud';
import { bunting, disc, ground, hill, paint, sign, slab, TINT, type Prop } from '../world/kit';
import type { Puppet } from '../world/puppet';
import { Balloon, Bang, BEASTS, bolt, castle, CHURCH, COTTAGE, COW, DUCK, GOLDTREE, GOOSE, MOON, pants, Perch, PIANO, Rain, SAUCER, SOFA, strap, tomato, TUB, WASHING, WHALE } from './_pin_kit';

/**
 * Hang On! Hold to hang from a balloon that earns more the higher it goes. One named relative has a pin.
 * Big families start on two or three balloons, and everybody shares one enormous one for the last ride.
 *
 * Fairness: a press of the pin bursts the balloon FUSE ms after the thumb came down, and every release is judged by
 * its own timestamp against that instant. News of a release may arrive late, so everybody hangs in the air
 * for a moment, looking at the camera, before they fall. That pause is both the joke and the grace period.
 * News of the pin may be late as well, so a press counts as a blink old at most: everybody else has to see it coming.
 *
 * The secret ride: the holder's phone looks exactly like everybody else's and their thumb is down like everybody
 * else's. Letting go is what bursts the balloon, so nobody can tell by peeking.
 */
type State = 'deck' | 'hang' | 'pants' | 'coyote' | 'fall' | 'swim' | 'perch' | 'flat';
interface Rider {
  p: Player; u: Puppet; st: State; since: number; x: number; y: number; z: number; vx: number; vy: number;
  rig: Rig; slot: number; tier: number; low: number; strap: THREE.Group; sw: number; swv: number; from: [number, number, number];
  /** height relative to the camera while falling, and where that should end up */ off: number; want: number; tx: number; tz: number;
  score: number; pins: number; falls: number; cows: number; saves: number; /** highest safe exit, in metres */ peak: number; got: number; secret: boolean; pants: THREE.Group; mood: Puppet['mood'];
}
interface Rig {
  i: number; b: Balloon; perch: Perch; bang: Bang; cow: Puppet; beast: string; cowVy: number; cowAt: number; cowOn: boolean;
  x: number; px: number; state: 'wait' | 'fly' | 'pop' | 'gone' | 'empty'; pin: Rider; bangAt: number; settled: boolean; endAt: number; up: number; hop: number; hopV: number; lunge: boolean; k: number; pot: number; shown: number; /** when the last thumb came up */ left: number;
  /** how much of the money on the balloon goes to the pin: a crowd of thirty must not decide the evening */ share: number;
  /** Two Pins: the one with the rubber pin, on the left */ perch2: Perch | null; fake: Rider | null; fakeAt: number; fakeDone: boolean; scared: number; scaredBy: number;
}
interface Veg { o: THREE.Mesh; t: number; dur: number; x0: number; y0: number; to: Rider; by: Rider }

const DECK = 0.9, WATER = 0.36, H = 46, REGRAB = 1.2;
const HUES: [string, string][] = [['#e5342b', '#fff0d0'], ['#2f6fd8', '#ffd34d'], ['#23994a', '#ffd9e4']], GIANT: [string, string] = ['#8a3fd1', '#ffd34d'];
const SKY = {
  day: ['#ffe0b8', '#8fd0ee', '#5f9fe0'], dusk: ['#ffc08a', '#f08fa0', '#6a4c9c'], mint: ['#f2f0c0', '#9fdcc4', '#3f94b4'], rose: ['#ffd9d0', '#f7b0c8', '#8f86dc'],
  night: ['#3b3f78', '#2a2c5c', '#171433'], gold: ['#ffd98a', '#ffb0a0', '#7fa8f0'], storm: ['#7f8bb0', '#6f7db0', '#5c68a4'],
  // only a long afternoon gets this far
  lemon: ['#fff1b0', '#f8cd80', '#e8879a'], frost: ['#eaf6f4', '#b9d8f0', '#7c8fd0'], plum: ['#f4cbe0', '#b993d6', '#6350a8'], lime: ['#f0f6b8', '#b8dd8c', '#4f9f90'],
} as const;
type Hour = keyof typeof SKY;

const height = (u: number, a = 0.45, b = 0.55) => H * (a * u + b * u * u);
/** metres, for prize cards */
const metres = (alt: number) => Math.max(3, Math.round(alt * 2));

/** One arrangement of balloons, bars and people, with a camera that holds all of it. */
interface Lay { nb: number; sc: number; rb: number; gap: number; bars: number[]; barW: number; centre: number; f: number; look: number; px: number; cell: number; shift: number; zig: number }
/** Try rows and sizes and keep whatever makes the contestants biggest on the screen. */
function fit(nb: number, cap: number, two: boolean): Lay {
  let best: Lay | null = null, top = 0; const few = nb === 1 && cap <= 6;
  for (let tiers = 1; tiers <= (few ? 1 : 4); tiers++) for (let sc = 0.6; sc <= 1.46; sc += 0.05) for (const rb of [1.5, 1.7, 1.9, 2.1, 2.3, 2.5, 2.8]) {
    const per = Math.ceil(cap / tiers), zig = few ? 0 : 0.5 * sc, gap = (few ? 1.42 : 1.2) * sc, barW = per * gap + 0.2, px = Math.max(rb + 1.6 * sc, barW / 2 + 1.15 * sc), right = px + 1.8 * sc, left = two ? right : Math.max(rb, barW / 2 + 0.5 * sc);
    const bars = Array.from({ length: tiers }, (_, i) => DECK + 0.35 + 1.95 * sc + zig + i * 2.45 * sc), centre = bars[tiers - 1]! + (few ? 1.05 : 0.72) + rb * 1.15, f = Math.max(9.6, centre + rb * 1.12 + 0.5, (nb * (left + right)) / (nb === 1 ? 1.6 : nb === 2 ? 1.7 : 1.62));
    if (rb < f * (nb === 1 ? 0.19 : 0.15)) continue;
    const v = sc / f + (rb / f) * 0.02; if (v > top) { top = v; best = { nb, sc, rb, gap, bars, barW, centre, f, look: f / 2 + 0.2, px, cell: (f * (nb === 3 ? 1.64 : 1.74)) / nb, shift: (left - right) / 2, zig }; }
  }
  return best!;
}

let rigs: Rig[] = [], every: Rig[] = [], early: Rig[] = [], late: Rig[] = [], layA: Lay, layB: Lay, NB = 1, SC = 1, RB = 2.5, F = 11, LOOK = 5, BARS: number[] = [], CENTRE = 6, GAP = 1.4, BOAT = -7;
const use = (l: Lay) => { NB = l.nb; SC = l.sc; RB = l.rb; F = l.f; LOOK = l.look; BARS = l.bars; CENTRE = l.centre; GAP = l.gap; BOAT = Math.max(-9.4, -(F * 0.88 * (NB === 1 ? 0.92 : 1)) * 0.8 + 1.9); };

/** What this evening has already seen, so that the next visit takes something else out of the drawer first. */
const seen = (g: Game, key: string) => (g.memo('pin.seen', () => ({} as Record<string, number[]>))[key] ??= []);
const deal = (g: Game, key: string, n: number) => { const c = seen(g, key); while (c.length < n) c.push(0); return g.rng.shuffle(Array.from({ length: n }, (_, i) => i)).sort((a, b) => c[a]! - c[b]!); };
const coin = (g: Game) => (g.rng.next() < 0.5 ? -1 : 1);
const spend = (g: Game, key: string, i: number) => { seen(g, key)[i]!++; };

/** things that wander past, each a handful of props with their places in the group */
let sights: { o: Prop; dx: number; dy: number }[][] = [], beasts: Puppet[] = [], boat: THREE.Group, rain: Rain | null = null, flashes: THREE.Mesh | null = null;

const pin: Round = {
  id: 'pin', name: 'Hang On!', how: 'Hold on for points. Somebody has a pin.', mood: 'nerve', thumb: 'btn', min: 2, max: 40, secs: 65, music: 'waltz', light: 'day',
  editions: [
    { id: 'storm', name: 'The Storm', note: 'Only lightning shows who is still holding on.' },
    { id: 'two', name: 'Two Pins', note: 'Two pins. One of them is rubber.' },
    { id: 'castle', name: 'The Bouncy Castle', note: 'No pond today. What falls down comes back up.' },
  ],
  lines: {
    'pin.title': [{ w: 'R', t: 'Ballooning. Mostly a matter of luck, and falling.' }, { w: 'D', t: 'I packed spare pants for everybody!' }, { w: 'R', t: 'One pin. No referee. Splendid.' }, { w: 'D', t: 'Trust nobody. Especially family.' }],
    'pin.who': [{ w: 'R', t: 'The pin goes to {p}.' }, { w: 'R', t: 'Be very nice to {p}.' }, { w: 'R', t: 'Oh dear. The pin is with {p}.' }, { w: 'R', t: '{p} is armed.' }],
    'pin.more': [{ w: 'R', t: 'Watch {p}. And watch {q}.' }, { w: 'D', t: 'Look who has the pins! Oh, this is bad.' }, { w: 'R', t: '{p} is armed. So is {q}.' }],
    'pin.two': [{ w: 'R', t: 'One is lying. Is it {p}? Is it {q}?' }, { w: 'D', t: 'One of those pins is rubber! Ask them nicely!' }],
    'pin.rubber': [{ w: 'D', t: 'You jumped! I saw you jump!' }, { w: 'R', t: 'A rubber pin. The cheek of it.' }, { w: 'R', t: 'Never believe {p}.' }],
    'pin.secret': [{ w: 'D', t: 'Somebody has the pin. I promised not to tell.' }, { w: 'R', t: 'The pin is hidden. Everybody, look innocent.' }, { w: 'D', t: 'One of you has it. Act natural!' }],
    'pin.reveal': [{ w: 'R', t: 'It was {p}!' }, { w: 'R', t: 'The traitor is {p}.' }, { w: 'R', t: '{p}! In front of the ducks!' }],
    'pin.high': [{ w: 'D', t: 'I can see my house from here!' }, { w: 'R', t: 'This is how legends are made. And puddles.' }, { w: 'R', t: 'Observe the thumb. The thumb never lies.' }, { w: 'D', t: 'My palms are sweating and I do not have palms!' }],
    'pin.bang': [{ w: 'R', t: '{p} did that. On purpose.' }, { w: 'D', t: 'I felt that in my spare pants!' }, { w: 'R', t: 'Remember this day. Remember {p}.' }, { w: 'D', t: 'That was family! You did that to family!' }, { w: 'R', t: 'The ducks have filed a complaint.' }],
    'pin.sat': [{ w: 'R', t: 'The sky has ruled against {p}.' }, { w: 'R', t: 'Greed has a weight. We have just seen it.' }, { w: 'D', t: 'She only wanted a sit down!' }, { w: 'R', t: 'Do not get up, {p}.' }],
    'pin.last': [{ w: 'R', t: 'The final balloon. Double points.' }, { w: 'D', t: 'Last one! Double points! Hold my hand!' }, { w: 'R', t: 'Double points. Families have ended over less.' }],
  },

  set(g) {
    const w = g.world, n = g.players.length, r = new Rng(21 + g.rng.int(0, 400)), two = g.edition === 'two', soft = g.edition === 'castle', nb = two || n <= 7 ? 1 : n <= 14 ? 2 : 3;
    layA = fit(nb, two ? n - 2 : Math.ceil(n / nb), two); layB = nb > 1 ? fit(1, n - 1, false) : layA; use(layA);

    // ---- a village that has given up on being taken seriously: rust, mustard, mauve and one very smug pond
    const f = ground(120, 60, '#d9a441'); f.position.z = 6; w.set.add(f);
    w.add(hill(110, 13, '#b79ac4', 3, 3), 0, -1, -34); w.add(hill(90, 8.5, '#c98a8a', 8, 4), 9, -1, -26); w.add(hill(80, 5.4, '#d9823b', 5, 5), -6, -1, -17);
    // the houses move about between visits. Nobody in the village has noticed
    const homes = g.rng.shuffle([[COTTAGE, 4.6], [COTTAGE, 3.9], [CHURCH, 7], [COTTAGE, 4.2], [COTTAGE, 5], [COTTAGE, 4]] as const);
    [-13.5, -8.6, -3.4, 4.8, 10.4, 15.5].forEach((x, i) => { const [d, q] = homes[i]!; w.prop(d, q, x, -0.1, i % 2 ? -11 : -9, { res: 200 }); });
    for (let i = 0; i < 9; i++) { const t = w.prop(GOLDTREE, r.range(3.4, 5.6), -21 + i * 5.2 + r.range(-1, 1), -0.1, -13.5 - r.range(0, 2), { res: 160 }); t.sway = 0.025; }
    for (const x of [-14.5, -12.6, 13, 14.8]) w.prop(BUSH, r.range(1, 1.7), x, 0, r.range(-3, 2), { res: 128 });
    if (soft) w.add(castle(), 0, 0, 0);
    else {
      const rim = disc(1, 0.4, '#b98d57', 60); rim.scale.set(12.6, 1, 5.6); w.add(rim, 0, 0.3, 3.4);
      const pond = disc(1, 0.2, '#3fa9b8', 60); pond.scale.set(12.1, 1, 5.15); w.add(pond, 0, WATER, 3.4);
      const shine = new THREE.Group(); w.set.add(shine); for (let i = 0; i < 9; i++) { const m = new THREE.Mesh(new THREE.RingGeometry(0.5, 0.58, 28), paint('#a8e4e6')); m.rotation.x = -Math.PI / 2; m.scale.set(1.7, 0.7, 1); m.position.set(r.range(-9.5, 9.5), WATER + 0.02, r.range(1.8, 6.6)); shine.add(m); }
      w.every((_, t) => { shine.children.forEach((m, i) => { const k = 0.7 + ((t * 0.35 + i * 0.37) % 1) * 0.9; m.scale.set(1.7 * k, 0.7 * k, 1); }); });
    }
    for (let i = 0; i < 15; i++) { const p = slab(1.62, 0.18, 3, i % 2 ? '#c6935c' : '#b9824c', { raw: true }); w.add(p, (i - 7) * 1.66, DECK - 0.18, -0.7); }
    if (!soft) for (let i = 0; i < 8; i++) w.add(slab(0.26, 1, 0.26, '#8a5c34', { raw: true }), (i - 3.5) * 3.3, -0.1, 0.62);

    // ---- the sky, storey by storey
    for (let i = 0; i < 24; i++) { const near = i % 6 === 5, y = 11 + i * 2.6, s = i % 2 ? 1 : -1, x = near ? s * Math.max(layA.f, layB.f) * r.range(0.82, 0.95) : s * r.range(1, 15), c = w.prop(CLOUD, near ? 2.6 : r.range(2.6, 5), x, y, near ? 3 : -8 - r.range(0, 10), { still: true, res: 128 }); c.mesh.castShadow = false; const v = near ? s * 0.08 : r.range(-0.4, 0.4); w.every(dt => { c.mesh.position.x += v * dt; }); }
    const one = (d: typeof COW, q: number, dx = 0, dy = 0, res = 200) => { const o = w.prop(d, q, 0, -50, -5, { res }); o.mesh.visible = false; o.mesh.castShadow = false; o.sway = 0.06; return { o, dx, dy }; };
    sights = [[0, 1, 2, 3, 4].map(i => one(GOOSE, 1.25, i * 1.5, Math.abs(i - 2) * 0.8, 128)), [one(CLOUD, 2.2, 0, -1.4, 128), one(COW, 2.6)], [one(WHALE, 3.6)], [one(SAUCER, 3)], [one(WASHING, 3.4)], [one(SOFA, 3)]];
    if (g.length > 0) sights.push([one(TUB, 2.8), one(DUCK, 1.3, -0.1, 1.75, 128)], [one(COTTAGE, 3.6)], [one(PIANO, 2.9), one(GOOSE, 1.3, 0.2, 2.35, 128)]);
    w.prop(MOON, 5.2, -9.4, H + 4, -13);
    for (let i = 0; i < 40; i++) { const s = new THREE.Mesh(new THREE.CircleGeometry(r.range(0.05, 0.14), 5), new THREE.MeshBasicMaterial({ color: '#fff6cf' })); w.add(s, r.range(-22, 22), r.range(H - 6, H + 32), -16); }
    // the finishing line in the sky: past here the balloon keeps everything
    const ly = H + 2.6, end = sign('POINTS END HERE', 7, 1.15, { bg: '#d8392f', colour: '#fffaf0' }); w.add(end, 0, ly, -2.6);
    w.add(bunting([-17, ly + 1.5, -2.6], [-3.4, ly + 0.6, -2.6], 14)); w.add(bunting([3.4, ly + 0.6, -2.6], [17, ly + 1.5, -2.6], 14));

    // ---- the judges, in a rowing boat, too close
    boat = new THREE.Group(); const hull = new THREE.Mesh(new THREE.CylinderGeometry(1.7, 1.25, 0.8, 28, 1, true), new THREE.MeshStandardMaterial({ color: '#8d1f3c', side: THREE.DoubleSide, roughness: 0.9 })); hull.scale.z = 0.5; hull.position.y = 0.3; hull.castShadow = true; boat.add(hull); const lip = new THREE.Mesh(new THREE.TorusGeometry(1.7, 0.08, 8, 36), paint(TINT.gold)); lip.rotation.x = Math.PI / 2; lip.scale.y = 0.5; lip.position.y = 0.7; boat.add(lip); w.add(boat, BOAT, WATER, 4.3);
    rain = null; flashes = null; if (g.edition === 'storm') { rain = new Rain(); w.set.add(rain.o); flashes = bolt(); w.set.add(flashes); }

    beasts = BEASTS.map(b => { const c = w.extra(b.d, b.c); c.visible = false; return c; });
    const build = (l: Lay, hues: [string, string][]) => Array.from({ length: l.nb }, (_, i): Rig => {
      const x = (i - (l.nb - 1) / 2) * l.cell + l.shift, b = new Balloon(l.rb, hues[i]!, l.bars.map(y => ({ y: y - l.centre, w: l.barW }))), reach = l.px - l.rb - 2.85 * l.sc;
      const perch = new Perch(l.sc, 1, reach), perch2 = two ? new Perch(l.sc, -1, reach) : null, bang = new Bang(l.rb * 0.92); b.pot.set('0', '#fffaf0', 'in the pot');
      w.add(b.o, x, l.centre, 0); w.set.add(perch.o, bang.o); if (perch2) w.set.add(perch2.o); w.film(b.o, bang.o, perch.top, ...(perch2 ? [perch2.top] : []));
      return { i, b, perch, bang, cow: beasts[i]!, beast: '', cowVy: 0, cowAt: 0, cowOn: false, x, px: x + l.px, state: 'wait', pin: null as unknown as Rider, bangAt: 0, settled: false, endAt: 0, up: 0, hop: 0, hopV: 0, lunge: false, k: 0, pot: 0, shown: 0, left: 0, share: 1, perch2, fake: null, fakeAt: 0, fakeDone: false, scared: 0, scaredBy: 0 };
    });
    early = build(layA, HUES); late = layB === layA ? early : build(layB, [GIANT]); rigs = early; every = [...new Set([...early, ...late])]; onlyThese(); for (const k of every) { k.b.o.visible = false; k.perch.update(k.px, DECK + 0.26, DECK, 0); k.perch2?.update(2 * k.x - k.px, DECK + 0.26, DECK, 0); }
    g.players.forEach((p, i) => { const u = w.puppet(p); u.scale = SC; u.place((i - (n - 1) / 2) * Math.min(2 * SC, 19 / n), DECK, i % 2 ? -1.3 : -0.2); w.tag(u, p.name, { c: p.c, size: n > 14 ? 0.78 : n > 7 ? 0.9 : 1 }); });
    w.look({ x: 0, y: LOOK + 1.4, z: F * 1.866, lx: 0, ly: LOOK, lz: 0, fov: 30 }, 0); w.spread(15);
  },

  async play(g) {
    const w = g.world, n = g.players.length, storm = g.edition === 'storm', two = g.edition === 'two', soft = g.edition === 'castle';
    // two or three people hold the pin twice each, six hold it once each, everybody else gets five rides
    const crew = g.people.length, usual = crew === 2 || crew === 3 || crew === 6 ? 6 : 5, rides = g.span(usual - 2, usual, usual + 3);
    // one ride where nobody knows, or one in each half of a long afternoon. Somebody alone with time for a single pin should get to press it
    const secret = two || (rides < 4 && crew === 1) ? [] : rides > 6 ? [g.rng.int(1, 2), g.rng.int(rides - 4, rides - 2)] : [g.rng.int(1, rides - 2)];
    const climb = usual > 5 ? g.span(5.4, 6.4, 8.2) : n <= 7 ? 7.6 : g.span(6.4, 7, 7);
    // the warning before the bang, the speed of the climb, how far up the money hangs, and how much of it a fall costs
    const FUSE = g.tough(900, 400, 320), pace = g.tough(1.18, 1, 0.86), pay = g.tough<[number, number]>([0.75, 0.25], [0.45, 0.55], [0.2, 0.8]), cost = (r: Rider) => g.tough(0.5, 1, 1.25) * g.kind(r.p, 1, 2 / 3), mercy = (r: Rider) => g.kind(r.p, 0, 200);
    let phase: 'gather' | 'fly' | 'dive' | 'after' | 'end' = 'gather', cy = 0, alt = 0, t0 = 0, span = 10, worthTop = 100, hour: Hour = 'day', skyK = 1, diveFrom = 0, diveT = 0, ride = 0, close = 0, hidden = false, last = false;
    const veg: Veg[] = [], sky = new THREE.Color(), cA = new THREE.Color(), cB = new THREE.Color(), skyNow: Record<number, THREE.Color> = { 0: new THREE.Color(SKY.day[0]), 1: new THREE.Color(SKY.day[1]), 2: new THREE.Color(SKY.day[2]) };
    const disasters: { r: Rider; weight: number; why: string }[] = [];
    let feat: { r: Rider; got: number; victims: number } | null = null;

    const all: Rider[] = g.players.map((p, i) => {
      const u = w.puppet(p); u.scale = SC; const o = pants(p.c, SC * 0.92), s = strap(); w.set.add(o, s);
      const x = (i - (n - 1) / 2) * Math.min(2 * SC, 19 / n); u.place(x, DECK, i % 2 ? -1.3 : -0.2);
      return { p, u, st: 'deck', since: 0, x, y: DECK, z: i % 2 ? -1.3 : -0.2, vx: 0, vy: 0, rig: rigs[0]!, slot: 0, tier: 0, low: 0, strap: s, sw: 0, swv: 0, from: [0, 0, 0], off: 0, want: 3, tx: 0, tz: 4, score: 0, pins: 0, falls: 0, cows: 0, saves: 0, peak: 0, got: 0, secret: false, pants: o, mood: 'idle' };
    });
    const by = new Map(all.map(r => [r.p, r])), people = all.filter(r => g.people.includes(r.p)), staff = all.filter(r => !people.includes(r)), cast = all.filter(r => g.cast.includes(r.p));
    // what a real thumb did may be on its way for half a second, so nothing is over before that has come in
    const post = all.some(r => !r.p.bot) ? 0.5 : 0;
    const reg = w.extra(REGINALD, '#24305e'), dot = w.extra(DOT, '#e5342b'), ducks = [0, 1, 2].map(() => w.extra(DUCK, '#ff8a1f', 160)); let hat: Rider | null = null;
    reg.scale = 0.98; dot.scale = 0.92; ducks.forEach(d => { d.scale = 0.5; });
    /** whatever the bottom is made of flies up */
    const wet = (r: { x: number; z: number }, big: number) => { if (soft) w.bits.burst('puff', r.x, WATER + 0.2, r.z, Math.round(5 * big), { speed: 2.4 * big }); else w.bits.burst('drop', r.x, WATER + 0.2, r.z, Math.round(16 * big), { colours: ['#3fa9b8', '#a8e4e6', '#ffffff'], speed: 3.4 * big, up: 9 * big, size: 0.34, floor: -1 }); };

    // ------------------------------------------------------------ the drawers: hours, sights, false alarms and heavy things
    const hours = (['day', 'dusk', 'mint', 'rose', ...(rides > 6 ? ['lemon', 'frost', 'plum', 'lime'] : [])] as Hour[]), hourAt = deal(g, 'hour', hours.length), sightAt = deal(g, 'sight', sights.length), scareAt = deal(g, 'scare', 3), beastAt = deal(g, 'beast', BEASTS.length);
    let sight: typeof sights[number] = [], sightX = 0, sightV = 1, sightY = 0, sightOn = false, scareT = 1e9, again = 1e9, scare = 0, scareStep = 0;
    /** a false alarm is over, and there may be another one waiting */
    const calm = () => { scareT = Math.max(again, (g.ms - t0) / 1000 + 0.4); again = 1e9; scare = (scare + 1) % 3; scareStep = 0; };

    // ------------------------------------------------------------ what everything is worth
    const worth = (t: number) => Math.round((worthTop * height(clamp(t / span), ...pay)) / H);
    const mine = (r: Rider, t: number) => Math.max(1, Math.round(worth(t) * (1 + (r.p.body.drag - 1) * 0.4)));
    const hanging = (k: Rig) => all.filter(r => r.rig === k && !r.secret && r.st === 'hang');
    const set = (r: Rider, s: State) => { r.st = s; r.since = g.now; };
    /** a label for a moment. The lasting one goes first: a label that comes back by itself is drawn enormous for one frame */
    const name = (r: Rider, text: string, secs: number, size = 1) => { w.untag(r.u); w.tag(r.u, text, { c: r.p.c, secs, size: size * (n > 14 ? 0.85 : 1) }); };

    // in a crowd only the family keeps its shadows: they are up in the sky anyway, and the scenery's cost a third of every picture
    if (n > 14) { const kin = new Set<THREE.Object3D>(g.players.map(p => w.puppet(p).mesh)); w.scene.traverse(o => { if (o instanceof THREE.Mesh && !(o instanceof THREE.InstancedMesh) && !kin.has(o)) o.castShadow = false; }); }

    // ------------------------------------------------------------ lightning
    const hemi = w.scene.children.find((o): o is THREE.HemisphereLight => o instanceof THREE.HemisphereLight); let sun0 = w.sun.intensity, hemi0 = hemi?.intensity ?? 1, lit = 1, struck = -9, nextBolt = 0; const unseen: [Rider, string][] = [];
    const strike = () => {
      struck = g.now; nextBolt = g.now + g.rng.range(1.15, 1.9) * g.tough(0.65, 1, 1.25); g.play('crash', { rate: 0.5, vol: 0.45, delay: 0.12 }); g.play('zap', { vol: 0.25, rate: 0.6 });
      if (flashes) { flashes.position.set(g.rng.range(-8, 8), cy + LOOK, -7); flashes.scale.set(coin(g), 1, 1); }
      for (const [r, text] of unseen.splice(0)) name(r, text, 1.6, NB === 1 ? 1 : 0.9);
      for (const k of rigs) k.shown = 0;
    };

    // ------------------------------------------------------------ thumbs
    const grab = (r: Rider) => { if (r.st !== 'deck' && r.st !== 'swim') return; r.from = [r.x, r.y, r.z]; set(r, 'hang'); r.swv = g.rng.range(-1.6, 1.6); r.u.punch(0.3); g.play('squeak', { vol: 0.35, pan: r.x / 12 }); g.up(r.p, { label: 'HANG ON!', sub: r.secret ? 'Let go to POP it!' : 'Let go to bank it', tone: '#23994a' }); };
    const letGo = (r: Rider, ms: number) => {
      const k = r.rig, late = r.st === 'coyote' || (r.st === 'hang' && k.state === 'gone');
      if (r.st !== 'hang' && !late) return;
      if (phase === 'gather') { set(r, 'deck'); r.vy = 0; g.up(r.p, { label: 'GRAB ON!', sub: 'Press and hold', tone: '#2563d9' }); return; }
      const t = (ms - t0) / 1000; if (t < REGRAB && k.state === 'fly') { set(r, 'deck'); r.vy = 0; return; }
      if (k.state !== 'fly' && (k.settled || ms >= k.bangAt + mercy(r))) return; k.left = Math.max(k.left, ms);
      const v = mine(r, t), close = late || (k.state === 'fly' && k.bangAt > 0); r.score += v; r.got = v; r.peak = Math.max(r.peak, height(clamp(t / span)) * 2); if (close) r.saves++;
      if (k.fake && k.fakeAt && ms > k.fakeAt - FUSE && ms < k.fakeAt + 1500 && !close) { k.scared += Math.round(v * k.share); k.scaredBy++; }
      set(r, 'pants'); r.vy = 1.5; r.vx = g.rng.range(-0.8, 0.8); r.u.punch(0.4); g.play('pop', { vol: 0.5, pan: r.x / 12 }); g.play('whistle', { vol: 0.25, rate: 0.8, pan: r.x / 12 });
      if (lit > 0.5) w.bits.burst('coin', r.x, r.y + 2 * SC, 0.6, clamp(Math.round(v / 14), 2, 8), { colours: ['#ffc61a', '#ffe58a'], speed: 2.5, up: 4, size: 0.3, life: 0.9 });
      const text = close ? `${r.p.name} +${v}, phew!` : `${r.p.name} +${v}`; if (storm && lit < 0.5) { w.untag(r.u); unseen.push([r, text]); } else name(r, text, NB === 3 ? 1.5 : 2.2, NB === 3 ? 0.9 : 1.05);
      throwPad(r); g.fx(r.p, { m: '+' + v, sub: close ? 'Just in time!' : 'Safe in your pants', s: 'win', v: [30], ms: 1100 });
    };
    const throwPad = (r: Rider) => g.pad(r.p, { k: 'btn', mode: 'tap', label: 'SPLAT!', sub: 'Tap to throw tomatoes', tone: '#e23a28', note: `Your points: ${r.score}` });
    const stab = (r: Rider, ms: number) => {
      const k = r.rig, at = Math.max(ms, g.ms - 30) + FUSE; if (phase !== 'fly') return;
      if (k.fake === r) { if (k.state === 'fly' && !k.fakeAt && !k.lunge) { k.fakeAt = at; g.fx(r.p, { m: 'BOING!', v: [30, 20, 60], s: 'thud', ms: 900 }); } return; }
      if (k.pin !== r || k.lunge) return;
      if ((k.state === 'gone' || k.state === 'empty') && !k.settled && ms < k.bangAt + g.kind(r.p, 0, 300)) { k.state = 'fly'; k.up = 0; } else if (k.state !== 'fly') return;
      k.lunge = true; k.bangAt = at; g.fx(r.p, { m: 'STAB!', v: [30, 20, 160], s: 'thud', ms: 900 });
      // the last pin of the event: the whole room goes quiet before it lands
      if (last) { g.sound.dip(0, 0.04); g.play('ooh', { vol: 0.35 }); }
    };
    const OPEN = 1100;
    g.onInput = (p, i) => {
      const r = by.get(p); if (!r || !p.pad) return; const pad = p.pad, ms = i.t ?? g.ms;
      if (pad.k !== 'btn') return;
      if (pad.mode === 'hold') {
        const early = phase === 'gather' || (phase === 'fly' && r.rig.state === 'fly' && ms - t0 < REGRAB * 1000 + 300);
        // whoever has the pin on the secret ride: thumb down like everybody else, and up is the bang
        if (r.secret && phase === 'fly') { if (i.v === 1) g.up(p, { sub: 'Let go to POP it!' }); else if (ms - t0 > OPEN) stab(r, ms); else g.up(p, { sub: 'Hold on, then let go' }); }
        else if (i.v === 1) { if (early) grab(r); } else if (i.v === 0 || i.v === 2) letGo(r, ms);
      } else if (pad.mode === 'once') { if (i.v === 1) stab(r, ms); }
      else if (i.n) { const c = p.taps; p.taps = 0; if (c > 0) fidget(r); }
    };
    let lastVeg = 0;
    /** what a tap does when you are not on the balloon */
    const fidget = (r: Rider) => {
      if (r.st === 'fall' || r.st === 'coyote') { r.u.jolt(g.rng.range(-0.4, 0.4)); if (r.off > -3) w.bits.burst('bang', r.x, r.y + 2 * SC, 0.5, 1, { colours: ['#fff'], speed: 1, size: 0.3, life: 0.5 }); if (!last) g.play('squeak', { vol: 0.3, rate: 1.5 }); }
      else if (r.st === 'swim') { if (soft && r.y < WATER + 1.4) r.vy = Math.max(r.vy, 8.5); /* only near the ground: thumbs in mid air sent people out of the picture */ wet(r, 0.45); r.u.punch(0.2); g.play(soft ? 'boing' : 'splash', { vol: 0.25, pan: r.x / 12 }); }
      else if (r.st === 'flat') { r.rig.cow.punch(0.28); g.play('squeak', { vol: 0.5, rate: 0.7 }); }
      else if (r === r.rig.pin) { r.u.punch(0.22); w.bits.burst('coin', r.x, r.y + 2.2 * SC, 0.5, 2, { colours: ['#ffc61a'], speed: 2, up: 5, size: 0.3, life: 0.8 }); }
      else if ((r.st === 'deck' || r.st === 'pants' || r.st === 'perch') && veg.length < 16 && g.now - lastVeg > 0.03) {
        const up = phase === 'fly', pool = up ? all.filter(q => q.st === 'hang') : all.filter(q => q.st === 'swim'); if (up && !hidden) for (const k of rigs) if (k.state === 'fly') pool.push(k.pin); if (!pool.length) return;
        lastVeg = g.now; const o = tomato(), to = g.rng.pick(pool), seenHere = r.y > cy - 1; w.set.add(o); veg.push({ o, t: 0, dur: up ? 0.62 : 0.5, x0: seenHere ? r.x : clamp(r.x, -8, 8), y0: seenHere ? r.y + SC : cy - 2, to, by: r }); r.u.punch(0.18); g.play('whoosh', { vol: 0.2, rate: 1.4 });
      }
    };

    // ------------------------------------------------------------ the balloon stops being a balloon
    const TIMES = ['', '', '', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine'];
    /** whoever has not let go in time */
    const lost = (k: Rig) => all.filter(r => r.rig === k && !r.secret && (r.st === 'coyote' || r.st === 'hang'));
    const settle = (k: Rig) => {
      k.settled = true; const down = lost(k), t = ((k.bangAt || g.ms) - t0) / 1000, m = metres(height(clamp(t / span))); let pot = 0;
      for (const r of down) {
        const v = mine(r, t), keep = Math.max(-r.score, Math.round(v * (1 - cost(r)))), off = v - Math.max(0, keep); pot += v; r.score += keep; r.falls++; r.got = 0; if (k.state === 'gone') { r.off = F * 0.9; r.want = g.rng.range(3, 6); } else r.off = r.y - cy; set(r, 'fall'); r.vy = 0;
        g.pad(r.p, { k: 'btn', mode: 'tap', label: 'SCREAM!', sub: 'You are falling', tone: '#8a3fd1', note: `Your points: ${r.score}` });
        g.fx(r.p, { m: k.state === 'pop' ? 'POPPED!' : 'TOO HIGH!', sub: (k.state === 'pop' ? `${k.pin.p.name} took your ${off}` : `The balloon kept your ${keep > 0 ? off : 'points'}`) + (keep < 0 ? ` and ${-keep} more` : ''), f: '#8a3fd1', v: [140, 50, 80], s: 'hurt', ms: 1700 });
        disasters.push({ r, weight: v + m * 0.5 + r.falls * 25, why: r.falls >= 3 ? `Fell ${soft ? 'off a balloon' : 'in the duck pond'} ${TIMES[r.falls]} times` : k.state === 'pop' ? `Fell ${m} metres ${soft ? 'and bounced' : 'into a duck pond'}` : 'Went to space. Came back without points' });
      }
      pot = Math.round(pot * k.share);
      if (down.length > 1 && last) g.play('whistle', { rate: 0.45, vol: 0.8 });
      const q = k.pin; q.got = 0;
      if (k.fake && !k.fakeDone) g.pad(k.fake.p, { k: 'btn', mode: 'tap', label: 'WAVE!', sub: 'Nobody asked about yours', tone: '#6a3b73', note: `Your points: ${k.fake.score}` });
      if (k.state === 'pop') {
        k.pot = pot; q.got = pot; q.score += pot; if (down.length && !g.extra(q.p) && (!feat || pot > feat.got)) feat = { r: q, got: pot, victims: down.length };
        if (q.secret) { set(q, 'pants'); q.vy = 1.5; unmask(k); w.untag(q.u); g.spot(q.p, `It was ${q.p.name}! +${pot}`, 3); void g.say('pin.reveal', { p: q.p, now: true }).catch(() => {}); g.play('sting'); } else { name(q, `${q.p.name} +${pot}`, 3.4, NB === 3 ? 0.95 : 1.15); if (down.length && !last) void g.say('pin.bang', { p: q.p }).catch(() => {}); }
        g.pad(q.p, { k: 'btn', mode: 'tap', label: 'GLOAT!', sub: pot ? `You took ${pot} points` : 'They all let go in time', tone: '#f5b52e', note: `Your points: ${q.score}` }); g.fx(q.p, { m: '+' + pot, sub: pot ? 'No regrets' : 'You popped nobody', s: 'win', v: [60, 40, 60], ms: 1400 });
        if (pot) g.play('coin'); if (pot && !q.secret) q.u.mood = 'cheer';
      } else {
        const b = beastAt[(beastNo++) % beastAt.length]!; spend(g, 'beast', b); k.cow = beasts[b]!; k.beast = BEASTS[b]!.what; k.cow.scale = 1.45 * Math.max(0.8, SC); k.cow.visible = false;
        q.cows++; k.cowOn = true; if (q.secret) { set(q, 'pants'); q.vy = 1.5; unmask(k); }
        disasters.push({ r: q, weight: 70 + q.cows * 60 + (k.state === 'gone' ? pot * 0.3 : 0), why: q.cows > 2 ? `Squashed from above ${TIMES[q.cows]} times` : q.cows > 1 ? 'Squashed from above. Twice' : k.state === 'gone' ? `Waited too long and got ${k.beast}` : `Had a pin. Popped nobody. Got ${k.beast}` });
        g.pad(q.p, { k: 'btn', mode: 'tap', label: 'OH NO.', sub: 'What is that shadow?', tone: '#6a3b73', note: 'You waited too long' }); g.fx(q.p, { m: 'TOO LATE!', sub: 'Nothing for you', v: [200], s: 'no', ms: 1500 });
        name(q, `${q.p.name} got nothing`, 2.6);
      }
    };
    let beastNo = 0;
    const unmask = (k: Rig) => { k.perch.box.visible = false; k.perch.plate.set(k.pin.p.name, k.pin.p.c); k.perch.colour(k.pin.p.c); w.bits.burst('paper', k.px, cy + CENTRE, 0.6, 16, { colours: ['#6a3b73', '#ffd34d'], speed: 5, up: 5, size: 0.4 }); };
    const pop = (k: Rig) => {
      k.state = 'pop'; k.endAt = g.now; const y = CENTRE + cy, [a, b] = k.b.cols; k.b.o.visible = false; k.bang.go(k.x, y, 0.8); if (storm) strike();
      for (let i = 0; i < (last ? 9 : 5); i++) w.bits.burst('paper', k.x + g.rng.range(-1, 1) * RB * 0.8, y + g.rng.range(-1, 1) * RB * 0.8, 0.4, 9, { colours: [a, b], speed: last ? 13 : 9, up: 6, size: 0.55, life: 1.5 });
      const crowd = hanging(k).length; g.hit({ x: k.x, y: y - 0.5, z: 0.4, tall: 1 }, last ? 3 : 2, a); w.punch(last ? 2 : NB === 3 ? 0.4 : 1.3); w.shake(NB === 1 ? 0.4 : 0.22); g.play('bang'); if (last) g.play('cymbal', { vol: 0.5 }); else if (crowd) g.play('gasp', { delay: 0.12, vol: 0.8 });
      for (const r of all) if (r.rig === k && r.st === 'hang') { if (r.secret) continue; set(r, 'coyote'); r.off = r.y - cy; r.u.punch(0.35); }
    };
    /** the rubber pin arrives */
    const rubber = (k: Rig) => {
      const f = k.fake!; k.fakeDone = true; k.b.jolt(0.5); k.hopV = 5; g.play('boing'); g.play('squeak', { rate: 0.7 }); g.play('laugh', { delay: 0.5, vol: 0.6 }); w.shake(0.12); for (const r of hanging(k)) r.swv += coin(g) * 3.5;
      void g.say('pin.rubber', { p: f.p, now: true }).catch(() => {});
      g.later(1.5, () => { f.score += k.scared; if (phase === 'fly' || phase === 'dive') name(f, k.scaredBy ? `${f.p.name} scared ${k.scaredBy}! +${k.scared}` : `${f.p.name} fooled nobody`, 2.4); g.fx(f.p, { m: '+' + k.scared, sub: k.scaredBy ? `You scared ${k.scaredBy}` : 'Nobody fell for it', s: k.scaredBy ? 'win' : 'no', ms: 1300 }); if (phase === 'fly') { throwPad(f); } });
    };

    // ------------------------------------------------------------ everything that moves
    let zoom = 0, zx = 0;
    g.during((dt, _t) => {
      const now = g.now, t = phase === 'fly' ? (g.ms - t0) / 1000 : 0, u = clamp(t / span);
      if (phase === 'fly') { alt = height(u) * smooth(Math.min(1, t / 0.9)); cy = alt; }
      else if (phase === 'dive') { diveT += dt; const k = clamp(diveT / 1.15); cy = diveFrom * (1 - k * k * (1.6 - 0.6 * k)); if (k >= 1) { cy = 0; phase = 'after'; w.shake(0.12); } }
      const floor = cy - 0.9;

      // the sky changes with the height and the hour, and in a storm somebody keeps turning it off
      if (storm) {
        const age = now - struck, flash = clamp(1.35 - age / 0.62), on = phase !== 'fly' || t < 0.7 || rigs.some(k => k.state !== 'fly' && now - k.endAt < 1.6) || rigs.every(k => k.settled) ? 1 : 0;
        if (!on && now > nextBolt) strike(); lit = damp(lit, Math.max(on, w.calm ? 0.4 : flash), 26, dt); w.sun.intensity = sun0 * (0.02 + 0.98 * lit); if (hemi) hemi.intensity = hemi0 * (0.05 + 0.95 * lit); if (flashes) flashes.visible = !w.calm && age < 0.26; rain?.update(dt, cy + LOOK);
      }
      skyK = Math.min(1, skyK + dt * 0.8); for (const i of [0, 1, 2]) skyNow[i]!.lerp(cA.set(SKY[hour][i]!), Math.min(1, dt * 2.5));
      const a = clamp(cy / H) * 2; sky.copy(skyNow[a < 1 ? 0 : 1]!).lerp(skyNow[a < 1 ? 1 : 2]!, a % 1 || (a >= 2 ? 1 : 0)); (w.scene.background as THREE.Color).copy(cB.copy(sky)).multiplyScalar(0.07 + 0.93 * lit);

      // false alarms: a sneeze, a gust, the hiccups
      if (phase === 'fly' && t > scareT) {
        const live = rigs.filter(k => k.state === 'fly'), s = t - scareT, kick = (v: number) => { for (const k of live) for (const r of hanging(k)) r.swv += v * g.rng.range(0.7, 1.2); };
        if (scare === 0) { if (scareStep === 0) { scareStep = 1; g.play('inflate', { rate: 1.3 }); } if (s < 0.75) for (const k of live) k.b.swell = clamp(s / 0.7); else { for (const k of live) { k.b.swell = 0; k.b.jolt(-0.7); k.hopV = 6; w.bits.burst('drop', k.x, CENTRE + cy, RB + 0.2, 14, { colours: ['#ffffff', '#bfe8f2'], speed: 7, up: 1, dz: 1, size: 0.3, life: 0.6 }); } g.play('deflate', { rate: 2.2, vol: 0.8 }); g.play('horn', { rate: 1.5, vol: 0.35 }); w.shake(0.2); kick(coin(g) * 5); calm(); } }
        else if (scare === 1) { if (scareStep === 0) { scareStep = 1; g.play('wind'); w.bits.burst('leaf', -F * 0.8, cy + LOOK, 1.5, 26, { colours: ['#ff7f1f', '#ffc61a', '#d9823b'], speed: 13, dx: 1.3, up: 2, gravity: 1, drag: 0.3, life: 1.8, size: 0.4 }); } if (s > 0.35) { kick(6.5); g.play('creak'); calm(); } }
        else if (s > scareStep * 0.38) { scareStep++; for (const k of live) { k.hopV = 5.5; k.b.jolt(0.3); } g.play('squeak', { rate: 0.6, vol: 0.7 }); g.play('bubble', { vol: 0.5 }); kick(coin(g) * 1.6); if (scareStep > 3) calm(); }
      } else if (phase !== 'fly') for (const k of rigs) k.b.swell = 0;
      // and once a ride somebody else is up there
      if (phase === 'fly' && !sightOn && cy > 7) { sightOn = true; sightX = -sightV * F * 1.05; sightY = LOOK + g.rng.range(-0.12, 0.22) * F; }
      if (sightOn) { sightX += sightV * dt * F * 0.42; for (const q of sight) { q.o.mesh.visible = phase === 'fly'; q.o.mesh.position.set(sightX + q.dx, sightY + q.dy + (phase === 'fly' ? cy : diveFrom) + Math.sin(now * 2 + q.dx) * 0.15, -5); } }

      for (const k of rigs) {
        // when does it end?
        if (phase === 'fly') {
          if (k.state === 'fly') {
            if (k.bangAt && g.ms >= k.bangAt) pop(k);
            else if (t >= span && !k.bangAt) { k.state = 'gone'; k.bangAt = t0 + span * 1000; k.endAt = now; g.play('whoosh', { rate: 0.7 }); g.play('deflate'); }
            else if (t > REGRAB + 0.4 + post && !hanging(k).length && !k.bangAt) { k.state = 'empty'; k.endAt = now; k.bangAt = k.left; /* the pin may have come down before the last thumb went up */ if (k.pin.p.bot) settle(k); g.play('aww', { vol: 0.6 }); }
            if (k.fakeAt && !k.fakeDone && g.ms >= k.fakeAt && k.state === 'fly') rubber(k);
          } else if (!k.settled && now > k.endAt + (last && k.state === 'pop' ? 1.1 : 0.52 + Math.max(0, ...lost(k).map(mercy)) / 1000)) settle(k);
        }
        if (k.state === 'gone' || (k.state === 'empty' && k.settled)) k.up += (now - k.endAt) * (k.state === 'gone' ? 60 : 14) * dt;
        k.hopV += (-k.hop * 90 - k.hopV * 7) * dt; k.hop += k.hopV * dt;
        k.perch.lunge = k.lunge ? Math.min(1, k.perch.lunge + (g.ms > k.bangAt - 170 ? dt * 9 : dt * 0.4)) : damp(k.perch.lunge, 0, 6, dt);
        if (k.perch2) { const go = k.fakeAt > 0 && g.ms < k.fakeAt + 500; k.perch2.lunge = go ? Math.min(1, k.perch2.lunge + (g.ms > k.fakeAt - 170 ? dt * 9 : dt * 0.4)) : damp(k.perch2.lunge, 0, 6, dt); k.perch2.bend = k.fakeDone ? Math.sin((g.ms - k.fakeAt) / 28) * 0.55 * Math.exp(-(g.ms - k.fakeAt) / 700) - 0.35 : 0; }
        if (k.state === 'pop' && now > k.endAt + 0.7) k.lunge = false;
        const live = k.state === 'wait' || k.state === 'fly', near = clamp((u - 0.55) * 2);
        k.b.o.position.set(k.x, CENTRE + cy + k.up + k.hop + (live ? Math.sin(now * 1.7 + k.i) * 0.09 * k.k : 0), 0);
        if (k.b.o.visible) { const left = !!k.fake && Math.sin(now * 2.4) > 0; k.b.update(dt, k.lunge || (k.fakeAt && !k.fakeDone) ? 1 : phase === 'fly' ? near * 0.8 : 0, left ? k.x - k.px + 1 : k.px - k.x - 1, -0.3); }
        if (phase === 'gather' && k.k < 1 && k.b.o.visible) { k.k = Math.min(1, k.k + dt * 2.2); const s = k.k, e = s < 1 ? 1 + Math.sin(s * Math.PI) * 0.18 : 1; k.b.o.scale.setScalar(Math.max(0.02, s * e)); }
        if (phase === 'fly' && k.state === 'fly') { k.pot = Math.round(hanging(k).reduce((z, r) => z + mine(r, t), 0) * k.share); if (now - k.shown > 0.15 && lit > 0.5) { k.shown = now; k.b.pot.set(String(k.pot), u > 0.72 ? '#ffd34d' : '#fffaf0', 'in the pot'); } }
        k.bang.update(dt);
      }
      // platforms: up with the balloon, down for the reckoning
      const up = phase === 'fly' ? 1 : phase === 'gather' ? clamp((now - close) * 1.7) : phase === 'dive' ? 1 - clamp(diveT * 1.3) : 0;
      const e = up >= 1 ? 1 : up <= 0 ? 0 : 1 - Math.pow(1 - up, 3) * Math.cos(up * 9), py = DECK + 0.26 + (CENTRE - 0.98 * SC - 0.45 - DECK) * e + cy;
      for (const k of rigs) { k.perch.update(k.px, py, DECK, now + k.i); k.perch2?.update(2 * k.x - k.px, py, DECK, now + 3); }

      for (const r of all) {
        const v = r.u, k = r.rig, age = now - r.since; let spin = 0, mood: Puppet['mood'] = r.mood; v.vx = v.vy = v.vz = 0; r.pants.visible = false; r.strap.visible = false;
        if (r.st === 'deck') {
          const dx = r.tx - r.x, dz = r.tz - r.z, d = Math.hypot(dx, dz), go = Math.min(d, dt * 15);
          if (r.y > DECK || r.vy > 0) { r.vy -= 30 * dt; r.y = Math.max(DECK, r.y + r.vy * dt); if (r.y === DECK) r.vy = 0; }
          if (d > 0.03) { r.x += (dx / d) * go; r.z += (dz / d) * go; v.vx = (dx / d) * 6; v.face = dx > 0 ? 1 : -1; mood = d > 0.3 ? 'run' : r.mood; if (Math.abs(dx) < 0.4) v.face = 1; }
          if (r.y > DECK + 0.05) mood = 'air';
          if (phase === 'fly' && r.y < floor - 3) mood = 'idle';
        } else if (r.st === 'hang') {
          const rail = BARS[r.tier]! + cy + k.up + k.hop, bar = rail - r.low, bx = k.x + r.slot, hand = (0.533 + 0.46 * v.h + 0.54) * SC, piv = (0.533 + 0.42 * v.h) * SC, d = hand - piv, wind = phase === 'fly' ? 0.5 + u * 1.6 : 0.35;
          r.swv += (-r.sw * 13 - r.swv * 1.1 + Math.sin(now * (1.6 + (r.p.slot % 5) * 0.23) + r.p.slot) * wind * 2) * dt; r.sw = clamp(r.sw + r.swv * dt, -0.95, 0.95); spin = r.sw;
          let X = bx + d * Math.sin(spin), Y = bar - d * Math.cos(spin) - piv, Z = r.tier ? -0.15 : 0.22; const q = clamp(age / 0.2); if (q < 1) { X = lerp(r.from[0], X, q); Y = lerp(r.from[1], Y, q) + Math.sin(q * Math.PI) * 0.3; Z = lerp(r.from[2], Z, q); }
          v.vx = r.swv * 2; r.x = X; r.y = Y; r.z = Z; mood = 'float'; v.face = k.px > r.x ? 1 : -1;
          if (r.low) { r.strap.visible = k.b.o.visible; r.strap.position.set(bx, bar, Z + 0.02); r.strap.scale.set(1, r.low, 1); }
          // a phone that has vanished lets go politely
          if (phase === 'fly' && !r.secret && !r.p.bot && !r.p.on && k.state === 'fly') { r.p.held = false; letGo(r, g.ms); }
        } else if (r.st === 'coyote') { r.y = cy + r.off + Math.sin(age * 60) * 0.02; spin = r.sw * Math.max(0, 1 - age * 8); mood = age > (last ? 0.5 : 0.16) ? 'run' : 'freeze'; v.vx = mood === 'run' ? 9 : 0; }
        else if (r.st === 'pants') {
          const wide = r.p.body.drag; r.vy = damp(r.vy, -2.7 / wide, 2.4, dt); let vy = r.vy; if (r.y < floor - 4) vy = -(r.y - DECK) * 1.2 - 2; if (phase !== 'fly') vy = Math.min(vy, -(r.y - DECK) / 0.55);
          r.y += vy * dt; r.x = phase === 'fly' ? clamp(r.x + (r.vx + Math.sin(now * 1.8 + r.p.slot) * 0.7) * dt, -10, 10) : damp(r.x, r.tx, 5, dt); r.z = damp(r.z, r.tz, 1, dt); spin = Math.sin(now * 2.1 + r.p.slot) * 0.16; mood = 'float'; v.vx = 0;
          r.pants.visible = true; const open = clamp(age * 4), hand = (0.533 + 0.46 * v.h + 0.54) * SC; r.pants.position.set(r.x - Math.sin(spin) * 1.2 * SC, r.y + hand + 0.62 * SC, r.z + 0.05); r.pants.rotation.z = spin; const s = SC * 0.92; r.pants.scale.set(s * open * (1 + Math.sin(now * 9) * 0.03), s * (0.4 + open * 0.6), s);
          if (r.y <= DECK) { r.y = DECK; r.vy = 0; set(r, 'deck'); if (phase === 'fly') r.tx = r.x; r.u.punch(-0.3); r.mood = 'cheer'; }
        } else if (r.st === 'fall') {
          mood = 'flail'; r.vy -= 22 * dt; spin = v.spin + (r.p.slot % 2 ? 1 : -1) * (4.2 / r.p.body.heft) * dt; v.vy = -12;
          if (phase === 'fly') { r.off = Math.max(-F * 0.75, r.off + r.vy * dt); if (r.off < -4 && k.state !== 'gone') r.x = damp(r.x, r.tx, 1, dt); }
          else { r.x = damp(r.x, r.tx, 3.4, dt); r.z = damp(r.z, r.tz, 3, dt); if (phase === 'dive') r.off = damp(r.off, r.want, 5, dt); else r.off -= 17 * (last ? 1 : r.p.body.heft) * dt; }
          r.y = cy + r.off;
          if (phase !== 'fly' && phase !== 'dive' && r.y <= WATER) landed(r);
        } else if (r.st === 'swim' && soft) {
          // what goes down comes back up, a little less each time
          r.vy -= 24 * dt; r.y += r.vy * dt; if (r.y <= WATER) { r.y = WATER; r.sw *= 0.72; r.vy = Math.max(4.5, -r.vy * 0.8); v.punch(-0.45); wet(r, 0.6); g.play('boing', { vol: 0.35, rate: 0.8 + g.rng.next() * 0.5, pan: r.x / 12 }); }
          v.vy = r.vy; spin = v.spin + r.sw * dt; mood = age < 1.4 ? 'flail' : 'cheer'; if (Math.abs(r.sw) < 1.5) spin = damp(v.spin % (Math.PI * 2), 0, 6, dt);
        } else if (r.st === 'swim') { r.y = WATER - (0.95 + Math.sin(now * 2.2 + r.p.slot) * 0.07) * SC; mood = age < 0.5 ? 'flail' : 'dizzy'; spin = Math.sin(now * 1.6 + r.p.slot * 2) * 0.12; if (age < 0.4) r.y += Math.sin((age / 0.4) * Math.PI) * 0.7; v.face = r.x > 0 ? -1 : 1; }
        else if (r.st === 'perch') { const real = r !== k.fake, X = real ? k.px : 2 * k.x - k.px, o = X > k.x ? 1 : -1, mineUp = real ? k.lunge : k.fakeAt > 0 && !k.fakeDone; r.x = X + 0.12 * SC * o; r.y = py; r.z = 0.12; v.face = -o; mood = mineUp ? 'brace' : phase === 'fly' && k.state === 'fly' ? (u > 0.75 ? 'dizzy' : u > 0.35 ? 'brace' : 'idle') : r.mood; if (phase === 'after' && k.state === 'pop' && r.got) mood = 'cheer'; else if (k.cowOn && real) mood = 'sad'; else if (r === k.fake && k.fakeDone) mood = 'dance'; spin = mineUp ? 0.12 * o : 0; }
        else { r.x = k.px; r.y = DECK - 0.42 * v.h * SC + 0.02; r.z = 0.35; spin = Math.PI / 2; mood = 'flail'; v.face = 1; }
        v.x = r.x; v.y = r.y; v.z = r.z; v.spin = r.st === 'hang' || r.st === 'fall' || r.st === 'flat' || (soft && r.st === 'swim') ? spin : damp(v.spin % (Math.PI * 2), spin, 14, dt); v.mood = mood; v.visible = !(phase === 'fly' && r.y < cy - F * 0.6);
        // eyes shine in the dark, and eyes can be counted: on the storm only the balloon keeps its own
        if (storm && lit < 0.22 && (r.st === 'hang' || r.st === 'pants')) v.visible = r.strap.visible = r.pants.visible = false;
      }

      // whatever fell out of the sky this time
      for (const k of rigs) {
        const c = k.cow; if (!k.cowOn || phase === 'fly' || phase === 'dive') continue; const q = k.pin;
        if (!c.visible) { if (now < k.cowAt) continue; c.visible = true; c.place(k.px, 13, 0.7); k.cowVy = -4; c.mood = 'flail'; g.play('horn', { rate: 0.6, vol: 0.7, pan: k.px / 12 }); }
        const rest = DECK + 0.42 * SC;
        if (c.y > rest) { k.cowVy -= 30 * dt; c.y = Math.max(rest, c.y + k.cowVy * dt); c.vy = k.cowVy; if (c.y === rest) { c.mood = 'sit'; c.punch(-0.55); c.vy = 0; set(q, 'flat'); g.moment(q.p, 3 + q.cows); g.hit({ x: k.px, y: DECK, z: 0.8, tall: 1 }, last ? 3 : 2, '#ffffff'); g.play('thud'); g.play('splat', { vol: 0.6 }); w.shake(0.3); g.fx(q.p, { m: 'SQUASH!', sub: `You are under ${k.beast}`, f: '#6a3b73', v: [250], s: 'thud', ms: 1500 }); g.up(q.p, { label: 'GET OFF!', sub: 'Tap to wriggle' }); } }
      }

      // vegetables with opinions
      for (const f of [...veg]) {
        f.t += dt; const q = clamp(f.t / f.dur), tx = f.to.x, ty = f.to.y + 1.3 * SC; f.o.position.set(lerp(f.x0, tx, q), lerp(f.y0, ty, q) + Math.sin(q * Math.PI) * 1.1, lerp(1.6, f.to.z + 0.4, q)); f.o.rotation.z += dt * 9;
        if (q < 1) continue; f.o.removeFromParent(); f.o.geometry.dispose(); veg.splice(veg.indexOf(f), 1); if (!f.to.u.visible) continue;
        w.bits.burst('splat', tx, ty, f.to.z + 0.5, 3, { colours: ['#e23a28', '#ff6a4d'], speed: 1.6, up: 1.6, size: 0.5, life: 0.7 }); f.to.swv += (tx > f.x0 ? 1 : -1) * 2.2; f.to.u.jolt((tx > f.x0 ? 1 : -1) * 0.3); g.play('splat', { vol: 0.35, pan: tx / 12 });
      }

      // residents
      boat.position.x = BOAT; const bob = (x: number) => (soft ? Math.abs(Math.sin(now * 3.4 + x)) * 0.4 : Math.sin(now * 1.5 + x) * 0.05); if (soft) boat.position.y = WATER + bob(1); reg.x = BOAT - 0.72; dot.x = BOAT + 0.72; for (const q of [reg, dot]) { q.y = WATER - 0.12 + bob(1); q.z = 4.25; q.face = 1; q.mood = phase === 'after' ? 'cheer' : 'idle'; }
      ducks.forEach((d, i) => { if (i === 0 && hat && hat.st === 'swim') { d.x = hat.u.x; d.y = hat.u.y + hat.u.tall - 0.42 * SC; d.z = hat.u.z + 0.1; d.mood = 'sit'; } else { const s = now * (0.22 + i * 0.05) + i * 2.4; d.x = 2.5 + Math.sin(s) * 6.4; d.z = 5 + Math.cos(s * 1.3) * 1.5; d.y = WATER - (soft ? -0.05 : 0.36) + bob(i) * (soft ? 2.6 : 1); d.face = Math.cos(s) > 0 ? -1 : 1; d.mood = phase === 'after' ? 'flail' : 'idle'; } });

      if (phase !== 'end') {
        const c = clamp((close - now) * 3), who = rigs[0]!, low = phase === 'after' ? 1 : phase === 'dive' ? smooth(diveT) : 0, dist = lerp(F, Math.min(F, 13.2), low) * 1.866;
        // the last balloon: creep closer, then stare at the point of the pin, then see everybody hanging there
        const fuse = last && phase === 'fly' && who.lunge && who.state === 'fly', want = fuse ? 0.62 : last && phase === 'fly' && who.state === 'fly' ? clamp((u - 0.45) * 2) * 0.05 : 0;
        zoom = damp(zoom, want, fuse ? 13 : want < zoom ? 24 : 4, dt); zx = damp(zx, fuse ? who.x + RB * who.perch.side : 0, 14, dt);
        if (c > 0 && NB === 1 && !two) /* the name is written across the middle, so the face goes above it */ w.chase({ x: who.px - 1.3 * SC, y: DECK + 1.3, z: 2.6 + 9.2 * SC, lx: who.px - 0.8 * SC, ly: DECK - 0.72 * SC, lz: 0, fov: 30 }, 9);
        else w.chase({ x: zx, z: dist * (1 - zoom) * (1 - low * (NB === 1 ? 0.08 : 0)), y: cy + lerp(LOOK + 1, CENTRE, zoom) + low * 1.4, lx: zx, ly: cy + lerp(LOOK, CENTRE, fuse ? zoom * 1.6 : zoom * 0.4) - low * (LOOK - 3.1), lz: low * 1.2, fov: 30 }, phase === 'gather' ? 5 : phase === 'after' ? 6 : 40);
      }
    });
    let wave = false;
    /** down is over */
    function landed(r: Rider) {
      r.y = soft ? WATER : WATER - 0.8 * SC; set(r, 'swim'); if (soft) { r.vy = 10.5 / r.p.body.heft; r.sw = (r.p.slot % 2 ? 1 : -1) * g.rng.range(5, 9); }
      wet(r, NB === 1 ? 1.5 : NB === 2 ? 1.1 : 0.8); g.play(soft ? 'boing' : 'splash', { pan: r.x / 12, rate: 1.15 - r.p.body.heft * 0.15 }); w.shake(0.14); g.moment(r.p, 1 + r.falls); g.fx(r.p, { m: soft ? 'BOING!' : 'SPLOSH!', v: [90], s: 'thud', ms: 900 });
      g.up(r.p, soft ? { label: 'BOUNCE!', sub: 'Tap to bounce higher', tone: '#f0508e' } : { label: 'SPLASH!', sub: 'Soak somebody', tone: '#1f8fa3' }); if (fell <= 12) name(r, r.p.name, 1.8, fell > 7 ? 0.8 : 1); if (!soft && !hat && r.falls && phase === 'after') hat = r;
      // the whole last balloon arrives at once, and so does the pond
      if (last && !wave && fell > 1) { wave = true; g.sound.dip(1, 0.05); g.play('crash'); g.play('cheer', { delay: 0.15 }); w.shake(0.6); w.punch(1.2); for (let i = -3; i <= 3; i++) wet({ x: i * 2.9, z: 3 }, soft ? 3 : 1.7); if (soft) w.bits.confetti(0, 6, 2, 14, 80); }
    }
    let fell = 0;

    // ------------------------------------------------------------ robots with nerves
    g.botPlay = (p, dt, send) => {
      const r = by.get(p), pad = p.pad, b = p.bot!; if (!r || !pad || pad.k !== 'btn') return false; const t = (g.ms - t0) / 1000, k = r.rig, holder = pad.mode === 'once' || r.secret;
      if (b.plan !== p.padId) { b.plan = p.padId; b.t = g.rng.range(0.25, 1.3); b.mood = holder ? (0.4 + b.nerve * 0.42 + g.rng.bell() * 0.3) * (k.fake === r ? 0.8 : 1) : 0.5 + b.nerve * 0.48 + g.rng.bell() * 0.4; }
      const now = phase === 'fly' && k.state === 'fly', few = () => { const l = hanging(k).length; return l && t / span > b.mood - (l < 3 ? (3 - l) * 0.09 : 0); };
      if (pad.mode === 'hold') {
        b.t -= dt; if (!p.held) { if (b.t <= 0 && (r.st === 'deck' || r.secret)) { b.t = 99; send({ v: 1, t: g.ms }); } return true; }
        if (r.secret) { if (now && t > 1.3 && few()) send({ v: 0, t: g.ms }); return true; }
        // seeing others bail out is catching, and so is a rubber pin
        const gone = Math.min(4, all.filter(q => q.rig === k && q.st === 'pants').length), boo = k.fakeAt && !k.fakeDone ? 0.22 * (1 - b.nerve) : 0; if (now && t / span > b.mood - gone * 0.02 - boo) send({ v: 0, t: g.ms }); return true;
      }
      if (pad.mode === 'once') { if (!pad.lock && !p.done && now && few()) send({ v: 1, t: g.ms }); return true; }
      return false;
    };

    // ------------------------------------------------------------ the height gauge, for people who like to know
    const fill = h('i', { style: 'position:absolute;left:0;right:0;bottom:0;height:0;background:#23994a' }), dotEl = h('b', { style: 'position:absolute;left:50%;width:calc(74*var(--u));height:calc(74*var(--u));margin:0 0 calc(-37*var(--u)) calc(-37*var(--u));border-radius:50%;background:#e5342b;border:calc(7*var(--u)) solid #1d1a26;bottom:0;box-sizing:border-box' });
    const gauge = h('div', { style: `position:absolute;left:calc(${n <= 7 ? 40 : 16}*var(--u));top:calc(210*var(--u));width:calc(46*var(--u));height:calc(560*var(--u));opacity:0;transition:opacity .25s` }, h('div', { style: 'position:absolute;inset:0;border-radius:calc(30*var(--u));overflow:hidden;background:#fffaf0;border:calc(7*var(--u)) solid #1d1a26;box-sizing:border-box' }, h('i', { style: 'position:absolute;left:0;right:0;top:0;height:14%;background:repeating-linear-gradient(45deg,#e5342b 0 8px,#fffaf0 8px 16px)' }), fill), dotEl); g.hud.layer.append(gauge);

    // ------------------------------------------------------------ rides
    const awake = (r: Rider) => r.p.bot || (r.p.on && !r.p.asleep);
    let plain = 0;
    for (ride = 0; ride < rides; ride++) {
      /* the same slope, however long it is */ const way = (ride * (usual - 1)) / (rides - 1); last = ride === rides - 1; hidden = secret.includes(ride); span = climb * pace * (last ? 1.05 : 1 - way * 0.045); worthTop = last ? 200 : way < 2 ? 100 : 150;
      if (hidden) hour = 'night'; else if (last) hour = 'gold'; else { const q = hourAt[plain++ % hours.length]!; hour = hours[q]!; spend(g, 'hour', q); } if (storm) hour = 'storm';
      if (last && late !== rigs) { rigs = late; use(layB); onlyThese(); for (const r of all) { r.u.scale = SC; r.u.punch(0.3); } }
      for (const q of sight) q.o.mesh.visible = false; const sg = sightAt[ride % sightAt.length]!; spend(g, 'sight', sg); sight = sights[sg]!; sightOn = false; sightV = coin(g);
      scareT = ride ? span * g.rng.range(0.3, last ? 0.42 : 0.6) : 1e9; scare = scareAt[ride % 3]!; scareStep = 0; again = ride && g.level > 0 ? span * g.rng.range(0.7, 0.85) : 1e9; if (ride) spend(g, 'scare', scare); wave = false; fell = 0; unseen.length = 0;
      // ---- whoever is furthest behind gets the pin, and never a house contestant: there is nobody in the room to shout at. It is called justice.
      // only when there are one or two of you does the house hold a pin as well, or nobody would ever have to be afraid of it
      const want = two ? 2 : NB, pool = people.filter(awake), least = (l: Rider[], k: number) => g.rng.shuffle([...l]).sort((a, b) => a.pins - b.pins || (ride ? a.score - b.score : a.p.spot - b.p.spot)).slice(0, k);
      const ours = crew > 2 || staff.length < want ? want : crew === 1 ? (last ? 0 : ride % 2) : two ? 1 : Number(rides > 4 ? ride % 3 !== 2 : ride % 2 === 0), able = pool.length >= ours ? [...least(pool, ours), ...least(staff, want - ours)] : least(all, want), holders = two ? g.rng.shuffle(able) : able, rest = g.rng.shuffle(all.filter(r => !holders.includes(r)));
      const groups: Rider[][] = rigs.map(() => []); rest.forEach((r, i) => groups[i % NB]!.push(r)); if (hidden) holders.forEach((r, i) => groups[i]!.splice(g.rng.int(0, groups[i]!.length), 0, r));
      const closeUp = NB === 1 && !hidden && !two; phase = 'gather'; cy = 0; hat = null; close = g.now + (closeUp ? 1.05 : 0.1);
      // the rubber pin must not always be on the same side
      if (two) stand(rigs[0]!, g.rng.next() < 0.5 ? 1 : -1);
      rigs.forEach((k, i) => {
        const q = holders[i]!; k.pin = q; q.pins++; q.rig = k; k.state = 'wait'; k.bangAt = 0; k.settled = false; k.up = k.hop = k.hopV = 0; k.lunge = false; k.cowOn = false; k.cow.visible = false; k.k = 0; k.pot = 0; k.left = 0; k.b.o.visible = true; k.b.o.scale.setScalar(0.02); k.b.pot.set(last ? 'x2' : '0', last ? '#ffd34d' : '#fffaf0', last ? 'double points' : 'in the pot');
        k.fake = two ? holders[1]! : null; k.fakeAt = 0; k.fakeDone = false; k.scared = k.scaredBy = 0; if (k.fake && k.perch2) { k.fake.rig = k; k.fake.pins++; k.perch2.plate.set(k.fake.p.name, k.fake.p.c); k.perch2.colour(k.fake.p.c); }
        k.perch.plate.set(hidden ? 'WHO?' : q.p.name, hidden ? '#6a3b73' : q.p.c); k.perch.colour(hidden ? '#6a3b73' : q.p.c); k.perch.box.visible = hidden;
        const m = groups[i]!.length, per = Math.ceil(m / BARS.length); k.share = Math.min(1, 3 / Math.max(1, m - (hidden ? 1 : 0)));
        groups[i]!.forEach((r, j) => { r.rig = k; r.tier = Math.floor(j / per); const row = Math.min(per, m - r.tier * per); r.slot = ((j % per) - (row - 1) / 2) * GAP; r.low = (j % per) % 2 ? (last ? layB : layA).zig : 0; r.tx = k.x + r.slot; r.tz = r.tier ? -1.3 : 0.1; });
      });
      w.light(hour === 'dusk' || hour === 'gold' ? 'dusk' : hour === 'night' || hour === 'storm' ? 'night' : 'day', { spread: 15 }); if (hour === 'night') w.sun.intensity = 2.7; if (storm) w.sun.intensity = 3.4; sun0 = w.sun.intensity; hemi0 = (hemi?.intensity ?? 1) * (storm ? 1.35 : 1);
      for (const r of all) { r.secret = hidden && holders.includes(r); r.got = 0; r.mood = 'idle'; r.sw = 0; if (r.st === 'swim' || r.st === 'flat') { r.u.punch(0.3); if (r.st === 'swim') { if (n < 13 || r.p.slot % 3 === 0) wet(r, 0.45); r.y = Math.max(r.y, WATER); } else r.y = DECK; r.vy = 9 + SC; } if (!hidden && holders.includes(r)) { set(r, 'perch'); w.bits.burst('puff', r.rig.px, DECK + 1, 0.5, 5); } else set(r, 'deck'); }
      for (const r of all) { w.untag(r.u); if (hidden || !holders.includes(r)) w.tag(r.u, r.p.name, { c: r.p.c, size: n > 14 ? 0.78 : n > 7 ? 0.9 : 1 }); }
      const pinPad = (r: Rider) => ({ k: 'btn' as const, mode: 'once' as const, label: 'POP!', sub: two ? (r === rigs[0]!.pin ? 'Yours is the REAL pin' : 'Yours is RUBBER') : 'You have the pin', tone: '#e5342b', lock: true, note: two && r !== rigs[0]!.pin ? 'Scare them into letting go' : 'Wait for a big pot. Not too long!' });
      g.pads(p => { const r = by.get(p)!; return holders.includes(r) && !r.secret ? pinPad(r) : { k: 'btn', mode: 'hold', label: 'GRAB ON!', sub: 'Press and hold', tone: '#2563d9', note: r.secret ? 'YOU have the pin' : hidden ? 'Somebody has the pin' : two ? 'One of the pins is rubber' : `${r.rig.pin.p.name} has the pin!` }; });
      const names = holders.map(r => r.p.name), slow = ride ? 0 : 0.35;
      if (hidden) { g.play('sting'); g.fx(holders.map(r => r.p), { m: 'Shh!', sub: 'You have the pin. Letting go pops it', v: [30, 30, 30], ms: 2300 }); g.fx(all.filter(r => !r.secret).map(r => r.p), { m: 'Not you!', sub: 'Somebody else has the pin', v: [30, 30, 30], ms: 1500 }); void g.say('pin.secret', { now: true }).catch(() => {}); await g.hud.big('WHO?', { sub: NB > 1 ? 'Somebody on each balloon has a pin' : 'One of you has the pin', secs: 1.7, c: '#ffd34d' }); }
      else {
        for (const r of holders) { r.p.spot++; g.fx(r.p, { m: two && r !== rigs[0]!.pin ? 'RUBBER!' : 'THE PIN!', sub: two ? 'Do not tell anybody' : 'You have it', f: '#e5342b', v: [80, 40, 80], s: 'chime', ms: 1300 }); }
        const [a, b] = g.rng.shuffle([...holders]); g.play('ding'); if (last) void g.say('pin.last', { now: true }).catch(() => {}); else if (two) void g.say('pin.two', { p: a!.p, q: b!.p, now: true }).catch(() => {}); else if (NB === 1) void g.say('pin.who', { p: a!.p, now: true }).catch(() => {}); else void g.say('pin.more', { p: a!.p, q: b!.p, now: true }).catch(() => {});
        await g.hud.big(two ? g.rng.shuffle(names).join(' or ') + '?' : names.join(', '), { sub: two ? 'One pin is rubber' + (last ? '. Double points!' : '') : (NB > 1 ? 'have the pins' : 'has the pin') + (last ? '. Double points!' : ''), secs: 1.15 + slow, c: '#ffd34d' });
      }
      g.hud.prompt('Hold to grab on!', undefined, true);
      await g.loop((_, t) => { const need = all.filter(r => awake(r) && (r.secret || !holders.includes(r))), ok = need.filter(r => r.st === 'hang').length; if (hidden) for (const r of holders) if (r.st === 'deck' && t > 0.5 + (r.p.slot % 4) * 0.2) grabQuiet(r); return (ok === need.length && t > 0.6) || t > (ride ? g.tough(3.4, 2.2, 2.2) : 4.5); });
      if (hidden) for (const r of holders) grabQuiet(r);

      // ---- up
      g.hud.prompt(null); g.play('inflate'); g.play('go', { vol: 0.5 }); t0 = g.ms; phase = 'fly'; zoom = 0; struck = -9; nextBolt = g.now + 1.5; for (const k of rigs) k.state = 'fly'; g.sound.hurry(1 + way * 0.05);
      if (ride === 0) { g.hud.prompt(closeUp ? `Let go before ${holders[0]!.p.name} pops it!` : 'Let go before it pops!', undefined, true); g.later(3.2, () => { if (phase === 'fly') g.hud.prompt(null); }); }
      gauge.style.opacity = '1';
      let told = 0, creak = 0, beat = 0, quiet = false, missed = false, said = false, open = false;
      await g.loop((dt, t) => {
        const u = clamp(t / span), hushed = last && rigs[0]!.lunge; fill.style.height = u * 100 + '%'; fill.style.background = u > 0.8 ? '#e5342b' : u > 0.5 ? '#ff9a1f' : '#23994a'; dotEl.style.bottom = u * 94 + 3 + '%';
        if (!open && t > OPEN / 1000) { open = true; for (const r of holders) if (r.rig.state === 'fly' && !r.secret) g.up(r.p, { lock: false }); }
        if (storm && t > 0.7 && told === 0) for (const r of all) if (r.st === 'hang') w.untag(r.u);
        if (!missed && t > REGRAB + 0.3 + post) { missed = true; for (const r of all) if (r.st === 'deck' && !holders.includes(r)) { throwPad(r); g.fx(r.p, { m: 'Missed it!', sub: 'Throw things instead', ms: 1200 }); } }
        if (t - told > 0.34 && t > 0.75) {
          told = t; const tone = u > 0.8 ? '#e5342b' : u > 0.5 ? '#e87a12' : '#23994a';
          for (const r of all) {
            const k = r.rig; if (k.state !== 'fly') continue; const pot = storm ? 'Can you see anybody?' : `${k.pot} points in the pot`;
            // the same colours at the same moment, so that nobody's neighbour can tell
            if (r.secret) g.up(r.p, { tone, note: pot }); else if (r === k.pin || r === k.fake) { if (open && !(r === k.pin ? k.lunge : k.fakeAt)) g.up(r.p, { meter: u, note: u > 0.72 ? 'It is getting away!' : r === k.fake ? 'Scare them into letting go' : pot }); } else if (r.st === 'hang') g.up(r.p, { sub: `Let go for ${mine(r, t)}`, tone });
          }
        }
        if ((creak += dt * (0.6 + u * u * 5)) > 1 && !hushed) { creak = 0; g.play(u > 0.7 ? 'stretch' : 'creak', { vol: 0.15 + u * 0.35, rate: 0.8 + u * 0.6 }); }
        // the last climb has a heartbeat
        if (last && !hushed && u > 0.4 && (beat += dt * (1 + u * 1.6)) > 1) { beat = 0; g.play('drum', { vol: 0.5, rate: 0.6 }); g.play('drum', { vol: 0.3, rate: 0.6, delay: 0.16 }); }
        if (!quiet && !hushed && u > (last ? 0.45 : 0.7) && rigs.some(k => k.state === 'fly' && hanging(k).length)) { quiet = true; g.sound.dip(0.22, 0.8); }
        if (!said && u > 0.42 && ride % 2 === 0 && !last) { said = true; void g.say('pin.high').catch(() => {}); }
        return rigs.every(k => k.settled) && t > 1;
      });
      gauge.style.opacity = '0'; if (!last) g.sound.dip(1, 0.5); g.hud.prompt(null);

      // ---- down. Everybody who fell has been falling all this time
      const fallers = all.filter(r => r.st === 'fall').sort((a, b) => a.x - b.x), m = fallers.length, wide = Math.min(NB === 1 && n <= 7 ? 9.5 : 15.5, m * 1.8 * SC); fell = m;
      // nobody lands behind the commentators' boat: a face in the pond is the whole joke
      const midx = n <= 7 ? 2.2 : 1.2, wetR = midx + (0.5 - 0.5 / m) * wide, wetL = Math.max(midx - (0.5 - 0.5 / m) * wide, BOAT + 1.9 + 0.8 * SC);
      fallers.forEach((r, i) => { r.tx = m === 1 ? 1.2 : lerp(wetL, wetR, i / (m - 1)); r.tz = m > 8 ? 2 + (i % 3) * 1.7 : 3 + (i % 2) * 1.4; r.want = last ? 3 + (i % 3) * 0.3 : 2.2 + ((i * 5) % Math.max(1, m)) * (m > 8 ? 0.35 : 0.9); });
      for (const r of all) if (r.st === 'fall' && g.now - r.since > 1.4) g.up(r.p, { sub: 'Still falling' });
      const dry = all.filter(r => r.st === 'pants' || r.st === 'deck' || (r.st === 'hang' && !r.secret)).sort((a, b) => a.x - b.x), edge = Math.min(F * 0.8, 9.5), right = NB === 1 ? Math.min(edge, Math.abs(rigs[0]!.px) - 1.9 * SC) : edge, left = two ? -right : -edge, step = Math.min(1.9 * SC, (right - left) / Math.max(1, dry.length)), mid = NB === 1 && !two ? Math.min(0, right - (step * dry.length) / 2) : 0;
      dry.forEach((r, i) => { r.tx = mid + (i - (dry.length - 1) / 2) * step; r.tz = dry.length > 9 ? (i % 2 ? -1.6 : -0.5) : -0.6; });
      // a crowd that lands together needs its faces more than its numbers. Everybody's own phone says what they banked
      if (dry.length > 9) for (const r of dry) if (!holders.includes(r)) w.untag(r.u);
      for (const k of rigs) if (k.cowOn && k.pin.secret) { k.pin.tx = k.px; k.pin.tz = 0.2; }
      rigs.forEach((k, i) => { k.cowAt = g.now + 1.5 + i * 0.35; }); diveFrom = cy; diveT = 0; phase = 'dive'; if (m && !last) g.play('whistle', { rate: 0.5, vol: 0.6 }); g.play('whoosh', { vol: 0.8 });
      const cows = rigs.filter(k => k.cowOn).length, busy = () => all.some(r => r.st === 'fall') || rigs.some(k => k.cowOn && k.pin.st !== 'flat');
      let laughed = false; await g.loop((_, t) => { if (!laughed && phase === 'after' && all.some(r => r.st === 'swim')) { laughed = true; g.play('laugh', { delay: 0.35, vol: 0.8 }); } return (t > 1.2 && !busy()) || t > 4; });
      if (last) { g.sound.dip(1, 0.3); if (m && !cows) void g.say('pin.bang', { p: rigs[0]!.pin.p }).catch(() => {}); }
      if (cows) void g.say('pin.sat', { p: rigs.find(k => k.cowOn)!.pin.p }).catch(() => {});
      const lead = [...cast].sort((a, b) => b.score - a.score)[0]!; if (lead.score > 0 && !last) g.hud.prompt(`${lead.p.name} leads with ${lead.score}`, undefined, true);
      await g.wait(last ? 1.9 : cows ? 1.5 : m ? (soft ? 1.6 : 1.2) : 0.9); if (!last) g.hud.prompt(null);
    }

    // ------------------------------------------------------------ the reckoning
    const order = g.rank(p => by.get(p)!.score), /* prizes go to people in the room, so a house robot in front is politely ignored */ first = order.map(o => o.filter(p => !g.extra(p))).find(o => o.length) ?? order[0]!, champ = by.get(first[0]!)!; g.rest('Look at the TV!'); g.sound.hurry(1);
    // the winner steps forward, wherever tonight has left them
    for (const q of all) { w.untag(q.u); if (q === champ) continue; q.mood = 'idle'; if (q.st === 'deck') q.tz = -1.5; }
    champ.tx = Math.max(-2.4, Math.min(-0.6, Math.abs(rigs[0]!.px) - 3.4 * SC)); champ.tz = 0.35;
    // on the castle everybody else hops back on to the deck: they would bounce between the winner and the picture. There is more room on the left
    if (soft) all.filter(q => q !== champ && q.st === 'swim').sort((a, b) => a.x - b.x).forEach((q, i, l) => { q.y = Math.max(q.y, DECK); q.vy = 7; q.tx = champ.tx + (i < l.length * 0.6 ? i - l.length : i + 1); q.tz = -1.5; set(q, 'deck'); });
    // everybody else makes room on both sides, one place each
    for (const d of [-1, 1]) { const l = all.filter(q => q !== champ && q.st === 'deck' && (q.tx < champ.tx) === (d < 0)).sort((a, b) => Math.abs(a.tx - champ.tx) - Math.abs(b.tx - champ.tx)), room = (d < 0 ? 10.5 + champ.tx : Math.min(10.5, Math.abs(rigs[0]!.px) - 1.2 * SC) - champ.tx) - 1.9 * SC, gap = Math.min(1.9 * SC, room / Math.max(1, l.length - 1)); l.forEach((q, i) => { q.tx = champ.tx + d * (1.9 * SC + i * gap); if (l.length > 6 && i % 2) q.tz = -2; }); }
     if (champ.st !== 'deck') { if (champ.st === 'flat') champ.rig.cow.jolt(0.4); champ.y = Math.max(champ.y, DECK); champ.vy = 9; set(champ, 'deck'); }
    await g.hush(1.1); phase = 'end'; champ.mood = 'cheer';
    const cu = champ.u; w.look({ x: cu.x - 1, y: cu.y + 1 + 2 * SC, z: cu.z + 3 + 6 * SC, lx: cu.x, ly: cu.y + 1.45 * SC, lz: cu.z, fov: 30 }, 0.6); await g.wait(0.4);
    g.hit(cu, 2, champ.p.c); g.play('win'); g.play('cheer'); w.bits.confetti(cu.x, cu.y + 6, 2, 10, 120); w.tag(cu, `${champ.p.name} ${champ.score}`, { c: champ.p.c, size: 1.4 }); await g.wait(1.8);
    const bad = disasters.filter(d => !first.includes(d.r.p) && !g.extra(d.r.p)).sort((a, b) => b.weight - a.weight)[0], hero = feat as { r: Rider; got: number; victims: number } | null;
    const best = hero && hero.r === champ && hero.got > champ.score * 0.45 ? `Popped ${hero.victims === 1 ? 'one relative' : hero.victims + ' relatives'} for ${hero.got} points` : champ.falls === 0 && champ.score > 0 ? `${champ.score} points and never fell once` : champ.score > 0 ? `${champ.score} points, one thumb` : soft ? 'Nobody scored. Everybody bounced' : 'Nobody scored. Everybody is damp';
    // the number worth beating: how high you dared to go and still got off
    g.finish({ order, best, worst: bad ? { p: bad.r.p, why: bad.why } : undefined, marks: { of: new Map(people.filter(r => r.peak > 0).map(r => [r.p, Math.round(r.peak * 10) / 10])), say: v => `let go at ${v.toFixed(1)} metres` } });

    /** the traitor climbs on with everybody else, whatever their thumb is doing */
    function grabQuiet(r: Rider) { if (r.st !== 'deck') return; r.from = [r.x, r.y, r.z]; set(r, 'hang'); r.swv = g.rng.range(-1.6, 1.6); r.u.punch(0.3); }
  },
};
/** the balloons of the other arrangement wait behind the hill */
function onlyThese() { for (const k of every) { const on = rigs.includes(k); k.perch.o.visible = on; if (k.perch2) k.perch2.o.visible = on; if (!on) { k.b.o.visible = false; k.bang.o.visible = false; } } }
/** which side of the balloon the real pin is on */
function stand(k: Rig, side: 1 | -1) { if (!k.perch2 || k.perch.side === side) return; [k.perch, k.perch2] = [k.perch2, k.perch]; k.px = 2 * k.x - k.px; }
export default pin;
