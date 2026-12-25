import * as THREE from 'three';
import { DOT, REGINALD } from '../../content/cast';
import { clamp, damp, lerp } from '../../shared/rng';
import type { Game } from '../game';
import { bunting, FONT, ground, letter, paint, poster, rope, slab } from '../world/kit';
import { makeCutout } from '../world/cutout';
import type { Puppet } from '../world/puppet';
import { BUTLER, DISHES, SWAN, type Dish } from './_loot_food';

/** The royal dining hall: green velvet, gold, one endless white table, and one butler. */
export interface Plan { n: number; sc: number; rows: number; per: number; gap: number; step: number; deep: number; front: number; half: number; tz: number; ty: number; d: number }
export function plan(n: number): Plan {
  const rows = n <= 6 ? 1 : n <= 16 ? 2 : n <= 33 ? 3 : 4, per = Math.ceil(n / rows), sc = n <= 3 ? 1.8 : n <= 4 ? 1.7 : n <= 6 ? 1.5 : n <= 10 ? 1.4 : n <= 12 ? 1.28 : n <= 16 ? 1.14 : n <= 24 ? 1.12 : 1;
  const gap = (n <= 3 ? 2.7 : n <= 4 ? 2.3 : n <= 6 ? 2 : n <= 10 ? 2.35 : 2) * sc, step = 1.12 * sc, deep = 1.7 * sc, front = 2.4, half = Math.max(8.4, ((per - 1) / 2) * gap + (rows > 1 ? gap * 0.25 : 0) + 1.7 * sc), tz = front - deep * (rows - 1) - 2.5 * sc, ty = step * (rows - 1) + 1.55 * sc;
  return { n, sc, rows, per, gap, step, deep, front, half, tz, ty, d: half / 0.476 };
}
const GOLD = '#f5b52e', CLOTH = '#fff8e8', WINE = '#8d1f3c';

export type Skin = 'trousers' | 'barrel' | 'pants';
const NX = 17, NT = 9, NB = 4;
/** where the columns of the weave are: the hem on both sides never gets wider, only what is between */
const US = Array.from({ length: NX }, (_, i) => (i === 0 ? 0 : i === 1 ? 0.07 : i === NX - 1 ? 1 : i === NX - 2 ? 0.93 : 0.07 + ((i - 1) / (NX - 3)) * 0.86));
const SPLIT = 0.62;
/** paint a pair of trousers with braces, a barrel, or spotted underpants. The braces take the upper part of the sheet */
function cloth(skin: Skin, hex: string): THREE.MeshStandardMaterial {
  const c = document.createElement('canvas'), S = 384; c.width = c.height = S; const g = c.getContext('2d')!, w = S, y0 = S * (1 - SPLIT), h = S * SPLIT; g.lineJoin = 'round';
  const strap = (col: string) => { for (const s of [0.27, 0.73]) { g.fillStyle = '#1d1a26'; g.fillRect(w * s - 22, 0, 44, y0 + 8); g.fillStyle = col; g.fillRect(w * s - 14, 0, 28, y0 + 8); } };
  if (skin === 'pants') {
    g.fillStyle = '#1d1a26'; g.beginPath(); g.moveTo(0, y0); g.lineTo(w, y0); g.lineTo(w, y0 + h * 0.62); g.lineTo(w * 0.6, y0 + h * 0.62); g.lineTo(w * 0.5, y0 + h * 0.4); g.lineTo(w * 0.4, y0 + h * 0.62); g.lineTo(0, y0 + h * 0.62); g.fill();
    g.fillStyle = '#ffffff'; g.beginPath(); g.moveTo(16, y0 + 12); g.lineTo(w - 16, y0 + 12); g.lineTo(w - 16, y0 + h * 0.62 - 14); g.lineTo(w * 0.62, y0 + h * 0.62 - 14); g.lineTo(w * 0.5, y0 + h * 0.33); g.lineTo(w * 0.38, y0 + h * 0.62 - 14); g.lineTo(16, y0 + h * 0.62 - 14); g.fill();
    g.save(); g.clip(); g.fillStyle = hex; for (let i = 0; i < 24; i++) { g.beginPath(); g.arc(((i * 0.5698) % 1) * w, y0 + h * 0.14 + ((i * 0.7549) % 1) * h * 0.48, 16, 0, 7); g.fill(); } g.restore(); g.fillStyle = '#ffd6e2'; g.fillRect(16, y0 + 12, w - 32, 22);
  } else {
    strap(skin === 'barrel' ? '#d9b27c' : '#d8392f'); const n = skin === 'barrel' ? 9 : 11, notch = skin === 'barrel' ? 0 : 0.56;
    const legs = () => { g.beginPath(); g.moveTo(0, y0); g.lineTo(w, y0); g.lineTo(w, S); if (notch) { g.lineTo(w * 0.555, S); g.lineTo(w * 0.5, y0 + h * notch); g.lineTo(w * 0.445, S); } g.lineTo(0, S); g.closePath(); };
    g.save(); legs(); g.clip(); const dark = '#' + new THREE.Color(hex).multiplyScalar(0.9).getHexString();
    for (let i = 0; i < n; i++) { g.fillStyle = skin === 'barrel' ? (i % 2 ? '#a8662f' : '#c0803f') : i % 2 ? '#fff4dc' : i % 4 ? dark : hex; g.fillRect((i * w) / n, y0, w / n + 1, h); if (skin === 'barrel') { g.fillStyle = '#6a3f24'; g.fillRect((i * w) / n - 2, y0, 5, h); } }
    if (skin === 'barrel') { for (const k of [0.17, 0.74]) { g.fillStyle = '#1d1a26'; g.fillRect(0, y0 + h * k - 5, w, 40); g.fillStyle = '#9aa3b2'; g.fillRect(0, y0 + h * k, w, 30); } }
    else { g.fillStyle = 'rgba(29,26,38,.22)'; g.fillRect(0, S - 34, w, 8); g.save(); g.translate(w * 0.24, y0 + h * 0.52); g.rotate(-0.12); g.fillStyle = '#1d1a26'; g.fillRect(-33, -33, 66, 66); g.fillStyle = '#ffc61a'; g.fillRect(-26, -26, 52, 52); g.restore(); }
    legs(); g.strokeStyle = '#1d1a26'; g.lineWidth = 28; g.stroke(); g.restore();
    g.fillStyle = '#1d1a26'; g.fillRect(0, y0 - 6, w, 34); if (skin !== 'barrel') { g.fillStyle = '#ffc61a'; for (const s of [0.27, 0.73, 0.5]) { g.beginPath(); g.arc(w * s, y0 + 11, s === 0.5 ? 14 : 11, 0, 7); g.fill(); } }
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return new THREE.MeshStandardMaterial({ map: t, alphaTest: 0.5, roughness: 0.9, side: THREE.DoubleSide });
}
/** One pair of trousers. The creature inside stays exactly as it is: only the cloth grows, sideways, like a suitcase. */
export class Kecks {
  readonly o = new THREE.Group(); private m: THREE.Mesh; private pos: THREE.BufferAttribute; private nor: THREE.BufferAttribute; private mats: Partial<Record<Skin, THREE.MeshStandardMaterial>> = {};
  skin: Skin = 'trousers'; /** how full, 0 to 1 and beyond */ a = 0; private wob = 0; private wobV = 0; /** trembling */ creak = 0; private t = 0; readonly h0: number; readonly waist: number; private neck: number; private piv: number; /** how wide one whole helping is */ grow = 2;
  constructor(readonly u: Puppet, private hex: string, private shared: Partial<Record<Skin, THREE.MeshStandardMaterial>>) {
    this.h0 = clamp(u.w * 0.4, 0.44, 0.78); this.waist = 0.53 + u.h * 0.3; this.neck = 0.53 + u.h * 0.72; this.piv = u.legLen * 0.86 + u.h * 0.42;
    const g = new THREE.BufferGeometry(), rows = NT + NB, uv: number[] = [], ix: number[] = []; for (let j = 0; j < rows; j++) for (let i = 0; i < NX; i++) { uv.push(US[i]!, j < NT ? (j / (NT - 1)) * SPLIT : SPLIT + ((j - NT + 1) / NB) * (1 - SPLIT)); if (j && i) { const a = j * NX + i; ix.push(a - NX - 1, a - NX, a, a - NX - 1, a, a - 1); } }
    this.pos = new THREE.BufferAttribute(new Float32Array(rows * NX * 3), 3); this.nor = new THREE.BufferAttribute(new Float32Array(rows * NX * 3), 3); this.pos.setUsage(THREE.DynamicDrawUsage); g.setAttribute('position', this.pos); g.setAttribute('normal', this.nor); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(ix);
    this.m = new THREE.Mesh(g, this.mat()); this.m.castShadow = this.m.receiveShadow = true; this.m.frustumCulled = false; this.m.position.y = -this.piv; this.o.add(this.m); this.shape();
  }
  private mat() { return this.shared[this.skin] ?? (this.mats[this.skin] ??= cloth(this.skin, this.hex)); }
  wear(s: Skin) { if (s === this.skin) return; this.skin = s; this.m.material = this.mat(); }
  punch(v: number) { this.wobV += v * 16; }
  /** half the width of the widest place, in the world */ get half() { return (this.h0 + Math.max(0, this.a) * this.grow) * this.u.scale; }
  /** the belt, in the world */ get belt() { return this.u.y + this.waist * this.u.scale; }
  /** how far the bags on both sides stand up above the belt */ get lift() { return Math.min(1.15, Math.max(0, this.a) * 1.05); }
  private shape() {
    const a = Math.max(0, this.a), h0 = this.h0, H = h0 + a * this.grow, p = this.pos.array as Float32Array, q = this.nor.array as Float32Array, tr = this.creak * Math.sin(this.t * 70) * 0.05, e0 = 0.07 * 2 * h0, up = this.lift; let k = 0;
    for (let j = 0; j < NT + NB; j++) {
      const leg = j < NT, v = leg ? j / (NT - 1) : (j - NT + 1) / NB, prof = 1 - Math.abs(2 * v - 1) ** 5;
      const half = leg ? lerp(v < 0.5 ? h0 * (1 + a * 0.5) : h0 * (1 + a * 0.45), H, prof) + this.wob * 0.16 * (0.5 + a) * Math.sin(v * 6 + this.t * 5) + tr * prof : h0 * 0.94;
      for (let i = 0; i < NX; i++) {
        const u = US[i]!, s = u * 2 - 1, x = i === 0 ? -half : i === NX - 1 ? half : leg ? (s / 0.86) * (half - e0) * (Math.abs(s) >= 0.86 ? 1 : 1) : s * half, out = leg ? Math.abs(x) / Math.max(0.1, H) : 0;
        // the bags rise a little at the sides, as if somebody were carrying two suitcases
        const y = leg ? lerp(0.1, this.waist, v) + (v - 0.25) * up * out * out * (1.5 - out * 0.55) + this.wob * 0.05 * Math.sin(x * 3) : lerp(this.waist, this.neck, v);
        p[k] = x; p[k + 1] = y; p[k + 2] = leg ? prof * (0.05 + Math.min(0.5, a * 0.4) * (1 - s * s)) : -0.108; q[k] = leg ? s * 0.75 : 0; q[k + 1] = leg ? (v - 0.5) * 0.5 : 0; q[k + 2] = 0.85; k += 3;
      }
    }
    this.pos.needsUpdate = true; this.nor.needsUpdate = true;
  }
  update(dt: number) {
    this.t += dt; this.wobV += (-this.wob * 210 - this.wobV * 9) * dt; this.wob = clamp(this.wob + this.wobV * dt, -1.2, 1.2);
    const u = this.u, sc = u.scale; this.o.visible = u.visible; this.o.position.set(u.x, u.y + this.piv * sc, u.z + 0.13 * sc); this.o.rotation.z = u.spin; this.o.scale.setScalar(sc); this.shape();
  }
}

/** the noodle arms of a butler: as many as the evening needs */
export class Arms {
  private seg: THREE.InstancedMesh; private glove: THREE.InstancedMesh; private o = new THREE.Object3D(); private a = new THREE.Vector3(); private b = new THREE.Vector3(); private up = new THREE.Vector3(0, 1, 0); private n = 0;
  constructor(max: number, private r: number) { this.seg = new THREE.InstancedMesh(new THREE.CylinderGeometry(1, 1, 1, 8), paint('#3b3448'), max * 12); this.glove = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 14, 10), paint('#ffffff', 0.6), max); for (const m of [this.seg, this.glove]) { m.frustumCulled = false; m.castShadow = true; m.count = 0; } }
  get parts() { return [this.seg, this.glove]; }
  begin() { this.n = 0; }
  reach(x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, lift: number) {
    const i = this.n++; if (i >= this.glove.instanceMatrix.count) return; const kx = lerp(x0, x1, 0.45), ky = Math.max(y0, y1) + lift, kz = (z0 + z1) / 2, at = (t: number, v: THREE.Vector3) => { const u = 1 - t; return v.set(u * u * x0 + 2 * u * t * kx + t * t * x1, u * u * y0 + 2 * u * t * ky + t * t * y1, u * u * z0 + 2 * u * t * kz + t * t * z1); };
    for (let k = 0; k < 12; k++) { at(k / 12, this.a); at((k + 1) / 12, this.b); this.o.position.addVectors(this.a, this.b).multiplyScalar(0.5); const l = this.a.distanceTo(this.b); this.o.quaternion.setFromUnitVectors(this.up, this.b.sub(this.a).normalize()); this.o.scale.set(this.r, l * 1.15, this.r); this.o.updateMatrix(); this.seg.setMatrixAt(i * 12 + k, this.o.matrix); }
    this.o.position.set(x1, y1, z1); this.o.quaternion.identity(); this.o.scale.setScalar(this.r * 2.7); this.o.updateMatrix(); this.glove.setMatrixAt(i, this.o.matrix);
  }
  end() { this.seg.count = this.n * 12; this.glove.count = this.n; for (const m of this.parts) m.instanceMatrix.needsUpdate = true; }
}

export interface Hall {
  butler: Puppet; arms: Arms; /** 1 all candles, 0 pitch black, in between only the lantern */ lamp: number; lantern: number; /** the dish on the sign and on the platter */ serve(d: Dish | null): void; /** 0 closed, 1 off */ lid: number; mats: Map<string, THREE.MeshStandardMaterial>; ratio: Map<string, number>; tidy(): void; swan: THREE.Object3D; bow: number; /** where the butler goes, 0 for his own place */ aside: number; /** how far in front the lantern shines on the last few, 0 for no spotlight */ focus: number; shoulder(v: THREE.Vector3): THREE.Vector3;
}
export function hall(g: Game, P: Plan, dishes: Dish[]): Hall {
  const w = g.world, { sc, rows, step, deep, front, half, tz, ty } = P, W = half * 2, back = tz - 4.2, o = new THREE.Object3D(), k = clamp(P.d / 21, 0.85, 1.3);
  w.light('theatre', { sky: '#0a3d30', spread: half + 4 });
  const f = ground(W * 3.2, 60, '#a5314a'); f.position.z = 12; w.set.add(f);
  // the carpet has a border, like every carpet that was ever admired
  for (const [z, c, d] of [[front + 2.7 * sc, GOLD, 0.16], [front + 3.1 * sc, WINE, 0.42], [front + 3.6 * sc, GOLD, 0.16]] as const) { const m = slab(W * 2.4, 0.03, d, c, { raw: true }); m.castShadow = false; w.add(m, 0, 0, z); }
  for (let r = 1; r < rows; r++) { const len = P.per * P.gap + P.gap * 1.7, s = slab(len, step * r, deep, r % 2 ? '#7a2540' : '#93304c', { raw: true }); w.add(s, 0, 0, front - deep * r + deep * 0.1); const e = slab(len, 0.14, 0.12, GOLD, { raw: true }); w.add(e, 0, step * r - 0.12, front - deep * r + deep * 0.6 + 0.02); }
  // the wall: velvet with a pattern, gold frames, and ancestors
  const wall = poster(W * 2.3, 19, (q, a, b) => {
    const gr = q.createLinearGradient(0, 0, 0, b); gr.addColorStop(0, '#0a4a38'); gr.addColorStop(0.75, '#17805e'); q.fillStyle = gr; q.fillRect(0, 0, a, b); const s = b / 9;
    for (let y = 0; y < 10; y++) for (let x = -1; x < a / s + 1; x++) { const X = (x + (y % 2) / 2) * s, Y = y * s; q.fillStyle = 'rgba(8,60,44,.55)'; q.beginPath(); q.moveTo(X, Y - s * 0.46); q.quadraticCurveTo(X + s * 0.42, Y, X, Y + s * 0.46); q.quadraticCurveTo(X - s * 0.42, Y, X, Y - s * 0.46); q.fill(); q.fillStyle = 'rgba(245,181,46,.42)'; q.beginPath(); q.arc(X, Y, s * 0.07, 0, 7); q.fill(); }
  }, { px: 30, depth: 0.3 }); wall.castShadow = false; w.add(wall, 0, -0.5, back);
  for (const s of [-1, 1]) for (let i = 0; i < 4; i++) { const m = new THREE.Mesh(new THREE.CylinderGeometry(0.75, 1, 20, 12), paint(i % 2 ? '#a3244f' : '#c03262')); m.position.set(s * (half + 2.4 + i * 1.2), 9, back + 1.4 - (i % 2) * 0.35); m.castShadow = m.receiveShadow = true; w.set.add(m); const tie = new THREE.Mesh(new THREE.CylinderGeometry(1.02, 1.02, 0.35, 12), paint(GOLD)); tie.position.set(m.position.x, 3.4 + ty * 0.5, m.position.z); w.set.add(tie); }
  // two ancestors, who have seen it all before
  const eyesOn: Puppet[] = []; for (const [s, d] of [[-1, REGINALD], [1, DOT]] as const) { const fw = 3.1 * k, fh = 3.7 * k, x = s * half * 0.72, y = ty + 2.3 * k; const fr = slab(fw + 0.6 * k, fh + 0.6 * k, 0.24, GOLD, { raw: true }); w.add(fr, x, y, back + 0.35); const bg = slab(fw, fh, 0.1, s < 0 ? '#3f5f8a' : '#8a4a6a', { raw: true }); w.add(bg, x, y + 0.3 * k, back + 0.6); const u = w.extra(d, s < 0 ? '#e5342b' : '#f56fae', 256); u.scale = 1.35 * k; u.place(x, y + 0.35 * k, back + 1); u.mood = 'sit'; eyesOn.push(u); }
  // the endless table
  const tw = W * 1.9, top = slab(tw, 0.18, 2.5, CLOTH); w.add(top, 0, ty - 0.18, tz); const skirt = poster(Math.min(tw, 46), ty, (q, a, b) => { q.fillStyle = CLOTH; q.fillRect(0, 0, a, b); for (let i = 0; i < 60; i++) { q.fillStyle = i % 2 ? 'rgba(160,120,90,.13)' : 'rgba(255,255,255,.5)'; q.fillRect((i * a) / 60, 0, a / 120, b); } q.fillStyle = '#d8392f'; const m = a / 34; for (let i = 0; i < 34; i++) { q.beginPath(); q.arc((i + 0.5) * m, 0, m * 0.5, 0, Math.PI); q.fill(); } q.fillStyle = GOLD; for (let i = 0; i < 34; i++) { q.beginPath(); q.arc((i + 0.5) * m, m * 0.5, m * 0.12, 0, 7); q.fill(); } }, { px: 34, depth: 0.1 }); w.add(skirt, 0, 0, tz + 1.24);
  // candles: gold arms on the table and a big ring over it
  const spots: [number, number, number][] = [], gold = paint(GOLD, 0.5), wax = paint('#fff8e8'), solid = (geo: THREE.BufferGeometry, x: number, y: number, z: number, m = gold) => { const q = new THREE.Mesh(geo, m); q.position.set(x, y, z); q.castShadow = true; w.set.add(q); };
  const cand = (x: number, h: number) => { solid(new THREE.CylinderGeometry(0.09 * k, 0.4 * k, h, 10), x, ty + h / 2, tz - 0.5); const bar = slab(1.7 * k, 0.12 * k, 0.12 * k, GOLD, { raw: true }); w.add(bar, x, ty + h - 0.1, tz - 0.5); for (const s of [-1, 0, 1]) spots.push([x + s * 0.75 * k, ty + h + (s ? 0.35 : 0.6) * k, tz - 0.5]); };
  const cx = half * 0.42; cand(-cx, 2 * k); cand(cx, 2 * k); cand(-half * 1.02, 1.5 * k); cand(half * 1.02, 1.5 * k);
  const ringY = ty + Math.max(7.4 * k, 5.7 * sc + 1), ringR = 2.7 * k; solid(new THREE.TorusGeometry(ringR, 0.13 * k, 8, 40).rotateX(Math.PI / 2), 0, ringY, tz + 1.5); w.set.add(rope([[0, ringY + 9, tz + 1.5], [0, ringY + 1.5 * k, tz + 1.5]], 0.07, GOLD)); for (const s of [-1, 1]) w.set.add(rope([[s * ringR, ringY, tz + 1.5], [0, ringY + 1.5 * k, tz + 1.5]], 0.05, GOLD)); for (let i = 0; i < 10; i++) { const a = (i / 10) * Math.PI * 2; spots.push([Math.cos(a) * ringR, ringY + 0.4 * k, tz + 1.5 + Math.sin(a) * ringR]); }
  const sticks = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.11 * k, 0.12 * k, 0.6 * k, 8), wax, spots.length), cone = new THREE.SphereGeometry(0.17 * k, 10, 8); cone.scale(1, 1.9, 1); const fire = new THREE.InstancedMesh(cone, new THREE.MeshBasicMaterial({ color: '#ffd96a' }), spots.length); spots.forEach(([x, y, z], i) => { o.position.set(x, y - 0.25 * k, z); o.scale.setScalar(1); o.updateMatrix(); sticks.setMatrixAt(i, o.matrix); }); fire.frustumCulled = sticks.frustumCulled = false; w.set.add(sticks, fire);
  w.set.add(bunting([-half - 2, ty + 6.6 * k, back + 1.8], [-half * 0.32, ty + 6 * k, back + 1.8], 12, [GOLD, '#d8392f', '#fff8e8']), bunting([half * 0.32, ty + 6 * k, back + 1.8], [half + 2, ty + 6.6 * k, back + 1.8], 12, [GOLD, '#d8392f', '#fff8e8']));
  // food, as pictures and as heaps on the table
  const mats = new Map<string, THREE.MeshStandardMaterial>(), ratio = new Map<string, number>(); for (const d of DISHES) { const c = makeCutout(d.d, 200), m = new THREE.MeshStandardMaterial({ map: c.texture, alphaTest: 0.42, roughness: 0.8, side: THREE.DoubleSide }); mats.set(d.id, m); ratio.set(d.id, c.aspect); }
  const heap = (id: string, x: number, wide: number, high: number, size: number) => { const l: [number, number, number][] = []; for (let r = 0; r < high; r++) { const m = Math.max(1, wide - r); for (let i = 0; i < m; i++) l.push([(i - (m - 1) / 2) * size * 0.72, r * size * 0.56, (r % 2 ? 0.1 : -0.1) - r * 0.06 + (i % 2) * 0.08]); } const m = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), mats.get(id)!, l.length), a = ratio.get(id)!; l.forEach(([X, Y, Z], i) => { o.position.set(X, Y + size * 0.42, Z); o.rotation.set(0, 0, Math.sin(i * 7.3) * 0.22); o.scale.set(size * Math.min(1, a), size * Math.min(1, 1 / a), 1); o.updateMatrix(); m.setMatrixAt(i, o.matrix); }); o.rotation.set(0, 0, 0); m.castShadow = true; m.frustumCulled = false; w.add(m, x, ty, tz + 0.35); return m; };
  heap('jelly', -half * 0.76, 3, 2, 1.25 * k); heap('sausage', half * 0.74, 4, 4, 1.15 * k); heap('trifle', -half * 1.3, 3, 2, 1.2 * k); heap('cheese', half * 1.36, 3, 2, 1.3 * k);
  // the platter in the middle, with a silver dome
  const plate = new THREE.Mesh(new THREE.CylinderGeometry(2.1 * k, 1.8 * k, 0.16, 36), paint('#dfe6ee', 0.35)); plate.scale.z = 0.5; plate.castShadow = true; w.add(plate, 0, ty + 0.08, tz + 0.3);
  const lid = new THREE.Group(), domeG = new THREE.SphereGeometry(1.95 * k, 32, 14, 0, Math.PI * 2, 0, Math.PI / 2); domeG.scale(1, 1.12, 0.5); const dome = new THREE.Mesh(domeG, new THREE.MeshStandardMaterial({ color: '#cfd8e2', roughness: 0.28, metalness: 0.25, emissive: '#5a6675', emissiveIntensity: 0.25 })), knob = new THREE.Mesh(new THREE.SphereGeometry(0.24 * k, 14, 10), gold); knob.position.y = 2.35 * k; dome.castShadow = true; lid.add(dome, knob); w.add(lid, 0, ty + 0.16, tz + 0.3);
  const piles = new Map<string, THREE.Object3D>(); for (const d of dishes) { if (d.id === 'swan') { const s = w.prop(SWAN, 3.2 * k, 0, ty + 0.12, tz + 0.35, { still: true, res: 384 }); piles.set(d.id, s.mesh); } else piles.set(d.id, heap(d.id, 0, 4, 3, 1.15 * k)); piles.get(d.id)!.visible = false; piles.get(d.id)!.position.y = ty + 0.16; }
  // the swan that flies through the room at the end
  const flying = w.prop(SWAN, 4.2 * k, 0, 0, 0, { still: true, res: 384 }).mesh; flying.visible = false;
  // the menu, on cords from the ceiling
  const SW = 7.4 * k, SH = 1.9 * k, menu = new THREE.Group(), faces = new Map<string, THREE.Mesh>(); for (const d of [null, ...dishes]) { const m = poster(SW, SH, (q, a, b) => { q.fillStyle = '#fffaf0'; q.fillRect(0, 0, a, b); q.strokeStyle = GOLD; q.lineWidth = b * 0.06; q.strokeRect(b * 0.05, b * 0.05, a - b * 0.1, b - b * 0.1); letter(q, d ? d.sign : 'Royal Buffet', a / 2, b * (d ? 0.38 : 0.54), a * 0.86, b * (d ? 0.46 : 0.56), { font: FONT.show, weight: 400, colour: d?.double ? '#d8392f' : '#1d1a26' }); if (d) letter(q, d.double ? `${d.kilo} kilos a bite. Double!` : `${d.kilo} kilos each`, a / 2, b * 0.77, a * 0.84, b * 0.27, { colour: '#1d1a26' }); }, { px: 90 }); m.visible = !d; menu.add(m); faces.set(d?.id ?? '', m); }
  const menuY = ty + 4.15 * k; w.add(menu, 0, menuY, tz - 0.6); for (const s of [-1, 1]) { const c = slab(0.07, 12, 0.07, GOLD, { raw: true }); c.position.set(s * SW * 0.4, SH, -0.05); menu.add(c); }
  // the butler
  const bx = half * 0.42 + 2.1 * k, bs = 2.35 * k, butler = w.extra(BUTLER, '#1d1a26', 512); butler.scale = bs; butler.place(Math.min(bx, half * 0.8), ty - 1.5 * k, tz - 1.9); butler.face = -1; butler.mood = 'idle';
  const arms = new Arms(9, 0.13 * k); w.set.add(...arms.parts);
  const lan = new THREE.Group(), glass = new THREE.MeshBasicMaterial({ color: '#ffe08a' }); { const a = slab(0.9, 0.16, 0.9, GOLD, { raw: true }), b = slab(0.9, 0.16, 0.9, GOLD, { raw: true }), c = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.34, 0.9, 10), glass), d = new THREE.Mesh(new THREE.ConeGeometry(0.62, 0.4, 4), gold), e = new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.05, 6, 14), gold); b.position.y = 1.02; c.position.y = 0.6; d.position.y = 1.36; d.rotation.y = Math.PI / 4; e.position.y = 1.7; for (const x of [-1, 1]) { const p = slab(0.08, 0.95, 0.08, GOLD, { raw: true }); p.position.set(x * 0.4, 0.1, 0.35); lan.add(p); } lan.add(a, b, c, d, e); lan.scale.setScalar(k * 0.95); } w.set.add(lan);
  const glow = new THREE.PointLight('#ffc873', 0, 60, 1.5); w.set.add(glow);
  // the light
  const hemi = w.scene.children.find((c): c is THREE.HemisphereLight => c instanceof THREE.HemisphereLight)!, whites = w.crew.group.children.map(c => (c as THREE.InstancedMesh).material as THREE.MeshStandardMaterial).filter(m => m.emissiveIntensity !== undefined && m.emissive?.getHex() === 0xffffff), sky = new THREE.Color('#0a3d30'), night = new THREE.Color('#0a0d24'), now = new THREE.Color(); w.scene.background = now;
  const H: Hall = {
    butler, arms, lamp: 1, lantern: 1, lid: 0, mats, ratio, bow: 0, aside: 0, focus: 0, swan: flying,
    serve(d) { for (const [id, m] of faces) m.visible = id === (d?.id ?? ''); for (const [id, m] of piles) m.visible = id === d?.id; },
    tidy() { for (const m of whites) m.emissiveIntensity = 0.16; },
    shoulder: v => v.set(butler.x - 0.3 * k, butler.y + 1.5 * bs, butler.z + 0.3),
  };
  let L = 1, N = 1, F = 0, tt = 0, open = 0; const v = new THREE.Vector3(), x0 = butler.x, y0 = butler.y;
  w.every(dt => {
    tt += dt; L = damp(L, H.lamp, H.lamp > L ? 9 : 14, dt); N = damp(N, H.lantern, 16, dt); w.sun.intensity = 0.14 * (1 - L) * (1 - N) + 0.03 + 2.35 * L + 0.75 * N * (1 - L); w.sun.color.set(L > 0.5 ? '#ffe9c4' : N > 0.3 ? '#ffcf8a' : '#7f9bff'); hemi.intensity = 0.1 + 0.12 * (1 - L) * (1 - N) + 1.28 * L + 0.42 * N * (1 - L); hemi.color.set(L > 0.4 ? '#ffe9d0' : '#8e95d8'); hemi.groundColor.set('#7c3a3a');
    menu.position.y = damp(menu.position.y, menuY + (H.aside ? 15 * k : 0), 3, dt); now.copy(night).lerp(sky, clamp(L + N * 0.25)); glow.intensity = N * lerp(70, 14, L); for (const m of whites) m.emissiveIntensity = lerp(0.85, 0.16, clamp(L + N * 0.6)); glass.color.set(N > 0.4 ? '#fff0b0' : '#2a2438'); (dome.material as THREE.MeshStandardMaterial).emissiveIntensity = 0.02 + 0.25 * L;
    const lit = Math.round(L * spots.length * 1.05 - 0.4); spots.forEach(([x, y, z], i) => { const on = (i * 7) % spots.length < lit; o.position.set(x, y + 0.28 * k, z); o.rotation.set(0, 0, 0); const s = on ? 1 + Math.sin(tt * 11 + i * 2.7) * 0.14 : 0.0001; o.scale.set(1, s, 1).multiplyScalar(on ? 1 : 0.0001); o.updateMatrix(); fire.setMatrixAt(i, o.matrix); }); o.scale.setScalar(1); fire.instanceMatrix.needsUpdate = true;
    open = damp(open, H.lid, 7, dt); lid.position.set(-open * 1.2 * k, ty + 0.16 + open * 2.7 * k, tz + 0.3 - open * 1.1); lid.rotation.z = open * 0.5; lid.visible = open < 0.97;
    butler.x = damp(butler.x, H.aside || x0, 5, dt); butler.y = y0 + Math.sin(tt * 1.3) * 0.05; butler.spin = damp(butler.spin, H.bow * 0.8, 6, dt); H.shoulder(v);
    // the lantern hangs from an arm of its own
    arms.begin(); const lx = butler.x + (H.aside ? 1.5 : -2.2) * k, ly = butler.y + 1.9 * bs + N * 0.7 * k + Math.sin(tt * 2) * 0.05, lz = tz + 0.9; if (!H.bow) { arms.reach(v.x, v.y, v.z, lx, ly, lz, 0.1); lan.position.set(lx, ly - 1.75 * k, lz); lan.rotation.z = Math.sin(tt * 2.2) * 0.07; } else lan.position.set(butler.x + 1.7 * k, ty, tz + 0.7); F = damp(F, H.focus ? 1 : 0, 7, dt); glow.position.set(lerp(lan.position.x, 0, F), lerp(lan.position.y + 0.8, 6.5 * sc, F), lerp(lz + 1.6, (H.focus || front) + 5.5 * sc, F)); glow.intensity *= 1 + F * 1.2;
  });
  return H;
}
