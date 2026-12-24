import * as THREE from 'three';
import { clamp, lerp } from '../../shared/rng';
import type { Game } from '../game';
import type { Player } from '../players';
import { paint } from '../world/kit';
import type { Puppet } from '../world/puppet';

/**
 * Turns an ordinary contestant into a balloon.
 *
 * How full somebody is lives in one number only, `puppet.scale`, because that is what the replay tape
 * remembers: scale at rest is `sc`, full to the brim is `sc * (1 + GROW)`, and anything smaller than `sc`
 * is the limp little rag that is left after a bang. Everything else (swollen belly, cheeks, long legs,
 * pink face) is worked out from it every time the puppet is drawn, so a replay swells and bursts as well.
 */
export const GROW = 0.24;
const RAG = 0.44, LEGS = 0.62;

interface P3 { x: number; y: number; z: number }
interface Guts { bodyPoint(nx: number, ny: number, out: P3): P3; hip: number; yaw: number }

export class Balloon {
  /** 0..1, how close to the bang, for the colour. Only the live show sets this */
  pink = 0;
  private w0: number; private h0: number; private pos: THREE.BufferAttribute; private base: Float32Array; private drawn = -9; private eyes: { x: number; y: number; r: number }[];

  /** `cheeks` is one mesh for the whole company, two places in it belong to number `no` */
  constructor(private g: Game, readonly p: Player, readonly u: Puppet, readonly sc: number, private cheeks: THREE.InstancedMesh, private no: number) {
    this.w0 = u.w; this.h0 = u.h;
    const geo = new THREE.PlaneGeometry(1, 1, 10, 14); geo.translate(0, 0.5, 0); u.mesh.geometry = geo;
    this.pos = geo.attributes.position as THREE.BufferAttribute; this.base = Float32Array.from(this.pos.array);
    this.eyes = u.cut.eyes.map(e => ({ ...e })); u.cut.eyes = u.cut.eyes.map(e => ({ ...e }));
    u.flashColour.set('#ff4f7d');
    // the puppet draws itself: slip the swelling in just before and the cheeks on just after
    const guts = u as unknown as Guts, point = guts.bodyPoint.bind(u), update = u.update.bind(u), dispose = u.dispose.bind(u);
    guts.bodyPoint = (nx, ny, out) => { const q = this.bulge(nx - 0.5, ny); return point(q[0] + 0.5, q[1], out); };
    u.update = (dt, crew) => { this.swell(); update(dt, crew); u.mesh.scale.set(u.scale * this.fx, u.scale * this.fy, u.scale); this.puff(point, guts); };
    u.dispose = () => { geo.dispose(); dispose(); };
    u.scale = sc;
  }

  /** 0 empty, 1 enormous */
  get full() { return clamp((this.u.scale / this.sc - 1) / GROW); }
  set full(f: number) { this.u.scale = this.sc * (1 + GROW * clamp(f)); }
  /** far too full: 1 is the size of a small house. Only for the winner */
  set huge(k: number) { this.u.scale = this.sc * (1 + GROW) * (1 + k * 0.9); }
  /** what is left after a bang. 1 is a complete rag */
  set rag(k: number) { this.u.scale = this.sc * lerp(1, RAG, clamp(k)); }

  private get limp() { return clamp((1 - this.u.scale / this.sc) / (1 - RAG)); }
  /** long thin drawings blow up towards round ones */
  private grow(size: number, to: number, f: number) { return lerp(1, (lerp(size, Math.max(this.w0, this.h0), 0.45) * to) / size, f); }
  private high(f: number) { return this.grow(this.h0, 1.62, f) * (1 - 0.42 * this.limp); }
  /** How tall they stand, and how high up the middle is that they turn around. From the numbers alone: the puppet only hears about it when it is drawn, and no two phones draw equally often. */
  get tall() { return this.reach(1); }
  get waist() { return this.reach(0.42); }
  private reach(k: number) { const f = this.full; return (LEGS * (1 + 0.3 * f) * 0.86 + this.h0 * this.high(f) * k) * this.u.scale; }

  private fx = 1; private fy = 1; private f = 0;
  /** push the middle of the drawing outwards, like a face painted on a balloon */
  private bulge(x: number, y: number): [number, number] {
    const f = this.f; if (f <= 0) return [x, y];
    const v = y - 0.5, r2 = Math.min(1, 4 * (x * x + v * v)), mag = 1 + 0.32 * f * (1 - r2);
    return [x * mag * (1 + 0.34 * f * Math.cos(Math.PI * v)), 0.5 + v * mag * (1 + 0.2 * f * Math.cos(Math.PI * x))];
  }
  private swell() {
    const u = this.u, f = this.full; this.f = f; this.fx = this.grow(this.w0, 1.9, f) * (1 + 0.3 * this.limp); this.fy = this.high(f);
    u.w = this.w0 * this.fx; u.h = this.h0 * this.fy; u.legLen = LEGS * (1 + 0.3 * f);
    u.flash = clamp((this.g.world.replaying ? f * 0.8 : this.pink) * 0.42);
    for (let i = 0; i < this.eyes.length; i++) u.cut.eyes[i]!.r = this.eyes[i]!.r * (1 + 0.22 * f);
    if (Math.abs(f - this.drawn) > 0.004) {
      this.drawn = f; const a = this.pos.array as Float32Array, b = this.base;
      for (let i = 0; i < a.length; i += 3) { const [x, y] = this.bulge(b[i]!, b[i + 1]!); a[i] = x; a[i + 1] = y; }
      this.pos.needsUpdate = true;
    }
  }
  /** Cheeks first. They arrive long before the rest of the body has noticed. */
  private puff(point: Guts['bodyPoint'], guts: Guts) {
    const u = this.u, k = Math.min(1, this.f * 5), on = k > 0.02 && u.visible && this.eyes.length > 0;
    for (let i = 0; i < 2; i++) {
      if (!on) { this.cheeks.setMatrixAt(this.no * 2 + i, O.makeScale(0, 0, 0)); continue; }
      let l = 1, r = 0, y = 0, er = 0; for (const e of this.eyes) { l = Math.min(l, e.x); r = Math.max(r, e.x); y += e.y / this.eyes.length; er = Math.max(er, e.r); }
      const q = this.bulge((i ? r + 0.07 : l - 0.07) - 0.5, y - Math.max(0.15, er * 1.5)); point(q[0] + 0.5, q[1], T);
      const s = (0.13 + 0.17 * this.f) * k * u.scale; u.toWorld(T.x, T.y + guts.hip, 0.05 * (Math.cos(guts.yaw) >= 0 ? 1 : -1), T);
      this.cheeks.setMatrixAt(this.no * 2 + i, O.makeScale(s, s * 0.94, s * 0.5).setPosition(T.x, T.y, T.z));
    }
    this.cheeks.instanceMatrix.needsUpdate = true;
  }
}
/** Everybody's cheeks in one go. */
export function cheeksFor(g: Game, n: number) { const m = new THREE.InstancedMesh(BALL, paint('#ff8fb0', 0.5), n * 2); m.frustumCulled = false; for (let i = 0; i < n * 2; i++) m.setMatrixAt(i, O.makeScale(0, 0, 0)); g.world.set.add(m); return m; }
const O = new THREE.Matrix4();
const T: P3 = { x: 0, y: 0, z: 0 };
const BALL = new THREE.SphereGeometry(1, 16, 12); BALL.userData.keep = true;
