import * as THREE from 'three';
import { CLOUD, DOT, SUN, TREE } from '../../content/cast';
import { Rng } from '../../shared/rng';
import type { Player } from '../players';
import { bunting, cutShape, hill, letter, paint, poster, slab, FONT, TINT, type Prop } from '../world/kit';
import type { Puppet } from '../world/puppet';
import type { World } from '../world/world';
import { bake } from './_climb-set';
import { COW } from './_hat_giant';

/** The village around his ankles, the fire engine with its long ladder, and the small things that fly about. */

const mesh = (g: THREE.BufferGeometry, m: THREE.Material | THREE.Material[], cast = true) => { const o = new THREE.Mesh(g, m); o.castShadow = cast; o.receiveShadow = true; return o; };
const put = <T extends THREE.Object3D>(g: THREE.Object3D, o: T, x: number, y: number, z: number): T => { o.position.set(x, y, z); g.add(o); return o; };

const WALLS = ['#f7e3c3', '#f3c9b4', '#dfe7d6', '#f6d98f', '#e8d5ea'], ROOFS = ['#e0672f', '#d9532c', '#ea8436', '#c9462f'];
/** One little house. The walls are painted, the roof is a folded card */
function house(i: number, w: number, h: number): THREE.Group {
  const g = new THREE.Group(), wall = poster(w, h, (c, W, H) => {
    c.fillStyle = WALLS[i % WALLS.length]!; c.fillRect(0, 0, W, H); c.strokeStyle = TINT.ink; c.lineWidth = W * 0.022;
    const win = (x: number, y: number) => { c.fillStyle = i % 3 ? '#ffe08a' : '#86bfd6'; c.fillRect(x, y, W * 0.18, H * 0.26); c.strokeRect(x, y, W * 0.18, H * 0.26); c.beginPath(); c.moveTo(x + W * 0.09, y); c.lineTo(x + W * 0.09, y + H * 0.26); c.stroke(); };
    win(W * 0.12, H * 0.2); win(W * 0.7, H * 0.2); if (i % 2) win(W * 0.41, H * 0.12); c.fillStyle = ['#23707a', '#8a3f2b', '#24305e'][i % 3]!; c.fillRect(W * 0.4, H * 0.5, W * 0.22, H * 0.5); c.strokeRect(W * 0.4, H * 0.5, W * 0.22, H * 0.5); c.fillStyle = 'rgba(60,40,70,.14)'; c.fillRect(0, H * 0.86, W, H * 0.14);
  }, { px: 44, depth: w * 0.7 });
  g.add(wall); const roof = cutShape([-w * 0.62, 0, w * 0.62, 0, w * 0.16, h * 0.72, -w * 0.16, h * 0.72], w * 0.86, ROOFS[i % ROOFS.length]!); put(g, roof, 0, h * 0.97, -w * 0.43);
  const c = slab(w * 0.14, h * 0.5, w * 0.14, '#b98d7a', { raw: true }); put(g, c, w * 0.28, h * 1.35, 0); return bake(g) as THREE.Group;
}
/** a church like a pepper pot, with a face that somebody could take for a lady's */
export const CHURCH = 9.6;
function church(): THREE.Group {
  const g = new THREE.Group(), t = mesh(new THREE.CylinderGeometry(1.35, 1.6, 6, 20), paint('#f4ead8')); put(g, t, 0, 3, 0);
  put(g, mesh(new THREE.CylinderGeometry(1.62, 1.62, 0.3, 20), paint('#d9b27c')), 0, 6, 0); put(g, mesh(new THREE.SphereGeometry(1.55, 22, 12, 0, 7, 0, Math.PI / 2).scale(1, 1.25, 1), paint('#4f9a94')), 0, 6.1, 0); put(g, mesh(new THREE.SphereGeometry(0.3, 12, 9), paint('#f5b52e', 0.5)), 0, 8.2, 0);
  const clock = poster(1.7, 1.7, (c, W) => { c.fillStyle = '#f4ead8'; c.fillRect(0, 0, W, W); c.fillStyle = '#fffaf0'; c.strokeStyle = TINT.ink; c.lineWidth = W * 0.05; c.beginPath(); c.arc(W / 2, W / 2, W * 0.44, 0, 7); c.fill(); c.stroke(); c.lineCap = 'round'; c.beginPath(); c.moveTo(W / 2, W * 0.2); c.lineTo(W / 2, W / 2); c.lineTo(W * 0.7, W * 0.6); c.stroke(); }, { px: 70, depth: 0.1 }); put(g, clock, 0, 3.6, 1.5);
  put(g, slab(4.6, 2.6, 2.2, '#f4ead8', { raw: true }), 2.6, 0, -0.4); put(g, cutShape([-2.6, 0, 2.6, 0, 2, 1.5, -2, 1.5], 2.6, '#e0672f'), 2.6, 2.6, -1.7);
  // the nest
  const nest = new THREE.Group(); for (let i = 0; i < 14; i++) { const a = i * 0.45, s = mesh(new THREE.CylinderGeometry(0.07, 0.07, 1.5, 5), paint(i % 2 ? '#8b5a34' : '#b98d57')); s.rotation.set(Math.PI / 2, 0.2 * Math.sin(i * 3), a + Math.PI / 2); s.position.set(Math.cos(a) * 1.05, (i % 3) * 0.13, Math.sin(a) * 0.8); s.lookAt(s.position.x - Math.sin(a) * 3, s.position.y + Math.sin(i) * 0.6, s.position.z + Math.cos(a) * 3); s.rotateX(Math.PI / 2); nest.add(s); } put(g, nest, 0, 8.6, 0.2);
  return bake(g) as THREE.Group;
}

/** Everything repeats after so many units, so that a walk of this length ends in front of the same church, pond and hay */
export const CHUNK = 28;
/** where people come down who fall short. `x` is where, `soft` is what */
export const SPOTS = [{ x: -8.6, y: 1.15, z: 0.6, what: 'hay' }, { x: -3.8, y: 0.1, z: 2, what: 'pond' }, { x: -6.6, y: 2.3, z: 5.4, what: 'roof' }] as const;

export interface Village { scroll: number; /** squash what stands near this place */ crunch(x: number): boolean; /** every roof jumps */ hop(v: number): void; /** the houses nearest to us make room for the family picture */ clear(): void; clouds: Prop[]; bank: Prop[]; cow: Puppet; dot: Puppet; engine: THREE.Group; crane: THREE.Group; line: THREE.InstancedMesh }
export function village(w: World, seed: number, fog: boolean): Village {
  const r = new Rng(seed);
  // the evening: painted once, lilac above and peach below
  const c = document.createElement('canvas'); c.width = 16; c.height = 512; const q = c.getContext('2d')!, gr = q.createLinearGradient(0, 0, 0, 512); for (const [k, col] of [[0, '#8fa6dc'], [0.3, '#b9b6e4'], [0.52, '#f0c4d2'], [0.7, '#ffd9b0'], [0.82, '#ffe9bd'], [1, '#ffe9bd']] as const) gr.addColorStop(k, col); q.fillStyle = gr; q.fillRect(0, 0, 16, 512);
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; const sky = new THREE.Mesh(new THREE.PlaneGeometry(260, 110), new THREE.MeshBasicMaterial({ map: tex })); w.add(sky, 0, 24, -62);
  const sun = w.prop(SUN, 13, -22, 8, -58, { still: true }); sun.mesh.castShadow = false;
  const earth = slab(170, 0.6, 60, '#a9c97e'); earth.castShadow = false; w.add(earth, 0, -0.6, -8);
  const hills = [w.add(hill(210, 13, '#b9b3d6', 3, 5), 0, -1, -52), w.add(hill(200, 9.5, '#a4bfae', 8, 7), 0, -1, -42), w.add(hill(190, 6.6, '#9cc488', 5, 9), 0, -1, -31)]; for (const h of hills) h.castShadow = false;
  // the village twice, one chunk after the other
  const kinds = [0, 1, 2, 3, 4, 5].map(i => house(i, 2.5 + (i % 3) * 0.4, 1.7 + (i % 2) * 0.5)), rows: THREE.Object3D[][] = kinds.map(() => []), items: { o: THREE.Object3D; x: number; sq: number; big: boolean; hop: number; hv: number; y: number; p: number }[] = [];
  const add = (make: () => THREE.Object3D, x: number, y: number, z: number, big = false, row = -1) => { for (const k of [0, 1]) { const o = make(); if (row < 0) w.add(o, x + k * CHUNK, y, z); else { o.position.set(x + k * CHUNK, y, z); rows[row]!.push(o); } items.push({ o, x: x + k * CHUNK, sq: 0, big, hop: 0, hv: 0, y, p: x }); } };
  let i = 0; for (const [z, n, off] of [[-21, 7, 0], [-14.5, 6, 1.7], [-8, 5, 0.6]] as const) for (let k = 0; k < n; k++) { const x = -14 + off + (k * CHUNK) / n + r.range(-0.7, 0.7), id = i++ % 6, s = r.range(0.92, 1.2); if (z === -8 && Math.abs(x + 4.4) < 4) continue; add(() => { const o = new THREE.Object3D(); o.scale.setScalar(s); return o; }, x, 0, z + r.range(-1, 1), false, id); }
  // the three rows at the back are thirty six houses: all of one kind are drawn together
  const town = kinds.flatMap((h, k) => (h.children as THREE.Mesh[]).filter(m => m.isMesh && rows[k]!.length).map(m => { const q = new THREE.InstancedMesh(m.geometry, m.material, rows[k]!.length); q.frustumCulled = false; q.castShadow = false; q.receiveShadow = false; w.set.add(q); return { q, l: rows[k]! }; }));
  const holy = church(); add(() => holy.clone(), -5.6, 0, -7.5, true);
  // the three places to come down: hay, a duck pond, and a roof
  const hay = new THREE.Group(); put(hay, mesh(new THREE.SphereGeometry(1.9, 18, 10, 0, 7, 0, Math.PI / 2).scale(1.1, 0.8, 0.9), paint('#e9bf4f')), 0, 0, 0); for (let k = 0; k < 9; k++) { const s = slab(0.08, 1.1, 0.05, '#f7dd85', { raw: true }); s.rotation.z = Math.sin(k * 5) * 0.9; put(hay, s, Math.sin(k * 7) * 1.5, 0.3 + (k % 3) * 0.3, 1.2 + (k % 2) * 0.3); } bake(hay); add(() => hay.clone(), SPOTS[0].x, 0, -0.6);
  const pond = new THREE.Group(); const rim = mesh(new THREE.CylinderGeometry(1, 1, 0.12, 40).scale(3, 1, 1.9), paint('#d9c08a')), wet = mesh(new THREE.CylinderGeometry(1, 1, 0.14, 40).scale(2.7, 1, 1.62), paint('#4fb3d2', 0.3)); put(pond, rim, 0, 0.04, 0); put(pond, wet, 0, 0.08, 0); add(() => pond.clone(), SPOTS[1].x, 0, SPOTS[1].z);
  add(() => { const o = kinds[1]!.clone(); return o; }, SPOTS[2].x, 0, SPOTS[2].z - 0.5); for (const [x, z, id] of [[4.4, 6.2, 3], [12.4, 5.4, 0]] as const) add(() => { const o = kinds[id]!.clone(); o.scale.setScalar(0.92); return o; }, x, 0, z);
  const trees = [w.prop(TREE, 2.6, 0, -0.1, -4.6), w.prop(TREE, 3, 0, -0.1, -11)]; trees.forEach((t, k) => { t.sway = 0.02; items.push({ o: t.mesh, x: k ? 19 : -9.4, sq: 0, big: true, hop: 0, hv: 0, y: -0.1, p: 0 }); });
  // clouds round his waist, and one or two across the picture
  const clouds: Prop[] = []; for (const [x, y, z, h] of [[-27, 17, -25, 5], [-8, 20, -28, 4], [24, 15, -24, 6], [18.6, 6.6, -1.2, 3.6], [-1, 4.4, -5.4, 3], [21, 19, -26, 4]] as const) { const p = w.prop(CLOUD, h, x, y, z, { still: true }); p.mesh.castShadow = false; clouds.push(p); }
  // the edition with the fog: a bank that goes wherever the hat goes, and is blown open at the bell (hat.ts moves it)
  const bank: Prop[] = []; if (fog) for (let k = 0; k < 6; k++) { const p = w.prop(CLOUD, 7.4, 0, 60, 8, { still: true }); p.mesh.castShadow = false; clouds.push(p); bank.push(p); }

  for (const p of clouds) { const m = p.mesh.material as THREE.MeshStandardMaterial; m.emissive.set('#ffffff'); m.emissiveMap = m.map; m.emissiveIntensity = 0.32; }
  // a pale summer evening: the light comes from everywhere
  w.set.add(new THREE.HemisphereLight('#f4f0ff', '#e9c9a8', 0.95));

  // ---- the fire engine, the cow in front of it and Dot at the wheel
  const engine = new THREE.Group(), red = '#d8392f'; put(engine, slab(9, 1.5, 3, red), 0, 0.9, 0); put(engine, slab(2.6, 1.9, 2.8, red), 3.1, 2.4, 0); const win = slab(1.5, 1.1, 0.1, '#bfe8f2', { raw: true }); put(engine, win, 3.1, 2.8, 1.42); put(engine, slab(9.2, 0.24, 3.1, '#f5b52e', { raw: true }), 0, 1.5, 0);
  const plate = poster(3.6, 0.9, (g, W, H) => { g.fillStyle = red; g.fillRect(0, 0, W, H); letter(g, 'LADDER HIRE', W / 2, H * 0.55, W * 0.92, H * 0.8, { colour: '#fffaf0', font: FONT.show, weight: 400 }); }, { px: 60, depth: 0.06 }); put(engine, plate, -1, 1.72, 1.55);
  for (const x of [-3, 0, 3.2]) { const o = mesh(new THREE.CylinderGeometry(0.95, 0.95, 0.5, 26).rotateX(Math.PI / 2), paint('#3a3353')), h = mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.54, 18).rotateX(Math.PI / 2), paint('#f5b52e')); put(engine, o, x, 0.95, 1.6); put(engine, h, x, 0.95, 1.62); }
  bake(engine); w.add(engine, -16.4, 0, -1);
  const cow = w.extra(COW, '#8b5a34', 384), dot = w.extra(DOT, '#f56fae'); cow.scale = 1.5; cow.place(-10.6, 0, 3.4); dot.scale = 0.85; dot.place(-13.6, 4.1, -0.6); dot.mood = 'sit';
  const v: Village = {
    scroll: 0, clouds, bank, cow, dot, engine, crane: crane(), line: dots(w, 44, '#ffffff', 0.17),
    crunch(x) { let hit = false; for (const t of items) if (!t.big && t.o.position.z > -9.5 && t.o.position.z < 3.4 && t.o.position.z > -9 && Math.abs(t.o.position.x - x) < 2.6 && t.sq < 0.1) { t.sq = 1; hit = true; } return hit; },
    clear() { for (const t of items) if (t.o.position.z > 3.5) t.o.visible = false; },
    hop(k) { for (const t of items) t.hv = (4 + ((t.x * 7.3) % 3 + 3) % 3) * k; },
  };
  v.crane.position.set(0, 60, 0); w.set.add(v.crane); let was = 0;
  w.every((dt, t) => {
    const move = v.scroll - was; was = v.scroll;
    for (const s of items) { let x = s.x - v.scroll; x = ((((x + 30) % (CHUNK * 2)) + CHUNK * 2) % (CHUNK * 2)) - 30; if (Math.abs(x - s.o.position.x) > 20) s.sq = 0; s.hv -= 30 * dt; s.hop = Math.max(0, s.hop + s.hv * dt); if (!s.hop) s.hv = Math.max(0, s.hv * -0.3); s.o.position.x = x; s.o.position.y = s.y + s.hop; const k = 1 - s.sq * 0.72; if (s.sq) s.sq = Math.max(0.0, s.sq - dt * 0.16); if (!(s.o as THREE.Mesh).isMesh) s.o.scale.y = k * s.o.scale.x; }
    for (const l of rows) for (const o of l) o.updateMatrix(); for (const { q, l } of town) { l.forEach((o, k) => q.setMatrixAt(k, o.matrix)); q.instanceMatrix.needsUpdate = true; }
    hills.forEach((h, k) => { h.position.x = -v.scroll * (0.02 + k * 0.03); });
    clouds.forEach((p, k) => { p.mesh.position.x += Math.sin(t * 0.25 + k * 2) * 0.004 - move * (k < 6 && k !== 3 && k !== 4 ? 0.02 : 0); });
    engine.position.y = Math.abs(Math.sin(t * 11)) * 0.12 * Math.min(1, Math.abs(move) * 8); dot.y = 4.1 + engine.position.y;
  });
  return v;
}

/** A row of dots that can become any line */
export function dots(w: World, n: number, hex: string, size: number): THREE.InstancedMesh { const m = new THREE.InstancedMesh(new THREE.SphereGeometry(size, 8, 6), new THREE.MeshBasicMaterial({ color: hex }), n); m.frustumCulled = false; m.count = 0; m.setColorAt(0, new THREE.Color('#fff')); w.set.add(m); return m; }
const O = new THREE.Object3D(), K = new THREE.Color();
export function drawDots(m: THREE.InstancedMesh, from: number, n: number, at: (k: number) => { x: number; y: number; z: number }, colour: string, size = 1) { K.set(colour); for (let i = 0; i < n; i++) { const p = at((i + 0.5) / n); O.position.set(p.x, p.y, p.z); O.scale.setScalar(size); O.updateMatrix(); m.setMatrixAt(from + i, O.matrix); m.setColorAt(from + i, K); } m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true; }

/** The hook, the rope and the jib that a piano hangs from. The origin is where the hook holds the piano */
function crane(): THREE.Group { const g = new THREE.Group(); put(g, slab(0.12, 16, 0.12, TINT.ink, { raw: true }), 0, 0, 0); for (const s of [-1, 1]) { const b = slab(0.07, 1.9, 0.07, TINT.ink, { raw: true }); b.rotation.z = s * 0.7; put(g, b, s * 0.62, -1.45, 0); } return bake(g) as THREE.Group; }

/** The rows on the ladder: where everybody stands, and on what */
export interface Seat { x: number; y: number; z: number }
export function ladder(w: World, ps: Player[], sc: number, rows: number): { seats: Seat[]; springs: (i: number, k: number) => void } {
  const n = ps.length, per = Math.ceil(n / rows), W = 12.4, mid = -14.7, dy = 2.42 * sc, low = Math.max(3.2, 8.4 - ((rows - 1) * dy) / 2 - 1.1 * sc), g = new THREE.Group(), seats: Seat[] = [], rail = '#f3efe4', h = 0.42;
  for (let j = 0; j < rows; j++) {
    const y = low + j * dy, z = 2.4 - j * 1.15 * Math.min(1.2, sc), k = j === rows - 1 ? n - per * (rows - 1) : per;
    for (const q of [-0.42, 0.42]) put(g, slab(W, 0.24, 0.16, rail, { raw: true }), mid, y - h - 0.24, z + q); for (let i = 0; i < 13; i++) put(g, slab(0.17, 0.12, 0.84, '#d8392f', { raw: true }), mid - W / 2 + ((i + 0.5) * W) / 13, y - h - 0.18, z);
    // struts down to the engine
    for (const s of [-1, 1]) { const a = slab(0.26, j ? dy + 0.6 : y - 1.6, 0.26, '#d8392f', { raw: true }); put(g, a, mid + s * (W / 2 - 1.4), j ? y - dy - h - 0.2 : 1.4, z - (j ? 0 : 0.5)); }
    for (let i = 0; i < k; i++) seats.push({ x: mid - W / 2 + ((i + 0.5 + (j % 2 && rows > 1 && k === per ? 0.25 : j % 2 ? 0 : rows > 1 ? -0.12 : 0)) * W) / Math.max(k, 1), y, z });
  }
  // the long ladder itself, up from the engine behind everybody
  const long = new THREE.Group(), L = low + rows * dy + 4; for (const s of [-0.7, 0.7]) put(long, slab(0.24, L, 0.2, rail, { raw: true }), s, 0, 0); for (let i = 1; i < L / 0.9; i++) put(long, slab(1.4, 0.16, 0.14, '#d8392f', { raw: true }), 0, i * 0.9, 0); long.rotation.z = -0.3; bake(long); put(g, long, -18.6, 1.6, -2.2);
  bake(g); w.set.add(g); w.set.add(bunting([-21, low + rows * dy + 0.8, -2], [-8.4, low + rows * dy + 1.6, -2], 12));
  // a spring under everybody, in the colour of their shoes
  const plate = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.62, 0.5, 0.14, 20), new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.8 }), n), coil = new THREE.InstancedMesh(new THREE.TorusGeometry(0.3, 0.05, 6, 16).rotateX(Math.PI / 2), paint('#6d88a6', 0.4), n * 3); for (const m of [plate, coil]) { m.castShadow = true; m.frustumCulled = false; w.set.add(m); }
  ps.forEach((p, i) => plate.setColorAt(i, K.set(p.c)));
  const springs = (i: number, k: number) => { const s = seats[i]!, top = -0.07 * sc + k, base = -h; O.rotation.set(0, 0, 0); O.scale.setScalar(sc); O.position.set(s.x, s.y + top, s.z); O.updateMatrix(); plate.setMatrixAt(i, O.matrix); for (let q = 0; q < 3; q++) { O.position.set(s.x, s.y + base + (top - base) * ((q + 0.6) / 3.2), s.z); O.updateMatrix(); coil.setMatrixAt(i * 3 + q, O.matrix); } plate.instanceMatrix.needsUpdate = coil.instanceMatrix.needsUpdate = true; };
  seats.forEach((_, i) => springs(i, 0)); return { seats, springs };
}

/** Ribbons round the middle, one for every hat they have landed in, the ones of the leaders in gold. They glow when they pull */
export function ribbons(w: World, list: () => { u: Puppet; n: number; gold: boolean; glow: number; c: string }[], max: number) {
  const m = new THREE.InstancedMesh(new THREE.CylinderGeometry(1, 1.03, 1, 26, 1, true), new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.55, side: THREE.DoubleSide }), max), P = { x: 0, y: 0, z: 0 }; m.frustumCulled = false; m.count = 0; m.setColorAt(0, K.set('#fff')); w.set.add(m);
  w.every((_, t) => { let i = 0; for (const q of list()) if (q.u.visible) for (let k = 0; k < q.n && i < max; k++) { const u = q.u, hip = u.mood === 'sit' ? u.legLen * 0.2 : u.legLen * 0.86, chin = Math.min(u.h * 0.46, ...u.cut.eyes.map(e => (e.y - e.r) * u.h - 0.02)), step = 0.125, s = u.scale * (1 + q.glow * 0.18 * (1 + Math.sin(t * 22 + k))); u.toWorld(0, hip + Math.max(chin, 0.1) - step * (q.n - k - 0.5), 0, P); O.position.set(P.x, P.y, P.z); O.rotation.set(0.12, 0, u.spin); O.scale.set(u.w * 0.5 * s, 0.105 * s, u.scale * 0.3); O.updateMatrix(); m.setMatrixAt(i, O.matrix); m.setColorAt(i++, K.set(q.gold && !k ? '#ffc61a' : (k - (q.gold ? 1 : 0)) % 2 ? '#fff6e4' : q.c)); } m.count = i; m.instanceMatrix.needsUpdate = true; m.instanceColor!.needsUpdate = true; O.rotation.set(0, 0, 0); });
}

/** Two steps on either side of him, so that nobody stands in front of anybody in the picture at the end. Origin is where he stands, and they come up out of the grass */
export function steps(rows: number, inner: number, wide: number): THREE.Group {
  const g = new THREE.Group(); for (let r = 1; r < rows; r++) for (const s of [-1, 1]) { put(g, slab(wide, r * STEP.up, STEP.deep, r % 2 ? '#d8392f' : '#c22f33', { raw: true }), s * (inner + wide / 2), 0, STEP.z - r * STEP.deep); put(g, slab(wide + 0.2, 0.16, STEP.deep + 0.1, '#f5b52e', { raw: true }), s * (inner + wide / 2), r * STEP.up - 0.1, STEP.z - r * STEP.deep); }
  return bake(g) as THREE.Group;
}
export const STEP = { up: 1.5, deep: 2, z: 4.4 };
