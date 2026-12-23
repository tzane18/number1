import * as THREE from 'three';
import type { Game } from '../game';
import type { Puppet } from '../world/puppet';

/**
 * Proper dancing. A puppet's own moods only know running and waving, so this takes hold of the four noodle
 * tips (feet and gloves) and puts them where the choreographer wants them. Let go and the mood takes over again.
 */
interface P3 { x: number; y: number; z: number }
/** how long the legs are when they are dancing on stilts */
export const STILT = 1.62, LEG = 0.62;
interface Guts { tips: P3[]; hip: number; bodyPoint(x: number, y: number, out: P3): P3 }
export type Move = 'kick' | 'twirl' | 'bump' | 'jazz' | 'chicken' | 'splits' | 'duck';
export const NAMES: Record<Move, string> = { kick: 'Kick!', twirl: 'Twirl!', bump: 'Bump!', jazz: 'Jazz hands!', chicken: 'The chicken!', splits: 'The splits!', duck: 'Duck!' };

export class Limbs {
  /** 0 the puppet does as it likes, 1 the pose has every limb */ w = 0;
  move: Move = 'kick'; side = 1; t = 9; hold = 0.3; /** 0..1 how badly this is going */ off = 0;
  /** what the pose does to the whole body */ dx = 0; dy = 0; tilt = 0; spin = 0;
  private to: P3[] = [0, 1, 2, 3].map(() => ({ x: 0, y: 0, z: 0 }));
  constructor(readonly u: Puppet) {
    const o = this as Limbs, tips = [0, 1, 2, 3].map(i => {
      const r: P3 = { x: 0, y: 0, z: 0 }, q = {} as P3;
      for (const k of ['x', 'y', 'z'] as const) Object.defineProperty(q, k, { get: () => r[k] + (o.to[i]![k] - r[k]) * o.w, set: (v: number) => { r[k] = v; } });
      return q;
    });
    (u as unknown as Guts).tips = tips;
  }
  strike(move: Move, side: number, hold: number, off = 0) { this.move = move; this.side = side; this.hold = hold; this.t = 0; this.off = off; if (move === 'twirl') this.spin += Math.PI * 2 * (off > 0.6 ? 3 : 1) * side; this.u.punch(move === 'duck' || move === 'splits' ? -0.34 : 0.2); }
  release() { this.t = 9; this.w = 0; this.dx = this.dy = this.tilt = 0; }
  /** `reach` is a longer or shorter leg, from the shape they drew */
  update(dt: number, reach = 1) {
    this.t += dt; const u = this.u, t = this.t, k = t < this.hold ? Math.min(1, 0.55 + t * 9) : Math.max(0, 1 - (t - this.hold) / 0.16), s = this.side, W = u.w / 2, H = u.h, more = u.legLen - LEG, hip = u.legLen * 0.86, to = this.to, wob = Math.sin(t * 34) * this.off * 0.22;
    this.w = k; this.dx = this.dy = this.tilt = 0; if (k <= 0) return;
    const L = u.cut.legs, A = u.cut.arms, set = (i: number, x: number, y: number, z = 0.2) => { const q = to[i]!; q.x = x; q.y = y; q.z = z; };
    const lx = (i: number) => (L[i]!.x - 0.5) * u.w, ax = (i: number) => (A[i]!.x - 0.5) * u.w, ay = (i: number) => hip + A[i]!.y * H, out = (i: number) => (i ? 1 : -1);
    const feet = (wide: number, y = 0.06) => { for (const i of [0, 1]) set(i, lx(i) * 1.05 + out(i) * wide, y, 0.12 * out(i)); };
    const hands = (x: number, y: number, z = 0.2) => { for (const i of [0, 1]) set(2 + i, ax(i) + out(i) * x, ay(i) + y, z); };
    switch (this.move) {
      case 'kick': { feet(0.02); const i = s > 0 ? 1 : 0; set(i, s * (W * 0.55 + 0.78 * reach + more * 0.72), hip + H * 0.62 * reach + 0.12 + wob, 0.42); hands(0.52, 0.12); this.tilt = s * 0.17; this.dy = 0.05; break; }
      case 'twirl': { feet(0); const i = s > 0 ? 1 : 0; set(i, lx(1 - i) * 0.6, 0.42, 0.2); for (const j of [0, 1]) set(2 + j, out(j) * (0.14 + wob), hip + H + 0.42 * reach, 0.1); this.dy = 0.16 + Math.sin(Math.min(1, t * 4) * Math.PI) * 0.3; break; }
      case 'bump': { feet(0.16); set(s > 0 ? 1 : 0, lx(s > 0 ? 1 : 0) + s * 0.05, 0.16); hands(0.06, -0.3, 0.3); set(s > 0 ? 2 : 3, ax(s > 0 ? 0 : 1) - s * 0.3, ay(0) + 0.62); this.dx = s * 0.36; this.tilt = s * 0.3; break; }
      case 'jazz': { feet(0.42 * reach); for (const j of [0, 1]) set(2 + j, ax(j) + out(j) * (0.62 + Math.sin(t * 46 + j) * 0.07), ay(j) + 0.42 + Math.cos(t * 41 + j * 2) * 0.07 + wob, 0.35); this.dy = -0.1; break; }
      case 'chicken': { const f = Math.abs(Math.sin(t * 13)); feet(0.2); for (const j of [0, 1]) set(2 + j, ax(j) + out(j) * (0.2 + f * 0.24), ay(j) - 0.12 + f * 0.42, 0.25); this.dy = -0.1 - (1 - f) * 0.12; this.tilt = Math.sin(t * 13) * 0.13 * s; for (const j of [0, 1]) to[j]!.y += 0.1 + (1 - f) * 0.12; break; }
      case 'splits': { this.dy = -0.44 - more * 0.8; feet(0.95 * reach + more * 0.9, 0.06 - this.dy); hands(0.3, 0.52); break; }
      case 'duck': { this.dy = -0.36 - more * 0.75; feet(0.24, 0.06 - this.dy); for (const j of [0, 1]) set(2 + j, out(j) * 0.2, hip + H * 0.86, 0.35); break; }
    }
    this.dx *= k * u.scale; this.dy *= k * u.scale; this.tilt *= k;
  }
}

/** Where the tilting feet put a body that is falling over sideways: `th` radians, positive falls to the left. */
export function tip(u: Puppet, x: number, y: number, th: number) {
  const P = (u.legLen * 0.86 + u.h * 0.42) * u.scale, lie = Math.abs(Math.sin(th)) * u.w * 0.36 * u.scale;
  u.x = x - P * Math.sin(th); u.y = y + P * (Math.cos(th) - 1) + lie; u.spin = th;
}

interface Hat { u: Puppet; nx: number; on: boolean; x: number; y: number; z: number; vx: number; vy: number; r: number; vr: number; floor: number; k: number }
/** A top hat for everybody, all in one draw call. Hats come off when their owners go over. */
export class Hats {
  readonly list = new Map<Puppet, Hat>(); private m: THREE.InstancedMesh; private o = new THREE.Object3D(); private replaying: () => boolean; private a: P3 = { x: 0, y: 0, z: 0 }; private b: P3 = { x: 0, y: 0, z: 0 };
  constructor(g: Game, max: number) {
    this.replaying = () => g.world.replaying; // the tape knows nothing about hats, so there everybody is properly dressed
    const pts = [[0, 0.46], [0.235, 0.46], [0.25, 0.44], [0.208, 0.16], [0.214, 0.16], [0.212, 0.04], [0.206, 0.04], [0.4, 0.05], [0.42, 0.02], [0.4, 0], [0, 0]].map(([x, y]) => new THREE.Vector2(x, y)), geo = new THREE.LatheGeometry(pts, 20), col = new Float32Array(geo.attributes.position!.count * 3), c = new THREE.Color();
    const p = geo.attributes.position as THREE.BufferAttribute; for (let i = 0; i < p.count; i++) { const j = i % pts.length; c.set(j === 4 || j === 5 ? '#ffc61a' : '#2f2a3d'); col.set([c.r, c.g, c.b], i * 3); } geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    this.m = new THREE.InstancedMesh(geo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55, side: THREE.DoubleSide }), max); this.m.castShadow = false; this.m.frustumCulled = false; g.world.set.add(this.m); g.world.every(dt => this.tick(dt));
  }
  wear(u: Puppet) { let n = 0.5, y = -1; for (const h of u.cut.hull) if (h.y > y) { y = h.y; n = h.x; } let sum = 0, k = 0; for (const h of u.cut.hull) if (h.y > y - 0.05) { sum += h.x; k++; } this.list.set(u, { u, nx: k ? sum / k : n, on: true, x: 0, y: 0, z: 0, vx: 0, vy: 0, r: 0, vr: 0, floor: 0, k: 1 }); }
  /** off it comes */
  toss(u: Puppet, vx: number, vy = 7) { const h = this.list.get(u); if (!h || !h.on) return; h.on = false; h.vx = vx; h.vy = vy; h.vr = -vx * 2.2; h.floor = u.y; }
  back(u: Puppet) { const h = this.list.get(u); if (h && !h.on) { h.on = true; h.k = 0; } }
  private tick(dt: number) {
    let i = 0; const tidy = this.replaying();
    for (const h of this.list.values()) {
      const u = h.u, q = u as unknown as Guts; if (!u.visible) continue;
      if (h.on || tidy) { q.bodyPoint(h.nx, 0.985, this.a); u.toWorld(this.a.x, this.a.y + q.hip, 0.02, this.b); h.x = this.b.x; h.y = this.b.y; h.z = this.b.z; h.r = u.spin - 0.12; h.k = Math.min(1, h.k + dt * 5); }
      else { h.vy -= 20 * dt; h.x += h.vx * dt; h.y += h.vy * dt; h.r += h.vr * dt; h.z += dt * 0.6; if (h.y < h.floor + 0.05 && h.vy < 0) { h.y = h.floor + 0.05; h.vy *= -0.4; h.vx *= 0.5; h.vr *= 0.4; } }
      const s = u.scale * 0.98 * (h.k < 1 ? Math.sin(h.k * 2) * 1.09 : 1); this.o.position.set(h.x, h.y, h.z); this.o.rotation.set(0.12, 0, h.r); this.o.scale.setScalar(Math.max(0.01, s)); this.o.updateMatrix(); this.m.setMatrixAt(i++, this.o.matrix);
    }
    this.m.count = i; this.m.instanceMatrix.needsUpdate = true;
  }
}
