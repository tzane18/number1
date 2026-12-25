import * as THREE from 'three';

export type Bit = 'paper' | 'dot' | 'star' | 'heart' | 'note' | 'puff' | 'splat' | 'petal' | 'drop' | 'spark' | 'coin' | 'feather' | 'leaf' | 'bang' | 'zed' | 'snow';
const KINDS: Bit[] = ['paper', 'dot', 'star', 'heart', 'note', 'puff', 'splat', 'petal', 'drop', 'spark', 'coin', 'feather', 'leaf', 'bang', 'zed', 'snow'];
const MAX = 1400;

export interface Burst {
  colours?: string[]; speed?: number; up?: number; spread?: number; size?: number; life?: number; gravity?: number; drag?: number;
  /** direction to throw them in, otherwise all around */ dx?: number; dy?: number; dz?: number;
  /** the floor they settle on */ floor?: number;
}
export const PARTY = ['#e5342b', '#ffc61a', '#2563d9', '#23994a', '#f56fae', '#ff7f1f', '#8a3fd1', '#ffffff'];

/** Confetti, dust, petals and tomato juice: every small flying thing in the show, in one draw call. */
export class Bits {
  private mesh: THREE.InstancedMesh; private n = 0; private at = 0;
  private p = new Float32Array(MAX * 3); private v = new Float32Array(MAX * 3); private a = new Float32Array(MAX * 8); // life, max, size, spin, rot, gravity, drag, floor
  private kind = new Uint8Array(MAX); private uv: THREE.InstancedBufferAttribute;
  private o = new THREE.Object3D(); private q = new THREE.Quaternion(); private e = new THREE.Euler(); private c = new THREE.Color();

  constructor(scene: THREE.Scene) {
    const geo = new THREE.PlaneGeometry(1, 1);
    this.uv = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 2), 2); geo.setAttribute('cell', this.uv);
    const mat = new THREE.MeshBasicMaterial({ map: atlas(), alphaTest: 0.5, side: THREE.DoubleSide });
    mat.onBeforeCompile = s => { s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 cell;').replace('#include <uv_vertex>', '#include <uv_vertex>\nvMapUv = (uv + cell) * 0.25;'); };
    this.mesh = new THREE.InstancedMesh(geo, mat, MAX); this.mesh.frustumCulled = false; this.mesh.count = MAX; this.mesh.setColorAt(0, this.c); this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    scene.add(this.mesh); this.clear();
  }
  clear() { this.a.fill(0); this.o.scale.setScalar(0); this.o.updateMatrix(); for (let i = 0; i < MAX; i++) this.mesh.setMatrixAt(i, this.o.matrix); this.mesh.instanceMatrix.needsUpdate = true; this.n = 0; this.mesh.visible = false; }

  burst(kind: Bit, x: number, y: number, z: number, count: number, o: Burst = {}) {
    const cols = o.colours ?? (kind === 'puff' ? ['#f3e6cd', '#fff8ea'] : PARTY), sp = o.speed ?? 5, sz = o.size ?? 0.24, life = o.life ?? 1.6, spread = o.spread ?? 1;
    for (let k = 0; k < count; k++) {
      const i = this.at; this.at = (this.at + 1) % MAX;
      const th = Math.random() * Math.PI * 2, r = Math.random() * sp * spread;
      this.p.set([x + (Math.random() - 0.5) * 0.3, y + (Math.random() - 0.5) * 0.3, z + (Math.random() - 0.5) * 0.3], i * 3);
      this.v.set([(o.dx ?? 0) * sp + Math.cos(th) * r, (o.dy ?? 0) * sp + (o.up ?? sp) * (0.4 + Math.random() * 0.8), (o.dz ?? 0) * sp + Math.sin(th) * r * 0.6], i * 3);
      const L = life * (0.7 + Math.random() * 0.6);
      this.a.set([L, L, sz * (0.7 + Math.random() * 0.7), (Math.random() - 0.5) * 12, Math.random() * 6.3, o.gravity ?? (kind === 'puff' ? -0.6 : kind === 'paper' || kind === 'petal' || kind === 'feather' ? 5 : 14), o.drag ?? (kind === 'puff' ? 3.4 : kind === 'paper' || kind === 'petal' || kind === 'feather' || kind === 'snow' ? 2.2 : 0.5), o.floor ?? -1e9], i * 8);
      const kd = KINDS.indexOf(kind); this.kind[i] = kd; this.uv.setXY(i, kd % 4, 3 - Math.floor(kd / 4));
      this.mesh.setColorAt(i, this.c.set(cols[Math.floor(Math.random() * cols.length)]!));
    }
    this.n = Math.min(MAX, this.n + count); this.uv.needsUpdate = true; this.mesh.instanceColor!.needsUpdate = true; this.mesh.visible = true;
  }
  /** Fill the sky with paper. For winners only. */
  confetti(x = 0, y = 9, z = 2, width = 16, count = 160) { for (let i = 0; i < 8; i++) this.burst(i % 4 === 3 ? 'star' : 'paper', x + (i / 7 - 0.5) * width, y, z, Math.ceil(count / 8), { speed: 3.4, up: 2.5, life: 4.2, gravity: 3.2, drag: 1.4, size: 0.3 }); }

  update(dt: number, cam: THREE.Camera) {
    if (!this.mesh.visible) return;
    let alive = 0; const { p, v, a, o } = this;
    for (let i = 0; i < MAX; i++) {
      const j = i * 8; if (a[j]! <= 0) continue;
      a[j]! -= dt; alive++;
      const k = i * 3, life = a[j]!, f = Math.max(0, 1 - a[j + 6]! * dt), kd = this.kind[i]!;
      v[k]! *= f; v[k + 1] = v[k + 1]! * f - a[j + 5]! * dt; v[k + 2]! *= f;
      p[k]! += v[k]! * dt; p[k + 1]! += v[k + 1]! * dt; p[k + 2]! += v[k + 2]! * dt;
      const fl = a[j + 7]!; let rest = false; if (p[k + 1]! < fl) { p[k + 1] = fl; v[k] = v[k + 1] = v[k + 2] = 0; rest = true; }
      a[j + 4]! += rest ? 0 : a[j + 3]! * dt;
      const u = life / a[j + 1]!, s = life <= 0 ? 0 : a[j + 2]! * (kd === 5 ? 1.6 - u * 0.9 : 1) * Math.min(1, u * 4);
      o.position.set(p[k]!, p[k + 1]!, p[k + 2]!); o.scale.setScalar(s);
      if (rest) o.rotation.set(-Math.PI / 2, 0, a[j + 4]!);
      else if (kd === 0 || kd === 7 || kd === 11 || kd === 12) o.rotation.set(a[j + 4]!, a[j + 4]! * 0.7, a[j + 4]! * 0.4);
      else { o.quaternion.copy(cam.quaternion).multiply(this.q.setFromEuler(this.e.set(0, 0, kd === 4 || kd === 3 || kd === 14 ? Math.sin(a[j + 4]!) * 0.4 : a[j + 4]!))); }
      o.updateMatrix(); this.mesh.setMatrixAt(i, o.matrix);
    }
    this.mesh.instanceMatrix.needsUpdate = true; if (!alive) this.mesh.visible = false;
  }
}

function atlas(): THREE.CanvasTexture {
  const c = document.createElement('canvas'), S = 128; c.width = c.height = S * 4; const g = c.getContext('2d')!;
  const at = (i: number, fn: () => void) => { g.save(); g.translate((i % 4) * S + S / 2, Math.floor(i / 4) * S + S / 2); g.fillStyle = '#fff'; g.strokeStyle = '#fff'; g.lineCap = g.lineJoin = 'round'; fn(); g.restore(); };
  const star = (n: number, r0: number, r1: number) => { g.beginPath(); for (let i = 0; i < n * 2; i++) { const r = i % 2 ? r1 : r0, a = (i / n) * Math.PI - Math.PI / 2; g.lineTo(Math.cos(a) * r, Math.sin(a) * r); } g.closePath(); g.fill(); };
  at(0, () => g.fillRect(-40, -26, 80, 52)); at(1, () => { g.beginPath(); g.arc(0, 0, 46, 0, 7); g.fill(); }); at(2, () => star(5, 58, 26));
  at(3, () => { g.beginPath(); g.moveTo(0, 50); g.bezierCurveTo(-90, -10, -40, -70, 0, -26); g.bezierCurveTo(40, -70, 90, -10, 0, 50); g.fill(); });
  at(4, () => { g.lineWidth = 13; g.beginPath(); g.moveTo(-18, 34); g.lineTo(-18, -44); g.lineTo(34, -54); g.lineTo(34, 22); g.stroke(); g.beginPath(); g.ellipse(-31, 36, 19, 14, -0.3, 0, 7); g.ellipse(21, 24, 19, 14, -0.3, 0, 7); g.fill(); });
  at(5, () => { for (const [x, y, r] of [[-22, 8, 28], [20, 12, 26], [0, -14, 32], [2, 16, 26]] as const) { g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); } });
  at(6, () => { g.beginPath(); for (let i = 0; i <= 26; i++) { const a = (i / 26) * Math.PI * 2, r = i % 2 ? 26 + (i % 3) * 3 : 42 + (i % 5) * 5; g.lineTo(Math.cos(a) * r, Math.sin(a) * r); } g.fill(); });
  at(7, () => { g.beginPath(); g.ellipse(0, 0, 24, 46, 0.5, 0, 7); g.fill(); }); at(8, () => { g.beginPath(); g.moveTo(0, -54); g.bezierCurveTo(50, 10, 30, 50, 0, 50); g.bezierCurveTo(-30, 50, -50, 10, 0, -54); g.fill(); }); at(9, () => star(4, 60, 12));
  at(10, () => { g.beginPath(); g.arc(0, 0, 44, 0, 7); g.fill(); g.globalCompositeOperation = 'destination-out'; g.lineWidth = 8; g.beginPath(); g.arc(0, 0, 30, 0, 7); g.stroke(); });
  at(11, () => { g.beginPath(); g.ellipse(0, 0, 18, 56, 0.35, 0, 7); g.fill(); }); at(12, () => { g.beginPath(); g.moveTo(-46, 30); g.quadraticCurveTo(-30, -40, 48, -34); g.quadraticCurveTo(36, 40, -46, 30); g.fill(); });
  at(13, () => star(9, 60, 30)); at(14, () => { g.lineWidth = 17; g.beginPath(); g.moveTo(-32, -36); g.lineTo(32, -36); g.lineTo(-32, 38); g.lineTo(34, 38); g.stroke(); }); at(15, () => { g.beginPath(); g.arc(0, 0, 38, 0, 7); g.fill(); });
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
