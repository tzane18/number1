import * as THREE from 'three';
import { CLOUD, DOT, REGINALD } from '../../content/cast';
import { Pen } from '../../content/sketch';
import { autoEyes, inkBox, type Doodle } from '../../shared/doodle';
import { clamp } from '../../shared/rng';
import { silhouette } from '../../shared/body';
import type { Game } from '../game';
import { cutShape, disc, paint, poster, slab, TINT } from '../world/kit';
import type { Puppet } from '../world/puppet';
import { hill } from '../world/kit';

/** Breakfast things, drawn by the same hand as everybody else. */
const TEAPOT = new Pen(8, 61).scrub(5, 130, 300, 440, 700, 760, 5).oval(0, 22, 500, 610, 270, 230).line(0, 22, 240, 560, 120, 500, 60, 380, 30, 400).line(0, 22, 250, 700, 130, 610, 60, 420).line(5, 50, 220, 620, 130, 540, 70, 410).line(0, 26, 750, 480, 900, 470, 920, 640, 760, 720).line(0, 22, 340, 410, 400, 330, 600, 330, 660, 410).scrub(5, 60, 400, 370, 600, 400, 2).dot(1, 80, 500, 290).line(11, 30, 330, 600, 420, 640, 500, 590, 590, 640, 670, 600).done();
const MILK = new Pen(7, 62).scrub(11, 100, 370, 480, 630, 900, 5).line(0, 22, 420, 130, 420, 300, 320, 440, 320, 960, 690, 960, 690, 440, 590, 300, 585, 130, 420, 130).line(1, 70, 440, 110, 570, 110).scrub(6, 60, 390, 600, 620, 720, 3).done();
const JAM = new Pen(8, 63).scrub(1, 120, 320, 420, 680, 860, 5).line(0, 22, 270, 340, 260, 930, 740, 930, 735, 340, 270, 340).line(11, 130, 380, 640, 620, 640).line(1, 30, 420, 640, 480, 610, 540, 660, 600, 620).line(3, 90, 280, 270, 720, 265).line(0, 20, 230, 330, 240, 220, 760, 215, 770, 330).done();
const PEPPER = new Pen(8, 64).scrub(9, 110, 420, 420, 580, 880, 5).line(0, 22, 400, 330, 360, 620, 330, 950, 680, 950, 640, 620, 600, 330, 400, 330).oval(9, 90, 500, 250, 50, 40).oval(0, 22, 500, 240, 110, 95).dot(3, 60, 500, 120).done();
const CAKE = new Pen(8, 65).scrub(8, 100, 230, 420, 770, 560, 3).scrub(9, 110, 230, 640, 770, 840, 3).line(0, 22, 170, 380, 160, 880, 840, 880, 830, 380, 170, 380).line(11, 60, 190, 600, 810, 600).line(11, 70, 180, 400, 260, 470, 340, 400, 430, 480, 520, 400, 610, 470, 700, 400, 800, 460).dot(1, 110, 500, 310).line(0, 14, 510, 260, 560, 170).done();
export const COW = new Pen(8, 66).scrub(11, 110, 330, 520, 800, 760, 5).line(0, 24, 300, 520, 420, 440, 700, 430, 880, 540, 900, 760, 820, 860, 300, 860, 230, 780).scrub(0, 70, 480, 500, 580, 610, 3).scrub(0, 70, 700, 640, 800, 760, 3).oval(11, 80, 200, 620, 60, 70).oval(0, 22, 200, 620, 130, 140).oval(8, 60, 150, 710, 50, 26).oval(0, 16, 150, 715, 95, 58).line(0, 18, 120, 570, 150, 592, 180, 572).line(0, 18, 225, 565, 255, 588, 285, 566).line(3, 34, 120, 490, 90, 400).line(3, 34, 270, 490, 310, 400).line(0, 26, 890, 560, 970, 640, 960, 780).line(8, 60, 520, 850, 620, 850).done();

const TOASTER = new Pen(8, 67).scrub(5, 120, 260, 470, 760, 800, 5).line(0, 24, 190, 860, 180, 470, 260, 390, 760, 390, 830, 470, 830, 860, 190, 860).scrub(9, 90, 330, 230, 460, 350, 3).scrub(9, 90, 560, 210, 690, 350, 3).line(0, 20, 310, 390, 300, 200, 380, 160, 480, 200, 480, 390).line(0, 20, 540, 390, 535, 180, 620, 140, 710, 185, 710, 390).line(11, 34, 250, 560, 250, 740).line(0, 26, 830, 560, 910, 560, 910, 620).dot(1, 60, 700, 740).line(0, 22, 250, 870, 250, 920).line(0, 22, 760, 870, 760, 920).eyes([420, 590, 62], [580, 590, 54]).done();

/** what may be standing in the middle of a cheese, and what people say when it throws them out */
export type Thing = 'jelly' | 'cow' | 'toaster';
export const THINGS: Record<Thing, { did: string; met: string; why: string[]; snd: 'boing' | 'growl' | 'ding'; rate: number }> = {
  jelly: { did: 'The jelly did that', met: 'met the jelly', why: ['Thrown into custard by a jelly', 'Lost a fight with a jelly'], snd: 'boing', rate: 0.62 },
  cow: { did: 'The cow did that', met: 'woke the cow', why: ['Kicked into custard by a sleeping cow', 'Woke the cow. Never wake the cow'], snd: 'growl', rate: 1.5 },
  toaster: { did: 'The toaster did that', met: 'got toasted', why: ['Ejected by a toaster, lightly browned', 'Popped into the custard by a toaster'], snd: 'ding', rate: 0.8 },
};

/** Somebody's drawing after a visit to the custard. Follows the outline of whatever they drew. */
export function coated(d: Doodle, seed: number): Doodle {
  const b = inkBox(d); if (!b) return d;
  const { g, n } = silhouette(d), k = Math.max(b.w, b.h) / (n - 4), size = Math.max(b.w, b.h), cols: { x: number; top: number; low: number }[] = [];
  for (let i = 2; i < n - 2; i += 3) { let t = -1, l = -1; for (let j = 0; j < n; j++) if (g[j * n + i]) { if (t < 0) t = j; l = j; } if (t >= 0) cols.push({ x: b.x + (i - 2) * k, top: b.y + (t - 2) * k, low: b.y + (l - 2) * k }); }
  if (cols.length < 2) return d;
  const W = Math.min(110, size * 0.1), clean = (v: number) => Math.round(Math.min(1000, Math.max(0, v))), cap = cols.flatMap(c => [clean(c.x), clean(c.top + W * 0.1)]), drips = cols.map((c, i) => { const r = Math.abs(Math.sin(i * 12.9 + seed * 7.7)); return [clean(c.x), clean(c.top + W * 0.3), clean(c.x + 6), clean(c.top + (c.low - c.top) * (0.1 + r * 0.42))]; }).filter((_, i) => (i + seed) % 3 !== 2);
  const s = [...d.s];
  for (const [c, w] of [[13, W + 22], [3, W]] as const) { s.push({ c, w: Math.min(140, Math.round(w)), p: cap }); for (const p of drips) s.push({ c, w: Math.min(140, Math.round(w * 0.86)), p }); }
  s.push({ c: 11, w: Math.round(W * 0.22), p: [cap[0]! + 10, cap[1]! - 4, cap[2]! + 6, cap[3]! - 4] });
  return { s, e: d.e.length ? d.e : autoEyes(d) };
}

/** The thing in the middle that throws people about: a jelly, a cow having a nap, or a nervous toaster. */
export class Middle {
  readonly group = new THREE.Group(); readonly r: number; private sq = 0; private sv = 0; private tx = 0; private tv = 0; private hop = 0; private hv = 0; private zed = 2;
  readonly cow: boolean;
  constructor(private g: Game, readonly kind: Thing, R: number, private top: number) {
    this.cow = kind === 'cow'; this.r = R * (kind === 'jelly' ? 0.18 : 0.17); const r = this.r;
    if (kind !== 'jelly') { const p = g.world.prop(kind === 'cow' ? COW : TOASTER, r * (kind === 'cow' ? 2 : 2.3), 0, 0, 0); p.mesh.removeFromParent(); this.group.add(p.mesh); }
    else {
      const plate = disc(r * 1.25, 0.07, '#ffffff', 40); plate.position.y = 0.075; this.group.add(plate);
      const pts = [[1.0, 0], [1.04, 0.1], [0.94, 0.42], [0.86, 0.72], [0.8, 0.95], [0.62, 1.12], [0.3, 1.17], [0, 1.17]].map(q => new THREE.Vector2(q[0]! * r, q[1]! * r)), geo = new THREE.LatheGeometry(pts, 60), P = geo.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < P.count; i++) { const x = P.getX(i), z = P.getZ(i), a = Math.atan2(z, x), h = P.getY(i) / r, f = 1 + 0.075 * Math.cos(a * 12) * (1 - Math.max(0, h - 0.8) * 2.4); P.setXYZ(i, x * f, P.getY(i), z * f); } geo.computeVertexNormals();
      const j = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: '#f0398b', roughness: 0.12, transparent: true, opacity: 0.88, emissive: '#d81e6e', emissiveIntensity: 0.28 })); j.position.y = 0.07; j.castShadow = true; this.group.add(j);
      const cream = new THREE.Mesh(new THREE.SphereGeometry(r * 0.34, 14, 10), paint('#fffaf0')); cream.scale.y = 0.6; cream.position.y = r * 1.22; cream.castShadow = true; this.group.add(cream);
      const cherry = new THREE.Mesh(new THREE.SphereGeometry(r * 0.17, 14, 10), new THREE.MeshStandardMaterial({ color: '#d3152b', roughness: 0.2 })); cherry.position.y = r * 1.48; cherry.castShadow = true; this.group.add(cherry);
    }
    this.group.position.y = top; g.world.set.add(this.group);
  }
  hit(nx: number, power: number) { this.sv -= 3 + power * 0.5; this.tv += nx * (1.5 + power * 0.35); if (this.kind !== 'jelly') this.hv = 4 + power * 0.2; if (this.kind === 'toaster') { const o = this.group.position; this.g.world.bits.burst('puff', o.x, o.y + this.r * 2.2, 0.2, 5, { colours: ['#cfc8bd'], speed: 1.4, up: 3, gravity: -1, size: 0.5 }); this.g.world.bits.burst('paper', o.x, o.y + this.r * 2, 0.2, 7, { colours: ['#c98f4a', '#e8c48a'], speed: 3, up: 9, size: 0.36 }); } }
  update(dt: number) {
    this.sv += (-this.sq * 190 - this.sv * 5) * dt; this.sq = Math.max(-0.45, Math.min(0.5, this.sq + this.sv * dt)); this.tv += (-this.tx * 150 - this.tv * 4) * dt; this.tx = Math.max(-0.5, Math.min(0.5, this.tx + this.tv * dt));
    this.hv -= 26 * dt; this.hop = Math.max(0, this.hop + this.hv * dt); if (this.hop === 0 && this.hv < 0) this.hv = 0;
    const o = this.group; o.scale.set(1 - this.sq * 0.5, 1 + this.sq, 1 - this.sq * 0.5); o.rotation.z = -this.tx; o.position.y = this.top + this.hop;
    if (this.cow && (this.zed -= dt) < 0) { this.zed = 2.2; this.g.world.bits.burst('zed', o.position.x - this.r, o.position.y + this.r * 2, o.position.z + 0.2, 1, { colours: ['#24305e'], speed: 0.5, up: 1.4, gravity: -0.4, life: 1.5, size: 0.42 }); }
  }
  dispose() { this.group.removeFromParent(); }
}

/** the same kitchen, four different breakfasts */
interface Look { cloth: string; under: string; wall: string; tile: string; tile2: string; plain: string; rim: string; curtain: string; sky: string; view: 'hill' | 'alps' | 'night' }
const LOOKS: Record<string, Look> = {
  '': { cloth: 'rgba(56,112,196,.5)', under: '#fdf8ec', wall: '#f4b795', tile: '#a9d8cf', tile2: '#cfe9e0', plain: '#fffdf4', rim: '#e5342b', curtain: '#e5574f', sky: '#bfe8f2', view: 'hill' },
  swiss: { cloth: 'rgba(214,40,36,.62)', under: '#fffaf0', wall: '#9c6a3c', tile: '#c58a50', tile2: '#b87c44', plain: '#cf9a5e', rim: '#23994a', curtain: '#23994a', sky: '#8fd0f0', view: 'alps' },
  blue: { cloth: 'rgba(92,70,170,.55)', under: '#e9e6f6', wall: '#5b7fb5', tile: '#3f63a3', tile2: '#86a9d6', plain: '#a9c3e4', rim: '#24479b', curtain: '#3b3f8f', sky: '#31407c', view: 'night' },
  fondue: { cloth: 'rgba(120,28,32,.66)', under: '#ffdca6', wall: '#7d2a33', tile: '#b5483e', tile2: '#96353a', plain: '#a83f3c', rim: '#33262b', curtain: '#f0a02c', sky: '#ff9a62', view: 'alps' },
};

/** A family kitchen on the morning of something regrettable. */
export function kitchen(g: Game, dish: number, edition = ''): { judges: Puppet[] } {
  const K = LOOKS[edition] ?? LOOKS['']!; g.world.light(edition === 'fondue' ? 'theatre' : 'day', { sky: K.wall });
  const w = g.world, D = dish, back = -D - 6.2, W = D * 5;
  // table and cloth
  const cloth = poster(12, 12, (c, X, Y) => { c.fillStyle = K.under; c.fillRect(0, 0, X, Y); c.fillStyle = K.cloth; for (let i = 0; i < 6; i++) { c.fillRect((i * X) / 6, 0, X / 12, Y); c.fillRect(0, (i * Y) / 6, X, Y / 12); } }, { px: 42 });
  const map = ((cloth.material as THREE.Material[])[4] as THREE.MeshStandardMaterial).map!; map.wrapS = map.wrapT = THREE.RepeatWrapping; map.repeat.set(W / 9, (D * 2 + 24) / 9); cloth.geometry.dispose();
  const top = new THREE.Mesh(new THREE.PlaneGeometry(W, D * 2 + 24), new THREE.MeshStandardMaterial({ map, roughness: 0.95 })); top.rotation.x = -Math.PI / 2; top.receiveShadow = true; w.add(top, 0, 0, back + (D * 2 + 24) / 2 - 0.4);
  // wall, tiles, window
  const wall = slab(W * 1.8, 34, 0.4, K.wall, { raw: true }); wall.castShadow = false; w.add(wall, 0, -8, back - 11);
  const tiles = poster(24, 8, (c, X, Y) => { c.fillStyle = edition ? K.wall : '#fff6e2'; c.fillRect(0, 0, X, Y); for (let i = 0; i < 12; i++) for (let j = 0; j < 4; j++) { c.fillStyle = (i + j) % 5 === 0 ? K.tile : (i * 3 + j) % 7 === 0 ? K.tile2 : K.plain; c.fillRect((i * X) / 12 + 3, (j * Y) / 4 + 3, X / 12 - 6, Y / 4 - 6); } }, { px: 40 });
  for (const x of [-1, 0, 1]) { const t = x ? tiles.clone() : tiles; t.castShadow = false; w.add(t, x * 24, -3, back - 10.6); }
  const shelf = slab(W * 1.8, 0.35, 1.6, '#c98f58'); w.add(shelf, 0, 5, back - 10);
  const win = new THREE.Group(), sky = slab(11, 7.4, 0.1, K.sky, { raw: true }); win.add(sky);
  if (K.view === 'alps') for (const [x, h, k] of [[-3.1, 4.6, 0.11], [2.7, 5.4, 0.13], [0, 3.6, 0.17]] as const) { const m = cutShape([-2.9, 0, 0, h, 2.9, 0], 0.03, edition === 'fondue' ? '#8a5a8c' : '#7f9cc4'); m.position.set(clamp(x, -2.5, 2.5), 0.1, k); win.add(m); const t = cutShape([-0.95, h * 0.67, 0, h, 0.95, h * 0.67, 0.4, h * 0.74, 0, h * 0.62, -0.45, h * 0.75], 0.03, '#ffffff'); t.position.set(clamp(x, -2.5, 2.5), 0.1, k + 0.035); win.add(t); }
  else { const h1 = hill(10.8, 2.6, K.view === 'night' ? '#26346a' : '#8fcf96', 3, 3); h1.scale.y = 0.9; h1.position.set(0, 1.4, 0.12); win.add(h1); if (K.view === 'night') { const moon = new THREE.Mesh(new THREE.CircleGeometry(0.95, 30), new THREE.MeshBasicMaterial({ color: '#fff3c0' })); moon.position.set(2.6, 5.3, 0.12); win.add(moon); } }
  for (const [x, y, a, b] of [[0, -0.2, 11.8, 0.5], [0, 7.2, 11.8, 0.5], [0, 3.5, 11, 0.24]] as const) { const s = slab(a, b, 0.4, TINT.paper, { raw: true }); s.position.set(x, y, 0.5); win.add(s); } for (const x of [-5.7, 0, 5.7]) { const s = slab(x ? 0.5 : 0.24, 7.6, 0.4, TINT.paper, { raw: true }); s.position.set(x, 0, 0.5); win.add(s); }
  for (const s of [-1, 1]) { const c = cutShape([0, 0, s * 3.4, 0, s * 3.4, 8.4, -s * 1.2, 8.4, s * 1.2, 4.4], 0.14, K.curtain); c.position.set(s * 3.6, -0.4, 0.8); win.add(c); } win.scale.setScalar(1.25); w.add(win, 0, 6.6, back - 10.7);
  const cl = w.prop(CLOUD, 2, -3, 12.4, back - 10.45, { still: true }); w.every(dt => { cl.mesh.position.x += dt * 0.16; if (cl.mesh.position.x > 5) cl.mesh.position.x = -5; }); cl.mesh.castShadow = false;
  // breakfast
  const s = D / 8.6;
  for (const [d, h, x, z] of [[TEAPOT, 6.4, -1.36, 0.5], [MILK, 7.8, -0.86, -2.2], [JAM, 4.6, 0.82, -1.6], [PEPPER, 6.2, 1.24, -0.4], [CAKE, 5.2, 1.68, 0.6], [PEPPER, 4.8, -1.9, 1.4]] as const) w.prop(d, h * s, x * D, -0.1, back + z, { res: 384 });
  // dish
  const bowl = disc(D + 0.2, 0.1, '#e9b93a', 80); w.add(bowl, 0, 0.1, 0); const wall2 = new THREE.Mesh(new THREE.CylinderGeometry(D + 0.24, D - 0.5, 0.74, 90, 1, true), paint('#f4f7f8')); wall2.castShadow = true; w.add(wall2, 0, 0.36, 0); const rim = new THREE.Mesh(new THREE.TorusGeometry(D + 0.16, 0.24, 10, 90), paint(K.rim)); rim.rotation.x = Math.PI / 2; rim.castShadow = rim.receiveShadow = true; w.add(rim, 0, 0.72, 0);
  if (edition === 'fondue') {
    // a pot on a flame, which is where this was always heading
    const n = 26, geo = new THREE.ConeGeometry(0.5, 1.7, 7), o = new THREE.Object3D(); geo.translate(0, 0.85, 0);
    const rings = (['#ff7a1a', '#ffd84a'] as const).map((hex, k) => { const f = new THREE.InstancedMesh(geo, new THREE.MeshBasicMaterial({ color: hex }), n); f.frustumCulled = false; w.set.add(f); return { f, k }; });
    w.every((_, t) => { for (const { f, k } of rings) { for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2, h = (k ? 0.45 : 0.75) + Math.sin(t * 9 + i * 2.3) * 0.14 + Math.sin(t * 15 + i * 5.1) * 0.1; o.position.set(Math.cos(a) * (D + 0.5 + k * 0.16), 0, Math.sin(a) * (D + 0.5 + k * 0.16)); o.rotation.set(0, i, Math.sin(t * 7 + i) * 0.12); o.scale.set(k ? 0.6 : 1, h, k ? 0.6 : 1); o.updateMatrix(); f.setMatrixAt(i, o.matrix); } f.instanceMatrix.needsUpdate = true; } });
  }
  // the judges, on things
  const judges = [REGINALD, DOT].map((d, i) => { const u = w.extra(d, i ? '#f56fae' : '#1d1a26', 320), x = (i ? 1 : -1) * D * 0.52, z = -D - 2.6; const seat = disc(1.5 * s, 1.5 * s, i ? '#8a3fd1' : '#23994a', 30); w.add(seat, x, 1.5 * s, z); u.scale = 1.55 * s; u.place(x, 1.5 * s, z); u.mood = 'sit'; u.face = i ? -1 : 1; return u; });
  return { judges };
}
