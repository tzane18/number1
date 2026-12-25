import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { Pen } from '../../content/sketch';
import { clamp, lerp, smooth } from '../../shared/rng';
import { dice } from '../../shared/steady';
import { FONT, letter, paint, poster, sign, slab, TINT } from '../world/kit';
import type { Prop } from '../world/kit';
import type { World } from '../world/world';

/**
 * The giant's bathroom for Down the Plughole: mint tiles, copper pipes, a golden tap and one enormous white bath whose front is cut away.
 * The water is one disc. Its picture is painted in circles and spirals, so turning it is only a matter of pushing the picture along.
 */
/** the bath is a little less deep than it is wide */
export const SQ = 0.85;
export const WALL = -13;

// ---------------------------------------------------------------- drawn by the same hand as everybody else, with some colouring in
class Ink extends Pen {
  /** a closed shape, coloured in */
  shape(fill: number, line: number, w: number, ...p: number[]) { this.s.push({ c: line, w, p, f: fill }); return this; }
  round(fill: number, line: number, w: number, x: number, y: number, rx: number, ry: number, n = 10) { const p: number[] = []; for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2; p.push(x + Math.cos(a) * rx * 1.05, y + Math.sin(a) * ry * 1.05); } return this.shape(fill, line, w, ...p); }
}
const GREY = 10, PALE = 34, WHITE = 11, INK = 0;
/** the front of the elephant. Its trunk is a real tube, because it has work to do */
export const ELEPHANT = new Ink(5, 201)
  .shape(GREY, INK, 14, 250, 990, 210, 760, 300, 610, 500, 580, 700, 610, 790, 760, 750, 990)
  .round(PALE, INK, 14, 200, 400, 165, 190).round(22, 22, 8, 205, 410, 100, 125).round(PALE, INK, 14, 800, 400, 165, 190).round(22, 22, 8, 795, 410, 100, 125)
  .round(PALE, INK, 14, 500, 430, 225, 235)
  .shape(8, INK, 14, 262, 300, 250, 190, 330, 80, 500, 40, 670, 80, 750, 190, 738, 300, 620, 262, 500, 250, 380, 262)
  .dot(11, 46, 380, 170).dot(11, 46, 500, 110).dot(11, 46, 620, 170).dot(11, 40, 500, 205).dot(11, 34, 310, 235).dot(11, 34, 690, 235)
  .shape(WHITE, INK, 10, 385, 560, 350, 660, 395, 640, 425, 575).shape(WHITE, INK, 10, 615, 560, 650, 660, 605, 640, 575, 575)
  .round(37, INK, 10, 500, 610, 62, 34).line(INK, 12, 340, 335, 440, 320).line(INK, 12, 560, 320, 660, 335)
  .eyes([405, 410, 62], [595, 410, 62]).done();
/** and the back of it, on its way down */
export const BOTTOM = new Ink(5, 202)
  .round(PALE, INK, 14, 190, 260, 120, 140).round(PALE, INK, 14, 810, 260, 120, 140)
  .shape(8, INK, 14, 300, 300, 290, 150, 400, 50, 500, 35, 600, 50, 710, 150, 700, 300, 500, 330).dot(11, 40, 400, 150).dot(11, 40, 520, 110).dot(11, 40, 620, 190).dot(11, 40, 480, 240)
  .shape(GREY, INK, 14, 180, 640, 220, 380, 380, 280, 620, 280, 780, 380, 820, 640, 500, 700)
  .shape(3, INK, 16, 110, 620, 90, 800, 200, 950, 380, 965, 500, 900, 620, 965, 800, 950, 910, 800, 890, 620, 700, 560, 500, 545, 300, 560)
  .dot(1, 60, 230, 720).dot(1, 60, 360, 840).dot(1, 60, 380, 660).dot(1, 60, 640, 660).dot(1, 60, 770, 720).dot(1, 60, 650, 840).dot(1, 50, 210, 850).dot(1, 50, 800, 850)
  .line(INK, 14, 500, 640, 495, 760, 500, 900).line(GREY, 34, 500, 560, 560, 640, 530, 720).line(INK, 22, 530, 720, 545, 760).done();
export const FOOT = new Ink(5, 203)
  .shape(PALE, INK, 14, 290, 20, 280, 500, 215, 780, 250, 950, 500, 985, 750, 950, 785, 780, 720, 500, 710, 20)
  .line(INK, 10, 330, 420, 480, 440, 640, 415).line(INK, 10, 340, 560, 520, 585, 670, 555).line(INK, 10, 335, 250, 470, 265, 600, 250)
  .shape(22, INK, 11, 265, 950, 270, 850, 345, 830, 395, 880, 385, 965).shape(22, INK, 11, 430, 970, 430, 860, 500, 825, 570, 860, 570, 970).shape(22, INK, 11, 615, 965, 605, 880, 655, 830, 730, 850, 735, 950).done();
export const DUCKY = new Ink(5, 204)
  .shape(3, INK, 14, 120, 560, 60, 470, 190, 540, 380, 560, 520, 520, 700, 540, 880, 600, 900, 760, 780, 900, 500, 940, 260, 900, 130, 760)
  .round(3, INK, 14, 650, 340, 200, 200).shape(2, INK, 12, 800, 300, 960, 330, 985, 380, 900, 420, 800, 410)
  .shape(25, INK, 12, 260, 660, 420, 620, 590, 660, 560, 790, 420, 850, 300, 800)
  .shape(31, INK, 12, 480, 190, 470, 120, 640, 70, 800, 110, 800, 185, 640, 160).shape(WHITE, INK, 10, 490, 130, 520, 30, 660, 0, 780, 40, 790, 120, 640, 85)
  .eyes([700, 310, 66]).done();
export const FOAM = new Ink(4, 205).shape(22, 8, 12, 90, 850, 60, 690, 180, 600, 200, 430, 360, 380, 460, 230, 640, 260, 720, 400, 870, 440, 890, 610, 960, 720, 900, 860, 500, 890).round(16, 22, 6, 380, 560, 110, 95).round(16, 22, 6, 650, 620, 120, 100).round(16, 22, 6, 560, 420, 80, 70).done();
export const WIG = new Ink(4, 206).shape(16, 34, 14, 60, 820, 40, 640, 150, 560, 150, 380, 290, 330, 360, 170, 540, 140, 640, 230, 780, 240, 830, 400, 940, 500, 940, 690, 950, 820, 830, 860, 720, 760, 500, 720, 280, 760, 170, 870).line(34, 12, 260, 520, 330, 450, 400, 500, 350, 560).line(34, 12, 600, 400, 680, 350, 740, 420, 680, 480).line(34, 12, 450, 330, 510, 270, 570, 320).done();

/** Scenery has no eyes of its own, only room for them. This puts them in, and says where they look: x and y from -1 to 1. */
export function goggle(p: Prop): (x: number, y: number) => void {
  const cut = (p as unknown as { cut: { eyes: { x: number; y: number; r: number }[] } }).cut, white = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.3, emissive: '#ffffff', emissiveIntensity: 0.15 }), dark = new THREE.MeshBasicMaterial({ color: '#0d0b12' }), balls = cut.eyes.map(e => {
    const r = e.r * p.h, o = new THREE.Group(), add = (q: number, m: THREE.Material, z: number) => { const d = new THREE.Mesh(new THREE.CircleGeometry(q, 28), m); d.position.z = z; o.add(d); return d; }; add(r * 1.12, dark, 0.02); add(r, white, 0.04); const b = add(r * 0.5, dark, 0.06), l = new THREE.Mesh(new THREE.CircleGeometry(r * 0.15, 12), white); l.position.set(-r * 0.16, r * 0.18, 0.01); b.add(l); o.position.set((e.x - 0.5) * p.w, e.y * p.h, 0); p.mesh.add(o); return { b, r };
  });
  return (x, y) => { for (const q of balls) q.b.position.set(x * q.r * 0.45, y * q.r * 0.45, 0.06); };
}

// ---------------------------------------------------------------- glue many little things into one, each with its own colour
type Part = [geo: THREE.BufferGeometry, hex: string, x?: number, y?: number, z?: number, rx?: number, ry?: number, rz?: number, sx?: number, sy?: number, sz?: number];
export function tinted(parts: Part[]): THREE.BufferGeometry {
  const o = new THREE.Object3D(), c = new THREE.Color();
  return mergeGeometries(parts.map(([g, hex, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1]) => {
    const q = g.index ? g.toNonIndexed() : g; for (const k of Object.keys(q.attributes)) if (!['position', 'normal', 'uv'].includes(k)) q.deleteAttribute(k);
    o.position.set(x, y, z); o.rotation.set(rx, ry, rz); o.scale.set(sx, sy, sz); o.updateMatrix(); q.applyMatrix4(o.matrix); c.set(hex); const n = q.attributes.position!.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) { a[i * 3] = c.r; a[i * 3 + 1] = c.g; a[i * 3 + 2] = c.b; }
    q.setAttribute('color', new THREE.BufferAttribute(a, 3)); q.clearGroups(); return q;
  }))!;
}
const coats = new Map<number, THREE.MeshStandardMaterial>();
/** paint that takes its colours from the shape */
export function coat(rough = 0.7): THREE.MeshStandardMaterial { let m = coats.get(rough); if (!m) { m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: rough, map: paint('#ffffff').map, side: THREE.DoubleSide }); m.userData.keep = true; coats.set(rough, m); } return m; }
export const solid = (parts: Part[], rough = 0.7, cast = true) => { const m = new THREE.Mesh(tinted(parts), coat(rough)); m.castShadow = cast; m.receiveShadow = true; return m; };
const cyl = (r0: number, r1: number, h: number, n = 20, open = false) => new THREE.CylinderGeometry(r0, r1, h, n, 1, open), ball = (r: number, a = 14, b = 10) => new THREE.SphereGeometry(r, a, b), ring = (r: number, t: number, arc = Math.PI * 2) => new THREE.TorusGeometry(r, t, 8, 24, arc), box = (x: number, y: number, z: number) => new THREE.BoxGeometry(x, y, z);
const LAY = Math.PI / 2;

export type Vessel = 'cup' | 'slipper' | 'soap' | 'melon' | 'tin' | 'duck';
export const VESSELS: Vessel[] = ['cup', 'melon', 'slipper', 'tin', 'soap'];
/** Something silly that floats. The water line is y = 0, and whoever sits in it sits at y = 0. */
export function vessel(kind: Vessel, hex: string): THREE.Mesh {
  const P: Part[] = [], add = (...p: Part) => { P.push(p); };
  if (kind === 'cup') { add(cyl(1.1, 0.72, 1.05, 22, true), hex, 0, 0.18); add(cyl(1.0, 1.0, 0.04, 22), '#7a4526', 0, 0.42); add(ring(1.1, 0.07), '#fffaf0', 0, 0.7, 0, LAY); add(ring(0.98, 0.09), '#fffaf0', 0, 0.28, 0, LAY); add(ring(0.33, 0.11), hex, 1.25, 0.24); }
  else if (kind === 'melon') { add(new THREE.SphereGeometry(1.15, 22, 10, 0, 7, LAY, LAY), '#2f8f45', 0, 0.42, 0, 0, 0, 0, 1.1, 0.85, 1); add(ring(1.15, 0.12), '#e9f7c8', 0, 0.44, 0, LAY, 0, 0, 1.1, 1, 1); add(cyl(1.12, 1.12, 0.05, 22), '#f2505a', 0, 0.44, 0, 0, 0, 0, 1.1, 1, 1); for (let i = 0; i < 9; i++) add(ball(0.08, 6, 5), '#2b1a20', Math.cos(i * 0.7) * 0.95, 0.49, Math.sin(i * 0.7) * 0.86); for (let i = 0; i < 8; i++) { const a = (i / 8) * 6.283; add(box(0.16, 0.5, 0.06), hex, Math.cos(a) * 1.2, 0.1, Math.sin(a) * 1.1, 0, -a + LAY); } }
  else if (kind === 'slipper') { add(cyl(1, 1, 0.26, 22), '#fff0d0', 0, -0.05, 0, 0, 0, 0, 1.5, 1, 0.86); add(cyl(1.02, 1.02, 0.16, 22), hex, 0, 0.12, 0, 0, 0, 0, 1.46, 1, 0.84); add(new THREE.SphereGeometry(0.95, 18, 10, 0, 6.3, 0, LAY), hex, 0.86, 0.1, 0, 0, 0, 0, 0.8, 0.86, 0.86); add(ball(0.26), '#ffffff', 1.05, 0.96, 0.1); add(ring(0.9, 0.12), '#ffffff', 0, 0.26, 0, LAY, 0, 0, 1.4, 0.8, 1); add(box(2.3, 0.62, 0.12), hex, -0.1, 0.26, 0.72); add(box(2.3, 0.14, 0.16), '#ffffff', -0.1, 0.58, 0.73); }
  else if (kind === 'soap') { add(cyl(1.35, 1.1, 0.5, 24, true), '#fffaf0', 0, 0.08, 0, 0, 0, 0, 1.12, 1, 0.8); add(ring(1.36, 0.09), hex, 0, 0.34, 0, LAY, 0, 0, 1.12, 0.8, 1); add(cyl(1.1, 1.1, 0.42, 24), '#ff9dc4', 0, 0.16, 0, 0, 0, 0, 1.12, 1, 0.72); add(ball(0.24), '#ffffff', 1.0, 0.44, 0.45); add(ball(0.17), '#ffffff', 0.78, 0.46, 0.66); add(ball(0.2), '#ffffff', -1.05, 0.44, 0.42); for (let i = 0; i < 3; i++) add(box(0.5, 0.2, 0.06), hex, -0.8 + i * 0.8, 0.06, 1.05); }
  else if (kind === 'tin') { add(box(2.7, 0.72, 0.1), '#dfe4ea', 0, 0.16, 0.86); add(box(2.7, 0.72, 0.1), '#b9c2cc', 0, 0.16, -0.86); add(box(0.1, 0.72, 1.8), '#cfd6dd', 1.33, 0.16); add(box(0.1, 0.72, 1.8), '#cfd6dd', -1.33, 0.16); add(box(2.6, 0.05, 1.7), '#e6b34a', 0, 0.12); add(box(2.72, 0.34, 0.04), hex, 0, 0.16, 0.93); add(cyl(0.26, 0.26, 1.9, 14), '#eef1f4', -1.5, 0.62, 0, LAY); for (const x of [0.85, 1.08]) add(new THREE.ConeGeometry(0.26, 0.5, 4), '#5f7f95', x, 0.66, 0.3 - (x - 0.85) * 2, 0, 0, Math.PI); }
  else { add(ring(1.05, 0.4), '#ffc928', 0, 0.12, 0, LAY, 0, 0, 1.12, 0.92, 1.1); add(ball(0.52), '#ffc928', 1.36, 0.92, 0.1); add(new THREE.ConeGeometry(0.2, 0.42, 10), '#ff8a1f', 1.94, 0.86, 0.12, 0, 0, -LAY); add(ball(0.09, 8, 6), '#1d1a26', 1.6, 1.08, 0.5); add(new THREE.ConeGeometry(0.3, 0.7, 8), '#ffc928', -1.5, 0.5, 0, 0, 0, 0.9); add(ring(1.05, 0.13), hex, 0, 0.42, 0, LAY, 0, 0, 1.12, 0.92, 1); for (const [x, h] of [[-0.2, 0.26], [0, 0.36], [0.2, 0.26]] as const) add(new THREE.ConeGeometry(0.11, h, 4), '#fff2a8', 1.36 + x, 1.48 + h / 2 - 0.1, 0.1); }
  return solid(P, 0.55);
}

// ---------------------------------------------------------------- water
/** a picture for water that turns: one tile, going round and round and in and in */
function swirl(): THREE.CanvasTexture {
  const c = document.createElement('canvas'), S = 512; c.width = c.height = S; const g = c.getContext('2d')!; g.fillStyle = '#2bb5c3'; g.fillRect(0, 0, S, S); g.lineCap = 'round';
  dice.aside(() => {
    const streak = (off: number, w: number, col: string, from: number, len: number, bend: number) => { g.strokeStyle = col; g.lineWidth = w; for (const dx of [-S, 0, S]) for (const dy of [-S, 0, S]) { g.beginPath(); for (let i = 0; i <= 26; i++) { const t = from + (len * i) / 26; g.lineTo(dx + t * S, dy + off * S + t * S + Math.sin(t * Math.PI * 2) * bend); } g.stroke(); } };
    streak(0.06, 78, '#1f9db3', 0, 1, 14); streak(0.55, 66, '#1f9db3', 0, 1, -12); streak(0.3, 52, '#55cfd4', 0, 1, 18); streak(0.8, 40, '#55cfd4', 0, 1, -16);
    for (let i = 0; i < 26; i++) streak(Math.random(), 3 + Math.random() * 7, i % 3 ? '#d6fbf4' : '#8fe3e2', Math.random(), 0.1 + Math.random() * 0.34, 8);
    for (let i = 0; i < 9; i++) streak(Math.random(), 5, '#178196', Math.random(), 0.2 + Math.random() * 0.2, 8);
  });
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}
const RINGS = 34, SPOKES = 84;
/** What the whole room is looking at. Its shape is worked out by `at`, the same on every phone. The mesh follows once for every picture. */
export class Water {
  /** how high it stands */ Y = 0; /** how far it reaches */ R = 11.9; /** how wide the hole is */ hole = 1.9; /** how deep the funnel */ deep = 1.5; /** how far it has turned */ turn = 0; suck = 0; /** a wave that runs out from somewhere */ wave = 0; wx = 0; wz = 0; wt = 0; /** 0 to 1: gone */ gone = 0;
  readonly mesh: THREE.Mesh; private geo = new THREE.BufferGeometry(); private tex = swirl(); private t = 0;
  constructor() {
    const n = (RINGS + 1) * (SPOKES + 1), idx: number[] = []; for (const [k, s] of [['position', 3], ['normal', 3], ['uv', 2], ['color', 3]] as const) this.geo.setAttribute(k, new THREE.BufferAttribute(new Float32Array(n * s), s));
    for (let i = 0; i < RINGS; i++) for (let j = 0; j < SPOKES; j++) { const a = i * (SPOKES + 1) + j, b = a + SPOKES + 1; idx.push(a, a + 1, b, b, a + 1, b + 1); } this.geo.setIndex(idx);
    const no = this.geo.attributes.normal as THREE.BufferAttribute; for (let i = 0; i < n; i++) no.setXYZ(i, 0, 1, 0);
    this.mesh = new THREE.Mesh(this.geo, new THREE.MeshStandardMaterial({ map: this.tex, vertexColors: true, roughness: 0.42, side: THREE.DoubleSide })); this.mesh.receiveShadow = true; this.mesh.frustumCulled = false; this.draw(0);
  }
  /** how high the water is at this distance from the hole */
  at(r: number) { return this.Y - this.deep * Math.pow(this.hole / Math.max(r, this.hole * 0.55), 1.9); }
  draw(dt: number) {
    this.t += dt; const p = this.geo.attributes.position as THREE.BufferAttribute, uv = this.geo.attributes.uv as THREE.BufferAttribute, co = this.geo.attributes.color as THREE.BufferAttribute, r0 = this.hole * 0.03, K = 5 / (Math.PI * 2);
    for (let i = 0; i <= RINGS; i++) {
      const r = r0 * Math.pow(this.R / r0, i / RINGS), h = this.at(Math.max(r, this.hole)), d = clamp((r - this.hole * 0.92) / (this.hole * 0.75)), y0 = r < this.hole ? h - (1 - (r / this.hole) ** 2) * 1.7 : h, lit = d * d * (0.8 + 0.2 * clamp((r - this.hole) / 5)), v = Math.log(r) * K;
      for (let j = 0; j <= SPOKES; j++) { const q = i * (SPOKES + 1) + j, a = (j / SPOKES) * Math.PI * 2, x = Math.cos(a) * r, z = Math.sin(a) * r * SQ; let y = y0 + Math.sin(a * 5 + this.t * 2.2 + r) * 0.05 * d; if (this.wave) { const e = Math.hypot(x - this.wx, z - this.wz) - this.wt; y += this.wave * Math.exp(-e * e * 0.35) * d; } p.setXYZ(q, x, y, z); uv.setXY(q, (j / SPOKES) * 5, v); co.setXYZ(q, lit * 1.05, lit, lerp(0.02, 1, lit)); }
    }
    this.tex.offset.x = -this.turn * K; this.tex.offset.y = this.suck; p.needsUpdate = uv.needsUpdate = co.needsUpdate = true;
  }
}

// ---------------------------------------------------------------- the bath
function bath(): THREE.Mesh {
  const N = 84, prof = (a: number): [number, number][] => { const H = lerp(0.3, 3, smooth((-Math.sin(a) + 0.45) / 1.1)); return [[3, -9], [3.05, -5.2], [3.6, -4.1], [6.4, -2.75], [9.4, -1.5], [11.7, -0.2], [12.4, 0.2], [12.55, H], [12.75, H + 0.28], [13.15, H + 0.34], [13.45, H + 0.1], [13.4, H - 0.25], [13.1, -1.5], [12, -4], [9.6, -5.6]]; };
  const M = prof(0).length, g = new THREE.BufferGeometry(), pos = new Float32Array(M * (N + 1) * 3), uv = new Float32Array(M * (N + 1) * 2), idx: number[] = [];
  for (let j = 0; j <= N; j++) { const a = (j / N) * Math.PI * 2; prof(a).forEach(([r, y], i) => { const q = (j * M + i) * 3; pos[q] = Math.cos(a) * r; pos[q + 1] = y; pos[q + 2] = Math.sin(a) * r * SQ; uv[(j * M + i) * 2] = j * 0.6; uv[(j * M + i) * 2 + 1] = i; }); if (j < N) for (let i = 0; i < M - 1; i++) { const p = j * M + i; idx.push(p, p + 1, p + M, p + M, p + 1, p + M + 1); } }
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
  const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color: '#fffdf6', roughness: 0.38, side: THREE.DoubleSide, map: paint('#ffffff').map })); (m.material as THREE.Material).userData.keep = true; m.castShadow = m.receiveShadow = true; return m;
}
// ---------------------------------------------------------------- pipes
const P3 = (x: number, y: number) => new THREE.Vector3(x, y, WALL + 0.85);
const BENDS: [number, number][] = [[-10.6, 0.5], [-10.6, 7.5], [-6.6, 7.5], [-6.6, 4.4], [-3, 4.4], [-3, 7.5], [5, 7.5], [5, 4.4], [8.2, 4.4], [8.2, 7.7], [11.6, 7.7], [11.6, 6.6]];
function route(): THREE.CurvePath<THREE.Vector3> {
  const c = new THREE.CurvePath<THREE.Vector3>(), k = 0.95; let at = P3(...BENDS[0]!);
  for (let i = 1; i < BENDS.length; i++) { const b = P3(...BENDS[i]!), n = BENDS[i + 1]; if (!n) { c.add(new THREE.LineCurve3(at, b)); break; } const a = b.clone().add(at.clone().sub(b).setLength(k)), e = b.clone().add(P3(...n).sub(b).setLength(k)); c.add(new THREE.LineCurve3(at, a)); c.add(new THREE.QuadraticBezierCurve3(a, b, e)); at = e; }
  return c;
}
/** where the water comes out */
export const MOUTH = { x: 9.6, y: 4.9, z: -6.2 };
const COPPER = '#d07a3e', DARKC = '#9c5227', GOLD = '#f2bd33';

/** A label nobody has checked. */
const LABELS: [string, string, string, string][] = [['NO TEARS', 'some tears', '#f06a9b', '#fffaf0'], ['BUBBLES', 'may contain duck', '#5a4be0', '#ffe9a0'], ['SHAMPOO', 'for one very big head', '#ff9a2e', '#fffaf0'], ['MUD', 'extra gentle', '#6fbf6a', '#24305e']];
function bottle(i: number, h: number): THREE.Group {
  const [a, b, c, d] = LABELS[i]!, g = new THREE.Group(), r = h * 0.19;
  g.add(solid([[cyl(r, r, h * 0.72, 26), c, 0, h * 0.36], [cyl(r * 0.45, r, h * 0.1, 26), c, 0, h * 0.77], [cyl(r * 0.46, r * 0.46, h * 0.16, 18), i % 2 ? '#fffaf0' : '#e5342b', 0, h * 0.89], [ring(r, r * 0.05), d, 0, h * 0.06, 0, LAY], [ring(r, r * 0.05), d, 0, h * 0.68, 0, LAY]], 0.45));
  const l = poster(r * 1.7, h * 0.34, (q, W, H) => { q.fillStyle = d; q.fillRect(0, 0, W, H); q.strokeStyle = c; q.lineWidth = W * 0.03; q.strokeRect(W * 0.05, W * 0.05, W * 0.9, H - W * 0.1); const ink = d === '#24305e' ? '#fffaf0' : TINT.ink; letter(q, a, W / 2, H * 0.42, W * 0.8, H * 0.3, { font: FONT.show, colour: ink }); letter(q, b, W / 2, H * 0.72, W * 0.8, H * 0.12, { colour: ink }); }, { px: 90, depth: 0.1 }); l.position.set(0, h * 0.2, r * 0.92); g.add(l); return g;
}

/** Everything that stands about, and handles for whatever has to move. */
export function room(w: World) {
  w.light('day', { sky: '#d9f3e8', spread: 21 }); w.sun.color.set('#ffffff'); w.sun.intensity = 2.7;
  // tiles, with a few that somebody painted
  const tile = document.createElement('canvas'); tile.width = tile.height = 1024; { const g = tile.getContext('2d')!, n = 8, s = 1024 / n; g.fillStyle = '#eefaf3'; g.fillRect(0, 0, 1024, 1024); const C = ['#9fdcc2', '#a8e2ca', '#97d6bb', '#a2dec5']; for (let i = 0; i < n * n; i++) { const x = (i % n) * s, y = Math.floor(i / n) * s; g.fillStyle = C[(i * 7 + Math.floor(i / n) * 3) % 4]!; g.beginPath(); g.roundRect(x + 5, y + 5, s - 10, s - 10, 9); g.fill(); g.fillStyle = 'rgba(255,255,255,.42)'; g.beginPath(); g.roundRect(x + 14, y + 13, s * 0.5, 9, 5); g.fill(); if (i === 10 || i === 37 || i === 55) { g.strokeStyle = '#2f8f7a'; g.fillStyle = i === 37 ? '#ff9a5a' : '#fff3b8'; g.lineWidth = 5; g.beginPath(); g.ellipse(x + s * 0.46, y + s * 0.55, s * 0.22, s * 0.14, 0, 0, 7); g.moveTo(x + s * 0.66, y + s * 0.55); g.lineTo(x + s * 0.82, y + s * 0.42); g.lineTo(x + s * 0.82, y + s * 0.68); g.closePath(); g.fill(); g.stroke(); g.fillStyle = '#1d1a26'; g.beginPath(); g.arc(x + s * 0.36, y + s * 0.52, 5, 0, 7); g.fill(); } } }
  const tt = new THREE.CanvasTexture(tile); tt.wrapS = tt.wrapT = THREE.RepeatWrapping; tt.colorSpace = THREE.SRGBColorSpace; tt.repeat.set(5, 2.5); tt.anisotropy = 8;
  const wall = new THREE.Mesh(new THREE.PlaneGeometry(72, 36), new THREE.MeshStandardMaterial({ map: tt, roughness: 0.6 })); wall.receiveShadow = true; w.add(wall, 0, 10, WALL);
  const band = solid([[box(72, 0.9, 0.3), '#ffffff', 0, 12.3], [box(72, 0.35, 0.36), '#ff8fb0', 0, 12.3], [box(72, 1.2, 0.5), '#ffffff', 0, -5.6]], 0.6, false); w.add(band, 0, 0, WALL + 0.2);
  const fl = document.createElement('canvas'); fl.width = fl.height = 256; { const g = fl.getContext('2d')!; g.fillStyle = '#fff6e4'; g.fillRect(0, 0, 256, 256); g.fillStyle = '#f59ab0'; g.fillRect(0, 0, 128, 128); g.fillRect(128, 128, 128, 128); } const ft = new THREE.CanvasTexture(fl); ft.wrapS = ft.wrapT = THREE.RepeatWrapping; ft.colorSpace = THREE.SRGBColorSpace; ft.repeat.set(9, 6); ft.anisotropy = 8;
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(90, 60), new THREE.MeshStandardMaterial({ map: ft, roughness: 0.8 })); floor.rotation.x = -LAY; floor.receiveShadow = true; w.add(floor, 0, -6.2, 14);
  // light that falls in from a round window
  { const win = new THREE.Group(); win.add(solid([[ring(3, 0.42), '#ffffff'], [box(6, 0.28, 0.2), '#ffffff'], [box(0.28, 6, 0.2), '#ffffff']], 0.6)); const pane = new THREE.Mesh(new THREE.CircleGeometry(3, 32), new THREE.MeshBasicMaterial({ color: '#fffbe0' })); pane.position.z = -0.1; win.add(pane); w.add(win, -18.6, 8, WALL + 0.35); }
  w.add(bath(), 0, 0, 0);
  w.add(solid([-1, 1].flatMap((s): Part[] => [[ball(1.2), GOLD, s * 8.4, -5.4, 5.2, 0, 0, 0, 1, 0.8, 1], [cyl(0.5, 0.8, 1.4), GOLD, s * 8, -4.7, 5]]), 0.35), 0, 0, 0);
  // the overflow, where everybody ends up
  const cage = new THREE.Group(); { const W = 9.6, dark = new THREE.Mesh(new THREE.PlaneGeometry(W, 2.25), new THREE.MeshStandardMaterial({ color: '#1c3a44', roughness: 1 })); dark.position.set(0, 1.5, 0); cage.add(dark); const p: Part[] = [[box(W + 0.7, 0.34, 0.4), COPPER, 0, 2.7, 0.5], [box(W + 0.7, 0.34, 0.4), COPPER, 0, 0.36, 0.5], [box(0.36, 2.6, 0.4), COPPER, -W / 2 - 0.2, 1.5, 0.5], [box(0.36, 2.6, 0.4), COPPER, W / 2 + 0.2, 1.5, 0.5]]; for (let i = 1; i < 11; i++) p.push([cyl(0.07, 0.07, 2.3, 8), COPPER, -W / 2 + (i * W) / 11, 1.5, 0.5]); cage.add(solid(p, 0.4)); } w.add(cage, 1.6, 0.1, -10.15);
  // pipes: the trip goes along the fat one
  const way = route(), len = way.getLength(), pipes = new THREE.Group(), tube = (a: number, b: number) => { const n = Math.max(2, Math.round((b - a) * 130)), c = new THREE.CatmullRomCurve3(Array.from({ length: n + 1 }, (_, i) => way.getPointAt(clamp(a + ((b - a) * i) / n)))); return new THREE.TubeGeometry(c, n * 2, 0.5, 12); };
  /** the piece made of glass, as shares of the way */ const glass: [number, number] = [0, 0]; for (let i = 0; i <= 400; i++) { const p = way.getPointAt(i / 400); if (p.y > 7.45 && p.x > -1.9 && p.x < 3.9 && !glass[0]) glass[0] = i / 400; if (p.y > 7.45 && p.x < 3.9 && p.x > -1.9) glass[1] = i / 400; }
  { const p: Part[] = [[tube(0, glass[0]), COPPER], [tube(glass[1], 1), COPPER]]; for (const [x, y] of BENDS.slice(1, -1)) for (const [dx, dy] of [[1.05, 0], [-1.05, 0], [0, 1.05], [0, -1.05]] as const) { const q = P3(x + dx, y + dy); let near = 9; for (let i = 0; i <= 300; i++) near = Math.min(near, way.getPointAt(i / 300).distanceTo(q)); if (near < 0.2) p.push([cyl(0.62, 0.62, 0.3, 16), DARKC, q.x, q.y, q.z, 0, 0, dx ? LAY : 0]); }
    for (const k of glass) { const q = way.getPointAt(k); p.push([cyl(0.86, 0.86, 0.34, 18), GOLD, q.x, q.y, q.z, 0, 0, LAY]); }
    for (const [x, y] of [[-10.6, 5], [-6.6, 6], [5, 6], [8.2, 6.1]] as const) p.push([box(1.7, 0.24, 0.5), '#fffaf0', x, y, WALL + 0.5], [ball(0.1, 8, 6), DARKC, x - 0.7, y, WALL + 0.8], [ball(0.1, 8, 6), DARKC, x + 0.7, y, WALL + 0.8]);
    // thinner ones that only look busy
    const thin = (hex: string, r: number, ...q: [number, number][]) => p.push([new THREE.TubeGeometry(new THREE.CatmullRomCurve3(q.map(([x, y]) => new THREE.Vector3(x, y, WALL + 0.35)), false, 'catmullrom', 0.08), 60, r, 8), hex]);
    thin('#e6a271', 0.18, [-24, 10.4], [-13, 10.4], [-12.6, 3], [-8.2, 2.6], [-8.2, 10.2], [-4.6, 10.4], [-1, 10.4]); thin('#e6a271', 0.18, [-1, 10.4], [6.6, 10.4], [6.8, 3.4], [9.8, 3.2], [9.8, 10.4], [24, 10.4]); thin(DARKC, 0.13, [-24, 9.7], [-14.4, 9.6], [-14.4, 1]); thin(DARKC, 0.13, [24, 9.7], [14.4, 9.6], [14.4, 1]);
    pipes.add(solid(p, 0.32)); }
  { const g = tube(glass[0], glass[1]); g.scale(1, 1, 1); const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color: '#dffaff', roughness: 0.05, transparent: true, opacity: 0.34, side: THREE.DoubleSide, depthWrite: false })); m.scale.set(1, 1.42, 1.3); m.position.set(0, -7.5 * 0.42, -(WALL + 0.85) * 0.3); m.renderOrder = 5; pipes.add(m); }
  w.set.add(pipes);
  // how hard it pulls, for everybody to see
  const gauge = new THREE.Group(), face = poster(3.3, 3.3, (q, W, H) => { q.fillStyle = TINT.paper; q.fillRect(0, 0, W, H); const R = W * 0.4; for (const [a, b, c] of [[0.78, 1.2, '#4fbf6a'], [1.2, 1.7, '#ffc928'], [1.7, 2.22, '#e5342b']] as const) { q.strokeStyle = c; q.lineWidth = W * 0.11; q.beginPath(); q.arc(W / 2, H / 2, R, a * Math.PI, b * Math.PI); q.stroke(); } letter(q, 'GULP', W / 2, H * 0.73, W * 0.5, H * 0.14, { font: FONT.show, weight: 400 }); }, { px: 90, depth: 0.05 });
  { const mats = face.material as THREE.Material[], m = new THREE.Mesh(new THREE.CircleGeometry(1.55, 40), mats[4]!); face.geometry.dispose(); m.receiveShadow = true; gauge.add(solid([[ring(1.6, 0.24), GOLD], [cyl(1.6, 1.6, 0.3, 32), DARKC, 0, 0, -0.2, LAY]], 0.35)); gauge.add(m); }
  const needle = solid([[box(0.16, 1.35, 0.08), '#1d1a26', 0, 0.5, 0.14], [cyl(0.2, 0.2, 0.14, 16), GOLD, 0, 0, 0.16, LAY]], 0.6, false); gauge.add(needle); gauge.scale.setScalar(0.82); w.add(gauge, 1, 5.1, WALL + 0.8);
  // the tap, as big as a bus
  const tap = new THREE.Group(); { const c = new THREE.CatmullRomCurve3([[11.6, 6.6, WALL + 0.85], [11.5, 6.9, -10.4], [11, 7.3, -8.6], [10, 6.8, -6.7], [MOUTH.x, MOUTH.y + 0.5, MOUTH.z]].map(([x, y, z]) => new THREE.Vector3(x, y, z))); tap.add(solid([[new THREE.TubeGeometry(c, 40, 0.95, 16), GOLD], [cyl(1.15, 1.25, 0.6, 22), '#d99a1c', MOUTH.x, MOUTH.y + 0.25, MOUTH.z], [cyl(0.95, 0.95, 0.1, 22), '#3a2a18', MOUTH.x, MOUTH.y - 0.05, MOUTH.z], [cyl(1.5, 1.5, 0.5, 24), '#d99a1c', 11.6, 6.6, WALL + 0.5, LAY]], 0.28)); }
  const wheel = solid([[box(3.2, 0.5, 0.5), GOLD], [box(0.5, 3.2, 0.5), GOLD], ...[0, 1, 2, 3].map((i): Part => [ball(0.42), GOLD, Math.cos(i * LAY) * 1.6, Math.sin(i * LAY) * 1.6, 0]), [cyl(0.62, 0.62, 0.6, 20), '#fffaf0', 0, 0, 0.1, LAY], [cyl(0.4, 0.4, 0.66, 20), '#e5342b', 0, 0, 0.1, LAY]], 0.3); wheel.position.set(11.4, 8.7, -10.2); wheel.scale.setScalar(0.85); tap.add(wheel); w.set.add(tap);
  // things that belong to the giant
  w.add(bottle(0, 11), -18.8, -6.2, -7); w.add(bottle(1, 13.5), -22.6, -6.2, -9.5); w.add(bottle(2, 12), 18.4, -6.2, -8); w.add(bottle(3, 9), 22.4, -6.2, -6);
  w.add(solid([[cyl(1.7, 1.4, 4, 24), '#58b9f0', 0, 2], [ring(1.7, 0.12), '#ffffff', 0, 4, 0, LAY], [box(0.7, 11, 0.4), '#e5342b', 0.5, 6, 0, 0, 0, -0.18], [box(1.1, 2.3, 0.5), '#ffffff', 1.45, 10.6, 0.2, 0, 0, -0.18]], 0.5), 15.6, -6.2, -3.4);
  // the plug on its chain
  const plug = new THREE.Group(); plug.add(solid([[cyl(2.1, 1.8, 0.6, 28), '#3b3448', 0, 0.1], [cyl(1.5, 1.5, 0.12, 28), '#5d5468', 0, 0.45], [ring(0.45, 0.13), GOLD, 0, 0.85]], 0.5)); { const n = 34, m = new THREE.InstancedMesh(ring(0.24, 0.085), paint(GOLD, 0.35), n), o = new THREE.Object3D(); for (let i = 0; i < n; i++) { o.position.set(0, 1.3 + i * 0.4, 0); o.rotation.set(0, i % 2 ? LAY : 0, 0); o.scale.set(0.8, 1.15, 1); o.updateMatrix(); m.setMatrixAt(i, o.matrix); } m.castShadow = true; m.frustumCulled = false; plug.add(m); } w.add(plug, 0, 0, 0);
  // foam along the edge
  const water = new Water(); w.set.add(water.mesh); w.paint(dt => water.draw(dt));
  const f0 = w.prop(FOAM, 1.7, 0, -99, 0, { res: 192 }), foams = 46, foam = new THREE.InstancedMesh(f0.mesh.geometry, f0.mesh.material as THREE.Material, foams), fo = new THREE.Object3D(); foam.frustumCulled = false; foam.receiveShadow = true; w.set.add(foam); let ft0 = 0;
  w.paint(dt => { ft0 += dt; for (let i = 0; i < foams; i++) { const a = Math.PI * (0.93 + (1.14 * i) / (foams - 1)) + Math.sin(ft0 * 0.3 + i) * 0.02, r = water.R * (0.985 - 0.045 * ((i * 7) % 3)), k = (0.62 + ((i * 13) % 7) * 0.085) * (1 - water.gone); fo.position.set(Math.cos(a) * r, water.Y - 0.42 + Math.sin(ft0 * 1.7 + i * 2.1) * 0.08, Math.sin(a) * r * SQ + ((i * 5) % 4) * 0.12); fo.rotation.y = i % 2 ? 0 : Math.PI; fo.scale.set(k, k, 1); fo.updateMatrix(); foam.setMatrixAt(i, fo.matrix); } foam.instanceMatrix.needsUpdate = true; });
  const last = new THREE.Group(); { const s = sign('LAST WATER', 9.4, 2.5, { bg: '#e5342b', colour: '#fffaf0', font: FONT.show, sub: 'the tap is shut' }); last.add(s); for (const x of [-3.8, 3.8]) { const c = slab(0.1, 14, 0.06, GOLD, { raw: true }); c.position.set(x, 2.4, 0); last.add(c); } } last.visible = false; w.add(last, 0, 14, -9);
  return { water, way, len, glass, pipes, gauge, needle, wheel, plug, cage, last };
}
export type Room = ReturnType<typeof room>;

// ---------------------------------------------------------------- the trunk
/** A soft tube along four points that can be moved about. */
export class Trunk {
  readonly mesh: THREE.Mesh; private geo: THREE.BufferGeometry; readonly p = [0, 1, 2, 3].map(() => new THREE.Vector3()); private c = new THREE.CubicBezierCurve3(this.p[0], this.p[1], this.p[2], this.p[3]);
  constructor(private r0 = 1.05, private r1 = 0.42) { this.geo = new THREE.CylinderGeometry(1, 1, 1, 12, 26, false); const m = new THREE.MeshStandardMaterial({ map: trunkSkin(), roughness: 0.9 }); this.mesh = new THREE.Mesh(this.geo, m); this.mesh.castShadow = true; this.mesh.frustumCulled = false; }
  private a = new THREE.Vector3(); private b = new THREE.Vector3(); private n = new THREE.Vector3(); private s = new THREE.Vector3();
  draw() {
    const pos = this.geo.attributes.position as THREE.BufferAttribute, nor = this.geo.attributes.normal as THREE.BufferAttribute;
    for (let i = 0; i <= 26; i++) { const t = i / 26; this.c.getPoint(t, this.a); this.c.getTangent(t, this.b); this.n.set(0, 0, 1).cross(this.b).normalize(); this.s.copy(this.b).cross(this.n); const r = lerp(this.r0, this.r1, t ** 0.7) * (1 + Math.sin(t * 60) * 0.025) * (t > 0.96 ? 1.12 : 1); for (let j = 0; j <= 12; j++) { const a = (j / 12) * Math.PI * 2, q = i * 13 + j, x = Math.cos(a), y = Math.sin(a), nx = this.n.x * x + this.s.x * y, ny = this.n.y * x + this.s.y * y, nz = this.n.z * x + this.s.z * y; pos.setXYZ(q, this.a.x + nx * r, this.a.y + ny * r, this.a.z + nz * r); nor.setXYZ(q, nx, ny, nz); } }
    for (let q = 27 * 13; q < pos.count; q++) pos.setXYZ(q, this.a.x, this.a.y, this.a.z);
    pos.needsUpdate = nor.needsUpdate = true;
  }
}
function trunkSkin() { const c = document.createElement('canvas'); c.width = 64; c.height = 512; const g = c.getContext('2d')!; g.fillStyle = '#dfe4ea'; g.fillRect(0, 0, 64, 512); g.strokeStyle = '#8b95a3'; g.lineWidth = 5; for (let i = 0; i < 18; i++) { g.beginPath(); g.moveTo(0, 14 + i * 28); g.quadraticCurveTo(32, 24 + i * 28, 64, 14 + i * 28); g.stroke(); } const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; }

/** Ten white fingertips that hold on to an edge, one after the other lets go. */
export class Grip {
  readonly mesh = new THREE.InstancedMesh(new THREE.CapsuleGeometry(0.1, 0.24, 4, 8), new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.6 }), 8); private o = new THREE.Object3D();
  constructor() { this.mesh.frustumCulled = false; this.mesh.visible = false; this.mesh.castShadow = true; }
  /** `left` of the eight are still holding. The two hands are at a and b */
  set(ax: number, ay: number, az: number, bx: number, by: number, bz: number, s: number, left: number, t: number) { this.mesh.visible = true; const o = this.o; for (let i = 0; i < 8; i++) { const h = i % 2, f = (i >> 1) - 1.5, on = i < left, k = on ? 1 : 0; o.position.set((h ? bx : ax) + f * 0.17 * s, (h ? by : ay) + 0.12 * s + (on && i === left - 1 ? Math.abs(Math.sin(t * 26)) * 0.07 : 0), (h ? bz : az) + 0.1 * s); o.rotation.set(-0.5, 0, f * -0.12); o.scale.setScalar(k * s * 1.05); o.updateMatrix(); this.mesh.setMatrixAt(i, o.matrix); } this.mesh.instanceMatrix.needsUpdate = true; }
}

/** Soap bubbles, for the end: they rise, they wobble, and there are far too many. */
export class Bubbles {
  readonly mesh: THREE.InstancedMesh; private t = 0; on = 0; x = 0; y = 0; z = 0; private o = new THREE.Object3D();
  constructor(private n = 150) {
    const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d')!; g.fillStyle = 'rgba(214,246,255,.3)'; g.beginPath(); g.arc(64, 64, 56, 0, 7); g.fill(); g.lineWidth = 7; const q = g.createLinearGradient(10, 10, 118, 118); q.addColorStop(0, '#ff9ed0'); q.addColorStop(0.35, '#fff3a8'); q.addColorStop(0.65, '#8fe9e2'); q.addColorStop(1, '#a99bff'); g.strokeStyle = q; g.beginPath(); g.arc(64, 64, 56, 0, 7); g.stroke(); g.strokeStyle = '#ffffff'; g.lineWidth = 9; g.lineCap = 'round'; g.beginPath(); g.arc(64, 64, 40, 3.5, 4.4); g.stroke();
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; this.mesh = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false }), n); this.mesh.frustumCulled = false; this.mesh.visible = false; this.mesh.renderOrder = 20;
  }
  draw(dt: number) { if (!this.on) return; this.mesh.visible = true; this.t += dt; const o = this.o; for (let i = 0; i < this.n; i++) { const h = (i * 0.6180339) % 1, k = (i * 0.7548777) % 1, d = (i * 0.5698403) % 1, a = this.t * (0.1 + h * 0.09) + k, f = a - Math.floor(a), born = clamp((this.t - d * 1.4) * 1.5); o.position.set(this.x + (k - 0.5) * 16 + Math.sin(this.t * 1.3 + i) * 0.35, this.y + 8.5 - f * 11, this.z + (d - 0.62) * 8); o.scale.setScalar((0.25 + h * h * 0.95) * born * Math.min(1, f * 8, (1 - f) * 8) * (1 + Math.sin(this.t * 5 + i) * 0.04)); o.updateMatrix(); this.mesh.setMatrixAt(i, o.matrix); } this.mesh.instanceMatrix.needsUpdate = true; }
}
/** a lump that travels through a pipe */
export function lump(): THREE.Mesh { return solid([[ball(0.98, 18, 14), '#e08a4a'], [ring(0.8, 0.09), DARKC, -0.42, 0, 0, 0, LAY], [ring(0.8, 0.09), DARKC, 0.42, 0, 0, 0, LAY]], 0.3); }
export function rubberRing(r = 1.15): THREE.Mesh { return solid([[ring(r, 0.42), '#ff5f8f', 0, 0, 0, LAY], ...[0, 1, 2, 3, 4, 5].map((i): Part => [ball(0.3, 10, 8), '#ffffff', Math.cos(i * 1.047) * r, 0.22, Math.sin(i * 1.047) * r, 0, 0, 0, 1, 0.7, 1])], 0.4); }
/** the second plughole of the edition with two */
export function second(): THREE.Group { const g = new THREE.Group(), d = new THREE.Mesh(new THREE.CircleGeometry(1.15, 30), new THREE.MeshBasicMaterial({ color: '#06141c' })); d.rotation.x = -LAY; d.position.y = 0.1; g.add(d); const m = solid([[ring(1.25, 0.16), '#ffffff', 0, 0.1, 0, LAY], [ring(1.7, 0.07), '#d6fbf4', 0, 0.07, 0, LAY], [ring(2.1, 0.05), '#8fe3e2', 0, 0.05, 0, LAY]], 0.6, false); g.add(m); g.scale.z = SQ; return g; }
export type { Prop };
