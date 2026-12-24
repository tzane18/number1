import * as THREE from 'three';
import { clamp, Rng } from '../../shared/rng';
import type { World } from '../world/world';

/**
 * Thick, wobbly, splashy custard. A small height field that carries slow heavy waves,
 * plus a pool of gobs that are thrown up by a splash and plop back in.
 */
const N = 56, RINGS = 24, SPOKES = 92, GOBS = 110;
const LOW = new THREE.Color('#f5b21c'), MID = new THREE.Color('#ffd23a'), HIGH = new THREE.Color('#ffee9c');

export class Custard {
  private h = new Float32Array(N * N); private v = new Float32Array(N * N);
  private mesh: THREE.Mesh; private pos: THREE.BufferAttribute; private nor: THREE.BufferAttribute; private col: THREE.BufferAttribute;
  private gobs: THREE.InstancedMesh; private g = new Float32Array(GOBS * 7); private at = 0; private o = new THREE.Object3D();
  private t = 0;
  /** its own dice, the same on every screen: drops make waves, and swimmers bob on them */
  private dice = new Rng(11);

  /** `size` is the radius of the dish and `level` the height of the surface at rest */
  constructor(w: World, readonly size: number, readonly level: number) {
    const count = RINGS * (SPOKES + 1), geo = new THREE.BufferGeometry(), idx: number[] = [];
    this.pos = new THREE.BufferAttribute(new Float32Array(count * 3), 3); this.nor = new THREE.BufferAttribute(new Float32Array(count * 3), 3); this.col = new THREE.BufferAttribute(new Float32Array(count * 3), 3);
    for (let r = 0; r < RINGS; r++) for (let s = 0; s <= SPOKES; s++) { const q = size * (0.02 + (0.98 * r) / (RINGS - 1)), a = (s / SPOKES) * Math.PI * 2; this.pos.setXYZ(r * (SPOKES + 1) + s, Math.cos(a) * q, level, Math.sin(a) * q); }
    for (let r = 0; r < RINGS - 1; r++) for (let s = 0; s < SPOKES; s++) { const a = r * (SPOKES + 1) + s, b = a + SPOKES + 1; idx.push(a, a + 1, b, b, a + 1, b + 1); }
    geo.setIndex(idx); geo.setAttribute('position', this.pos); geo.setAttribute('normal', this.nor); geo.setAttribute('color', this.col);
    this.mesh = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.26, metalness: 0 })); this.mesh.receiveShadow = true; this.mesh.frustumCulled = false; w.set.add(this.mesh);
    this.gobs = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 10, 8), new THREE.MeshStandardMaterial({ color: '#ffd84d', roughness: 0.25 }), GOBS); this.gobs.castShadow = true; this.gobs.frustumCulled = false; w.set.add(this.gobs);
    w.every((dt, t) => { const n = Math.min(8, Math.ceil(dt / 0.034)); for (let i = 0; i < n; i++) this.update(dt / n, t, i === n - 1); });
  }
  private cell(x: number, z: number): [number, number] { return [clamp((x / this.size) * 0.5 + 0.5, 0, 1) * (N - 1), clamp((z / this.size) * 0.5 + 0.5, 0, 1) * (N - 1)]; }
  private sample(x: number, z: number): number { const [i, j] = this.cell(x, z), a = Math.min(N - 2, i | 0), b = Math.min(N - 2, j | 0), u = i - a, q = j - b, h = this.h, k = b * N + a; return (h[k]! * (1 - u) + h[k + 1]! * u) * (1 - q) + (h[k + N]! * (1 - u) + h[k + N + 1]! * u) * q; }
  private swell(x: number, z: number) { return Math.sin(x * 0.7 + this.t * 1.1) * 0.05 + Math.sin(z * 0.9 - this.t * 0.8 + x * 0.3) * 0.045; }
  /** height of the surface here, for things that bob */
  y(x: number, z: number) { return this.level + this.sample(x, z) + this.swell(x, z); }
  /** Something heavy lands. 1 is a contestant, 0.4 a cabbage, 3 a whole cheese. */
  splash(x: number, z: number, power = 1, wide = 1) {
    const [ci, cj] = this.cell(x, z), R = (1.25 * wide * (N - 1)) / (this.size * 2);
    for (let j = Math.max(0, Math.floor(cj - R * 2.4)); j <= Math.min(N - 1, cj + R * 2.4); j++) for (let i = Math.max(0, Math.floor(ci - R * 2.4)); i <= Math.min(N - 1, ci + R * 2.4); i++) { const d = Math.hypot(i - ci, j - cj) / R; this.v[j * N + i]! += power * 6.4 * (Math.exp(-((d - 1.35) ** 2) * 4) * 0.75 - Math.exp(-d * d * 1.6)); }
    const n = Math.round(clamp(power, 0.3, 2.4) * 15), r = this.dice;
    for (let k = 0; k < n; k++) { const a = (k / n) * 6.283 + r.next() * 0.5, s = (1.4 + r.next() * 2.6) * Math.sqrt(wide), q = 0.5 * wide; this.gob(x + Math.cos(a) * q, this.level + 0.2, z + Math.sin(a) * q, Math.cos(a) * s, (4 + r.next() * 6) * Math.min(1.35, 0.6 + power * 0.4), Math.sin(a) * s, 0.1 + r.next() ** 2 * 0.28 * Math.min(1.4, 0.6 + power * 0.4)); }
  }
  gob(x: number, y: number, z: number, vx: number, vy: number, vz: number, r: number) { const i = this.at * 7; this.at = (this.at + 1) % GOBS; this.g.set([x, y, z, vx, vy, vz, r], i); }

  private update(dt: number, t: number, show: boolean) {
    this.t = t; const { h, v, g, o } = this, steps = 2, d = dt / steps;
    if (dt > 0) for (let s = 0; s < steps; s++) {
      for (let j = 1; j < N - 1; j++) for (let i = 1; i < N - 1; i++) { const k = j * N + i, lap = h[k - 1]! + h[k + 1]! + h[k - N]! + h[k + N]! - 4 * h[k]!, lv = v[k - 1]! + v[k + 1]! + v[k - N]! + v[k + N]! - 4 * v[k]!; v[k]! += (lap * 62 + lv * 6 - v[k]! * 2.3 - h[k]! * 13) * d; }
      for (let k = 0; k < h.length; k++) h[k] = clamp(h[k]! + v[k]! * d, -0.42, 0.9);
    }
    if (show) this.shape();
    for (let k = 0; k < GOBS; k++) {
      const i = k * 7, r = g[i + 6]!; if (r <= 0) { o.scale.setScalar(0); o.updateMatrix(); this.gobs.setMatrixAt(k, o.matrix); continue; }
      g[i + 4]! -= 19 * dt; for (let q = 0; q < 3; q++) g[i + q]! += g[i + 3 + q]! * dt;
      const x = g[i]!, y = g[i + 1]!, z = g[i + 2]!, sp = Math.hypot(g[i + 3]!, g[i + 4]!, g[i + 5]!), st = 1 + Math.min(0.9, sp * 0.06);
      if (y < this.level - 0.1) { g[i + 6] = 0; if (Math.hypot(x, z) < this.size) { const [a, b] = this.cell(x, z); this.v[Math.round(b) * N + Math.round(a)]! -= r * 9; } }
      o.position.set(x, y, z); o.quaternion.setFromUnitVectors(UP, V.set(g[i + 3]!, g[i + 4]!, g[i + 5]!).normalize()); o.scale.set(r / Math.sqrt(st), r * st, r / Math.sqrt(st)); o.updateMatrix(); this.gobs.setMatrixAt(k, o.matrix);
    }
    this.gobs.instanceMatrix.needsUpdate = true;
  }
  /** push the surface into the mesh */
  private shape() {
    const P = this.pos.array as Float32Array, M = this.nor.array as Float32Array, C = this.col.array as Float32Array, e = 0.35;
    for (let i = 0; i < P.length; i += 3) {
      const x = P[i]!, z = P[i + 2]!, y = this.y(x, z), nx = (this.y(x - e, z) - this.y(x + e, z)) / (2 * e), nz = (this.y(x, z - e) - this.y(x, z + e)) / (2 * e), l = Math.hypot(nx, 1, nz);
      P[i + 1] = y; M[i] = nx / l; M[i + 1] = 1 / l; M[i + 2] = nz / l;
      const u = clamp((y - this.level) * 2.4 + 0.5 - nz * 0.35), a = u < 0.5 ? LOW : MID, b = u < 0.5 ? MID : HIGH, f = u < 0.5 ? u * 2 : u * 2 - 1;
      C[i] = a.r + (b.r - a.r) * f; C[i + 1] = a.g + (b.g - a.g) * f; C[i + 2] = a.b + (b.b - a.b) * f;
    }
    this.pos.needsUpdate = this.nor.needsUpdate = this.col.needsUpdate = true;
  }
}
const UP = new THREE.Vector3(0, 1, 0), V = new THREE.Vector3();
