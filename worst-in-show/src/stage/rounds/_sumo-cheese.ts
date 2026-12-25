import * as THREE from 'three';
import { clamp } from '../../shared/rng';
import { paint } from '../world/kit';

/**
 * An edible arena. The edge is a list of radii, one for each direction, so any number of bites can be
 * taken out of it and "am I still on the cheese" stays a single comparison. It may also have real holes
 * to fall through, and patches of mould that hold on to your shoes.
 */
export interface Sort { top: string; side: string; rind: string; hole: string; inside: string; /** the holes down the side */ pock?: string; /** how much it shines */ rough?: number; /** no holes painted on the side */ waxed?: boolean; /** strings of melted cheese over the edge */ drips?: boolean }
/** the plain visit: a different cheese each time one is finished */
export const CHEESES: Sort[] = [
  { top: '#f7c93f', side: '#e8a92c', rind: '#fff0b8', hole: '#dd9f22', inside: '#ffe58c' },
  { top: '#ffd766', side: '#d2312e', rind: '#e8453c', hole: '#f0bd45', inside: '#ffe9a3', waxed: true },
  { top: '#ff9d3a', side: '#8d5a33', rind: '#c39561', hole: '#ea7f1e', inside: '#ffb765', waxed: true },
  { top: '#fff1cf', side: '#3f7fc4', rind: '#6ea6e0', hole: '#f3dfae', inside: '#fff8e6', waxed: true },
  { top: '#e6e39c', side: '#4f8f4a', rind: '#7db36a', hole: '#d2d082', inside: '#f3f0bd', waxed: true },
];
export const SPECIAL: Record<string, Sort> = {
  swiss: { top: '#ffe272', side: '#f2bd3c', rind: '#fff3bd', hole: '#efc94e', inside: '#fff0a8' },
  blue: { top: '#fbf6e6', side: '#e3d9bd', rind: '#c3ccd6', hole: '#d5d6cf', inside: '#fffaf0', pock: '#6f9bd6' },
  fondue: { top: '#ffbf2e', side: '#f59a1a', rind: '#ffd65c', hole: '#ffd15e', inside: '#ffc04a', rough: 0.22, drips: true },
};
const N = 240, TAU = Math.PI * 2;
/** a mouthful: a circle of radius b, c away from the middle, in direction a. With `ring` set it is everything further out than that */
export interface Bite { a: number; c: number; b: number; ring?: number }
export interface Spot { x: number; z: number; r: number }

const wobble = (a: number, ph: number) => Math.sin(a * 5 + ph) * 0.12 + Math.sin(a * 9 - ph * 2) * 0.07;

export class Cheese {
  readonly group = new THREE.Group();
  private r = new Float32Array(N); private raw = new Uint8Array(N); private was: Float32Array | null = null;
  private zone: THREE.Mesh[] = []; private body: THREE.Object3D[] = [];
  holes: Spot[]; readonly mould: Spot[];
  constructor(readonly R: number, readonly deep: number, readonly sort: Sort, o: { holes?: Spot[]; mould?: Spot[] } = {}) { this.r.fill(R); this.holes = o.holes ?? []; this.mould = o.mould ?? []; this.build(); }

  /** how far the cheese reaches in this direction */
  edge(a: number): number { const k = ((((a / TAU) % 1) + 1) % 1) * N, i = Math.floor(k) % N, f = k - Math.floor(k); return this.r[i]! * (1 - f) + this.r[(i + 1) % N]! * f; }
  /** distance from here to the outer edge, negative once you are over it */
  rim(x: number, z: number) { return this.edge(Math.atan2(z, x)) - Math.hypot(x, z); }
  /** distance to the nearest place where there is no cheese, negative when you are there */
  room(x: number, z: number) { let d = this.rim(x, z); for (const h of this.holes) d = Math.min(d, Math.hypot(x - h.x, z - h.z) - h.r); return d; }
  /** the hole that is under these feet */
  hole(x: number, z: number): Spot | undefined { return this.holes.find(h => Math.hypot(x - h.x, z - h.z) < h.r); }
  sticky(x: number, z: number) { return this.mould.some(h => Math.hypot(x - h.x, z - h.z) < h.r); }
  /** would this bite take the ground from under these feet? */
  inBite(b: Bite, x: number, z: number) { const p = Math.hypot(x, z); return p > this.after(b, Math.atan2(z, x)) - 0.1; }
  private after(b: Bite, a: number): number {
    if (b.ring) return Math.max(0.6, b.ring + wobble(a, b.a));
    const d = Math.atan2(Math.sin(a - b.a), Math.cos(a - b.a)); if (Math.abs(d) > 1.5) return Infinity; const s = (b.c * Math.sin(d)) / b.b; if (Math.abs(s) >= 1) return Infinity; return Math.max(0.6, b.c * Math.cos(d) - b.b * Math.sqrt(1 - s * s) + 0.26 * Math.abs(Math.sin(Math.asin(s) * 4)));
  }

  /** paint a warning on the part that is about to go */
  warn(b: Bite) {
    const pos: number[] = [], idx: number[] = [], dash: number[] = [];
    for (let i = 0; i <= N; i++) { const a = (i / N) * TAU, o = this.edge(a), n = Math.min(o, this.after(b, a)); for (const q of [n, o]) pos.push(Math.cos(a) * q, 0.035, Math.sin(a) * q); if (i < N && n < o - 0.02) { const k = i * 2; idx.push(k, k + 2, k + 1, k + 1, k + 2, k + 3); if (i % 6 < 4) { const a1 = ((i + 1) / N) * TAU, n1 = Math.min(this.edge(a1), this.after(b, a1)); for (const [an, q] of [[a, n - 0.1], [a, n + 0.1], [a1, n1 - 0.1], [a1, n1 + 0.1]] as const) dash.push(Math.cos(an) * q, 0.05, Math.sin(an) * q); } } }
    const make = (p: number[], ix: number[], m: THREE.Material) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setIndex(ix); const o = new THREE.Mesh(g, m); this.group.add(o); this.zone.push(o); return o; };
    make(pos, idx, new THREE.MeshBasicMaterial({ color: '#f01f1f', transparent: true, opacity: 0.4, side: THREE.DoubleSide, depthWrite: false }));
    const di: number[] = []; for (let k = 0; k < dash.length / 3; k += 4) di.push(k, k + 1, k + 2, k + 1, k + 3, k + 2);
    make(dash, di, new THREE.MeshBasicMaterial({ color: '#fffaf0', side: THREE.DoubleSide }));
  }
  /** make the warning throb. `k` 0..1 is how urgent it is */
  throb(t: number, k: number) { const m = this.zone; for (let i = 0; i < m.length; i += 2) (m[i]!.material as THREE.MeshBasicMaterial).opacity = 0.46 + (0.5 + 0.5 * Math.sin(t * (6 + k * 10))) * (0.22 + 0.2 * k); }
  calm() { for (const o of this.zone) { o.geometry.dispose(); (o.material as THREE.Material).dispose(); o.removeFromParent(); } this.zone = []; }
  bite(b: Bite) { for (let i = 0; i < N; i++) { const n = this.after(b, (i / N) * TAU); if (n < this.r[i]!) { this.r[i] = n; this.raw[i] = 1; } } this.tidy(); this.build(); }
  /** let the outside sag away. Call with k from 0 to 1 */
  melt(b: Bite, k: number) { this.was ??= this.r.slice(); for (let i = 0; i < N; i++) { const n = this.after(b, (i / N) * TAU), w = this.was[i]!; if (n < w) this.r[i] = w + (n - w) * k; } if (k >= 1) { this.was = null; this.tidy(); } this.build(); }
  /** a hole that has met the edge is part of the edge */
  private tidy() { this.holes = this.holes.filter(h => this.rim(h.x, h.z) > h.r + 0.12); }

  private build() {
    for (const o of this.body) { (o as THREE.Mesh).geometry.dispose(); o.removeFromParent(); } this.body = [];
    const { r, raw, sort: s, deep } = this;
    const mesh = (p: number[], ix: number[], hex: string) => { if (!ix.length) return; const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); const uv: number[] = []; for (let i = 0; i < p.length; i += 3) uv.push(p[i]! + p[i + 2]! * 0.3, p[i + 2]! + p[i + 1]!); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(ix); g.computeVertexNormals(); const m = new THREE.Mesh(g, paint(hex, s.rough)); m.castShadow = m.receiveShadow = true; this.group.add(m); this.body.push(m); };
    const top: number[] = [], ti: number[] = [], old: number[] = [], oi: number[] = [], cut: number[] = [], ci: number[] = [], rim: number[] = [], ri: number[] = [];
    const ring: THREE.Vector2[] = [];
    for (let i = 0; i < N; i++) {
      const a = (i / N) * TAU, b = ((i + 1) / N) * TAU, j = (i + 1) % N, p = r[i]!, q = r[j]!, ca = Math.cos(a), sa = Math.sin(a), cb = Math.cos(b), sb = Math.sin(b), bitten = !!(raw[i] || raw[j]);
      ring.push(new THREE.Vector2(ca * p, sa * p));
      const w = bitten ? cut : old, wi = bitten ? ci : oi, k = w.length / 3; w.push(ca * p, 0, sa * p, cb * q, 0, sb * q, ca * p, -deep, sa * p, cb * q, -deep, sb * q); wi.push(k, k + 1, k + 2, k + 1, k + 3, k + 2);
      if (!bitten) { const e = rim.length / 3; for (const [d, y] of [[-0.34, 0.005], [-0.2, 0.1], [0, 0.09], [0.05, -0.1]] as const) rim.push(ca * (p + d), y, sa * (p + d), cb * (q + d), y, sb * (q + d)); for (let z = 0; z < 3; z++) { const h = e + z * 2; ri.push(h, h + 1, h + 2, h + 1, h + 3, h + 2); } }
    }
    // the top, with real holes in it
    const M = 28, wells = this.holes.map(h => Array.from({ length: M }, (_, i) => { const a = -(i / M) * TAU; return new THREE.Vector2(h.x + Math.cos(a) * h.r, h.z + Math.sin(a) * h.r); }));
    for (const v of [...ring, ...wells.flat()]) top.push(v.x, 0, v.y);
    for (const f of THREE.ShapeUtils.triangulateShape(ring, wells)) ti.push(f[0]!, f[2]!, f[1]!);
    mesh(top, ti, s.top); mesh(old, oi, s.side); mesh(cut, ci, s.inside); mesh(rim, ri, s.rind);
    if (this.holes.length) {
      const wall: number[] = [], wi: number[] = [], pit: number[] = [], pi: number[] = [], lip: number[] = [], li: number[] = [];
      for (const h of this.holes) for (let i = 0; i < M; i++) {
        const a = (i / M) * TAU, b = ((i + 1) / M) * TAU, at = (q: number, t: number, y: number) => [h.x + Math.cos(t) * q, y, h.z + Math.sin(t) * q];
        const k = wall.length / 3; wall.push(...at(h.r, a, 0), ...at(h.r, b, 0), ...at(h.r * 0.94, a, -0.75), ...at(h.r * 0.94, b, -0.75)); wi.push(k, k + 2, k + 1, k + 1, k + 2, k + 3);
        const p = pit.length / 3; pit.push(h.x, -0.75, h.z, ...at(h.r * 0.95, a, -0.75), ...at(h.r * 0.95, b, -0.75)); pi.push(p, p + 2, p + 1);
        const l = lip.length / 3; lip.push(...at(h.r + 0.02, a, 0.02), ...at(h.r + 0.02, b, 0.02), ...at(h.r + 0.16, a, 0.02), ...at(h.r + 0.16, b, 0.02)); li.push(l, l + 1, l + 2, l + 1, l + 3, l + 2);
      }
      mesh(wall, wi, '#c98412'); mesh(pit, pi, '#4a2607'); mesh(lip, li, s.rind);
    }
    // freckles on top and little holes down the side, each kind in one piece
    const flat: number[] = [], fi: number[] = [], side: number[] = [], si: number[] = [], sideIn: number[] = [], sii: number[] = [];
    const dot = (p: number[], ix: number[], n: number, at: (a: number) => [number, number, number], c: [number, number, number]) => { const k = p.length / 3; p.push(...c); for (let i = 0; i < n; i++) p.push(...at((i / n) * TAU)); for (let i = 0; i < n; i++) ix.push(k, k + 1 + ((i + 1) % n), k + 1 + i); };
    for (let i = 0; i < 22; i++) { const a = i * 2.4 + 0.5, q = Math.sqrt((i + 0.8) / 22) * this.R * 0.92, z = (0.15 + ((i * 7) % 5) * 0.08) * (this.R / 6), x = Math.cos(a) * q, y = Math.sin(a) * q; if (this.room(x, y) < z + 0.4 || this.mould.some(m => Math.hypot(m.x - x, m.z - y) < m.r + z)) continue; dot(flat, fi, 18, t => [x + Math.cos(t) * z, 0.012, y + Math.sin(t) * z], [x, 0.012, y]); }
    for (let i = 0; i < 44; i++) { const a = (i / 44) * TAU, k = Math.round((i / 44) * N) % N, inside = !!(raw[k] && raw[(k + 3) % N] && raw[(k + N - 3) % N]); if ((s.waxed || s.drips) && !inside) continue; const p = this.edge(a), z = (0.1 + ((i * 5) % 4) * 0.07) * clamp(this.R / 6, 0.8, 1.3), g0 = this.edge(a + 0.02), g1 = this.edge(a - 0.02), n = Math.atan2((g0 - g1) / 0.04, p); if (Math.abs(n) > 1) continue; const yaw = Math.PI / 2 - a + n, cx = Math.cos(a) * p + Math.sin(yaw) * 0.03, cz = Math.sin(a) * p + Math.cos(yaw) * 0.03, cy = -0.45 - ((i * 3) % 5) * 0.3; dot(inside ? sideIn : side, inside ? sii : si, 14, t => [cx + Math.cos(-t) * z * Math.cos(yaw), cy + Math.sin(-t) * z, cz - Math.cos(-t) * z * Math.sin(yaw)], [cx, cy, cz]); }
    mesh(flat, fi, s.hole); mesh(side, si, s.pock ?? '#cf8f1c'); mesh(sideIn, sii, s.hole);
    // mould: a dark furry edge, a bright middle, and blooms of its own
    if (this.mould.length) {
      const out: number[] = [], oi2: number[] = [], mid: number[] = [], mi: number[] = [], pale: number[] = [], pi: number[] = [], safe = (x: number, z: number) => { const d = Math.hypot(x, z), e = this.edge(Math.atan2(z, x)) - 0.05, k = d > e ? e / d : 1; return [x * k, z * k] as const; };
      this.mould.forEach((m, q) => {
        const blob = (p: number[], ix: number[], size: number, y: number, rough: number) => { const c = safe(m.x, m.z); dot(p, ix, 40, t => { const e = m.r * size * (1 + Math.sin(t * 7 + q) * rough + Math.sin(t * 13 + q * 3) * rough * 0.6), [x, z] = safe(m.x + Math.cos(t) * e, m.z + Math.sin(t) * e); return [x, y, z]; }, [c[0], y, c[1]]); };
        blob(out, oi2, 1.04, 0.016, 0.06); blob(mid, mi, 0.8, 0.024, 0.08);
        for (let i = 0; i < 6; i++) { const a = i * 2.2 + q, d = m.r * (0.2 + (i % 3) * 0.19), z = m.r * (0.07 + (i % 2) * 0.05), [x, y] = safe(m.x + Math.cos(a) * d, m.z + Math.sin(a) * d); dot(pale, pi, 10, t => [x + Math.cos(t) * z, 0.032, y + Math.sin(t) * z], [x, 0.032, y]); }
      });
      mesh(out, oi2, '#27549c'); mesh(mid, mi, '#4a86d8'); mesh(pale, pi, '#a9d2f2');
    }
    // strings of melted cheese
    if (s.drips) {
      const n = 46, inst = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 10, 8), paint(s.rind, s.rough), n), o = new THREE.Object3D();
      for (let i = 0; i < n; i++) { const a = ((i + 0.3 * Math.sin(i * 7)) / n) * TAU, p = this.edge(a), l = 0.35 + (0.5 + 0.5 * Math.sin(i * 12.9)) * 0.85; o.position.set(Math.cos(a) * (p + 0.02), 0.02 - l * 0.8, Math.sin(a) * (p + 0.02)); o.scale.set(0.2 + (i % 3) * 0.05, l, 0.2 + (i % 3) * 0.05); o.updateMatrix(); inst.setMatrixAt(i, o.matrix); }
      inst.castShadow = true; inst.frustumCulled = false; this.group.add(inst); this.body.push(inst);
    }
  }
  dispose() { this.calm(); for (const o of this.body) (o as THREE.Mesh).geometry.dispose(); this.group.removeFromParent(); }
}
