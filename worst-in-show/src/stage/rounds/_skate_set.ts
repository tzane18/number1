import * as THREE from 'three';
import { DOT, REGINALD } from '../../content/cast';
import { Pen } from '../../content/sketch';
import { wob } from '../../shared/doodle';
import { clamp } from '../../shared/rng';
import type { Game } from '../game';
import { corrugated, cutShape, FONT, hill, letter, paint, poster, slab } from '../world/kit';
import type { Puppet } from '../world/puppet';
import type { Shot } from '../world/world';
import { box, even } from './_skate_match';

/** The mountain lake: ice in blue and pink, snowdrifts all round, lanterns on the mountain, and a judge in a fur coat on stilts. */
export interface Plan { n: number; cols: number; rows: number; P: number; /** size of the creatures */ sc: number; /** half axes of the lake */ A: number; B: number; k: number }
export function plan(n: number): Plan {
  const [cols, rows] = n <= 4 ? [Math.max(2, n), 1] : n <= 6 ? [3, 2] : n <= 8 ? [4, 2] : n <= 10 ? [5, 2] : n <= 12 ? [4, 3] : n <= 15 ? [5, 3] : n <= 18 ? [6, 3] : n <= 24 ? [6, 4] : n <= 28 ? [7, 4] : n <= 32 ? [8, 4] : [Math.ceil(n / 5), 5];
  const P = Math.min(8, 31 / cols, 17.5 / rows), A = Math.max(13, (cols * P) / 2 + 1.3), B = Math.max(7.4, (rows * P) / 2 + 1.7);
  return { n, cols, rows, P, sc: Math.min(1.85, P * 0.235), A, B, k: A / 14 };
}
/** where everybody lives */
export function patch(L: Plan, i: number): { x: number; z: number } { const r = Math.floor(i / L.cols), last = r === Math.ceil(L.n / L.cols) - 1, m = last ? L.n - r * L.cols : L.cols; return { x: ((i % L.cols) - (m - 1) / 2) * L.P, z: (r - (Math.ceil(L.n / L.cols) - 1) / 2) * L.P }; }
/** how square the lake is: enough for the drawings in the corners not to end up under the snow */
const SQ = 5;
/** below 1 on the lake, 1 where the snow begins */
export const shore = (L: Plan, x: number, z: number) => ((Math.abs(x) / L.A) ** SQ + (Math.abs(z) / L.B) ** SQ) ** (1 / SQ);

/** From this high up, how far back and at what must the camera look to have all of these in the picture? */
export function frame(pts: [number, number, number][], deg: number, fov = 30, o: { side?: number; top?: number; foot?: number; /** where to leave the room that is over: 0 below, 1 above */ sky?: number } = {}): Shot {
  const e = (deg * Math.PI) / 180, S = Math.sin(e), C = Math.cos(e), ty = Math.tan((fov * Math.PI) / 360), tx = ty * (16 / 9) * (o.side ?? 0.94), up = ty * (o.top ?? 0.9), dn = ty * (o.foot ?? 0.86);
  let x0 = Infinity, x1 = -Infinity; for (const p of pts) { x0 = Math.min(x0, p[0]); x1 = Math.max(x1, p[0]); } const mx = (x0 + x1) / 2;
  for (let d = 8; d < 170; d += 0.5) { let lo = -Infinity, hi = Infinity, ok = true; for (const [x, y, z] of pts) { const far = d - y * S - z * C, v = y * C - z * S; if (far < 1 || Math.abs(x - mx) > tx * far) { ok = false; break; } lo = Math.max(lo, v - up * far); hi = Math.min(hi, v + dn * far); } if (!ok || lo > hi) continue; const s = lo + (hi - lo) * (o.sky ?? 0.5); return { x: mx, y: s * C + S * d, z: -s * S + C * d, lx: mx, ly: s * C, lz: -s * S, fov }; }
  return { x: 0, y: 60, z: 60, lx: 0, ly: 0, lz: 0, fov };
}

const PINE = new Pen(9, 51).line(9, 66, 500, 960, 500, 800).scrub(26, 74, 300, 700, 700, 800, 3).scrub(26, 74, 340, 490, 660, 600, 3).scrub(26, 74, 410, 270, 590, 400, 3).line(0, 20, 500, 110, 640, 380, 570, 380, 730, 580, 640, 580, 820, 830, 180, 830, 360, 580, 270, 580, 430, 380, 360, 380, 500, 110).line(11, 46, 200, 806, 330, 770, 420, 806).line(11, 44, 300, 560, 400, 540, 470, 566).line(11, 42, 390, 360, 450, 330, 500, 352).line(11, 40, 600, 800, 700, 770, 800, 806).line(11, 40, 470, 170, 500, 120, 530, 170).done();
const SNOWMAN = new Pen(8, 52).oval(11, 90, 500, 720, 150, 130).scrub(11, 90, 420, 640, 590, 800, 4).oval(11, 80, 500, 430, 90, 80).scrub(11, 80, 460, 390, 540, 470, 2).oval(0, 20, 500, 720, 220, 200).oval(0, 20, 500, 430, 140, 130).scrub(0, 56, 430, 200, 570, 300, 3).line(0, 32, 360, 318, 640, 318).line(2, 34, 500, 440, 640, 470).line(1, 46, 390, 545, 500, 575, 610, 545).line(1, 40, 590, 560, 640, 690).line(9, 20, 290, 660, 130, 520).line(9, 20, 710, 660, 880, 540).dot(0, 34, 500, 660).dot(0, 34, 500, 760).eyes([455, 395, 34], [550, 395, 34]).done();
const PENGUIN = new Pen(7, 53).scrub(14, 90, 350, 300, 650, 820, 7).scrub(11, 90, 420, 470, 580, 800, 5).oval(0, 20, 500, 560, 220, 330).line(0, 40, 290, 480, 190, 690).line(0, 40, 710, 480, 810, 690).line(2, 50, 455, 400, 545, 400, 500, 460, 455, 400).line(2, 44, 400, 900, 470, 890).line(2, 44, 540, 890, 610, 900).eyes([420, 330, 52], [580, 330, 52]).done();
const loop = (q: Pen, f: number) => { q.s[q.s.length - 1]!.f = f; return q; };
/** a proper swan, cut out of white paper: gold crown, orange beak, pink in the feathers, so that it stands out from the snow */
export const SWAN = (() => {
  const q = new Pen(5, 54); loop(q.line(0, 26, 962, 420, 880, 500, 740, 545, 560, 545, 420, 500, 380, 400, 410, 310, 408, 225, 350, 165, 280, 168, 236, 225, 240, 292, 290, 322, 284, 400, 232, 500, 206, 620, 246, 750, 390, 846, 600, 872, 800, 818, 920, 690, 962, 420), 11);
  q.line(8, 40, 330, 770, 480, 822, 640, 830, 790, 780).line(12, 30, 300, 600, 290, 680); loop(q.line(0, 20, 470, 610, 600, 580, 760, 590, 900, 520, 880, 650, 780, 740, 640, 770, 520, 720, 470, 610), 11); q.line(8, 26, 560, 680, 660, 710, 780, 660).line(0, 13, 580, 645, 680, 665, 800, 610).line(0, 13, 620, 715, 720, 715, 810, 670);
  loop(q.line(0, 16, 244, 226, 120, 282, 244, 296, 244, 226), 2); q.line(0, 24, 252, 222, 262, 292); loop(q.line(0, 14, 262, 158, 246, 60, 298, 104, 328, 36, 354, 104, 412, 66, 388, 168, 262, 158), 13); return q.eyes([322, 232, 46]).done();
})();
/** the chief judge, dressed for the weather */
const FURRY = { s: [...REGINALD.s, ...new Pen(24, 55).scrub(20, 92, 290, 820, 730, 930, 4).scrub(9, 66, 250, 770, 760, 800, 2).scrub(18, 44, 240, 740, 770, 775, 3).done().s], e: REGINALD.e };

/** A line on the ice that can be uncovered from its beginning: a wide pale edge and the colour on top, in one mesh. */
export class Groove {
  readonly mesh: THREE.Mesh; private n: number;
  constructor(p: readonly number[], w: number, hex: string, edge: string, y: number, shut = false) {
    const m = p.length >> 1, pts = shut ? m + 1 : m; this.n = pts - 1; const pos = new Float32Array(this.n * 8 * 3), col = new Float32Array(this.n * 8 * 3), idx: number[] = [], c = [new THREE.Color(edge), new THREE.Color(hex)], X = (i: number) => p[(((i % m) + m) % m) * 2]!, Z = (i: number) => p[(((i % m) + m) % m) * 2 + 1]!;
    const nx: number[] = [], nz: number[] = []; for (let i = 0; i < pts; i++) { const a = shut ? i - 1 : Math.max(0, i - 1), b = shut ? i + 1 : Math.min(m - 1, i + 1), dx = X(b) - X(a), dz = Z(b) - Z(a), l = Math.hypot(dx, dz) || 1; nx.push(-dz / l); nz.push(dx / l); }
    for (let i = 0; i < this.n; i++) for (let k = 0; k < 2; k++) { const h = (k ? w : w * 1.75) / 2, o = i * 8 + k * 4; [[i, 1], [i, -1], [i + 1, 1], [i + 1, -1]].forEach(([j, s], q) => { pos.set([X(j!) + nx[j!]! * h * s!, y + k * 0.018, Z(j!) + nz[j!]! * h * s!], (o + q) * 3); col.set([c[k]!.r, c[k]!.g, c[k]!.b], (o + q) * 3); }); idx.push(o, o + 1, o + 2, o + 2, o + 1, o + 3); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.setIndex(idx); g.setDrawRange(0, 0); this.mesh = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide, transparent: true })); this.mesh.frustumCulled = false;
  }
  show(k: number) { this.mesh.geometry.setDrawRange(0, Math.round(clamp(k) * this.n) * 12); }
  fade(a: number) { (this.mesh.material as THREE.Material).opacity = a; }
  bin() { this.mesh.removeFromParent(); this.mesh.geometry.dispose(); (this.mesh.material as THREE.Material).dispose(); }
}

/** Words on a card that stands in the world and always faces the room. `h` is its height in the world, `wide` its width against that. */
export function card(h: number): { o: THREE.Sprite; wide: number; set(big: string, small?: string, colour?: string): void; bin(): void } {
  const W = 560, H = 370, c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d')!, t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; const m = new THREE.SpriteMaterial({ map: t, depthTest: false, transparent: true }), o = new THREE.Sprite(m), wide = W / H; o.renderOrder = 60; o.scale.set(h * wide, h, 1); let was = '';
  return { o, wide, set(big, small = '', colour = '#1d1a26') { if (was === big + small + colour) return; was = big + small + colour; g.clearRect(0, 0, W, H); g.lineJoin = 'round';
    if (small) { g.fillStyle = '#fffdf6'; g.strokeStyle = colour; g.lineWidth = 14; g.beginPath(); g.roundRect(9, 9, W - 18, H - 18, 54); g.fill(); g.stroke(); letter(g, big, W / 2, 102, 500, 168, { colour });
      // the word in two short lines rather than one that nobody can read from the sofa
      const l = small.split(' '); let at = 1, best = Infinity; for (let i = 1; i < l.length; i++) { const d = Math.max(l.slice(0, i).join(' ').length, l.slice(i).join(' ').length); if (d < best) { best = d; at = i; } } const rows = small.length < 9 || l.length < 2 ? [small] : [l.slice(0, at).join(' '), l.slice(at).join(' ')]; rows.forEach((r, i) => letter(g, r, W / 2, rows.length > 1 ? 226 + i * 82 : 262, 510, rows.length > 1 ? 88 : 104, { colour: '#1d1a26' })); }
    else { let s = 210; const F = () => (g.font = `800 ${s}px Shantell, sans-serif`); F(); while (g.measureText(big).width > 480) { s -= 8; F(); } g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineWidth = 46; g.strokeStyle = '#fffdf6'; g.strokeText(big, W / 2, 180); g.fillStyle = colour; g.fillText(big, W / 2, 180); } t.needsUpdate = true; }, bin() { t.dispose(); m.dispose(); o.removeFromParent(); } };
}

export interface Lake {
  reg: Puppet; dot: Puppet; pens: Puppet[]; /** light the lanterns in this shape */ light(p: readonly number[] | null, secs?: number): void; /** the lamp people go home */ out(): void;
  /** somebody arrives in the snow here */ thump(x: number, z: number): void; night(on: boolean): void; spot(i: number, x: number, z: number, on: boolean, r?: number): void; top: number; mz: number;
  hole(x: number, z: number, r: number): { o: THREE.Group; grow(k: number): void }; crack(x: number, z: number, r: number): { o: THREE.Mesh; grow(k: number): void }; dots(on: boolean): void;
}

export function lake(g: Game, L: Plan): Lake {
  const w = g.world, { A, B, k, sc } = L, thin = g.edition === 'thin', flip = g.edition === 'mirror', hemi = new THREE.HemisphereLight('#e6eeff', '#8fa4e6', 0.9), o = new THREE.Object3D(), tint = new THREE.Color(); w.set.add(hemi); const house = (w as unknown as { hemi: THREE.HemisphereLight }).hemi;
  const dusk = () => { w.light('dusk', { sky: flip ? '#6fb3c4' : '#f29a94', spread: A * 1.25 }); w.sun.color.set('#ffd9b8'); w.sun.intensity = 1.6; hemi.intensity = 1.3; house.color.set('#dfe8ff'); house.groundColor.set('#7f97dd'); house.intensity = 0.75; }; dusk();
  // the evening sky, painted once
  const W = A * 9, H = 44 * k, mz = -(B + 9 * k), sky = poster(W, H, (q, a, b) => {
    const gr = q.createLinearGradient(0, 0, 0, b); const C = flip ? ['#1f3f66', '#3b7f9a', '#8fd0c8', '#f7efc0'] : thin ? ['#232a5c', '#5a5fae', '#b9a6e0', '#ffd9e4'] : ['#3a2f72', '#9a4f96', '#f0837c', '#ffd08a']; C.forEach((c, i) => gr.addColorStop([0, 0.42, 0.68, 0.86][i]!, c)); q.fillStyle = gr; q.fillRect(0, 0, a, b);
    q.fillStyle = 'rgba(255,255,255,.9)'; for (let i = 0; i < 90; i++) { q.beginPath(); q.arc((wob(i, 1) + 1) * 0.5 * a, (wob(i, 2) + 1) * 0.24 * b, 0.6 + (wob(i, 3) + 1) * 0.9, 0, 7); q.fill(); }
    // long brush strokes of cloud
    for (let i = 0; i < 16; i++) { q.strokeStyle = `rgba(255,${190 + (i % 3) * 20},${190 + (i % 4) * 15},.28)`; q.lineWidth = 4 + (i % 5) * 3; q.lineCap = 'round'; const x = (wob(i, 5) + 1) * 0.5 * a, y = b * (0.42 + (i % 8) * 0.05); q.beginPath(); q.moveTo(x, y); q.quadraticCurveTo(x + a * 0.05, y - 7, x + a * (0.07 + (i % 4) * 0.02), y); q.stroke(); }
  }, { px: Math.min(14, 1500 / W), depth: 0.3 }); sky.castShadow = sky.receiveShadow = false; w.add(sky, 0, -8 * k, mz - 24 * k);
  // ranges of cardboard mountains, paler with distance
  const peak = (h: number, half: number, hex: string, x: number, z: number, seed: number, snow = true) => { const p: number[] = [-half, -3], s: number[] = [], n = 9; for (let i = 0; i <= n; i++) { const t = i / n, y = h * (1 - Math.abs(t * 2 - 1)) ** 0.82 + (i % n ? wob(i, seed) * h * 0.05 : 0); p.push((t - 0.5) * 2 * half * 0.96, y); } p.push(half, -3); const m = cutShape(p, 0.5, hex); m.castShadow = false; w.add(m, x, 0, z); if (snow) { const top = h * 0.985, yy = h * 0.72, ww = half * 0.27; s.push(-ww, yy, -ww * 0.6, yy - h * 0.05, -ww * 0.3, yy + h * 0.03, 0, yy - h * 0.07, ww * 0.35, yy + h * 0.02, ww * 0.62, yy - h * 0.04, ww, yy, 0, top + h * 0.03); const c = cutShape(s, 0.3, '#ffffff'); c.castShadow = false; w.add(c, x, 0, z + 0.5); } return m; };
  peak(15 * k, 15 * k, '#c886b4', -22 * k, mz - 17 * k, 2); peak(18 * k, 17 * k, '#b577ae', 21 * k, mz - 18 * k, 3); peak(12 * k, 13 * k, '#9a6aad', -34 * k, mz - 11 * k, 5); peak(12.5 * k, 13 * k, '#8f62a8', 35 * k, mz - 11 * k, 6);
  peak(19.5 * k, 19 * k, '#403a78', 0, mz - 1.2 * k, 4);
  for (const [x, h, c, s] of [[-19, 3.8, '#dfe9fb', 3], [18, 3.4, '#d3e0f7', 8], [0, 2.2, '#f4f8ff', 5]] as const) { const m = hill(44 * k, h * k, c, s, 4); m.castShadow = false; w.add(m, x * k, -0.6, mz + (4 - h) * 1.4 * k + 3.2 * k); }

  // snow everywhere, and the lake in it
  const field = slab(A * 9, 0.6, 90 * k, '#eaf2ff', { raw: true }); field.castShadow = false; w.add(field, 0, -0.75, 14 * k);
  const cv = document.createElement('canvas'), px = 1400; cv.width = px; cv.height = Math.round((px * B) / A); const q = cv.getContext('2d')!, hh = cv.height, u = px / (A * 2), gr = q.createLinearGradient(0, 0, px * 0.5, hh); (thin ? ['#4fa3d4', '#7cc4e8', '#a6dcf0'] : flip ? ['#5fc0c4', '#a8e6dc', '#e2fbe9'] : ['#4f9fe0', '#8fcdf5', '#f3a9d0']).forEach((c, i) => gr.addColorStop(i / 2, c)); q.fillStyle = gr; q.fillRect(0, 0, px, hh);
  // the last light on the ice, old scratches, and thin places that look thin
  for (let i = 0; i < 9; i++) { q.fillStyle = `rgba(255,${200 + i * 5},${170 + i * 6},.10)`; q.beginPath(); q.ellipse(px / 2, 0, px * (0.09 + i * 0.045), hh * (0.2 + i * 0.09), 0, 0, 7); q.fill(); }
  q.lineCap = 'round'; for (let i = 0; i < 90; i++) { q.strokeStyle = `rgba(255,255,255,${0.16 + (i % 5) * 0.07})`; q.lineWidth = 1 + (i % 3) * 1.4; const x = (wob(i, 11) + 1) * 0.5 * px, y = (wob(i, 12) + 1) * 0.5 * hh, l = 30 + (i % 7) * 18; q.beginPath(); q.moveTo(x, y); q.quadraticCurveTo(x + l * 0.5, y - 14 + (i % 4) * 9, x + l, y + wob(i, 13) * 14); q.stroke(); }
  if (thin) for (let i = 0; i < 26; i++) { let x = (wob(i, 21) + 1) * 0.5 * px, y = (wob(i, 22) + 1) * 0.5 * hh; q.strokeStyle = 'rgba(20,60,110,.5)'; q.lineWidth = 3; q.beginPath(); q.moveTo(x, y); for (let j = 0; j < 6; j++) { x += wob(i * 7 + j, 23) * 44; y += wob(i * 7 + j, 24) * 30; q.lineTo(x, y); } q.stroke(); }
  const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8; const rim: [number, number][] = []; for (let i = 0; i < 72; i++) { const a = (i / 72) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a), r = (Math.abs(c) ** SQ + Math.abs(s) ** SQ) ** (-1 / SQ); rim.push([c * r * A, s * r * B]); }
  const sh = new THREE.Shape(rim.map(([x, z]) => new THREE.Vector2(x * 1.04, -z * 1.04))), ig = new THREE.ShapeGeometry(sh), uv = ig.attributes.uv as THREE.BufferAttribute, ps = ig.attributes.position as THREE.BufferAttribute; for (let i = 0; i < uv.count; i++) uv.setXY(i, ps.getX(i) / (A * 2.08) + 0.5, ps.getY(i) / (B * 2.08) + 0.5); ig.rotateX(-Math.PI / 2); const ice = new THREE.Mesh(ig, new THREE.MeshStandardMaterial({ map: tex, roughness: 0.32 })); ice.receiveShadow = true; w.add(ice, 0, 0, 0);

  // papier mache snowdrifts, all the way round, lower in front
  const NB = 78, lump = new THREE.SphereGeometry(1, 16, 11), lp = lump.attributes.position as THREE.BufferAttribute; for (let i = 0; i < lp.count; i++) { const x = lp.getX(i), y = lp.getY(i), z = lp.getZ(i), f = 1 + 0.05 * Math.sin(x * 4 + z * 3) * Math.cos(z * 4 + y * 3); lp.setXYZ(i, x * f, y * f, z * f); } lump.computeVertexNormals();
  const drifts = new THREE.InstancedMesh(lump, paint('#ffffff'), NB * 2), spots: { x: number; y: number; z: number; r: number; h: number; p: number }[] = []; drifts.castShadow = drifts.receiveShadow = true; drifts.frustumCulled = false;
  for (let i = 0; i < NB * 2; i++) { const out = i >= NB, [x, z] = rim[Math.floor((((i + (out ? 0.5 : 0)) % NB) / NB) * 72) % 72]!, front = clamp((z / B + 0.2) / 1.2), r = (1.35 + wob(i, 31) * 0.4) * k * (out ? 1.35 : 1), h = (1.15 + wob(i, 32) * 0.35) * k * (1 - front * 0.45) * (out ? 1.5 - front * 0.9 : 1), f = out ? 1.16 : 1.05; spots.push({ x: x * f, y: -0.1, z: z * f + (z > 0 ? 0.6 * k : 0), r, h, p: 0 }); }
  const lay = (i: number) => { const s = spots[i]!, j = Math.sin(s.p * 9) * s.p; o.position.set(s.x, s.y, s.z); o.rotation.set(0, i, 0); o.scale.set(s.r * (1 + j * 0.2), s.h * (1 - j * 0.35), s.r * (1 + j * 0.2)); o.updateMatrix(); drifts.setMatrixAt(i, o.matrix); }; for (let i = 0; i < NB * 2; i++) { lay(i); drifts.setColorAt(i, tint.set(i % 3 ? '#ffffff' : i % 2 ? '#e4eeff' : '#f6ecfb')); } w.set.add(drifts);

  // pines with a string of lanterns, snowmen, penguins
  const trees: { p: ReturnType<typeof w.prop>; t: number; x: number; z: number }[] = [], bulbs: [number, number, number][] = [];
  for (let i = 0; i < 15; i++) { const s = i % 2 ? 1 : -1, j = Math.floor(i / 2), x = i < 14 ? s * (A * (0.62 + j * 0.115) + (j > 3 ? 1.5 * k : 0)) : -A * 0.44, z = -(B + (2.4 + (j % 3) * 1.5) * k) + (i < 14 ? Math.max(0, j - 3) * 3.1 * k : 0), h = (5.2 + wob(i, 41) * 1.1) * k, t = w.prop(PINE, h, x, -0.2, z); t.sway = 0.012; trees.push({ p: t, t: 0, x, z }); for (let b = 0; b < 4; b++) bulbs.push([x + (b % 2 ? 0.14 : -0.16) * h * (0.4 + b * 0.22), h * (0.72 - b * 0.16), z + 0.18]); }
  const men = ([[-0.93, 0.52], [0.95, 0.2], [0.5, -1.03]] as const).map(([x, z], i) => { const p = w.prop(SNOWMAN, (2.3 + i * 0.2) * k, x * A * 1.05, 0.25 * k, z * B * 1.05 + (z < 0 ? -0.4 : 0)); return { p, x: x * A * 1.05, z: z * B * 1.05, hit: 0 }; });
  const pens = [-1, 1].map((s, i) => { const p = w.extra(PENGUIN, '#ff8a1f', 192); p.scale = 0.72 * k; p.place(s * A * 0.42, 0.55 * k, -B * 1.06); p.face = -s; p.mood = i ? 'idle' : 'sit'; return p; });

  // the judges' box, on stilts
  const bx = A * 0.83, bz = -(B + 1.6 * k), by = 3.3 * k, cabin = new THREE.Group(); for (const [x, z] of [[-1.9, -0.7], [1.9, -0.7], [-1.9, 0.7], [1.9, 0.7]] as const) { const m = slab(0.2 * k, by, 0.2 * k, '#a8662f', { raw: true }); m.position.set(x * k, 0, z * k); m.rotation.z = -Math.sign(x) * 0.05; cabin.add(m); }
  const floor = slab(4.7 * k, 0.22 * k, 2.1 * k, '#c98d52'); floor.position.y = by; cabin.add(floor); const front = poster(4.7 * k, 1.15 * k, (c, a, b) => { c.fillStyle = '#b3263a'; c.fillRect(0, 0, a, b); c.strokeStyle = '#f5c04a'; c.lineWidth = b * 0.06; c.strokeRect(b * 0.07, b * 0.07, a - b * 0.14, b * 0.86); letter(c, 'The Ice Judge', a / 2, b * 0.53, a * 0.84, b * 0.56, { font: FONT.show, colour: '#fff3d6', weight: 400 }); }, { px: 110 / k }); front.position.set(0, by + 0.2 * k, 1.06 * k); cabin.add(front);
  for (const s of [-1, 1]) { const m = slab(0.16 * k, 3.5 * k, 0.16 * k, '#a8662f', { raw: true }); m.position.set(s * 2.2 * k, by, 0.9 * k); cabin.add(m); } const roof = cutShape([-2.9 * k, 0, 2.9 * k, 0, 0, 1.35 * k], 2.2 * k, '#5b3f8c'); roof.position.set(0, by + 3.45 * k, -1.05 * k); cabin.add(roof); const cap = cutShape([-2.7 * k, 0.12 * k, -1.8 * k, 0.32 * k, -1.2 * k, 0.5 * k, 0, 0.95 * k, 1.2 * k, 0.5 * k, 1.9 * k, 0.28 * k, 2.7 * k, 0.12 * k, 0, 1.62 * k], 2.3 * k, '#ffffff'); cap.position.set(0, by + 3.45 * k, -1.08 * k); cabin.add(cap); w.add(cabin, bx, 0, bz);
  const reg = w.extra(FURRY, '#24305e', 384), dot = w.extra(DOT, '#f56fae', 320); reg.scale = 1.16 * k; dot.scale = 0.98 * k; reg.place(bx - 1.05 * k, by + 0.15 * k, bz + 0.1 * k); dot.place(bx + 1.1 * k, by + 0.15 * k, bz + 0.15 * k); reg.face = -1; dot.face = -1;

  // small lanterns in the trees and on posts round the lake
  for (let i = 0; i < 15; i++) { const [x, z] = rim[(36 + Math.round((i / 14) * 36)) % 72]!; bulbs.push([x * 1.1, (1.75 + (i % 2) * 0.25) * k, z * 1.1]); } const glow = new THREE.InstancedMesh(new THREE.SphereGeometry(0.17 * k, 10, 8), new THREE.MeshBasicMaterial({ color: '#ffffff' }), bulbs.length); bulbs.forEach(([x, y, z], i) => { o.rotation.set(0, 0, 0); o.scale.set(1, 1.2, 1); o.position.set(x, y, z); o.updateMatrix(); glow.setMatrixAt(i, o.matrix); glow.setColorAt(i, tint.set(['#ffd45e', '#ff9d5c', '#fff0a8', '#ff7f8e'][i % 4]!)); }); w.set.add(glow);

  // the big one: lanterns on the mountain
  const ML = 46, size = 9.6 * k, my = 8.4 * k, top = my + size * 0.52, lamp = new THREE.InstancedMesh(new THREE.SphereGeometry(0.26 * k, 12, 9), new THREE.MeshBasicMaterial({ color: '#ffffff' }), ML), halo = new THREE.InstancedMesh(new THREE.CircleGeometry(0.85 * k, 18), new THREE.MeshBasicMaterial({ color: '#ffb84a', transparent: true, opacity: 0.2, depthWrite: false, blending: THREE.AdditiveBlending }), ML); lamp.frustumCulled = halo.frustumCulled = false; lamp.renderOrder = 2; w.set.add(lamp, halo); lamp.setColorAt(0, tint.set('#fff'));
  let want: number[] | null = null, lit = 0, goal = 0, speed = 1, blink = 0, shown = -1;
  const lamps = (n: number) => { for (let i = 0; i < ML; i++) { const on = i < n; lamp.setColorAt(i, tint.set(on ? (i % 2 ? '#ffd34a' : '#fff0a0') : '#6d619c')); if (want) { o.rotation.set(0, 0, 0); o.position.set(((want[i * 2]! - 500) / 1000) * size, my - ((want[i * 2 + 1]! - 500) / 1000) * size, mz + 0.4 * k); o.scale.setScalar(want ? 1 : 0); o.updateMatrix(); lamp.setMatrixAt(i, o.matrix); o.position.z -= 0.15 * k; o.scale.setScalar(on ? 1 : 0); o.updateMatrix(); halo.setMatrixAt(i, o.matrix); } } lamp.visible = halo.visible = !!want; lamp.instanceMatrix.needsUpdate = halo.instanceMatrix.needsUpdate = true; lamp.instanceColor!.needsUpdate = true; }; lamps(0);

  // it snows, a little, all the time
  const NF = 130, flakes = new THREE.InstancedMesh(new THREE.CircleGeometry(0.075 * k, 7), new THREE.MeshBasicMaterial({ color: '#ffffff' }), NF); flakes.frustumCulled = false; w.set.add(flakes); let fell = 0;
  w.every(dt => { fell += dt; for (let i = 0; i < NF; i++) { const f = 15 * k, h = f - ((fell * (1 + (i % 7) * 0.16) * k + (i * 0.377 % 1) * f * 3) % f); o.position.set(wob(i, 61) * A * 1.5 + Math.sin(fell * 0.8 + i) * 0.6, h, -B * 1.4 + (i * 0.618 % 1) * B * 2.6); o.rotation.set(-0.6, 0, 0); o.scale.setScalar(1); o.updateMatrix(); flakes.setMatrixAt(i, o.matrix); } flakes.instanceMatrix.needsUpdate = true;
    for (const t of trees) if (t.t > 0) { t.t -= dt; t.p.mesh.rotation.z = Math.sin(t.t * 26) * 0.12 * Math.max(0, t.t); }
    for (const m of men) { if (m.hit > 0) { m.hit -= dt; const a = m.hit > 0 ? clamp(1 - m.hit * 1.4) : 1; m.p.mesh.scale.set(a, a, a); m.p.mesh.visible = a > 0.02; } }
    let any = false; for (let i = 0; i < spots.length; i++) if (spots[i]!.p > 0) { spots[i]!.p = Math.max(0, spots[i]!.p - dt * 1.5); lay(i); any = true; } if (any) drifts.instanceMatrix.needsUpdate = true;
    if (want) { lit += clamp(goal - lit, -dt * speed * 2.4, dt * speed); blink += dt; const n = Math.round(lit); if (n !== shown) { if (n > shown && n % 4 === 0) g.sound.ladder(Math.floor(n / 4), 0.3); shown = n; lamps(n); } (halo.material as THREE.MeshBasicMaterial).opacity = 0.2 + Math.sin(blink * 5) * 0.05; }
  });

  // everybody's own place on the ice
  const rings = new THREE.InstancedMesh(new THREE.RingGeometry(L.P * 0.45, L.P * 0.475, 48), new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.62, depthWrite: false }), L.n); for (let i = 0; i < L.n; i++) { const c = patch(L, i); o.position.set(c.x, 0.008, c.z); o.rotation.set(-Math.PI / 2, 0, 0); o.scale.setScalar(1); o.updateMatrix(); rings.setMatrixAt(i, o.matrix); rings.setColorAt(i, tint.set(g.players[i]!.c)); } w.set.add(rings);

  const cones = [0, 1, 2].map(() => { const m = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 1, 26, 30, 1, true), new THREE.MeshBasicMaterial({ color: '#fff2c0', transparent: true, opacity: 0.07, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending })), p = new THREE.Mesh(new THREE.CircleGeometry(1, 44), new THREE.MeshBasicMaterial({ color: '#fff0c0', transparent: true, opacity: 0.24, depthWrite: false })); p.rotation.x = -Math.PI / 2; m.visible = p.visible = false; w.set.add(m, p); const s = new THREE.SpotLight('#fff3d8', 0, 0, 0.24, 0.5, 0); w.set.add(s, s.target); return { m, p, s }; });
  const jag = (r: number, a: number, seed: number, n = 34) => Array.from({ length: n }, (_, i) => { const t = (i / n) * Math.PI * 2, q2 = r * (1 + (i % 2 ? a : -a) + wob(i, seed) * a * 0.6); return new THREE.Vector2(Math.cos(t) * q2, Math.sin(t) * q2); });
  return {
    reg, dot, pens, top, mz,
    light(p, secs = 1) { want = p ? even(p, ML, true) : null; lit = 0; shown = -1; goal = ML; speed = ML / Math.max(0.1, secs); lamps(0); }, out() { goal = 0; speed = ML / 0.5; },
    thump(x, z) { let best = -1, bd = Infinity; spots.forEach((s, i) => { const d = Math.hypot(s.x - x, s.z - z); if (d < bd) { bd = d; best = i; } }); for (const i of [best, best + 1, best - 1]) if (spots[i]) spots[i]!.p = 1; for (const t of trees) if (Math.hypot(t.x - x, (t.z - z) * 0.7) < 3.4 * k && t.t <= 0) { t.t = 1; w.bits.burst('snow', t.x, 3.4 * k, t.z + 0.6, 16, { colours: ['#ffffff'], speed: 2.2, up: 1, size: 0.5 * k, life: 1.4, gravity: 9 }); } for (const m of men) if (Math.hypot(m.x - x, m.z - z) < 2.2 * k && m.hit <= 0) { m.hit = 5; w.bits.burst('snow', m.x, 1.3 * k, m.z + 0.4, 30, { colours: ['#ffffff', '#e4eeff'], speed: 8, up: 7, size: 0.6 * k, life: 1.3 }); g.play('crash', { vol: 0.5 }); } },
    night(on) { if (on) { w.light('night', { sky: '#1a1f4a', spread: A * 1.1 }); hemi.intensity = 0.55; w.sun.intensity = 0.8; } else dusk(); },
    spot(i, x, z, on, r = 4) { const c = cones[i]!; c.m.visible = c.p.visible = on; c.m.position.set(x, 13, z); c.m.scale.set(r, 1, r * 0.8); c.p.position.set(x, 0.012, z); c.p.scale.set(r, r * 0.8, 1); c.s.intensity = on ? 1.25 : 0; c.s.position.set(x, 24, z + 13); c.s.target.position.set(x, 0.8, z); },
    hole(x, z, r) { const h = new THREE.Group(), a = new THREE.Mesh(new THREE.ShapeGeometry(new THREE.Shape(jag(r * 1.12, 0.05, 3))), new THREE.MeshBasicMaterial({ color: '#ffffff' })), b = new THREE.Mesh(new THREE.ShapeGeometry(new THREE.Shape(jag(r, 0.05, 3))), new THREE.MeshBasicMaterial({ color: '#1c4f86' })); b.position.z = 0.012; h.add(a, b); h.rotation.x = -Math.PI / 2; h.position.set(x, 0.075, z); h.scale.set(0.01, 0.01, 1); w.set.add(h); return { o: h, grow: v => { h.scale.set(Math.max(0.01, v), Math.max(0.01, v), 1); } }; },
    crack(x, z, r) { const s = new THREE.Shape(jag(r * 1.06, 0.035, 7, 40)); s.holes.push(new THREE.Path(jag(r * 0.99, 0.035, 7, 40))); const gm = new THREE.ShapeGeometry(s), m = new THREE.Mesh(gm, new THREE.MeshBasicMaterial({ color: '#1c4f86', side: THREE.DoubleSide })); m.rotation.x = -Math.PI / 2; m.position.set(x, 0.09, z); m.scale.setScalar(0.01); w.set.add(m); return { o: m, grow: v => { m.scale.setScalar(Math.max(0.01, v)); } }; },
    dots(on) { rings.visible = on; },
  };
}
export { box, corrugated };
