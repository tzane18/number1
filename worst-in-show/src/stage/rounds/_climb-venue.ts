import * as THREE from 'three';
import { CLOUD, TREE } from '../../content/cast';
import { Pen } from '../../content/sketch';
import type { Doodle } from '../../shared/doodle';
import type { Rng } from '../../shared/rng';
import { cutShape, disc, FONT, ground, hill, letter, paint, poster, slab, TINT } from '../world/kit';
import { crowd, green } from '../world/sets';
import type { World } from '../world/world';
import { bake, GOOSE, MOON } from './_climb-set';
import { glow } from './_climb-blocks';

/**
 * Five places for the same tower. Each has its own sky, its own floors, its own rude bird
 * and one rule of physics that nobody needs to be told about, because they feel it on the first jump.
 */
export const PIGEON = new Pen(8, 81).scrub(10, 100, 340, 500, 640, 680, 5).oval(0, 20, 490, 590, 210, 130).line(7, 60, 640, 480, 680, 400).oval(10, 70, 700, 330, 50, 46).oval(0, 18, 700, 330, 80, 72).line(2, 36, 780, 340, 860, 360).line(0, 18, 380, 560, 480, 640, 590, 560).line(0, 20, 290, 580, 160, 620, 210, 690, 320, 640).eyes([715, 310, 46]).done();
export const PIG = new Pen(8, 82).scrub(8, 110, 320, 430, 680, 700, 6).oval(0, 20, 490, 570, 250, 170).oval(8, 50, 760, 560, 46, 50).oval(0, 18, 765, 560, 62, 66).dot(0, 22, 750, 560).dot(0, 22, 785, 560).line(11, 60, 430, 420, 330, 230, 480, 300, 500, 410).line(0, 16, 430, 420, 330, 230, 480, 300, 500, 410).line(0, 18, 240, 560, 180, 500, 160, 580, 110, 530).line(0, 18, 610, 420, 640, 330, 690, 430).eyes([640, 500, 46], [710, 480, 42]).done();
export const DRONE = new Pen(6, 83).scrub(0, 110, 360, 430, 640, 640, 5).oval(10, 70, 500, 540, 70, 70).oval(0, 20, 500, 540, 110, 110).line(0, 24, 360, 430, 230, 330).line(0, 24, 640, 430, 770, 330).line(10, 26, 120, 320, 340, 310).line(10, 26, 660, 310, 880, 320).dot(1, 46, 620, 640).eyes([500, 530, 74]).done();
export const TRACTOR = new Pen(8, 84).scrub(1, 100, 400, 480, 800, 620, 4).line(0, 22, 380, 640, 380, 260, 600, 260, 620, 450, 850, 460, 850, 650).scrub(5, 60, 420, 310, 560, 430, 3).oval(0, 60, 400, 710, 130, 130).oval(3, 40, 400, 710, 40, 40).oval(0, 46, 780, 760, 76, 76).line(0, 40, 750, 450, 750, 300).done();
const EARTH = new Pen(8, 85).scrub(5, 130, 300, 280, 700, 720, 6).oval(0, 20, 500, 500, 270, 270).scrub(4, 80, 340, 380, 500, 520, 3).scrub(4, 70, 560, 560, 680, 660, 3).scrub(11, 40, 380, 280, 620, 300, 2).done();
const ROCKET = new Pen(7, 86).scrub(11, 100, 430, 260, 570, 700, 6).line(0, 22, 400, 720, 390, 380, 500, 130, 610, 380, 600, 720, 400, 720).scrub(1, 50, 460, 200, 540, 290, 2).oval(5, 50, 500, 420, 40, 40).oval(0, 18, 500, 420, 62, 62).line(1, 60, 400, 600, 300, 760).line(1, 60, 600, 600, 700, 760).line(0, 18, 390, 560, 270, 790, 400, 720).line(0, 18, 610, 560, 730, 790, 600, 720).done();

export interface Place { sky: [string, number][]; bird: Doodle; cry: string; insult: string; custard: string; rock?: boolean }
const NIGHT = '#2b2960';
export const PLACES: Place[] = [
  { sky: [['#bfe8f2', 0], ['#a3daf4', 0.24], ['#f4d3e2', 0.4], ['#ffc394', 0.54], ['#e58bb0', 0.68], ['#7a5cb8', 0.8], [NIGHT, 0.95]], bird: GOOSE, cry: 'HONK!', insult: 'goose', custard: '#f9d458' },
  { sky: [['#ffe0a3', 0], ['#ffd08a', 0.2], ['#ffb27a', 0.4], ['#f08f7c', 0.58], ['#b8648c', 0.76], ['#4a3a78', 0.95]], bird: PIG, cry: 'OINK!', insult: 'flying pig', custard: '#f9d458' },
  { sky: [['#3f4a8c', 0], ['#4a4a98', 0.25], ['#6a4a9c', 0.45], ['#8f4a94', 0.62], ['#4a3580', 0.8], ['#1d1a44', 0.95]], bird: PIGEON, cry: 'COO!', insult: 'pigeon', custard: '#ffd84f' },
  { sky: [['#7a2436', 0], ['#8c2c4a', 0.25], ['#6d2a68', 0.5], ['#452a6e', 0.72], ['#241d4c', 0.95]], bird: DRONE, cry: 'SMILE!', insult: 'camera', custard: '#f9d458' },
  { sky: [['#1c1a40', 0], ['#26225a', 0.35], ['#3a2a70', 0.62], ['#151232', 0.95]], bird: GOOSE, cry: 'honk?', insult: 'space goose', custard: '#ffe27a' },
];
const bar = (c: CanvasRenderingContext2D, col: string, x: number, y: number, w: number, h: number) => { c.fillStyle = col; c.fillRect(x, y, w, h); };

/** Everything around the tower. `up` is the height of the throne. */
export function backdrop(w: World, v: number, r: Rng, up: number) {
  const still = (d: Doodle, h: number, x: number, y: number, z: number) => { const p = w.prop(d, h, x, y, z, { still: true, res: 128 }); p.mesh.castShadow = p.mesh.receiveShadow = false; return p; };
  if (v === 0) green(w, { width: 34, back: -13 });
  else if (v === 1) {
    const g = ground(140, 70, '#e0bb58'); g.position.z = 10; w.set.add(g); w.add(hill(170, 12, '#d9b765', 3, 3), 0, -1, -40); w.add(hill(140, 8, '#c9a54c', 8, 4), 10, -1, -32); w.add(hill(120, 5, '#a7b95a', 5, 5), -8, -1, -24);
    const barn = new THREE.Group(), b = poster(11, 7, (c, W, H) => { bar(c, '#b8403a', 0, 0, W, H); for (let i = 1; i < 14; i++) bar(c, '#a03630', (W * i) / 14, 0, 3, H); bar(c, '#f4ead6', W * 0.32, H * 0.3, W * 0.36, H * 0.7); bar(c, '#8d2f2a', W * 0.35, H * 0.35, W * 0.3, H * 0.65); c.strokeStyle = '#f4ead6'; c.lineWidth = W * 0.02; c.beginPath(); c.moveTo(W * 0.35, H * 0.35); c.lineTo(W * 0.65, H); c.moveTo(W * 0.65, H * 0.35); c.lineTo(W * 0.35, H); c.stroke(); }, { px: 30, depth: 3 }); barn.add(b); const f = cutShape([-6, 7, -4, 10, 0, 12, 4, 10, 6, 7], 3.2, '#6f4038'); f.position.z = -1.6; barn.add(f); bake(barn); w.add(barn, -17, 0, -17);
    const t = still(TRACTOR, 5.4, 16, 0, -11); w.every((_, q) => { t.mesh.position.x = 16 + Math.sin(q * 0.35) * 2; t.mesh.position.y = Math.abs(Math.sin(q * 9)) * 0.08; });
    const hay = new THREE.InstancedMesh(new THREE.CylinderGeometry(1.5, 1.5, 1.9, 22), paint('#e8c35a'), 9), o = new THREE.Object3D(); for (let i = 0; i < 9; i++) { o.position.set((i - 4) * 7.5 + r.range(-2, 2), 1.5, -14 - r.range(0, 7)); o.rotation.set(Math.PI / 2, 0, r.range(-0.4, 0.4)); o.updateMatrix(); hay.setMatrixAt(i, o.matrix); } hay.castShadow = true; w.set.add(hay); for (let i = 0; i < 4; i++) still(TREE, 5.5, (i < 2 ? -1 : 1) * r.range(20, 30), 0, -19);
  } else if (v === 2) {
    const g = ground(140, 70, '#4b4a68'); g.position.z = 10; w.set.add(g);
    for (let i = 0; i < 9; i++) { const h = r.range(14, 34), q = r.range(6, 9), near = i % 2 === 0, x = (i - 4) * 7 + r.range(-1, 1), base = r.pick(['#33315c', '#3d3568', '#2c3a62']); const m = poster(q, h, (c, W, H) => { bar(c, base, 0, 0, W, H); const nx = Math.round(q), ny = Math.round(h / 1.5); for (let a = 0; a < nx; a++) for (let b = 0; b < ny; b++) bar(c, r.chance(0.55) ? r.pick(['#ffd97a', '#ffb86b', '#fff0b8', '#8fd6e8']) : '#25234a', ((a + 0.22) * W) / nx, ((b + 0.25) * H) / ny, (W / nx) * 0.56, (H / ny) * 0.5); }, { px: 14, depth: 2 }); m.castShadow = false; w.add(m, x, 0, near ? -17 : -25); }
    const words = r.shuffle([['CUSTARD', '#ffd34d'], ['HOTEL?', '#ff5fb4'], ['EAT', '#5fe0ff'], ['OPEN LATE', '#8dff9a'], ['NOT A BANK', '#ff8d5f']] as const); for (let i = 0; i < 4; i++) { const [t, k] = words[i]!, m = poster(7, 2, (c, W, H) => { bar(c, '#1d1a36', 0, 0, W, H); c.strokeStyle = k; c.lineWidth = H * 0.06; c.strokeRect(H * 0.1, H * 0.1, W - H * 0.2, H * 0.8); letter(c, t, W / 2, H * 0.55, W * 0.8, H * 0.62, { colour: k, font: FONT.show, weight: 400 }); }, { px: 50, depth: 0.4 }); const f = (m.material as THREE.Material[])[4] as THREE.MeshStandardMaterial; f.emissive = new THREE.Color('#ffffff'); f.emissiveMap = f.map; m.castShadow = false; w.add(m, (i % 2 ? 1 : -1) * r.range(13.5, 16), 6 + i * up * 0.17, -9); const ph = r.range(0, 9); w.every((_, q) => { f.emissiveIntensity = Math.sin(q * 2 + ph) > -0.92 ? 0.9 : 0.15; }); }
  } else if (v === 3) {
    const g = ground(140, 70, '#8a2438'); g.position.z = 10; w.set.add(g); crowd(w, 14, { x0: -19, x1: 19, z: -9, rows: 2, scale: 1 });
    for (let k = 0; k < 4; k++) { const m = poster(46, 5.5, (c, W, H) => { bar(c, k % 2 ? '#4c2050' : '#5a2558', 0, 0, W, H); for (let i = 0; i < 90; i++) { c.fillStyle = r.pick(['#8d6aa8', '#b56a88', '#d9a06a', '#6a86b8', '#7a9a80']); const x = r.next() * W, y = H * (0.25 + r.next() * 0.7); c.beginPath(); c.arc(x, y, H * 0.085, 0, 7); c.fill(); c.fillRect(x - H * 0.07, y + H * 0.07, H * 0.14, H * 0.2); } bar(c, '#f5b52e', 0, 0, W, H * 0.05); }, { px: 20, depth: 0.4 }); m.castShadow = false; w.add(m, 0, 2 + k * 6.5, -15 - k * 2.4); }
    for (const s of [-1, 1]) for (let k = 0; k < 3; k++) { const y = 9 + k * up * 0.28, tower = slab(0.5, 9, 0.5, '#3a3548', { raw: true }); w.add(tower, s * 16.5, y - 9, -8); const lamp = new THREE.Group(); for (let i = 0; i < 6; i++) { const b = new THREE.Mesh(new THREE.CircleGeometry(0.62, 18), glow('#fff3c4')); b.position.set((i % 3) * 1.4 - 1.4, Math.floor(i / 3) * 1.4, 0.32); lamp.add(b); } lamp.add(slab(4.6, 3.2, 0.5, '#24203a', { raw: true })); lamp.children[6]!.position.y = -0.9; bake(lamp); lamp.rotation.z = -s * 0.15; w.add(lamp, s * 16, y, -7.8); }
    const cup = new THREE.Group(), au = '#f5b52e'; const q = cutShape([-1.5, 4, -1.2, 2.2, -0.35, 1.4, -0.35, 0.8, -1, 0.5, -1, 0, 1, 0, 1, 0.5, 0.35, 0.8, 0.35, 1.4, 1.2, 2.2, 1.5, 4], 0.5, au); cup.add(q); for (const s of [-1, 1]) { const h = new THREE.Mesh(new THREE.TorusGeometry(0.75, 0.17, 8, 20), paint(au, 0.4)); h.position.set(s * 1.55, 3, 0.25); cup.add(h); } bake(cup); cup.scale.setScalar(1.5); w.add(cup, 12.5, 0, -5);
  } else {
    const g = ground(140, 70, '#a9acbd'); g.position.z = 10; w.set.add(g); w.add(hill(170, 9, '#8f92a8', 3, 5), 0, -1, -34); w.add(hill(140, 5.5, '#9fa2b6', 8, 7), 10, -1, -26); for (let i = 0; i < 9; i++) { const c = disc(r.range(0.8, 2.2), 0.06, '#8f92a8', 30); c.scale.z = 0.6; c.castShadow = false; w.add(c, (i - 4) * 5 + r.range(-1.5, 1.5), 0.05, r.range(-12, -4)); }
    const k = still(ROCKET, 11, -15, 0, -12); w.every((_, q) => { k.mesh.rotation.z = Math.sin(q * 0.9) * 0.02; }); const e = still(EARTH, 9, 13, up * 0.32, -15); w.every(dt => { e.mesh.rotation.z += dt * 0.03; });
  }
  // the moon looks down on everybody except those who are standing on it
  still(v === 4 ? EARTH : MOON, 6.5, 12.5, up - 5.5, -11);
  if (v !== 4) for (let i = 0; i < (v === 2 ? 8 : 14); i++) { const s = i % 2 ? 1 : -1, c = still(CLOUD, r.range(3, 5.5), s * r.range(11, 24), up * (0.12 + i * 0.062), r.range(-16, -6)), q = r.range(0.15, 0.5) * s; w.every(dt => { c.mesh.position.x -= q * dt; }); }
}
/** what the ordinary storeys of the trunk are painted with, by venue. Null means furniture */
export const TRUNKS: (((c: CanvasRenderingContext2D, W: number, H: number, r: Rng) => void) | null)[] = [null,
  (c, W, H) => { bar(c, '#b98d57', 0, 0, W, H); for (let i = 0; i < 9; i++) bar(c, i % 2 ? '#c99c64' : '#ad8250', (i * W) / 9, 0, W / 9 - 3, H); bar(c, '#8a6238', 0, H * 0.1, W, H * 0.07); bar(c, '#8a6238', 0, H * 0.8, W, H * 0.07); },
  (c, W, H, r) => { bar(c, '#5c5a86', 0, 0, W, H); for (let i = 0; i < 5; i++) for (let j = 0; j < 2; j++) bar(c, r.chance(0.6) ? '#ffd97a' : '#3a3860', W * (0.05 + i * 0.19), H * (0.12 + j * 0.45), W * 0.13, H * 0.28); bar(c, '#77749f', 0, 0, W, H * 0.05); },
  (c, W, H) => { bar(c, '#4a1c30', 0, 0, W, H); for (let i = 0; i < 12; i++) bar(c, i % 2 ? '#a82a40' : '#8c2236', (i * W) / 12, 0, W / 12 + 1, H); bar(c, '#f5b52e', 0, H * 0.9, W, H * 0.05); },
  (c, W, H) => { bar(c, '#dfe2ec', 0, 0, W, H); for (let i = 0; i < 4; i++) bar(c, i % 2 ? '#cdd1de' : '#eceef5', (i * W) / 4, 0, W / 4 - 4, H); for (const x of [0.24, 0.76]) { c.fillStyle = '#8d92a8'; c.beginPath(); c.arc(W * x, H * 0.5, H * 0.24, 0, 7); c.fill(); c.fillStyle = '#5cb8d6'; c.beginPath(); c.arc(W * x, H * 0.5, H * 0.18, 0, 7); c.fill(); } bar(c, '#d8392f', 0, H * 0.05, W, H * 0.06); }];
export { TINT };
