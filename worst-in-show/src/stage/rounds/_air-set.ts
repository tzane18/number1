import * as THREE from 'three';
import { Pen } from '../../content/sketch';
import type { Doodle } from '../../shared/doodle';
import { Rng } from '../../shared/rng';
import { bunting, corrugated, cutShape, FONT, hill, letter, paint, poster, slab, TINT } from '../world/kit';
import type { World } from '../world/world';
import { bake } from './_climb-set';

/**
 * Everything that is made of paper in Hot Air: a coast at sunrise that rolls by, a sea of cut card, a whale in red shoes,
 * a pigeon with opinions, and an armchair on a cloud. Nothing in here decides anything.
 */

// ---------------------------------------------------------------- creatures, drawn by the same hand as everybody else
const shape = (d: Doodle, fill: number, w: number, ...p: number[]): Doodle => { d.s.push({ c: 0, w, p, f: fill }); return d; };
/** The whale, looking to the right. */
export const WHALE: Doodle = (() => {
  const d: Doodle = { s: [], e: [] };
  shape(d, 6, 16, 950, 560, 915, 400, 770, 285, 570, 262, 390, 315, 260, 425, 190, 430, 140, 330, 40, 270, 55, 385, 118, 450, 50, 545, 130, 585, 215, 545, 310, 650, 490, 745, 700, 755, 880, 700);
  shape(d, 29, 10, 930, 610, 800, 640, 640, 640, 470, 620, 330, 655, 490, 738, 700, 748, 875, 694);
  const p = new Pen(4, 81).line(0, 9, 500, 660, 500, 728).line(0, 9, 580, 668, 582, 738).line(0, 9, 660, 668, 664, 740).line(0, 9, 745, 662, 750, 734).line(0, 14, 925, 560, 830, 600, 745, 575, 705, 520).dot(8, 62, 712, 530).line(29, 14, 330, 380, 390, 350).line(29, 14, 430, 330, 520, 305).line(0, 16, 500, 262, 540, 235, 580, 262).eyes([770, 420, 58], [868, 432, 48]).done();
  d.s.push(...p.s); d.e.push(...p.e); return d;
})();
/** The pigeon of the ceiling, who has had enough. */
export const PIGEON: Doodle = (() => {
  const d: Doodle = { s: [], e: [] };
  shape(d, 35, 18, 700, 620, 690, 480, 720, 330, 640, 250, 540, 290, 530, 420, 400, 480, 200, 560, 120, 640, 260, 680, 420, 740, 600, 730);
  shape(d, 10, 14, 560, 560, 420, 540, 270, 610, 400, 670, 540, 660);
  shape(d, 8, 10, 700, 440, 620, 400, 545, 420, 540, 470, 620, 480, 695, 490);
  const p = new Pen(4, 82).line(2, 30, 730, 335, 830, 370, 735, 380).line(0, 26, 590, 262, 720, 296).eyes([645, 325, 46]).done(); d.s.push(...p.s); d.e.push(...p.e); return d;
})();
const GULL = new Pen(6, 83).line(0, 26, 180, 420, 330, 330, 490, 470, 660, 330, 830, 430).line(11, 14, 330, 350, 480, 480, 660, 350).done();
const SAIL: Doodle = (() => { const d: Doodle = { s: [], e: [] }; shape(d, 1, 14, 240, 700, 240, 700, 780, 700, 780, 700, 690, 830, 340, 830); shape(d, 16, 12, 530, 640, 530, 640, 530, 160, 530, 160, 800, 640, 800, 640); shape(d, 3, 12, 480, 640, 480, 640, 480, 250, 480, 250, 280, 640, 280, 640); d.s.push(...new Pen(4, 84).line(0, 18, 505, 130, 505, 700).done().s); return d; })();

// ---------------------------------------------------------------- balloons: flat paper ones, all of them in three draw calls
const MAX = 760;
function balloonPicture(ink: boolean) {
  const c = document.createElement('canvas'); c.width = 128; c.height = 160; const g = c.getContext('2d')!;
  const body = () => { g.beginPath(); g.moveTo(64, 9); g.bezierCurveTo(108, 9, 124, 48, 118, 78); g.bezierCurveTo(112, 112, 82, 134, 65, 139); g.bezierCurveTo(46, 134, 16, 112, 10, 78); g.bezierCurveTo(4, 48, 22, 10, 64, 9); g.closePath(); }, knot = () => { g.beginPath(); g.moveTo(64, 136); g.lineTo(77, 154); g.lineTo(52, 154); g.closePath(); };
  if (!ink) { g.fillStyle = '#fff'; knot(); g.fill(); body(); g.fill(); g.save(); body(); g.clip(); g.fillStyle = 'rgba(70,20,60,.2)'; g.beginPath(); g.rect(0, 0, 128, 160); g.ellipse(52, 60, 58, 68, 0.25, 0, Math.PI * 2, true); g.fill(); g.restore(); }
  else { g.lineJoin = g.lineCap = 'round'; g.strokeStyle = '#1d1a26'; g.lineWidth = 8; knot(); g.stroke(); body(); g.stroke(); g.strokeStyle = '#fff'; g.lineWidth = 12; g.beginPath(); g.moveTo(30, 66); g.quadraticCurveTo(32, 42, 50, 30); g.stroke(); g.fillStyle = '#fff'; g.beginPath(); g.arc(32, 86, 6, 0, 7); g.fill(); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}
export class Bunches {
  private fill: THREE.InstancedMesh; private ink: THREE.InstancedMesh; private string: THREE.InstancedMesh; private n = 0; private k = 0; private o = new THREE.Object3D(); private c = new THREE.Color();
  constructor(w: World) {
    const geo = new THREE.PlaneGeometry(2, 2.5); geo.translate(0, 0, 0); const of = (t: THREE.Texture) => new THREE.MeshBasicMaterial({ map: t, alphaTest: 0.5 });
    this.fill = new THREE.InstancedMesh(geo, of(balloonPicture(false)), MAX); this.ink = new THREE.InstancedMesh(geo.clone(), of(balloonPicture(true)), MAX);
    this.string = new THREE.InstancedMesh(new THREE.CylinderGeometry(1, 1, 1, 4, 1, true), new THREE.MeshBasicMaterial({ color: '#4a3a4e' }), MAX);
    this.fill.setColorAt(0, this.c); for (const m of [this.fill, this.ink, this.string]) { m.frustumCulled = false; m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); m.count = 0; w.set.add(m); }
  }
  begin() { this.n = this.k = 0; }
  /** one balloon in the air, `r` is half its width */
  put(x: number, y: number, z: number, r: number, tilt: number, hex: THREE.Color, gold = false) {
    if (this.n >= MAX) return; const o = this.o, i = this.n++; o.position.set(x, y, z); o.rotation.set(0, 0, tilt); o.scale.set(r, r, 1); o.updateMatrix(); this.fill.setMatrixAt(i, o.matrix); this.fill.setColorAt(i, gold ? GOLD : hex); o.position.z += 0.012; o.updateMatrix(); this.ink.setMatrixAt(i, o.matrix);
  }
  tie(x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, r = 0.018) {
    if (this.k >= MAX) return; const o = this.o, dx = x1 - x0, dy = y1 - y0, l = Math.sqrt(dx * dx + dy * dy) || 0.01; o.position.set((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2); o.rotation.set(0, 0, Math.atan2(-dx, dy)); o.scale.set(r, l, r); o.updateMatrix(); this.string.setMatrixAt(this.k++, o.matrix);
  }
  end() { this.fill.count = this.ink.count = this.n; this.string.count = this.k; for (const m of [this.fill, this.ink, this.string]) { m.instanceMatrix.needsUpdate = true; m.visible = m.count > 0; } this.fill.instanceColor!.needsUpdate = true; }
}
const GOLD = new THREE.Color('#ffc61a');

// ---------------------------------------------------------------- the sky, the coast and the sea
const flat = (color: string, o: THREE.MeshBasicMaterialParameters = {}) => new THREE.MeshBasicMaterial({ color, ...o });
/** Paper that glows by itself: clouds, water and everything the sun shines through. The grain stays. */
const lit = (hex: string) => new THREE.MeshBasicMaterial({ color: hex, map: paint(hex).map });
const glowing = (m: THREE.Mesh, hex: string, side = '#e2b59a') => { m.material = [lit(hex), flat(side)]; m.castShadow = m.receiveShadow = false; return m; };
/** A fat cloud out of overlapping discs, with a rosy one behind it. `w` wide, standing on y = 0. */
export function puffy(w: number, seed: number, front = '#fffaf2', behind = '#ffc9bd'): THREE.Group {
  const g = new THREE.Group(), r = new Rng(seed), n = 6, h = w * 0.3, a = lit(front), b = lit(behind), one = (x: number, y: number, q: number) => { for (const [m, k, z, dy] of [[b, 1.0, 0, -0.09], [a, 0.96, 0.08, 0.02]] as const) { const d = new THREE.Mesh(new THREE.CircleGeometry(q * k, 26), m); d.position.set(x, y + dy * w * 0.3, z); g.add(d); } };
  for (let i = 0; i < n; i++) { const t = (i + 0.5) / n - 0.5, q = h * (0.62 + 0.5 * Math.cos(t * Math.PI)) * r.range(0.72, 0.95); one(t * w * 0.82, h * 0.55 + r.range(0, 0.25) * h * Math.cos(t * Math.PI), q * 0.72); } one(-w * 0.06, h * 1.05, h * 0.55); one(w * 0.14, h * 0.95, h * 0.5);
  bake(g); return g;
}
/** Fluffy along one edge: `up` is the way the bumps point. */
function fluff(w: number, h: number, bump: number, seed: number, down = false): number[] {
  const r = new Rng(seed), p: number[] = [], s = down ? -1 : 1; p.push(-w / 2, -h * s); let x = -w / 2;
  while (x < w / 2) { const b = Math.min(bump * r.range(0.7, 1.4), w / 2 - x + 0.01), y = r.range(-0.25, 0.25) * bump; for (let i = 0; i <= 7; i++) { const a = Math.PI * (1 - i / 7); p.push(x + b / 2 + Math.cos(a) * b / 2, (y + Math.sin(a) * b * 0.55) * s); } x += b; }
  p.push(w / 2, -h * s); return p;
}
/** A tower of cloud between two rooms of the sky. */
export function cloudWall(h: number, w: number, seed: number): THREE.Group {
  const g = new THREE.Group(), one = (k: number, hex: string, z: number, sd: number) => {
    const r = new Rng(sd), side = (s: number) => { const q: number[][] = []; let y = -4; while (y < h) { const b = r.range(1.5, 2.6); for (let i = 0; i <= 6; i++) { const a = -Math.PI / 2 + (Math.PI * i) / 6; q.push([s * (w * k * 0.5 + Math.cos(a) * b * 0.36), y + b / 2 + Math.sin(a) * b / 2]); } y += b; } return q; };
    const m = cutShape([...side(1), ...side(-1).reverse()].flat(), 0.25, hex); glowing(m, hex, '#f0b9a8'); m.position.z = z; g.add(m);
  };
  one(1.25, '#ffbfb6', -0.5, seed); one(0.95, '#ffe3d2', -0.1, seed + 1); one(0.5, '#fffaf2', 0.9, seed + 2); return g;
}
export interface Sky { sun: THREE.Group; face(n: number | ''): void; roll(d: number, dt: number): void; chair: THREE.Group; blanket: THREE.Group; lamp: THREE.Mesh; glow: THREE.Group; roof: THREE.Group; boat: THREE.Group; waves: THREE.Mesh[]; /** 1 when the clouds have made room for the sun */ out: { part: number } }

const WALLS = ['#e9a58f', '#d98f96', '#f0bb8e', '#c98aa0', '#e8c49a', '#b98cab'], ROOFS = ['#9a4c62', '#7d4a75', '#b3594f', '#6b4a80'];
function house(w: number, h: number, r: Rng): THREE.Group {
  const g = new THREE.Group(), c = r.pick(WALLS), roof = r.pick(ROOFS), rows = Math.max(1, Math.round(h / 1.7)), cols = Math.max(2, Math.round(w / 1.3)), lit = Array.from({ length: rows * cols }, () => r.chance(0.35)), door = r.int(0, cols - 1), shut = r.pick(['#5f7f8f', '#7b5a86', '#8a5a4a']);
  g.add(poster(w, h, (q, W, H) => {
    q.fillStyle = c; q.fillRect(0, 0, W, H); q.fillStyle = 'rgba(255,240,210,.35)'; for (let i = 0; i < 7; i++) q.fillRect(((i * 37) % 90) / 100 * W, ((i * 53) % 90) / 100 * H, W * 0.09, H * 0.02);
    const cw = W / cols, ch = H / rows; for (let i = 0; i < rows; i++) for (let j = 0; j < cols; j++) { const x = (j + 0.5) * cw, y = (i + 0.5) * ch, a = cw * 0.23, b = ch * 0.27; if (i === rows - 1 && j === door) { q.fillStyle = shut; q.beginPath(); q.roundRect(x - a, y - b * 0.5, a * 2, ch, [a, a, 0, 0]); q.fill(); q.fillStyle = '#ffd98a'; q.beginPath(); q.arc(x + a * 0.55, y + b * 0.7, 3, 0, 7); q.fill(); continue; } q.fillStyle = shut; q.fillRect(x - a * 1.7, y - b, a * 0.6, b * 2); q.fillRect(x + a * 1.1, y - b, a * 0.6, b * 2); q.fillStyle = '#fff3dc'; q.fillRect(x - a - 2, y - b - 3, a * 2 + 4, b * 2 + 6); q.fillStyle = lit[i * cols + j] ? '#ffd45e' : '#8f7f9f'; q.fillRect(x - a, y - b, a * 2, b * 2); q.fillStyle = '#fff3dc'; q.fillRect(x - 1.5, y - b, 3, b * 2); q.fillRect(x - a, y - 1.5, a * 2, 3); }
  }, { px: 44, depth: 0.5 }));
  const top = r.range(1.1, 1.9), kind = r.int(0, 2), pts = kind === 0 ? [-w * 0.58, 0, 0, top, w * 0.58, 0] : kind === 1 ? [-w * 0.56, 0, -w * 0.36, top * 0.9, w * 0.36, top * 0.9, w * 0.56, 0] : [-w * 0.55, 0, -w * 0.55, 0.45, -w * 0.33, 0.45, -w * 0.33, 0.95, -w * 0.14, 0.95, -w * 0.14, 1.5, w * 0.14, 1.5, w * 0.14, 0.95, w * 0.33, 0.95, w * 0.33, 0.45, w * 0.55, 0.45, w * 0.55, 0];
  const t = cutShape(pts, 0.7, roof); t.position.set(0, h, -0.32); g.add(t); const ch = slab(0.5, 1.3, 0.5, '#8a5568', { raw: true }); ch.position.set(w * 0.25, h + 0.35, -0.5); g.add(ch); const pot = slab(0.62, 0.18, 0.6, '#6a4258', { raw: true }); pot.position.set(w * 0.25, h + 1.6, -0.5); g.add(pot); return g;
}
function church(): THREE.Group { const g = new THREE.Group(), r = new Rng(5); const n = house(4.4, 3.4, r); g.add(n); const t = poster(2.2, 6.4, (q, W, H) => { q.fillStyle = '#ecc7a2'; q.fillRect(0, 0, W, H); q.fillStyle = '#fff6e2'; q.beginPath(); q.arc(W / 2, H * 0.17, W * 0.33, 0, 7); q.fill(); q.strokeStyle = '#4a3a4e'; q.lineWidth = 5; q.stroke(); q.beginPath(); q.moveTo(W / 2, H * 0.17); q.lineTo(W / 2, H * 0.09); q.moveTo(W / 2, H * 0.17); q.lineTo(W * 0.66, H * 0.2); q.stroke(); q.fillStyle = '#7d4a75'; q.beginPath(); q.roundRect(W * 0.34, H * 0.42, W * 0.32, H * 0.2, [W * 0.16, W * 0.16, 0, 0]); q.fill(); }, { px: 50, depth: 0.8 }); t.position.x = -2.8; g.add(t); const s = cutShape([-1.35, 0, 0, 3.6, 1.35, 0], 0.8, '#7d4a75'); s.position.set(-2.8, 6.4, -0.4); g.add(s); const cock = cutShape([0, 0, 0.5, 0.1, 0.7, 0.5, 0.2, 0.35, -0.3, 0.55, -0.25, 0.1], 0.06, TINT.gold); cock.position.set(-2.85, 10, 0); g.add(cock); return g; }
function mill(): THREE.Group { const g = new THREE.Group(), b = cutShape([-1.6, 0, -1.0, 5, 1.0, 5, 1.6, 0], 0.8, '#f3dcc0'); g.add(b); const c = cutShape([-1.2, 0, -0.7, 1.1, 0.7, 1.1, 1.2, 0], 0.9, '#b3594f'); c.position.y = 5; g.add(c); bake(g); const s = new THREE.Group(); s.name = 'sails'; for (let i = 0; i < 4; i++) { const a = cutShape([-0.12, 0, 0.12, 0, 0.7, 0.8, 0.7, 3.6, -0.12, 3.6], 0.08, i % 2 ? '#fffaf0' : '#ffd98a'); a.rotation.z = (i * Math.PI) / 2; s.add(a); } bake(s); s.position.set(0, 5.4, 1); g.add(s); return g; }
function lighthouse(): THREE.Group { const g = new THREE.Group(); for (let i = 0; i < 6; i++) { const a = 1.5 - i * 0.14, m = cutShape([-a, 0, -a + 0.14, 1.35, a - 0.14, 1.35, a, 0], 1, i % 2 ? '#fff6e8' : '#e0503e'); m.position.y = i * 1.35; g.add(m); } const l = slab(1.7, 0.2, 1.3, '#4a3a4e', { raw: true }); l.position.set(0, 8.1, 0.4); g.add(l); const q = slab(1.1, 1.0, 0.8, '#ffe07a', { raw: true }); q.position.set(0, 8.3, 0.4); g.add(q); const h = cutShape([-0.95, 0, 0, 1.0, 0.95, 0], 1, '#e0503e'); h.position.y = 9.3; g.add(h); const rk = cutShape([-4.5, -3, -3.6, 0.2, -2, 0.9, 0.2, 0.5, 2.2, 0.8, 3.6, 0, 4.4, -3], 1.2, '#8a7391'); rk.position.z = 0.4; g.add(rk); return g; }
function island(r: Rng): THREE.Group { const g = new THREE.Group(), w = r.range(5, 8); g.add(cutShape([-w / 2, -3, -w * 0.38, 0.4, -w * 0.12, 1.5, w * 0.16, 1.2, w * 0.36, 0.5, w / 2, -3], 0.8, '#8fb08a')); const h = house(1.7, 1.5, r); h.position.set(-w * 0.06, 1.2, -0.3); g.add(h); return g; }

/** The whole place. `v` is the height of the picture, `len` how far the journey goes. */
export function sky(w: World, r: Rng, v: number, half: number, len: number, chairY: number): Sky {
  const far = (o: THREE.Object3D, x: number, y: number, z: number) => { o.traverse(q => { q.castShadow = false; }); return w.add(o, x, y, z); };
  // ---- the air itself: a painted sheet, and cut bands of light in front of it
  const c = document.createElement('canvas'); c.width = 256; c.height = 512; { const g = c.getContext('2d')!, l = g.createLinearGradient(0, 0, 0, 512); for (const [k, h] of [[0, '#4fa9c4'], [0.3, '#8fd0cf'], [0.52, '#ffe7ae'], [0.72, '#ffc37d'], [0.86, '#ff9d7a'], [1, '#f2808a']] as const) l.addColorStop(k, h); g.fillStyle = l; g.fillRect(0, 0, 256, 512); const q = new Rng(3); for (let i = 0; i < 240; i++) { g.strokeStyle = q.chance(0.5) ? 'rgba(255,255,255,.07)' : 'rgba(200,90,90,.05)'; g.lineWidth = q.range(1, 5); const x = q.range(-40, 256), y = q.range(0, 512); g.beginPath(); g.moveTo(x, y); g.lineTo(x + q.range(20, 110), y + q.range(-3, 3)); g.stroke(); } }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; const sheet = new THREE.Mesh(new THREE.PlaneGeometry(260, 110), new THREE.MeshBasicMaterial({ map: t })); w.add(sheet, 0, 30, -62);
  // ---- the sun, with a face that can count
  const sun = new THREE.Group(), spokes = new THREE.Group(), R = v * 0.27; for (let i = 0; i < 18; i++) { const a = (i / 18) * Math.PI * 2, b = i % 2 ? 1.75 : 1.42, m = new THREE.Mesh(new THREE.ShapeGeometry(new THREE.Shape([[a - 0.11, 1.08], [a, b], [a + 0.11, 1.08]].map(([p, q]) => new THREE.Vector2(Math.cos(p!) * q! * R, Math.sin(p!) * q! * R)))), flat(i % 2 ? '#fff0b8' : '#ffd76a')); spokes.add(m); } bake(spokes); sun.add(spokes);
  { const halo = new THREE.Mesh(new THREE.CircleGeometry(R * 2.5, 48), flat('#fff2c2', { transparent: true, opacity: 0.28, depthWrite: false })); halo.position.z = -0.6; sun.add(halo); const h2 = new THREE.Mesh(new THREE.CircleGeometry(R * 1.12, 48), flat('#f7a93c')); h2.position.z = 0.15; sun.add(h2); }
  const fc = document.createElement('canvas'); fc.width = fc.height = 384; const fg = fc.getContext('2d')!, ft = new THREE.CanvasTexture(fc); ft.colorSpace = THREE.SRGBColorSpace; const disc = new THREE.Mesh(new THREE.CircleGeometry(R, 56), new THREE.MeshBasicMaterial({ map: ft })); disc.position.z = 0.3; sun.add(disc);
  const face = (n: number | '') => {
    fg.fillStyle = '#ffd64a'; fg.fillRect(0, 0, 384, 384); fg.fillStyle = '#ffe58c'; fg.beginPath(); fg.arc(165, 160, 130, 0, 7); fg.fill(); fg.lineCap = 'round'; fg.strokeStyle = '#8a4b2a';
    if (n === '') { fg.lineWidth = 12; for (const x of [125, 259]) { fg.beginPath(); fg.arc(x, 165, 34, 0.15 * Math.PI, 0.85 * Math.PI); fg.stroke(); } fg.beginPath(); fg.arc(192, 205, 62, 0.2 * Math.PI, 0.8 * Math.PI); fg.stroke(); fg.fillStyle = '#ff9a6b'; for (const x of [84, 300]) { fg.beginPath(); fg.arc(x, 232, 25, 0, 7); fg.fill(); } }
    else letter(fg, String(n), 192, 212, 320, 300, { font: FONT.show, weight: 400, colour: n <= 3 ? '#d8392f' : '#8a4b2a' });
    ft.needsUpdate = true;
  }; face(''); w.add(sun, half * 0.2, v * 0.36, -44);
  // ---- hills, far away and slow
  const back: [THREE.Object3D, number, number][] = []; const lay = (o: THREE.Object3D, x: number, y: number, z: number, k: number) => { far(o, x, y, z); back.push([o, x, k]); };
  for (const [i, hex, z, k, h] of [[1, '#f7a888', -38, 0.12, 9], [2, '#e58f92', -30, 0.2, 7.4], [3, '#c97f9c', -22, 0.32, 5.6]] as const) { const m = hill(len * k + 170, h, hex, i * 2.3, 9 + i * 2); m.material = [flat(hex), flat(hex)]; lay(m, (len * k) / 2, -2.4, z, k); }
  // ---- clouds on strings, as in every good toy theatre
  const clouds: { o: THREE.Object3D; x: number; k: number; y: number }[] = [], span = half * 4.2;
  for (let i = 0; i < 9; i++) { const deep = i % 3, z = [-13, -19, -26][deep]!, q = r.range(5, 8.4) * (1 + deep * 0.25) * (v / 17), g = puffy(q, 70 + i, ['#fffaf2', '#fff0dc', '#ffe6c4'][deep], ['#ffc4b8', '#ffcdb0', '#ffd6a6'][deep]); const st = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 40, 4), flat('#c98f86')); st.position.set(0, 20 + q * 0.3, -0.05); g.add(st); const y = r.range(v * 0.3, v * 0.86); w.add(g, 0, y, z); clouds.push({ o: g, y, x: ((i + r.range(0.1, 0.8)) / 9) * span, k: [0.5, 0.36, 0.24][deep]! }); }
  // ---- the coast: a village, a harbour, islands, and then nothing but water
  const near: { o: THREE.Object3D; x: number }[] = [], put = (o: THREE.Object3D, x: number, y = -0.7, z = -7, b = true) => { if (b) bake(o); far(o, x, y, z); near.push({ o, x }); return o; };
  const town = len * 0.42; let x = -half - 8, i = 0; const big = r.shuffle(['church', 'mill']);
  while (x < town) { if (i === 5 || i === 11) { const what = big.pop(); if (what === 'mill') { put(mill(), x + 3, 0.6, -8.5, false); x += 6; } else if (what) { put(church(), x + 4.6, 0, -8.5); x += 8.4; } } const a = r.range(3, 4.8), h = r.range(2.2, 4.4); put(house(a, h, r), x + a / 2, 0, -7 - r.range(0, 1.6)); x += a + r.range(-0.1, 0.9); i++; if (i % 4 === 0) put(bunting([-3.5, 5.4, 0], [3.5, 5.9, 0], 12), x, 0, -6, false); }
  const quay = slab(town + half + 16, 1.1, 1.4, '#a98299'); put(quay, (town - half - 6) / 2, -0.75, -6.2, false);
  put(lighthouse(), town + 11, 0.2, -7.5); for (let k = 0; k < 5; k++) { const b = w.prop(SAIL, r.range(2.6, 4), 0, -0.6, k % 2 ? -4.6 : -9, { still: true }); b.sway = 0.05; b.mesh.castShadow = false; near.push({ o: b.mesh, x: town + 4 + k * ((len + half - town) / 5) + r.range(0, 4) }); }
  for (let k = 0; k < 3; k++) put(island(r), town + 26 + k * ((len - town) / 3) + r.range(0, 6), -0.3, -10 - k * 2);
  const gulls = Array.from({ length: 4 }, (_, k) => { const g = w.prop(GULL, r.range(0.9, 1.3), 0, 0, -5 - k * 2); g.mesh.castShadow = false; return { g, ph: r.range(0, 6), y: r.range(v * 0.35, v * 0.7), k: r.range(1.2, 2.2) }; });
  // ---- the sea: strips of card, each going its own way
  const waves: THREE.Mesh[] = []; const strip = (hex: string, z: number, y: number, amp: number, l: number, k: number) => { const p: number[] = [-75, -14]; for (let j = 0; j <= 300; j++) { const q = (j / 300 - 0.5) * 150, a = ((q / l) % 1 + 1) % 1; p.push(q, amp * (1 - 2 * Math.abs(a - 0.5)) ** 1.6 * 2 - amp); } p.push(75, -14); const m = glowing(cutShape(p, 0.35, hex), hex, '#fff0c8'); m.userData = { l, k, y }; w.add(m, 0, y, z); waves.push(m); };
  strip('#ffd98f', -16, -0.25, 0.2, 5, 0.4); strip('#ffc27f', -12, -0.55, 0.25, 6, 0.55); strip('#9fdccb', -5.2, -0.55, 0.3, 5, 0.9); strip('#5cc2c0', -2.6, -0.8, 0.32, 6, 1.05); strip('#2fa3b5', 2.4, -0.75, 0.36, 5.4, 1.3); strip('#1c84a0', 3.7, -1.3, 0.4, 7, 1.6);
  // ---- the ceiling: a bank of cloud along the top edge, where a pigeon lives
  const roof = new THREE.Group(); { const a = cutShape(fluff(half * 3.4, 6, 3.6, 21, true), 0.25, '#f4c3bd'), b = cutShape(fluff(half * 3.4, 6, 2.9, 22, true), 0.25, '#fff4e4'); glowing(a, '#ffc4b8', '#f0b09c'); glowing(b, '#fff6ea', '#f3c9b2'); a.position.set(0.8, -0.35, -0.5); b.position.y = 0.35; roof.add(a, b); roof.traverse(q => { q.castShadow = false; }); }
  w.add(roof, 0, v - 2.2, -1.7);
  // ---- the armchair
  const chair = new THREE.Group(), body = new THREE.Group(), V = '#c93a5b', V2 = '#a72a4c', add = (m: THREE.Object3D, x1: number, y1: number, z1: number) => { m.position.set(x1, y1, z1); body.add(m); return m; };
  const round = (a: number, b: number, d: number, hex: string, q = 0.5) => { const s = new THREE.Shape(); s.moveTo(-a / 2 + q, 0); s.lineTo(a / 2 - q, 0); s.quadraticCurveTo(a / 2, 0, a / 2, q); s.lineTo(a / 2, b - q); s.quadraticCurveTo(a / 2, b, a / 2 - q, b); s.lineTo(-a / 2 + q, b); s.quadraticCurveTo(-a / 2, b, -a / 2, b - q); s.lineTo(-a / 2, q); s.quadraticCurveTo(-a / 2, 0, -a / 2 + q, 0); const m = new THREE.Mesh(new THREE.ExtrudeGeometry(s, { depth: d, bevelEnabled: false, curveSegments: 8 }), [paint(hex), corrugated()]); m.castShadow = m.receiveShadow = true; return m; };
  add(round(5.0, 5.4, 0.5, V2, 1.6), 0, 0.5, -1.2); add(round(4.2, 4.6, 0.3, V, 1.3), 0, 0.8, -0.72); for (let k = 0; k < 7; k++) { const b = new THREE.Mesh(new THREE.CircleGeometry(0.13, 12), paint(TINT.gold)); add(b, [-1.2, 0, 1.2, -0.6, 0.6, -1.2, 1.2][k]!, [4.5, 4.7, 4.5, 3.8, 3.8, 3.1, 3.1][k]!, -0.4); }
  add(round(3.6, 1.2, 1.7, V, 0.3), 0, 0.5, -0.4); for (const s of [-1, 1]) { add(round(1.25, 2.7, 2, V2, 0.6), s * 2.25, 0.3, -0.5); const e = new THREE.Mesh(new THREE.CircleGeometry(0.42, 20), paint(TINT.gold)); add(e, s * 2.25, 2.35, 1.53); const l = slab(0.35, 0.8, 0.35, '#7a4a35', { raw: true }); add(l, s * 1.9, -0.4, 1.1); }
  { const lace: number[] = [-1.3, 0]; for (let k = 0; k < 6; k++) for (let j = 1; j <= 4; j++) { const a = Math.PI + (j / 4) * Math.PI; lace.push(-1.3 + (k + 0.5) * (2.6 / 6) + Math.cos(a) * 0.21, Math.sin(a) * 0.24); } lace.push(1.3, 0, 1.3, 0.9, -1.3, 0.9); add(cutShape(lace, 0.05, '#fffaf0'), 0, 4.75, -0.38); }
  // a lamp and a cup of something hot
  add(slab(1.5, 0.16, 1.1, '#8a5a3c', { raw: true }), 4.1, 1.75, 0); add(slab(0.2, 1.8, 0.2, '#7a4a35', { raw: true }), 4.1, 0, 0); add(slab(0.12, 1.5, 0.12, TINT.gold, { raw: true }), 4.3, 1.9, -0.1); add(cutShape([-0.24, 0, 0.24, 0, 0.2, 0.42, -0.2, 0.42], 0.3, '#5cb8d6'), 3.75, 1.91, 0.2);
  bake(body); chair.add(body); const lamp = cutShape([-0.85, 0, 0.85, 0, 0.45, 1.1, -0.45, 1.1], 0.5, '#b9a06a'); lamp.material = new THREE.MeshBasicMaterial({ color: '#b99a68' }); lamp.position.set(4.3, 3.1, -0.3); chair.add(lamp);
  const glow = new THREE.Group(); for (let k = 0; k < 16; k++) { const a = (k / 16) * Math.PI * 2, m = new THREE.Mesh(new THREE.ShapeGeometry(new THREE.Shape([new THREE.Vector2(0, 0), new THREE.Vector2(Math.cos(a) * 26, Math.sin(a) * 26), new THREE.Vector2(Math.cos(a + 0.2) * 26, Math.sin(a + 0.2) * 26)])), flat('#fff1b4', { transparent: true, opacity: 0.5, depthWrite: false })); m.material.side = THREE.DoubleSide; glow.add(m); } bake(glow); for (const q of glow.children) { q.renderOrder = -1; } glow.position.set(0, 3, -4); glow.scale.setScalar(0.01); glow.visible = false; chair.add(glow);
  // it stands on a cloud
  { const a = puffy(16, 91), b = puffy(9, 92), c1 = puffy(7.5, 93), c2 = puffy(6.5, 94); a.position.set(0.3, -3.3, -2.2); b.position.set(-3.6, -2.7, 1.5); c1.position.set(3.7, -2.5, 1.55); c2.position.set(0.4, -2.6, 1.7); chair.add(a, b, c1, c2); }
  // and a blanket that knows what to do
  const blanket = new THREE.Group(), q = poster(4.3, 1.95, (g, W, H) => { const col = ['#ffd76a', '#5cb8d6', '#fff6e2', '#f28a7a', '#8fc98a', '#caa6f2']; for (let a = 0; a < 6; a++) for (let b = 0; b < 4; b++) { g.fillStyle = col[(a * 2 + b * 3) % 6]!; g.fillRect((a * W) / 6, (b * H) / 4, W / 6 + 1, H / 4 + 1); g.fillStyle = 'rgba(60,30,60,.28)'; if ((a + b) % 2) { g.beginPath(); g.arc(((a + 0.5) * W) / 6, ((b + 0.5) * H) / 4, W / 30, 0, 7); g.fill(); } } g.strokeStyle = '#fffaf0'; g.lineWidth = 5; g.setLineDash([12, 9]); for (let a = 1; a < 6; a++) { g.beginPath(); g.moveTo((a * W) / 6, 0); g.lineTo((a * W) / 6, H); g.stroke(); } for (let b = 1; b < 4; b++) { g.beginPath(); g.moveTo(0, (b * H) / 4); g.lineTo(W, (b * H) / 4); g.stroke(); } g.setLineDash([]); g.lineWidth = 14; g.strokeRect(5, 5, W - 10, H - 10); }, { px: 90, depth: 0.14 }); blanket.add(q); blanket.position.set(0, 0.1, 1.75); blanket.scale.y = 0.02; blanket.visible = false; chair.add(blanket);
  w.add(chair, 0, chairY, -1.2); chair.visible = false;
  // ---- a rowing boat for the judges
  const boat = new THREE.Group(); boat.add(cutShape([-2.7, 1.1, 2.9, 1.25, 2.2, 0.1, 1.6, -0.4, -1.6, -0.4, -2.2, 0.1], 0.5, '#fff3dc')); const st2 = cutShape([-2.62, 0.8, 2.72, 0.95, 2.55, 0.6, -2.45, 0.45], 0.06, '#d8392f'); st2.position.z = 0.5; boat.add(st2); const nm = poster(2.2, 0.5, (g, W, H) => { g.fillStyle = '#fff3dc'; g.fillRect(0, 0, W, H); letter(g, 'JUDGES', W / 2, H * 0.55, W * 0.9, H * 0.9, { font: FONT.show, weight: 400, colour: '#24305e' }); }, { px: 70, depth: 0.03 }); nm.position.set(0, -0.08, 0.53); boat.add(nm); bake(boat); boat.scale.setScalar(1.45); far(boat, 0, -0.5, -3.6);
  const out: { part: number } = { part: 0 };
  const roll = (d: number, dt: number) => {
    spokes.rotation.z += dt * 0.12; for (const [o, x0, k] of back) o.position.x = x0 - d * k;
    for (const a of clouds) { const x = ((((a.x - d * a.k - w.time * 0.25) % span) + span) % span) - span / 2; a.o.position.x = x; a.o.position.y = a.y + out.part * Math.max(0, 1 - Math.abs(x) / (half * 0.9)) * v * 0.75; }
    for (const a of near) { const q = a.x - d; a.o.position.x = q; a.o.visible = Math.abs(q) < half * 1.45 + 12; const s = a.o.visible ? a.o.getObjectByName('sails') : null; if (s) s.rotation.z += dt * 1.1; }
    for (const m of waves) { const { l, k, y } = m.userData as { l: number; k: number; y: number }; m.position.x = -((d * k + w.time * 0.7 * k) % l); m.position.y = y + Math.sin(w.time * 1.1 + k * 5) * 0.09; }
    for (const a of gulls) { const q = ((w.time * a.k + a.ph * 9) % (half * 3)) - half * 1.5; a.g.mesh.position.set(-q, a.y + Math.sin(w.time * 0.9 + a.ph) * 0.8, a.g.mesh.position.z); a.g.mesh.scale.y = 0.75 + Math.sin(w.time * 7 + a.ph) * 0.3; }
  };
  return { sun, face, roll, chair, blanket, lamp, glow, roof, boat, waves, out };
}
/** A jet of water that can be as tall as it likes. */
export function jet(): { o: THREE.Group; set(h: number, wide: number): void } {
  const o = new THREE.Group(), a = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 0.3), lit('#c2eef0')), b = new THREE.Mesh(new THREE.BoxGeometry(0.55, 1, 0.34), lit('#ffffff')), c = puffy(3.6, 41, '#ffffff', '#c2eef0'); for (const m of [a, b]) { m.geometry.translate(0, 0.5, 0); o.add(m); } c.position.z = -0.1; o.add(c); o.traverse(q => { q.castShadow = false; }); o.visible = false;
  return { o, set(h, wide) { o.visible = h > 0.05 && wide > 0.03; a.scale.set(wide, Math.max(0.01, h), 1); b.scale.set(wide, Math.max(0.01, h), 1); c.position.y = h; c.scale.setScalar(Math.max(0.01, wide * 0.8)); } };
}
const dark = (hex: string) => { const c = new THREE.Color(hex); return 0.3 * c.r + 0.59 * c.g + 0.11 * c.b < 0.42; };
/** The one name that everybody should read, as big as the armchair. It hangs from the balloons it was paid with. */
export function nameBanner(name: string, c: string): THREE.Group {
  const o = new THREE.Group(), m = poster(13.6, 2.8, (g, W, H) => {
    g.fillStyle = c; g.fillRect(0, 0, W, H); g.fillStyle = '#fffaf0'; g.fillRect(H * 0.09, H * 0.09, W - H * 0.18, H * 0.82); g.strokeStyle = c; g.lineWidth = H * 0.025; g.setLineDash([H * 0.09, H * 0.06]); g.strokeRect(H * 0.15, H * 0.15, W - H * 0.3, H * 0.7); g.setLineDash([]);
    letter(g, name, W / 2, H * 0.53, W * 0.86, H * 1.06, { font: FONT.show, weight: 400, colour: '#24305e' });
  }, { px: 80, depth: 0.14 }); m.castShadow = false; o.add(m); o.position.z = 0.5; return o;
}
/** The names under the columns of the chart, written upwards as on every proper chart. All of them are one picture. */
export function namesBelow(l: { name: string; c: string }[], gap: number): THREE.Mesh {
  const px = Math.min(52, 4000 / (l.length * gap)), H = 4.1, c = document.createElement('canvas'); c.width = Math.round(l.length * gap * px); c.height = Math.round(H * px); const g = c.getContext('2d')!, wide = Math.min(1.35, gap * 0.88) * px;
  l.forEach((q, i) => { const x = (i + 0.5) * gap * px; g.fillStyle = '#fffaf0'; g.beginPath(); g.roundRect(x - wide / 2, 0, wide, c.height, wide * 0.24); g.fill(); g.fillStyle = q.c; g.beginPath(); g.roundRect(x - wide / 2 + 3, 3, wide - 6, c.height - 6, wide * 0.2); g.fill(); g.save(); g.translate(x, c.height / 2); g.rotate(-Math.PI / 2); letter(g, q.name, 0, wide * 0.04, c.height * 0.9, wide * 0.78, { colour: dark(q.c) ? '#ffffff' : '#1d1a26' }); g.restore(); });
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; const p = new THREE.PlaneGeometry(l.length * gap, H); p.translate(0, H / 2, 0); return new THREE.Mesh(p, new THREE.MeshBasicMaterial({ map: t, alphaTest: 0.5 }));
}
