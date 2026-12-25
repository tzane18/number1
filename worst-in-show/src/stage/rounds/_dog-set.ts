import * as THREE from 'three';
import { TREE, BUSH, CLOUD } from '../../content/cast';
import { Pen } from '../../content/sketch';
import type { Rng } from '../../shared/rng';
import { cutShape, hill, letter, paint, poster, sign, slab, FONT, TINT } from '../world/kit';
import type { World } from '../world/world';
import { bake, MOON, trapJelly } from './_climb-set';

/** Early morning over a toy village, a lake, and everything that ends up on or in the dog. */
export { trapJelly };

/** A flea as big as a sheep, and proud of it. */
export const FLEA = new Pen(8, 141).oval(20, 110, 500, 520, 150, 120, 0, 1.2).scrub(20, 120, 380, 430, 640, 640, 5).oval(0, 22, 500, 530, 250, 215).line(0, 24, 330, 690, 250, 800, 180, 780).line(0, 24, 660, 690, 760, 800, 830, 770).line(0, 20, 420, 330, 360, 190, 300, 200).line(0, 20, 580, 330, 640, 180, 710, 200).line(1, 26, 430, 650, 510, 690, 590, 640).line(3, 40, 340, 560, 470, 600, 660, 560).eyes([420, 480, 76], [590, 475, 68]).done();
const COCK = new Pen(7, 142).scrub(3, 90, 400, 420, 660, 620, 4).oval(0, 26, 520, 520, 190, 150).line(1, 60, 660, 330, 700, 260, 760, 330).line(0, 26, 640, 430, 720, 300, 800, 380, 700, 460).line(0, 26, 340, 480, 220, 330, 260, 560).line(0, 30, 500, 670, 500, 940).line(0, 30, 300, 820, 720, 820).done();

export interface Mood { sky: [string, number][]; hills: [string, string, string, string]; grass: string; sun: string; light: string; ground: string; glow: number; moon: boolean }
/** one morning for every step of the evening: the village, the county, the big city, the World Finals, the moon */
export const MORNINGS: Mood[] = [
  { sky: [['#8f7fd0', 0], ['#e58bbd', 0.34], ['#ffb3a0', 0.56], ['#ffdf9e', 0.74], ['#fff1c4', 1]], hills: ['#d9a0c4', '#b98fc9', '#8f9fce', '#79b5a6'], grass: '#86c08a', sun: '#fff0b8', light: '#ffe3bd', ground: '#b78bb0', glow: 1.5, moon: false },
  { sky: [['#4f8fc9', 0], ['#8cc7dd', 0.34], ['#ffe0a6', 0.6], ['#ffbe78', 0.78], ['#ffe6b4', 1]], hills: ['#e2b98f', '#d8a46d', '#b9b06a', '#94b765'], grass: '#b6c66d', sun: '#fff5cc', light: '#ffeecb', ground: '#b99566', glow: 1.55, moon: false },
  { sky: [['#46357f', 0], ['#8a4fa3', 0.34], ['#f0708a', 0.58], ['#ffa86a', 0.76], ['#ffd88f', 1]], hills: ['#a45f9c', '#83508f', '#64508e', '#4d6a94'], grass: '#5e8c8c', sun: '#ffd48a', light: '#ffd5ae', ground: '#8a6a9c', glow: 1.45, moon: false },
  { sky: [['#0f6f86', 0], ['#2aa7a6', 0.34], ['#a5dcb4', 0.58], ['#ffe78f', 0.78], ['#fff6c8', 1]], hills: ['#7fc3b0', '#58aaa0', '#3f8f94', '#5ba46f'], grass: '#74bd72', sun: '#fffbd0', light: '#fff0c4', ground: '#6fa694', glow: 1.55, moon: false },
  { sky: [['#120f33', 0], ['#2c2166', 0.4], ['#5c3a92', 0.66], ['#b45fa6', 0.86], ['#ff9fb0', 1]], hills: ['#8f86b8', '#7a72a8', '#676096', '#a49cc6'], grass: '#b9b2d4', sun: '#9fd8ff', light: '#e6dcff', ground: '#6a5fa0', glow: 1.5, moon: true },
];

function house(r: Rng, w: number, h: number): THREE.Group {
  const g = new THREE.Group(), wall = r.pick(['#fff3dc', '#ffd9c9', '#d9ecf2', '#ffe6a8', '#f3c6d4']), roof = r.pick(['#d8392f', '#c4562c', '#3f6fae', '#8a4b7d']);
  const b = slab(w, h, w * 0.8, wall, { raw: true }); g.add(b); const t = cutShape([-w * 0.62, 0, w * 0.62, 0, 0, h * 0.75], w * 0.9, roof); t.position.set(0, h, -w * 0.45); g.add(t);
  for (const x of [-0.26, 0.26]) { const q = slab(w * 0.2, h * 0.26, 0.08, '#4a5f8a', { raw: true }); q.position.set(w * x, h * 0.52, w * 0.4); g.add(q); } const d = slab(w * 0.2, h * 0.4, 0.08, '#8a4b2a', { raw: true }); d.position.set(0, 0, w * 0.4); g.add(d);
  const c = slab(w * 0.14, h * 0.5, w * 0.14, '#b5653f', { raw: true }); c.position.set(w * 0.3, h * 1.2, 0); g.add(c); return g;
}
function church(): THREE.Group {
  const g = new THREE.Group(), n = slab(9, 7, 5, '#fff3dc', { raw: true }); g.add(n); const r = cutShape([-5.2, 0, 5.2, 0, 4, 4, -4, 4], 5.6, '#7d6aa8'); r.position.set(0, 7, -2.8); g.add(r);
  const t = slab(4, 15, 4, '#fffaf0', { raw: true }); t.position.x = -5.6; g.add(t); const s = new THREE.Mesh(new THREE.ConeGeometry(3.3, 9, 4), paint('#d8392f')); s.rotation.y = Math.PI / 4; s.position.set(-5.6, 19.4, 0); s.castShadow = true; g.add(s);
  const f = new THREE.Mesh(new THREE.CircleGeometry(1.3, 28), paint('#ffd766')); f.position.set(-5.6, 11.6, 2.06); g.add(f); for (const [a, l] of [[0.4, 0.9], [2.2, 0.6]] as const) { const q = slab(0.16, l, 0.05, TINT.ink, { raw: true }); q.position.set(-5.6, 11.6, 2.1); q.rotation.z = a; g.add(q); }
  for (const x of [-1.6, 1, 3.4]) { const q = slab(1, 2.8, 0.08, '#4a5f8a', { raw: true }); q.position.set(x, 2.2, 2.52); g.add(q); } return g;
}

export interface Land { /** the village moves past under her */ group: THREE.Group; lake: THREE.Group; sky: THREE.Group; water: THREE.Mesh[]; wide: number }
export function land(w: World, r: Rng, m: Mood): Land {
  const group = new THREE.Group(), lake = new THREE.Group(), sky = new THREE.Group(), wide = 230; w.set.add(group, lake, sky);
  // ---- the sky is one big painting, and it goes wherever the camera goes
  const c = document.createElement('canvas'); c.width = 64; c.height = 512; const q = c.getContext('2d')!, gr = q.createLinearGradient(0, 0, 0, 512); for (const [hex, at] of m.sky) gr.addColorStop(at, hex); q.fillStyle = gr; q.fillRect(0, 0, 64, 512); const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
  const back = new THREE.Mesh(new THREE.PlaneGeometry(460, 130), new THREE.MeshBasicMaterial({ map: tex })); back.position.set(0, 38, -92); sky.add(back);
  { const sun = new THREE.Group(), basic = (hex: string, o = 1) => new THREE.MeshBasicMaterial({ color: hex, transparent: o < 1, opacity: o, depthWrite: false }); const rays: THREE.Vector2[] = []; for (let i = 0; i < 40; i++) { const a = (i / 40) * Math.PI * 2, d = i % 2 ? 46 : 11; rays.push(new THREE.Vector2(Math.cos(a) * d, Math.sin(a) * d)); } const rm = new THREE.Mesh(new THREE.ShapeGeometry(new THREE.Shape(rays)), basic(m.sun, 0.2)); rm.position.z = -0.4; const d1 = new THREE.Mesh(new THREE.CircleGeometry(13, 48), basic(m.sun, 0.45)), d2 = new THREE.Mesh(new THREE.CircleGeometry(9.5, 48), basic('#fffdf0')); d1.position.z = -0.2; sun.add(rm, d1, d2); sun.position.set(-17, 21, -90); sky.add(sun); w.every(dt => { rm.rotation.z += dt * 0.03; }); }
  const moon = w.prop(MOON, 8, 17, 38, -80, { still: true }); moon.mesh.castShadow = false; sky.add(moon.mesh);
  for (let i = 0; i < 9; i++) { const p = w.prop(CLOUD, r.range(5, 9), (i - 4) * 17 + r.range(-4, 4), r.range(25, 47), -60 - i * 2, { still: true }); p.mesh.castShadow = false; sky.add(p.mesh); const sp = r.range(0.2, 0.6); w.every(dt => { p.mesh.position.x += sp * dt; if (p.mesh.position.x > 80) p.mesh.position.x = -80; }); }
  if (m.moon) { const st = new THREE.InstancedMesh(new THREE.CircleGeometry(0.28, 5), new THREE.MeshBasicMaterial({ color: '#fff8d8' }), 90), o = new THREE.Object3D(); for (let i = 0; i < 90; i++) { o.position.set(r.range(-90, 90), r.range(24, 80), -88); o.scale.setScalar(r.range(0.5, 1.6)); o.updateMatrix(); st.setMatrixAt(i, o.matrix); } sky.add(st); }
  // ---- hills behind hills, with toy houses on them, so that there is always something to be fired over
  const far = new THREE.Group(); far.add(hill(300, 22, m.hills[0], 3, 9)); far.position.set(0, -2, -74); sky.add(far);
  const gnd = new THREE.Group(), floor = slab(wide * 2, 0.6, 130, m.grass, { raw: true }); floor.position.set(wide / 2, -0.62, -20); floor.castShadow = false; gnd.add(floor);
  for (const [z, h, hex, sd] of [[-62, 21, m.hills[1], 8], [-48, 16, m.hills[2], 5], [-34, 10.5, m.hills[3], 12]] as const) { const a = hill(wide * 2, h, hex, sd, 17); a.position.set(wide / 2, -1, z); gnd.add(a); }
  for (let i = 0; i < 34; i++) { const s = i % 3 ? 1 : 1.5, o = house(r, r.range(2.6, 3.7) * s, r.range(2, 2.9) * s); o.position.set(-34 + (i / 34) * wide, i % 3 ? 0 : i % 2 ? 9 : 5, i % 3 === 0 ? -34.5 : r.pick([-12, -16, -21, 7.5])); if (o.position.y) { o.position.y += 1; } bake(o); for (const k of [...o.children]) { k.applyMatrix4(o.matrix.compose(o.position, o.quaternion, o.scale)); gnd.add(k); } }
  for (const x of [16, 92, 168]) { const o = church(); o.scale.setScalar(1.15); o.position.set(x, 3, -39); o.updateMatrix(); for (const k of [...o.children]) { k.applyMatrix4(o.matrix); gnd.add(k); } }
  // a road with a zebra crossing, because she would never cross anywhere else
  const road = slab(wide * 2, 0.1, 3.4, '#8d8597', { raw: true }); road.position.set(wide / 2, -0.05, 11); gnd.add(road); for (let i = 0; i < 60; i++) { const s = slab(1.6, 0.05, 0.3, '#fffaf0', { raw: true }); s.position.set(-60 + i * 5, 0.04, 11); gnd.add(s); }
  bake(gnd); for (const o of gnd.children) { o.castShadow = false; } group.add(gnd);
  for (let i = 0; i < 22; i++) { const t = w.prop(i % 4 ? TREE : BUSH, i % 4 ? r.range(3.5, 6) : 2, -30 + i * 10 + r.range(-3, 3), 0, r.pick([-10, -14, -19, 13]), { still: true, res: 128 }); t.mesh.castShadow = false; group.add(t.mesh); }
  for (const x of [16, 92, 168]) { const k = w.prop(COCK, 3.4, x - 6.4, 30.4, -39, { still: true, res: 128 }); k.mesh.castShadow = false; group.add(k.mesh); }
  // ---- the lake waits outside the picture
  const water: THREE.Mesh[] = [], bed = slab(260, 0.6, 90, m.moon ? '#8e6fd0' : '#4fb3cf', { raw: true }); bed.position.y = 0.4; bed.castShadow = false; lake.add(bed); const rows: [number, string][] = [[-26, '#7cc9da'], [-15, '#66bdd3'], [-6, '#8ad3e0'], [5, '#58b3cd'], [10, '#a5e0e8']];
  for (const [z, hex] of rows) { const pts: number[] = [-130, -2]; for (let i = 0; i <= 130; i++) pts.push(-130 + i * 2, 0.55 + (i % 2 ? 0.55 : 0) + (i % 5 === 0 ? 0.25 : 0)); pts.push(130, -2); const o = cutShape(pts, 0.25, m.moon ? '#a58be0' : hex); o.position.set(0, 0.8, z); o.castShadow = false; lake.add(o); water.push(o); }
  lake.position.x = 210; w.every((_, t) => water.forEach((o, i) => { o.position.x = Math.sin(t * 0.7 + i * 1.7) * 2.2; o.position.y = 0.8 + Math.sin(t * 1.3 + i) * 0.16; }));
  return { group, lake, sky, water, wide };
}

/** "No dogs", says the sign on the lovely hill. */
export function noDogs(): THREE.Group { const g = new THREE.Group(), s = sign('No dogs', 3.9, 1.5, { bg: '#fffaf0', colour: '#c0281f' }); s.position.y = 1.7; g.add(s); const p = slab(0.24, 2.2, 0.16, '#8a6238', { raw: true }); g.add(p); return bake(g) as THREE.Group; }

/** The biscuit with its cushion. People sit on it at y = 0. */
export function biscuit(): THREE.Group {
  const g = new THREE.Group(), p: number[] = []; for (let i = 0; i <= 48; i++) { const a = (i / 48) * Math.PI * 2, x = Math.cos(a), y = Math.sin(a), k = Math.abs(x) > 0.62 ? 1.12 - 0.42 * Math.exp(-((Math.abs(a - (x > 0 ? (a > Math.PI ? Math.PI * 2 : 0) : Math.PI))) ** 2) / 0.05) : 0.62; p.push(x * 2.35 * (Math.abs(x) > 0.62 ? k * 0.95 : 1), y * (Math.abs(x) > 0.62 ? 1.45 * k : 0.62 / Math.max(0.62, Math.abs(y)))); }
  const b = cutShape(p, 0.5, '#c98a45'); b.rotation.x = -0.95; b.position.set(0, -0.55, 0); g.add(b); for (const x of [-1.5, -0.8, 0.8, 1.5]) { const d = new THREE.Mesh(new THREE.CircleGeometry(0.13, 14), paint('#8a5423')); d.position.set(x, -0.12, 0.42); d.rotation.x = -0.95; g.add(d); }
  const c = new THREE.Mesh(new THREE.SphereGeometry(1, 24, 14), paint('#d42a4c')); c.scale.set(1.35, 0.42, 0.95); c.position.y = -0.1; c.castShadow = true; g.add(c); for (const x of [-1.3, 1.3]) { const t = new THREE.Mesh(new THREE.ConeGeometry(0.17, 0.5, 10), paint('#ffc531')); t.position.set(x, -0.2, 0.35); g.add(t); }
  const l = new THREE.Mesh(new THREE.TorusGeometry(1.12, 0.06, 6, 30), paint('#ffc531')); l.scale.set(1.2, 0.85, 1); l.rotation.x = Math.PI / 2; l.position.y = -0.1; g.add(l); return bake(g) as THREE.Group;
}
/** Dot's own hand, or somebody's. The finger tips are at the origin and the sleeve goes up out of the picture. */
export function glove(): THREE.Group {
  const g = new THREE.Group(), white = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.6 }), ink = new THREE.MeshBasicMaterial({ color: TINT.ink, side: THREE.BackSide }), blob = (r: number, l: number, x: number, y: number, z: number, a: number) => { for (const [m, k] of [[white, 0], [ink, 0.1]] as const) { const o = new THREE.Mesh(new THREE.CapsuleGeometry(r + k, l, 6, 16), m); o.position.set(x, y, z); o.rotation.z = a; o.castShadow = !k; g.add(o); } };
  blob(1.7, 1.1, 0, 4.2, 0, 1.57); for (const [x, a] of [[-1.7, 0.12], [-0.5, 0.02], [0.7, -0.08]] as const) blob(0.62, 1.7, x, 1.7, 0.2, a); blob(0.62, 1.4, 2.3, 3, 0.7, -0.62);
  const cuff = new THREE.Mesh(new THREE.TorusGeometry(1.7, 0.6, 12, 28), paint('#ffc531')); cuff.rotation.x = Math.PI / 2; cuff.position.y = 6.3; g.add(cuff); const s = new THREE.Mesh(new THREE.CylinderGeometry(3.2, 1.9, 26, 20), paint('#f56fae')); s.position.y = 19.4; s.castShadow = true; g.add(s);
  for (let i = 0; i < 12; i++) { const d = new THREE.Mesh(new THREE.CircleGeometry(0.42, 16), paint('#ffffff')); d.position.set(((i % 3) - 1) * 1.15, 8 + Math.floor(i / 3) * 2 + (i % 3 === 1 ? 1 : 0), i % 3 === 1 ? 2.35 : 2.1); d.rotation.y = ((i % 3) - 1) * 0.5; g.add(d); }
  return bake(g) as THREE.Group;
}
export function crown(): THREE.Group { const g = new THREE.Group(), c = cutShape([-0.7, 0, 0.7, 0, 0.85, 0.85, 0.4, 0.42, 0, 1.05, -0.4, 0.42, -0.85, 0.85], 0.22, '#ffc531'); c.position.z = -0.1; g.add(c); for (const [x, y, h] of [[-0.42, 0.2, '#e5342b'], [0, 0.24, '#2563d9'], [0.42, 0.2, '#23994a']] as const) { const d = new THREE.Mesh(new THREE.CircleGeometry(0.11, 14), paint(h)); d.position.set(x, y, 0.14); g.add(d); } return bake(g) as THREE.Group; }
/** what waits between her ears: a nest of ribbons and a name in lights */
export function lights(name: string, colour: string): THREE.Group {
  const g = new THREE.Group(), b = poster(9.4, 2.7, (c, W, H) => { c.fillStyle = '#7a1535'; c.fillRect(0, 0, W, H); c.strokeStyle = '#ffc531'; c.lineWidth = H * 0.07; c.strokeRect(H * 0.05, H * 0.05, W - H * 0.1, H - H * 0.1); letter(c, name, W / 2, H * 0.55, W * 0.8, H * 0.62, { font: FONT.show, weight: 400, colour: '#fff3c4' }); }, { px: 70, depth: 0.3 }); g.add(b);
  for (const x of [-3.6, 3.6]) { const p = slab(0.35, 5, 0.3, colour, { raw: true }); p.position.set(x, -4.9, -0.2); g.add(p); } return g;
}
export const bulbs = (): THREE.InstancedMesh => { const m = new THREE.InstancedMesh(new THREE.SphereGeometry(0.17, 10, 8), new THREE.MeshBasicMaterial({ color: '#ffffff' }), 34), o = new THREE.Object3D(), c = new THREE.Color(); for (let i = 0; i < 34; i++) { const k = i / 34 * 24.2; let x = 0, y = 0; if (k < 9.4) { x = -4.7 + k; } else if (k < 12.1) { x = 4.7; y = k - 9.4; } else if (k < 21.5) { x = 4.7 - (k - 12.1); y = 2.7; } else { x = -4.7; y = 2.7 - (k - 21.5); } o.position.set(x, y, 0.2); o.updateMatrix(); m.setMatrixAt(i, o.matrix); m.setColorAt(i, c.set('#fff3c4')); } return m; };
