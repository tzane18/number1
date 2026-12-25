import * as THREE from 'three';
import { DOT, REGINALD } from '../../content/cast';
import { NEAR } from '../../shared/near';
import { lerp } from '../../shared/rng';
import type { World } from '../world/world';
import type { Puppet } from '../world/puppet';
import { bunting, corrugated, cutShape, FONT, letter, paint, slab } from '../world/kit';
import type { Prop } from '../world/kit';
import { box, CAMP, fuse, GAGS, HOUSE, make, panel, SAYS, type Kind, type Made } from './_hide_places';

/** The doll's house on the nursery floor, and everything in it that is not a hiding place. */

/** One hiding place, standing in one room. */
export interface Spot {
  i: number; kind: Kind; c: string; name: string; inside: string; made: Made;
  /** where it stands right now. It moves only in one of the editions */ x: number; y: number; z: number; o: THREE.Group; body: THREE.Group; legs: THREE.Group;
  open: number; ov: number; want: number; wob: number; wv: number; ph: number; swell: number; fat: number; next: number; gag: Prop; gagT: number; shut: THREE.Mesh; say: Bubble; loud: number;
}
export const T = 0.3, RH = 4.95, Y0 = 0.4;
export const plan = (cols: number) => { const rw = cols === 3 ? 6.3 : 7.2, W = cols * rw + (cols + 1) * T; return { rw, half: W / 2, room: (i: number) => ({ x: (i % cols - (cols - 1) / 2) * (rw + T), y: Y0 + Math.floor(i / cols) * (RH + T), z: -1.5 }), top: Y0 + 2 * RH + T }; };

type G = CanvasRenderingContext2D;
const star = (g: G, x: number, y: number, r: number, n = 5, q = 0.42) => { g.beginPath(); for (let i = 0; i < n * 2; i++) { const a = (i / n) * Math.PI - Math.PI / 2, s = i % 2 ? r * q : r; g.lineTo(x + Math.cos(a) * s, y + Math.sin(a) * s); } g.fill(); };
/** wallpaper: paper, pattern, and which pattern */
const PAPERS: [string, string, number][] = [['#24316b', '#f3c969', 0], ['#1f4a68', '#8fd6e8', 1], ['#43296b', '#f59ac0', 2], ['#1d3b5c', '#f3c969', 3], ['#3a2f78', '#a9b8ff', 4], ['#2b2558', '#ffb48a', 5]];
function wallpaper(w: number, h: number, i: number, lampX: number) {
  const [a, b, k] = PAPERS[i % 6]!;
  return panel(w, h, (g, W, H) => {
    g.fillStyle = a; g.fillRect(0, 0, W, H); g.fillStyle = b; g.strokeStyle = b; const u = H / 6;
    g.globalAlpha = 0.55;
    if (k === 1 || k === 5) for (let x = 0; x < W; x += u * 0.9) { g.globalAlpha = 0.2; g.fillRect(x, 0, u * 0.42, H); g.globalAlpha = 0.5; if (k === 5) for (let y = u * 0.4; y < H; y += u) { g.beginPath(); g.arc(x + u * 0.66, y, u * 0.09, 0, 7); g.fill(); } }
    else for (let j = 0; j < 7; j++) for (let x = (j % 2) * u * 0.6; x < W + u; x += u * 1.2) { const y = (j + 0.4) * u; if (k === 0) star(g, x, y, u * 0.2); else if (k === 2) { for (let q = 0; q < 5; q++) { g.beginPath(); g.arc(x + Math.cos(q * 1.257) * u * 0.13, y + Math.sin(q * 1.257) * u * 0.13, u * 0.09, 0, 7); g.fill(); } } else if (k === 3) { g.beginPath(); g.arc(x, y, u * 0.2, 0.6, 4.6); g.arc(x + u * 0.08, y, u * 0.15, 4.4, 0.8, true); g.fill(); } else { g.beginPath(); g.moveTo(x, y - u * 0.24); g.lineTo(x + u * 0.16, y); g.lineTo(x, y + u * 0.24); g.lineTo(x - u * 0.16, y); g.fill(); } }
    g.globalAlpha = 1;
    // a picture on the wall, on the side where the lamp is not
    const px = W * (lampX > 0 ? 0.12 : 0.88), py = H * 0.4, s = H * 0.1; g.fillStyle = '#f3c04b'; g.fillRect(px - s * 1.15, py - s * 1.4, s * 2.3, s * 2.8); g.fillStyle = '#fff6de'; g.fillRect(px - s * 0.9, py - s * 1.15, s * 1.8, s * 2.3); g.fillStyle = ['#dd3b30', '#2fb4dc', '#2fa84f', '#ff7f1f', '#8a3fd1', '#f56fae'][i % 6]!; g.beginPath(); if (i % 2) g.arc(px, py, s * 0.6, 0, 7); else { g.moveTo(px, py - s * 0.8); g.lineTo(px + s * 0.7, py + s * 0.7); g.lineTo(px - s * 0.7, py + s * 0.7); } g.fill(); g.fillStyle = '#1d1a26'; g.beginPath(); g.arc(px - s * 0.2, py, s * 0.1, 0, 7); g.arc(px + s * 0.2, py, s * 0.1, 0, 7); g.fill();
    // skirting board, and the light of the lamp
    g.fillStyle = '#fff0d0'; g.fillRect(0, H * 0.93, W, H * 0.07);
    const x = W / 2 + (lampX / w) * W, r = g.createRadialGradient(x, H * 0.2, 0, x, H * 0.2, H * 1.1); r.addColorStop(0, 'rgba(255,214,130,.85)'); r.addColorStop(0.3, 'rgba(255,190,100,.4)'); r.addColorStop(1, 'rgba(255,170,80,0)'); g.fillStyle = r; g.fillRect(0, 0, W, H);
  }, 40, 0.4);
}
/** The edge of a wood at night, for the camping trip. */
const wood = (w: number, h: number, i: number) => panel(w, h, (g, W, H) => { g.fillStyle = '#1d5a4c'; g.fillRect(0, 0, W, H); for (let k = 0; k < 7; k++) { const x = ((k + 0.3 + (i % 3) * 0.2) * W) / 7, q = W * (0.03 + ((k * 7 + i) % 3) * 0.008); g.fillStyle = k % 2 ? '#15463d' : '#2b7460'; g.fillRect(x - q / 2, 0, q, H); g.beginPath(); g.moveTo(x - q * 3.2, H * 0.55); g.lineTo(x, H * -0.2); g.lineTo(x + q * 3.2, H * 0.55); g.fill(); } g.fillStyle = '#2f8a58'; for (let k = 0; k < 26; k++) { const x = (k / 26) * W; g.beginPath(); g.moveTo(x, H); g.lineTo(x + W * 0.02, H * (0.84 + ((k * 5) % 4) * 0.02)); g.lineTo(x + W * 0.045, H); g.fill(); } const r = g.createRadialGradient(W / 2, H, 0, W / 2, H, H * 1.2); r.addColorStop(0, 'rgba(255,196,110,.55)'); r.addColorStop(1, 'rgba(255,170,80,0)'); g.fillStyle = r; g.fillRect(0, 0, W, H); }, 40, 0.35);

/** Words on a piece of paper that float in the room. */
export class Bubble {
  readonly s: THREE.Sprite; private left = 0; private life = 0; private text = ''; private t: THREE.CanvasTexture; private g: G; private a: number;
  constructor(w: World, readonly h: number, private wide = 512, private high = 170) {
    const c = document.createElement('canvas'); c.width = wide; c.height = high; this.g = c.getContext('2d')!; this.t = new THREE.CanvasTexture(c); this.t.colorSpace = THREE.SRGBColorSpace; this.t.generateMipmaps = false; this.t.minFilter = THREE.LinearFilter; this.a = wide / high;
    this.s = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.t, transparent: true, depthTest: false })); this.s.renderOrder = 40; this.s.visible = false; w.set.add(this.s);
  }
  say(text: string, secs = 1, bg = '#fffdf6') {
    if (text !== this.text) { this.text = text; const { g, wide: W, high: H } = this; g.clearRect(0, 0, W, H); g.fillStyle = bg; g.strokeStyle = '#1d1a26'; g.lineWidth = 9; g.beginPath(); g.roundRect(10, 10, W - 20, H - 20, H * 0.36); g.fill(); g.stroke(); letter(g, text, W / 2, H * 0.53, W * 0.86, H * 0.56, { font: FONT.hand }); this.t.needsUpdate = true; }
    this.left = secs; this.life = 0;
  }
  hush() { this.left = 0; this.s.visible = false; }
  update(dt: number, x: number, y: number, z: number) { if (this.left <= 0) { this.s.visible = false; return; } this.left -= dt; this.life += dt; const k = Math.min(1, this.life * 7), p = (k < 1 ? k * (1 + Math.sin(k * Math.PI) * 0.4) : 1) * Math.min(1, this.left * 8), h = this.h * Math.max(0.01, p) * (NEAR || innerHeight < 420 ? (this.h < 1.5 ? 1.6 : 1.1) : 1) /* on a small picture. Only for the eyes */; this.s.visible = true; this.s.scale.set(h * this.a, h, 1); this.s.position.set(x, y + Math.sin(this.life * 5) * 0.05, z); this.s.material.rotation = Math.sin(this.life * 4) * 0.05; }
}

const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), V = new THREE.Vector3(), W3 = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0), C = new THREE.Color();
/** Googly eyes with nobody around them. They shine in the dark, everything else does not. */
export class Eyes {
  private white: THREE.InstancedMesh; private pupil: THREE.InstancedMesh; private n = 0;
  constructor(w: World, max: number) {
    const disc = new THREE.CircleGeometry(1, 22); this.white = new THREE.InstancedMesh(disc, new THREE.MeshBasicMaterial({ color: '#fffdf2' }), max * 2); this.pupil = new THREE.InstancedMesh(disc, new THREE.MeshBasicMaterial({ color: '#0d0b12' }), max * 2);
    for (const m of [this.white, this.pupil]) { m.frustumCulled = false; m.count = 0; w.set.add(m); }
  }
  start() { this.n = 0; }
  /** a pair: middle, size, how open (0..1) and where it looks (-1..1) */
  pair(x: number, y: number, z: number, r: number, open: number, lx: number, ly: number, gap = 1.12) {
    for (const s of [-1, 1]) { const R = s < 0 ? r : r * 0.88, o = Math.max(0.06, open); M.compose(V.set(x + s * r * gap, y, z), Q.identity(), W3.set(R, R * o, 1)); this.white.setMatrixAt(this.n, M); M.compose(V.set(x + s * r * gap + lx * R * 0.42, y + ly * R * 0.42 * o, z + 0.03), Q.identity(), W3.set(R * 0.52, R * 0.52 * o, 1)); this.pupil.setMatrixAt(this.n, M); this.n++; }
  }
  end() { for (const m of [this.white, this.pupil]) { m.count = this.n; m.visible = this.n > 0; m.instanceMatrix.needsUpdate = true; } }
}

/** The arm of whoever is seeking: a noodle as long as the house, with a white glove and a lantern. */
export class Arm {
  readonly o = new THREE.Group(); private seg: THREE.InstancedMesh; private glove: THREE.Group; readonly lamp: THREE.Group;
  /** where the glove is and where it wants to be */ x = 0; y = 0; z = 0; tx = 0; ty = 0; tz = 0; on = false; k = 0; private t = 0;
  constructor(w: World, glove = '#ffffff') {
    this.seg = new THREE.InstancedMesh(new THREE.CylinderGeometry(1, 1, 1, 8, 1, true), paint('#1d1a26', 0.6), 26); this.seg.frustumCulled = false; this.seg.castShadow = true;
    this.glove = fuse([Object.assign(new THREE.Mesh(new THREE.SphereGeometry(0.62, 16, 12), paint(glove, 0.55)), {}), ...[-0.42, -0.05, 0.32].map(x => { const f = new THREE.Mesh(new THREE.SphereGeometry(0.24, 10, 8), paint(glove, 0.55)); f.scale.set(0.9, 1.5, 0.9); f.position.set(x + 0.05, 0.62 - Math.abs(x) * 0.2, 0); return f; })]);
    this.lamp = fuse([box(0.9, 0.16, 0.9, '#8d1f3c', 0, -1.95), box(0.7, 0.14, 0.7, '#8d1f3c', 0, -0.95), box(0.08, 0.9, 0.08, '#8d1f3c', -0.36, -1.85, 0.36), box(0.08, 0.9, 0.08, '#8d1f3c', 0.36, -1.85, 0.36), box(0.06, 0.6, 0.06, '#1d1a26', 0, -0.85)]);
    const fire = new THREE.Mesh(new THREE.SphereGeometry(0.33, 12, 10), new THREE.MeshBasicMaterial({ color: '#ffe38a' })); fire.position.y = -1.45; this.lamp.add(fire); this.glove.add(this.lamp); this.o.add(this.seg, this.glove); this.o.visible = false; w.set.add(this.o);
  }
  update(dt: number, sx: number, sy: number, sz: number) {
    this.t += dt; this.k += ((this.on ? 1 : 0) - this.k) * Math.min(1, dt * 7); const f = Math.min(1, dt * 9);
    this.x += (this.tx - this.x) * f; this.y += (this.ty - this.y) * f; this.z += (this.tz - this.z) * f;
    this.o.visible = this.k > 0.03; if (!this.o.visible) return;
    const x1 = lerp(sx, this.x, this.k), y1 = lerp(sy, this.y, this.k) + Math.sin(this.t * 3) * 0.08, z1 = lerp(sz, this.z, this.k), n = 26, kx = (sx + x1) / 2, ky = Math.max(sy, y1) * 0.5 + (sy + y1) * 0.25 + Math.sin(this.t * 2.3) * 0.25, kz = Math.max(sz, z1) + 1.6; let px = sx, py = sy, pz = sz;
    for (let i = 1; i <= n; i++) { const t = i / n, u = 1 - t, w = Math.sin(t * 9 - this.t * 4) * 0.1 * Math.sin(t * Math.PI), x = u * u * sx + 2 * u * t * kx + t * t * x1, y = u * u * sy + 2 * u * t * ky + t * t * y1 + w, z = u * u * sz + 2 * u * t * kz + t * t * z1; V.set(x - px, y - py, z - pz); const L = V.length() || 1e-3; Q.setFromUnitVectors(UP, V.multiplyScalar(1 / L)); M.compose(W3.set((x + px) / 2, (y + py) / 2, (z + pz) / 2), Q, V.set(0.17, L * 1.15, 0.17)); this.seg.setMatrixAt(i - 1, M); px = x; py = y; pz = z; }
    this.seg.instanceMatrix.needsUpdate = true; this.glove.position.set(x1, y1, z1); this.lamp.rotation.z = Math.sin(this.t * 3.4) * 0.16 - (this.tx - this.x) * 0.06;
  }
}
/** A spotted scarf, for whoever is not allowed to look. It slips. */
export function scarf(): THREE.Group {
  const c = document.createElement('canvas'); c.width = 256; c.height = 64; const g = c.getContext('2d')!; g.fillStyle = '#dd3b30'; g.fillRect(0, 0, 256, 64); g.fillStyle = '#fff6de'; for (let i = 0; i < 9; i++) { g.beginPath(); g.arc(14 + i * 29, i % 2 ? 18 : 46, 8, 0, 7); g.fill(); } const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  const o = new THREE.Group(), band = new THREE.Mesh(new THREE.BoxGeometry(1, 0.42, 0.1), new THREE.MeshStandardMaterial({ map: t, roughness: 0.95, emissive: '#ffffff', emissiveMap: t, emissiveIntensity: 0.15 })), k = cutShape([0, 0, 0.42, 0.3, 0.36, -0.06, 0.6, -0.3, 0.16, -0.26], 0.06, '#b21f2d'); k.position.set(0.46, 0, 0); o.add(band, k); o.visible = false; return o;
}
/** For people who could not decide. */
export function shade(): THREE.Group {
  const o = new THREE.Group(), s = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.95, 0.95, 22, 1, true), new THREE.MeshStandardMaterial({ color: '#ffd45e', roughness: 0.9, side: THREE.DoubleSide, emissive: '#ffb52e', emissiveIntensity: 0.75 })); s.position.y = 0.3; o.add(s, fuse([box(0.05, 0.5, 0.05, '#dd3b30', 0.72, -0.62, 0.45), box(0.16, 0.16, 0.16, '#dd3b30', 0.72, -0.7, 0.45)])); o.visible = false; return o;
}

export interface Set3 { spots: Spot[]; half: number; top: number; cols: number; rw: number; reg: Puppet; dot: Puppet; /** 0 pitch dark, 1 all the lamps are on */ level(k: number): void; eyes: Eyes; arms: Arm[]; scarves: THREE.Group[]; shades: THREE.Group[]; spot: THREE.SpotLight; shoe: THREE.Group; shoeC: THREE.MeshStandardMaterial; count: Bubble[]; bed: number }

export function build(w: World, cols: number, order: Kind[], camp: boolean, n: number): Set3 {
  const P = plan(cols), { rw, half, top } = P, glows: THREE.MeshStandardMaterial[] = [], bulbs: THREE.MeshBasicMaterial[] = [];
  // ================================================================ the nursery, or the wood
  if (camp) {
    const sky = panel(90, 36, (g, W, H) => { const r = g.createLinearGradient(0, 0, 0, H); r.addColorStop(0, '#1c2866'); r.addColorStop(0.6, '#5a4fa0'); r.addColorStop(1, '#e58a7c'); g.fillStyle = r; g.fillRect(0, 0, W, H); g.fillStyle = '#fff3c0'; for (let i = 0; i < 70; i++) star(g, ((i * 137) % 997) / 997 * W, ((i * 211) % 613) / 613 * H * 0.6, H * (0.004 + (i % 4) * 0.003), 4, 0.35); g.beginPath(); g.arc(W * 0.29, H * 0.2, H * 0.075, 0, 7); g.fill(); g.fillStyle = '#e8d9a0'; g.beginPath(); g.arc(W * 0.283, H * 0.19, H * 0.014, 0, 7); g.arc(W * 0.3, H * 0.22, H * 0.01, 0, 7); g.fill(); }, 20, 0.4); w.add(sky, 0, -4, -22); glows.push(sky.material);
    const pines: THREE.Object3D[] = []; for (let i = 0; i < 26; i++) { const x = (i / 25 - 0.5) * 60, h = 9 + ((i * 7) % 5) * 1.6, z = -9 - (i % 4) * 2.4; for (let k = 0; k < 3; k++) { const t = cutShape([-h * 0.24 * (1 - k * 0.22), 0, h * 0.24 * (1 - k * 0.22), 0, 0, h * 0.5], 0.14, ['#1f6b4a', '#2a7f57', '#18573f'][(i + k) % 3]!); t.position.set(x, h * (0.12 + k * 0.24), z + k * 0.1); pines.push(t); } pines.push(box(h * 0.05, h * 0.2, 0.1, '#6a3f24', x, 0, z)); } w.set.add(fuse(pines, false));
  } else {
    const wall = panel(80, 32, (g, W, H) => {
      g.fillStyle = '#f2a48a'; g.fillRect(0, 0, W, H); const s = H / 9; for (let x = 0, i = 0; x < W; x += s, i++) if (i % 2) { g.fillStyle = '#ee9679'; g.fillRect(x, 0, s, H); }
      g.fillStyle = '#ffd9b8'; for (let j = 0; j < 9; j++) for (let x = (j % 2) * s; x < W; x += s * 2) { if (j % 3) star(g, x + s / 2, (j + 0.5) * s, s * 0.17); else { g.beginPath(); g.arc(x + s / 2, (j + 0.5) * s, s * 0.11, 0, 7); g.fill(); } }
      // a window with the moon in it
      for (const q of [0.255, 0.745]) { const x = W * q, y = H * 0.4, a = H * 0.13; g.fillStyle = '#fffaf0'; g.fillRect(x - a * 1.12, y - a * 1.32, a * 2.24, a * 2.64); g.fillStyle = '#223069'; g.fillRect(x - a * 0.95, y - a * 1.15, a * 1.9, a * 2.3); g.fillStyle = '#fff3b8'; g.beginPath(); g.arc(x + a * 0.3, y - a * 0.4, a * 0.36, 0, 7); g.fill(); for (let i = 0; i < 6; i++) star(g, x + a * (-0.75 + ((i * 7) % 11) * 0.14), y + a * (-0.9 + ((i * 5) % 9) * 0.22), a * 0.07); g.fillStyle = '#fffaf0'; g.fillRect(x - a * 0.05, y - a * 1.2, a * 0.1, a * 2.4); g.fillRect(x - a, y - a * 0.05, a * 2, a * 0.1); }
    }, 22, 0.12); wall.receiveShadow = false; w.add(wall, 0, -6, -11); glows.push(wall.material);
    w.set.add(box(80, 1.6, 0.4, '#fff6e6', 0, 0, -10.8));
  }
  const floor = panel(80, 46, (g, W, H) => {
    if (camp) { g.fillStyle = '#4f9a58'; g.fillRect(0, 0, W, H); g.fillStyle = '#5fae62'; for (let i = 0; i < 260; i++) { const x = ((i * 397) % 1009) / 1009 * W, y = ((i * 251) % 769) / 769 * H; g.beginPath(); g.moveTo(x, y); g.lineTo(x + 5, y - 13); g.lineTo(x + 10, y); g.fill(); } return; }
    for (let i = 0; i < 40; i++) { g.fillStyle = ['#c98f58', '#bd8450', '#d49b63'][i % 3]!; g.fillRect((i * W) / 40, 0, W / 40 + 1, H); g.fillStyle = 'rgba(80,40,20,.35)'; g.fillRect((i * W) / 40, 0, 2, H); }
    const x = W / 2, y = H * 0.44; for (const [q, c] of [[1.04, '#fff6de'], [1, '#2a8f86'], [0.9, '#f7c64a'], [0.86, '#36a79a'], [0.62, '#fff6de'], [0.585, '#2a8f86']] as const) { g.fillStyle = c; g.beginPath(); g.ellipse(x, y, W * 0.245 * q, H * 0.36 * q, 0, 0, 7); g.fill(); }
  }, 20); floor.rotation.x = -Math.PI / 2; w.add(floor, 0, 0, 23);
  // ================================================================ the house, cut open at the front
  const bits: THREE.Object3D[] = [], D = 5.2, wood1 = camp ? '#5da35c' : '#e0a96d', shell = camp ? '#7a5638' : '#fff0d0', card = (m: THREE.Mesh, x: number, y: number, z: number) => { m.position.set(x, y, z); bits.push(m); return m; };
  for (let r = 0; r < 3; r++) { if (r === 2 && camp) break; card(slab(half * 2 + 0.3, T, D, r === 2 ? shell : wood1), 0, Y0 - T + r * (RH + T), -1.7); }
  for (let c = 0; c <= cols; c++) { const x = -half + T / 2 + c * (rw + T); if (camp && c && c < cols) continue; if (camp) { card(slab(T * 2, RH * 2 + T, D, shell), x, Y0, -1.7); continue; } card(slab(T, RH, D, c === 0 || c === cols ? '#fff0d0' : '#f3dcae'), x, Y0, -1.7); card(slab(T, RH, D, c === 0 || c === cols ? '#fff0d0' : '#f3dcae'), x, Y0 + RH + T, -1.7); }
  if (camp) card(cutShape([-half - 0.6, 0, half + 0.6, 0, half + 0.2, 0.5, half * 0.6, 0.35, half * 0.2, 0.62, -half * 0.3, 0.4, -half * 0.7, 0.6, -half - 0.2, 0.42], D, '#5da35c'), 0, top - 0.1, -4.3);
  for (let i = 0; i < cols * 2; i++) { const q = P.room(i), lampX = (i % 2 ? 1 : -1) * rw * 0.36, p = camp ? wood(rw, RH, i) : wallpaper(rw, RH, i, lampX); w.add(p, q.x, q.y, -4.2); glows.push(p.material); if (camp) continue;
    // a lamp from the ceiling, and a small carpet
    const m = new THREE.MeshBasicMaterial({ color: '#fff3c0' }); bulbs.push(m); const b = new THREE.Mesh(new THREE.SphereGeometry(0.24, 12, 9), m); w.add(b, q.x + lampX, q.y + RH - 1.02, -1.2);
    const cone = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.62, 0.55, 20, 1, true), paint(['#dd3b30', '#f7c64a', '#36a79a'][i % 3]!)); (cone.material as THREE.Material).side = THREE.DoubleSide; cone.position.set(q.x + lampX, q.y + RH - 0.8, -1.2); bits.push(cone, box(0.05, 0.6, 0.05, '#1d1a26', q.x + lampX, q.y + RH - 0.6, -1.2));
    const mat = new THREE.Mesh(new THREE.CylinderGeometry(rw * 0.4, rw * 0.4, 0.05, 30), paint(['#c0485c', '#2a8f86', '#f3b24a', '#5a4b9c', '#e8795c', '#3f7fc4'][i % 6]!)); mat.scale.z = 0.42; mat.position.set(q.x, q.y + 0.03, -0.7); bits.push(mat); }
  if (!camp) {
    const e = half + 0.9; card(cutShape([-e, 0, e, 0, half - 1.6, 3.5, -half + 1.6, 3.5], D - 0.3, '#c8392f'), 0, top + T, -4.2);
    const scale = new THREE.CircleGeometry(0.52, 12, Math.PI, Math.PI), rows = 5, list: [number, number, number][] = []; for (let r = 0; r < rows; r++) { const y = 0.62 + r * 0.66, l = e - (e - half + 1.6) * (y / 3.5) - 0.3; for (let x = -l + (r % 2) * 0.45; x <= l; x += 0.92) list.push([x, y, r]); }
    const tiles = new THREE.InstancedMesh(scale, new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.95 }), list.length); list.forEach(([x, y, r], i) => { M.makeTranslation(x, top + T + y, 0.76 + (rows - r) * 0.015); tiles.setMatrixAt(i, M); tiles.setColorAt(i, C.set(['#dd4a3c', '#e8604c', '#d23f35'][(i + r) % 3]!)); }); tiles.receiveShadow = true; w.set.add(tiles);
    card(slab(e * 2, 0.24, 0.5, '#fff6e6'), 0, top + T - 0.06, 0.8); card(slab(1.3, 2.2, 1.2, '#e8795c', { raw: true }), half * 0.62, top + 3.1, -2.2); card(slab(1.6, 0.3, 1.5, '#fff0d0', { raw: true }), half * 0.62, top + 5.2, -2.2);
    // the attic window, where the judges have their tea
    const arch: number[] = [-2.35, 0, 2.35, 0]; for (let i = 0; i <= 14; i++) { const a = (i / 14) * Math.PI; arch.push(Math.cos(a) * 2.35, 1.0 + Math.sin(a) * 2.0); } const inner = arch.map((v, i) => (i % 2 ? v * 0.88 + 0.05 : v * 0.87));
    card(cutShape(arch, 0.2, '#fff6e6'), 0, top + T + 0.12, 0.82); const pane = new THREE.Mesh(new THREE.ShapeGeometry(new THREE.Shape(inner.reduce<THREE.Vector2[]>((l, v, i) => { if (i % 2) l.push(new THREE.Vector2(inner[i - 1]!, v)); return l; }, []))), new THREE.MeshBasicMaterial({ color: '#ffcf74' })); bulbs.push(pane.material); w.add(pane, 0, top + T + 0.14, 1.06);
    card(slab(4.9, 0.66, 0.16, '#2a8f86'), 0, top + T, 1.95); card(slab(5.1, 0.12, 0.4, '#fff6e6'), 0, top + T + 0.62, 1.9);
    // toys on the floor
    for (const s of [-1, 1]) { const b = box(1.9, 1.9, 1.9, s < 0 ? '#2fb4dc' : '#f7c64a', s * (half + 5.4), 0, -3.4); b.rotation.y = s * 0.3; bits.push(b); const b2 = box(1.5, 1.5, 1.5, s < 0 ? '#f56fae' : '#2fa84f', s * (half + 5.1), 1.9, -3.4); b2.rotation.y = -s * 0.25; bits.push(b2); }
    w.add(bunting([-half - 9, top + 2.5, -8], [half + 9, top + 2.5, -8], 26, ['#dd3b30', '#f7c64a', '#2a8f86', '#fffaf0']));
  }
  w.set.add(fuse(bits));
  // ================================================================ the flower bed, which is where everybody lands
  const bed = half + 1.4; { const b = slab(bed * 2, 0.35, 5.4, '#7a4a2e'); b.receiveShadow = true; w.add(b, 0, -0.3, 5.0); }
  { const N = 64, petals = new THREE.Shape(); for (let i = 0; i <= 40; i++) { const a = (i / 40) * Math.PI * 2, r = 0.3 + 0.1 * Math.cos(a * 6); if (i) petals.lineTo(Math.cos(a) * r, Math.sin(a) * r); else petals.moveTo(r, 0); }
    const head = new THREE.InstancedMesh(new THREE.ShapeGeometry(petals), new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.95 }), N), eye = new THREE.InstancedMesh(new THREE.CircleGeometry(0.13, 12), paint('#ffd34d'), N), stem = new THREE.InstancedMesh(new THREE.BoxGeometry(0.07, 1, 0.05), paint('#3f9a4c'), N), leaf = new THREE.InstancedMesh(new THREE.CircleGeometry(0.2, 8), paint('#57b85f'), N);
    for (let i = 0; i < N; i++) { const row = i % 2, x = ((Math.floor(i / 2) + 0.5) / (N / 2) - 0.5) * bed * 1.98 + (row ? 0.2 : -0.1), z = row ? 7.3 : 2.75, h = 0.5 + ((i * 7) % 5) * 0.11; M.makeTranslation(x, h, z + 0.05); head.setMatrixAt(i, M); head.setColorAt(i, C.set(['#f0483c', '#ffd34d', '#ff8ec0', '#ffffff', '#a66bea', '#ff9a3c'][(i * 5) % 6]!)); M.makeTranslation(x, h, z + 0.08); eye.setMatrixAt(i, M); M.compose(V.set(x, h / 2, z), Q.identity(), W3.set(1, h, 1)); stem.setMatrixAt(i, M); M.compose(V.set(x + 0.15, h * 0.4, z + 0.03), Q.identity(), W3.set(1, 0.5, 1)); leaf.setMatrixAt(i, M); }
    for (const m of [head, eye, stem, leaf]) { m.frustumCulled = false; m.receiveShadow = true; w.set.add(m); } }
  // ================================================================ hiding places
  const boardPic = (g: G, W: number, H: number) => { g.fillStyle = '#fffdf6'; g.fillRect(0, 0, W, H); g.strokeStyle = '#dd3b30'; g.lineWidth = H * 0.08; g.strokeRect(H * 0.08, H * 0.08, W - H * 0.16, H - H * 0.16); letter(g, 'OCCUPIED', W / 2, H * 0.54, W * 0.82, H * 0.6, { colour: '#dd3b30' }); };
  const spots = order.map((kind, i): Spot => {
    const [c, name, inside] = SAYS[kind], q = P.room(i), made = make(kind), o = new THREE.Group(), body = new THREE.Group(), legs = new THREE.Group(); body.add(fuse(made.still), ...made.moving); o.add(body); const y = q.y + 0.03, z = q.z + 0.3; o.position.set(q.x, y, z); w.set.add(o); w.film(o);
    for (const s of [-1, 1]) { const l = fuse([box(0.16, 1.15, 0.16, '#1d1a26', 0, -1.15), box(0.62, 0.3, 0.5, '#fffdf6', 0.12, -1.3, 0.1)]); l.position.set(s * made.w * 0.24, 0.1, 0.5); legs.add(l); } legs.visible = false; o.add(legs);
    const gag = w.prop(GAGS[kind], 1.5, 0, made.my - 0.6, made.mz + 0.2, { res: 160 }); o.add(gag.mesh); gag.mesh.visible = false;
    const shut = panel(2.9, 0.95, boardPic, 80, 0.3); shut.position.set(0, made.up ? made.h * 0.42 : made.h * 0.5, made.up ? 1.95 : made.mz + 0.45); shut.rotation.z = 0.08; shut.visible = false; o.add(shut); made.open(0);
    return { i, kind, c, name, inside, made, x: q.x, y, z, o, body, legs, open: 0, ov: 0, want: 0, wob: 0, wv: 0, ph: i * 1.7, swell: 0, fat: 0, next: 0, gag, gagT: 0, shut, say: new Bubble(w, 0.95), loud: 0 };
  });
  // ================================================================ people who belong to the house
  const reg = w.extra(REGINALD, '#1d1a26'), dot = w.extra(DOT, '#e5342b'), attic = camp ? top + 0.45 : top + T + 0.15; reg.scale = dot.scale = camp ? 1.1 : 0.96; reg.place(-1.02, attic, camp ? -1 : 1.45); dot.place(1.02, attic, camp ? -1 : 1.45); dot.face = -1;
  const shoeC = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.45, emissive: '#ffffff', emissiveIntensity: 0 }), shoe = new THREE.Group(), cap = new THREE.Mesh(new THREE.SphereGeometry(0.46, 18, 10, 0, Math.PI * 2, 0, Math.PI / 2), shoeC); cap.scale.set(1.4, 0.95, 0.9); cap.position.x = 0.12; shoe.add(cap, fuse([box(1.36, 0.16, 0.86, '#ffffff', 0.12, -0.14), box(0.15, 0.95, 0.15, '#1d1a26', -0.25, 0.2)])); shoe.children[1]!.children.forEach(m => { m.castShadow = true; }); shoe.visible = false; w.set.add(shoe);
  const spot = new THREE.SpotLight('#ffe7a0', 0, 0, 0.17, 0.45, 0); w.set.add(spot, spot.target);
  const hemi = w.scene.children.find(o => o instanceof THREE.HemisphereLight) as THREE.HemisphereLight, day = { sky: new THREE.Color(camp ? '#5a4fa0' : '#f2a48a'), h: new THREE.Color('#fff0dc'), g: new THREE.Color('#c08a6a'), s: new THREE.Color('#ffe9c4') }, night = { sky: new THREE.Color('#0d1030'), h: new THREE.Color('#6f82ff'), g: new THREE.Color('#1a1740'), s: new THREE.Color('#8fa0ff') }, base = glows.map(m => m.emissiveIntensity), bulbC = bulbs.map(m => m.color.clone());
  const level = (k: number) => { (w.scene.background as THREE.Color).lerpColors(night.sky, day.sky, k); hemi.color.lerpColors(night.h, day.h, k); hemi.groundColor.lerpColors(night.g, day.g, k); hemi.intensity = lerp(0.25, camp ? 1.35 : 1.55, k); w.sun.color.lerpColors(night.s, day.s, k); w.sun.intensity = lerp(0.16, 2.1, k); glows.forEach((m, i) => { m.emissiveIntensity = base[i]! * k; }); bulbs.forEach((m, i) => { m.color.copy(bulbC[i]!).multiplyScalar(0.12 + 0.88 * k); }); };
  const arms = [0, 1].map(i => new Arm(w, camp && i ? '#8b5a34' : '#ffffff'));
  return { spots, half, top, cols, rw, reg, dot, level, eyes: new Eyes(w, n + 4), arms, scarves: [0, 1].map(() => w.add(scarf())), shades: [0, 1, 2].map(() => w.add(shade())), spot, shoe, shoeC, count: [0, 1].map(() => new Bubble(w, 2.1, 640, 240)), bed };
}
export { HOUSE, CAMP };
void corrugated;
