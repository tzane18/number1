import * as THREE from 'three';
import { CLOUD, DOT, REGINALD, TREE } from '../../content/cast';
import { clamp, damp, lerp, smooth } from '../../shared/rng';
import type { Game, Round } from '../game';
import type { Player } from '../players';
import { h } from '../ui/hud';
import { bunting, cutShape, disc, hill, paint, slab, TINT } from '../world/kit';
import type { Puppet } from '../world/puppet';
import { armchair, balloons, bath, billows, boat, buildBrolly, buildCart, buildChute, buildPlane, buildWhale, COW, GOOSE, house, island, lamps, noRay, piano, quilt, sheet, waves } from './_chute_set';

/**
 * Geronimo! Everybody falls off the same cardboard aeroplane at the same instant, at the same speed.
 * One tap opens the parachute. The height is worked out from the time stamp of the tap, so slow Wi-Fi never kills anybody.
 * Three jumps (two in a hurry, five on a long evening), three places in a new order every time, each at its own spot in the world so that a replay always finds the right scenery.
 * Then the three bravest stand very still while the aeroplane nobody was flying comes down on top of them.
 */
const TAU = 0.55; // seconds it takes to get up to speed
const GRACE = 0.42; // how long the dust hides the truth, while late taps arrive
const KINDLY = 0.52; // the same where the last metres are forgiven: those taps are made later, and must still have half a second to get here
const GAP = 1000; // distance between the three places
const FARM = 0, CLOUDY = 1, CHURCH = 2;
const SPIRE = 13, HAY = 2.7;
/** distance between the rows of a crowd on the ground, and how much higher each row behind flies while there is room */
const DZ = 4.6, LIFT = 1.15;

type Phase = 'ride' | 'fall' | 'open' | 'dive' | 'stuck' | 'land' | 'hay' | 'spire' | 'final';
/** px is the place on the aeroplane, x the place in the air, s the size: back rows spread wider and grow a little, so nobody hides behind anybody and nobody becomes an ant */
interface Lane { x: number; px: number; z: number; row: number; s: number }
interface Jumper {
  p: Player; u: Puppet; /** where the name hangs for somebody who is upside down: above the shoes, not on them */ sign: Puppet; lane: Lane; phase: Phase; y: number; vy: number; surf: number; hit: number;
  /** height of the tap above whatever is below, in metres, or null if there was no tap */ h: number | null; ok: boolean; /** what a parachute needs to open */ min: number; /** the lowest tap that is still forgiven, and how much of every metre too high is counted */ last: number; part: number;
  chute: THREE.Group; dome: THREE.Object3D; pants: THREE.Object3D; hole: THREE.Mesh; ring: THREE.Mesh | null; open: number; at: number; popAt: number; shown: boolean; /** an umbrella that has turned inside out */ flip: boolean; fold: number;
  total: number; depth: number; low: number; log: { h: number | null; pts: number; end: 'safe' | 'splat' | 'hay' | 'spire' }[]; eggAt: number; eggedAt: number; wob: number;
}
interface Egg { o: THREE.Mesh; by: Jumper; to: Jumper; t: number; x: number; y: number; z: number }
/** something else that is falling today. `ahead` is how many metres sooner it meets the ground */
interface Mate { id: string; o: THREE.Group; u: Puppet | null; seat: number; ahead: number; down: boolean }

let H: number[] = [], plane: THREE.Group, prop: THREE.Group, cart: THREE.Group, pilot: Puppet, cows: Puppet[][] = [], mates: Mate[] = [], lanes: Lane[] = [], hayLanes: Lane[] = [], churchLane: Lane, churchAt = { x: 0, z: 0 }, clouds: THREE.Mesh;
let order: number[] = [0, 1, 2], /** how fast each jump falls, and the height of the cloud floor */ V: number[] = [], deck = 46, sc = 1.5, gx = 4, wide = 16, view = 28, planeL = 20, hayW = 5, rows = 1, step = 1.6, sea = false, night = false, brolly = false;

const heightAt = (H0: number, v: number, t: number) => (t <= 0 ? H0 : H0 - v * (t - TAU * (1 - Math.exp(-t / TAU))));
const metres = (h: number) => (h < 9.95 ? h.toFixed(1) : String(Math.round(h)));
/** the weather over each of the three places */
function light(w: Game['world'], at: number) {
  const spread = wide * 0.6 + 16;
  if (night) { w.light('night', { sky: ['#131938', '#1c1838', '#10183a'][at], spread }); w.sun.intensity = 2.7; }
  else w.light(at === CLOUDY ? 'dusk' : 'day', { sky: (brolly ? ['#a9b8cc', '#d8a99a', '#9fb0c8'] : ['#bfe8f2', '#ffc09a', '#a9d3ee'])[at], spread });
}
/** The same climb in more or fewer steps: the first and the last stay what they are, so a long game never ends up faster than a short one. */
const climb = (l: readonly number[], n: number) => Array.from({ length: n }, (_, i) => { const x = (i / (n - 1)) * (l.length - 1), k = Math.min(l.length - 2, Math.floor(x)); return lerp(l[k]!, l[k + 1]!, x - k); });

const chute: Round = {
  id: 'chute', name: 'Geronimo!', how: 'Open your parachute. As late as you dare.', mood: 'nerve', thumb: 'btn', min: 2, max: 40, secs: 66, music: 'waltz', light: 'day',
  editions: [
    { id: 'night', name: 'Geronimo by Night', note: 'Only the lamps know where the ground is' },
    { id: 'sea', name: 'Geronimo at Sea', note: 'Everybody gets wet. Except the whale' },
    { id: 'brolly', name: 'Umbrella Geronimo', note: 'All the parachutes are in the wash' },
  ],
  lines: {
    'chute.title': [{ w: 'R', t: 'Skydiving. The quickest way to meet a field.' }, { w: 'D', t: 'I packed the parachutes myself. Mostly.' }, { w: 'R', t: 'The aeroplane is perfectly safe. Leaving it is not.' }, { w: 'D', t: 'Is that plane made of cereal boxes?' }],
    'chute.go': [{ w: 'R', t: 'Everybody off, please.' }, { w: 'R', t: 'This is your stop.' }, { w: 'D', t: 'Do not look down! Oh. They looked down.' }, { w: 'D', t: 'Has anybody seen the floor?' }],
    'chute.church': [{ w: 'R', t: 'Directly above the church: {p}.' }, { w: 'D', t: 'That steeple looks terribly pointy.' }, { w: 'R', t: 'Do mind the steeple, {p}.' }],
    'chute.pilot': [{ w: 'D', t: 'Reginald, who is flying the plane?' }, { w: 'D', t: 'Reginald! You are the pilot!' }, { w: 'D', t: 'Should you not be up there, Reginald?' }],
    'chute.splat': [{ w: 'R', t: '{p} has made a hole.' }, { w: 'R', t: 'That is a very accurate hole, {p}.' }, { w: 'D', t: 'The shoes survived!' }, { w: 'R', t: 'The parachute goes above you, {p}.' }, { w: 'D', t: 'Oh, look at the little legs!' }],
    'chute.many': [{ w: 'R', t: 'We shall need a new lawn.' }, { w: 'D', t: 'So many shoes, Reginald!' }, { w: 'R', t: 'We appear to have planted them.' }],
    'chute.hay': [{ w: 'R', t: 'No parachute. Hay. Full marks.' }, { w: 'D', t: 'The hay! They landed in the hay!' }, { w: 'R', t: 'Nobody is that lucky, {p}.' }],
    'chute.spire': [{ w: 'D', t: 'Somebody fetch a very long ladder.' }, { w: 'R', t: 'The new weathercock is {p}.' }, { w: 'R', t: 'It tells the time and the weather now.' }],
    'chute.sea': [{ w: 'R', t: '{p} has gone to look at the fish.' }, { w: 'D', t: 'Somebody bring a towel. Several towels.' }, { w: 'D', t: 'I did say no diving, Reginald!' }, { w: 'R', t: 'The sea has lodged a complaint.' }],
    'chute.final': [{ w: 'R', t: 'Finalists, please stand very still.' }, { w: 'D', t: 'Reginald, where did you leave the plane?' }, { w: 'D', t: 'Is it getting darker, or is it just me?' }],
    'chute.crash': [{ w: 'R', t: 'That was a rental.' }, { w: 'R', t: 'Nobody saw that.' }, { w: 'D', t: 'I found the plane, Reginald!' }],
  },

  set(g) {
    const n = g.players.length, w = g.world; sea = g.edition === 'sea'; night = g.edition === 'night'; brolly = g.edition === 'brolly';
    rows = n <= 5 ? 1 : n <= 10 ? 2 : n <= 24 ? 3 : 4; const per = Math.ceil(n / rows);
    sc = n <= 4 ? 2.25 : n <= 5 ? 2 : n <= 10 ? 1.85 : n <= 18 ? 1.65 : 1.5; gx = sc * 2.4; wide = per * gx; planeL = wide + 2; hayW = Math.max(5.4, gx * (n > 14 ? 2.1 : 1.3)); view = Math.max(wide + 10, 27); step = rows > 2 ? 1.9 : 1.6;
    // a slow fall starts lower and a fast one higher, so that everybody is in the air for about as long
    const jumps = g.span(2, 3, 5); V = climb(g.tough([11.5, 12.5, 14], [14.5, 15.5, 17.5], [18, 20.5, 24]), jumps); H = climb(g.tough([90, 100, 112], [112, 124, 138], [132, 150, 172]), jumps).map(y => y * g.span(0.77, 1, 1));
    // three places, a new order every time. On the very first visit the ground is never hidden first
    order = g.rng.shuffle([FARM, CLOUDY, CHURCH]); if (!g.edition && order[0] === CLOUDY) order.push(order.shift()!);
    if (jumps > 3) order.push(...g.rng.shuffle(order.slice(0, 2))); order.length = jumps;
    const visits = (s: number) => H.filter((_, i) => order[i] === s); deck = Math.min(g.tough(60, 46, 30), Math.min(...visits(CLOUDY)) * 0.56);
    const far = view / 1.366;
    lanes = []; for (let i = 0; i < n; i++) { const row = Math.floor(i / per), inRow = Math.min(per, n - row * per), k = i % per, side = (row % 2 ? 0.25 : -0.25) * ((per - inRow) % 2 ? -1 : 1), px = (k - (inRow - 1) / 2 + (rows > 1 ? side : 0)) * gx, q = (row * DZ) / far; lanes.push({ row, px, x: px * (1 + q), z: 2 - row * DZ, s: sc * (1 + q * 0.55) }); }
    const front = lanes.filter(l => l.row === 0), hl = g.rng.pick(front.length > 2 ? front.slice(1, -1) : front); hayLanes = front.filter(l => Math.abs(l.x - hl.x) < hayW * 0.45);
    const lastRow = lanes.filter(l => l.row === rows - 1); churchLane = g.rng.pick([...lastRow].sort((a, b) => Math.abs(a.x) - Math.abs(b.x)).slice(0, Math.min(3, Math.max(1, lastRow.length - 1))));
    // whoever misses the church ends up at its door, in the gap that was theirs anyway
    churchAt = rows > 1 ? { x: churchLane.x, z: churchLane.z + 2.9 } : { x: churchLane.x + gx * 0.55, z: churchLane.z + 3.4 };

    const tree = w.prop(TREE, 8, 0, -100, 0, { still: true }), goose = w.prop(GOOSE, 2.2, 0, -100, 0), cloud = w.prop(CLOUD, 6, 0, -100, 0, { still: true }); clouds = cloud.mesh;
    (cloud.mesh.material as THREE.MeshStandardMaterial).emissive.set(night ? '#4a5a98' : '#ffffff'); (cloud.mesh.material as THREE.MeshStandardMaterial).emissiveIntensity = night ? 0.25 : 0.4;
    const copy = (m: THREE.Mesh, x: number, y: number, z: number, s: number, shade = true) => { const c = m.clone(); c.position.set(x, y, z); c.scale.setScalar(s); c.customDepthMaterial = m.customDepthMaterial; c.castShadow = shade; w.set.add(c); return c; };
    cows = [];
    const dark = { near: '#3f5288', fields: ['#26356a', '#2c3d78', '#223060', '#33427a', '#293a70'], line: '#1b2650', water: '#4a68b0', hills: ['#25305f', '#1b2449'] };
    const wet = (near: string, a: string[]) => ({ near, fields: a, line: near, water: '#9fdbe8', hills: ['#8fd0dc', '#6db8c6'] });
    const looks = night ? [dark, { ...dark, near: '#54487c' }, { ...dark, near: '#7083b8' }] : sea ? [wet('#3fa9c9', ['#53b9d4', '#45adcb', '#62c4da', '#4bb3cf']), { ...wet('#3f93a8', ['#4f9fb2', '#5cabb8', '#468fa6', '#6ab5bd']), hills: ['#d99a8a', '#b97a78'] }, wet('#4a8fd0', ['#5a9edb', '#6babdf', '#4d92d2', '#78b6e4'])] : [
      { near: '#8fcf6f', fields: ['#a8d98a', '#c5dc7c', '#8fc873', '#e3d27c', '#b7e09a', '#d8b56c'], line: '#6da65a', water: '#7cc6e0', hills: ['#a9d9b0', '#86c98a'] },
      { near: '#c98f58', fields: ['#d9a066', '#e8b878', '#c58a5a', '#b9786a', '#e6c088', '#a98a6a'], line: '#9a6547', water: '#e9a0a0', hills: ['#d99a8a', '#b97a78'] },
      { near: '#e6f1fd', fields: ['#eaf3ff', '#dcebfa', '#cfe2f5', '#f1f4fa', '#c6dcf0'], line: '#b9cddd', water: '#a9d4ea', hills: ['#dbe9f4', '#c3d9ea'] },
    ];
    const honk = g.rng.int(0, 2), swell: { o: THREE.Mesh; x: number; k: number }[] = [];
    looks.forEach((k, s) => {
      const X = s * GAP, top = Math.max(H[0]!, ...visits(s)), q = quilt(k.fields, k.line, k.water, s + 3); w.add(q, X, -0.12, -150);
      const near = disc(1, 0.3, k.near, 48); near.scale.set(wide * 0.75 + 20, 1, 40); w.add(near, X, 0, 12); noRay(near); noRay(q);
      w.add(hill(560, 30, k.hills[0]!, s + 2, 5), X, -1, -338); w.add(hill(560, 17, k.hills[1]!, s + 7, 7), X, -1, -318);
      if (sea) {
        for (let i = 0; i <= rows + 1; i++) { const o = waves(wide + 60, ['#8fdcec', '#6fcbe0', '#58bcd6'][i % 3]!, i * 2.1 + s); o.castShadow = false; noRay(o); w.add(o, X, -0.15, 3.6 + (i ? 1 - i * DZ : 7)); swell.push({ o, x: X, k: i }); }
        for (let i = 0; i < 9; i++) { const z = -26 - i * 15, e = i % 2 ? 1 : -1, b = boat(g.rng.pick(['#d8392f', '#fffaf0', '#24305e', '#f5b52e']), g.rng.pick(['#f3a5b5', '#ffc61a', '#d8392f', '#a9dfc4'])); b.scale.setScalar(1.1); w.add(b, X + e * g.rng.range(4, wide * 0.6 - z * 0.45), 0, z); }
        const isl = island(3.4); w.add(isl, X - wide * 0.5 - 5, 0, -6);
      } else {
        // a target nobody will hit
        if (s < 2) [['#e5342b', 7], ['#fffaf0', 4.8], ['#e5342b', 2.6]].forEach(([c, r], i) => { const d = disc(r as number, 0.05, c as string, 40); d.castShadow = false; noRay(d); w.add(d, X, 0.04 + i * 0.03, -2); });
        for (let i = 0; i < 26; i++) { const a = g.rng.range(-1, 1), z = -30 - g.rng.next() ** 1.5 * 180, x = a * (wide * 0.7 + 14 - z * 0.75); copy(tree.mesh, X + x, -0.1, z, g.rng.range(0.7, 1.25)); }
        for (const e of [-1, 1]) for (let i = 0; i < 2; i++) copy(tree.mesh, X + e * (wide * 0.5 + 11 + i * 6), -0.1, -9 - i * 6, 0.9 + i * 0.2);
      }
      if (night) {
        // the village, as far as anybody can see it
        const l: [number, number, number][] = []; for (let i = 0; i < 260; i++) { const z = -22 - g.rng.next() ** 1.4 * 230, c = Math.round(g.rng.range(-4, 4)) * 0.22; l.push([X + (c + g.rng.range(-0.09, 0.09)) * (wide * 0.6 + 24 - z * 0.9), g.rng.range(0.6, 3), z]); }
        w.add(lamps(l, 0.42, '#ffd977')); const ring: [number, number, number][] = []; for (let i = 0; i < 26; i++) { const a = (i / 26) * Math.PI * 2; ring.push([X + Math.cos(a) * (wide * 0.5 + 6), 0.5, -DZ * (rows - 1) * 0.5 + Math.sin(a) * (DZ * (rows - 1) * 0.5 + 8)]); } w.add(lamps(ring, 0.34, '#ff9a4a'));
        const st: [number, number, number][] = []; for (let i = 0; i < 130; i++) st.push([X + g.rng.range(-170, 170), g.rng.range(45, 230), -300]); w.add(lamps(st, 0.11, '#ffffff')); const moon = new THREE.Mesh(new THREE.CircleGeometry(11, 40), new THREE.MeshBasicMaterial({ color: '#fff3c9' })); w.add(moon, X + g.rng.range(-60, 60), top + 34, -290);
      }
      // things to fall past
      for (let i = 0; i < 16; i++) { const e = i % 2 ? 1 : -1, y = 30 + (i / 16) * (top - 30); if (s === CLOUDY && y < deck + 14) continue; copy(clouds, X + e * g.rng.range(wide * 0.45, wide * 0.9 + 14), y, g.rng.range(-38, -20), g.rng.range(0.7, 1.7), false); }
      const herd: Puppet[] = []; for (const e of [-1, 1]) { const c = w.extra(COW, s === CLOUDY ? '#ffc61a' : '#1d1a26', 256); c.scale = 1.7; c.place(X + e * (wide * 0.5 + 5), sea ? (e < 0 ? 0.45 : -1.3) : 0, sea && e < 0 ? -5.4 : -7); c.face = -e; herd.push(c); } cows.push(herd);
    });
    if (swell.length) w.every((_, t) => { for (const s of swell) { s.o.position.x = s.x + Math.sin(t * 0.9 + s.k * 2) * 1.6; s.o.position.y = -0.15 + Math.sin(t * 1.6 + s.k) * 0.14; } });
    const vee: THREE.Mesh[] = []; for (let i = 0; i < 5; i++) vee.push(copy(goose.mesh, 0, 74 - Math.abs(i - 2) * 1.6, -9 - DZ * (rows - 1) - Math.abs(i - 2), 1.3, false)); w.every((_, t) => vee.forEach((v, i) => { v.position.x = honk * GAP + ((t * 5 + 200) % 120) - 60 - Math.abs(i - 2) * 3.4; v.position.y += Math.sin(t * 7 + i) * 0.01; }));

    // the farm: a barn, bunting, and a cart with an appointment
    if (!sea) { const b = house(9, 5, '#c8483a', '#7a4f2c'); w.add(b, -wide * 0.5 - 12, 0, -22); for (let i = 0; i < 5; i++) w.add(house(5, 3, i % 2 ? '#fff0d0' : '#f3a5b5', i % 2 ? '#d8392f' : '#6a3b73'), -60 + i * 31, 0, -56 - (i % 3) * 16);
      const y = 6, z = -13 - DZ * (rows - 1); for (const x of [-1, 1]) w.add(slab(0.22, y, 0.22, TINT.paper, { raw: true }), x * (wide * 0.5 + 6), 0, z); w.add(bunting([-wide * 0.5 - 6, y, z], [wide * 0.5 + 6, y, z], 18)); }
    cart = sea ? buildWhale(hayW * 1.15) : buildCart(hayW); w.add(cart, -90, 0, hl.z); cart.userData.to = hl.x;

    // pumpkins, under a floor of cloud
    if (!sea) { for (let i = 0; i < 26; i++) { const e = i % 2 ? 1 : -1, r = g.rng.range(0.5, 1.2), m = new THREE.Mesh(new THREE.SphereGeometry(r, 12, 8), paint('#f0862a')); m.scale.y = 0.75; m.castShadow = true; w.add(m, GAP + e * g.rng.range(wide * 0.5 + 3, wide * 0.5 + 16), r * 0.6, g.rng.range(-20, -4)); const st = slab(0.15, 0.5, 0.15, '#58a552', { raw: true }); w.add(st, m.position.x, r * 1.3, m.position.z); }
      for (let i = 0; i < 4; i++) w.add(house(6, 3.4, '#8a5a6a', '#5a3550'), GAP - 48 + i * 30, 0, -52 - (i % 2) * 20); }
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(520, 460), new THREE.MeshStandardMaterial({ map: billows(), color: night ? '#8f9bd0' : sea ? '#eaf6ff' : '#ffffff', emissive: night ? '#39457a' : '#ffd9c4', emissiveIntensity: 0.18, roughness: 1, side: THREE.DoubleSide })); floor.rotation.x = -Math.PI / 2; w.add(floor, GAP, deck, -140);
    for (let i = 0; i < 44; i++) { const z = -8 - DZ * (rows - 1) - i * 4, x = g.rng.range(-1, 1) * (wide * 0.6 + 20 - z * 0.6); copy(clouds, GAP + x, deck - 1.6, z, g.rng.range(1.3, 2.6), false); }

    // the village in the snow, with a church exactly where nobody wants one. At sea it is all that is left of the village
    { const X = 2 * GAP + churchLane.x, z = churchLane.z, t = slab(3.6, 7, 3.6, TINT.stone, { raw: true }); w.add(t, X, 0, z); const s = new THREE.Mesh(new THREE.ConeGeometry(2.9, SPIRE - 7, 4), paint('#5f7ea6')); s.rotation.y = Math.PI / 4; s.castShadow = true; w.add(s, X, 7 + (SPIRE - 7) / 2, z);
      const f = new THREE.Mesh(new THREE.CircleGeometry(1, 28), night ? new THREE.MeshBasicMaterial({ color: '#ffe9a8' }) : paint(TINT.paper)); w.add(f, X, 5.4, z + 1.83); for (const a of [0.4, 2.3]) { const q = slab(0.14, 0.75, 0.05, TINT.ink, { raw: true }); q.rotation.z = a; w.add(q, X, 5.4, z + 1.86); }
      if (night) w.add(lamps([[X, SPIRE + 0.2, z]], 0.45, '#ff4a3a'));
      const door = slab(1.3, 2.3, 0.1, '#7a4f2c', { raw: true }); w.add(door, X, 0, z + 1.8);
      if (!sea) { w.add(slab(7, 4, 9, '#ddd5c8', { raw: true }), X, 0, z - 6.4); } const r = cutShape([-4.2, 0, 4.2, 0, 0, 3.4], 9.6, '#5f7ea6'); w.add(r, X, sea ? -0.6 : 4, z - 11.2);
      const c = ['#f3a5b5', '#fff0d0', '#a9dfc4', '#f5b52e', '#c8483a']; if (!sea) for (let i = 0; i < 12; i++) { const e = i % 2 ? 1 : -1, back = Math.floor(i / 2); w.add(house(5.4, 3.4, c[i % 5]!, '#ffffff'), 2 * GAP + e * (wide * 0.5 + 10 + back * 5), 0, -15 - back * 13); } }

    const jet = buildPlane(planeL); plane = jet.all; prop = jet.prop; for (let i = 1; i < rows; i++) { const s = slab(planeL - 0.6, step * i, 1.7, i % 2 ? '#e9c78e' : TINT.cream); s.position.set(0, 0, 1.6 - i * 1.7); s.name = 'bench'; plane.add(s); } w.set.add(plane); pilot = w.extra(REGINALD, '#1d1a26'); pilot.scale = 1.6; pilot.mood = 'sit';
    // the drawer of things that fall beside you. A different one for every jump, and always Sir Reginald last
    const dot = w.extra(DOT, '#ff7f1f'), cow = w.extra(COW, '#23994a', 256); dot.scale = 1.55; cow.scale = 1.7;
    const drawer: Mate[] = [{ id: 'piano', o: piano(), u: null, seat: 0, ahead: 9, down: false }, { id: 'bath', o: bath(), u: dot, seat: 1.75, ahead: 2, down: false }, { id: 'cow', o: balloons(), u: cow, seat: 0, ahead: -14, down: false }];
    if (jumps > 4) { const bird = w.extra(GOOSE, '#fffaf0', 256), o = boat('#2563d9', '#ffc61a'); bird.scale = 1.35; o.scale.setScalar(0.8); drawer.push({ id: 'boat', o, u: bird, seat: 0.95, ahead: 6, down: false }); }
    const chair: Mate = { id: 'chair', o: armchair(), u: pilot, seat: 0.75, ahead: 0, down: false }; mates = [...g.rng.shuffle(drawer).slice(0, jumps - 1), chair]; for (const m of [...drawer, chair]) { m.o.visible = false; w.set.add(m.o); if (m.u && m.u !== pilot) m.u.visible = false; }
    w.every(dt => { prop.rotation.x += dt * 24; });
    const X0 = order[0]! * GAP; g.players.forEach((p, i) => { const u = w.puppet(p); u.scale = lanes[i]!.s; u.place(X0 + lanes[i]!.px, H[0]! + 3 + lanes[i]!.row * step, 1.6 - lanes[i]!.row * 1.7); }); plane.position.set(X0, H[0]! + 3, 0); pilot.place(X0 + planeL / 2 + 1.6, H[0]! + 1.4, 0.4);
    light(w, order[0]!); const rd = Math.max((planeL + 15) / 1.366, 24), y0 = H[0]! + 3.6 + (rows - 1) * 0.6;
    w.look({ x: X0 + 1.6, y: y0 + 0.12 * rd, z: rd, lx: X0 + 1.6, ly: y0, lz: 0, fov: 42 }, 0);
  },

  async play(g) {
    const w = g.world, n = g.players.length, ROOF = 3, js: Jumper[] = [], eggs: Egg[] = [], pools: Lane[] = [...lanes], people = g.cast, down = () => mode === 'ground' || mode === 'free', floor = (j: Jumper) => (sea ? -0.55 * j.u.scale : 0);
    const jumps = H.length, end = jumps - 1, count = ['no', 'one', 'two', 'three', 'four', 'five'], Count = (k: number) => count[k]!.replace(/^./, c => c.toUpperCase());
    // how forgiving it is: metres below the opening height that still count, and how quickly the points go when somebody opens early
    const slack = g.tough(2.4, 0, 0), soft = g.tough(20, 14, 10);
    let jump = 0, place = order[0]!, X = place * GAP, H0 = H[0]! + ROOF, v = V[0]!, drop = Infinity, T = Infinity, mode: 'ride' | 'fall' | 'ground' | 'free' = 'ride', planeGone = 0, gust = 0;
    const eggGeo = new THREE.SphereGeometry(0.36, 12, 10), eggMat = sheet('#fff6e0'), ringGeo = new THREE.TorusGeometry(0.72, 0.24, 8, 20);

    // ---- everybody's equipment
    for (const p of g.players) {
      const u = w.puppet(p), c = (brolly ? buildBrolly : buildChute)(p.c); w.set.add(c.all); noRay(c.all);
      const hole = new THREE.Mesh(new THREE.PlaneGeometry(u.w, u.h), new THREE.MeshBasicMaterial({ map: u.cut.texture, color: sea ? '#e6fbff' : '#2b1a12', alphaTest: 0.42 })); hole.rotation.x = -Math.PI / 2; hole.visible = false; w.set.add(hole); noRay(hole);
      let ring: THREE.Mesh | null = null; if (sea) { ring = new THREE.Mesh(ringGeo, paint(p.c)); ring.rotation.x = -Math.PI / 2; ring.visible = false; ring.castShadow = true; w.set.add(ring); noRay(ring); }
      const sign = { get x() { return u.x; }, get y() { return u.y + 0.6 * u.scale; }, get z() { return u.z; }, get tall() { return u.tall; }, get scale() { return u.scale; }, get visible() { return u.visible; }, get ghost() { return u.ghost; } } as unknown as Puppet;
      js.push({ p, u, sign, lane: lanes[0]!, phase: 'ride', y: H0, vy: 0, surf: 0, hit: Infinity, h: null, ok: false, min: 4.2 / p.body.drag, last: Math.max(0.6, 4.2 / p.body.drag - slack - g.kind(p, 0, 1.4)), part: g.kind(p, 1, 0.67), chute: c.all, dome: c.dome, pants: c.pants, hole, ring, flip: false, fold: 0, open: 0, at: 0, popAt: 0, shown: false, total: 0, depth: 0, low: Infinity, log: [], eggAt: 0, eggedAt: 0, wob: g.rng.range(0, 6) });
    }
    const of = new Map(js.map(j => [j.p, j])), grace = js.some(j => j.last < j.min) ? KINDLY : GRACE;
    const buried = (j: Jumper) => -((j.u.legLen * 0.86 + j.u.h * 0.42) * 2 - j.u.legLen * 0.75 - 0.4) * j.u.scale;

    // parachutes and holes hang on the puppets alone, so a replay shows them correctly too
    w.every((dt, t) => {
      for (const j of js) {
        const u = j.u, up = u.mood === 'float' && u.visible; j.open = up ? Math.min(1, j.open + dt * 7) : 0; j.chute.visible = up;
        if (up) { const k = j.open * (1 + Math.sin(j.open * Math.PI) * 0.45); const s = u.scale; j.fold = damp(j.fold, j.flip ? 1 : 0, 16, dt); j.chute.position.set(u.x, u.y + u.tall + (brolly ? 1.15 : 0.95) * s, u.z - 0.1); j.chute.scale.set(k * s, Math.max(0.05, j.open) * s, k * s); if (brolly) for (const c of [j.dome.children[0]!, j.pants.children[0]!]) c.scale.set(1 - j.fold * 0.3, lerp(1, -1.25, j.fold), 1 - j.fold * 0.3); j.chute.rotation.z = Math.sin(t * 1.7 + j.wob) * 0.12; j.dome.rotation.y = j.wob; }
        if (j.ring) { j.ring.visible = u.visible && !up && Math.abs(u.spin) < 1.2 && u.y < 0 && u.y > -1.3 * u.scale; j.ring.position.set(u.x, 0.2, u.z); const k = u.scale * Math.max(0.8, u.w * 0.62); j.ring.scale.set(k, k, u.scale); }
        const down = Math.abs(u.spin) > 2.6 && u.y < -0.4; j.hole.visible = down; if (down) { j.hole.position.set(u.x, 0.17, u.z + 0.15); const k = u.scale * 1.12; j.hole.scale.set(k, k * 1.25, k); }
      }
    });
    // a replay may go back to another place, so bring its light along
    let lit = -1; w.every(() => { if (!w.replaying) return; const at = clamp(Math.round(w.shot.lx / GAP), 0, 2); if (at !== lit) { lit = at; place = at; light(w, place); if (night) w.light('theatre', { sky: '#1d2752', spread: wide * 0.6 + 16 }); } });
    // wind you can see
    const streaks = new THREE.InstancedMesh(new THREE.BoxGeometry(0.05, 3.4, 0.02), new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.55 }), 46), so = new THREE.Object3D(), sp = Array.from({ length: 46 }, () => [g.rng.range(-1, 1), g.rng.next(), g.rng.range(-8, 9)] as [number, number, number]); streaks.frustumCulled = false; w.set.add(streaks); noRay(streaks);
    w.every(dt => { const blow = brolly ? Math.max(0.35, gust) : gust; streaks.visible = blow > 0.02 && !w.replaying; if (!streaks.visible) return; const c = w.shot; sp.forEach((s, i) => { s[1] = (s[1] + dt * (brolly && gust < 0.3 ? -1.2 : 1.5) + 1) % 1; so.position.set(c.lx + s[0] * (view * 0.6), c.ly - 18 + s[1] * 40, s[2]); so.scale.set(1, blow, 1); so.updateMatrix(); streaks.setMatrixAt(i, so.matrix); }); streaks.instanceMatrix.needsUpdate = true; });

    // ---- the tap
    const mean = ['Drop eggs on them!', 'Tap tap tap'];
    g.onInput = (p, i) => {
      const j = of.get(p); if (!j) return;
      if (p.pad?.k === 'btn' && p.pad.mode === 'once') {
        if (i.v !== 1 || j.h !== null || (j.phase !== 'fall' && j.phase !== 'dive')) return;
        const real = heightAt(H0, v, i.t! / 1000 - drop) - j.surf, h = real < j.last ? Math.max(0, real) : real < j.min ? j.min : j.part < 1 ? j.min + (real - j.min) * j.part : real; j.h = h; j.ok = real >= j.last;
        if (!j.ok) { g.fx(p, { m: 'TOO LATE!', sub: 'Oh dear', v: [30, 20, 30], ms: 700 }); return; }
        j.phase = 'open'; j.at = g.now; j.vy = 11; j.y = Math.max(j.y, j.surf + 0.6); j.u.mood = 'float'; j.u.spin = 0; j.u.punch(0.5); j.u.visible = true; j.flip = false; j.fold = 0; j.pants.visible = g.rng.chance(0.3); j.dome.visible = !j.pants.visible;
        g.play('pop', { vol: 0.5, pan: j.u.x / 40 }); g.play('whoosh', { vol: 0.5, rate: 1.3, pan: (j.u.x - X) / 24 }); w.bits.burst('paper', j.u.x, j.y + 3, j.u.z, 6, { colours: [p.c, '#fffaf0'], speed: 4 }); if (n <= 12 || h < 9) w.tag(j.u, `${p.name} ${metres(h)} m`, { c: p.c, secs: 7, size: n > 12 ? 0.8 : 1 }); else w.tag(j.u, p.name, { c: p.c, secs: 5, size: 0.8 });
        if (h > 55) g.moment(p, 0.5);
        g.fx(p, { m: metres(h) + ' metres!', sub: j.pants.visible ? (brolly ? 'That is a cocktail umbrella' : 'Those are pants') : h < 9 ? 'Nerves of steel' : h < 22 ? 'Brave enough' : h < 55 ? 'A bit early' : 'You will be up there for days', f: p.c, v: [80, 40, 30], s: h < 14 ? 'win' : 'pop', ms: 1500 });
        g.pad(p, { k: 'btn', mode: 'tap', label: 'EGG THEM!', sub: mean[0], tone: '#d79a1c', note: `You opened at ${metres(h)} metres` });
      } else if (p.taps > 0) {
        p.taps = 0; if (g.now < j.eggAt) return;
        if (j.phase === 'final') { j.eggAt = g.now + 0.18; j.u.punch(-0.35); j.u.jolt(g.rng.range(-0.4, 0.4)); g.play('squeak', { vol: 0.25 }); return; }
        if (j.phase === 'open' || j.phase === 'land' || j.phase === 'hay') {
          j.eggAt = g.now + (n > 14 ? 0.8 : 0.45); if (eggs.length > 16) return; const near = js.filter(q => q !== j && (q.phase === 'fall' || (down() && (q.phase === 'stuck' || q.phase === 'spire' || q.phase === 'land')) || (mode === 'free' && q.phase === 'final' && q.u.visible))); if (!near.length || !j.u.visible) { j.u.punch(0.25); return; }
          const to = [...near].sort((a, b) => Math.abs(a.u.x - j.u.x) + Math.abs(a.u.z - j.u.z) - Math.abs(b.u.x - j.u.x) - Math.abs(b.u.z - j.u.z))[g.rng.int(0, Math.min(2, near.length - 1))]!, o = new THREE.Mesh(eggGeo, eggMat); o.scale.y = 1.3; o.castShadow = true; w.set.add(o); eggs.push({ o, by: j, to, t: 0, x: clamp(j.u.x, to.u.x - 5, to.u.x + 5), y: 15, z: to.u.z }); g.play('squeak', { vol: 0.25, rate: 1.4 }); j.u.punch(-0.2);
        } else if (j.phase === 'stuck' || j.phase === 'spire') { j.eggAt = g.now + 0.18; j.u.jolt(g.rng.range(-0.5, 0.5)); j.u.punch(0.3); w.bits.burst('dot', j.u.x, j.surf + 0.6, j.u.z + 0.6, 3, { colours: sea ? ['#e6fbff', '#8fdcec'] : place === CHURCH ? ['#ffffff', '#cfe0ee'] : ['#7a4f2c', '#a9744a'], speed: 3, up: 5, size: 0.3, floor: 0 }); g.play('squeak', { vol: 0.3 }); }
      }
    };

    // ---- falling, floating, sticking
    const fy = () => heightAt(H0, v, g.now - drop);
    let shotY = H0, dive = 0, pops = 0, skyline = 20;
    g.during(dt => {
      // every real person has opened already: no need to watch an empty sky, hurry down
      if (mode === 'fall' && g.now > drop + 1.5 && g.now < T - 1 && !js.some(j => j.phase === 'fall' && g.people.includes(j.p))) { drop -= dt * 3; T -= dt * 3; }
      const y = fy(), falling = g.now >= drop;
      for (const j of js) {
        const u = j.u, L = j.lane; u.vx = u.vz = 0;
        if (j.phase === 'ride') { j.y = plane.position.y + L.row * step; u.x = X + L.px; u.z = 1.6 - L.row * 1.7; u.mood = g.now > drop - 0.6 ? 'freeze' : 'idle'; u.spin = Math.sin(g.now * 9 + L.x) * 0.03; if (g.now > drop - 0.6) j.y = H0 + L.row * step; }
        if (j.phase === 'fall') {
          const k = smooth((g.now - drop) / 1.3); j.y = y + (1 - k) * L.row * step + k * L.row * LIFT * smooth((y - 5) / 24); u.mood = 'flail'; u.z = lerp(1.6 - L.row * 1.7, L.z, k); u.x = X + lerp(L.px, L.x, k); j.vy = -v; const above = y - j.surf;
          u.spin = above < j.last + 0.6 ? damp(u.spin, L.x > 0 ? -Math.PI : Math.PI, 26, dt) : Math.sin((g.now - drop) * 2.3 + j.wob) * 0.42 * k; u.face = Math.sin(j.wob + (g.now - drop) * 0.8) > 0 ? 1 : -1;
          if (above <= 0) { j.phase = 'dive'; j.hit = g.now; j.shown = false; impact(j); }
        } else if (j.phase === 'open') {
          if (brolly && !j.flip && g.now > j.at + 0.75 + (j.wob % 1) * 0.5) { j.flip = true; j.vy = Math.min(j.vy, 0); u.punch(-0.4); g.play('boing', { vol: 0.35, rate: 1.5 }); g.play('paper', { vol: 0.4 }); g.fx(j.p, { sub: 'Inside out', v: [40], ms: 500 }); } j.vy = damp(j.vy, -(down() ? 6.5 : 3) * (j.flip ? 1.35 : 1), 3.2, dt); j.y += j.vy * dt; u.spin = Math.sin(g.now * 1.8 + j.wob) * 0.14; u.x = X + L.x + Math.sin(g.now * 1.1 + j.wob) * 0.5; if (j.surf > 0) { const at = j.surf === SPIRE ? churchAt : { x: L.x + gx * 0.55, z: L.z + 2.2 }; u.x += smooth((g.now - j.at) / 1.4) * (at.x - L.x); u.z = damp(u.z, at.z, 2, dt); }
          if (down() && g.now > T + 0.5 && j.y > skyline + 4.5) { j.y = skyline + ((j.at * 7.7) % 1) * 4; u.place(u.x, j.y, u.z); }
          if (j.y <= floor(j)) { j.y = floor(j); j.phase = 'land'; u.mood = j.h! < 12 ? 'cheer' : 'idle'; u.spin = 0; u.punch(-0.35); w.bits.burst('paper', u.x, 3, u.z, 8, { colours: [j.p.c, '#fffaf0'], speed: 3 }); w.bits.burst('puff', u.x, 0.3, u.z + 0.3, 3); g.play(sea ? 'splash' : 'land', { vol: 0.4 }); if (sea) w.bits.burst('drop', u.x, 0.4, u.z + 0.4, 6, { colours: ['#e6fbff', '#8fdcec'], speed: 3, up: 6, floor: 0 }); }
        } else if (j.phase === 'land') { if (sea) j.y = floor(j) + Math.sin(g.now * 2 + j.wob) * 0.16;
        } else if (j.phase === 'dive') {
          j.y = Math.max(j.surf + buried(j), j.y - v * 1.6 * dt); if (g.now > j.hit + 0.12) u.visible = false; u.spin = L.x > 0 ? -Math.PI : Math.PI; if (g.now > j.hit + grace && !j.shown) { j.shown = true; settle(j); }
        } else if (j.phase === 'stuck') {
          const rest = j.surf + buried(j); if (g.now > j.popAt) { if (j.vy !== 1) { j.vy = 1; u.visible = true; j.y = rest - 1.2 * L.s; g.play('pop', { vol: 0.6, rate: 0.8 + dive++ * 0.05 }); u.punch(0.4); } j.y = damp(j.y, rest, 16, dt); } u.mood = 'flail';
          if (j.surf === HAY && g.now > j.popAt + 1) { j.phase = 'hay'; j.y = HAY - 0.3; u.spin = 0; u.mood = 'cheer'; u.punch(0.7); w.bits.burst('paper', u.x, HAY + 1, u.z, 30, { colours: sea ? ['#e6fbff', '#8fdcec', '#ffffff'] : ['#f0c64a', '#ffe08a', '#d9a62e'], speed: 6, up: sea ? 16 : 8, floor: 0 }); g.play('boing'); if (sea) g.play('splash'); g.play('cheer', { vol: 0.7 }); }
        } else if (j.phase === 'spire') { j.y = damp(j.y, SPIRE - 1.1 * L.s, 14, dt); u.mood = 'flail'; u.spin = Math.sin((g.now - j.hit) * 3.4) * (0.5 + 1.1 * Math.exp(-(g.now - j.hit))); u.z = L.z + 0.4; }
        u.y = j.y; u.vy = j.phase === 'fall' ? -9 : clamp(j.vy, -4, 9);
      }
      // eggs
      for (const e of [...eggs]) { e.t += dt; const u = e.to.u, base = down() ? 0 : y; e.y -= (9 + e.t * 16) * dt; e.x = damp(e.x, u.x, 6, dt); const wy = down() ? e.y : base + e.y; e.o.position.set(e.x, wy, u.z + 0.3); e.o.rotation.z += dt * 7;
        const top = e.to.phase === 'stuck' ? 1.4 : u.y + u.tall * 0.85; if (wy <= top || e.t > 2.4) { e.o.removeFromParent(); eggs.splice(eggs.indexOf(e), 1); if (e.t <= 2.4) { w.bits.burst('splat', e.x, wy, u.z + 0.4, 4, { colours: ['#ffc61a', '#ffffff', '#fff3c4'], speed: 3, size: 0.6, life: 0.8 }); g.play('splat', { vol: 0.35, rate: 1.4 }); u.punch(-0.25); u.jolt(0.5); if (g.now > e.to.eggedAt) { e.to.eggedAt = g.now + 2.5; g.fx(e.to.p, { sub: e.by.p.name + ' egged you', m: 'SPLAT', v: [30], ms: 500 }); } } } }
      // aeroplane
      if (mode !== 'free') {
        if (g.now > drop - 0.6) planeGone += dt; else planeGone = 0;
        plane.position.set(X + planeGone * planeGone * 60 + planeGone * 14, H0 + Math.sin(g.now * 3.1) * 0.22 + planeGone * 3, 0); plane.rotation.z = Math.sin(g.now * 2.2) * 0.012 + Math.min(0.3, planeGone * 0.5);
        if (planeGone < 1.6 && g.rng.chance(dt * 7)) w.bits.burst('puff', plane.position.x + planeL / 2 + 3, plane.position.y - 0.5, 2.6, 2, { colours: ['#8d8794', '#b8b2bd'], speed: 2, dx: -2, size: 0.7 });
        if (!(jump === end && falling)) { pilot.place(plane.position.x + planeL / 2 + 1.6, plane.position.y - 1.6, 0.4); pilot.mood = 'sit'; pilot.visible = planeGone < 2; pilot.scale = 1.6; }
      }
      // something else is falling today. Sir Reginald leaves the aeroplane the way he does everything: seated
      { const m = mates[jump]!; if (!falling) m.o.visible = false; else if (g.now < drop + 24) {
        const k = smooth((g.now - drop - 1.2) / 1.2), own = m.ahead * smooth((g.now - drop - 2.6) / 4.5), land = sea ? -0.5 : 0, cy = Math.max(land, y + (1 - k) * 26 - own - (mode !== 'fall' && m.ahead < 0 ? (g.now - T) * 4 : 0)), cx = X + wide * 0.5 + 3.3, on = cy > land; m.o.visible = k > 0;
        m.o.position.set(cx, cy, 1); m.o.rotation.z = on ? Math.sin(g.now * 1.6) * (m.id === 'piano' ? 0.22 : 0.06) : m.id === 'piano' ? -0.16 : 0;
        if (m.u) { const q = m.u; q.visible = k > 0; if (m.id === 'chair') q.scale = 1.7; q.x = cx; q.y = cy + m.seat; q.z = m.id === 'bath' ? 1.45 : 1.5; q.face = -1; q.mood = m.id === 'cow' ? (on ? 'float' : 'idle') : 'sit'; }
        if (!on && !m.down) { m.down = true; m.u?.punch(-0.4); g.play('thud'); g.play(sea ? 'splash' : m.id === 'piano' ? 'crash' : 'land'); if (m.id === 'piano') { w.shake(0.3); g.play('chime', { rate: 0.6 }); g.play('bell', { rate: 0.7, delay: 0.15 }); w.bits.burst('note', cx, 2.5, 2.6, 12, { colours: ['#1d1a26', '#6a3b73'], speed: 5, up: 9 }); } if (m.id === 'bath') w.bits.burst('drop', cx, 2, 2.6, 18, { colours: ['#ffffff', '#8fdcec'], speed: 4, up: 9, floor: 0 }); w.bits.burst('puff', cx, 0.4, 2.8, 8); }
      } }
      // hay cart
      if (place === FARM) { const t = clamp((T - 1.9 - g.now) / 6), off = js.some(j => j.surf === HAY && (j.phase === 'dive' || j.phase === 'stuck' || j.phase === 'hay')) ? 0 : Math.max(0, g.now - T - 0.9), cx = X + cart.userData.to + t * -46 - off * off * 5, was = cart.position.x; cart.position.x = cx; cart.position.y = sea ? Math.sin(g.now * 2) * 0.15 : Math.abs(Math.sin(cx * 1.7)) * 0.12 * (t > 0 ? 1 : 0); for (const o of cart.children) if (o.name === 'wheel') o.rotation.z -= (cx - was) / 0.95; }
      for (const c of cows[place]!) if (mode !== 'ground') c.mood = y < 34 ? 'brace' : 'idle';
      // camera
      const back = (rows - 1) * 1.2, D = view / 1.366 + 1.5 + back, crowd = (rows - 1) * 0.75; skyline = D * 0.56 + 1.5;
      if (mode === 'ride' || mode === 'fall') {
        const b = falling ? smooth((g.now - drop) / 1.1) : 0, rd = Math.max((planeL + 15) / 1.366, 24), dd = lerp(rd, D, b), G = D * 0.21, want = y + sc * 1.5 + crowd - b * (D * 0.13), a = lerp(0.12, 0.33, b);
        shotY = falling ? G + 3 * Math.log(1 + Math.exp(Math.min(60, (want - G) / 3))) : H0 + 0.6 + crowd * 0.8;
        const cx = X + (falling ? lerp(1.6, 1.1, b) : 1.6), lz = -back * b; w.look({ x: cx, y: shotY + Math.sin(a) * dd, z: Math.cos(a) * dd + lz, lx: cx, ly: shotY, lz, fov: 42 }, 0);
        gust = damp(gust, falling && y > 6 ? 1 : 0, 4, dt); if (falling && y > 0) w.shake(dt * 0.25);
      } else gust = damp(gust, 0, 10, dt);
    });

    function impact(j: Jumper) {
      const u = j.u, d = sea ? ['#8fdcec', '#e6fbff'] : place === CHURCH ? ['#ffffff', '#dbe9f4'] : place === CLOUDY ? ['#a9744a', '#e8b878'] : ['#a9744a', '#8fcf6f']; g.moment(j.p, j.surf === SPIRE ? 3 : j.h !== null ? 2 : 1.5);
      if (j.surf === SPIRE) { g.play('bell'); g.play('bell', { delay: 0.5, rate: 0.9 }); g.play('bell', { delay: 1, rate: 0.8 }); g.hit({ x: u.x, y: SPIRE, z: u.z + 1 }, 2, j.p.c); return; }
      if (j.surf === HAY) { w.bits.burst('paper', u.x, HAY, u.z + 1, 24, { colours: sea ? ['#e6fbff', '#8fdcec'] : ['#f0c64a', '#ffe08a'], speed: 5, up: 9, floor: 0 }); g.play(sea ? 'splash' : 'paper'); g.play('thud', { vol: 0.5 }); return; }
      w.bits.burst('puff', u.x, 0.6, u.z + 0.8, n > 14 ? 7 : 12, { colours: [d[1]!, '#f3e6cd'], size: 0.95, speed: 5, life: 1.1 }); w.bits.burst(sea ? 'drop' : 'dot', u.x, 0.4, u.z + 0.5, 9, { colours: d, speed: 5, up: 11, size: 0.36, floor: 0.1 });
      g.play('thud', { rate: g.rng.range(0.7, 1.1) }); g.play(sea ? 'splash' : 'splat', { vol: 0.7 }); w.shake(n > 14 ? 0.22 : 0.4); w.hitstop(0.05);
    }
    /** the dust clears: nobody can be saved by a late message any more */
    function settle(j: Jumper) {
      const p = j.p, late = j.h !== null;
      if (j.surf === HAY) { j.phase = 'stuck'; j.vy = 0; j.popAt = g.now + 0.15; g.fx(p, { m: sea ? 'WHALE!' : 'HAY!', sub: 'Full marks. Unbelievable.', f: '#f0c64a', v: [60, 40, 200], s: 'win', ms: 2000 }); g.pad(p, { k: 'btn', mode: 'tap', label: 'EGG THEM!', sub: mean[1], tone: '#d79a1c', note: sea ? 'You landed on a whale. It did not mind' : 'You landed in the hay. Outrageous luck' }); return; }
      if (j.surf === SPIRE) { j.phase = 'spire'; j.u.visible = true; g.fx(p, { m: 'DING DONG!', sub: 'You are on the church', f: '#5f7ea6', v: [200, 100, 200], s: 'hurt', ms: 1800 }); g.pad(p, { k: 'btn', mode: 'tap', label: 'WRIGGLE!', sub: 'A ladder is coming', tone: '#5f7ea6', note: 'You are now a weathercock' }); return; }
      j.phase = 'stuck'; j.vy = 0; j.u.scale = j.lane.s * 1.3; w.untag(j.u); w.tag(j.sign, p.name, { c: p.c, size: n > 12 ? 0.8 : 1 }); j.popAt = T + 0.6 + (pops++ * Math.min(1.1, js.filter(q => q.phase === 'dive' || q.phase === 'stuck').length * 0.14)) / Math.max(1, js.filter(q => q.phase === 'dive' || q.phase === 'stuck').length); g.fx(p, { m: sea ? 'SPLOSH!' : 'SPLAT!', sub: late ? `You opened at ${metres(j.h!)} metres` : 'You forgot the parachute', f: sea ? '#2f86a8' : '#7a4f2c', v: [200, 50, 80], s: 'hurt', ms: 1800 });
      g.pad(p, { k: 'btn', mode: 'tap', label: 'WIGGLE!', sub: 'Show them your legs', tone: '#7a4f2c', note: late ? 'A tiny bit too late' : 'Next time, press the button' });
    }

    // ---- robots: some brave, some careful, some asleep. They count in seconds like everybody else, so a faster fall costs them more metres
    const pace = g.tough(0.8, 1, 1.3);
    g.botPlay = (p, dt, send) => {
      const j = of.get(p), b = p.bot!; if (!j || p.pad?.k !== 'btn') return false;
      if (p.pad.mode === 'once') {
        if (b.plan !== p.padId) { b.plan = p.padId; b.t = j.surf === HAY && g.rng.chance(b.skill * 0.7) ? -99 : g.rng.chance(0.06 + (1 - b.skill) * 0.08) ? -99 : j.last + (g.rng.range(-2.4, 5.5) + (1 - b.nerve) ** 1.4 * 26 + g.rng.bell() * (1.2 - b.skill) * (place === CLOUDY ? 15 : 11)) * pace; }
        const over = b.t - (fy() - j.surf); if (j.phase === 'fall' && !p.done && b.t > -50 && over >= 0) send({ v: 1, t: g.now * 1000 - Math.min(200, (over / v) * 1000) }); return true;
      }
      b.t -= dt; if (b.t < 0 || b.t > 3) { b.t = g.rng.range(0.3, 1.6); send({ n: 1, t: g.now * 1000 }); } return true;
    };

    /** a cloud of paper goes past and everything behind it has changed */
    const wipe = async (change: () => void) => {
      const c = h('div', { style: 'position:absolute;top:-10%;left:0;width:150%;height:120%;transform:translateX(-120%);z-index:5;background:radial-gradient(circle at 0 50%,#fffaf0 70%,transparent 71%) left/calc(200*var(--u)) calc(260*var(--u)) repeat-y,radial-gradient(circle at 100% 50%,#fffaf0 70%,transparent 71%) right/calc(200*var(--u)) calc(260*var(--u)) repeat-y,linear-gradient(#fffaf0,#fffaf0) center/calc(100% - calc(390*var(--u))) 100% no-repeat' }); g.hud.layer.append(c); g.play('whoosh'); g.play('paper');
      let done = false; try { await g.loop((_, t) => { const k = clamp(t / 0.8); c.style.transform = `translateX(${lerp(-105, 72, k)}%)`; if (k > 0.5 && !done) { done = true; change(); } return k >= 1; }); } finally { c.remove(); }
    };

    // ---- the jumps
    const real = (l: Jumper[]) => { const r = l.filter(j => people.includes(j.p)); return r.length ? r : l; };
    const subs = sea ? ['The sea is hard today', 'Fog. Mind the sea', 'Mind the church. Yes, a church'] : ['Mind the cow', 'Mind the cloud', 'Mind the church'], again = sea ? ['The sea has not got any softer', 'More fog. Same sea', 'The church is still here'] : ['The cow remembers you', 'It has not cleared up', 'The church is still there'];
    // nobody gets the same remark twice in one visit
    const spoken = new Map<string, number>(), remark = (key: string, p?: Player) => { const k = spoken.get(key) ?? 0; spoken.set(key, k + 1); if (k < chute.lines![key]!.length) void g.say(key, p ? { p } : {}).catch(() => {}); }, been = new Set<Player>();
    for (let turn = 0; turn < jumps; turn++) {
      const name = turn === end ? 'Last jump' : 'Jump ' + count[turn + 1], second = order.indexOf(order[turn]!) < turn;
      const setup = () => {
      jump = turn; place = order[turn]!;
      X = place * GAP; H0 = H[jump]! + ROOF; v = V[jump]!; drop = Infinity; T = Infinity; planeGone = 0; mode = 'ride'; gust = 0; dive = 0; pops = 0;
      light(w, place);
      let deal = g.rng.shuffle(pools);
      // the cart never stops at the same spot twice
      if (place === FARM && second) { const front = lanes.filter(l => l.row === 0), fresh = front.filter(l => !hayLanes.includes(l)), hl = g.rng.pick(fresh.length ? fresh : front); hayLanes = front.filter(l => Math.abs(l.x - hl.x) < hayW * 0.45); cart.userData.to = hl.x; }
      // whoever is leading goes above the church, but nobody twice. If nobody is leading yet, somebody who has not had a turn in the light
      if (place === CHURCH) { const free = people.filter(p => !been.has(p)), boss = of.get(jump ? [...(free.length ? free : people)].sort((a, b) => of.get(b)!.total - of.get(a)!.total)[0]! : g.leastSeen())!; been.add(boss.p); deal = deal.filter(l => l !== churchLane); deal.splice(js.indexOf(boss), 0, churchLane); }
      // and the hay never lies in wait for a house contestant when there are real people to be lucky
      if (place === FARM && people.length < n) { const need = hayLanes.filter(l => !people.includes(js[deal.indexOf(l)]!.p)), spare = js.map((q, i) => i).filter(i => people.includes(js[i]!.p) && !hayLanes.includes(deal[i]!)); for (const l of need) { const at = spare.pop(); if (at === undefined) break; const was = deal.indexOf(l); deal[was] = deal[at]!; deal[at] = l; } }
      js.forEach((j, i) => { const l = deal[i]!; j.lane = l; j.phase = 'ride'; j.h = null; j.ok = false; j.hit = Infinity; j.flip = false; j.surf = place === FARM && hayLanes.includes(l) ? HAY : place === CHURCH && l === churchLane ? SPIRE : 0; j.u.visible = true; j.u.spin = 0; j.u.face = l.x > 0 ? -1 : 1; j.u.scale = l.s; j.u.place(X + l.px, H0 + l.row * step, 1.6 - l.row * 1.7); w.untag(j.u); w.untag(j.sign); });
      for (const e of eggs.splice(0)) e.o.removeFromParent();
      };
      if (turn) await wipe(setup); else setup();
      for (const j of js) w.tag(j.u, j.p.name, { c: j.p.c, size: n > 12 ? 0.8 : 1 }); g.play('rattle'); g.play('whoosh', { vol: 0.5 });
      g.pads({ k: 'btn', mode: 'once', label: 'WAIT...', sub: 'You are on an aeroplane', tone: '#d8392f', lock: true, note: `${name} of ${count[jumps]}` });
      g.hud.prompt(name, jump === 0 && !g.edition ? 'Tap to open. Lower is better' : (second ? again : subs)[place], true); g.sound.hurry(1 + (jump / end) * 0.14);
      const church = js.find(j => j.surf === SPIRE);
      if (church) { g.spot(church.p, church.p.name, 5); w.tag(church.u, church.p.name, { c: church.p.c }); void g.say('chute.church', { p: church.p }).catch(() => {}); g.fx(church.p, { m: 'UH OH', sub: 'You are above the church', v: [60, 40, 60], ms: 1800 }); }
      await g.wait(jump === 0 ? 2.5 : g.span(1.5, 1.7, 1.7));
      // the aeroplane leaves. The passengers have not noticed yet
      drop = g.now + 1.15; T = drop + (H0 / v + TAU); g.play('horn'); g.play('whoosh'); g.hud.prompt(null);
      await g.wait(0.75); g.play('squeak', { rate: 0.7 }); await g.loop(() => g.now >= drop);
      mode = 'fall'; for (const j of js) j.phase = 'fall';
      g.ups({ lock: false, label: 'OPEN!', sub: 'As late as you dare', tone: '#fffdf6', note: church ? '' : 'Lower is better' }); if (church) g.up(church.p, { note: 'The church comes first!' });
      g.play('gasp'); g.play('wind'); g.play('slide', { rate: 0.7 }); g.hud.prompt('GERONIMO!', undefined, true); g.later(1.1, () => g.hud.prompt(null));
      void (async () => { await g.wait(1.3); await g.say(jump === end ? 'chute.pilot' : 'chute.go'); })().catch(() => {});
      for (let s = 2; s < T - drop - 0.4; s += 0.9) g.later(s, () => g.play('wind', { vol: 0.4 + s * 0.05, rate: 0.8 + s * 0.09 }));
      if (place === CLOUDY) { const at = drop + (H0 - deck) / v + TAU; g.later(at - g.now, () => { g.play('whoosh', { rate: 0.7 }); for (const j of js) if (j.phase === 'fall') w.bits.burst('puff', j.u.x, deck, j.u.z + 1, 4, { colours: ['#fff3e8', '#ffe3cf'], size: 1.2, speed: 5 }); }); }
      // a heart, for everybody still in the air. Then nothing at all
      for (const [s, l] of ([[3.6, 0.3], [2.8, 0.4], [2.1, 0.5], [1.5, 0.6], [1, 0.7]] as const).slice(0, g.tough(5, 5, 2))) g.later(Math.max(0.1, T - s - g.now), () => { const who = js.filter(j => j.phase === 'fall'); if (!who.length || mode !== 'fall') return; g.play('drum', { vol: l, rate: 0.6 }); g.play('drum', { vol: l * 0.6, rate: 0.55, delay: 0.14 }); g.fx(who.map(j => j.p), { v: [35, 90, 25] }); });
      let hushed = 0; await g.loop(() => { if (!hushed && g.now > T - 2.4) { hushed = 1; g.sound.dip(0.15, 0.4); } if (hushed === 1 && g.now > T - 0.9) { hushed = 2; g.sound.dip(0, 0.12); } return g.now >= T; });
      mode = 'ground'; if (night) { w.light('theatre', { sky: '#1d2752', spread: wide * 0.6 + 16 }); g.play('zap', { vol: 0.5, rate: 0.6 }); }
      if (js.some(j => j.phase === 'dive')) { w.slow = 0.35; g.later(0.4, () => { w.slow = 1; }); }
      await g.wait(grace + 0.1);
      // look what they have done to the lawn
      const back = (rows - 1) * 1.7, hung = js.find(j => j.phase === 'spire'), up = hung ? 0.22 : 0.12, D = Math.max(wide + 9, hung ? 46 : 28) / 1.366 + back, cz = -back, cx = X + 1.4, a = hung ? 0.32 : 0.46; for (const c of cows[place]!) c.mood = 'cheer';
      w.look({ x: cx, y: D * up + Math.sin(a) * D, z: cz + Math.cos(a) * D, lx: cx, ly: D * up, lz: cz }, 1.1);
      const hay = js.filter(j => j.surf === HAY && j.phase === 'stuck'), stuck = js.filter(j => j.phase === 'stuck' && j.surf === 0);
      if (stuck.length) g.play('ooh', { delay: 0.2 });
      g.later(0.45, () => g.sound.dip(1, 0.8)); await g.wait(0.9 + GRACE - grace);
      if (sea) remark(hung ? 'chute.spire' : 'chute.sea', hung?.p ?? g.leastSeen((stuck.length ? stuck.map(j => j.p) : people))); else if (hay.length) remark('chute.hay', hay[0]!.p); else if (hung) remark('chute.spire', hung.p); else if (stuck.length > Math.max(2, n * 0.3)) remark('chute.many'); else if (stuck.length) remark('chute.splat', g.leastSeen(real(stuck).map(j => j.p)));
      for (const j of hay) w.tag(j.u, j.p.name + (sea ? ' WHALE!' : ' HAY!'), { c: j.p.c, secs: 3.4, size: n > 12 ? 0.85 : 1 }); if (n > 12) for (const j of js) if (j.phase === 'open' && j.h! >= 9) w.untag(j.u);
      // sums
      for (const j of js) {
        const how = j.phase === 'open' || j.phase === 'land' ? 'safe' as const : j.surf === HAY ? 'hay' as const : j.surf === SPIRE ? 'spire' as const : 'splat' as const;
        const pts = how === 'safe' ? 100 / (1 + (j.h! - j.min) / soft) : how === 'hay' ? 100 : 0; j.total += pts; j.log.push({ h: j.h, pts, end: how }); if (how === 'safe') j.low = Math.min(j.low, j.h!); if (how === 'splat' || how === 'spire') j.depth += (0.8 + 0.4 * g.rng.next()) * j.p.body.heft;
      }
      await g.wait(g.span(1.2, 1.5, 1.5));
      const safe = js.filter(j => j.log[jump]!.end === 'safe').sort((a, b) => a.h! - b.h!)[0];
      if (safe) { g.hud.prompt(`${safe.p.name}: ${metres(safe.h!)} metres`, 'Lowest and still in one piece', true); g.spot(safe.p, `${safe.p.name} ${metres(safe.h!)} m`, 2); safe.u.mood = safe.phase === 'land' ? 'cheer' : safe.u.mood; g.play('ding'); w.bits.burst('star', safe.u.x, safe.u.y + 3, safe.u.z + 1, 10, { speed: 5 }); }
      else { g.hud.prompt('Nobody opened in time', 'Nobody at all', true); g.play('aww'); }
      await g.wait(jump < end ? g.span(1.3, 1.6, 1.6) : g.span(1.1, 1.3, 1.3)); g.hud.prompt(null);
    }

    // ---- the three bravest, one aeroplane, no pilot
    const ranks = g.rank(p => { const j = of.get(p)!; return Math.round(j.total * 10) / 10 - j.depth * 0.001; }), mine = ranks.map(l => l.filter(p => people.includes(p))).filter(l => l.length), champs = mine[0]!, j = of.get(champs[0]!)!;
    const tale = (q: Jumper) => q.log.map(l => (l.end === 'safe' ? metres(l.h!) + ' m' : l.end === 'spire' ? 'church' : l.end === 'hay' && sea ? 'whale' : l.end)).join(', ');
    const trio = g.rng.shuffle(mine.flat().slice(0, 3).map(p => of.get(p)!)), FS = Math.max(2.1, sc), FZ = 9.5, spot = (i: number) => X + (i - (trio.length - 1) / 2) * FS * 2.35, ground = sea ? -0.42 * FS : 0;
    mode = 'free'; plane.visible = false; for (const q of js) { w.untag(q.u); w.untag(q.sign); }
    g.hud.prompt(people.length > 3 ? 'The bravest three' : 'Who was the bravest?', 'Please stand very still', true); void g.say('chute.final', { now: true }).catch(() => {});
    for (const q of js) { if (trio.includes(q)) g.pad(q.p, { k: 'btn', mode: 'tap', label: 'COWER!', sub: 'Do not look up', tone: '#6a3b73', note: 'You: ' + tale(q) }); else g.up(q.p, { note: 'You: ' + tale(q) }); }
    const from = trio.map(q => ({ x: q.u.x, y: Math.min(q.y, 14), z: q.u.z, s: q.u.scale, spin: Math.abs(q.u.spin) > 2 ? q.u.spin : 0 })); for (const q of trio) { q.phase = 'final'; q.u.visible = true; q.u.mood = 'run'; q.vy = 0; }
    w.look({ x: X, y: 3.4 + 4.8, z: FZ + 21.5, lx: X, ly: 3.4, lz: FZ, fov: 34 }, 1.1); g.play('gallop', { vol: 0.6 });
    const shade = new THREE.Mesh(new THREE.CircleGeometry(1, 36), new THREE.MeshBasicMaterial({ color: '#120d1c', transparent: true, opacity: 0, depthWrite: false })); shade.rotation.x = -Math.PI / 2; w.add(shade, X, 0.24, FZ); noRay(shade);
    await g.loop((_, t) => { const k = smooth(t / 1.05); trio.forEach((q, i) => { const f = from[i]!, u = q.u; u.x = lerp(f.x, spot(i), k); u.z = lerp(f.z, FZ, k); u.scale = lerp(f.s, FS, k); u.spin = lerp(f.spin, 0, Math.min(1, k * 1.6)); q.y = lerp(f.y, ground, k) + Math.sin(k * Math.PI) * 3; u.vx = spot(i) > f.x ? 6 : -6; u.face = u.vx > 0 ? 1 : -1; }); return k >= 1; });
    for (const q of trio) { q.u.vx = 0; q.u.mood = 'idle'; q.u.punch(-0.3); w.tag(q.u, q.p.name, { c: q.p.c, size: 1.25 }); } g.fx(trio.map(q => q.p), { m: 'FINALIST!', sub: 'What is that noise?', v: [40, 40, 40], ms: 1200 });
    await g.wait(0.7);
    // it gets dark. They have noticed. Nobody runs, because nobody told them to
    g.hud.prompt(null); g.sound.dip(0.06, 0.3); g.play('roll', { vol: 0.8 }); g.play('whistle', { rate: 0.55, vol: 0.8 }); g.play('slide', { rate: 0.55 }); for (const q of js) if (!trio.includes(q) && q.phase === 'land') q.u.mood = 'brace';
    await g.loop((dt, t) => { const k = clamp(t / 1.7); shade.scale.set(3 + k * 9, 1 + k * 3.4, 1); (shade.material as THREE.MeshBasicMaterial).opacity = k * 0.55; for (const q of trio) { q.u.mood = t > 0.5 ? (sea ? 'freeze' : 'brace') : 'idle'; if (t > 0.5) q.u.x += Math.sin(g.now * 50 + q.wob) * dt * 1.4; } return k >= 1; });
    g.sound.dip(0, 0.05); await g.wait(0.45);
    const ps = 22 / (planeL + 12), pt = Math.max(ps, 0.8), rest = 3 * pt - (sea ? 1 : 0.15); plane.visible = true; for (const o of plane.children) if (o.name === 'bench') o.visible = false; plane.scale.set(ps, pt, ps); plane.rotation.set(0, 0, -0.05);
    await g.loop((_, t) => { const k = clamp(t / 0.24); plane.position.set(X - 0.4, lerp(26, rest, k * k), FZ); return k >= 1; });
    for (const q of trio) { q.u.visible = false; w.untag(q.u); g.moment(q.p, 1); } for (const e of eggs.splice(0)) e.o.removeFromParent(); shade.visible = false;
    g.play('crash'); g.play('bang'); g.play('thud', { rate: 0.6 }); if (sea) g.play('splash'); w.shake(1); w.punch(1.4); for (const q of js) if (q.phase === 'land') { q.u.punch(0.6); q.u.mood = 'freeze'; }
    for (const x of [-9, -4, 0, 4, 9]) w.bits.burst('puff', X + x, 1, FZ + 3.5, 9, { colours: sea ? ['#e6fbff', '#8fdcec', '#ffffff'] : ['#b8b2bd', '#fff8ea', '#8d8794'], size: 2, speed: 8, life: 1.5 }); w.bits.burst('bang', X + 6, 3, FZ + 3, 4, { colours: ['#ff7f1f', '#ffc61a', '#e5342b'], size: 2, speed: 6, life: 0.7 });
    g.fx(trio.map(q => q.p), { m: 'OW', sub: 'That was an aeroplane', f: '#1d1a26', v: [250], s: 'hurt', ms: 1100 });
    await g.wait(1.35); g.play('creak'); await g.wait(0.75); // the beat of silence: which of them is still in one piece?
    // in a replay the aeroplane is still on its way for as long as anybody is standing there
    const lids: THREE.Mesh[] = []; noRay(plane); w.every(() => { if (!w.replaying) return; plane.position.y = trio.some(q => q.u.visible) ? 90 : rest; for (const l of lids) l.visible = false; });
    const best = trio.filter(q => champs.includes(q.p)), roof = rest - 0.05;
    for (const q of best) { const u = q.u, x = clamp(spot(trio.indexOf(q)), X - 5, X + 5); u.visible = true; u.scale = FS * 1.15; u.spin = 0; u.place(x, roof - 1, FZ + 0.6 * ps); const lid = disc(1.25, 0.05, '#2b1a12', 20); lid.castShadow = false; w.add(lid, x, roof + 0.12, FZ + 0.6 * ps); lids.push(lid); g.hit({ x, y: roof + 1, z: FZ + 2 }, 3, q.p.c); w.bits.burst('paper', x, roof, FZ + 2, 26, { colours: ['#d8392f', '#fff0d0', '#d9b27c'], speed: 7, up: 13 }); w.tag(u, q.p.name, { c: q.p.c, size: 1.5 }); q.vy = 14; q.y = roof - 1; q.flip = false; q.fold = 0; g.fx(q.p, { m: 'THE BRAVEST!', sub: tale(q), f: q.p.c, v: [80, 40, 80, 40, 200], s: 'win', ms: 2200 }); }
    g.sound.dip(1, 0.2); g.play('boing'); g.play('win'); g.play('cheer'); w.bits.confetti(X, 15, FZ + 1, 20, 200); w.look({ x: best[0]!.u.x * 0.6 + X * 0.4, y: roof + 8.2, z: FZ + 25, lx: best[0]!.u.x * 0.6 + X * 0.4, ly: roof + 2.8, lz: FZ, fov: 34 }, 0.7);
    g.hud.prompt(best.length > 1 ? 'The bravest: ' + best.map(q => q.p.name).join(' and ') : `The bravest: ${j.p.name}`, best.length > 1 ? undefined : tale(j), true); for (const q of js) if (q.phase === 'land') q.u.mood = 'cheer';
    let crashed = false; await g.loop((dt, t) => {
      for (const q of best) { q.vy = Math.max(q.vy - 40 * dt, q.y > roof && t > 0.5 ? -5 : -40); q.y = Math.max(roof, q.y + q.vy * dt); q.u.mood = q.y > roof ? (q.vy > 1 ? 'air' : 'float') : 'cheer'; }
      // the others were underneath all along
      if (t > 0.9 && !crashed) { crashed = true; void g.say('chute.crash').catch(() => {}); g.play('pop'); g.play('pop', { delay: 0.12, rate: 1.2 }); for (const q of trio) if (!best.includes(q)) { const u = q.u; u.scale = FS * 0.9; u.visible = true; u.spin = Math.PI; u.mood = 'flail'; q.y = buried(q); u.place(spot(trio.indexOf(q)), q.y, FZ + 3.2); u.punch(0.5); w.bits.burst('puff', u.x, 0.6, u.z + 0.5, 6); } }
      return t > 2.9;
    });

    for (const q of js) { w.untag(q.u); w.untag(q.sign); } // or the names hang about in the replay
    const drama = (q: Jumper) => q.log.reduce((s, l) => s + (l.end === 'spire' ? 14 : l.end === 'splat' ? (l.h !== null ? 11 : 10) : l.h !== null && l.h > 60 ? l.h / 20 : 0), 0) + (trio.includes(q) ? 3.5 : 0) - q.total * 0.01;
    const sad = real(js.filter(q => !champs.includes(q.p))).sort((a, b) => drama(b) - drama(a))[0];
    const why = (q: Jumper) => {
      const s = q.log.filter(l => l.end === 'splat'), late = s.find(l => l.h !== null), high = Math.max(0, ...q.log.map(l => l.h ?? 0));
      if (q.log.some(l => l.end === 'spire')) return s.length > 1 ? `${Count(s.length)} crash landings and one church steeple` : 'Has to be fetched off the church by ladder';
      if (s.length === jumps) return `${Count(jumps)} jumps, ${count[jumps]} ` + (sea ? 'belly flops' : 'holes, no parachutes'); if (s.length > 1) return `${Count(s.length)} ` + (sea ? 'enormous belly flops' : 'holes shaped exactly like themselves');
      if (late) return late.h! < 0.1 ? sea ? 'Opened the parachute under water' : 'Opened the parachute from inside the hole' : `Opened at ${metres(late.h!)} metres. Needed ${Math.ceil(q.min)}`; if (s.length) return 'Forgot the parachute. Remembered the ground';
      if (trio.includes(q)) return g.rng.pick(['Stood exactly where the aeroplane landed', `Survived ${count[jumps]} jumps. Then the aeroplane came back`, 'Beaten by the winner and an aeroplane']);
      return high > 40 ? `Opened at ${metres(high)} metres. Missed everything` : `Opened at ${metres(high)} metres. Missed all the fun`;
    };
    const wins = j.log.filter(l => l.end === 'hay').length;
    g.finish({ order: ranks, marks: { of: new Map(js.filter(q => Number.isFinite(q.low)).map(q => [q.p, q.low])), less: true, say: x => `opened at ${metres(x)} metres` }, best: wins && j.low > 9 ? sea ? 'Landed on a whale without a parachute' : 'Landed in a hay cart without a parachute' : j.low < 200 ? `Opened ${metres(j.low)} metres from the ground` : wins ? sea ? 'Trusted the whale and nothing else' : 'Trusted the hay and nothing else' : 'Made the smallest holes', worst: sad ? { p: sad.p, why: why(sad) } : undefined });
  },
};
export default chute;
