import * as THREE from 'three';
import { clamp } from '../../shared/rng';
import { paint } from '../world/kit';

/**
 * An edible arena. The edge is a list of radii, one for each direction, so any number of bites can be
 * taken out of it and "am I still on the cheese" stays a single comparison.
 */
export interface Sort { top: string; side: string; rind: string; hole: string; inside: string; veins?: boolean }
export const CHEESES: Sort[] = [
  { top: '#f7c93f', side: '#e8a92c', rind: '#fff0b8', hole: '#dd9f22', inside: '#ffe58c' },
  { top: '#ffd766', side: '#d2312e', rind: '#e8453c', hole: '#f0bd45', inside: '#ffe9a3' },
  { top: '#f6efd8', side: '#d9c79c', rind: '#cbb88c', hole: '#5f83b8', inside: '#fffaf0', veins: true },
];
const N = 240, TAU = Math.PI * 2;
export interface Bite { a: number; c: number; b: number }

export class Cheese {
  readonly group = new THREE.Group();
  private r = new Float32Array(N); private raw = new Uint8Array(N);
  private zone: THREE.Mesh[] = []; private body: THREE.Object3D[] = [];
  constructor(readonly R: number, readonly deep: number, readonly sort: Sort) { this.r.fill(R); this.build(); }

  /** how far the cheese reaches in this direction */
  edge(a: number): number { const k = ((((a / TAU) % 1) + 1) % 1) * N, i = Math.floor(k) % N, f = k - Math.floor(k); return this.r[i]! * (1 - f) + this.r[(i + 1) % N]! * f; }
  /** distance from here to the edge, negative once you are over it */
  room(x: number, z: number) { return this.edge(Math.atan2(z, x)) - Math.hypot(x, z); }
  /** would this bite take the ground from under these feet? */
  inBite(b: Bite, x: number, z: number) { const p = Math.hypot(x, z); return p > this.after(b, Math.atan2(z, x)) - 0.1; }
  private after(b: Bite, a: number): number { const d = Math.atan2(Math.sin(a - b.a), Math.cos(a - b.a)); if (Math.abs(d) > 1.5) return Infinity; const s = (b.c * Math.sin(d)) / b.b; if (Math.abs(s) >= 1) return Infinity; return Math.max(0.6, b.c * Math.cos(d) - b.b * Math.sqrt(1 - s * s) + 0.26 * Math.abs(Math.sin(Math.asin(s) * 4))); }

  /** paint a warning on the part that is about to be eaten */
  warn(b: Bite) {
    const pos: number[] = [], idx: number[] = [], dash: number[] = [];
    for (let i = 0; i <= N; i++) { const a = (i / N) * TAU, o = this.edge(a), n = Math.min(o, this.after(b, a)); for (const q of [n, o]) pos.push(Math.cos(a) * q, 0.035, Math.sin(a) * q); if (i < N && n < o - 0.02) { const k = i * 2; idx.push(k, k + 2, k + 1, k + 1, k + 2, k + 3); if (i % 6 < 4) { const a1 = ((i + 1) / N) * TAU, n1 = Math.min(this.edge(a1), this.after(b, a1)), at = dash.length / 3; for (const [an, q] of [[a, n - 0.1], [a, n + 0.1], [a1, n1 - 0.1], [a1, n1 + 0.1]] as const) dash.push(Math.cos(an) * q, 0.05, Math.sin(an) * q); void at; } } }
    const make = (p: number[], ix: number[], m: THREE.Material) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setIndex(ix); const o = new THREE.Mesh(g, m); this.group.add(o); this.zone.push(o); return o; };
    make(pos, idx, new THREE.MeshBasicMaterial({ color: '#f01f1f', transparent: true, opacity: 0.4, side: THREE.DoubleSide, depthWrite: false }));
    const di: number[] = []; for (let k = 0; k < dash.length / 3; k += 4) di.push(k, k + 1, k + 2, k + 1, k + 3, k + 2);
    make(dash, di, new THREE.MeshBasicMaterial({ color: '#fffaf0', side: THREE.DoubleSide }));
  }
  /** make the warning throb. `k` 0..1 is how urgent it is */
  throb(t: number, k: number) { const m = this.zone; for (let i = 0; i < m.length; i += 2) (m[i]!.material as THREE.MeshBasicMaterial).opacity = 0.46 + (0.5 + 0.5 * Math.sin(t * (6 + k * 10))) * (0.22 + 0.2 * k); }
  calm() { for (const o of this.zone) { o.geometry.dispose(); (o.material as THREE.Material).dispose(); o.removeFromParent(); } this.zone = []; }
  bite(b: Bite) { for (let i = 0; i < N; i++) { const n = this.after(b, (i / N) * TAU); if (n < this.r[i]!) { this.r[i] = n; this.raw[i] = 1; } } this.build(); }

  private build() {
    for (const o of this.body) { (o as THREE.Mesh).geometry.dispose(); o.removeFromParent(); } this.body = [];
    const { r, raw, sort: s, deep } = this;
    const mesh = (p: number[], ix: number[], hex: string) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); const uv: number[] = []; for (let i = 0; i < p.length; i += 3) uv.push(p[i]! + p[i + 2]! * 0.3, p[i + 2]! + p[i + 1]!); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(ix); g.computeVertexNormals(); const m = new THREE.Mesh(g, paint(hex)); m.castShadow = m.receiveShadow = true; this.group.add(m); this.body.push(m); };
    const top: number[] = [0, 0, 0], ti: number[] = [], old: number[] = [], oi: number[] = [], cut: number[] = [], ci: number[] = [], rim: number[] = [], ri: number[] = [];
    for (let i = 0; i < N; i++) {
      const a = (i / N) * TAU, b = ((i + 1) / N) * TAU, j = (i + 1) % N, p = r[i]!, q = r[j]!, ca = Math.cos(a), sa = Math.sin(a), cb = Math.cos(b), sb = Math.sin(b), bitten = !!(raw[i] || raw[j]);
      top.push(ca * p, 0, sa * p); ti.push(0, 1 + j, 1 + i);
      const w = bitten ? cut : old, wi = bitten ? ci : oi, k = w.length / 3; w.push(ca * p, 0, sa * p, cb * q, 0, sb * q, ca * p, -deep, sa * p, cb * q, -deep, sb * q); wi.push(k, k + 1, k + 2, k + 1, k + 3, k + 2);
      if (!bitten) { const e = rim.length / 3; for (const [d, y] of [[-0.34, 0.005], [-0.2, 0.1], [0, 0.09], [0.05, -0.1]] as const) rim.push(ca * (p + d), y, sa * (p + d), cb * (q + d), y, sb * (q + d)); for (let z = 0; z < 3; z++) { const h = e + z * 2; ri.push(h, h + 1, h + 2, h + 1, h + 3, h + 2); } }
    }
    mesh(top, ti, s.top); if (oi.length) mesh(old, oi, s.side); if (ci.length) mesh(cut, ci, s.inside); if (ri.length) mesh(rim, ri, s.rind);
    // holes, or the blue bits of a very old cheese
    const spot = (g: THREE.BufferGeometry, x: number, y: number, z: number, flat: boolean, yaw = 0, hex = s.hole) => { const m = new THREE.Mesh(g, paint(hex)); if (flat) m.rotation.set(-Math.PI / 2, 0, yaw); else m.rotation.y = yaw; m.position.set(x, y, z); m.receiveShadow = true; this.group.add(m); this.body.push(m); };
    for (let i = 0; i < 22; i++) { const a = i * 2.4 + 0.5, q = Math.sqrt((i + 0.8) / 22) * this.R * 0.92, z = (0.15 + ((i * 7) % 5) * 0.08) * (this.R / 6), x = Math.cos(a) * q, y = Math.sin(a) * q; if (this.room(x, y) < z + 0.4) continue; const g = new THREE.CircleGeometry(z, s.veins ? 5 : 20); if (s.veins) g.scale(2.1, 0.55, 1); spot(g, x, 0.012, y, true, s.veins ? i * 1.3 : 0); }
    for (let i = 0; i < 44; i++) { const a = (i / 44) * TAU, k = Math.round((i / 44) * N) % N, inside = raw[k] && raw[(k + 3) % N] && raw[(k + N - 3) % N]; if (s.side === '#d2312e' && !inside) continue; const p = this.edge(a), z = (0.1 + ((i * 5) % 4) * 0.07) * clamp(this.R / 6, 0.8, 1.3), g0 = this.edge(a + 0.02), g1 = this.edge(a - 0.02), n = Math.atan2((g0 - g1) / 0.04, p); if (Math.abs(n) > 1) continue; const yaw = Math.PI / 2 - a + n; spot(new THREE.CircleGeometry(z, s.veins ? 6 : 16), Math.cos(a) * p + Math.sin(yaw) * 0.03, -0.45 - ((i * 3) % 5) * 0.3, Math.sin(a) * p + Math.cos(yaw) * 0.03, false, yaw, inside ? s.hole : s.veins ? '#c4ae7d' : '#cf8f1c'); }
  }
  dispose() { this.calm(); for (const o of this.body) (o as THREE.Mesh).geometry.dispose(); this.group.removeFromParent(); }
}
