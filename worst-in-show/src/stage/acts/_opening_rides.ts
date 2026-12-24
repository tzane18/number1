import * as THREE from 'three';
import { clamp, lerp, smooth, type Rng } from '../../shared/rng';
import type { Game } from '../game';
import { corrugated, cutShape, disc, FONT, letter, paint, slab, TINT } from '../world/kit';
import type { Mood, Puppet } from '../world/puppet';
import { GOOSE } from './_ceremony_set';

/**
 * Five hopeless vehicles and what goes wrong with them. Everything here is measured in contestants:
 * a rig is built at size one and then scaled until everybody fits on the screen.
 */
export interface Seat { x: number; y: number; z: number; /** size of the passenger */ k: number; spin: number; mood: Mood; /** y is the floor they stand on, otherwise the middle of their body */ stand?: boolean }

/** One stiff piece of a vehicle: the front of the bus, the trailer, the whole rocket. */
export class Rig {
  readonly o = new THREE.Group(); private in = new THREE.Group();
  x = 0; y = 0; rot = 0; sx = 1; sy = 1; /** what it turns and squashes around */ px = 0; py = 0;
  /** x and y are where the pivot is, not where the wheels are */ free = false;
  hop = 0; hopV = 0; wheels: THREE.Object3D[] = []; seats: Seat[] = []; cab: Seat | null = null; flame: THREE.Object3D | null = null; W = 1; H = 1;
  private was = 0;
  constructor(readonly S: number) { this.o.add(this.in); }
  add(o: THREE.Object3D, x = 0, y = 0, z = 0) { o.position.set(x, y, z); this.in.add(o); return o; }
  wheel(x: number, r: number, z = 0.62, hex = TINT.ink) { const g = new THREE.Group(), a = disc(r, 0.3, hex, 24), b = disc(r * 0.5, 0.04, '#d9d2c4', 16), c = slab(r * 0.16, r * 0.8, 0.03, hex, { raw: true }); a.rotation.x = b.rotation.x = Math.PI / 2; b.position.z = 0.05; c.position.set(0, -r * 0.4, 0.06); g.add(a, b, c); g.userData.r = r; this.add(g, x, r, z); this.wheels.push(g); return g; }
  place(dt: number) {
    const { o, S } = this; this.hopV += (-this.hop * 210 - this.hopV * 9) * dt; this.hop += this.hopV * dt; if (this.hop < 0) { this.hop = 0; this.hopV = Math.abs(this.hopV) * 0.3; }
    o.position.set(this.x + (this.free ? 0 : this.px * S), this.y + this.hop + (this.free ? 0 : this.py * S), 0); o.rotation.z = this.rot; o.scale.set(S * this.sx, S * this.sy, S); this.in.position.set(-this.px, -this.py, 0);
    const dx = this.x - this.was; this.was = this.x; for (const w of this.wheels) w.rotation.z -= dx / (S * (w.userData.r as number)); if (this.flame?.visible) this.flame.scale.y = 0.75 + Math.random() * 0.5; o.updateMatrixWorld(true);
  }
  /** glue a passenger to their seat */
  hold(u: Puppet, s: Seat, up = 0) { const piv = 0.533 + 0.42 * u.h, k = s.k; P.set(s.x, s.stand ? s.y + piv * k : s.y, s.z).add(this.in.position); this.o.localToWorld(P); u.scale = k * this.S; u.x = P.x; u.z = P.z; u.y = P.y - piv * u.scale + up; u.spin = this.rot + s.spin; }
}
const P = new THREE.Vector3();

/** A flat side of something, with real holes for people to hang out of and a painting on it. */
function panel(pts: number[], holes: { x: number; y: number; w: number; h: number; r: number }[], hex: string, draw: (g: CanvasRenderingContext2D, X: (x: number) => number, Y: (y: number) => number, k: number) => void, depth = 0.14): THREE.Mesh {
  const s = new THREE.Shape(); let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9; for (let i = 0; i < pts.length; i += 2) { const x = pts[i]!, y = pts[i + 1]!; if (i) s.lineTo(x, y); else s.moveTo(x, y); x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); } s.closePath();
  for (const q of holes) { const p = new THREE.Path(), a = q.w / 2, b = q.h / 2, r = Math.min(q.r, a, b); p.moveTo(q.x - a + r, q.y - b); p.lineTo(q.x + a - r, q.y - b); p.quadraticCurveTo(q.x + a, q.y - b, q.x + a, q.y - b + r); p.lineTo(q.x + a, q.y + b - r); p.quadraticCurveTo(q.x + a, q.y + b, q.x + a - r, q.y + b); p.lineTo(q.x - a + r, q.y + b); p.quadraticCurveTo(q.x - a, q.y + b, q.x - a, q.y + b - r); p.lineTo(q.x - a, q.y - b + r); p.quadraticCurveTo(q.x - a, q.y - b, q.x - a + r, q.y - b); s.holes.push(p); }
  const W = x1 - x0, H = y1 - y0, k = Math.min(80, 2000 / W, 1400 / H), c = document.createElement('canvas'); c.width = Math.ceil(W * k); c.height = Math.ceil(H * k); const g = c.getContext('2d')!; g.fillStyle = hex; g.fillRect(0, 0, c.width, c.height);
  const X = (x: number) => (x - x0) * k, Y = (y: number) => (y1 - y) * k; draw(g, X, Y, k);
  g.lineWidth = 0.09 * k; g.strokeStyle = TINT.ink; for (const q of holes) { g.beginPath(); g.roundRect(X(q.x - q.w / 2) - 0.04 * k, Y(q.y + q.h / 2) - 0.04 * k, (q.w + 0.08) * k, (q.h + 0.08) * k, Math.min(q.r, q.w / 2) * k); g.stroke(); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; const geo = new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: false, curveSegments: 6 }), uv = geo.attributes.uv as THREE.BufferAttribute, ps = geo.attributes.position as THREE.BufferAttribute, nm = geo.attributes.normal as THREE.BufferAttribute;
  for (let i = 0; i < uv.count; i++) if (Math.abs(nm.getZ(i)) > 0.5) uv.setXY(i, (ps.getX(i) - x0) / W, (ps.getY(i) - y0) / H);
  const m = new THREE.Mesh(geo, [new THREE.MeshStandardMaterial({ map: t, roughness: 0.92 }), corrugated()]); m.castShadow = m.receiveShadow = true; return m;
}
const shrink = (pts: number[], hex: string, d = 0.1) => { let cx = 0, cy = 0; for (let i = 0; i < pts.length; i += 2) { cx += pts[i]! / (pts.length / 2); cy += pts[i + 1]! / (pts.length / 2); } return cutShape(pts.map((v, i) => { const c = i % 2 ? cy : cx; return v + (v > c ? -0.09 : 0.09); }), d, hex); };
const MOODS: Mood[] = ['cheer', 'flail', 'dance', 'cheer', 'float', 'idle', 'flail'];

/** Bus or limousine, or half of one. The front has the driver in it. */
function carriage(S: number, r: Rng, o: { cols: number; decks: number; front: boolean; back: boolean; limo?: boolean; words?: string }): Rig {
  const R = new Rig(S), { cols, decks, front, back, limo } = o, U = 1.5, cab = front ? (limo ? 3.6 : 2.3) : 0, boot = back ? (limo ? 2 : 0.3) : 0.1, W = cols * U + cab + boot, y0 = 0.42, sill = limo ? 0.5 : 0.85, top = y0 + sill + decks * U + 0.2, a = -W / 2, b = W / 2, x0 = a + boot;
  const body = limo ? '#2a2540' : r.pick(['#d8392f', '#2f7f8f']), pts = [a, y0, b - 0.1, y0];
  if (front) { if (limo) pts.push(b, y0 + 0.2, b, y0 + 0.95, b - 1.7, y0 + 1.12, b - 2.5, top); else pts.push(b, y0 + 0.3, b, y0 + 1.25, b - 0.28, y0 + 1.4, b - 0.5, top); } else pts.push(b, y0 + 0.02, b, top);
  if (back && limo) pts.push(a + 1.9, top, a + 1.2, y0 + 1.1, a, y0 + 0.95); else pts.push(a, top);
  const holes: { x: number; y: number; w: number; h: number; r: number }[] = [];
  for (let d = 0; d < decks; d++) for (let c = 0; c < cols; c++) { const x = x0 + (c + 0.5) * U, y = y0 + sill + (d + 0.5) * U; holes.push({ x, y, w: 1.28, h: 1.26, r: limo ? 0.3 : 0.16 }); R.seats.push({ x, y: y + 0.02, z: 0.2, k: 1, spin: r.range(-0.24, 0.24), mood: r.pick(MOODS) }); }
  if (front) { const x = limo ? b - 2.95 : b - 1.42, y = y0 + sill + 0.72; holes.push({ x, y, w: 1.3, h: 1.2, r: 0.2 }); R.cab = { x: x - 0.05, y: y + 0.1, z: 0.05, k: 0.95, spin: 0, mood: 'brace' }; }
  R.add(panel(pts, holes, body, (g, X, Y, k) => {
    if (limo) { g.fillStyle = GOLD; g.fillRect(0, Y(y0 + 0.42), X(b), 0.09 * k); g.fillRect(0, Y(top - 0.06), X(b), 0.06 * k); if (front) { g.fillStyle = '#ffe9a8'; g.fillRect(X(b - 0.34), Y(y0 + 0.84), 0.34 * k, 0.3 * k); } if (back) { g.fillStyle = '#ff6a5a'; g.fillRect(0, Y(y0 + 0.84), 0.26 * k, 0.3 * k); } }
    else { g.fillStyle = '#fff0d0'; g.fillRect(0, Y(y0 + 0.8), X(b), 0.2 * k); for (let i = 0; i < 7; i++) { g.fillStyle = 'rgba(150,84,40,.55)'; g.beginPath(); g.ellipse(X(r.range(a, b)), Y(y0 + r.range(0, 0.5)), r.range(0.15, 0.5) * k, r.range(0.06, 0.17) * k, 0, 0, 7); g.fill(); } if (front) { g.fillStyle = '#ffe9a8'; g.beginPath(); g.arc(X(b - 0.24), Y(y0 + 0.5), 0.2 * k, 0, 7); g.fill(); g.lineWidth = 0.05 * k; g.strokeStyle = TINT.ink; g.stroke(); } }
    if (o.words) letter(g, o.words, X((a + b) / 2 + (limo ? 0.4 : 0.3)), Y(y0 + (limo ? 0.2 : 0.4)), (cols * U - 1.9) * k, (limo ? 0.34 : 0.5) * k, { font: FONT.show, colour: limo ? GOLD : '#fff0d0', weight: 400 });
  }), 0, 0, 0.42);
  R.add(shrink(pts, limo ? '#7d2a4a' : '#5a3a34'), 0, 0, -0.62); const lid = slab(W - (front ? (limo ? 2.6 : 0.6) : 0) - (back && limo ? 2 : 0), 0.12, 1.2, limo ? '#2a2540' : '#fff0d0', { raw: true }); R.add(lid, ((back && limo ? a + 2 : a) + (front ? b - (limo ? 2.6 : 0.6) : b)) / 2, top - 0.04, -0.06);
  if (front) R.wheel(b - (limo ? 1.1 : 0.95), 0.52); if (back) R.wheel(a + (limo ? 1 : 0.95), 0.52); if (!front || !back) R.wheel(front ? a + 0.7 : b - 0.7, 0.52);
  if (!limo) { for (const x of [a + 0.6, b - 1.4]) { const c = slab(0.9, 0.5, 0.7, r.pick(['#a9744a', '#6a3b73', '#23994a'])); c.rotation.z = r.range(-0.1, 0.1); R.add(c, x, top + 0.08, -0.55); } }
  R.W = W; R.H = top + 0.1; return R;
}
const GOLD = '#f5b52e';

function tractor(S: number): Rig {
  const R = new Rig(S), hex = '#3b9b52'; R.add(panel([-1.6, 0.6, 1.9, 0.6, 1.9, 1.7, 0.2, 1.85, 0.2, 2.1, -1.6, 2.1], [], hex, (g, X, Y, k) => { g.fillStyle = GOLD; g.fillRect(X(0.35), Y(1.5), 1.55 * k, 0.12 * k); g.fillStyle = '#fff0d0'; for (let i = 0; i < 4; i++) g.fillRect(X(1.2 + i * 0.16), Y(1.3), 0.07 * k, 0.45 * k); }, 0.5), 0, 0, -0.2);
  for (const x of [-1.5, 0.1]) R.add(slab(0.1, 2.1, 0.1, TINT.ink, { raw: true }), x, 2.05, 0); R.add(slab(2.2, 0.14, 1.4, GOLD, { raw: true }), -0.7, 4.1, 0); R.add(slab(0.16, 1.2, 0.16, TINT.ink, { raw: true }), 1.4, 1.7, 0);
  R.wheel(-0.9, 1.12, 0.6); R.wheel(1.4, 0.62, 0.6); R.cab = { x: -0.7, y: 2.85, z: 0, k: 0.95, spin: 0, mood: 'brace' }; R.W = 3.6; R.H = 4.3; return R;
}
function trailer(S: number, n: number, r: Rng): Rig {
  const R = new Rig(S), rows = n <= 3 ? 1 : n <= 12 ? 2 : 3, cols = Math.max(2, Math.ceil((n + (rows - 1) * rows / 2) / rows)), U = 1.42, W = cols * U + 0.5, bale = '#eec25a';
  for (let j = rows - 1; j >= 0; j--) { const w = (cols - j) * U + 0.3, h = 1.0 + j * 1.18; const s = slab(w, h, 0.8, j % 2 ? '#e3b246' : bale, { raw: true }); R.add(s, 0, 1.1, -0.15 - j * 0.85); for (let i = 0; i < w * 2.2; i++) { const t = slab(0.05, r.range(0.3, 0.6), 0.03, '#ffe08a', { raw: true }); t.rotation.z = r.range(-0.9, 0.9); t.castShadow = false; R.add(t, r.range(-w / 2, w / 2), 1.0 + h - 0.12, 0.28 - j * 0.85); } for (let i = 0; i < cols - j; i++) R.seats.push({ x: (i - (cols - j - 1) / 2) * U + r.range(-0.08, 0.08), y: 1.1 + h - 0.2, z: 0.05 - j * 0.85, k: 0.95, spin: r.range(-0.22, 0.22), mood: r.pick(MOODS), stand: true }); }
  R.add(panel([-W / 2, 0.75, W / 2, 0.75, W / 2 + 0.12, 1.75, -W / 2 - 0.12, 1.75], [], '#b8683c', (g, X, Y, k) => { g.fillStyle = 'rgba(60,20,10,.4)'; g.fillRect(0, Y(1.26), X(W), 0.05 * k); letter(g, 'Livestock, more or less', X(0), Y(1.24), (W - 0.5) * k, 0.62 * k, { font: FONT.show, colour: '#fff0d0', weight: 400 }); }), 0, 0, 0.42);
  R.wheel(-W * 0.3, 0.6); R.wheel(W * 0.3, 0.6); R.add(slab(0.9, 0.12, 0.12, TINT.ink, { raw: true }), W / 2 + 0.4, 0.85, 0); R.W = W + 0.8; R.H = 1.1 + rows * 1.18; return R;
}
function jet(S: number, n: number, r: Rng): Rig {
  const R = new Rig(S), top = Math.floor(n * 0.36), win = n - top, decks = win > 9 ? 2 : 1, U = 1.42, cols = Math.max(3, Math.ceil(win / decks)), W = cols * U + 5.2, y0 = 0.95, H = decks * U + 0.75, y1 = y0 + H, a = -W / 2, b = W / 2, pts = [a, y1 - 0.5, a + 1.5, y0 + 0.2, a + 2.4, y0, b - 1.6, y0, b - 0.4, y0 + 0.35, b, y0 + H * 0.42, b - 0.3, y0 + H * 0.66, b - 1.4, y1 - 0.12, b - 2, y1, a + 0.4, y1], holes: { x: number; y: number; w: number; h: number; r: number }[] = [];
  for (let d = 0; d < decks; d++) for (let c = 0; c < cols; c++) { const x = a + 2.3 + (c + 0.5) * U, y = y0 + 0.38 + (d + 0.5) * U; holes.push({ x, y, w: 1.22, h: 1.24, r: 0.6 }); R.seats.push({ x, y: y + 0.02, z: 0.2, k: 1, spin: r.range(-0.24, 0.24), mood: r.pick(MOODS) }); }
  const cx = b - 1.55, cy = y0 + H * 0.6; holes.push({ x: cx, y: cy, w: 1.05, h: 0.95, r: 0.3 }); R.cab = { x: cx - 0.05, y: cy + 0.05, z: 0.05, k: 0.75, spin: 0, mood: 'brace' };
  R.add(cutShape([a + 0.1, y1 - 0.3, a + 2.6, y1 - 0.2, a + 0.9, y1 + 2.5, a - 0.4, y1 + 2.5], 0.16, '#d8392f'), 0, 0, -0.1);
  R.add(panel(pts, holes, '#fdf8ec', (g, X, Y, k) => { g.fillStyle = '#d8392f'; g.fillRect(0, Y(y0 + 0.36), X(b), 0.13 * k); g.fillStyle = '#2b6a8f'; g.fillRect(0, Y(y0 + 0.2), X(b), 0.4 * k); g.fillStyle = 'rgba(120,120,140,.5)'; for (let i = 0; i < 3; i++) g.fillRect(X(r.range(a + 2, b - 3)), Y(y1 - 0.02), 0.7 * k, 0.2 * k); }), 0, 0, 0.42); R.add(shrink(pts, '#5a6a80'), 0, 0, -0.62); R.add(slab(W - 2.9, 0.1, 1.1, '#e9e2d4', { raw: true }), -0.75, y1 - 0.05, -0.06);
  const wing = cutShape([-0.9, 0, 1.3, 0, -0.7, -1.5, -1.7, -1.5], 0.14, '#c9d3de'); R.add(wing, -0.4, y0 + 0.42, 0.7); const eng = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.42, 1.3, 16), paint('#2b6a8f')); eng.rotation.z = Math.PI / 2; R.add(eng, -0.7, y0 - 0.12, 1.05); const plaster = slab(0.75, 0.24, 0.05, '#f3c79c', { raw: true }); plaster.rotation.z = 0.5; R.add(plaster, b - 2.6, y0 + 0.36, 0.6); // it had a small accident on the way
  R.wheel(b - 2.2, 0.4, 0.4); R.wheel(a + 2.9, 0.4, 0.4); R.wheel(a + 3.8, 0.4, 0.4);
  const tw = W - 5.4; for (let i = 0; i < top; i++) R.seats.push({ x: a + 2.9 + (top === 1 ? 0.5 : i / (top - 1)) * tw, y: y1 + 0.02, z: 0.1, k: 0.95, spin: r.range(-0.3, 0.3), mood: r.pick(MOODS), stand: true });
  R.W = W; R.H = y1; return R;
}
function rocket(S: number, n: number, r: Rng): Rig {
  const R = new Rig(S), cols = n <= 2 ? 1 : n <= 6 ? 2 : n <= 16 ? 3 : 5, rows = Math.max(2, Math.ceil(n / cols)), U = 1.5, W = cols * U + 0.5, y0 = 1.1, y1 = y0 + rows * U + 0.4, nose = cols > 3 ? 2.9 : 2.4, holes: { x: number; y: number; w: number; h: number; r: number }[] = [], a = -W / 2, b = W / 2;
  const pts = [a, y0, b, y0]; for (let i = 0; i <= 9; i++) { const t = i / 9; pts.push(b * Math.cos(t * Math.PI / 2) ** 0.8, y1 + nose * Math.sin(t * Math.PI / 2) * (0.82 + 0.18 * t)); } for (let i = 8; i >= 0; i--) { const t = i / 9; pts.push(a * Math.cos(t * Math.PI / 2) ** 0.8, y1 + nose * Math.sin(t * Math.PI / 2) * (0.82 + 0.18 * t)); }
  for (let j = 0; j < rows; j++) for (let c = 0; c < cols; c++) { const x = (c - (cols - 1) / 2) * U, y = y0 + 0.2 + (j + 0.5) * U; holes.push({ x, y, w: 1.26, h: 1.26, r: 0.63 }); R.seats.push({ x, y, z: 0.2, k: 1, spin: r.range(-0.25, 0.25), mood: r.pick(MOODS) }); }
  holes.push({ x: 0, y: y1 + 0.75, w: 1.1, h: 1.1, r: 0.55 }); R.cab = { x: 0, y: y1 + 0.75, z: 0.05, k: 0.76, spin: 0, mood: 'brace' };
  R.add(panel(pts, holes, '#fdf8ec', (g, X, Y, k) => { g.fillStyle = '#d8392f'; g.fillRect(0, 0, X(b), Y(y1 + 1.45)); g.fillRect(0, Y(y0 + 0.2), X(b), 0.3 * k); g.fillStyle = '#8a3fd1'; g.fillRect(0, Y(y1 + 0.12), X(b), 0.12 * k); }), 0, 0, 0.42); R.add(shrink(pts, '#4a4470'), 0, 0, -0.62);
  for (const s of [-1, 1]) { const f = cutShape(s > 0 ? [0, 0, 1.7, -1.1, 1.7, 0.5, 0, 2.6] : [0, 0, 0, 2.6, -1.7, 0.5, -1.7, -1.1], 0.16, '#8a3fd1'); R.add(f, s * (W / 2 - 0.1), y0 + 0.1, -0.05); } const can = new THREE.Mesh(new THREE.CylinderGeometry(W * 0.24, W * 0.34, 0.7, 20), paint('#6f6a86')); R.add(can, 0, y0 - 0.32, 0);
  const fl = new THREE.Group(); for (const [q, c, z] of [[1, '#ff7f1f', 0], [0.6, '#ffe25a', 0.12]] as const) { const w = W * 0.3 * q, m = cutShape([-w, 0, w, 0, w * 0.6, -1.3 * q, w * 0.25, -0.9 * q, 0, -2.4 * q, -w * 0.3, -1 * q, -w * 0.7, -1.5 * q], 0.08, c); m.position.z = z; m.castShadow = false; fl.add(m); } R.flame = R.add(fl, 0, y0 - 0.6, 0.1);
  R.W = W + 2.4; R.H = y1 + nose; R.free = true; R.py = R.H; return R;
}

export interface Ride { front: Rig; rear: Rig | null; /** a second copy of the front, for one very long joke */ twin: Rig | null; rigs: Rig[]; goose: Puppet; /** from nose to tail, in the world */ L: number; tall: number; S: number; mishap: Mishap; /** glued together */ joined: boolean; half: number }
export interface Mishap { id: string; /** seconds until the brakes, and until everybody is thrown out */ stop: number; dump: number; /** the driver simply drives on */ leave: 'on' | 'up' | 'stay'; move(t: number, R: Ride): void; cues: [at: number, fn: () => void][] }
/** how far away something is that brakes hard in the last half second */
const brake = (d: number, v: number) => (d <= 0 ? 0 : d < 0.5 ? v * d * d : v * (d - 0.25));
export const KINDS = [4, 3, 3, 3, 3] as const;

/** what this computer remembers of earlier evenings. A show on several phones asks for it before it begins, on the phone that runs it */
export function pastRides(): number[][] { return KINDS.map((_, i) => { try { return (localStorage.getItem('wis.op' + i) ?? '').split(',').filter(Boolean).map(Number); } catch { return []; /* private window */ } }); }
/** Which mishap: never the same as last time, even if last time was yesterday. A test asks for a certain one with `g.edition = 'op2'`. */
export function pickMishap(g: Game, i: number): number { const n = KINDS[i]!, key = 'wis.op' + i, forced = /^op(\d)$/.exec(g.edition); if (forced) return Number(forced[1]) % n; let last = g.memo('rides', pastRides)[i] ?? []; let left = Array.from({ length: n }, (_, k) => k).filter(k => !last.includes(k)); if (!left.length) { left = Array.from({ length: n }, (_, k) => k).filter(k => k !== last[last.length - 1]); last = last.slice(-1); } const k = g.rng.pick(left); g.memo('rides', pastRides)[i] = [...last, k]; try { localStorage.setItem(key, [...last, k].join(',')); } catch { /* private window */ } return k; }

/** Build tonight's vehicle for this many passengers. `half` is half the width of the picture, in the world. */
export function buildRide(g: Game, i: number, n: number, S: number, half: number, st: number): Ride {
  const w = g.world, r = g.rng, kind = pickMishap(g, i); let front: Rig, rear: Rig | null = null, twin: Rig | null = null;
  if (i === 0) { const decks = n > 16 ? 2 : 1, top = Math.floor(n * 0.4), cols = Math.max(2, Math.ceil((n - top) / decks)), cf = Math.floor(cols / 2); front = carriage(S, r, { cols: cf, decks, front: true, back: false }); rear = carriage(S, r, { cols: cols - cf, decks, front: false, back: true, words: 'Village Outings' }); roof(front, rear, n - cols * decks < top ? top : n - cols * decks, r); }
  else if (i === 1) { front = tractor(S); rear = trailer(S, n, r); }
  else if (i === 2) { const cols = Math.max(9, Math.ceil(n * 0.66)), cf = Math.floor(cols / 2); front = carriage(S, r, { cols: cf, decks: 1, front: true, back: false, limo: true }); rear = carriage(S, r, { cols: cols - cf, decks: 1, front: false, back: true, limo: true, words: 'Very Important Persons' }); roof(front, rear, Math.max(n - cols, Math.ceil(n * 0.34)), r); if (kind === 0) twin = carriage(S, r, { cols: 1, decks: 1, front: true, back: false, limo: true }); }
  else front = i === 3 ? jet(S, n, r) : rocket(S, n, r);
  const rigs = [front, rear, twin].filter((q): q is Rig => !!q); for (const q of rigs) { w.add(q.o); w.film(q.o); }
  const goose = w.extra(GOOSE, '#ff8a1f', 256), L = (front.W + (rear?.W ?? 0)) * S, tall = Math.max(front.H, rear?.H ?? 0) * S;
  const R: Ride = { front, rear, twin, rigs, goose, L, tall, S, joined: true, half, mishap: null as unknown as Mishap }; R.mishap = mishap(g, i, kind, st, R); return R;
}
function roof(front: Rig, rear: Rig, n: number, r: Rng) { const f = front.W - (front.cab && front.W > 6 ? 2.4 : 1.4), a = Math.max(0, Math.min(n, Math.round((n * f) / (f + rear.W)))); for (const [R, k, w, x] of [[front, a, f, -front.W / 2], [rear, n - a, rear.W, -rear.W / 2]] as const) for (let i = 0; i < k; i++) R.seats.push({ x: x + ((i + 0.5) / k) * w, y: R.H - 0.05, z: 0.1, k: 0.95, spin: r.range(-0.25, 0.25), mood: r.pick(MOODS), stand: true }); }

/** The middle of the whole thing in the world. */
export const middle = (R: Ride) => (R.rear ? (R.front.x + (R.front.W * R.S) / 2 + R.rear.x - (R.rear.W * R.S) / 2) / 2 : R.front.free ? R.front.x + Math.sin(R.front.rot) * R.tall * 0.5 : R.front.x);
/** Put the whole thing somewhere, as one piece. */
function put(R: Ride, x: number, y = 0, rot = 0, px = 0) { const { front: f, rear: b, S } = R, F = b ? (b.W * S) / 2 : 0; f.x = x + F; f.y = y; f.rot = rot; f.px = (px - F) / S; if (b) { b.x = x - (f.W * S) / 2; b.y = y; b.rot = rot; b.px = (px + (f.W * S) / 2) / S; } }

function mishap(g: Game, i: number, kind: number, st: number, R: Ride): Mishap {
  const w = g.world, { front: f, S, L, half } = R, b = R.rear!, v = Math.max(9, (half + L / 2 + (i === 2 ? 0 : -half * 0.75)) / st * 1.05), dust = ['#f3e6cd', '#fff8ea'];
  const puff = (x: number, y = 0.3, n = 8) => w.bits.burst('puff', x, y, 1.2, n, { colours: dust, speed: 4 }), bang = (x: number, big = 0.45) => { g.play('crash'); w.shake(big); w.punch(0.8); puff(x, 0.4, 14); w.bits.burst('bang', x, 1.6 * S, 1.6, 4, { colours: ['#ffd34d', '#ff7f1f', '#fff'], speed: 5, up: 5, size: 0.8, life: 0.6 }); };
  const squeal = [st - 0.5, () => { g.play('squeak', { rate: 0.55, vol: 0.9 }); g.play('slide', { rate: 0.7 }); puff(middle(R), 0.2, 10); }] as [number, () => void], ding = (t: number) => [t, () => g.play('ding', { rate: 0.8, vol: 0.5 })] as [number, () => void];
  const past = (dump: number, y = 0): Mishap => { const X = half + L / 2 + 3; return { id: 'past', stop: st, dump, leave: 'on', cues: [[st - 0.75, () => g.play('horn', { rate: 0.8, pan: 0.5 })], [st, () => { g.play('squeak', { rate: 0.5, vol: 0.5, pan: 0.8 }); g.play('crash', { vol: 0.4, pan: 0.9, delay: 0.25 }); }], ding(st + 0.75), ding(st + 1.05), ding(st + 1.3), [dump, () => bang(-L * 0.4)]], move: t => { const u = clamp((t - st - 0.65) / (dump - st - 0.65)); put(R, t < st ? X - ((X + 17) / st) * (st - t) : X * (1 - u * u), y); } }; };

  if (i <= 1 && kind === (i ? 0 : 1)) { // the back half has not arrived yet
    const dump = st + 1.35, G = half + b.W * S + 2, from = st - 1.05; return { id: 'half', stop: st, dump, leave: 'on', cues: [[from, () => { g.play('crack'); g.play('boing', { delay: 0.1 }); }], squeal, [st + 0.35, () => g.play('horn', { rate: 1.5, vol: 0.5 })], [dump - 0.5, () => g.play('rattle', { vol: 1 })], [dump, () => bang(f.x - (f.W * S) / 2, 0.55)]], move: t => { const u = t > dump ? Math.exp(-(t - dump) * 5) : 1; put(R, -brake(st - t, v) + (t > dump ? 1.4 * (1 - u) : 0)); b.x -= t < st ? G * smooth(clamp((t - from) / (st - from))) : G * (1 - clamp((t - st) / (dump - st)) ** 1.4); } };
  }
  if (i === 0) {
    if (kind === 0) { const dump = st + 1.15; return { id: 'nose', stop: st, dump, leave: 'on', cues: [squeal, [st + 0.02, () => { g.play('creak', { rate: 0.6 }); w.shake(0.3); }], [st + 0.75, () => g.play('creak', { rate: 0.8, vol: 0.6 })], [dump + 0.62, () => { bang(-L / 3, 0.35); }]], move: t => { const u = t - st, up = clamp(u / 0.38), down = clamp((t - dump - 0.3) / 0.32); put(R, -brake(-u, v), 0, -(0.8 * (1 - (1 - up) ** 3) + (u > 0.38 && !down ? Math.sin((u - 0.38) * 9) * 0.05 : 0)) * (1 - down * down), L / 2 - 1.1 * S); } }; }
    if (kind === 2) return past(st + 1.6);
    const dump = st + 1.2; return { id: 'collapse', stop: st, dump, leave: 'stay', cues: [squeal, ding(st + 0.45), [dump, () => bang(0, 0.6)]], move: t => { put(R, -brake(st - t, v)); const u = t - dump; if (u > 0) for (const q of [f, b]) { q.y = -0.42 * S * clamp(u / 0.1); q.sy = 1 - Math.sin(clamp(u / 0.45) * Math.PI) * 0.3; q.wheels.forEach((o, k) => { const s = k % 2 ? 1 : -1; o.position.x += s * 0.16 * (0.4 + k * 0.4) * clamp(3 - u); o.position.y = (o.userData.r as number) + 0.42; o.rotation.z -= s * 0.2 * clamp(3 - u); }); } } };
  }
  if (i === 1) {
    if (kind === 1) { const dump = st + 1.05; return { id: 'tip', stop: st, dump, leave: 'on', cues: [squeal, [st + 0.3, () => g.play('creak', { rate: 0.7 })], [st + 0.6, () => g.play('creak', { rate: 0.9 })], [dump, () => { g.play('slide'); w.bits.burst('leaf', b.x, 2, 1, 40, { colours: HAY, speed: 7, up: 6, size: 0.4 }); }]], move: t => { put(R, -brake(st - t, v)); const u = clamp((t - st - 0.15) / 0.85), d = clamp((t - dump - 0.5) / 0.3); b.px = -b.W * 0.32; b.py = 0.6; b.rot = 0.66 * u * u * (1 - d); } }; }
    const dump = st + 1.3; return { id: 'sneeze', stop: st, dump, leave: 'on', cues: [squeal, [st + 0.35, () => g.play('gasp', { rate: 1.5, vol: 0.5 })], [st + 0.8, () => g.play('gasp', { rate: 1.9, vol: 0.7 })], [dump, () => { g.play('bang'); g.play('whoosh'); bang(b.x, 0.5); for (let k = -2; k <= 2; k++) w.bits.burst('leaf', b.x + k * b.W * S * 0.2, 2.4, 1, 26, { colours: HAY, speed: 8, up: 9, size: 0.44, life: 2.2 }); }]], move: t => { put(R, -brake(st - t, v)); const u = t - dump; b.sy = u < 0 ? 1 + 0.06 * smooth(clamp((t - st - 0.3) / 0.9)) : 1 - Math.sin(clamp(u / 0.4) * Math.PI) * 0.35; } };
  }
  if (i === 2) {
    const go = [0.5, () => g.play('horn', { rate: 0.62, vol: 0.8 })] as [number, () => void];
    if (kind === 0) { const dump = st + 1.1, X = L / 2 + 1.6 * S, V = (X + L / 2 + half * 0.9) / (st - 0.2), q = R.twin!, qx = X - L / 2 - (q.W * S) / 2; return { id: 'itself', stop: st, dump, leave: 'on', cues: [go, [st - 0.4, () => g.play('squeak', { rate: 0.6 })], [dump - 0.75, () => g.play('horn', { rate: 0.62 })], [dump, () => bang(qx + (q.W * S) / 2, 0.55)]], move: t => { const u = t - dump; put(R, (t < st ? X - brake(st - t, V) : X) + (u > 0 ? 1.2 * (1 - Math.exp(-u * 6)) : 0)); q.x = qx - (u < 0 ? Math.max(0, -u) * half * 1.5 : 0) + (u > 0.9 ? (u - 0.9) ** 2 * 30 : 0); q.o.visible = u > -1.2; } }; }
    if (kind === 1) { const dump = st + 1.0; return { id: 'fold', stop: st, dump, leave: 'on', cues: [go, [st - 0.4, () => g.play('squeak', { rate: 0.6 })], [st + 0.1, () => g.play('creak', { rate: 0.5 })], [st + 0.5, () => g.play('creak', { rate: 0.7 })], [dump, () => g.play('boing', { rate: 0.6 })]], move: t => { const a = 0.72 * smooth(clamp((t - st) / 0.8)) * (1 - smooth(clamp((t - dump - 0.35) / 0.4))), c = -brake(st - t, v * 1.15), F = f.W * S, B = b.W * S, over = (F * Math.cos(a) + B * Math.cos(a)) / 2; f.px = f.W / 2; f.x = c + over - F / 2; f.rot = -a; b.px = -b.W / 2; b.x = c - over + B / 2; b.rot = a; f.y = b.y = 0; } }; }
    const dump = st + 1.25; return { id: 'squash', stop: st, dump, leave: 'on', cues: [go, [st - 0.4, () => g.play('squeak', { rate: 0.6 })], [st + 0.05, () => { g.play('crash', { vol: 0.7 }); g.play('stretch', { rate: 0.6 }); w.shake(0.35); }], [dump, () => { g.play('boing', { rate: 0.5 }); w.shake(0.4); }]], move: t => { const q = 1 - 0.62 * (1 - (1 - clamp((t - st + 0.05) / 0.35)) ** 3), o = clamp((t - dump) / 0.4), s = q + (1 - q) * (1 - Math.cos(o * Math.PI)) / 2 + Math.sin(o * Math.PI) * 0.14; put(R, -brake(st - t, v * 1.15) + L * 0.12 - (1 - Math.min(1, s)) * L * 0.62, 0, 0, L / 2); f.sx = b.sx = t < st - 0.05 ? 1 : s; f.sy = b.sy = 1 + (1 - s) * 0.42; } };
  }
  if (i === 3) {
    const roar: [number, () => void] = [0.1, () => { g.play('wind', { rate: 1.3 }); g.play('growl', { rate: 0.7, vol: 0.7 }); }];
    if (kind === 0) { const dump = st + 1, hits = [st - 1.25, st - 0.55, st]; return { id: 'bounce', stop: st, dump, leave: 'on', cues: [roar, ...hits.map((h, k) => [h, () => { g.play(k === 2 ? 'crash' : 'boing', { rate: 0.7 + k * 0.1 }); g.play('squeak', { vol: 0.7 }); w.shake(0.35 + k * 0.08); puff(middle(R), 0.3, 16); }] as [number, () => void]), [st + 0.55, () => g.play('creak', { rate: 0.7 })]], move: t => { const [a, c, d] = hits as [number, number, number], arc = (p: number, q: number, h: number) => { const u = (t - p) / (q - p); return h * 4 * u * (1 - u); }, y = t < a ? ((a - t) / a) * 4.6 : t < c ? arc(a, c, 3.6 * S) : t < d ? arc(c, d, 1.9 * S) : 0; put(R, -v * 0.72 * Math.max(0, st - t), y, t < a ? -0.12 : t < d ? Math.sin((t - a) * 6) * 0.13 : -0.2 * (1 - Math.exp(-(t - d) * 9)) * (1 - clamp((t - dump - 0.4) / 0.3)), t < d ? 0 : L / 2 - 2.2 * S); } }; }
    if (kind === 1) { const m = past(st + 1.6, -0.38 * S); return { ...m, id: 'belly', cues: [roar, ...m.cues, ...Array.from({ length: 9 }, (_, k) => [st - 1.7 + k * 0.2, () => { w.bits.burst('spark', middle(R) + (k % 3 - 1) * L * 0.2, 0.3, 1.6, 12, { colours: ['#ffe25a', '#ff7f1f', '#fff'], speed: 6, up: 6, life: 0.7 }); if (k % 3 === 0) { g.play('slide', { rate: 0.6 }); w.shake(0.2); } }] as [number, () => void])] }; }
    const dump = st + 1.25, up = 5.4; return { id: 'drop', stop: st, dump, leave: 'on', cues: [roar, [st - 0.3, () => g.play('squeak', { rate: 0.7 })], [st + 0.45, () => g.play('ding', { rate: 0.7, vol: 0.6 })], [dump - 0.28, () => g.play('whoosh', { rate: 0.6 })], [dump, () => bang(0, 0.65)]], move: t => { const u = clamp((t - dump + 0.28) / 0.28), q = t - dump; put(R, -brake(st - t, v * 0.8), t < st ? up + (st - t) * 0.6 : up * (1 - u * u) + (u ? 0 : Math.sin((t - st) * 5) * 0.12), t < st ? 0.08 * clamp(st - t) : 0); f.sy = q > 0 ? 1 - Math.sin(clamp(q / 0.45) * Math.PI) * 0.38 : 1; } };
  }
  // the moon: everything arrives the wrong way up
  const roar: [number, () => void] = [0.1, () => { g.play('growl', { rate: 0.6 }); g.play('wind', { rate: 0.8 }); }], bury = -0.7 * S, H = f.H * S, land = (t: number) => { const d = Math.max(0, st - t), k = smooth(clamp(1 - d / 0.8)), fly = Math.max(3.4, half * 0.3); f.x = H * 0.45 * (1 - k) - d * 9; f.y = lerp(fly, bury, k) + Math.sin(k * Math.PI) * H * 0.2; f.rot = -Math.PI / 2 - (Math.PI / 2) * k + Math.sin(t * 9) * 0.06 * clamp(d); if (f.flame) f.flame.visible = d > 0; }, thunk: [number, () => void] = [st, () => { g.play('thud', { rate: 0.6 }); g.play('boing', { rate: 0.5, delay: 0.08 }); w.shake(0.55); puff(0, 0.3, 22); }];
  if (kind === 0) { const dump = st + 1.2; return { id: 'topple', stop: st, dump, leave: 'on', cues: [roar, thunk, [st + 0.5, () => g.play('creak', { rate: 0.5 })], [dump, () => bang(H * 0.4, 0.6)]], move: t => { land(t); const u = t - st, k = clamp((u - 0.4) / 0.8); if (u > 0) { f.rot = -Math.PI + Math.sin(u * 20) * 0.17 * Math.exp(-u * 4) - (Math.PI / 2 - 0.1) * k * k * k; f.y = bury + ((f.W - 2.4) / 2 + 0.75) * S * k * k; } } }; }
  if (kind === 1) { const dump = st + 1.5, sh = [0.55, 0.85, 1.15]; return { id: 'ketchup', stop: st, dump, leave: 'up', cues: [roar, thunk, ...sh.map((q, k) => [st + q, () => { g.play('rattle', { rate: 1 + k * 0.15 }); g.play('thud', { vol: 0.7 }); w.shake(0.16); }] as [number, () => void]), [dump, () => { g.play('pop', { rate: 0.5 }); g.play('splat'); w.shake(0.35); }]], move: t => { land(t); const u = t - st; if (u > 0) { f.rot = -Math.PI + Math.sin(u * 20) * 0.12 * Math.exp(-u * 5); f.y = bury + sh.reduce((s, q) => s + (u > q && u < q + 0.28 ? Math.sin(((u - q) / 0.28) * Math.PI) * 1.5 * S : 0), 0); f.sy = 1 + (u > 1.15 && u < 1.6 ? Math.sin(((u - 1.15) / 0.45) * Math.PI) * 0.12 : 0); } } }; }
  const dump = st + 0.75, h = [st - 1.5, st - 0.95, st - 0.45, st]; return { id: 'pogo', stop: st, dump, leave: 'up', cues: [roar, ...h.map((q, k) => [q, () => { g.play('boing', { rate: 0.55 + k * 0.12 }); w.shake(0.25 + k * 0.08); puff(f.x, 0.3, 14); }] as [number, () => void]), [dump, () => { g.play('pop', { rate: 0.6 }); w.shake(0.4); }]], move: t => { const a = h[0]!, d = Math.max(0, st - t); f.x = -d * half * 0.45; let y = 0; if (t < a) y = (a - t) * H * 0.5; for (let k = 0; k < 3; k++) if (t >= h[k]! && t < h[k + 1]!) { const u = (t - h[k]!) / (h[k + 1]! - h[k]!); y = 4 * u * (1 - u) * (3 - k * 0.7) * S; } f.y = bury * 0.4 + y; f.rot = Math.PI + Math.sin(t * 7) * 0.16 * clamp(d + 0.15); f.sy = y < 0.4 ? 0.86 + y * 0.3 : 1; if (f.flame) f.flame.visible = t < dump; } };
}
const HAY = ['#eec25a', '#ffe08a', '#d9a53c'];
