import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { CLOUD, REGINALD, TREE } from '../../content/cast';
import { Pen } from '../../content/sketch';
import { clamp, damp, lerp, smooth } from '../../shared/rng';
import type { Game, Round } from '../game';
import type { Player } from '../players';
import { h } from '../ui/hud';
import { bunting, cutShape, disc, hill, letter, paint, poster, slab, TINT } from '../world/kit';
import type { Puppet } from '../world/puppet';

/**
 * Geronimo! Everybody falls off the same cardboard aeroplane at the same instant, at the same speed.
 * One tap opens the parachute. The height is worked out from the time stamp of the tap, so slow Wi-Fi never kills anybody.
 * Three jumps, three places, each at its own spot in the world so that a replay always finds the right scenery.
 */
const TAU = 0.55; // seconds it takes to get up to speed
const GRACE = 0.42; // how long the dust hides the truth, while late taps arrive
const GAP = 1000; // distance between the three places

type Phase = 'ride' | 'fall' | 'open' | 'dive' | 'stuck' | 'land' | 'hay' | 'spire';
/** px is the place on the aeroplane, x the place in the air: back rows spread wider so nobody hides behind anybody */
interface Lane { x: number; px: number; z: number; row: number }
interface Jumper {
  p: Player; u: Puppet; lane: Lane; phase: Phase; y: number; vy: number; surf: number; hit: number;
  /** height of the tap above whatever is below, in metres, or null if there was no tap */ h: number | null; ok: boolean; min: number;
  chute: THREE.Group; dome: THREE.Object3D; pants: THREE.Object3D; hole: THREE.Mesh; open: number; at: number; popAt: number; shown: boolean;
  total: number; depth: number; low: number; log: { h: number | null; pts: number; end: 'safe' | 'splat' | 'hay' | 'spire' }[]; eggAt: number; eggedAt: number; wob: number;
}
interface Egg { o: THREE.Mesh; by: Jumper; to: Jumper; t: number; x: number; y: number; z: number }

const COW = new Pen(8, 61).scrub(11, 90, 260, 400, 700, 660, 5).oval(0, 20, 480, 530, 250, 160).scrub(0, 50, 330, 430, 430, 510, 3).scrub(0, 50, 540, 560, 650, 630, 3)
  .oval(0, 20, 770, 400, 105, 95).scrub(8, 46, 730, 440, 830, 470, 2).line(0, 18, 700, 330, 660, 260).line(0, 18, 830, 320, 870, 250).line(0, 16, 235, 480, 170, 560, 180, 650).eyes([735, 375, 38], [815, 375, 38]).done();
const GOOSE = new Pen(7, 62).scrub(11, 70, 340, 500, 640, 600, 4).oval(0, 18, 490, 550, 190, 90).line(0, 18, 640, 520, 730, 400, 800, 400).line(2, 30, 800, 402, 870, 412).line(0, 20, 470, 520, 380, 340, 560, 500).done();

// ------------------------------------------------------------ scenery
let H: number[] = [], plane: THREE.Group, prop: THREE.Group, cart: THREE.Group, chair: THREE.Group, pilot: Puppet, cows: Puppet[][] = [], lanes: Lane[] = [], hayLanes: Lane[] = [], churchLane: Lane, clouds: THREE.Mesh;
let sc = 1.5, gx = 4, wide = 16, planeL = 20, hayW = 5;
const SPIRE = 13, HAY = 2.7;

/** fields seen from a great height: a patchwork blanket somebody dropped */
function quilt(cols: string[], line: string, water: string, seed: number): THREE.Mesh {
  const c = document.createElement('canvas'); c.width = c.height = 1024; const g = c.getContext('2d')!; let s = seed * 97;
  const r = () => { s = (s * 16807) % 2147483647; return s / 2147483647; }; for (let i = 0; i < 9; i++) r();
  g.fillStyle = cols[0]!; g.fillRect(0, 0, 1024, 1024);
  const nx = 11, ny = 15, P: [number, number][][] = Array.from({ length: ny + 1 }, (_, j) => Array.from({ length: nx + 1 }, (_, i) => [(i / nx) * 1024 + (r() - 0.5) * 46, (j / ny) * 1024 + (r() - 0.5) * 34] as [number, number]));
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    const q = [P[j]![i]!, P[j]![i + 1]!, P[j + 1]![i + 1]!, P[j + 1]![i]!]; g.save(); g.beginPath(); q.forEach(([x, y]) => g.lineTo(x, y)); g.closePath(); g.fillStyle = cols[Math.floor(r() * cols.length)]!; g.fill(); g.clip();
    if (r() < 0.55) { g.strokeStyle = r() < 0.5 ? 'rgba(255,255,255,.28)' : 'rgba(60,40,10,.13)'; g.lineWidth = 4; const a = r() * 3; for (let k = -12; k < 12; k++) { const x = q[0]![0] + 46, y = q[0]![1] + 34, dx = Math.cos(a), dy = Math.sin(a); g.beginPath(); g.moveTo(x - dy * k * 11 - dx * 200, y + dx * k * 11 - dy * 200); g.lineTo(x - dy * k * 11 + dx * 200, y + dx * k * 11 + dy * 200); g.stroke(); } }
    g.restore(); g.strokeStyle = line; g.lineWidth = 5; g.beginPath(); q.forEach(([x, y]) => g.lineTo(x, y)); g.closePath(); g.stroke();
  }
  g.strokeStyle = water; g.lineWidth = 26; g.lineCap = g.lineJoin = 'round'; g.beginPath(); for (let i = 0; i <= 24; i++) g.lineTo((i / 24) * 1024, 640 + Math.sin(i * 0.5 + seed) * 70 - i * 6); g.stroke();
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  const m = new THREE.Mesh(new THREE.PlaneGeometry(520, 420), new THREE.MeshStandardMaterial({ map: t, roughness: 1 })); m.rotation.x = -Math.PI / 2; m.receiveShadow = true; return m;
}
/** a sea of cloud, painted scallop by scallop */
function billows(): THREE.CanvasTexture {
  const c = document.createElement('canvas'); c.width = c.height = 1024; const g = c.getContext('2d')!; g.fillStyle = '#fff3ea'; g.fillRect(0, 0, 1024, 1024);
  for (let j = 0; j < 52; j++) for (let i = -1; i < 26; i++) { const x = i * 42 + (j % 2) * 21 + Math.sin(i * 7 + j * 3) * 9, y = j * 21 + Math.cos(i * 5 + j) * 6; g.beginPath(); g.arc(x, y, 24 + Math.sin(i * 3 + j * 5) * 6, 0, 7); g.fillStyle = ['#fff7f0', '#ffe9db', '#fffaf5', '#ffdfce'][(i * 3 + j * 5 + 40) % 4]!; g.fill(); g.strokeStyle = 'rgba(196,140,124,.5)'; g.lineWidth = 2.5; g.stroke(); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}
function house(w: number, h: number, wall: string, roof: string): THREE.Group {
  const g = new THREE.Group(); g.add(slab(w, h, w * 0.8, wall, { raw: true }));
  const r = cutShape([-w * 0.62, 0, w * 0.62, 0, 0, w * 0.55], w * 0.95, roof); r.position.set(0, h, -w * 0.475); g.add(r);
  const d = slab(w * 0.2, h * 0.55, 0.1, TINT.ink, { raw: true }); d.position.z = w * 0.4; g.add(d);
  for (const s of [-1, 1]) { const q = slab(w * 0.18, w * 0.18, 0.1, '#ffe08a', { raw: true }); q.position.set(s * w * 0.3, h * 0.5, w * 0.4); g.add(q); } return g;
}
function buildPlane(L: number): THREE.Group {
  const g = new THREE.Group(), red = '#d8392f', D = 5.4;
  const body = slab(L, 3, D, red, { raw: true }); body.position.y = -3; g.add(body);
  const roof = slab(L + 0.3, 0.25, D + 0.3, TINT.cream); roof.position.y = -0.25; g.add(roof);
  const side = poster(Math.min(L * 0.8, 17), 1.7, (c, W, Q) => { c.fillStyle = TINT.cream; c.fillRect(0, 0, W, Q); letter(c, 'WHEEZY JET', W / 2, Q * 0.55, W * 0.9, Q * 0.8, { font: 'Abril, Georgia, serif', weight: 400, colour: '#24305e' }); }, { px: 50 }); side.position.set(0, -2.35, D / 2 + 0.05); g.add(side);
  const nose = slab(4.6, 2.2, D * 0.9, '#c43027', { raw: true }); nose.position.set(L / 2 + 2.2, -3, 0); g.add(nose);
  const cone = new THREE.Mesh(new THREE.CylinderGeometry(0.6, 1.5, 1.6, 20), paint(TINT.gold)); cone.rotation.z = -Math.PI / 2; cone.position.set(L / 2 + 5.2, -1.9, 0); cone.castShadow = true; g.add(cone);
  prop = new THREE.Group(); for (let i = 0; i < 3; i++) { const b = slab(0.2, 3.1, 0.7, TINT.card); b.rotation.x = (i / 3) * Math.PI * 2; prop.add(b); } prop.position.set(L / 2 + 6.1, -1.9, 0); g.add(prop);
  const glass = slab(0.2, 1.3, D * 0.7, '#bfe8f2', { raw: true }); glass.position.set(L / 2 + 3.6, -0.8, 0); g.add(glass);
  const fin = cutShape([0, 0, 3.6, 0, 0.6, 4.2, -1.4, 4.2], 0.35, TINT.gold); fin.position.set(-L / 2 - 0.4, -0.2, -D / 2 + 0.3); g.add(fin);
  const tail = slab(4.6, 1.9, D * 0.8, '#c43027', { raw: true }); tail.position.set(-L / 2 - 2, -2.3, 0); g.add(tail);
  const wing = slab(5.4, 0.35, 19, TINT.gold); wing.position.set(L * 0.08, -3.4, 0); g.add(wing);
  // repairs
  for (const [x, y, a] of [[-L * 0.44, -1.1, 0.3], [L * 0.45, -2.3, -0.4]] as const) for (const q of [0, Math.PI / 2]) { const t = slab(1.5, 0.42, 0.06, '#e9c39a', { raw: true }); t.position.set(x, y, D / 2 + 0.1); t.rotation.z = a + q; g.add(t); }
  for (const s of [-1, 1]) { const wh = new THREE.Mesh(new THREE.CylinderGeometry(0.8, 0.8, 0.5, 20), paint(TINT.ink)); wh.rotation.x = Math.PI / 2; wh.position.set(s * L * 0.3, -4.2, D / 2 - 0.4); g.add(wh); }
  return g;
}
function buildCart(w: number): THREE.Group {
  const g = new THREE.Group(), b = slab(w, 1.1, 3.4, '#a9744a'); b.position.y = 0.8; g.add(b);
  const hay = new THREE.Mesh(new THREE.SphereGeometry(1, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2), paint('#f0c64a')); hay.scale.set(w * 0.52, 1.1, 1.9); hay.position.y = 1.75; hay.castShadow = hay.receiveShadow = true; g.add(hay);
  for (let i = 0; i < 34; i++) { const s = slab(0.07, 0.9, 0.07, i % 2 ? '#ffe08a' : '#d9a62e', { raw: true }), a = i * 2.4, q = Math.sqrt(i / 34); s.position.set(Math.cos(a) * q * w * 0.5, 2.55 - q * q * 0.8, Math.sin(a) * q * 1.7); s.rotation.set(Math.sin(i * 7) * 0.8, 0, Math.cos(i * 5) * 0.9); g.add(s); }
  for (const x of [-1, 1]) { const h = new THREE.Group(); h.name = 'wheel'; const c = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 0.95, 0.25, 22), paint('#7a4f2c')); c.rotation.x = Math.PI / 2; h.add(c); const k = slab(1.5, 0.18, 0.06, TINT.gold, { raw: true }); k.position.set(0, -0.09, 0.14); h.add(k); h.position.set(x * w * 0.32, 0.95, 1.85); g.add(h); }
  return g;
}
function buildChute(col: string): { all: THREE.Group; dome: THREE.Object3D; pants: THREE.Object3D } {
  const all = new THREE.Group(), dome = new THREE.Group(), pants = new THREE.Group(), n = 10, strings: THREE.BufferGeometry[] = [], braces: THREE.BufferGeometry[] = [], up = new THREE.Vector3(0, 1, 0);
  const line = (x0: number, y0: number, z0: number, x1: number, y1: number, to: THREE.BufferGeometry[]) => { const d = new THREE.Vector3(x1 - x0, y1 - y0, -z0), c = new THREE.CylinderGeometry(0.024, 0.024, d.length(), 4); c.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(up, d.normalize())); c.translate((x0 + x1) / 2, (y0 + y1) / 2, z0 / 2); to.push(c); };
  const gores = Array.from({ length: n }, (_, i) => { const q = new THREE.SphereGeometry(1.75, 3, 7, (i / n) * Math.PI * 2, (Math.PI * 2) / n + 0.01, 0, Math.PI * 0.46), c = new THREE.Color(i % 2 ? '#fffaf0' : col), a = new Float32Array(q.attributes.position!.count * 3); for (let k = 0; k < a.length; k += 3) a.set([c.r, c.g, c.b], k); q.setAttribute('color', new THREE.BufferAttribute(a, 3)); if (i % 2) line(Math.sin((i / n) * 6.283) * 1.72, 0.22, Math.cos((i / n) * 6.283) * 1.72, i < n / 2 ? 0.45 : -0.45, -1.7, strings); return q; });
  const top = new THREE.Mesh(mergeGeometries(gores), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, side: THREE.DoubleSide })); top.scale.y = 0.8; top.castShadow = true; dome.add(top, new THREE.Mesh(mergeGeometries(strings), paint(TINT.ink)));
  pants.add(cutShape([-1.35, 1.5, 1.35, 1.5, 1.95, -0.35, 0.5, -0.75, 0, 0.35, -0.5, -0.75, -1.95, -0.35], 0.12, col));
  const band = slab(2.8, 0.3, 0.2, '#fffaf0', { raw: true }); band.position.set(0, 1.3, 0.06); pants.add(band);
  pants.add(new THREE.Mesh(mergeGeometries(([[-0.9, 0.7], [0.1, 0.8], [0.95, 0.5], [-1.2, -0.1], [1.25, -0.15], [-0.4, 0.2]] as const).map(([x, y]) => new THREE.CircleGeometry(0.2, 14).translate(x, y, 0.14))), paint('#fffaf0')));
  for (const s of [-1, 1]) { line(s * 1.8, -0.4, 0, s * 0.45, -1.7, braces); line(s * 0.6, -0.7, 0, s * 0.45, -1.7, braces); }
  pants.add(new THREE.Mesh(mergeGeometries(braces), paint(TINT.ink))); all.add(dome, pants); all.visible = false; return { all, dome, pants };
}
/** the replay looks for a clear view with rays: people go into the ground here, so the ground must not count as in the way */
const noRay = (o: THREE.Object3D) => { o.traverse(q => { q.raycast = () => {}; }); return o; };
const sheets = new Map<string, THREE.MeshStandardMaterial>();
function sheet(hex: string) { let m = sheets.get(hex); if (!m) { m = new THREE.MeshStandardMaterial({ color: hex, roughness: 0.9, side: THREE.DoubleSide }); m.userData.keep = true; sheets.set(hex, m); } return m; }

const heightAt = (H0: number, v: number, t: number) => (t <= 0 ? H0 : H0 - v * (t - TAU * (1 - Math.exp(-t / TAU))));
const metres = (h: number) => (h < 9.95 ? h.toFixed(1) : String(Math.round(h)));
const SPEED = [14.5, 15.5, 17.5];

const chute: Round = {
  id: 'chute', name: 'Geronimo!', how: 'Open your parachute. As late as you dare.', mood: 'nerve', thumb: 'btn', min: 2, max: 40, secs: 62, music: 'nerve', light: 'day',
  lines: {
    'chute.title': [{ w: 'R', t: 'Gravity. The oldest judge of all.' }, { w: 'D', t: 'I packed the parachutes myself. Mostly.' }, { w: 'R', t: 'The aeroplane is perfectly safe. Leaving it is not.' }, { w: 'D', t: 'Is that plane made of cereal boxes?' }],
    'chute.go': [{ w: 'R', t: 'Everybody off, please.' }, { w: 'R', t: 'This is your stop.' }, { w: 'D', t: 'Do not look down! Oh. They looked down.' }, { w: 'D', t: 'Has anybody seen the floor?' }],
    'chute.church': [{ w: 'R', t: 'Directly above the church: {p}.' }, { w: 'D', t: 'That steeple looks terribly pointy.' }, { w: 'R', t: 'Do mind the steeple, {p}.' }],
    'chute.pilot': [{ w: 'D', t: 'Reginald, who is flying the plane?' }, { w: 'D', t: 'Reginald! You are the pilot!' }, { w: 'D', t: 'Should you not be up there, Reginald?' }],
    'chute.splat': [{ w: 'R', t: '{p} has made a hole.' }, { w: 'R', t: 'That is a very accurate hole, {p}.' }, { w: 'D', t: 'The shoes survived!' }, { w: 'R', t: 'The parachute goes above you, {p}.' }, { w: 'D', t: 'Oh, look at the little legs!' }],
    'chute.many': [{ w: 'R', t: 'The lawn is ruined.' }, { w: 'D', t: 'So many shoes, Reginald!' }, { w: 'R', t: 'We appear to have planted them.' }],
    'chute.hay': [{ w: 'R', t: 'No parachute. Hay. Full marks.' }, { w: 'D', t: 'The hay! They landed in the hay!' }, { w: 'R', t: 'Nobody is that lucky, {p}.' }],
    'chute.spire': [{ w: 'D', t: 'Somebody fetch a very long ladder.' }, { w: 'R', t: 'The new weathercock is {p}.' }, { w: 'R', t: 'It tells the time and the weather now.' }],
    'chute.crash': [{ w: 'R', t: 'That was a rental.' }, { w: 'R', t: 'Nobody saw that.' }, { w: 'D', t: 'So that is who was flying the plane.' }],
  },

  set(g) {
    const n = g.players.length, w = g.world, rows = n <= 8 ? 1 : n <= 18 ? 2 : 3, per = Math.ceil(n / rows);
    sc = n <= 4 ? 2 : n <= 8 ? 1.75 : n <= 18 ? 1.5 : 1.3; gx = sc * 2.45; wide = per * gx; planeL = wide + 2; hayW = Math.max(5.4, gx * (n > 14 ? 2.1 : 1.3)); H = [112, 124, 138];
    lanes = []; for (let i = 0; i < n; i++) { const row = Math.floor(i / per), inRow = Math.min(per, n - row * per), k = i % per; const px = (k - (inRow - 1) / 2) * gx + (rows > 1 && inRow === per ? (row % 2 ? gx * 0.25 : -gx * 0.25) : 0); lanes.push({ row, px, x: px * (1 + (row * 6 * 1.366) / Math.max(wide + 7, 30)), z: 2 - row * 6 }); }
    const front = lanes.filter(l => l.row === 0), hl = g.rng.pick(front.length > 2 ? front.slice(1, -1) : front); hayLanes = front.filter(l => Math.abs(l.x - hl.x) < hayW * 0.45);
    const lastRow = lanes.filter(l => l.row === rows - 1); churchLane = [...lastRow].sort((a, b) => Math.abs(a.x) - Math.abs(b.x))[0]!;

    const tree = w.prop(TREE, 8, 0, -100, 0, { still: true }), goose = w.prop(GOOSE, 2.2, 0, -100, 0), cloud = w.prop(CLOUD, 6, 0, -100, 0, { still: true }); clouds = cloud.mesh;
    (cloud.mesh.material as THREE.MeshStandardMaterial).emissive.set('#ffffff'); (cloud.mesh.material as THREE.MeshStandardMaterial).emissiveIntensity = 0.4;
    const copy = (m: THREE.Mesh, x: number, y: number, z: number, s: number, shade = true) => { const c = m.clone(); c.position.set(x, y, z); c.scale.setScalar(s); c.customDepthMaterial = m.customDepthMaterial; c.castShadow = shade; w.set.add(c); return c; };
    cows = [];
    const looks = [
      { near: '#8fcf6f', fields: ['#a8d98a', '#c5dc7c', '#8fc873', '#e3d27c', '#b7e09a', '#d8b56c'], line: '#6da65a', water: '#7cc6e0', hills: ['#a9d9b0', '#86c98a'] },
      { near: '#c98f58', fields: ['#d9a066', '#e8b878', '#c58a5a', '#b9786a', '#e6c088', '#a98a6a'], line: '#9a6547', water: '#e9a0a0', hills: ['#d99a8a', '#b97a78'] },
      { near: '#e6f1fd', fields: ['#eaf3ff', '#dcebfa', '#cfe2f5', '#f1f4fa', '#c6dcf0'], line: '#b9cddd', water: '#a9d4ea', hills: ['#dbe9f4', '#c3d9ea'] },
    ];
    looks.forEach((k, s) => {
      const X = s * GAP, q = quilt(k.fields, k.line, k.water, s + 3); w.add(q, X, -0.12, -150);
      const near = disc(1, 0.3, k.near, 48); near.scale.set(wide * 0.75 + 16, 1, 34); w.add(near, X, 0, 10); noRay(near); noRay(q);
      w.add(hill(560, 30, k.hills[0]!, s + 2, 5), X, -1, -338); w.add(hill(560, 17, k.hills[1]!, s + 7, 7), X, -1, -318);
      // a target nobody will hit
      if (s < 2) [['#e5342b', 7], ['#fffaf0', 4.8], ['#e5342b', 2.6]].forEach(([c, r], i) => { const d = disc(r as number, 0.05, c as string, 40); d.castShadow = false; noRay(d); w.add(d, X, 0.04 + i * 0.03, -2); });
      for (let i = 0; i < 26; i++) { const a = g.rng.range(-1, 1), z = -24 - g.rng.next() ** 1.5 * 190, x = a * (wide * 0.7 + 14 - z * 0.75); copy(tree.mesh, X + x, -0.1, z, g.rng.range(0.7, 1.25)); }
      for (const e of [-1, 1]) for (let i = 0; i < 2; i++) copy(tree.mesh, X + e * (wide * 0.5 + 10 + i * 6), -0.1, -9 - i * 5, 0.9 + i * 0.2);
      // things to fall past
      for (let i = 0; i < 16; i++) { const e = i % 2 ? 1 : -1, y = 30 + (i / 16) * (H[s]! - 30); if (s === 1 && y < 60) continue; copy(clouds, X + e * g.rng.range(wide * 0.4, wide * 0.9 + 14), y, g.rng.range(-34, -12), g.rng.range(0.7, 1.7), false); }
      const herd: Puppet[] = []; for (const e of [-1, 1]) { const c = w.extra(COW, s === 1 ? '#ffc61a' : '#1d1a26', 256); c.scale = 1.7; c.place(X + e * (wide * 0.5 + 4.5), 0, -5); c.face = -e; herd.push(c); } cows.push(herd);
    });

    // one: farm, bunting, a barn
    { const b = house(9, 5, '#c8483a', '#7a4f2c'); w.add(b, -wide * 0.5 - 11, 0, -20); for (let i = 0; i < 5; i++) w.add(house(5, 3, i % 2 ? '#fff0d0' : '#f3a5b5', i % 2 ? '#d8392f' : '#6a3b73'), -60 + i * 31, 0, -52 - (i % 3) * 16);
      const y = 6; for (const x of [-1, 1]) w.add(slab(0.22, y, 0.22, TINT.paper, { raw: true }), x * (wide * 0.5 + 3), 0, -15); w.add(bunting([-wide * 0.5 - 3, y, -15], [wide * 0.5 + 3, y, -15], 18)); }
    cart = buildCart(hayW); w.add(cart, -90, 0, hl.z); cart.userData.to = hl.x;
    const vee: THREE.Mesh[] = []; for (let i = 0; i < 5; i++) vee.push(copy(goose.mesh, 0, 74 - Math.abs(i - 2) * 1.6, -9 - Math.abs(i - 2), 1.3, false)); w.every((_, t) => vee.forEach((v, i) => { v.position.x = ((t * 5 + 200) % 120) - 60 - Math.abs(i - 2) * 3.4; v.position.y += Math.sin(t * 7 + i) * 0.01; }));

    // two: pumpkins and a floor of cloud
    for (let i = 0; i < 26; i++) { const e = i % 2 ? 1 : -1, r = g.rng.range(0.5, 1.2), m = new THREE.Mesh(new THREE.SphereGeometry(r, 12, 8), paint('#f0862a')); m.scale.y = 0.75; m.castShadow = true; w.add(m, GAP + e * g.rng.range(wide * 0.5 + 3, wide * 0.5 + 16), r * 0.6, g.rng.range(-18, -6)); const st = slab(0.15, 0.5, 0.15, '#58a552', { raw: true }); w.add(st, m.position.x, r * 1.3, m.position.z); }
    for (let i = 0; i < 4; i++) w.add(house(6, 3.4, '#8a5a6a', '#5a3550'), GAP - 48 + i * 30, 0, -48 - (i % 2) * 20);
    const deck = new THREE.Mesh(new THREE.PlaneGeometry(520, 460), new THREE.MeshStandardMaterial({ map: billows(), emissive: '#ffd9c4', emissiveIntensity: 0.18, roughness: 1, side: THREE.DoubleSide })); deck.rotation.x = -Math.PI / 2; w.add(deck, GAP, DECK, -140);
    for (let i = 0; i < 44; i++) { const z = -8 - i * 4, x = g.rng.range(-1, 1) * (wide * 0.6 + 20 - z * 0.6); copy(clouds, GAP + x, DECK - 1.6, z, g.rng.range(1.3, 2.6), false); }

    // three: the village in the snow, with a church exactly where nobody wants one
    { const X = 2 * GAP + churchLane.x, z = churchLane.z, t = slab(3.6, 7, 3.6, TINT.stone, { raw: true }); w.add(t, X, 0, z); const s = new THREE.Mesh(new THREE.ConeGeometry(2.9, SPIRE - 7, 4), paint('#5f7ea6')); s.rotation.y = Math.PI / 4; s.castShadow = true; w.add(s, X, 7 + (SPIRE - 7) / 2, z);
      const f = new THREE.Mesh(new THREE.CircleGeometry(1, 28), paint(TINT.paper)); w.add(f, X, 5.4, z + 1.83); for (const a of [0.4, 2.3]) { const q = slab(0.14, 0.75, 0.05, TINT.ink, { raw: true }); q.rotation.z = a; w.add(q, X, 5.4, z + 1.86); }
      const door = slab(1.3, 2.3, 0.1, '#7a4f2c', { raw: true }); w.add(door, X, 0, z + 1.8);
      w.add(slab(7, 4, 9, '#ddd5c8', { raw: true }), X, 0, z - 6.4); const r = cutShape([-4.2, 0, 4.2, 0, 0, 3.4], 9.6, '#5f7ea6'); w.add(r, X, 4, z - 11.2);
      const c = ['#f3a5b5', '#fff0d0', '#a9dfc4', '#f5b52e', '#c8483a']; for (let i = 0; i < 12; i++) { const e = i % 2 ? 1 : -1, far = Math.floor(i / 2); const m = house(5.4, 3.4, c[i % 5]!, '#ffffff'); w.add(m, 2 * GAP + e * (wide * 0.5 + 9 + far * 5), 0, -13 - far * 13); } }

    plane = buildPlane(planeL); for (let i = 1; i < rows; i++) { const s = slab(planeL - 0.6, STEP * i, 1.7, i % 2 ? '#e9c78e' : TINT.cream); s.position.set(0, 0, 1.6 - i * 1.7); plane.add(s); } w.set.add(plane); pilot = w.extra(REGINALD, '#1d1a26'); pilot.scale = 1.6; pilot.mood = 'sit';
    chair = new THREE.Group(); { const c = '#8d1f3c', s = slab(3, 0.9, 2.2, c, { raw: true }); chair.add(s); const b = slab(3, 3.4, 0.6, c, { raw: true }); b.position.z = -1.1; chair.add(b); for (const e of [-1, 1]) { const a = slab(0.6, 1.7, 2.2, '#a52a4b', { raw: true }); a.position.x = e * 1.5; chair.add(a); } } chair.visible = false; w.set.add(chair);
    w.every(dt => { prop.rotation.x += dt * 24; });
    g.players.forEach((p, i) => { const u = w.puppet(p); u.scale = sc; u.place(lanes[i]!.x, H[0]! + 3, 0); }); plane.position.set(0, H[0]! + 3, 0);
    w.look({ x: 0, y: H[0]! + 9, z: 40, lx: 0, ly: H[0]! + 3, lz: 0, fov: 42 }, 0); w.spread(wide * 0.6 + 14);
  },

  async play(g) {
    const w = g.world, n = g.players.length, ROOF = 3, js: Jumper[] = [], eggs: Egg[] = [], pools: Lane[] = [...lanes], rows = Math.max(...lanes.map(l => l.row)) + 1;
    let jump = 0, X = 0, H0 = H[0]! + ROOF, v = SPEED[0]!, drop = Infinity, T = Infinity, mode: 'ride' | 'fall' | 'ground' | 'free' = 'ride', planeGone = 0, gust = 0;
    const eggGeo = new THREE.SphereGeometry(0.36, 12, 10), eggMat = sheet('#fff6e0');

    // ---- everybody's equipment
    for (const p of g.players) {
      const u = w.puppet(p), c = buildChute(p.c); w.set.add(c.all); noRay(c.all);
      const hole = new THREE.Mesh(new THREE.PlaneGeometry(u.w, u.h), new THREE.MeshBasicMaterial({ map: u.cut.texture, color: '#2b1a12', alphaTest: 0.42 })); hole.rotation.x = -Math.PI / 2; hole.visible = false; w.set.add(hole); noRay(hole);
      js.push({ p, u, lane: lanes[0]!, phase: 'ride', y: H0, vy: 0, surf: 0, hit: Infinity, h: null, ok: false, min: 4.2 / p.body.drag, chute: c.all, dome: c.dome, pants: c.pants, hole, open: 0, at: 0, popAt: 0, shown: false, total: 0, depth: 0, low: Infinity, log: [], eggAt: 0, eggedAt: 0, wob: g.rng.range(0, 6) });
    }
    const of = new Map(js.map(j => [j.p, j]));
    const buried = (j: Jumper) => -((j.u.legLen * 0.86 + j.u.h * 0.42) * 2 - j.u.legLen * 0.75 - 0.4) * j.u.scale;

    // parachutes and holes hang on the puppets alone, so a replay shows them correctly too
    w.every((dt, t) => {
      for (const j of js) {
        const u = j.u, up = u.mood === 'float' && u.visible; j.open = up ? Math.min(1, j.open + dt * 7) : 0; j.chute.visible = up;
        if (up) { const k = j.open * (1 + Math.sin(j.open * Math.PI) * 0.45); j.chute.position.set(u.x, u.y + u.tall + 0.95 * sc, u.z - 0.1); j.chute.scale.set(k * sc, Math.max(0.05, j.open) * sc, k * sc); j.chute.rotation.z = Math.sin(t * 1.7 + j.wob) * 0.12; j.dome.rotation.y = j.wob; }
        const down = Math.abs(u.spin) > 2.6 && u.y < -0.4; j.hole.visible = down; if (down) { j.hole.position.set(u.x, 0.17, u.z + 0.15); const k = u.scale * 1.12; j.hole.scale.set(k, k * 1.25, k); }
      }
    });
    // wind you can see
    const streaks = new THREE.InstancedMesh(new THREE.BoxGeometry(0.05, 3.4, 0.02), new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.55 }), 46), so = new THREE.Object3D(), sp = Array.from({ length: 46 }, () => [g.rng.range(-1, 1), g.rng.next(), g.rng.range(-8, 9)] as [number, number, number]); streaks.frustumCulled = false; w.set.add(streaks); noRay(streaks);
    w.every(dt => { streaks.visible = gust > 0.02 && !w.replaying; if (!streaks.visible) return; const c = w.shot; sp.forEach((s, i) => { s[1] = (s[1] + dt * 1.5) % 1; so.position.set(c.lx + s[0] * (wide * 0.6 + 8), c.ly - 18 + s[1] * 40, s[2]); so.scale.set(1, gust, 1); so.updateMatrix(); streaks.setMatrixAt(i, so.matrix); }); streaks.instanceMatrix.needsUpdate = true; });

    // ---- the tap
    const mean = ['Drop eggs on them!', 'Tap tap tap'];
    g.onInput = (p, i) => {
      const j = of.get(p); if (!j) return;
      if (p.pad?.k === 'btn' && p.pad.mode === 'once') {
        if (i.v !== 1 || j.h !== null || (j.phase !== 'fall' && j.phase !== 'dive')) return;
        const h = heightAt(H0, v, i.t! / 1000 - drop) - j.surf; j.h = Math.max(0, h); j.ok = h >= j.min;
        if (!j.ok) { g.fx(p, { m: 'TOO LATE!', sub: 'Oh dear', v: [30, 20, 30], ms: 700 }); return; }
        j.phase = 'open'; j.at = g.now; j.vy = 11; j.y = Math.max(j.y, j.surf + 0.6); j.u.mood = 'float'; j.u.spin = 0; j.u.punch(0.5); j.u.visible = true; j.pants.visible = g.rng.chance(0.3); j.dome.visible = !j.pants.visible;
        g.play('pop', { vol: 0.5, pan: j.u.x / 40 }); g.play('whoosh', { vol: 0.5, rate: 1.3, pan: (j.u.x - X) / 24 }); w.bits.burst('paper', j.u.x, j.y + 3, j.u.z, 6, { colours: [p.c, '#fffaf0'], speed: 4 }); if (n <= 12 || h < 12) w.tag(j.u, `${p.name} ${metres(h)} m`, { c: p.c, secs: 6, size: n > 12 ? 0.8 : 1 });
        if (h > 55) g.moment(p, 0.5);
        g.fx(p, { m: metres(h) + ' metres!', sub: j.pants.visible ? 'Those are pants' : h < 9 ? 'Nerves of steel' : h < 22 ? 'Brave enough' : h < 55 ? 'A bit early' : 'You will be up there for days', f: p.c, v: [80, 40, 30], s: h < 14 ? 'win' : 'pop', ms: 1500 });
        g.pad(p, { k: 'btn', mode: 'tap', label: 'EGG THEM!', sub: mean[0], tone: '#d79a1c', note: `You opened at ${metres(h)} metres` });
      } else if (p.taps > 0) {
        p.taps = 0; if (g.now < j.eggAt) return;
        if (j.phase === 'open' || j.phase === 'land' || j.phase === 'hay') {
          j.eggAt = g.now + (n > 14 ? 0.8 : 0.45); if (eggs.length > 16) return; const near = js.filter(q => q !== j && (q.phase === 'fall' || (mode === 'ground' && (q.phase === 'stuck' || q.phase === 'spire' || q.phase === 'land')))); if (!near.length) { j.u.punch(0.25); return; }
          const to = [...near].sort((a, b) => Math.abs(a.u.x - j.u.x) + Math.abs(a.u.z - j.u.z) - Math.abs(b.u.x - j.u.x) - Math.abs(b.u.z - j.u.z))[g.rng.int(0, Math.min(2, near.length - 1))]!, o = new THREE.Mesh(eggGeo, eggMat); o.scale.y = 1.3; o.castShadow = true; w.set.add(o); eggs.push({ o, by: j, to, t: 0, x: clamp(j.u.x, to.u.x - 5, to.u.x + 5), y: 15, z: to.u.z }); g.play('squeak', { vol: 0.25, rate: 1.4 }); j.u.punch(-0.2);
        } else if (j.phase === 'stuck' || j.phase === 'spire') { j.eggAt = g.now + 0.18; j.u.jolt(g.rng.range(-0.5, 0.5)); j.u.punch(0.3); w.bits.burst('dot', j.u.x, j.surf + 0.6, j.u.z + 0.6, 3, { colours: jump === 2 ? ['#ffffff', '#cfe0ee'] : ['#7a4f2c', '#a9744a'], speed: 3, up: 5, size: 0.3, floor: 0 }); g.play('squeak', { vol: 0.3 }); }
      }
    };

    // ---- falling, floating, sticking
    const fy = () => heightAt(H0, v, g.now - drop);
    let shotY = H0, dive = 0, skyline = 20;
    g.during(dt => {
      // everybody has opened already: no need to watch an empty sky, hurry down
      if (mode === 'fall' && g.now > drop + 1.5 && g.now < T - 1 && !js.some(j => j.phase === 'fall')) { drop -= dt * 3; T -= dt * 3; }
      const y = fy(), falling = g.now >= drop;
      for (const j of js) {
        const u = j.u, L = j.lane; u.vx = u.vz = 0;
        if (j.phase === 'ride') { j.y = plane.position.y + L.row * STEP; u.x = X + L.px; u.z = 1.6 - L.row * 1.7; u.mood = g.now > drop - 0.6 ? 'freeze' : 'idle'; u.spin = Math.sin(g.now * 9 + L.x) * 0.03; if (g.now > drop - 0.6) j.y = H0 + L.row * STEP; }
        if (j.phase === 'fall') {
          const k = smooth((g.now - drop) / 1.3); j.y = y + (1 - k) * L.row * STEP; u.mood = 'flail'; u.z = lerp(1.6 - L.row * 1.7, L.z, k); u.x = X + lerp(L.px, L.x, k); j.vy = -v; const above = y - j.surf;
          u.spin = above < j.min + 0.6 ? damp(u.spin, L.x > 0 ? -Math.PI : Math.PI, 26, dt) : Math.sin((g.now - drop) * 2.3 + j.wob) * 0.42 * k; u.face = Math.sin(j.wob + (g.now - drop) * 0.8) > 0 ? 1 : -1;
          if (above <= 0) { j.phase = 'dive'; j.hit = g.now; j.shown = false; impact(j); }
        } else if (j.phase === 'open') {
          j.vy = damp(j.vy, -(mode === 'ground' ? 6.5 : 3), 3.2, dt); j.y += j.vy * dt; u.spin = Math.sin(g.now * 1.8 + j.wob) * 0.14; u.x = X + L.x + Math.sin(g.now * 1.1 + j.wob) * 0.5; if (j.surf > 0) { u.x += smooth((g.now - j.at) / 1.4) * gx * 0.55; u.z = damp(u.z, L.z + 3.4, 2, dt); }
          if (mode === 'ground' && g.now > T + 0.5 && j.y > skyline + 4.5) { j.y = skyline + ((j.at * 7.7) % 1) * 4; u.place(u.x, j.y, u.z); }
          if (j.y <= 0) { j.y = 0; j.phase = 'land'; u.mood = j.h! < 12 ? 'cheer' : 'idle'; u.spin = 0; u.punch(-0.35); w.bits.burst('paper', u.x, 3, u.z, 8, { colours: [j.p.c, '#fffaf0'], speed: 3 }); w.bits.burst('puff', u.x, 0.3, u.z + 0.3, 3); g.play('land', { vol: 0.4 }); }
        } else if (j.phase === 'dive') {
          j.y = Math.max(j.surf + buried(j) - 1.35 * sc, j.y - v * 1.6 * dt); u.spin = L.x > 0 ? -Math.PI : Math.PI; if (g.now > j.hit + GRACE && !j.shown) { j.shown = true; settle(j); }
        } else if (j.phase === 'stuck') {
          const rest = j.surf + buried(j); if (g.now > j.popAt) { if (j.vy !== 1) { j.vy = 1; g.play('pop', { vol: 0.6, rate: 0.8 + dive++ * 0.05 }); u.punch(0.4); } j.y = damp(j.y, rest, 16, dt); } u.mood = 'flail';
          if (j.surf === HAY && g.now > j.popAt + 1) { j.phase = 'hay'; j.y = HAY - 0.3; u.spin = 0; u.mood = 'cheer'; u.punch(0.7); w.bits.burst('paper', u.x, HAY + 1, u.z, 30, { colours: ['#f0c64a', '#ffe08a', '#d9a62e'], speed: 6, up: 8, floor: 0 }); g.play('boing'); g.play('cheer', { vol: 0.7 }); }
        } else if (j.phase === 'spire') { j.y = damp(j.y, SPIRE - 1.1 * sc, 14, dt); u.mood = 'flail'; u.spin = Math.sin((g.now - j.hit) * 3.4) * (0.5 + 1.1 * Math.exp(-(g.now - j.hit))); u.z = L.z + 0.4; }
        u.y = j.y; u.vy = j.phase === 'fall' ? -9 : clamp(j.vy, -4, 9);
      }
      // eggs
      for (const e of [...eggs]) { e.t += dt; const u = e.to.u, base = mode === 'ground' ? 0 : y; e.y -= (9 + e.t * 16) * dt; e.x = damp(e.x, u.x, 6, dt); const wy = mode === 'ground' ? e.y : base + e.y; e.o.position.set(e.x, wy, u.z + 0.3); e.o.rotation.z += dt * 7;
        const top = e.to.phase === 'stuck' ? 1.4 : u.y + u.tall * 0.85; if (wy <= top || e.t > 2.4) { e.o.removeFromParent(); eggs.splice(eggs.indexOf(e), 1); if (e.t <= 2.4) { w.bits.burst('splat', e.x, wy, u.z + 0.4, 4, { colours: ['#ffc61a', '#ffffff', '#fff3c4'], speed: 3, size: 0.6, life: 0.8 }); g.play('splat', { vol: 0.35, rate: 1.4 }); u.punch(-0.25); u.jolt(0.5); if (g.now > e.to.eggedAt) { e.to.eggedAt = g.now + 2.5; g.fx(e.to.p, { sub: e.by.p.name + ' egged you', m: 'SPLAT', v: [30], ms: 500 }); } } } }
      // aeroplane
      if (mode !== 'free') {
        if (g.now > drop - 0.6) planeGone += dt; else planeGone = 0;
        plane.position.set(X + planeGone * planeGone * 60 + planeGone * 14, H0 + Math.sin(g.now * 3.1) * 0.22 + planeGone * 3, 0); plane.rotation.z = Math.sin(g.now * 2.2) * 0.012 + Math.min(0.3, planeGone * 0.5);
        if (planeGone < 1.6 && g.rng.chance(dt * 7)) w.bits.burst('puff', plane.position.x + planeL / 2 + 3, plane.position.y - 0.5, 2.6, 2, { colours: ['#8d8794', '#b8b2bd'], speed: 2, dx: -2, size: 0.7 });
        if (!(jump === 2 && falling)) { pilot.place(plane.position.x + planeL / 2 + 1.6, plane.position.y - 1.6, 0.4); pilot.mood = 'sit'; pilot.visible = planeGone < 2; pilot.scale = 1.6; }
      }
      // Sir Reginald leaves the aeroplane the way he does everything: seated
      if (jump === 2 && falling) { const k = smooth((g.now - drop - 1.3) / 1.2), cy = Math.max(0, y + (1 - k) * 26), cx = X + wide * 0.5 + 3.2; chair.visible = k > 0; pilot.visible = k > 0; pilot.scale = 1.7; chair.position.set(cx, cy, 1); chair.rotation.z = cy > 0 ? Math.sin(g.now * 1.6) * 0.05 : 0; pilot.x = cx; pilot.y = cy + 0.75; pilot.z = 1.5; pilot.face = -1; pilot.mood = 'sit'; if (cy === 0 && !chair.userData.down) { chair.userData.down = 1; pilot.punch(-0.4); g.play('thud'); w.bits.burst('puff', cx, 0.4, 2.5, 8); } } else chair.visible = jump === 2 && g.now > drop;
      // hay cart
      if (jump === 0) { const t = clamp((T - 1.9 - g.now) / 6), cx = cart.userData.to + t * -46, was = cart.position.x; cart.position.x = cx; cart.position.y = Math.abs(Math.sin(cx * 1.7)) * 0.12 * (t > 0 ? 1 : 0); for (const o of cart.children) if (o.name === 'wheel') o.rotation.z -= (cx - was) / 0.95; }
      for (const c of cows[jump]!) if (mode !== 'ground') c.mood = y < 34 ? 'brace' : 'idle';
      // camera
      const half = Math.max(wide + 7 + (rows - 1) * 3 + (jump === 2 ? 9 : 0), 30), D = half / (2 * 0.384 * 1.78); skyline = D * 0.56 + 1.5;
      if (mode === 'ride' || mode === 'fall') {
        const b = falling ? smooth((g.now - drop) / 1.1) : 0, rd = Math.max((planeL + 15) / 1.366, 24), dd = lerp(rd, D, b), G = D * 0.2, want = y + sc * 1.7 - b * (D * 0.15), a = lerp(0.12, 0.33, b);
        shotY = falling ? G + 3 * Math.log(1 + Math.exp(Math.min(60, (want - G) / 3))) : H0 + 0.6;
        const cx = X + (falling ? (jump === 2 ? 2.6 * b : 0) : 1.6) ; w.look({ x: cx, y: shotY + Math.sin(a) * dd, z: Math.cos(a) * dd - (rows - 1) * 2 * b, lx: cx, ly: shotY, lz: -(rows - 1) * 2 * b, fov: 42 }, 0);
        gust = damp(gust, falling && y > 6 ? 1 : 0, 4, dt); if (falling && y > 0) w.shake(dt * 0.25);
      } else gust = damp(gust, 0, 10, dt);
    });

    function impact(j: Jumper) {
      const u = j.u, d = jump === 2 ? ['#ffffff', '#dbe9f4'] : jump === 1 ? ['#a9744a', '#e8b878'] : ['#a9744a', '#8fcf6f']; g.moment(j.p, j.surf === SPIRE ? 3 : j.h !== null ? 2 : 1.5);
      if (j.surf === SPIRE) { g.play('bell'); g.play('bell', { delay: 0.5, rate: 0.9 }); g.play('bell', { delay: 1, rate: 0.8 }); g.hit({ x: u.x, y: SPIRE, z: u.z + 1 }, 2, j.p.c); return; }
      if (j.surf === HAY) { w.bits.burst('paper', u.x, HAY, u.z + 1, 24, { colours: ['#f0c64a', '#ffe08a'], speed: 5, up: 9, floor: 0 }); g.play('paper'); g.play('thud', { vol: 0.5 }); return; }
      w.bits.burst('puff', u.x, 0.6, u.z + 0.8, n > 14 ? 7 : 12, { colours: [d[1]!, '#f3e6cd'], size: 0.95, speed: 5, life: 1.1 }); w.bits.burst('dot', u.x, 0.4, u.z + 0.5, 9, { colours: d, speed: 5, up: 11, size: 0.36, floor: 0.1 });
      g.play('thud', { rate: g.rng.range(0.7, 1.1) }); g.play('splat', { vol: 0.7 }); w.shake(n > 14 ? 0.22 : 0.4); w.hitstop(0.05);
    }
    /** the dust clears: nobody can be saved by a late message any more */
    function settle(j: Jumper) {
      const p = j.p, late = j.h !== null;
      if (j.surf === HAY) { j.phase = 'stuck'; j.vy = 0; j.popAt = g.now + 0.15; g.fx(p, { m: 'HAY!', sub: 'Full marks. Unbelievable.', f: '#f0c64a', v: [60, 40, 200], s: 'win', ms: 2000 }); g.pad(p, { k: 'btn', mode: 'tap', label: 'EGG THEM!', sub: mean[1], tone: '#d79a1c', note: 'You landed in the hay. Outrageous luck' }); return; }
      if (j.surf === SPIRE) { j.phase = 'spire'; g.fx(p, { m: 'DING DONG!', sub: 'You are on the church', f: '#5f7ea6', v: [200, 100, 200], s: 'hurt', ms: 1800 }); g.pad(p, { k: 'btn', mode: 'tap', label: 'WRIGGLE!', sub: 'A ladder is coming', tone: '#5f7ea6', note: 'You are now a weathercock' }); return; }
      j.phase = 'stuck'; j.vy = 0; j.u.scale = sc * 1.3; j.popAt = g.now + 0.25 + g.rng.next() * Math.min(1, n * 0.12); g.fx(p, { m: 'SPLAT!', sub: late ? `You opened at ${metres(j.h!)} metres` : 'You forgot the parachute', f: '#7a4f2c', v: [200, 50, 80], s: 'hurt', ms: 1800 });
      g.pad(p, { k: 'btn', mode: 'tap', label: 'WIGGLE!', sub: 'Show them your legs', tone: '#7a4f2c', note: late ? 'A tiny bit too late' : 'Next time, press the button' });
    }

    // ---- robots: some brave, some careful, some asleep
    g.botPlay = (p, dt, send) => {
      const j = of.get(p), b = p.bot!; if (!j || p.pad?.k !== 'btn') return false;
      if (p.pad.mode === 'once') {
        if (b.plan !== p.padId) { b.plan = p.padId; b.t = j.surf === HAY && g.rng.chance(b.skill * 0.7) ? -99 : g.rng.chance(0.06 + (1 - b.skill) * 0.08) ? -99 : j.min + g.rng.range(-2, 5.5) + (1 - b.nerve) ** 1.4 * 26 + g.rng.bell() * (1.2 - b.skill) * (jump === 1 ? 15 : 11); }
        if (j.phase === 'fall' && !p.done && b.t > -50 && fy() - j.surf <= b.t) send({ v: 1, t: g.ms }); return true;
      }
      b.t -= dt; if (b.t < 0 || b.t > 3) { b.t = g.rng.range(0.3, 1.6); send({ n: 1, t: g.ms }); } return true;
    };

    /** a cloud of paper goes past and everything behind it has changed */
    const wipe = async (change: () => void) => {
      const c = h('div', { style: 'position:absolute;top:-10%;left:0;width:150%;height:120%;transform:translateX(-120%);z-index:5;background:radial-gradient(circle at 0 50%,#fffaf0 70%,transparent 71%) left/calc(200*var(--u)) calc(260*var(--u)) repeat-y,radial-gradient(circle at 100% 50%,#fffaf0 70%,transparent 71%) right/calc(200*var(--u)) calc(260*var(--u)) repeat-y,linear-gradient(#fffaf0,#fffaf0) center/calc(100% - calc(390*var(--u))) 100% no-repeat' }); g.hud.layer.append(c); g.play('whoosh'); g.play('paper');
      let done = false; try { await g.loop((_, t) => { const k = clamp(t / 0.8); c.style.transform = `translateX(${lerp(-105, 72, k)}%)`; if (k > 0.5 && !done) { done = true; change(); } return k >= 1; }); } finally { c.remove(); }
    };

    // ---- three jumps
    const names = ['Jump one', 'Jump two', 'Last jump'], subs = ['Tap to open. Lower is better', 'Mind the cloud', 'Faster, and there is a church'];
    for (let turn = 0; turn < 3; turn++) {
      const setup = () => {
      jump = turn;
      X = jump * GAP; H0 = H[jump]! + ROOF; v = SPEED[jump]!; drop = Infinity; T = Infinity; planeGone = 0; mode = 'ride'; gust = 0; dive = 0;
      w.light((['day', 'dusk', 'day'] as const)[jump]!, { sky: ['#bfe8f2', '#ffc09a', '#a9d3ee'][jump], spread: wide * 0.6 + 16 });
      let deal = g.rng.shuffle(pools);
      if (jump === 2) { const boss = [...js].sort((a, b) => b.total - a.total)[0]!; deal = deal.filter(l => l !== churchLane); deal.splice(js.indexOf(boss), 0, churchLane); }
      js.forEach((j, i) => { const l = deal[i]!; j.lane = l; j.phase = 'ride'; j.h = null; j.ok = false; j.hit = Infinity; j.surf = jump === 0 && hayLanes.includes(l) ? HAY : jump === 2 && l === churchLane ? SPIRE : 0; j.u.visible = true; j.u.spin = 0; j.u.face = l.x > 0 ? -1 : 1; j.u.scale = sc; j.u.place(X + l.px, H0 + l.row * STEP, 1.6 - l.row * 1.7); w.untag(j.u); });
      for (const e of eggs.splice(0)) e.o.removeFromParent();
      };
      if (turn) await wipe(setup); else setup();
      w.tagAll(g.players, 12); g.play('rattle'); g.play('whoosh', { vol: 0.5 });
      g.pads({ k: 'btn', mode: 'once', label: 'WAIT...', sub: 'You are on an aeroplane', tone: '#d8392f', lock: true, note: names[jump] + ' of three' });
      g.hud.prompt(names[jump]!, subs[jump], true); g.sound.hurry(1 + jump * 0.07);
      const church = js.find(j => j.surf === SPIRE);
      if (church) { g.spot(church.p, church.p.name, 5); void g.say('chute.church', { p: church.p }).catch(() => {}); g.fx(church.p, { m: 'UH OH', sub: 'You are above the church', v: [60, 40, 60], ms: 1800 }); }
      await g.wait(jump === 0 ? 2.5 : 1.9);
      // the aeroplane leaves. The passengers have not noticed yet
      drop = g.now + 1.15; T = drop + (H0 / v + TAU); g.play('horn'); g.play('whoosh'); g.hud.prompt(null);
      await g.wait(0.75); g.play('squeak', { rate: 0.7 }); await g.loop(() => g.now >= drop);
      mode = 'fall'; for (const j of js) j.phase = 'fall';
      g.ups({ lock: false, label: 'OPEN!', sub: 'As late as you dare', tone: '#fffdf6', note: church ? '' : 'Lower is better' }); if (church) g.up(church.p, { note: 'The church comes first!' });
      g.play('gasp'); g.play('wind'); g.play('slide', { rate: 0.7 }); g.hud.prompt('GERONIMO!', undefined, true); g.later(1.1, () => g.hud.prompt(null));
      void (async () => { await g.wait(1.3); await g.say(jump === 2 ? 'chute.pilot' : 'chute.go'); })().catch(() => {});
      for (let s = 2; s < T - drop - 0.4; s += 0.9) g.later(s, () => g.play('wind', { vol: 0.4 + s * 0.05, rate: 0.8 + s * 0.09 }));
      if (jump === 1) { const at = drop + (H0 - DECK) / v + TAU; g.later(at - g.now, () => { g.play('whoosh', { rate: 0.7 }); for (const j of js) if (j.phase === 'fall') w.bits.burst('puff', j.u.x, DECK, j.u.z + 1, 4, { colours: ['#fff3e8', '#ffe3cf'], size: 1.2, speed: 5 }); }); }
      let hushed = false; await g.loop(() => { if (!hushed && g.now > T - 2.2) { hushed = true; g.sound.dip(0.15, 0.3); g.play('roll', { vol: 0.8 }); } return g.now >= T; });
      mode = 'ground'; g.sound.dip(1, 0.8); await g.wait(GRACE + 0.1);
      // look what they have done to the lawn
      const hung = js.find(j => j.phase === 'spire'), up = hung ? 0.21 : 0.13, D = Math.max(wide + 6 + (rows - 1) * 2 + (jump === 2 ? 9 : 0), hung ? 42 : 25) / 1.366, cz = -(rows - 1) * 2.2, cx = X + (jump === 2 ? 2.6 : 0), a = hung ? 0.3 : 0.42; for (const c of cows[jump]!) c.mood = 'cheer';
      w.look({ x: cx, y: D * up + Math.sin(a) * D, z: cz + Math.cos(a) * D, lx: cx, ly: D * up, lz: cz }, 1.1);
      const hay = js.filter(j => j.surf === HAY && j.phase === 'stuck'), stuck = js.filter(j => j.phase === 'stuck' && j.surf === 0);
      if (stuck.length) g.play('ooh', { delay: 0.2 });
      await g.wait(0.9);
      if (hay.length) void g.say('chute.hay', { p: hay[0]!.p }).catch(() => {}); else if (hung) void g.say('chute.spire', { p: hung.p }).catch(() => {}); else if (stuck.length > Math.max(2, n * 0.3)) void g.say('chute.many').catch(() => {}); else if (stuck.length) void g.say('chute.splat', { p: g.leastSeen(stuck.map(j => j.p)) }).catch(() => {});
      for (const j of [...stuck, ...hay].slice(0, n > 12 ? 6 : 12)) w.tag(j.u, j.p.name + (j.surf ? ' HAY!' : ''), { c: j.p.c, secs: 3.4, size: n > 12 ? 0.85 : 1 });
      // sums
      for (const j of js) {
        const end = j.phase === 'open' || j.phase === 'land' ? 'safe' as const : j.surf === HAY ? 'hay' as const : j.surf === SPIRE ? 'spire' as const : 'splat' as const;
        const pts = end === 'safe' ? 100 / (1 + (j.h! - j.min) / 14) : end === 'hay' ? 100 : 0; j.total += pts; j.log.push({ h: j.h, pts, end }); if (end === 'safe') j.low = Math.min(j.low, j.h!); if (end === 'splat' || end === 'spire') j.depth += (0.8 + 0.4 * g.rng.next()) * j.p.body.heft;
      }
      await g.wait(1.5);
      const safe = js.filter(j => j.log[jump]!.end === 'safe').sort((a, b) => a.h! - b.h!)[0];
      if (safe) { g.hud.prompt(`${safe.p.name}: ${metres(safe.h!)} metres`, 'Lowest and still in one piece', true); g.spot(safe.p, `${safe.p.name} ${metres(safe.h!)} m`, 2); safe.u.mood = safe.phase === 'land' ? 'cheer' : safe.u.mood; g.play('ding'); w.bits.burst('star', safe.u.x, safe.u.y + 3, safe.u.z + 1, 10, { speed: 5 }); }
      else { g.hud.prompt('Nobody opened in time', 'Nobody at all', true); g.play('aww'); }
      if (jump < 2) { await g.wait(1.7); g.hud.prompt(null); }
      else {
        // and now, the aeroplane nobody was flying
        await g.wait(0.6); mode = 'free'; const x1 = X + (churchLane.x > 0 ? -1 : 1) * (wide * 0.26 + 5), z1 = -13; plane.visible = true; g.play('whistle', { rate: 0.6 }); g.play('slide');
        await g.loop((_, t) => { const k = clamp(t / 1.1); plane.position.set(x1 - (1 - k) * 46, 3 + (1 - k) * 34, z1); plane.rotation.z = -0.65 - k * 0.35; plane.scale.setScalar(Math.min(1, 16 / planeL)); return k >= 1; });
        g.play('crash'); g.play('bang'); w.shake(0.7); w.bits.burst('bang', x1 + 4, 3, z1 + 5, 7, { colours: ['#ff7f1f', '#ffc61a', '#e5342b'], size: 2.6, speed: 7, life: 0.9 }); w.bits.burst('puff', x1 + 4, 2, z1 + 5, 26, { colours: ['#6d6875', '#b8b2bd', '#fff8ea'], size: 1.9, speed: 9, life: 2 }); for (const j of js) if (j.phase === 'land') { j.u.punch(0.5); j.u.face = x1 > j.u.x ? 1 : -1; } pilot.mood = 'sit';
        g.hud.prompt(null); await g.wait(0.6); void g.say('chute.crash', { now: true }).catch(() => {}); await g.wait(1.5);
      }
    }

    // ---- who was the bravest and still has knees
    const order = g.rank(p => { const j = of.get(p)!; return Math.round(j.total * 10) / 10 - j.depth * 0.001; }), champs = order[0]!, j = of.get(champs[0]!)!;
    const tale = (q: Jumper) => q.log.map(l => (l.end === 'safe' ? metres(l.h!) + ' m' : l.end === 'spire' ? 'church' : l.end)).join(', ');
    g.pads(p => ({ k: 'wait', msg: 'Look at the TV!', sub: 'You: ' + tale(of.get(p)!), up: true })); if (j.phase === 'open') { j.y = 0; }
    if (j.phase === 'land' || j.phase === 'open') { const x0 = j.u.x, z0 = j.u.z, x1 = lerp(x0, X, 0.3); g.during((_, t) => { const k = smooth(t / 0.9); j.u.x = lerp(x0, x1, k); j.u.z = lerp(z0, 7, k); j.u.mood = k < 1 ? 'run' : 'cheer'; j.u.vx = k < 1 ? 5 : 0; return k >= 1; }); j.u.x = x0; }
    const base = j.phase === 'stuck' ? 0 : j.phase === 'spire' ? SPIRE - 2 : j.phase === 'hay' ? HAY : 0; const walks = j.phase === 'land', fx = walks ? lerp(j.u.x, X, 0.3) : j.u.x, fz = walks ? 7 : j.u.z; w.look({ x: fx + 1, y: base + 5, z: fz + 13, lx: fx, ly: base + 2, lz: fz, fov: 36 }, 0.9); await g.hush(1);
    g.hit({ x: j.u.x, y: base + 1, z: j.u.z + 1 }, 3, j.p.c); w.bits.confetti(j.u.x, base + 9, j.u.z + 2, 12); g.play('win'); g.play('cheer'); g.hud.prompt(`Bravest: ${j.p.name}`, tale(j), true); w.tag(j.u, j.p.name, { c: j.p.c, size: 1.4 }); await g.wait(1.6);

    const drama = (q: Jumper) => q.log.reduce((s, l) => s + (l.end === 'spire' ? 14 : l.end === 'splat' ? (l.h !== null ? 11 : 10) : l.h !== null && l.h > 60 ? l.h / 20 : 0), 0) - q.total * 0.01;
    const sad = js.filter(q => !champs.includes(q.p)).sort((a, b) => drama(b) - drama(a))[0];
    const why = (q: Jumper) => {
      const s = q.log.filter(l => l.end === 'splat'), late = s.find(l => l.h !== null), high = Math.max(0, ...q.log.map(l => l.h ?? 0));
      if (q.log.some(l => l.end === 'spire')) return s.length > 1 ? 'Two holes, then one church steeple' : 'Has to be fetched off the church by ladder';
      if (s.length === 3) return 'Three jumps, three holes, no parachutes'; if (s.length === 2) return 'Two holes shaped exactly like themselves';
      if (late) return late.h! < 0.1 ? 'Opened the parachute from inside the hole' : `Opened at ${metres(late.h!)} metres. Needed ${Math.ceil(q.min)}`; if (s.length) return 'Forgot the parachute. Remembered the ground';
      return high > 40 ? `Opened at ${metres(high)} metres. Missed everything` : `Opened at ${metres(high)} metres. Missed all the fun`;
    };
    for (const q of js) w.untag(q.u);
    const wins = j.log.filter(l => l.end === 'hay').length;
    g.finish({ order, best: wins && j.low > 9 ? 'Landed in a hay cart without a parachute' : j.low < 200 ? `Opened ${metres(j.low)} metres from the ground` : wins ? 'Trusted the hay and nothing else' : 'Made the smallest holes', worst: sad ? { p: sad.p, why: why(sad) } : undefined });
  },
};
/** height of the cloud floor in the second jump */
const DECK = 46;
/** the back rows stand on a step so that everybody can be seen */
const STEP = 1.3;
export default chute;
