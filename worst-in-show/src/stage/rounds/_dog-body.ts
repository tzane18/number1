import * as THREE from 'three';
import { clamp, lerp, smooth } from '../../shared/rng';
import { chance } from '../../shared/steady';
import { corrugated, cutShape, letter, paint, poster, FONT, TINT } from '../world/kit';
import type { World } from '../world/world';

/**
 * Tiny, the big dog. She stands along the x axis: her bottom is at 0, the collar at 44, the crown of her head at 50 and the tip of her nose at 60.
 * `back(x, t)` is the height of her back, and everything reads it: feet, fur, traps, eyes, camera. A shake is a hump that travels along it.
 */
export const NOSE = 58.9, CROWN = 46.8, COLLAR = 44.6, STAND = 19, LYING = -10.4;

export interface Hump {
  /** when it sets off, on the dog's clock */ t0: number;
  /** the places it runs through, one after the other: head to tail is [46, -3], one that turns round is [-3, 30, -3] */ way: number[];
  /** units a second */ v: number; /** half its width */ w: number; /** how high */ a: number;
  /** drops of water fly off it */ wet?: boolean;
  /** who it has already met on which part of its way */ met: Map<object, number>;
}
export const longWay = (h: Hump) => { let d = 0; for (let i = 1; i < h.way.length; i++) d += Math.abs(h.way[i]! - h.way[i - 1]!); return d; };
export const ends = (h: Hump) => h.t0 + longWay(h) / h.v;
/** where it is, on which part of its way, and how grown up it is, from 0 to 1. Null before and after */
export function where(h: Hump, t: number): { x: number; leg: number; k: number } | null {
  let d = (t - h.t0) * h.v; if (d < 0) return null; const all = longWay(h); if (d > all) return null; const k = Math.min(1, d / 2.5, (all - d) / 2.5);
  for (let i = 1; i < h.way.length; i++) { const l = Math.abs(h.way[i]! - h.way[i - 1]!); if (d <= l) return { x: h.way[i - 1]! + Math.sign(h.way[i]! - h.way[i - 1]!) * d, leg: i, k }; d -= l; } return null;
}

/** a smooth line through some points, looked up in a table */
function table(k: number[]): (x: number) => number {
  const n = k.length / 2, X = (i: number) => k[i * 2]!, Y = (i: number) => k[i * 2 + 1]!, m = Array.from({ length: n }, (_, i) => i === 0 || i === n - 1 ? 0 : (Y(i + 1) - Y(i - 1)) / (X(i + 1) - X(i - 1))), x0 = X(0), x1 = X(n - 1), N = Math.round((x1 - x0) * 8), t = new Float64Array(N + 1);
  for (let q = 0, i = 0; q <= N; q++) { const x = x0 + ((x1 - x0) * q) / N; while (i < n - 2 && x > X(i + 1)) i++; const h = X(i + 1) - X(i), u = (x - X(i)) / h, a = u * u * (3 - 2 * u); t[q] = Y(i) * (1 - a) + Y(i + 1) * a + h * (m[i]! * u * (1 - u) * (1 - u) - m[i + 1]! * u * u * (1 - u)); }
  return x => { const f = clamp((x - x0) / (x1 - x0)) * N, i = Math.min(N - 1, Math.floor(f)); return t[i]! + (t[i + 1]! - t[i]!) * (f - i); };
}
const TOP = table([-3.2, -5.2, -2.4, -2.9, -0.6, -1, 3, 0.2, 8, 0.1, 20, -0.9, 32, -0.3, 40, 0.7, 44, 1, 47, 2.6, 50, 3.9, 52.4, 3.4, 54.8, 1.6, 57, 0.7, 59.4, 0.4, 61.2, -0.4, 62, -1.6]);
const LOW = table([-3.2, -5.4, -2.4, -7.2, 0, -9, 10, -9.3, 30, -8.6, 40, -9.6, 44, -7.4, 47, -5.2, 50, -4.4, 54, -3.6, 58, -2.9, 61.2, -2.4, 62, -1.8]);
const WIDE = table([-3.2, 0.1, -2.4, 0.5, 0, 0.88, 6, 1, 40, 1, 44, 0.86, 47, 0.95, 50, 1.02, 54, 0.8, 58, 0.62, 61.2, 0.5, 62, 0.12]);
const FAT = 3.9;

/** everything about her that can change. The show moves these numbers, and the picture follows */
export class Pose {
  /** her own clock, which slow motion slows down */ t = 0; /** 0 stands, LYING lies down */ lift = LYING; /** nose up */ pitch = 0; /** bottom up, front down, 0 to 1 */ bow = 0; /** the slope of a leap */ tilt = 0; /** how wide the mouth is open, 0 to 1 */ jaw = 0;
  /** where the end of her tail is */ tx = -8; ty = 6; /** eyelids: 1 shut */ lid = 1; /** what she looks at */ ex = 70; ey = 24; /** the nose trembles */ twitch = 0; /** her eyes come out on stalks: 0 to 1 */ pop = 0; walk = 0; step = 0; wet = 0;
}
export class Dog {
  readonly pose = new Pose(); humps: Hump[] = [];
  readonly root = new THREE.Group(); private a = new THREE.Object3D(); private b = new THREE.Object3D(); private c = new THREE.Object3D();
  private skin!: THREE.Mesh; private fur!: THREE.InstancedMesh; private locks: { x: number; th: number; s: number; c: THREE.Color; top: boolean; lean: number }[] = []; private legs: { o: THREE.Group; x: number; ph: number }[] = []; private eyes: { o: THREE.Group; pupil: THREE.Group; lid: THREE.Mesh; x: number; r: number; shut: number }[] = []; private fringe!: THREE.InstancedMesh;
  private nose!: THREE.Group; private jawO!: THREE.Group; private throat!: THREE.Mesh; private ears: THREE.Group[] = []; private bell!: THREE.Group; private tail!: THREE.InstancedMesh; private seen = new Pose(); private wob = 0; private ring = 0; private last = 0; private foam: THREE.InstancedMesh | null = null;
  /** the bell on her collar rings */ jingle() { this.ring = 1; }

  /** The height of her back at x, now or for any pose. This is the ground everybody stands on. */
  back(x: number, p: Pose = this.pose): number {
    let y = STAND + p.lift + TOP(x) + this.swell(x, p.t);
    if (x > 46) { const d = x - 46; y += p.pitch * d * smooth(d / 5); }
    y -= p.bow * 7 * smooth((x - 8) / 36); y += p.tilt * (x - 26); return y + Math.sin(p.t * 1.5 + x * 0.07) * 0.09 + Math.sin(p.step * 2 + x * 0.05) * 0.13 * Math.min(1, p.walk);
  }
  /** the humps alone */
  swell(x: number, t: number): number { let y = 0; for (const h of this.humps) { if (t < h.t0) continue; const q = where(h, t); if (!q) continue; const u = (x - q.x) / h.w; if (u > -1 && u < 1) y += h.a * q.k * (0.5 + 0.5 * Math.cos(u * Math.PI)); } return y; }
  /** her back is a little round: how much lower it is at the side */
  side(z: number) { const s = clamp(Math.abs(z) / FAT) ** 1.333; return 4.6 * (1 - Math.sqrt(1 - s * s) ** 0.55); }
  private low(x: number, p: Pose) { return STAND + p.lift + LOW(x) + this.swell(x, p.t) * 0.12 - p.bow * 6.4 * smooth((x - 8) / 36) + p.tilt * (x - 26) + (x > 46 ? p.pitch * (x - 46) * smooth((x - 46) / 5) : 0); }
  private skinAt(x: number, th: number, p: Pose, out: THREE.Vector3) { const hi = this.back(x, p), lo = this.low(x, p), c = Math.cos(th), s = Math.sin(th), m = (hi + lo) / 2, h = (hi - lo) / 2; return out.set(x, m + h * Math.sign(c) * Math.abs(c) ** 0.55, FAT * WIDE(x) * Math.sign(s) * Math.abs(s) ** 0.75); }

  build(w: World, soap: boolean) {
    const g = this.root; w.set.add(g);
    // ---- the skin under the fur: rings of cardboard along the back
    const NX = 150, NR = 18, pos = new Float32Array((NX + 1) * (NR + 1) * 3), uv = new Float32Array((NX + 1) * (NR + 1) * 2), col = new Float32Array(pos.length), ix: number[] = [], c = new THREE.Color();
    for (let i = 0; i <= NX; i++) for (let j = 0; j <= NR; j++) { const k = i * (NR + 1) + j, x = -3.2 + (65.2 * i) / NX; uv[k * 2] = x; uv[k * 2 + 1] = j * 1.2; c.set(x > 43.7 && x < 45.6 ? '#d8392f' : x > 46.4 ? '#f7e3bd' : '#cf8c30'); col.set([c.r, c.g, c.b], k * 3); if (i < NX && j < NR) { const a = k, b = k + 1, d = k + NR + 1, e = d + 1; ix.push(a, b, d, b, e, d); } }
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage)); geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); geo.setAttribute('color', new THREE.BufferAttribute(col, 3)); geo.setIndex(ix);
    const grain = paint('#ffffff').map; this.skin = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ map: grain, vertexColors: true, roughness: 0.95, side: THREE.DoubleSide })); (this.skin.material as THREE.Material).userData.keep = true; this.skin.frustumCulled = false; this.skin.castShadow = this.skin.receiveShadow = true; g.add(this.skin);
    // ---- the fur: one curl of paper, a good thousand times
    const GOLD = ['#eda93a', '#f6bd52', '#dd9428', '#ffcf6e', '#e59f33'], CREAM = ['#fff3d6', '#fbe6bf', '#ffffff', '#f3d7a6'], pick = (l: string[]) => l[Math.floor(chance() * l.length)]!;
    const add = (x: number, th: number, s: number, top: boolean) => { if (x > 43.5 && x < 45.8 && !top) return; const cream = x > 46.6 + Math.sin(th * 5) * 1.2; this.locks.push({ x, th, s, top, lean: (chance() - 0.5) * 0.5, c: new THREE.Color(pick(cream ? CREAM : GOLD)) }); };
    for (let j = 10; j >= 0; j--) for (let x = -2.4 + (j % 2) * 0.55; x < 58.2; x += 1.12) { const th = 0.36 + j * 0.215; if (x > 56 && j > 6) continue; add(x + (chance() - 0.5) * 0.3, th + (chance() - 0.5) * 0.06, (x > 53 ? 1.1 : 1.75) * (0.85 + chance() * 0.35), false); }
    for (let i = 0; i < 620; i++) { const x = -2 + 59.6 * ((i + chance()) / 620); if (x > 43.6 && x < 45.7) continue; add(x, (chance() * 2 - 1) * 0.42, (x > 54 ? 0.45 : 0.85) * (0.7 + chance() * 0.6), true); }
    this.fur = new THREE.InstancedMesh(curl(), new THREE.MeshStandardMaterial({ map: grain, roughness: 0.95, side: THREE.DoubleSide }), this.locks.length); (this.fur.material as THREE.Material).userData.keep = true; this.fur.frustumCulled = false; this.fur.castShadow = false; this.fur.receiveShadow = true; this.locks.forEach((l, i) => this.fur.setColorAt(i, l.c)); this.fur.instanceMatrix.setUsage(THREE.DynamicDrawUsage); g.add(this.fur);
    if (soap) { this.foam = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 10, 8), new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.25, emissive: '#cfeaff', emissiveIntensity: 0.25 }), 230); this.foam.frustumCulled = false; g.add(this.foam); }
    // ---- legs, two in front and two behind
    for (const [x, z, ph, far] of [[5.4, 2.7, 0, 0], [38.6, 2.7, 3.1, 0], [8.6, -2.8, 3.1, 1], [42, -2.8, 0, 1]] as const) {
      const o = new THREE.Group(), hex = far ? '#b97a28' : '#e59f33', L = cutShape([-2.9, 1.5, 2.9, 1.5, 2.6, -3, 2.1, -6.4, 2.4, -8.9, 1.5, -8.2, 1, -9.4, 0.2, -8.4, -0.7, -9.5, -1.2, -8.3, -2.2, -9.1, -1.9, -6, -2.6, -3], 1.5, hex); L.position.z = -0.75; o.add(L);
      const paw = new THREE.Mesh(new THREE.SphereGeometry(1, 20, 12), paint(far ? '#e0c594' : '#fff3d6')); paw.scale.set(2.9, 1.25, 1.7); paw.position.set(0.7, -9.6, 0.2); paw.castShadow = true; o.add(paw); for (const q of [1.5, 2.4, 0.6]) { const t = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.9, 0.1), paint(TINT.ink)); t.position.set(q + 0.4, -9.8, 1.75 - (q > 2 ? 0.45 : 0)); o.add(t); }
      if (!far) { const m = new THREE.InstancedMesh(this.fur.geometry, this.fur.material, 22), q = new THREE.Object3D(); for (let i = 0; i < 22; i++) { q.position.set(((i % 4) - 1.5) * 1.25 + (chance() - 0.5) * 0.4, 1.2 - Math.floor(i / 4) * 1.55, 0.85); q.rotation.set(0.12, 0, -0.15 + (chance() - 0.5) * 0.4); q.scale.set(1.5, 2.1, 1.5); q.updateMatrix(); m.setMatrixAt(i, q.matrix); m.setColorAt(i, c.set(pick(GOLD))); } o.add(m); }
      this.legs.push({ o, x, ph }); o.position.set(x, 11, z); g.add(o);
    }
    // ---- the face: two eyes that see everything, a nose like a sofa, a mouth to be afraid of
    const flat = (hex: string) => new THREE.MeshBasicMaterial({ color: hex }), disc = (r: number, m: THREE.Material, z: number) => { const o = new THREE.Mesh(new THREE.CircleGeometry(r, 40), m); o.position.z = z; return o; };
    for (const [x, r, z] of [[50.9, 1.95, -2.1], [54.3, 1.7, -2.3]] as const) {
      const o = new THREE.Group(), pupil = new THREE.Group(); o.add(disc(r * 1.12, flat(TINT.ink), 0), disc(r, new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.3, emissive: '#ffffff', emissiveIntensity: 0.25 }), 0.05)); pupil.add(disc(r * 0.5, flat('#0d0b12'), 0), disc(r * 0.15, flat('#ffffff'), 0.03)); pupil.children[1]!.position.set(-r * 0.17, r * 0.19, 0.03); o.add(pupil);
      const lid = new THREE.Mesh(new THREE.CircleGeometry(r * 1.06, 48), paint(x < 52 ? '#e9a93c' : '#f7dcae')); lid.userData.y = Float32Array.from({ length: lid.geometry.attributes.position!.count }, (_, i) => lid.geometry.attributes.position!.getY(i)); lid.position.z = 0.16; o.add(lid); g.add(o); o.position.z = z; this.eyes.push({ o, pupil, lid, x, r, shut: -1 });
    }
    this.fringe = new THREE.InstancedMesh(this.fur.geometry, this.fur.material, 18); this.fringe.frustumCulled = false; for (let i = 0; i < 18; i++) this.fringe.setColorAt(i, c.set(i < 9 ? pick(GOLD) : pick(CREAM))); g.add(this.fringe);
    this.nose = new THREE.Group(); { const n = new THREE.Mesh(new THREE.SphereGeometry(1, 28, 20), new THREE.MeshStandardMaterial({ color: '#f0789a', roughness: 0.35 })); n.scale.set(1.55, 1.35, 2); n.castShadow = true; this.nose.add(n); for (const q of [-0.15, 0.8]) { const h = new THREE.Mesh(new THREE.CircleGeometry(0.3, 20), flat('#7a2340')); h.scale.set(0.75, 1.1, 1); h.position.set(q * 0.9 + 0.1, -0.15, 2.02 - Math.abs(q) * 0.2); this.nose.add(h); } } g.add(this.nose);
    this.jawO = new THREE.Group(); { const j = cutShape([-1.2, 0.6, 3, 0.35, 7.3, 0.8, 7.9, 0.2, 7.2, -1.1, 4.5, -1.7, 3.8, -2.4, 3.2, -1.7, 2.2, -2.5, 1.4, -1.8, 0.2, -2.4, -1.2, -1.6], 3.8, '#f7e3bd'); j.position.z = -1.9; this.jawO.add(j); const t = new THREE.Mesh(new THREE.SphereGeometry(1, 20, 12), paint('#ff7f98')); t.scale.set(3.3, 0.55, 1.5); t.position.set(4, 0.75, 0.5); this.jawO.add(t); for (const x of [2.2, 5.4]) { const q = cutShape([0, 0, 0.8, 0, 0.4, 0.95], 0.3, '#ffffff'); q.position.set(x, 0.4, 1.6); this.jawO.add(q); } } g.add(this.jawO);
    this.throat = cutShape([-0.6, -0.8, 6.6, -2.6, 6.9, 2.6, -0.6, 0.8], 0.2, '#8d2340'); this.throat.castShadow = false; g.add(this.throat);
    for (const far of [0, 1]) { const o = new THREE.Group(), e = cutShape([-1.6, 0.4, 1.5, 0.5, 2.3, -2.6, 1.9, -5.4, 0.9, -6.5, 0.3, -5.7, -0.5, -6.8, -1.3, -5.8, -2.2, -5.4, -2.3, -2.4], 0.35, far ? '#a8681f' : '#c97e24'); o.add(e); if (!far) { const m = new THREE.InstancedMesh(this.fur.geometry, this.fur.material, 16), q = new THREE.Object3D(); for (let i = 0; i < 16; i++) { q.position.set(((i % 3) - 1) * 1.25 + (Math.floor(i / 3) % 2) * 0.4 - 0.1, 0.1 - Math.floor(i / 3) * 1.0, 0.42); q.rotation.set(0.1, 0, (chance() - 0.5) * 0.4); q.scale.set(1.5, 1.9, 1.5); q.updateMatrix(); m.setMatrixAt(i, q.matrix); m.setColorAt(i, c.set(pick(['#c97e24', '#d98f30', '#b56d1b']))); } o.add(m); } g.add(o); this.ears.push(o); }
    // ---- the collar has a bell as big as a bus, and her name on it
    this.bell = new THREE.Group(); { const gold = new THREE.MeshStandardMaterial({ color: '#ffc531', roughness: 0.3, metalness: 0.15 }), b = new THREE.Mesh(new THREE.SphereGeometry(1.55, 24, 18), gold); b.position.y = -1.6; b.castShadow = true; this.bell.add(b); const s = new THREE.Mesh(new THREE.TorusGeometry(1.56, 0.13, 8, 30), paint('#b9801a')); s.position.y = -1.7; s.rotation.x = Math.PI / 2; this.bell.add(s); const p = poster(3.5, 1.35, (q, W, H) => { q.fillStyle = '#fffaf0'; q.fillRect(0, 0, W, H); q.strokeStyle = '#d8392f'; q.lineWidth = H * 0.09; q.strokeRect(H * 0.07, H * 0.07, W - H * 0.14, H - H * 0.14); letter(q, 'TINY', W / 2, H * 0.55, W * 0.8, H * 0.74, { font: FONT.show, weight: 400, colour: '#8d1f3c' }); }, { px: 80, depth: 0.15 }); p.position.set(0, -2.35, 1.62); this.bell.add(p); } g.add(this.bell);
    // ---- and a tail that can reach anybody
    this.tail = new THREE.InstancedMesh(this.fur.geometry, this.fur.material, 190); this.tail.frustumCulled = false; for (let i = 0; i < 190; i++) this.tail.setColorAt(i, c.set(i > 158 ? pick(CREAM) : pick(GOLD))); g.add(this.tail);
    w.set.add(this.a, this.b, this.c); w.film(this.a, this.b, this.c); void corrugated;
    w.paint(dt => this.draw(dt, w));
  }
  /** Replays only know where things were. So three invisible things carry her pose, and the replay carries them back. */
  remember() { const p = this.pose; this.a.position.set(p.t, p.lift, p.pitch); this.b.position.set(p.bow, p.tilt, p.jaw); this.c.position.set(p.tx, p.ty, p.lid); }

  private V = new THREE.Vector3(); private M = new THREE.Matrix4(); private C = new THREE.Color(); private X = new THREE.Vector3(); private D = new THREE.Vector3(); private N = new THREE.Vector3();
  private put(m: THREE.InstancedMesh, i: number, x: number, y: number, z: number, d: THREE.Vector3, n: THREE.Vector3, wide: number, long: number) { this.X.crossVectors(n, d).normalize(); n.crossVectors(d, this.X); this.M.makeBasis(this.X.multiplyScalar(wide), d.multiplyScalar(-long), n.multiplyScalar(wide)); this.M.setPosition(x, y, z); m.setMatrixAt(i, this.M); }
  private draw(dt: number, w: World) {
    const p = Object.assign(this.seen, this.pose), V = this.V; if (w.replaying) { p.t = this.a.position.x; p.lift = this.a.position.y; p.pitch = this.a.position.z; p.bow = this.b.position.x; p.tilt = this.b.position.y; p.jaw = this.b.position.z; p.tx = this.c.position.x; p.ty = this.c.position.y; p.lid = this.c.position.z; }
    this.wob += dt; this.ring = Math.max(0, this.ring - dt * 1.1); void this.last;
    // skin
    const a = this.skin.geometry.attributes.position as THREE.BufferAttribute, P = a.array as Float32Array, NX = 150, NR = 18;
    for (let i = 0; i <= NX; i++) { const x = -3.2 + (65.2 * i) / NX, hi = this.back(x, p), lo = this.low(x, p), m = (hi + lo) / 2, h = (hi - lo) / 2, z = FAT * WIDE(x) * (x > 43.7 && x < 45.6 ? 1.12 : 1); for (let j = 0; j <= NR; j++) { const k = (i * (NR + 1) + j) * 3, r = RING[j]!; P[k] = x; P[k + 1] = m + h * r[0]; P[k + 2] = z * r[1]; } }
    a.needsUpdate = true; this.skin.geometry.computeVertexNormals();
    // fur
    this.locks.forEach((l, i) => {
      const e = clamp(this.swell(l.x, p.t) / 2.4); this.skinAt(l.x, l.th, p, V); const wave = Math.sin(this.wob * 2.1 + l.x * 0.6 + l.th * 3) * 0.05;
      if (l.top) { this.D.set(0.75 - l.lean + wave * 2 - e * 0.5, -0.8 - e * 0.6, -0.05); this.D.multiplyScalar(-1).normalize(); this.N.set(0.2, 0.1, 1); this.put(this.fur, i, V.x, V.y - 0.1, V.z, this.D, this.N, l.s * (1 + e * 0.4), l.s * (1 + e * 0.8)); }
      else { const c = Math.cos(l.th), s = Math.sin(l.th); this.D.set(-0.42 + l.lean * 0.6 + wave, -1 + e * 0.45, 0.25 * c + e * 0.5).normalize(); this.N.set(0, 0.35 + 0.5 * Math.max(0, c), 0.6 + s * 0.4); this.put(this.fur, i, V.x, V.y + 0.35, V.z + 0.04 + i * 0.00002, this.D, this.N, l.s * (1 + e * 0.3), l.s * 1.35 * (1 + e * 0.6)); }
      this.fur.setColorAt(i, e > 0.02 ? this.C.copy(l.c).lerp(LIT, e * 0.85) : l.c);
    });
    this.fur.instanceMatrix.needsUpdate = true; this.fur.instanceColor!.needsUpdate = true;
    if (this.foam) for (let i = 0; i < 230; i++) { const x = -1 + (i * 0.618 * 58) % 58, th = ((i * 0.37) % 1) * 1.5 - 0.5; this.skinAt(x, th, p, V); const s = 0.22 + ((i * 0.71) % 1) * 0.42 + Math.sin(this.wob * 2 + i) * 0.03; this.M.makeScale(s, s, s).setPosition(V.x, V.y + 0.12, V.z + 0.1); this.foam.setMatrixAt(i, this.M); if (i === 229) this.foam.instanceMatrix.needsUpdate = true; }
    // legs: folded away when she lies down
    for (const l of this.legs) { const top = this.low(l.x, p) + 2.4, long = Math.max(0.14, clamp(top / 10.85, 0, 1.3)), sw = Math.sin(p.step + l.ph) * 0.2 * Math.min(1, p.walk) + p.tilt * 2.6 * (l.x < 20 ? 1 : -1); l.o.position.set(l.x, top + (p.tilt || p.lift > 1 ? 0.6 : 0), l.o.position.z); l.o.scale.set(1, long, 1); l.o.rotation.z = sw - p.bow * (l.x > 20 ? 0.5 : 0); }
    // eyes
    for (const e of this.eyes) { const big = 1 + p.pop * 0.3, y = this.back(e.x, p) + e.r * (0.62 + p.pop * 0.95), ex = e.x + p.pop * (e.x < 52 ? -0.75 : 0.35); e.o.position.x = ex; e.o.position.y = y; e.o.scale.setScalar(big); const dx = p.ex - ex, dy = p.ey - y, d = Math.hypot(dx, dy) || 1, q = Math.min(1, d / 3) * e.r * 0.46; e.pupil.position.set((dx / d) * q, (dy / d) * q, 0.1); const shut = clamp(p.lid + (Math.sin(this.wob * 0.9) > 0.995 ? 1 : 0)); e.lid.rotation.z = (e.x < 52 ? 1 : -1) * 0.14 * (1 - shut); if (Math.abs(shut - e.shut) > 0.004) { e.shut = shut; const a = e.lid.geometry.attributes.position as THREE.BufferAttribute, l = e.lid.userData.y as Float32Array, cut = lerp(e.r * 0.8, -e.r * 1.1, shut); for (let i = 0; i < l.length; i++) a.setY(i, Math.max(l[i]!, cut)); a.needsUpdate = true; }
      // a fringe over each eye, which flies up when she is surprised
      const n0 = e.x < 52 ? 0 : 9, up = 1 - clamp(p.lid * 5); for (let i = 0; i < 9; i++) { const q = i / 8, a = lerp(2.75, 0.4, q), c = Math.cos(a), s = Math.sin(a), w = Math.sin(this.wob * 2 + i) * 0.06; this.D.set(c * 0.75 - 0.25 + w, -0.75 + up * 0.85 + s * up * 0.5, 0.35).normalize(); this.N.set(0, 0.35, 1); this.put(this.fringe, n0 + i, ex + c * e.r * 1.02 * big, y + s * e.r * 1.08 * big + 0.12, e.o.position.z + 0.3 + (i % 2) * 0.06, this.D, this.N, e.r * 0.95 * big, e.r * (0.95 + (i % 3) * 0.16)); } }
    this.fringe.instanceMatrix.needsUpdate = true;
    const tw = p.twitch * Math.sin(this.wob * 47) * 0.22; this.nose.position.set(60.5 + tw, this.back(60.4, p) - 0.55 + Math.abs(tw) * 0.6, 0.1); this.nose.rotation.z = p.pitch * 0.6 + tw * 0.6; this.nose.scale.set(1 + p.twitch * 0.1, 1 + p.twitch * 0.16, 1);
    const jx = 53, jy = this.low(jx, p) + 0.7, up = Math.atan(p.pitch); this.jawO.position.set(jx, jy, 0); this.jawO.rotation.z = up * 0.75 - p.jaw * 0.62; this.throat.position.set(jx + 0.4, jy + 0.3, -0.4); this.throat.rotation.z = up - p.jaw * 0.3; this.throat.scale.y = Math.max(0.05, p.jaw * 1.15); this.throat.visible = p.jaw > 0.05;
    this.ears.forEach((o, i) => { const x = i ? 49 : 48.3, sw = this.swell(x, p.t); o.position.set(x, this.back(x, p) - (i ? 0.6 : 0.9), i ? -3.3 : 4.55); o.rotation.z = (i ? 0.5 : 0.08) + Math.sin(this.wob * 2.2 + i) * 0.04 + sw * 0.2 - p.tilt * 2 + clamp(p.lift * 0.05, 0, 0.8); });
    this.bell.position.set(44.7, this.back(44.7, p) - 4.4, 4.5); this.bell.rotation.z = Math.sin(this.wob * 19) * 0.45 * this.ring + this.swell(44.7, p.t) * 0.1;
    // tail: a long plume from her bottom to wherever its end is
    const bx = -1.8, by = this.back(0, p) - 2.2, far = Math.max(0, p.tx - bx), ax = -9 - far * 0.12, ay = by + 7 + far * 0.18, cx = p.tx - 6 - far * 0.2, cy = p.ty + 5 + far * 0.08;
    for (let i = 0; i < 190; i++) { const k = i / 189, u = 1 - k, x = u * u * u * bx + 3 * u * u * k * ax + 3 * u * k * k * cx + k * k * k * p.tx, y = u * u * u * by + 3 * u * u * k * ay + 3 * u * k * k * cy + k * k * k * p.ty, dx = 3 * u * u * (ax - bx) + 6 * u * k * (cx - ax) + 3 * k * k * (p.tx - cx), dy = 3 * u * u * (ay - by) + 6 * u * k * (cy - ay) + 3 * k * k * (p.ty - cy), d = Math.hypot(dx, dy) || 1, R = (0.75 + 1.35 * Math.sin(Math.min(1, k * 1.12) * Math.PI * 0.86)) * (k > 0.96 ? 0.7 : 1), q = ((i % 5) - 2) / 2, nx = -dy / d, ny = dx / d;
      this.D.set(dx / d + nx * q * 0.7, dy / d + ny * q * 0.7, 0.12).normalize(); this.N.set(0, 0.15, 1); this.put(this.tail, i, x + nx * q * R * 0.55, y + ny * q * R * 0.55, -2.2 + (2 - Math.abs(q)) * 0.18 + k * 1.1 + i * 0.0006, this.D, this.N, 1.1 + R * 0.45, 1.7 + R * 0.75); }
    this.tail.instanceMatrix.needsUpdate = true;
  }
}
const LIT = new THREE.Color('#fff1a6');
/** the cross section of a dog: height and depth of each corner, from under the belly round the front, over the back and down again */
const RING: [number, number][] = Array.from({ length: 19 }, (_, j) => { const th = Math.PI - (j / 18) * Math.PI * 2, c = Math.cos(th), s = Math.sin(th); return [Math.sign(c) * Math.abs(c) ** 0.55, Math.sign(s) * Math.abs(s) ** 0.75] as [number, number]; });
/** one lock of fur, cut from paper: it hangs down from its root and curls up a little at the end */
function curl(): THREE.BufferGeometry {
  const rows = [[0, 0.3, 0], [-0.3, 0.46, 0.1], [-0.62, 0.36, 0.14], [-0.86, 0.17, 0.12], [-1.05, 0.02, 0.24]], p: number[] = [], u: number[] = [], ix: number[] = [];
  rows.forEach(([y, w, z], i) => { const off = i > 2 ? -(i - 2) * 0.07 : 0; p.push(-w! + off, y!, z!, off, y!, z! + 0.09, w! + off, y!, z!); u.push(0, y!, 1, y!, 2, y!); if (i) { const a = (i - 1) * 3; for (const q of [0, 1]) ix.push(a + q, a + q + 3, a + q + 1, a + q + 1, a + q + 3, a + q + 4); } });
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(u, 2)); g.setIndex(ix); g.computeVertexNormals(); return g;
}
