import * as THREE from 'three';
import { DOT, REGINALD } from '../../content/cast';
import { clamp, damp, lerp, smooth } from '../../shared/rng';
import type { Game, Round } from '../game';
import { isHouse, type Player } from '../players';
import { paint } from '../world/kit';
import type { Puppet } from '../world/puppet';
import { COW, GOOSE, LIFT, MUDDY, PARROT, PIG, SHEEP, Shout, yard, type Twist, type Yard } from './_tug_art';

/**
 * Tug of War. Only the captain's phone knows the rhythm. Everybody else has to listen to a relative
 * shouting across the room while the other captain, and later a goose, shout something else.
 *
 * A pull is never judged against the drum but against the rest of the team: whoever taps inside the same
 * quarter of a second counts, wherever that quarter lies. So a slow reaction or bad Wi-Fi costs nothing.
 */
type Why = 'goose' | 'wrong' | 'twice' | 'early' | 'late';
interface Hand {
  p: Player | null; u: Puppet; side: 0 | 1; heft: number; cap: boolean; hx: number; hy: number; hz: number; row: number; col: number; seed: number;
  state: 'rope' | 'box' | 'go' | 'drag' | 'heap' | 'tumble' | 'toss'; t: number; wait: number; fx: number; fy: number; fz: number; tx: number; ty: number; tz: number;
  slip: number; slipFor: number; heave: number; last: number; mud: number; spin: number; silly: number;
  /** a helping hand makes every window of theirs a little wider */ ease: number; /** when they fell over: whatever they pressed before that still counts */ fell: number;
}
interface Team { side: 0 | 1; dir: 1 | -1; name: string; c: string; veg: 'CARROT' | 'TURNIP' | 'GAVEL'; hands: Hand[]; cap: Hand; wins: number; beats: number[]; taps: Map<Hand, number>[]; given: number[]; fired: boolean[]; capHit: boolean[]; at: number; missed: number; auto: number; house: boolean; led: Set<Player>; shout: Shout; huzzah: Shout }
interface Stat { hit: number; chance: number; goose: number; wrong: number; twice: number; early: number; late: number; led: number[]; err: number; off: number; offs: number; by: string }

const CARROT = '#ef7a1a', TURNIP = '#8a3fd1', LAW = '#24478f';
const strain = ['Take the strain!', 'And again!', 'Once more!', 'Heels in!'];
const DUST = ['#e9cf9a', '#dcb877'];
/** Visitors with a megaphone and no authority whatsoever. The last two only turn up when the match is a long one. */
const GUESTS = [
  { id: 'goose', d: GOOSE, c: '#ff8a1f', scale: 0.72, leg: 0.34, rate: 1.7, sag: 0, horn: [0.95, 0.74] },
  { id: 'parrot', d: PARROT, c: '#ff8a1f', scale: 0.66, leg: 0.3, rate: 2.1, sag: 0, horn: [0.95, 0.74] },
  { id: 'cow', d: COW, c: '#1d1a26', scale: 0.82, leg: 0.5, rate: 0.75, sag: 0.42, horn: [0.75, 0.52] },
  { id: 'pig', d: PIG, c: '#f2a0b4', scale: 0.74, leg: 0.3, rate: 1, sag: 0.3, horn: [0.8, 0.5] },
  { id: 'sheep', d: SHEEP, c: '#1d1a26', scale: 0.74, leg: 0.36, rate: 1.35, sag: 0.16, horn: [0.8, 0.55] },
];
/** what has already been seen tonight */
const seen = (g: Game) => g.memo('tug.seen', () => ({ ids: [] as string[] }));
const tick = (g: Game, id: string) => { const s = seen(g); if (!s.ids.includes(id)) s.ids.push(id); };
/** a shuffled drawer that prefers what nobody has seen this evening */
const drawer = <T,>(g: Game, l: T[], id: (t: T, i: number) => string): T[] => { const s = seen(g), k = l.map((t, i) => ({ t, id: id(t, i) })), old = (q: { id: string }) => s.ids.includes(q.id); if (k.every(old)) s.ids = s.ids.filter(d => !k.some(q => q.id === d)); const a = g.rng.shuffle([...k]); return [...a.filter(q => !old(q)), ...a.filter(old)].map(q => q.t); };
let Y: Yard, ED: Twist = '', ROWS = [1, 1], W = 2.1, X = 10, SC = 1, BOX = 1.7, TILT = 0.25, HAND = 1, BOXX = [0, 0], house = false, sideOf: Player[][] = [[], []];

/** Real people always play together when there are only a few of them; robots make up the numbers. */
function sides(g: Game): Player[][] {
  const n = g.players.length, crew = g.people, staff = g.players.filter(isHouse), folk = g.players.filter(p => !p.bot);
  // whoever is here alone gets up to three friends from the house, or there would be a captain and nobody at the rope
  if (crew.length === 1 && staff.length) { const l = g.rng.shuffle(staff); return [[...crew, ...l.slice(0, 3)], l.slice(3)]; }
  // a small family stands together against the judges, and the house contestants know who pays them
  if (crew.length <= 4 && crew.length + staff.length === n) return [[...crew], staff];
  if (n <= 4) return [[...g.players], []];
  if (folk.length > 0 && folk.length <= 4) { const bots = g.rng.shuffle(g.players.filter(p => p.bot)), k = Math.max(0, Math.ceil(n / 2) - folk.length); return [[...folk, ...bots.slice(0, k)], bots.slice(k)]; }
  const a = g.teams(2, folk.length ? folk : g.players); if (!folk.length) return a;
  for (const b of g.rng.shuffle(g.players.filter(p => p.bot))) (a[0]!.length <= a[1]!.length ? a[0]! : a[1]!).push(b);
  return a;
}
/** room for one pair of elbows */
const gap = (rows: number) => (rows === 1 ? 1.15 : rows === 2 ? 1.36 : 1.22) * SC;
const rowsFor = (m: number) => (m <= 3 ? 1 : m <= 9 ? 2 : 3);

const tug: Round = {
  id: 'tug', name: 'Tug of War', how: 'Pull when your captain shouts.', mood: 'team', thumb: 'btn', min: 2, max: 40, secs: 62, music: 'march', light: 'dusk',
  editions: [
    { id: 'trousers', name: 'Tug of Trousers', note: 'The rope is now Sir Reginald\'s trousers.' },
    { id: 'cliff', name: 'Tug Over the Cliff', note: 'The mud is a very long way down.' },
    { id: 'whisper', name: 'The Whisper Match', note: 'Captains may only mouth it. No noise!' },
  ],
  lines: {
    'tug.title': [{ w: 'R', t: 'Tug of War. How families settled things before lawyers.' }, { w: 'D', t: 'I love this one. Somebody always eats mud.' }, { w: 'R', t: 'I have packed a spare pair of trousers.' }, { w: 'R', t: 'At school, I was the rope.' }],
    'tug.captain': [{ w: 'R', t: '{p} will now shout at {q}.' }, { w: 'R', t: '{p} has been given power. Heaven help us.' }, { w: 'D', t: 'I would follow that captain anywhere. Nearly.' }, { w: 'R', t: 'Orders today will be shouted by {p}.' }],
    'tug.fall': [{ w: 'R', t: 'Pulling the ground there, {p}.' }, { w: 'D', t: 'So keen! So early!' }, { w: 'R', t: 'The rope was over there, {p}.' }, { w: 'D', t: 'They just lay down for a little nap!' }],
    'tug.wrong': [{ w: 'R', t: '{p} is obeying the enemy.' }, { w: 'D', t: 'Wrong captain! Wrong captain!' }, { w: 'R', t: 'I smell treason. It is {p}.' }],
    'tug.goose': [{ w: 'D', t: 'That goose is not a captain!' }, { w: 'R', t: 'I repeat. Ignore the goose.' }, { w: 'R', t: 'The goose has opinions.' }],
    'tug.parrot': [{ w: 'D', t: 'That parrot has been practising!' }, { w: 'R', t: 'Nobody listens to a parrot. Surely.' }],
    'tug.cow': [{ w: 'R', t: 'A cow. On the rope. With views.' }, { w: 'D', t: 'She is heavier than she looks!' }],
    'tug.goosed': [{ w: 'R', t: 'Taking orders from livestock, {p}.' }, { w: 'D', t: 'They listened to an animal!' }, { w: 'R', t: '{p} has changed employer.' }],
    'tug.mud': [{ w: 'R', t: 'And into the mud. All of them.' }, { w: 'D', t: 'Oh, that is a lovely big heap!' }, { w: 'R', t: 'Like washing. Dirty, dirty washing.' }, { w: 'D', t: 'The pigs look so pleased!' }],
    'tug.last': [{ w: 'R', t: 'One pull each. This is what training is for.' }, { w: 'D', t: 'They both want it! I can tell by the eyebrows!' }, { w: 'R', t: 'The deciding pull. The pigs are standing by.' }],
    // the same two again, for a match in which it is not one pull each
    'tug.final': [{ w: 'D', t: 'They both want it! I can tell by the eyebrows!' }, { w: 'R', t: 'The deciding pull. The pigs are standing by.' }],
    'tug.nobody': [{ w: 'R', t: 'Nobody pulled. The rope is embarrassed.' }, { w: 'D', t: 'Hello? Is anybody holding that?' }],
    'tug.dive': [{ w: 'D', t: 'And down goes the captain!' }, { w: 'R', t: 'A good captain sinks with the team.' }, { w: 'R', t: 'Promoted to the mud, {p}.' }],
  },

  set(g) {
    ED = g.edition as Twist; sideOf = sides(g); house = g.people.length <= 4 && sideOf[1]!.every(isHouse);
    const staff = house ? sideOf[1]!.length : 0, crews = sideOf.map((q, i) => Math.max(1, i && house ? (staff > 1 ? 2 : 3) + staff : q.length - 1)), m = Math.max(...crews); ROWS = crews.map(rowsFor); const rows = Math.max(...ROWS), cols = Math.max(...crews.map((c, i) => Math.ceil(c / ROWS[i]!)));
    SC = m <= 3 ? 1.6 : m <= 6 ? 1.38 : m <= 9 ? 1.22 : 1.14; W = m > 9 ? 1.75 : 1.9; BOX = rows > 2 ? 2.9 : rows > 1 ? 2.4 : 1.75; HAND = 0.84 * SC;
    const sp = gap(rows); X = W + 0.9 * SC + (cols - 0.5 + (rows > 1 ? 0.45 : 0)) * sp + 0.4;
    BOXX = [0, 1].map(i => (i ? 1 : -1) * (W + 0.7 + (Math.ceil(crews[i]! / ROWS[i]!) * gap(ROWS[i]!)) / 2));
    Y = yard(g, { X, W, sc: SC, boxX: BOXX, boxY: BOX, hand: HAND, house, rows: ROWS, ed: ED, need: g.span(2, 2, 3), teams: [{ name: house ? 'You Lot' : 'Carrots', c: CARROT, veg: 'CARROT' }, house ? { name: 'Judges', c: LAW, veg: 'GAVEL' } : { name: 'Turnips', c: TURNIP, veg: 'TURNIP' }] });
    TILT = rows > 2 ? 0.34 : rows > 1 ? 0.29 : 0.25; g.world.look(stand(), 0); g.world.spread(X + 5);
  },

  async play(g) {
    const w = g.world, rng = g.rng, pulls = g.span(2, 3, 5), need = g.span(2, 2, 3);
    // the time between two shouts, how close together is together, how early or late still belongs to a shout, what a captain has to hit, and how long the ground holds on to people
    const PACE = g.tough(1.18, 1, 0.88), SLACK = g.tough(1.6, 1, 0.72), EARLY = g.tough(240, 260, 200), LATE = g.tough(1050, 750, 620), CAP = g.tough(360, 260, 190), NAP = g.tough(0.55, 1, 1.35);
    const stat = new Map<Player, Stat>(g.players.map(p => [p, { hit: 0, chance: 0, goose: 0, wrong: 0, twice: 0, early: 0, late: 0, led: [], err: 0, off: 0, offs: 0, by: '' }]));
    const hand = (p: Player | null, u: Puppet, side: 0 | 1, heft: number): Hand => ({ p, u, side, heft, cap: false, hx: 0, hy: 0, hz: 0, row: 0, col: 0, seed: rng.next(), state: 'rope', t: 0, wait: 0, fx: 0, fy: 0, fz: 0, tx: 0, ty: 0, tz: 0, slip: 0, slipFor: 1, heave: 0, last: -1e9, mud: 0, spin: 0, silly: 0, ease: p ? g.kind(p, 1, 1.3) : 1, fell: 0 });
    const team = (side: 0 | 1, name: string, c: string, veg: Team['veg'], hands: Hand[], isHouse: boolean): Team => { const s = ED === 'whisper' ? new Shout('psst!', c, SC * 0.72) : new Shout('PULL!', c, SC * 1.0), z = new Shout('HEAVE!', c, Math.min(1.32, SC * 1.15)); z.m.renderOrder = 55; w.set.add(s.m, z.m); return { side, dir: side ? 1 : -1, name, c, veg, hands, cap: hands[0]!, wins: 0, beats: [], taps: [], given: [], fired: [], capHit: [], at: 0, missed: 0, auto: 0, house: isHouse, led: new Set(), shout: s, huzzah: z }; };
    const folk = (ps: Player[], side: 0 | 1) => ps.map(p => { const u = w.puppet(p); u.scale = SC; return hand(p, u, side, 0.5 + p.body.heft * 0.5); });
    const A = team(0, house ? 'You Lot' : 'Carrots', CARROT, 'CARROT', folk(sideOf[0]!, 0), false);
    const B = house
      // the judges have brought cows, and the cows have been eating well
      ? team(1, 'Judges', LAW, 'GAVEL', [...([[REGINALD, '#24305e', 1.15], [DOT, '#f56fae', 1.1], [COW, '#1d1a26', 1.32], [COW, '#8b5a34', 1.2]] as const).slice(0, sideOf[1]!.length > 1 ? 3 : 4).map(([d, c, k]) => { const u = w.extra(d, c); u.scale = SC * k; return hand(null, u, 1, 1); }), ...folk(sideOf[1]!, 1)], true)
      : team(1, 'Turnips', TURNIP, 'TURNIP', folk(sideOf[1]!, 1), false);
    const teams = [A, B] as const, all = [...A.hands, ...B.hands], byP = new Map(all.filter(h => h.p).map(h => [h.p!, h]));
    // what a real thumb did may still be on its way, so nobody is in the mud before that has come in
    const post = all.some(h => h.p && !h.p.bot) ? 400 : 0;
    // megaphones, one per captain and one that nobody will admit to giving the goose
    const horn = (hex: string) => { const m = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.09, 0.72, 18, 1, true), paint(hex).clone()); (m.material as THREE.MeshStandardMaterial).side = THREE.DoubleSide; m.castShadow = true; w.set.add(m); return m; };
    const horns = [horn(A.c), horn(B.c)], gooseHorn = horn('#d8392f'); gooseHorn.scale.setScalar(0.8);
    const visitors = drawer(g, GUESTS.filter((_, i) => i < 2 || (i > 2 ? g.length > 0 : !house)), q => q.id).slice(0, pulls - 1).map(q => { const u = w.extra(q.d, q.c); u.scale = SC * q.scale; u.legLen = q.leg; u.visible = false; return { ...q, u }; }), straws = drawer(g, Y.straws, (_, i) => 'straw' + i);
    let guest = visitors[0]!; const honk = new Shout('PULL!', '#d8392f', SC * 0.95); honk.m.renderOrder = 56; w.set.add(honk.m); gooseHorn.visible = false;
    w.film(Y.line.g, ...horns, gooseHorn);
    let gx = 0, gy = 14, gState: 'away' | 'in' | 'on' | 'off' = 'away', honks: number[] = [], honkAt = 0, fooled = 0;

    // ------------------------------------------------------------ where everybody stands
    const D = 2.35; // how far the handkerchief has to travel
    let P = 0, Pv = 0, goal = 0, slide = 0, slideTo = 0, phase: 'ready' | 'pull' | 'brink' | 'after' = 'ready', K = 1.3, ropeY = HAND, droop = 0;
    const seat = (T: Team) => {
      const pull = T.hands.filter(h => h !== T.cap), rows = ROWS[T.side]!, sp = gap(rows);
      for (const h of T.hands) h.cap = h === T.cap;
      T.cap.hx = BOXX[T.side]!; T.cap.hz = -2.7; T.cap.hy = 0;
      pull.forEach((h, j) => { const r = j % rows, c = Math.floor(j / rows); h.row = r; h.col = c; h.hy = r * LIFT; h.hx = T.dir * (W + 0.9 * SC + (c + r / rows) * sp); h.hz = rows === 1 ? (j % 2 ? -0.32 : 0.3) : rows === 2 ? (r ? -0.75 : 0.85) : [1.5, 0.1, -1.3][r]!; });
    };
    const low = (h: Hand) => (h.u.legLen * 0.86 + h.u.h * 0.42 - h.u.w * 0.42) * h.u.scale;
    const F = Y.floor, cliff = F < 0;
    const go = (h: Hand, secs: number) => { h.state = 'go'; h.t = 0; h.wait = secs; h.fx = h.u.x; h.fy = cliff ? h.u.y : Math.max(0, h.u.y); h.fz = h.u.z; h.slip = 0; };
    const splash = (x: number, z: number, big = 1) => { w.bits.burst('drop', x, F + 0.4, z, Math.round(14 * big), { colours: MUDDY, speed: 4.5 * big, up: 6 * big, size: 0.32, floor: F + 0.02 }); w.bits.burst('splat', x, F + 0.5, z, Math.round(4 * big), { colours: MUDDY, speed: 3, up: 4, size: 0.4, floor: F + 0.02 }); };

    // ------------------------------------------------------------ bodies, rope, goose: all the time
    g.during(dt => {
      Pv += (((post ? clamp(goal, -D, D) : goal) - P) * 70 - Pv * 11) * dt; P += Pv * dt; slide = damp(slide, slideTo, 3.2, dt); ropeY = damp(ropeY, droop ? 0.12 : HAND - (gState === 'on' ? guest.sag : 0), droop ? 5 : 9, dt);
      Y.line.g.position.set(P + slide, ropeY + (phase === 'pull' || phase === 'brink' ? Math.sin(g.now * 37) * 0.012 : 0), 0); Y.line.update(dt * w.slow, Pv, g.now);
      for (const h of all) {
        const u = h.u, T = teams[h.side]!; h.t += dt; h.heave = Math.max(0, h.heave - dt * 2.2); h.mud = Math.max(0, h.mud - dt * 0.012); u.flash = h.mud; u.flashColour.set('#7a4318'); u.vz = 0;
        if (h.state === 'rope') {
          const x = h.hx + P, wet = Math.abs(x) < W + 0.35 ? clamp((W + 0.35 - Math.abs(x)) / 0.7) : 0, idle = (phase !== 'pull' && phase !== 'brink') || (h.p && phase === 'pull' && g.now - h.last > 5.5 && h.last !== -1e9);
          h.slip = Math.max(0, h.slip - dt); const down = h.slip > 0 ? Math.min(1, (h.slipFor - h.slip) * 7, h.slip * 6) : 0;
          const want = phase === 'after' ? 0 : idle ? 0.1 : 0.24 + h.heave * 0.3 + Math.sin(g.now * 19 + h.seed * 9) * 0.015;
          h.spin = damp(h.spin, -T.dir * lerp(want, 1.5, down), 16, dt); u.spin = h.spin;
          u.x = damp(u.x, x + T.dir * h.heave * 0.16, 22, dt); u.z = h.hz; u.y = h.hy * clamp((Math.abs(x) - W - 0.3) / 0.8) - low(h) * Math.abs(Math.sin(h.spin)) * down - wet * (cliff ? 0.1 : 0.34 * SC); u.vx = Pv * 0.6; u.vy = 0; u.face = -T.dir;
          u.mood = phase === 'brink' ? (wet > 0.3 ? 'flail' : 'brace') : cliff && wet > 0.6 ? 'flail' : down > 0.3 ? (h.slip > h.slipFor - 0.3 ? 'flail' : 'dizzy') : phase === 'after' ? 'cheer' : idle && phase === 'pull' ? 'idle' : phase === 'ready' ? 'idle' : 'brace';
          if (phase === 'pull' && !cliff && wet > 0.4 && Math.abs(Pv) > 1.5 && rng.chance(dt * 9)) w.bits.burst('drop', u.x, 0.2, u.z + 0.3, 3, { colours: MUDDY, speed: 2.4, up: 3.6 });
          else if (phase === 'pull' && Math.abs(Pv) > 1.6 && rng.chance(dt * 2.5)) w.bits.burst('puff', u.x, 0.12, u.z + 0.2, 1, { speed: 1, up: 0.8, size: 0.2, colours: DUST });
        } else if (h.state === 'box') {
          u.x = h.hx; u.z = h.hz; u.y = BOX + Math.max(0, Math.sin(clamp(h.heave) * Math.PI)) * 0.32 * SC; u.spin = h.spin = damp(h.spin, 0, 12, dt); u.vx = u.vy = 0; u.face = -T.dir; u.mood = phase === 'after' ? 'cheer' : h.heave > 0.35 ? 'cheer' : 'idle';
        } else if (h.state === 'go') {
          const k = clamp(h.t / h.wait), e = smooth(k), ty = h.cap ? BOX : h.hy; u.x = lerp(h.fx, h.hx, e); u.z = lerp(h.fz, h.hz, e); u.y = lerp(h.fy, ty, e) + Math.sin(k * Math.PI) * (cliff && h.fy < -3 ? 4 : h.cap ? 1.8 : 0.5); u.spin = h.spin = damp(h.spin, 0, 14, dt);
          u.vx = ((h.hx - h.fx) / h.wait) * 1.2; u.vy = 0; u.face = Math.abs(u.vx) > 0.5 && k < 0.8 ? Math.sign(u.vx) : -T.dir; u.mood = h.cap && k > 0.2 && k < 0.9 ? 'air' : 'run';
          if (k >= 1) { h.state = h.cap ? 'box' : 'rope'; u.punch(-0.25); if (h.cap) { w.bits.burst('puff', u.x, BOX, u.z, 6); g.play('land', { vol: 0.5, pan: u.x / 14 }); } }
        } else if (h.state === 'drag' || h.state === 'tumble') {
          const t = h.t - h.wait, dur = (h.state === 'tumble' ? 0.95 : 0.6) + (cliff ? 0.55 : 0), k = clamp(t / dur);
          if (t < 0) { u.mood = 'flail'; if (h.state === 'drag') u.x -= T.dir * dt * 1.2; continue; }
          u.x = lerp(h.fx, h.tx, h.state === 'tumble' ? k : k * (1.3 - 0.3 * k)); u.z = lerp(h.fz, h.tz, k); u.y = lerp(h.fy, h.ty, k * k) + Math.sin(k * Math.PI) * (h.state === 'tumble' ? 2.2 : 0.75 + h.seed * 0.9);
          h.spin = T.dir * (h.state === 'tumble' ? k * 4.6 : k * (cliff ? 1.5 + Math.PI * 2 : 1.5)); u.spin = h.spin; u.mood = 'flail'; u.vx = -T.dir * 7; u.vy = k < 0.5 ? 4 : -6;
          if (k >= 1) { const big = h.state === 'tumble'; h.state = 'heap'; h.spin = T.dir * 1.5; h.t = 0; h.mud = 0.62; u.punch(-0.45); splash(h.tx, h.tz, big ? 2.4 : 1.1); g.play('splat', { pan: h.tx / 10, vol: big ? 1 : 0.7, rate: big ? 0.7 : 0.9 + h.seed * 0.3 }); w.shake(big ? 0.4 : 0.1); if (h.p) g.fx(h.p, { m: 'SPLAT!', sub: 'Mud. Everywhere.', f: '#6d4225', v: [120, 40, 60], s: 'hurt', ms: 1300 }); }
        } else if (h.state === 'toss') {
          // three cheers, and up they go
          const k = clamp(h.t / 0.45), n = Math.max(0, h.t - 0.45) / 0.72, q = n % 1, up = n > 0 && n < 3; if (up && Math.floor(n) !== h.wait) { h.wait = Math.floor(n); g.play('boing', { rate: 0.9 + h.wait * 0.15, vol: 0.7 }); g.play('whoosh', { vol: 0.5 }); for (const o of T.hands) if (o !== h) { o.heave = 1; o.u.punch(-0.3); } }
          u.x = lerp(h.fx, h.tx, smooth(k)); u.z = lerp(h.fz, h.tz, smooth(k)); u.y = lerp(h.fy, 0, k * k) + (k < 1 ? Math.sin(k * Math.PI) : up ? Math.sin(q * Math.PI) * (1.5 + h.wait * 0.55) : 0); u.spin = up ? -T.dir * smooth(q) * Math.PI * 2 : 0; u.vx = 0; u.vy = up ? Math.cos(q * Math.PI) * 6 : 0; u.mood = up ? 'air' : 'cheer';
        } else {
          u.x = h.tx; u.z = h.tz; u.y = h.ty + h.heave * 0.35; u.vx = u.vy = 0; h.spin = damp(h.spin, T.dir * (1.42 + Math.sin(h.seed * 20) * 0.3), 6, dt); u.spin = h.spin + Math.sin(g.now * 5 + h.seed * 20) * 0.05 + Math.sin(g.now * 30) * h.heave * 0.2; u.mood = h.t < 1 ? 'dizzy' : h.seed > 0.5 ? 'flail' : 'dizzy';
        }
      }
      teams.forEach((T, i) => {
        T.huzzah.update(dt, T.dir * (W - 0.1) + P, 2.6 * SC + (ROWS[T.side]! - 1) * 0.5, 1.6, -T.dir * 0.1);
        const c = T.cap.u, on = T.cap.state === 'box', m = horns[i]!, f = -T.dir; m.visible = on && ED !== 'whisper'; m.position.set(c.x + f * 0.62 * SC, c.y + c.tall * 0.52, c.z + 0.35); m.rotation.z = -f * (1.45 + Math.sin(g.now * 30) * T.cap.heave * 0.08); m.scale.setScalar(SC * (1 + T.cap.heave * 0.4));
        T.shout.update(dt, c.x + f * 1.5 * SC, c.y + c.tall * 0.9, c.z + 0.6, f * 0.12);
      });
      // the goose
      if (gState !== 'away') {
        const tx = P + slide, ty = ropeY + Y.line.perch;
        if (gState === 'in') { gx = damp(gx, tx, 2.6, dt); gy = damp(gy, ty, 2.6, dt); guest.u.mood = 'flail'; if (Math.abs(gy - ty) < 0.12) { gState = 'on'; guest.u.punch(-0.4); w.shake(guest.sag ? 0.3 : 0.05); g.play('boing', { rate: 1.3 }); } }
        else if (gState === 'on') { gx = tx; gy = ty; guest.u.mood = 'idle'; }
        else { gy += dt * 8; gx += dt * 5; guest.u.mood = 'flail'; if (gy > 15) { gState = 'away'; guest.u.visible = gooseHorn.visible = false; } }
        { const goose = guest.u; goose.x = gx; goose.y = gy; goose.z = 0.12; goose.vx = Pv; goose.spin = gState === 'on' ? clamp(-Pv * 0.12, -0.5, 0.5) : 0;
        gooseHorn.position.set(gx - goose.face * guest.horn[0]! * goose.scale, gy + goose.tall * guest.horn[1]!, 0.4); gooseHorn.rotation.z = goose.face * 1.5; }
      }
      honk.update(dt, gx, gy + guest.u.tall + 0.75, 0.6, 0.1);
    });

    // ------------------------------------------------------------ pulling
    let said = -9; const speak = (key: string, o: { p?: Player; q?: Player } = {}, gap = 4.5) => { if (g.now - said < gap) return; said = g.now; void g.say(key, o).catch(() => {}); };
    // a card at the top that leaves again by itself, so that it never sits on the captains for long
    let shown = 0; const flash = (text: string, secs: number) => { const k = ++shown; g.hud.prompt(text, undefined, true); g.later(secs, () => { if (k === shown) g.hud.prompt(null); }); };
    const name = (T: Team) => T.cap.p?.name ?? 'Sir Reginald';
    const shout = (T: Team) => { T.cap.heave = 1; T.cap.u.punch(0.3); T.shout.pop(); };
    const why = (h: Hand, t: number): Why => {
      if (honks.some(b => t > b + 60 && t < b + 850)) return 'goose';
      const o = teams[h.side ? 0 : 1]!; if (o.beats.some(b => t > b + 40 && t < b + 700)) return 'wrong';
      return 'early';
    };
    const fall = (h: Hand, y: Why, t = g.ms) => {
      if (h.slip > 0 || h.state !== 'rope') return; if (y === 'twice') h.silly++; h.slip = h.slipFor = ((1.05 + Math.min(2.4, Math.max(0, h.silly - 1) * 0.8)) * NAP) / h.ease; h.fell = t; h.heave = 0; // hammering the button only gets you a longer lie down
      h.u.punch(-0.35); g.play(rng.chance(0.5) ? 'slide' : 'squeak', { vol: 0.5, pan: h.u.x / 12 }); g.play('thud', { vol: 0.45, delay: 0.14, pan: h.u.x / 12 });
      w.bits.burst('puff', h.u.x, 0.2, h.hz + 0.3, 5, { speed: 2, colours: DUST }); w.bits.burst('star', h.u.x, 1.1, h.hz + 0.4, 4, { speed: 2.4, colours: ['#ffc61a', '#fff'] });
      const p = h.p; if (!p) return; stat.get(p)![y]++; if (g.extra(p)) return; // nobody in the room cheers for a house contestant, so nobody hears about them either
      if (y === 'goose') stat.get(p)!.by = guest.id; g.moment(p, y === 'goose' ? 3 : y === 'wrong' ? 2 : 1); const T = teams[h.side]!;
      w.tag(h.u, y === 'goose' && g.players.length <= 12 ? `${p.name} obeyed the ${guest.id}` : p.name, { c: p.c, secs: g.players.length <= 12 ? Infinity : 1.3, size: g.players.length > 16 ? 0.85 : 1 });
      if (y === 'goose' && g.players.length <= 12) g.later(1.3, () => w.tag(h.u, p.name, { c: p.c }));
      // in a crowd one total says it better than ten labels
      else if (y === 'goose' && !fooled++) g.later(0.8, () => { if (fooled > 2) flash(`${fooled} people obeyed the ${guest.id}`, 2); fooled = 0; });
      g.fx(p, { m: y === 'goose' ? `THAT WAS A ${guest.id.toUpperCase()}!` : y === 'wrong' ? 'WRONG CAPTAIN!' : y === 'twice' ? 'ONE pull!' : y === 'late' ? 'Too late!' : 'Too soon!', sub: y === 'twice' ? 'One per shout' : `Listen to ${name(T)}`, v: [90, 40, 40], s: 'hurt', ms: 950 });
      if (y === 'goose') speak('tug.goosed', { p }, 3.5); else if (y === 'wrong') speak('tug.wrong', { p }, 6); else speak('tug.fall', { p }, 7);
    };
    /** who counts: robots, and people who are here and have not put the phone down */
    const awake = (h: Hand) => !h.p || !!h.p.bot || (h.p.on && !h.p.asleep && (h.last === -1e9 ? teams[h.side]!.at < 2 : g.now - h.last < 6.5));
    const pullers = (T: Team) => T.hands.filter(h => !h.cap && awake(h));
    /** a gap in time as it feels to whoever left it */
    const feel = (h: Hand, ms: number) => ms / (SLACK * h.ease);
    /** the best quarter of a second this team managed on beat k, and how much of the team was in it */
    const together = (T: Team, k: number): { f: number; c: number } => {
      const taps = T.taps[k]!, crew = pullers(T), b = T.beats[k]!; if (!taps.size) return { f: 0, c: b + 280 };
      const near = (d: number, a: number, z: number) => clamp(1 - (Math.abs(d) - a) / z), tot = crew.reduce((s, h) => s + h.heft, 0) || 1; let best = 0, c = b + 280;
      for (const t0 of taps.values()) { const q = t0 + 125 * SLACK; let s = 0; for (const [h, t] of taps) s += h.heft * near(feel(h, t - q), 126, 190); if (s > best + 1e-6) { best = s; c = q; } }
      let f = Math.min(1, best / tot); if (crew.length <= 1) f = Math.max(...[...taps].map(([h, t]) => near(feel(h, t - b - 270), 60, 280)));
      return { f: Math.min(1, f * 0.88 + (T.capHit[k] ? 0.12 : 0)), c };
    };
    const last2 = (T: Team, k: number) => k >= T.beats.length - 2;
    const apply = (T: Team, k: number) => {
      const { f } = T.house ? { f: clamp(T.given[k]! - clamp(goal / D, -1, 1) * 0.2, 0.1, 0.97) } : together(T, k), pow = f ** 1.35, d = T.house ? pow : pow - T.given[k]!; if (d <= 0.001) return; if (!T.house) T.given[k] = pow;
      // heels dig in: the nearer the mud, the harder the last step, until the final heaves
      const ahead = clamp((T.dir * goal) / D), dig = ahead > 0 && k < T.beats.length - 3 ? 1 - ahead * 0.85 : 1;
      goal += T.dir * K * d * dig * (1 + k * 0.05) * (last2(T, k) ? 1.45 : 1); if (k < T.beats.length - 3) goal = clamp(goal, -D * 0.93, D * 0.93); Pv += T.dir * d * 5;
      if (T.fired[k]) return; T.fired[k] = true;
      for (const h of T.hands) if (!h.cap && (T.house ? rng.chance(0.5 + f / 2) : T.taps[k]!.has(h))) { h.heave = 1; h.u.punch(0.24); }
      g.play('stamp', { vol: 0.35 + pow * 0.6, pan: T.dir * 0.5 }); g.play('creak', { vol: 0.25 + pow * 0.35, rate: 0.7, pan: T.dir * 0.4 }); w.shake(0.06 + pow * 0.2);
      if (f > 0.85) { T.huzzah.pop(); g.play('cheer', { vol: 0.35, pan: T.dir * 0.5 }); w.bits.burst('star', T.cap.u.x, T.cap.u.y + 2 * SC, -2.4, 8, { colours: [T.c, '#fff', '#ffc61a'], speed: 5 }); }
    };
    const settle = (T: Team, k: number) => {
      const { f, c } = together(T, k), n = pullers(T).length, off = (h: Hand, t: number) => Math.abs(feel(h, t - c)), near = [...T.taps[k]!].filter(q => off(...q) < 210).map(q => q[1]), mid = near.reduce((a, b) => a + b, 0) / Math.max(1, near.length); if (T.cap.p) stat.get(T.cap.p)!.led.push(f); let inn = 0;
      for (const h of T.hands) { if (h.cap || !h.p) continue; const s = stat.get(h.p)!, t = T.taps[k]!.get(h); s.chance++; if (n > 1) { s.offs++; s.off += near.length > 1 && t !== undefined ? Math.min(400, Math.abs(t - mid)) : 400; } if (t !== undefined && off(h, t) < 210) { s.hit++; inn++; s.err += Math.abs(t - c); } else s.err += 300; }
      for (const [h, t] of T.taps[k]!) if (off(h, t) > 340 && g.ms - t < 1900) { const y = why(h, t); fall(h, y === 'early' && t > c ? 'late' : y); }
      for (const h of T.hands) if (h.p && !h.cap && T.taps[k]!.has(h) && off(h, T.taps[k]!.get(h)!) < 210) g.up(h.p, { note: n === 1 ? 'Yes! Lovely pull' : inn > 1 ? `Yes! ${inn} of ${n} pulled together` : 'Good pull! All alone, though' });
      if (T.cap.p) g.up(T.cap.p, { note: inn === 0 ? 'Nobody pulled. LOUDER!' : inn >= n ? 'ALL of them! Again!' : `${inn} of ${n} pulled together` });
    };
    const tap = (p: Player, t: number) => {
      const h = byP.get(p); if (!h) return; const T = teams[h.side]!;
      if (phase !== 'pull') { if (h.heave < 0.4) { h.heave = 0.8; if (!p.bot && !h.cap && phase === 'ready') w.tag(h.u, p.name, { c: p.c, secs: g.players.length <= 12 ? Infinity : 1.4 }); h.u.punch(h.state === 'heap' ? 0.3 : 0.2); if (h.state === 'heap') { w.bits.burst('drop', h.u.x, 0.8, h.u.z + 0.3, 3, { colours: MUDDY, speed: 2.4, up: 4 }); g.play('squeak', { vol: 0.15 }); } } return; }
      h.last = g.now; if (h.slip > 0 && t >= h.fell) return;
      if (h.cap) { shout(T); T.missed = 0; const k = T.beats.findIndex(b => Math.abs(t - b) < CAP * h.ease); if (k >= 0) { T.capHit[k] = true; if (T.fired[k]) apply(T, k); } return; }
      const k = T.beats.findIndex((b, i) => t >= b - EARLY * h.ease && t <= Math.min(b + LATE * h.ease, (T.beats[i + 1] ?? 1e15) - EARLY));
      if (k < 0) { fall(h, why(h, t), t); return; }
      const was = T.taps[k]!.get(h); if (was !== undefined) { if (t - was > 240) { if (!T.fired[k]) T.taps[k]!.delete(h); fall(h, 'twice', t); } return; }
      T.taps[k]!.set(h, t); h.heave = Math.max(h.heave, 0.45); if (T.fired[k]) { h.heave = 1; if (!T.house) apply(T, k); }
    };
    g.onInput = (p, i) => { if (typeof i.n === 'number' && i.n > 0) tap(p, typeof i.t === 'number' ? i.t : g.ms); };

    // robots hear their captain about as well as uncles do
    const plans = new Map<Player, number[]>();
    const plan = () => {
      plans.clear();
      for (const T of teams) for (const h of T.hands) if (h.p?.bot) {
        const b = h.p.bot, sloppy = 1 - b.skill, l: number[] = [];
        if (h.cap) for (const q of T.beats) l.push(q + rng.bell() * 90);
        else {
          for (const q of T.beats) if (rng.chance(0.97 - sloppy * 0.16)) { const t = q + 270 + rng.bell() * (90 + sloppy * 230); l.push(t); if (rng.chance(sloppy * 0.1)) l.push(t + rng.range(260, 420)); }
          for (const q of teams[h.side ? 0 : 1]!.beats) if (rng.chance(sloppy * 0.13)) l.push(q + 300 + rng.bell() * 120);
          for (const q of honks) if (rng.chance(0.08 + sloppy * 0.42)) l.push(q + 320 + rng.bell() * 130);
        }
        plans.set(h.p, l.sort((x, y) => x - y));
      }
    };
    g.botPlay = (p, _dt, send) => {
      if (phase !== 'pull') { if (rng.chance(0.03)) send({ n: 1, t: g.ms }); return true; }
      const l = plans.get(p); while (l?.length && l[0]! <= g.ms) { l.shift(); send({ n: 1, t: g.ms }); } return true;
    };

    // ------------------------------------------------------------ rhythms
    const rhythm = (kind: number, start: number): number[] => {
      const gaps = kind === 0 ? [1.62, 1.54, 1.46, 1.38, 1.3, 1.24].map(x => x + rng.range(-0.07, 0.07)) : kind === 1 ? rng.shuffle([[1.85, 1.1], [1.15, 1.7], [1.1, 1.15]]).flat().concat(1.3) : rng.pick([[1.4, 1.05, 1.5, 1.05, 1.05, 1.35, 1.05], [1.1, 1.1, 1.45, 1.05, 1.4, 1.05, 1.05], [1.5, 1.4, 1.05, 1.05, 1.3, 1.05, 1.05]]).map(x => x + rng.range(0, 0.08));
      const out = [start]; for (const x of gaps.slice(0, g.span(kind ? 4 : 3, 9, 9))) out.push(out[out.length - 1]! + x * PACE * 1000); return out;
    };
    const wide = (secs: number) => { w.look(stand(), secs); };
    const captain = (T: Team) => {
      if (T.house) return T.hands[0]!;
      const here = T.hands.filter(h => h.p!.bot || (h.p!.on && !h.p!.asleep)), real = here.filter(h => !h.p!.bot), staff = here.filter(h => h.p!.bot), pool = g.people.length < 2 && staff.length ? staff : real.length ? real : here.length ? here : T.hands; // pulling is the fun half, so a lone player always pulls
      const fresh = pool.filter(h => !T.led.has(h.p!)), who = g.leastSeen((fresh.length ? fresh : g.length > 0 && pool.length > 1 ? pool.filter(h => h !== T.cap) : pool).map(h => h.p!)); T.led.add(who); return byP.get(who)!;
    };

    // ------------------------------------------------------------ the match: best of three, or of five. In a quick one the second pull decides, and the first is worth a head start
    if (ED === 'whisper') g.sound.music('sneaky', 0.4);
    for (const T of teams) { seat(T); for (const h of T.hands) { h.state = 'rope'; h.u.place(h.hx + T.dir * 1.2, 0, h.hz); h.u.face = -T.dir; } }
    const crowd = g.players.length > 12, place = (T: Team, h: Hand) => `${ROWS[T.side]! > 1 ? ['Front row', ROWS[T.side]! > 2 ? 'Middle row' : 'Back row', 'Back row'][h.row]! : 'You are'}, ${h.col ? ['', 'second', 'third', 'fourth', 'fifth', 'sixth', 'seventh', 'eighth'][h.col] ?? 'miles' : 'nearest'} ${h.col ? 'from' : 'to'} the ${cliff ? 'edge' : 'mud'}. Tap to hop!`;
    let champs = A, pull = 0;
    for (; pull < pulls; pull++) {
      // the same climb from a gentle first pull to a wild last one, however many there are
      const last = pull === pulls - 1, heat = (pull * 2) / (pulls - 1), kind = Math.round(heat), ahead = pull > 0 && pulls < 3;
      phase = 'ready'; goal = ahead ? champs.dir * D * 0.18 : 0; slideTo = 0; droop = 0; Y.line.fresh(pull); if (pull) { gState = 'away'; for (const v of visitors) v.u.visible = false; gooseHorn.visible = false; guest = visitors[(pull - 1) % visitors.length]!; }
      for (const T of teams) { T.cap = captain(T); seat(T); T.at = 0; T.missed = 0; T.auto = 0; T.beats = []; for (const h of T.hands) go(h, 0.75 + h.seed * 0.3); }
      for (const T of teams) for (const h of T.hands) if (h.p) {
        if (h.cap) g.pad(h.p, { k: 'custom', kind: 'tug', beats: [], tone: T.c, team: T.name, quiet: ED === 'whisper', near: CAP * h.ease });
        else g.pad(h.p, { k: 'btn', mode: 'tap', label: 'PULL!', sub: `when ${name(T)} shouts`, tone: T.c, note: crowd ? place(T, h) : house ? 'Only listen to your captain' : `You are a ${T.name.replace(/s$/, '')}` });
      }
      if (!crowd) w.tagAll(house ? sideOf[0]! : g.players, 12);
      g.hud.prompt(pull === 0 ? 'Listen to your captain!' : last ? 'The deciding pull!' : 'New captains!', ahead ? `${champs.house ? 'The Judges' : champs.name} start a step ahead` : house && !pull ? `${['', 'One', 'Two', 'Three', 'Four'][A.hands.length]} of you. ${['', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine'][B.hands.length] ?? 'Lots'} of them.` : `${name(A)} against ${name(B)}`, true);
      await g.wait(pull ? 0.9 : 0.7);
      for (const T of teams) if (T.cap.p) { g.spot(T.cap.p, `Captain ${T.cap.p.name}`, 3); } else w.tag(T.cap.u, 'Captain Reginald', { c: T.c, secs: 3, size: 1.15 });
      if (last) speak(g.length ? 'tug.final' : 'tug.last', {}, 0); else speak('tug.captain', { p: A.cap.p ?? undefined, q: B.cap.p ?? undefined }, 0);
      // a good look at each of tonight's tyrants
      for (const T of teams) {
        const x = BOXX[T.side]!, roll = crowd && !pull; w.look({ x: x * 0.85, y: BOX + 2.6, z: roll ? 14.5 : 11 * Math.max(1, SC), lx: x, ly: roll ? BOX * 0.72 + 0.55 : BOX + 0.85 * SC, lz: roll ? -0.8 : -2.7 }, 0.5);
        // in a crowd the names come up one row at a time, so that they can be read
        if (roll) { await g.wait(0.35); const n = ROWS[T.side]!; for (let q = 0; q < n; q++) { for (const h of T.hands) if (!h.cap && h.p && h.row === q) { w.tag(h.u, h.p.name, { c: h.p.c, secs: 0.85, size: 0.95 }); h.heave = 0.8; h.u.punch(0.25); } g.sound.ladder(q + T.side * n, 0.35); await g.wait(0.8); } }
        else await g.wait(pull ? (kind < 2 ? 0.7 : g.span(0.4, 0.5, 0.5)) : g.span(0.55, 1.05, 1.05));
        shout(T); g.play(ED === 'whisper' ? 'squeak' : 'horn', { vol: 0.35, rate: T.side ? 0.9 : 1.15, pan: T.dir * 0.5 }); await g.wait(0.35);
      }
      wide(0.7); if (g.players.length <= 12) for (const T of teams) if (T.cap.p) w.tag(T.cap.u, `Captain ${T.cap.p.name}`, { c: T.cap.p.c });
      await g.wait(0.45); g.hud.prompt(null); g.play('whistle'); void g.hud.big(last ? 'For everything!' : strain[pull]!, { secs: 0.9, c: '#ffd34d' }).catch(() => {});

      if (cliff) w.shake(0.1);
      const might = (pull === 0 ? 0.6 : A.wins > B.wins && !ahead ? 0.86 : 0.7) + (A.hands.length > 3 ? 0.07 : 0) + g.tough(-0.17, 0, 0.1), t0 = g.ms + 1700, flip = rng.chance(0.5) ? 0 : 1; K = (1.18 + heat * 0.1) * g.span(1.2, 1, 1);
      for (const T of teams) { T.beats = rhythm(kind, t0 + (T.side === flip ? 0 : 720 * PACE)); T.taps = T.beats.map(() => new Map()); T.given = T.beats.map(() => (T.house ? clamp(might + rng.bell() * 0.28, 0.1, 0.97) : 0)); T.fired = T.beats.map(() => false); T.capHit = T.beats.map(() => false); for (const h of T.hands) { h.last = -1e9; h.silly = 0; } }
      // the goose shouts when it hurts most: while at least one team should be keeping still
      honks = []; honkAt = 0;
      if (pull > 0) { const from = kind === 1 ? t0 + 3600 : t0 + 1500, end = A.beats[A.beats.length - 1]!; let at = from; while (at < end) { let best = at, bv = -1; for (let i = 0; i < 9; i++) { const c = at + i * 90, v = Math.min(...teams.flatMap(T => T.beats.map(b => Math.abs(c + 320 - (b + 250))))) + rng.next() * 60; if (v > bv) { bv = v; best = c; } } honks.push(best); at = best + rng.range(1900, 3100) * g.tough(1.7, 1, 0.65); } }
      plan(); for (const T of teams) if (T.cap.p) g.up(T.cap.p, { beats: T.beats, note: ED === 'whisper' ? 'Mouth it. No noise. Hit the drum when it goes BANG' : 'Shout PULL! and hit the drum when it goes BANG' });
      await g.wait(0.5); phase = 'pull'; if (pull) g.sound.hurry(1 + heat * 0.08);
      const final = Math.max(...teams.map(T => T.beats[T.beats.length - 1]!)), end = final + LATE + 400; let warned = false, over = 0;
      await g.loop(() => {
        const now = g.ms;
        for (const T of teams) {
          // a captain who is a robot, or has lost the phone, still shouts on the TV
          const c = T.cap.p, auto = !c || !!c.bot || !c.on || T.missed >= 2;
          while (T.auto < T.beats.length && now >= T.beats[T.auto]! + (c && !c.bot && c.on ? Math.max(330, CAP + 70) : 0)) { const k = T.auto++; if (!T.capHit[k]) { T.missed++; if (auto && !(c && c.bot)) { shout(T); g.play('drum', { vol: 0.5, pan: T.dir * 0.6 }); } } }
          if (T.house) { while (T.at < T.beats.length && now >= T.beats[T.at]! + 260) { apply(T, T.at); if (rng.chance(0.18)) { const q = T.hands.filter(h => !h.cap); fall(rng.pick(q), 'early'); } T.at++; } continue; }
          for (let k = T.at; k < T.beats.length; k++) { if (T.fired[k] || !T.taps[k]!.size) continue; const waiting = pullers(T).some(h => h.slip <= 0 && !T.taps[k]!.has(h)); if (!waiting && now > T.beats[k]! + 150 || now > T.beats[k]! + 640) apply(T, k); }
          while (T.at < T.beats.length && now >= T.beats[T.at]! + LATE + 350) { settle(T, T.at); T.at++; }
        }
        if (pull && gState === 'away' && honks.length && now > honks[0]! - 2100) { gState = 'in'; guest.u.visible = gooseHorn.visible = true; gx = rng.chance(0.5) ? -9 : 9; gy = 11; guest.u.face = gx < 0 ? -1 : 1; guest.u.place(gx, gy, 0.1); tick(g, guest.id); g.play('gasp', { vol: 0.5 }); said = -9; speak(`tug.${guest.id}`); }
        while (honkAt < honks.length && now >= honks[honkAt]!) { honkAt++; guest.u.face = rng.chance(0.5) ? 1 : -1; guest.u.punch(0.5); honk.pop(); g.play('horn', { rate: guest.rate, vol: 0.8 }); }
        if (!warned && now > final - 3150 * PACE) { warned = true; flash('Last heaves! Double strength!', 1.7); g.play('bell'); g.sound.hurry(1.18 + heat * 0.05); }
        Y.line.taut(clamp(Math.abs(P) / D - 0.2) * 0.7); const lead = P * 0.3; w.chase({ x: lead, lx: lead, z: far() * (0.96 - Math.min(0.1, Math.abs(P) * 0.045)) }, 2.4);
        if (Math.abs(goal) < D) over = 0; else over ||= now;
        return (over > 0 && now >= over + post) || now > end;
      });

      // ------------------------------------------------------------ somebody goes in
      const nobody = teams.every(T => T.house || T.hands.every(h => h.last === -1e9 || h.cap)), hf = (T: Team) => T.hands.reduce((s, h) => s + h.heft, 0) / T.hands.length + rng.next() * 0.02;
      const win = Math.abs(goal) > 0.12 ? (goal > 0 ? B : A) : hf(A) >= hf(B) ? A : B, lose = win === A ? B : A, decider = last || win.wins === need - 1;
      phase = 'ready'; honks = []; shown++; g.hud.prompt(null); g.sound.hurry(1); champs = win; win.wins = decider ? need : win.wins + 1;
      if (nobody) speak('tug.nobody', {}, 0);
      // the brink. Heels in the mud, nobody breathes, and then something very small lands on the rope
      const rope = lose.hands.filter(h => !h.cap), line = (rope.length ? rope : [...lose.hands]).sort((a, b) => Math.abs(a.u.x) - Math.abs(b.u.x)), front = line[0]!;
      if (gState !== 'away') gState = 'off'; // the visitor leaves, so that the very small thing has the rope to itself
      phase = 'brink'; goal = win.dir * Math.max(0.9 * SC, Math.min(D, Math.abs(P))); for (const h of all) { h.slip = 0; if (!h.cap) h.heave = 0.9; }
      g.rest(decider ? 'Nobody breathe.' : 'Hold on...'); g.sound.dip(0.02, 0.15); g.play('stretch', { vol: 0.8, rate: 0.7 }); g.play('gasp', { delay: 0.1 });
      const edge = front.hx + goal; w.look({ x: edge * 0.7, y: 2.1 + SC, z: 6.2 + 3.4 * SC, lx: edge * 0.72 + lose.dir * 0.4, ly: 1.15 * SC, lz: 0 }, decider ? 0.7 : 0.4);
      const straw = straws[pull % straws.length]!, fly = decider ? 1.5 : 0.65, sx = P * 0.45; straw.mesh.visible = true; if (decider) tick(g, 'straw' + Y.straws.indexOf(straw));
      await g.loop((dt, t) => { const k = clamp((t - 0.15) / fly), e = k * (2 - k); Y.line.taut(0.6 + k * 0.4); for (const h of lose.hands) if (!h.cap) h.heave = Math.max(h.heave, 0.5 + Math.sin(g.now * 13 + h.seed * 9) * 0.25); if (Math.random() < dt * 5) g.play('creak', { vol: 0.25, rate: 0.6 }); straw.mesh.position.set(sx + (P - sx) + Math.sin(e * 9) * 1.1 * (1 - e), lerp(4.4 * SC, ropeY + Y.line.perch, e), 0.5); straw.mesh.rotation.z = Math.sin(e * 9 + 1) * 0.5 * (1 - e); return k >= 1; });
      // silence
      Y.line.taut(1); g.play('ding', { vol: 0.35, rate: 1.7 }); await g.wait(decider ? 0.55 : 0.25);
      straw.mesh.visible = false; goal = win.dir * (D + 0.5); phase = 'ready'; g.sound.dip(1, 0.3); g.play('crack'); g.play('bang', { vol: 0.5 }); if (ED === 'trousers') { g.play('paper', { rate: 0.6 }); g.play('gasp', { delay: 0.2 }); w.bits.burst('paper', P, 1.6 * SC, 0.6, 22, { speed: 5, up: 5 }); } Y.line.snap(win.dir, F); w.punch(1.2);
      g.pads(p => { const T = teams[byP.get(p)!.side]!; return T === win ? { k: 'btn', mode: 'tap', label: 'CHEER!', sub: 'They are in the mud', tone: T.c, note: '' } : { k: 'btn', mode: 'tap', label: 'MUD BATH!', sub: 'Tap to wriggle', tone: '#6d4225', note: '' }; });
      const m = line.length, layers = m > 9 ? 3 : m > 4 ? 2 : 1, per = Math.ceil(m / layers), step = Math.min(0.13, 1.1 / m);
      droop = 1; slideTo = win.dir * 3.2; g.play('whoosh'); g.play('slide', { delay: 0.1 });
      const span = Math.min(W * 2 + 0.6, per * 1.15 * SC);
      line.forEach((h, i) => { const L = Math.floor(i / per), q = per > 1 ? (i % per) / (per - 1) : 0.5; h.state = 'drag'; h.t = 0; h.wait = i * step; h.fx = h.u.x - lose.dir * i * step * 1.2; h.fy = Math.max(-0.1, h.u.y); h.fz = h.u.z; h.tx = -lose.dir * (0.5 - q) * span * (1 - L * 0.16) + rng.range(-0.2, 0.2); h.tz = L ? rng.range(-0.2, 0.7) : (i % 2 ? -0.55 : 0.85) + rng.range(-0.15, 0.15); h.ty = F - low(h) + 0.02 + L * 0.66 * SC; });
      // the winners fall over too, because the rope has stopped arguing
      for (const h of win.hands) if (!h.cap) { h.slip = h.slipFor = 0.55 + h.seed * 0.35; }
      const near = Math.max(12.5, far() * 0.58); w.look({ x: lose.dir * 1.2, y: F + 3.6, z: near, lx: lose.dir * 0.4, ly: F + 1.5, lz: 0 }, cliff ? 1.15 : 0.6);
      await g.wait(0.6 + m * step + 0.2 + (cliff ? 0.6 : 0)); phase = 'after'; for (const h of line) h.u.mood = 'dizzy';
      g.play('cheer'); if (!nobody && pull < 4) speak('tug.mud', {}, 0);
      // the captain is still up there, alone, with a megaphone. For now.
      await g.wait(decider ? 1.15 : 0.5); const c = lose.cap;
      w.look(cliff ? { x: c.u.x * 0.7, y: BOX + 2.4, z: near * 0.95, lx: c.u.x * 0.85, ly: BOX + 0.8, lz: -1.5 } : { x: c.u.x * 0.45, y: 4, z: far() * 0.62, lx: c.u.x * 0.5, ly: 2.2, lz: -0.6 }, 0.45);
      if (decider) { g.sound.dip(0.1, 0.1); g.play('creak', { rate: 0.6 }); }
      const box = Y.crates[lose.side]!; g.during((_, t) => { box.rotation.z = Math.sin(t * 38) * 0.07 * Math.max(0, 1 - t / 0.75); return t > 0.75; }); await g.wait(0.55);
      c.state = 'tumble'; c.t = 0; c.wait = 0; c.fx = c.u.x; c.fy = c.u.y; c.fz = c.u.z; c.tx = lose.dir * 0.3; c.tz = 0.5; c.ty = F - low(c) + layers * 0.66 * SC + 0.05; c.slip = 0; g.play('boing'); if (c.p) g.moment(c.p, 1);
      // the landing is the picture: the heap in the middle, above the captions
      if (!cliff) w.look({ x: lose.dir * 1.2, y: 4.4, z: near * 1.06, lx: lose.dir * 0.3, ly: 2, lz: 0 }, 0.6);
      if (decider) { g.later(0.22, () => { w.slow = 0.4; }); g.later(0.85, () => { w.slow = 1; }); }
      await g.loop(() => { if (cliff && c.t > 0.25) w.chase({ x: c.u.x * 0.5, y: Math.max(F + 3.6, c.u.y + 2), z: near, lx: c.u.x * 0.6, ly: Math.max(F + 1.6, c.u.y), lz: 0 }, 9); return c.state === 'heap'; }); w.slow = 1; g.sound.dip(1, 0.4);
      if (cliff) { w.look({ x: lose.dir * 1.2, y: F + 3.6, z: near, lx: 0, ly: F + 1.8, lz: 0 }, 0.3); w.bits.burst('star', c.tx, F + 2.5, 1.5, 18, { colours: [win.c, '#fff', '#ffc61a'], speed: 9, floor: F + 0.02 }); w.shake(decider ? 0.6 : 0.3); w.hitstop(decider ? 0.12 : 0.06); } else g.hit({ x: c.tx, y: 0.6, z: 0.6 }, decider ? 3 : 2, win.c); for (const h of line) { h.heave = 1; h.u.punch(-0.3); }
      Y.board(win.side, win.wins); g.play(decider ? 'win' : 'ding', { delay: 0.2 }); g.play('laugh', { delay: 0.3, vol: 0.7 });
      if (decider) speak('tug.dive', { p: c.p ?? undefined }, 0);
      g.hud.toast(`${win.name} win${decider ? ' the lot' : ' pull ' + ['one', 'two', 'three', 'four'][pull]}!`.replace('Judges win', 'The Judges win'), win.c, 2.2);
      await g.wait(decider ? 1.1 : 1.1); if (decider) break;
    }

    // ------------------------------------------------------------ prizes
    const losers = champs === A ? B : A, rate = (p: Player) => { const s = stat.get(p)!; return (s.hit + 1) / (s.chance + 2); }, lead = (p: Player) => { const l = stat.get(p)!.led; return l.length ? l.reduce((a, b) => a + b, 0) / l.length : 0; };
    const oops = (p: Player) => { const s = stat.get(p)!; return s.goose * 2.2 + s.wrong * 1.5 + s.twice + s.early + s.late * 0.8; }, marks = (p: Player) => { const s = stat.get(p)!; return s.hit + s.led.reduce((a, b) => a + b, 0) - oops(p) * 0.4 - s.err / Math.max(1, s.chance) / 1000 + p.body.heft / 1e4; };
    const top = (T: Team) => T.hands.map(h => h.p!).sort((a, b) => Math.max(rate(b), lead(b) * 0.97) - Math.max(rate(a), lead(a) * 0.97) || marks(b) - marks(a));
    // one team of relatives has to have an order among themselves, or nobody could be the worst
    const order = house ? [...g.rank(marks, sideOf[0]!), ...(sideOf[1]!.length ? [sideOf[1]!] : [])] : [top(champs), top(losers)], star = order[0]![0]!, ss = stat.get(star)!, asCap = lead(star) * 0.97 >= rate(star) && lead(star) > 0.3;
    const pool = (house ? order.slice(1).flat().filter(p => !sideOf[1]!.includes(p)) : order[1]!).filter(p => !order[0]!.includes(p)), clown = pool.length ? [...pool].sort((a, b) => oops(b) - oops(a) || marks(a) - marks(b))[0]! : null, cs = clown && stat.get(clown)!;
    const times = (n: number) => (n === 1 ? 'Once was enough' : n === 2 ? 'Twice' : `${n} times`);
    const falls = cs ? cs.goose + cs.wrong + cs.twice + cs.early + cs.late : 0;
    const sad = !cs ? '' : cs.goose ? `Took orders from a ${cs.by || 'goose'}. ${times(cs.goose)}.` : cs.wrong > 1 ? `Obeyed the wrong captain. ${times(cs.wrong)}.` : falls ? `Fell over ${falls === 1 ? 'once' : times(falls).toLowerCase()} on perfectly dry land` : cs.hit === 0 && lead(clown!) < 0.2 ? 'Held the rope. Never pulled it.' : 'Pulled perfectly, straight into the mud';
    // the best of them goes up in the air three times, because that is what teams are for
    const vt = champs.hands.find(h => h.p === star) ?? champs.cap, mates = champs.hands.filter(h => h !== vt && !h.cap), cx = mates.length ? mates.reduce((a, h) => a + h.hx, 0) / mates.length : vt.u.x; phase = 'after'; droop = 1; goal = 0; for (const h of champs.hands) if (h.state === 'rope') h.slip = 0;
    if ((gState as string) === 'on') gState = 'off'; vt.state = 'toss'; vt.t = 0; vt.wait = -1; vt.fx = vt.u.x; vt.fy = vt.u.y; vt.fz = vt.u.z; vt.tx = cx; vt.tz = 2.1;
    w.look({ x: cx * 0.7, y: 3.2, z: Math.max(13, 8.5 + mates.length * 0.55), lx: cx, ly: 2.05 * SC, lz: 0 }, 0.6); w.bits.confetti(cx, 9, 1, 14); g.play('fanfare'); g.play('cheer');
    if (vt.p) g.spot(vt.p, vt.p.name, 3); g.later(0.45, () => g.play('clap')); await g.wait(1.5); w.bits.confetti(cx, 9, 2, 10); g.play('cheer', { vol: 0.7 }); await g.wait(1.3);
    const of = new Map<Player, number>(); for (const p of g.cast) { const s = stat.get(p)!; if (s.offs >= g.span(4, 6, 8) && s.off / s.offs < 330) of.set(p, Math.round(s.off / s.offs) / 1000); }
    if (ED === 'trousers') Y.line.fresh(Math.min(pull, pulls - 1)); // the replay shows people pulling, so they need something to pull
    g.finish({ order, team: !house && order[0]!.length > 1 ? `The ${champs.name}` : undefined, best: asCap ? `${ED === 'whisper' ? 'Never made a sound' : 'Shouted'}, and relatives actually obeyed` : ss.hit ? `In time with the team ${ss.hit} times out of ${ss.chance}` : 'Leaned on a rope, magnificently', worst: clown ? { p: clown, why: sad } : undefined, marks: of.size ? { of, less: true, say: n => `${n.toFixed(3)} seconds out` } : undefined });
  },
};
/** how far back the camera has to stand to see both ends of the rope */
const far = () => (X + 0.75) / 0.476;
/** the shot for pulling: the whole rope, feet in the lower third */
const stand = () => { const d = far(), ly = 1.3 + d * 0.098; return { x: 0, y: ly + d * TILT, z: d * 0.96, lx: 0, ly, lz: 0, fov: 30 }; };
export default tug;
