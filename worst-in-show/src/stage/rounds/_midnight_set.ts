import * as THREE from 'three';
import { CLOUD } from '../../content/cast';
import { Pen } from '../../content/sketch';
import { Rng } from '../../shared/rng';
import { bunting, corrugated, cutShape, FONT, letter, paint, poster, rope, slab, TINT } from '../world/kit';
import type { World } from '../world/world';
import { bake } from './_climb-set';

/**
 * The clock tower of The Midnight Crown, all of it cardboard: a street with lamps at the bottom, a pendulum as big as a bus,
 * and a glowing dial with cogs behind it. Everything faces the audience like a poster, and the middle of the dial is the point 0, 0.
 */
export const Z = { dial: 0.35, num: 0.5, mins: 0.8, body: 1.35, slap: 1.75, hand: 2, plate: 2.35, rider: 2.75, leap: 3.3, ball: 3.8 };
export const NIGHT = { sky: '#14205c', brick: '#4a3f86', brickDark: '#3a3070', stone: '#8c7fc4', cream: '#ffeeb8', gold: '#ffc233', goldDark: '#c98a12', brass: '#d9932a', navy: '#1c2458' };

/** a cuckoo, and a very large one lives above the twelve */
export const CUCKOO = new Pen(8, 501).scrub(4, 110, 330, 420, 660, 700, 6).oval(0, 20, 500, 570, 220, 190).oval(4, 90, 560, 330, 60, 56).oval(0, 20, 560, 320, 118, 108).line(2, 52, 670, 310, 830, 330).line(2, 40, 670, 350, 800, 372).line(0, 18, 400, 520, 330, 640, 470, 660).line(3, 30, 520, 220, 500, 120).line(3, 30, 560, 212, 580, 110).line(3, 26, 610, 230, 660, 150).line(1, 40, 430, 480, 640, 480).eyes([545, 300, 52], [625, 290, 44]).done();
const MOON = new Pen(8, 502).oval(3, 170, 500, 500, 205, 200).oval(3, 170, 500, 500, 85, 80).oval(0, 20, 500, 500, 290, 285).line(0, 20, 380, 610, 480, 680, 610, 630, 640, 590).oval(8, 40, 350, 560, 34, 24).oval(8, 40, 670, 540, 30, 24).line(1, 40, 330, 250, 480, 90, 690, 240).dot(7, 80, 480, 80).line(0, 18, 300, 262, 480, 70, 720, 250, 300, 262).eyes([420, 440, 56], [590, 430, 66]).done();
const OWL = new Pen(8, 503).scrub(9, 110, 360, 330, 640, 760, 7).oval(0, 20, 500, 540, 190, 260).line(0, 20, 340, 360, 320, 240, 430, 300).line(0, 20, 570, 300, 690, 240, 660, 360).line(2, 40, 490, 500, 510, 540).line(0, 16, 400, 620, 440, 660, 480, 620, 520, 660, 560, 620, 600, 660).eyes([420, 420, 74], [580, 420, 74]).done();
const BAT = new Pen(8, 504).scrub(4, 70, 430, 420, 570, 600, 4).oval(0, 18, 500, 510, 90, 110).line(0, 22, 420, 480, 300, 360, 160, 420, 230, 500, 300, 480, 340, 560, 420, 540).line(0, 22, 580, 480, 700, 360, 840, 420, 770, 500, 700, 480, 660, 560, 580, 540).eyes([465, 480, 34], [535, 480, 34]).done();

const gilt = new Map<string, THREE.MeshStandardMaterial>();
/** poster paint that shines a little by itself: gold has to look like gold at night */
function shiny(hex: string, own = 0.38): THREE.MeshStandardMaterial { const k = hex + own; let m = gilt.get(k); if (!m) { m = paint(hex, 0.6).clone(); m.emissive = new THREE.Color(hex); m.emissiveIntensity = own; m.userData.keep = true; gilt.set(k, m); } return m; }
/** a shape and a dark line all round it, like everything that is drawn here */
function bold(pts: number[], depth: number, hex: string, line = 0.13): THREE.Group {
  const g = new THREE.Group(), a = cutShape(pts, depth, hex); a.material = [shiny(hex), corrugated()]; g.add(a);
  const s = new THREE.Shape(); s.moveTo(pts[0]!, pts[1]!); for (let i = 2; i < pts.length; i += 2) s.lineTo(pts[i]!, pts[i + 1]!); s.closePath(); const b = new THREE.Mesh(new THREE.ExtrudeGeometry(s, { depth: 0.02, bevelEnabled: true, bevelSize: line, bevelThickness: 0.01, bevelSegments: 1 }), paint(TINT.ink)); b.position.z = -0.04; g.add(b); return g;
}
const glow = (hex: string) => new THREE.MeshBasicMaterial({ color: hex });
const ring = (r0: number, r1: number, hex: string, z: number, seg = 96) => { const m = new THREE.Mesh(new THREE.RingGeometry(r0, r1, seg), paint(hex)); m.position.z = z; m.receiveShadow = true; return m; };
const cog = (r: number, teeth: number, hex: string) => { const p: number[] = []; for (let i = 0; i < teeth * 4; i++) { const a = ((i + 0.5) / (teeth * 4)) * Math.PI * 2, q = i % 4 < 2 ? r : r * 0.8; p.push(Math.cos(a) * q, Math.sin(a) * q); } const g = new THREE.Group(); g.add(bold(p, 0.22, hex, 0.05)); const h = ring(r * 0.32, r * 0.46, NIGHT.goldDark, 0.24, 28); g.add(h); for (let i = 0; i < 4; i++) { const s = new THREE.Mesh(new THREE.CircleGeometry(r * 0.13, 16), paint('#6b3c10')); s.position.set(Math.cos((i * Math.PI) / 2) * r * 0.61, Math.sin((i * Math.PI) / 2) * r * 0.61, 0.235); g.add(s); } return bake(g); };

/** a golden card crown with sweets on it */
export function crown(): THREE.Group {
  const g = new THREE.Group(), b = bold([-0.78, 0, 0.78, 0, 1, 1.05, 0.46, 0.6, 0, 1.3, -0.46, 0.6, -1, 1.05], 0.24, NIGHT.gold, 0.09); for (const q of [...b.children]) { q.position.z -= 0.12; g.add(q); }
  const band = slab(1.62, 0.26, 0.32, '#d8392f', { raw: true }); band.position.set(0, 0.04, 0); g.add(band);
  for (const [x, y, c, r] of [[-1, 1.12, '#e5342b', 0.17], [0, 1.4, '#2563d9', 0.21], [1, 1.12, '#23994a', 0.17], [-0.42, 0.17, '#fffaf0', 0.1], [0, 0.17, '#fffaf0', 0.1], [0.42, 0.17, '#fffaf0', 0.1]] as const) { const s = new THREE.Mesh(new THREE.SphereGeometry(r, 14, 10), paint(c, 0.4)); s.position.set(x, y, 0.12); s.castShadow = true; g.add(s); }
  return bake(g) as THREE.Group;
}
/** one enormous white glove on a noodle of an arm. The wrist is at 0, 0 */
export function glove(): THREE.Group {
  const g = new THREE.Group(), white = shiny('#ffffff', 0.5), ink = paint(TINT.ink, 0.6);
  const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.2, 5, 10), ink); arm.position.y = -2.5; g.add(arm);
  const cuff = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.17, 10, 22), white); cuff.rotation.x = Math.PI / 2; cuff.position.y = 0.05; g.add(cuff);
  const palm = new THREE.Mesh(new THREE.SphereGeometry(0.62, 20, 16), white); palm.scale.set(1.05, 1, 0.7); palm.position.y = 0.62; g.add(palm);
  for (const [x, y, a, l] of [[-0.5, 1.15, 0.42, 0.5], [-0.1, 1.32, 0.06, 0.6], [0.34, 1.22, -0.32, 0.52], [0.76, 0.74, -1.05, 0.36]] as const) { const f = new THREE.Mesh(new THREE.CapsuleGeometry(0.19, l, 6, 12), white); f.position.set(x, y, 0.1); f.rotation.z = a; g.add(f); }
  for (const x of [-0.2, 0.05, 0.3]) { const s = slab(0.05, 0.4, 0.04, TINT.ink, { raw: true }); s.position.set(x, 0.42, 0.44); g.add(s); }
  g.traverse(o => { o.castShadow = true; }); return bake(g) as THREE.Group;
}
/** the golden hand of the clock, pointing up from 0, 0. `len` is where the wearer sits */
export function bigHand(len: number, sc: number): THREE.Group {
  const g = new THREE.Group(), w = 0.56, s = bold([-w * 1.5, -2.6, w * 1.5, -2.6, w * 0.8, 0, w * 1.25, len * 0.45, w * 0.55, len - 0.6, -w * 0.55, len - 0.6, -w * 1.25, len * 0.45, -w * 0.8, 0], 0.3, NIGHT.gold); g.add(...s.children);
  const tail = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 0.34, 32), [corrugated(), shiny(NIGHT.gold), shiny(NIGHT.gold)]); tail.rotation.x = Math.PI / 2; tail.position.set(0, -3.1, 0.15); g.add(tail);
  const eye = ring(0.42, 0.66, NIGHT.goldDark, 0.34, 28); eye.position.y = -3.1; g.add(eye);
  for (const y of [0.5, 0.66]) { const r = ring(0.34, 0.62, NIGHT.goldDark, 0.33, 24); r.position.y = len * y; g.add(r); }
  // the seat of honour: a sun, so that whoever sits there has a shape of their own in front of the dial
  const rays: number[] = []; for (let i = 0; i < 32; i++) { const a = (i / 32) * Math.PI * 2, q = (i % 2 ? 1.2 : 1.62) * sc; rays.push(Math.cos(a) * q, Math.sin(a) * q); }
  const sun = bold(rays, 0.22, NIGHT.gold, 0.11); for (const q of [...sun.children]) { q.position.set(0, len, q.position.z + 0.1); g.add(q); }
  const face = new THREE.Mesh(new THREE.CircleGeometry(1.12 * sc, 40), shiny('#20275e', 0.3)); face.position.set(0, len, 0.36); face.receiveShadow = true; g.add(face);
  const rim = ring(1.04 * sc, 1.2 * sc, '#fff3c4', 0.37, 48); rim.position.y = len; g.add(rim);
  g.traverse(o => { o.castShadow = true; }); return bake(g) as THREE.Group;
}
/** a second hand in a white glove, for return visits: it slaps */
export function slapHand(len: number): THREE.Group {
  const g = new THREE.Group(), s = cutShape([-0.24, -1.8, 0.24, -1.8, 0.16, len - 1.3, -0.16, len - 1.3], 0.2, '#d8392f'); g.add(s); const h = glove(); h.scale.setScalar(1.35); h.position.set(0, len - 1.2, 0.2); g.add(h); return g;
}

/** Every balcony at once: a little house in the colour of whoever lives in it, with doors, a floor and a light all round. */
export class Balconies {
  private frame: THREE.InstancedMesh; private floor: THREE.InstancedMesh; private door: THREE.InstancedMesh; private halo: THREE.InstancedMesh; private star: THREE.InstancedMesh; private room: THREE.InstancedMesh; private o = new THREE.Object3D(); private c = new THREE.Color();
  constructor(w: World, readonly at: { x: number; y: number }[], readonly sc: number) {
    const n = at.length, house = (k: number) => [-1 * k, -1.16 * k, 1 * k, -1.16 * k, 1 * k, 0.72 * k, 0, 1.22 * k, -1 * k, 0.72 * k];
    const s = new THREE.Shape(), p = house(1); s.moveTo(p[0]!, p[1]!); for (let i = 2; i < p.length; i += 2) s.lineTo(p[i]!, p[i + 1]!); s.closePath();
    const hole = new THREE.Path(); hole.moveTo(-0.76, -1.1); hole.lineTo(0.76, -1.1); hole.lineTo(0.76, 0.12); hole.absarc(0, 0.12, 0.76, 0, Math.PI, false); hole.lineTo(-0.76, -1.1); s.holes.push(hole);
    const inst = (g: THREE.BufferGeometry, m: THREE.Material | THREE.Material[], cast = false, k = n) => { const q = new THREE.InstancedMesh(g, m, k); q.frustumCulled = false; q.castShadow = cast; q.receiveShadow = true; q.setColorAt(0, this.c.set('#fff')); w.set.add(q); return q; };
    const plain = () => paint('#ffffff');
    this.halo = inst(cutShape(house(1.13), 0.05, '#ffffff').geometry, new THREE.MeshBasicMaterial({ color: '#ffffff' }));
    this.frame = inst(new THREE.ExtrudeGeometry(s, { depth: 0.3, bevelEnabled: false, curveSegments: 8 }), [plain(), corrugated()], true);
    const f = slab(2.36, 0.2, 1.15, '#ffffff', { raw: true }); this.floor = inst(f.geometry, plain(), true);
    const dg = new THREE.BoxGeometry(0.76, 1.9, 0.08); dg.translate(0.38, 0, 0); this.door = inst(dg, plain(), false, n * 2);
    const st: number[] = []; for (let i = 0; i < 10; i++) { const a = (i / 10) * Math.PI * 2 + Math.PI / 2, q = i % 2 ? 0.2 : 0.46; st.push(Math.cos(a) * q, Math.sin(a) * q); } this.star = inst(cutShape(st, 0.1, NIGHT.gold).geometry, [paint(NIGHT.gold, 0.5), corrugated()]);
    this.room = inst(new THREE.PlaneGeometry(1.72, 2.1), new THREE.MeshBasicMaterial({ color: '#ffffff' }));
  }
  /** colour, how far the doors are open, how bright, gold or not */
  put(i: number, hex: string, open: number, lit: number, gold: boolean, bump: number) {
    const { o, c, sc } = this, q = this.at[i]!, k = sc * (1 + bump * 0.12);
    const set = (m: THREE.InstancedMesh, j: number, x: number, y: number, z: number, sx: number, sy = sx, ry = 0) => { o.position.set(x, y, z); o.rotation.set(0, ry, 0); o.scale.set(sx, sy, sc); o.updateMatrix(); m.setMatrixAt(j, o.matrix); };
    set(this.halo, i, q.x, q.y, 0.42, k * (1 + lit * 0.1)); this.halo.setColorAt(i, c.set(lit > 0.05 ? '#fff27a' : gold ? NIGHT.gold : '#2a2260'));
    set(this.frame, i, q.x, q.y, 0.51, k); this.frame.setColorAt(i, c.set(hex)); set(this.floor, i, q.x, q.y - 1.3 * sc, 0.95, k); this.floor.setColorAt(i, c.set(gold ? NIGHT.gold : '#fff3d8'));
    for (const s of [0, 1]) { const sx = Math.max(0.02, 1 - open * 0.98) * sc * (s ? -1 : 1); set(this.door, i * 2 + s, q.x + (s ? 0.77 : -0.77) * sc, q.y - 0.15 * sc, 0.66, sx, sc); this.door.setColorAt(i * 2 + s, c.set(s ? '#8b5a34' : '#a06a3e')); }
    set(this.room, i, q.x, q.y - 0.1 * sc, 0.57, sc); this.room.setColorAt(i, c.set('#e2a552').lerp(this.warm, lit));
    set(this.star, i, q.x, q.y + 1.02 * sc, 0.75, gold ? k : 0.0001);
  }
  private warm = new THREE.Color('#fff6b8');
  commit() { for (const m of [this.halo, this.frame, this.floor, this.door, this.star, this.room]) { m.instanceMatrix.needsUpdate = true; m.instanceColor!.needsUpdate = true; } }
}

/** What stands in the middle of the dial in huge letters. Painted only when it changes. */
export class Plate {
  private c = document.createElement('canvas'); private t: THREE.CanvasTexture; private key = ''; private want = ['', '', NIGHT.navy]; readonly o = new THREE.Group();
  constructor(w: World, width: number, height: number) {
    this.c.width = 1024; this.c.height = Math.round((1024 * height) / width); this.t = new THREE.CanvasTexture(this.c); this.t.colorSpace = THREE.SRGBColorSpace; this.t.anisotropy = 4;
    const back = new THREE.Mesh(new THREE.BoxGeometry(width + 0.5, height + 0.5, 0.24), [corrugated(), corrugated(), corrugated(), corrugated(), paint(NIGHT.gold), paint(NIGHT.gold)]); back.castShadow = true; this.o.add(back);
    const m = new THREE.Mesh(new THREE.PlaneGeometry(width, height), new THREE.MeshBasicMaterial({ map: this.t })); m.position.z = 0.13; this.o.add(m); for (const x of [-1, 1]) for (const y of [-1, 1]) { const s = new THREE.Mesh(new THREE.SphereGeometry(0.17, 12, 8), paint('#fff3c4', 0.4)); s.position.set((x * width) / 2, (y * height) / 2, 0.16); this.o.add(s); }
    w.add(this.o, 0, 0, Z.plate); w.paint(() => this.draw());
  }
  say(big: string, small = '', bg: string = NIGHT.navy) { this.want = [big, small, bg]; }
  private draw() {
    const [big, small, bg] = this.want as [string, string, string], k = big + '|' + small + bg; if (k === this.key) return; this.key = k; const g = this.c.getContext('2d')!, W = this.c.width, H = this.c.height;
    g.fillStyle = bg; g.fillRect(0, 0, W, H); g.strokeStyle = 'rgba(255,255,255,.35)'; g.lineWidth = 6; g.strokeRect(16, 16, W - 32, H - 32); const n = parseInt(bg.slice(1), 16), dark = ((n >> 16) * 0.3 + ((n >> 8) & 255) * 0.59 + (n & 255) * 0.11) < 150;
    letter(g, big, W / 2, small ? H * 0.36 : H * 0.53, W * 0.9, H * (small ? 0.52 : 0.66), { colour: dark ? '#ffffff' : TINT.ink }); if (small) letter(g, small, W / 2, H * 0.79, W * 0.92, H * 0.33, { colour: dark ? '#ffe9a0' : TINT.ink, weight: 700 }); this.t.needsUpdate = true;
  }
}

/** The ball of dust: lumps of paper cloud that never hold still. Whoever is inside sticks out at the sides. */
export class Dust {
  private m: THREE.InstancedMesh; private o = new THREE.Object3D(); private n = 30; private seeds: number[][]; private t = 0;
  constructor(w: World, r: Rng) {
    const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d')!; g.translate(128, 128); g.fillStyle = '#fff6df'; g.strokeStyle = TINT.ink; g.lineWidth = 9; g.lineJoin = g.lineCap = 'round';
    g.beginPath(); for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2, b = ((i + 1) / 8) * Math.PI * 2; if (!i) g.moveTo(Math.cos(a) * 86, Math.sin(a) * 86); g.quadraticCurveTo(Math.cos((a + b) / 2) * 138, Math.sin((a + b) / 2) * 138, Math.cos(b) * 86, Math.sin(b) * 86); } g.closePath(); g.fill(); g.stroke();
    g.strokeStyle = '#c9ab7a'; g.lineWidth = 8; g.beginPath(); for (let i = 0; i < 30; i++) { const a = i * 0.36, q = 6 + i * 1.7; g.lineTo(Math.cos(a) * q, Math.sin(a) * q); } g.stroke();
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; this.m = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshStandardMaterial({ map: t, alphaTest: 0.5, roughness: 1, emissive: '#fff0cc', emissiveIntensity: 0.42 }), this.n); this.m.frustumCulled = false; this.m.visible = false; w.set.add(this.m); w.film(this.m);
    this.seeds = Array.from({ length: this.n }, (_, i) => [i / this.n * Math.PI * 2 * 5 + r.range(0, 0.5), Math.sqrt((i + 0.5) / this.n), r.range(0.8, 1.25), r.range(0, 9)]);
  }
  put(x: number, y: number, r: number, dt: number) {
    this.m.visible = r > 0.05; if (!this.m.visible) return; this.t += dt; const { o } = this;
    this.seeds.forEach(([a, d, s, f], i) => { const q = Math.floor(this.t * 9 + f!) * 1.7, j = a! + this.t * 1.6 * (i % 2 ? 1 : 0.6), k = r * d! * (0.76 + 0.1 * Math.sin(q)); o.position.set(x + Math.cos(j) * k, y + Math.sin(j) * k, Z.ball + (i % 5) * 0.06 + (1 - d!) * 0.7); o.rotation.set(0, 0, q); o.scale.setScalar(r * 0.74 * s! * (0.9 + 0.12 * Math.sin(q * 1.3))); o.updateMatrix(); this.m.setMatrixAt(i, o.matrix); }); this.m.instanceMatrix.needsUpdate = true;
  }
}

export interface Tower { dial: THREE.MeshStandardMaterial; nums: THREE.Group[]; lamps: THREE.Mesh[]; minute: THREE.Group; wedge: THREE.Mesh; doors: THREE.Group[]; pend: THREE.Group; cradle: THREE.Group; numAt: { x: number; y: number; r: number }[] }
/** The tower itself. `Rd` is the radius of the dial, `Rn` where the numbers are, `T` the height above which the big cuckoo lives. */
export function tower(w: World, Rd: number, Rn: number): Tower {
  const r = new Rng(77), out: Partial<Tower> = {}, W = 27.5;
  // ---- the sky, painted on one enormous sheet
  { const c = document.createElement('canvas'); c.width = 1024; c.height = 1024; const g = c.getContext('2d')!, f = g.createLinearGradient(0, 0, 0, 1024); f.addColorStop(0, '#0d1546'); f.addColorStop(0.28, '#1a2c80'); f.addColorStop(0.55, '#3b3f9e'); f.addColorStop(0.8, '#8a5aa8'); f.addColorStop(1, '#f09a86'); g.fillStyle = f; g.fillRect(0, 0, 1024, 1024);
    for (let i = 0; i < 9; i++) { g.strokeStyle = `rgba(150,170,255,${0.05 + (i % 3) * 0.025})`; g.lineWidth = 16 + i * 2; g.beginPath(); g.arc(180, 190, 90 + i * 60, 0, 7); g.stroke(); }
    for (let i = 0; i < 240; i++) { g.fillStyle = r.pick(['#ffffff', '#ffe9a0', '#c9d4ff']); g.beginPath(); g.arc(r.range(0, 1024), r.range(0, 1) ** 1.5 * 800, r.range(0.7, 2.6), 0, 7); g.fill(); }
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; const m = new THREE.Mesh(new THREE.PlaneGeometry(190, 130), new THREE.MeshBasicMaterial({ map: t })); w.add(m, 0, -30, -34); }
  const moon = w.prop(MOON, 9, -21.5, 2.4, -14, { still: true, res: 384 }); (moon.mesh.material as THREE.MeshStandardMaterial).emissive = new THREE.Color('#a88a3a'); moon.sway = 0.03; moon.mesh.castShadow = false;
  for (let i = 0; i < 5; i++) { const q = w.prop(CLOUD, r.range(3, 5), [-26, 25, -20, 28, -30][i]!, [-9, 7, -4, -8, 13][i]!, -18 + i, { still: true }), sp = r.range(0.15, 0.4); q.mesh.castShadow = false; (q.mesh.material as THREE.MeshStandardMaterial).color.set('#9aa0e0'); w.every(dt => { q.mesh.position.x += sp * dt; if (q.mesh.position.x > 36) q.mesh.position.x = -36; }); }
  // stars on strings, as in a school play
  for (let i = 0; i < 8; i++) { const x = [-17, -24, -15.6, -20, 17, 23, 19.8, 15.8][i]!, y = [8, 9.5, -2.5, -7, 9.6, 3.4, 6.4, 2.6][i]!, p: number[] = [], s = r.range(0.45, 0.9); for (let k = 0; k < 10; k++) { const a = (k / 10) * Math.PI * 2 + Math.PI / 2, q = (k % 2 ? 0.45 : 1) * s; p.push(Math.cos(a) * q, Math.sin(a) * q); } const g = new THREE.Group(); g.add(cutShape(p, 0.12, i % 3 ? '#ffd766' : '#fff3c4'), (() => { const l = slab(0.05, 30, 0.05, '#8c92d8', { raw: true }); l.position.y = s * 0.8; return l; })()); g.traverse(o => { o.castShadow = false; }); bake(g); w.add(g, x, y, -6); w.every((_, t) => { g.rotation.z = Math.sin(t * 0.9 + i) * 0.03; }); }

  // ---- the tower: bricks, corner stones, a gable
  const bricks = (W0: number, H0: number, px: number) => poster(W0, H0, (g, a, b) => { g.fillStyle = NIGHT.brick; g.fillRect(0, 0, a, b); const h = px * 1.3, l = px * 2.9; for (let y = 0, k = 0; y < b; y += h, k++) for (let x = -(k % 2) * l * 0.5; x < a; x += l) { g.fillStyle = r.pick(['#50458f', '#463b80', '#574b9a', '#4a3f86', '#5e4f9e']); g.beginPath(); g.roundRect(x + 2, y + 2, l - 5, h - 5, 5); g.fill(); } }, { px, depth: 4 });
  const top = bricks(W, 27, 26); w.add(top, 0, -13.2, -2.02); const low = bricks(W - 2, 52, 16); w.add(low, 0, -65, -2.3);
  const trim = new THREE.Group(), put = (m: THREE.Mesh, x: number, y: number, z: number) => { m.position.set(x, y, z); trim.add(m); };
  put(slab(W + 2.4, 1.1, 5.4, NIGHT.stone), 0, -14.2, -2); for (const s of [-1, 1]) { for (let i = 0; i < 9; i++) put(slab(i % 2 ? 1.5 : 2.2, 2.6, 4.4, i % 2 ? '#9d90d2' : NIGHT.stone, { raw: true }), s * (W / 2 - 0.4), -13.1 + i * 2.95, -1.9); put(slab(1.8, 5, 1.8, '#c94a4a', { raw: true }), s * (W / 2 - 0.2), 13.6, -1.6); const cone = new THREE.Mesh(new THREE.ConeGeometry(1.7, 3.4, 4), paint('#d8584a')); cone.rotation.y = Math.PI / 4; put(cone, s * (W / 2 - 0.2), 20.2, -1.6); }
  put(cutShape([-W / 2 - 1.4, 0, W / 2 + 1.4, 0, 0, 12.5], 2.6, '#c94a4a'), 0, 13.7, -3); put(cutShape([-W / 2 + 2.6, 0.5, W / 2 - 2.6, 0.5, 0, 10.4], 0.3, NIGHT.brickDark), 0, 13.7, -0.35);
  // the big cuckoo's front door, right above the twelve
  put(cutShape([-2.5, 0, 2.5, 0, 2.5, 3.5, 0, 5.4, -2.5, 3.5], 0.4, NIGHT.gold), 0, 12.9, 0); const room = new THREE.Mesh(new THREE.PlaneGeometry(3.9, 3.7), paint('#1b1440')); put(room, 0, 15, 0.42);
  bake(trim); trim.traverse(o => { o.receiveShadow = true; }); w.set.add(trim);
  out.doors = [-1, 1].map(s => { const g = new THREE.Group(), d = slab(1.95, 3.6, 0.14, '#8b5a34', { raw: true }); d.position.set(-s * 0.98, 0, 0); g.add(d); const k = new THREE.Mesh(new THREE.SphereGeometry(0.16, 10, 8), paint(NIGHT.gold, 0.4)); k.position.set(-s * 1.7, 1.7, 0.14); g.add(k); const h = new THREE.Mesh(new THREE.CircleGeometry(0.32, 20), paint('#1b1440')); h.position.set(-s * 0.98, 2.5, 0.08); g.add(h); return w.add(g, s * 1.95, 13.2, 0.52); });

  // ---- the dial: a glowing sheet with three holes, and brass cogs behind them
  const holes = [[-3.1, -3.75, 1.45], [2.9, -3.95, 1.2], [3.2, 3.7, 1.25]] as const, sh = new THREE.Shape(); sh.absarc(0, 0, Rd, 0, Math.PI * 2, false); for (const [x, y, q] of holes) { const p = new THREE.Path(); p.absarc(x, y, q, 0, Math.PI * 2, true); sh.holes.push(p); }
  const dc = document.createElement('canvas'); dc.width = dc.height = 1400; { const g = dc.getContext('2d')!, S = 1400, k = S / (Rd * 2); g.translate(S / 2, S / 2); const f = g.createRadialGradient(0, 0, 60, 0, 0, S / 2); f.addColorStop(0, '#fffbe6'); f.addColorStop(0.62, '#ffefbd'); f.addColorStop(1, '#f7cf7c'); g.fillStyle = f; g.fillRect(-S / 2, -S / 2, S, S);
    g.fillStyle = 'rgba(240,170,60,.20)'; for (let i = 0; i < 24; i++) { const a = (i / 24) * Math.PI * 2; g.beginPath(); g.moveTo(0, 0); g.arc(0, 0, (Rn - 0.9) * k, a, a + Math.PI / 24); g.fill(); }
    g.strokeStyle = NIGHT.navy; g.lineWidth = 5; for (const q of [Rn - 1.05, Rn + 1.02]) { g.beginPath(); g.arc(0, 0, q * k, 0, 7); g.stroke(); } for (let i = 0; i < 60; i++) { const a = (i / 60) * Math.PI * 2, q = (Rn + 1.08) * k; g.lineWidth = i % 5 ? 5 : 13; g.beginPath(); g.moveTo(Math.cos(a) * q, Math.sin(a) * q); g.lineTo(Math.cos(a) * (Rd - 0.12) * k, Math.sin(a) * (Rd - 0.12) * k); g.stroke(); }
    g.lineWidth = 7; for (let i = 0; i < 12; i++) { const a = ((i + 0.5) / 12) * Math.PI * 2, x = Math.cos(a) * Rn * k, y = Math.sin(a) * Rn * k; g.fillStyle = i % 2 ? '#d8392f' : '#2f6fc4'; g.beginPath(); for (let j = 0; j < 8; j++) { const b = (j / 8) * Math.PI * 2 + a, q = j % 2 ? 9 : 26; g.lineTo(x + Math.cos(b) * q, y + Math.sin(b) * q); } g.fill(); } }
  const dt = new THREE.CanvasTexture(dc); dt.colorSpace = THREE.SRGBColorSpace; dt.anisotropy = 8; out.dial = new THREE.MeshStandardMaterial({ map: dt, emissiveMap: dt, emissive: '#ffffff', emissiveIntensity: 0.42, roughness: 1 });
  const dg = new THREE.ShapeGeometry(sh, 90), uv = dg.attributes.uv as THREE.BufferAttribute, ps = dg.attributes.position as THREE.BufferAttribute; for (let i = 0; i < uv.count; i++) uv.setXY(i, ps.getX(i) / (Rd * 2) + 0.5, ps.getY(i) / (Rd * 2) + 0.5); const dial = new THREE.Mesh(dg, out.dial); dial.receiveShadow = true; w.add(dial, 0, 0, Z.dial);
  const rim = new THREE.Group(); { const q = ring(Rd - 0.08, Rd + 0.42, NIGHT.gold, Z.dial + 0.06); q.material = shiny(NIGHT.gold); rim.add(q); } rim.add(ring(Rd + 0.42, Rd + 0.62, NIGHT.goldDark, Z.dial + 0.03)); for (const [x, y, q] of holes) { const o = ring(q, q + 0.22, NIGHT.gold, Z.dial + 0.03, 40); o.position.x = x; o.position.y = y; rim.add(o); const b = new THREE.Mesh(new THREE.CircleGeometry(q + 0.1, 30), paint('#3a2050')); b.position.set(x, y, 0.02); rim.add(b); } bake(rim); w.set.add(rim);
  for (const [i, [x, y, q]] of holes.entries()) for (const [dx, dy, s, d] of [[-0.45, 0.25, 0.85, 1], [0.75, -0.6, 0.6, -1.4]] as const) { const c = cog(q * s, i ? 9 : 11, d > 0 ? NIGHT.brass : '#f0b544'); w.add(c, x + dx * q, y + dy * q, d > 0 ? 0.06 : 0.1); c.scale.z = 0.6; c.traverse(o => { o.castShadow = false; }); w.every((dt_, t) => { void dt_; c.rotation.z = Math.floor(t * 2.5) * 0.2 * d + Math.min(1, (t * 2.5) % 1 * 4) * 0.2 * d; }); }

  // ---- the numbers, each on a card of its own, so that people can bounce off them
  out.nums = []; out.lamps = []; out.numAt = [];
  for (let i = 1; i <= 12; i++) { const a = (i / 12) * Math.PI * 2, x = Math.sin(a) * Rn, y = Math.cos(a) * Rn, g = new THREE.Group(), q = 0.92; const b = new THREE.Mesh(new THREE.CylinderGeometry(q, q, 0.16, 36), [corrugated(), paint('#fffaf0'), paint('#fffaf0')]); b.rotation.x = Math.PI / 2; b.castShadow = true; g.add(b);
    const c = document.createElement('canvas'); c.width = c.height = 160; const k = c.getContext('2d')!; k.fillStyle = '#ffffff'; k.beginPath(); k.arc(80, 80, 80, 0, 7); k.fill(); letter(k, String(i), 80, 86, 132, 126, { font: FONT.show, weight: 400, colour: NIGHT.navy }); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; const f = new THREE.Mesh(new THREE.CircleGeometry(q * 0.93, 32), new THREE.MeshStandardMaterial({ map: t, roughness: 1, color: '#fff3d0', emissive: '#fff', emissiveMap: t, emissiveIntensity: 0.25 })); f.position.z = 0.09; f.receiveShadow = true; g.add(f); w.add(g, x, y, Z.num); out.nums.push(g); out.lamps.push(f); out.numAt.push({ x, y, r: q }); }
  // ---- the time that is left: a dark little hand and a red slice of the dial between it and twelve
  const wg = new THREE.RingGeometry(0.4, Rn - 1.2, 120, 1, Math.PI / 2, Math.PI * 2); out.wedge = new THREE.Mesh(wg, new THREE.MeshBasicMaterial({ color: '#e5533c', transparent: true, opacity: 0.42, depthWrite: false })); w.add(out.wedge, 0, 0, Z.dial + 0.05);
  const mh = cutShape([-0.2, -1.2, 0.2, -1.2, 0.24, Rn - 2.6, 0.62, Rn - 2.6, 0, Rn - 1.3, -0.62, Rn - 2.6, -0.24, Rn - 2.6], 0.12, NIGHT.navy); out.minute = new THREE.Group(); out.minute.add(mh); w.add(out.minute, 0, 0, Z.mins);

  // ---- the pendulum, as big as a bus
  out.pend = new THREE.Group(); { const rod = slab(0.7, 20, 0.3, NIGHT.gold, { raw: true }); rod.position.y = -20; const bob = new THREE.Mesh(new THREE.CylinderGeometry(5, 5, 0.6, 56), [corrugated(), paint(NIGHT.gold), paint(NIGHT.gold)]); bob.rotation.x = Math.PI / 2; bob.position.y = -23; const face = ring(3.6, 4.3, '#d8392f', 0.34, 56); face.position.y = -23; const s = ring(0.6, 1.8, '#fff3c4', 0.34, 8); s.position.y = -23; bob.material = [corrugated(), shiny(NIGHT.gold), shiny(NIGHT.gold)]; rod.material = shiny(NIGHT.gold); out.pend.add(rod, bob, face, s); out.pend.traverse(o => { o.castShadow = true; }); bake(out.pend); w.add(out.pend, 0, -14.6, 1.4); const p = out.pend; w.every((_, t) => { p.rotation.z = Math.sin(t * 2.1) * 0.3; }); }
  // ---- windows, a street, tiny lamps, tiny houses
  const town = new THREE.Group(), add = (m: THREE.Object3D, x: number, y: number, z: number) => { m.position.set(x, y, z); town.add(m); };
  for (const s of [-1, 1]) for (let i = 0; i < 4; i++) { const f = slab(2.2, 3.4, 0.2, NIGHT.stone, { raw: true }); add(f, s * 9, -57 + i * 11, -0.2); const q = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 2.8), shiny('#ffd76a', 0.8)); add(q, s * 9, -55.3 + i * 11, 0.05); }
  add(slab(6, 8, 0.4, NIGHT.stone, { raw: true }), 0, -65, 0); add(slab(4.6, 7, 0.5, '#8b3a34', { raw: true }), 0, -65, 0.1); add(slab(150, 0.6, 60, '#5a5a92', { raw: true }), 0, -65.6, 10);
  for (let i = 0; i < 12; i++) { const s = i % 2 ? 1 : -1, x = s * (13 + (i >> 1) * 6.4), h = r.range(6, 11), c = r.pick(['#35407f', '#6a3b73', '#2f5a8a', '#7a4568', '#454a94']); add(cutShape([-3, 0, 3, 0, 3, h, 0, h + 3, -3, h], 0.4, c), x, -65, 1.5 - (i % 3)); for (let k = 0; k < 4; k++) if (r.chance(0.75)) add(new THREE.Mesh(new THREE.PlaneGeometry(1.1, 1.4), shiny('#ffd76a', 0.8)), x + (k % 2 ? 1.3 : -1.3), -62 + (k >> 1) * 3, 2.05 - (i % 3)); }
  bake(town); town.traverse(o => { o.castShadow = false; }); w.set.add(town);
  const LN = 12, post = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.09, 0.14, 4, 8), paint(TINT.ink), LN), bulb = new THREE.InstancedMesh(new THREE.SphereGeometry(0.5, 14, 10), glow('#ffe58a'), LN), o = new THREE.Object3D(); for (let i = 0; i < LN; i++) { const s = i % 2 ? 1 : -1, z = 4 + (i >> 1) * 3.4; o.position.set(s * (4.5 + (i >> 1) * 1.3), -63, z); o.updateMatrix(); post.setMatrixAt(i, o.matrix); o.position.y = -60.7; o.updateMatrix(); bulb.setMatrixAt(i, o.matrix); } post.frustumCulled = bulb.frustumCulled = false; w.set.add(post, bulb);
  w.add(bunting([-11, -55.6, 3], [11, -55.6, 3], 17));

  // ---- somebody lives up here: an owl, bats, and the judges in a window cleaner's cradle
  const owl = w.prop(OWL, 3, -13.6, 13.7, 0.6, { still: true }); owl.sway = 0.03; for (const [x, y, p] of [[18, 8.5, 0], [-19, -8, 2]] as const) { const b = w.prop(BAT, 1.8, x, y, -4); w.every((_, t) => { b.mesh.position.set(x + Math.sin(t * 0.7 + p) * 2.6, y + Math.sin(t * 1.9 + p) * 0.8, -4); b.mesh.scale.y = 0.8 + Math.sin(t * 13) * 0.25; }); }
  out.cradle = new THREE.Group(); { const f = slab(6, 0.4, 1.8, '#d8392f'); f.position.y = -0.4; out.cradle.add(f); const b = poster(5.8, 1.35, (g, A, B) => { g.fillStyle = '#d8392f'; g.fillRect(0, 0, A, B); g.strokeStyle = NIGHT.gold; g.lineWidth = 9; g.strokeRect(10, 10, A - 20, B - 20); letter(g, 'Judges', A / 2, B * 0.54, A * 0.8, B * 0.62, { font: FONT.show, weight: 400, colour: '#fffaf0' }); }, { px: 90 }); b.position.set(0, -0.3, 0.95); out.cradle.add(b); for (const s of [-1, 1]) out.cradle.add(rope([[s * 2.9, 0, 0], [s * 2.8, 14, 0], [s * 2.7, 28, 0]], 0.07, '#ffe9a0')); bake(out.cradle); out.cradle.scale.setScalar(1.3); w.add(out.cradle, 18, -9.4, 0.6); }
  return out as Tower;
}
