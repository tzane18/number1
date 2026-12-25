import * as THREE from 'three';
import { BUSH, CLOUD, DOT, FLOWER, REGINALD, TREE } from '../../content/cast';
import { Pen } from '../../content/sketch';
import type { Game } from '../game';
import { bunting, corrugated, cutShape, disc, fence, FONT, ground, hill, letter, paint, poster, slab, TINT } from '../world/kit';
import { hemp, trousers, type Line } from './_tug_rope';
import type { Prop } from '../world/kit';
import type { Puppet } from '../world/puppet';
import { judges } from '../world/sets';

export const GOOSE = new Pen(7, 61)
  .scrub(11, 90, 330, 600, 690, 780, 5).oval(0, 22, 510, 690, 230, 140).line(0, 22, 720, 640, 830, 560, 740, 730)
  .line(11, 80, 360, 620, 350, 430, 370, 270).line(0, 20, 310, 640, 300, 430, 320, 260).line(0, 20, 415, 570, 410, 430, 425, 300).oval(11, 60, 370, 230, 50, 45).oval(0, 20, 370, 225, 84, 78)
  .line(2, 50, 290, 235, 160, 250, 285, 275).line(0, 14, 295, 215, 140, 250, 290, 292).line(0, 18, 480, 650, 560, 740, 650, 660).eyes([385, 205, 40]).done();
export const COW = new Pen(8, 62)
  .scrub(11, 100, 300, 420, 700, 760, 6).oval(0, 22, 500, 590, 260, 230).scrub(0, 70, 560, 500, 690, 620, 3).scrub(0, 60, 310, 640, 400, 740, 3)
  .oval(8, 70, 500, 640, 100, 40).oval(0, 20, 500, 645, 150, 82).dot(0, 34, 450, 640).dot(0, 34, 550, 640)
  .line(3, 40, 340, 390, 290, 290, 310, 260).line(3, 40, 660, 390, 720, 290, 700, 260).line(0, 26, 260, 470, 180, 430, 250, 520).line(0, 26, 740, 470, 830, 430, 750, 520)
  .eyes([410, 480, 58], [590, 475, 64]).done();
export const PARROT = new Pen(7, 67).scrub(4, 100, 390, 350, 590, 690, 6).oval(0, 22, 490, 520, 165, 235).scrub(1, 60, 530, 450, 630, 620, 4).oval(0, 18, 580, 545, 80, 130)
  .line(3, 60, 335, 405, 255, 435, 335, 470).line(0, 18, 345, 380, 215, 425, 340, 495).line(6, 54, 530, 740, 600, 900).line(0, 18, 480, 745, 560, 940, 650, 890, 580, 720).line(1, 44, 440, 300, 410, 180).line(3, 44, 490, 290, 500, 160).line(1, 44, 540, 305, 590, 200).eyes([405, 400, 56]).done();
/** all wool and one opinion */
export const SHEEP = [0, 1, 2, 3, 4, 5, 6, 7, 8].reduce((q, i) => q.oval(0, 20, 500 + Math.cos(i * 0.7) * 215, 560 + Math.sin(i * 0.7) * 150, 84, 76), new Pen(6, 72))
  .scrub(11, 120, 340, 450, 660, 680, 5).line(0, 50, 410, 500, 305, 545).line(0, 50, 590, 500, 695, 545).scrub(0, 90, 440, 490, 560, 660, 4).scrub(11, 70, 430, 415, 570, 435, 1).eyes([452, 535, 50], [552, 532, 55]).done();
/** the very small things that decide very large contests */
const FEATHER = new Pen(6, 68).scrub(11, 70, 400, 260, 600, 680, 7).line(0, 18, 500, 880, 480, 560, 540, 180).line(0, 18, 490, 740, 340, 520, 420, 260, 545, 170, 640, 330, 610, 560, 495, 740).line(0, 12, 485, 600, 390, 500).line(0, 12, 490, 500, 600, 420).done();
const BUTTERFLY = new Pen(6, 69).scrub(8, 80, 260, 300, 440, 470, 4).scrub(3, 80, 560, 300, 740, 470, 4).scrub(2, 60, 330, 580, 450, 700, 3).scrub(2, 60, 550, 580, 670, 700, 3).oval(0, 20, 350, 390, 140, 130).oval(0, 20, 650, 390, 140, 130).oval(0, 20, 390, 640, 100, 90).oval(0, 20, 610, 640, 100, 90).line(0, 40, 500, 330, 500, 740).line(0, 14, 495, 320, 440, 200).line(0, 14, 505, 320, 560, 200).eyes([475, 350, 34], [530, 350, 38]).done();
const LADYBIRD = new Pen(6, 70).scrub(1, 100, 340, 420, 660, 660, 5).oval(0, 24, 500, 560, 220, 180).line(0, 22, 500, 390, 505, 740).dot(0, 62, 400, 520).dot(0, 62, 420, 650).dot(0, 62, 600, 520).dot(0, 62, 590, 650).scrub(0, 60, 420, 320, 580, 370, 2).eyes([450, 330, 48], [555, 330, 52]).done();
// two more for a long afternoon
const BEE = new Pen(6, 73).scrub(3, 90, 350, 490, 650, 640, 4).oval(0, 22, 500, 565, 205, 135).line(0, 44, 455, 460, 455, 670).line(0, 44, 560, 455, 560, 675).scrub(11, 60, 390, 330, 460, 380, 2).scrub(11, 60, 550, 320, 630, 370, 2).oval(0, 18, 425, 355, 95, 75).oval(0, 18, 590, 345, 100, 78).line(0, 16, 330, 490, 260, 420).eyes([360, 535, 42]).done();
const PEA = new Pen(6, 74).scrub(4, 110, 400, 450, 600, 650, 5).oval(0, 24, 500, 550, 175, 170).line(0, 16, 440, 640, 500, 665, 565, 635).eyes([445, 530, 46], [560, 525, 50]).done();
export const PIG = new Pen(8, 63)
  .scrub(8, 100, 280, 440, 720, 740, 6).oval(0, 22, 500, 590, 270, 200).oval(8, 60, 420, 620, 50, 36).oval(0, 20, 420, 620, 92, 66).dot(0, 30, 392, 620).dot(0, 30, 448, 620)
  .line(8, 44, 330, 420, 300, 320, 420, 390).line(0, 18, 320, 440, 285, 310, 430, 392).line(8, 44, 580, 400, 660, 320, 670, 440).line(0, 18, 570, 395, 670, 305, 690, 445)
  .line(8, 26, 760, 560, 820, 520, 800, 590, 860, 560).eyes([360, 510, 44], [500, 505, 50]).done();
const CARROT = new Pen(8, 64).line(2, 120, 500, 380, 500, 600).line(2, 80, 500, 600, 500, 760).line(2, 40, 500, 760, 500, 880).line(0, 20, 400, 340, 440, 640, 500, 920, 560, 640, 600, 340, 400, 340).line(4, 44, 500, 330, 420, 130).line(4, 44, 500, 330, 500, 90).line(4, 44, 500, 330, 590, 140).done();
const TURNIP = new Pen(8, 65).scrub(7, 100, 340, 420, 660, 520, 3).scrub(11, 90, 370, 570, 630, 690, 3).oval(0, 22, 500, 550, 210, 190).line(0, 20, 480, 740, 510, 900, 520, 740).line(4, 50, 500, 350, 400, 130).line(4, 50, 500, 350, 510, 100).line(4, 50, 500, 350, 620, 150).done();
const GAVEL = new Pen(7, 66).line(9, 70, 520, 480, 520, 880).scrub(9, 90, 340, 230, 700, 390, 3).line(0, 22, 290, 180, 750, 180, 750, 440, 290, 440, 290, 180).line(0, 20, 480, 440, 480, 900, 560, 900, 560, 440).done();
export const VEG = { CARROT, TURNIP, GAVEL };
export const MUD = '#6d4225';
export const MUDDY = ['#6d4225', '#8a5a34', '#533019', '#7c4c2b'];

/** A flat word in the world that pops up and goes away: what somebody is shouting. */
export class Shout {
  readonly m: THREE.Mesh; private t = 9;
  constructor(text: string, hex: string, readonly size = 1) {
    const c = document.createElement('canvas'); c.width = 512; c.height = 256; const g = c.getContext('2d')!;
    g.translate(256, 128); g.beginPath();
    for (let i = 0; i < 28; i++) { const a = (i / 28) * Math.PI * 2, r = i % 2 ? 0.8 : 1; g.lineTo(Math.cos(a) * 244 * r, Math.sin(a) * 118 * r); }
    g.closePath(); g.fillStyle = '#fffdf6'; g.fill(); g.lineWidth = 10; g.lineJoin = 'round'; g.strokeStyle = '#1d1a26'; g.stroke();
    letter(g, text, 0, 6, 370, 122, { colour: hex });
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
    this.m = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 1.3), new THREE.MeshBasicMaterial({ map: t, transparent: true, depthTest: false })); this.m.renderOrder = 45; this.m.visible = false;
  }
  pop() { this.t = 0; }
  update(dt: number, x: number, y: number, z: number, tilt = 0) {
    this.t += dt; const t = this.t; this.m.visible = t < 0.62; if (!this.m.visible) return;
    const k = Math.min(1, t * 11), s = (k < 1 ? k * (1 + Math.sin(k * Math.PI) * 0.5) : 1) * (t > 0.5 ? 1 - (t - 0.5) / 0.13 : 1) * this.size;
    this.m.position.set(x, y, z); this.m.scale.setScalar(Math.max(0.01, s)); this.m.rotation.z = tilt + Math.sin(t * 40) * 0.04;
  }
}

export type Twist = '' | 'trousers' | 'cliff' | 'whisper';
export interface Yard { line: Line; /** how far down the mud is */ floor: number; straws: Prop[]; pips: THREE.Mesh[][]; crates: THREE.Group[]; board(side: 0 | 1, wins: number): void; reg: Puppet | null; dot: Puppet | null; pigs: Puppet[] }

/** how much higher each row stands than the one in front */
export const LIFT = 0.5;
/** The farm at golden hour: a barn, haystacks, a windmill, and a very deep puddle. */
export function yard(g: Game, o: { X: number; W: number; teams: { name: string; c: string; veg: keyof typeof VEG }[]; boxX: number[]; boxY: number; hand: number; house: boolean; sc: number; rows: number[]; ed: Twist; /** how many pulls win it */ need: number }): Yard {
  const w = g.world, { X, W } = o, B = -7.5, cliff = o.ed === 'cliff', night = o.ed === 'whisper', floor = cliff ? -12 : 0, G = W + 0.5, bx = cliff ? -(G + 5.6) : -X * 0.46, both = [-1, 1];
  if (!cliff) { const f = ground(X * 5, 70, '#e0ba74'); f.position.z = 10; w.set.add(f); }
  else {
    // two cliffs with nothing between them
    for (const d of both) {
      const c = slab(X * 3, 16, 34, '#d99a5c', { raw: true }); w.add(c, d * (G + X * 1.5), -16, 2.9 - 17); const top = slab(X * 3 + 0.3, 0.5, 34.3, '#e8c67c'); w.add(top, d * (G + X * 1.5 - 0.1), -0.5, 2.9 - 17 + 0.2);
      [1.7, 3.3, 5.4, 7.6, 10].forEach((y, i) => { const s = slab(X * 3, 0.5, 0.2, i % 2 ? '#b8713e' : '#eab06e'); s.castShadow = false; w.add(s, d * (G + X * 1.5 + 0.02), -y, 2.95); });
      for (let i = 0; i < 3; i++) w.prop(i % 2 ? FLOWER : BUSH, 1.1, d * (G + 1.1 + i * 2.1), -3.3 - ((i * 5) % 7), 3.25).sway = 0.05;
    }
    const back = slab(G * 2 + 6, 15.6, 1, '#a8683c', { raw: true }); w.add(back, 0, -16, -13.5); w.add(slab(X * 7, 0.6, 40, '#c08a52'), 0, floor - 0.6, 2);
    const fall = slab(1.3, 15.4, 0.2, '#8fd3ee', { raw: true }); w.add(fall, -0.5, -15.7, -12.9); const foam = slab(0.4, 15.4, 0.1, '#ffffff', { raw: true }); w.add(foam, -0.7, -15.7, -12.75); w.every((_, t) => { foam.position.x = -0.6 + Math.sin(t * 5) * 0.3; });
    const m = poster(2.3, 1.2, (c, a, b) => { c.fillStyle = '#fffaf0'; c.fillRect(0, 0, a, b); letter(c, 'MIND THE', a / 2, b * 0.3, a * 0.8, b * 0.32); letter(c, 'DROP', a / 2, b * 0.7, a * 0.8, b * 0.44, { colour: '#d8392f' }); }); m.rotation.z = 0.07; w.add(m, G + 0.4 + 1.6, -2.6, 3.25);
    if (!o.house) w.add(slab(G * 2 + 1.4, 0.24, 2.4, '#b98d57'), 0, -0.06, -5.6);
  }
  if (night) { w.light('night'); const moon = disc(1.7, 0.2, '#fff3b8', 40); moon.rotation.x = Math.PI / 2; (moon.material as THREE.Material[]).forEach((q, i, l) => { l[i] = new THREE.MeshBasicMaterial({ color: '#fff0b0' }); void q; }); w.add(moon, X * 0.22, 6.6, B - 4); }
  w.add(hill(X * 6, 12, '#e9a86a', 4, 3), 0, -1, B - 27); w.add(hill(X * 5, 8, '#dcae4e', 9, 4), X * 0.3, -1, B - 19); w.add(hill(X * 4.4, 4.8, '#a9b04a', 5, 5), -X * 0.2, -1, B - 11);
  for (let i = 0; i < 5; i++) { const c = w.prop(CLOUD, 2.4 + (i % 3) * 0.7, (i - 2) * X * 0.62, 10.5 + (i % 2) * 3, B - 25 + i * 0.3, { still: true }); c.mesh.castShadow = false; w.every(dt => { c.mesh.position.x += 0.2 * dt; if (c.mesh.position.x > X * 2) c.mesh.position.x = -X * 2; }); }
  // rows of crops running to the horizon
  for (let i = 0; i < 7; i++) { const r = slab(X * 4, 0.28, 0.5, i % 2 ? '#8fa542' : '#7a9638', { raw: true }); if (!cliff) w.add(r, 0, 0, B - 1.6 - i * 1.15); else for (const d of both) { const q = d < 0 ? r : r.clone(); w.add(q, d * (G + X * 2), 0, B - 1.6 - i * 1.15); } }
  // the barn
  const barn = new THREE.Group(), bw = 8.4;
  const front = poster(bw, 4.6, (c, a, b) => { c.fillStyle = '#c5382c'; c.fillRect(0, 0, a, b); c.strokeStyle = 'rgba(80,10,10,.35)'; c.lineWidth = 5; for (let i = 1; i < 14; i++) { c.beginPath(); c.moveTo((i * a) / 14, 0); c.lineTo((i * a) / 14, b); c.stroke(); } c.fillStyle = '#7d1f1a'; c.fillRect(a * 0.32, b * 0.3, a * 0.36, b * 0.7); c.strokeStyle = '#fff3d9'; c.lineWidth = 17; c.strokeRect(a * 0.32, b * 0.3, a * 0.36, b * 0.75); c.beginPath(); c.moveTo(a * 0.32, b * 0.3); c.lineTo(a * 0.68, b); c.moveTo(a * 0.68, b * 0.3); c.lineTo(a * 0.32, b); c.stroke(); }, { px: 80, depth: 0.4 }); barn.add(front);
  const roof = cutShape([-bw * 0.56, 4.4, -bw * 0.4, 6.7, 0, 8, bw * 0.4, 6.7, bw * 0.56, 4.4], 0.5, '#c5382c'); roof.position.z = -0.05; barn.add(roof);
  const cap = cutShape([-bw * 0.6, 4.2, -bw * 0.43, 6.95, 0, 8.4, bw * 0.43, 6.95, bw * 0.6, 4.2, bw * 0.52, 4.2, bw * 0.375, 6.55, 0, 7.8, -bw * 0.375, 6.55, -bw * 0.52, 4.2], 0.7, '#fff3d9'); cap.position.z = -0.02; barn.add(cap);
  const loft = disc(0.75, 0.1, '#7d1f1a', 28); loft.rotation.x = Math.PI / 2; loft.position.set(0, 5.9, 0.62); barn.add(loft);
  w.add(barn, bx, 0, B - 5);
  // silo and windmill
  const silo = new THREE.Mesh(new THREE.CylinderGeometry(1.3, 1.3, 7, 24), paint('#cfc6b8')); silo.castShadow = silo.receiveShadow = true; w.add(silo, bx + (cliff ? -6.2 : 6.4), 3.5, B - 5.5); const dome = new THREE.Mesh(new THREE.SphereGeometry(1.34, 24, 10, 0, 7, 0, Math.PI / 2), paint('#8fa9b8')); dome.castShadow = true; w.add(dome, bx + (cliff ? -6.2 : 6.4), 7, B - 5.5);
  const mill = cutShape([-1.3, 0, 1.3, 0, 0.7, 6.2, -0.7, 6.2], 0.5, '#fff3d9'), sails = new THREE.Group(); w.add(mill, X * 0.62, 0, B - 6);
  for (let i = 0; i < 4; i++) { const s = cutShape([-0.12, 0, 0.12, 0, 0.62, 1, 0.62, 3.6, -0.12, 3.6], 0.08, i % 2 ? '#d8392f' : '#f5b52e'); s.rotation.z = (i * Math.PI) / 2; sails.add(s); } w.add(sails, X * 0.62, 6, B - 5.3); w.every(dt => { sails.rotation.z -= dt * 0.7; });
  if (cliff) for (const d of both) w.add(fence(d < 0 ? -X * 1.5 : G + 0.2, d < 0 ? -G - 0.2 : X * 1.5, 1.05, '#fff3d9'), 0, 0, B); else w.add(fence(-X * 1.5, X * 1.5, 1.05, '#fff3d9'), 0, 0, B);
  for (let i = 0; i < 8; i++) { const s = i % 2 ? 1 : -1, h = 1.7 + ((i * 7) % 4) * 0.25; const q = w.prop(i % 4 === 3 ? BUSH : FLOWER, h, s * (X * 0.42 + i * X * 0.085), 0, B + 0.35 + (i % 3) * 0.25); q.sway = 0.04; }
  w.prop(TREE, 6, X * 1.05, -0.1, B - 4).sway = 0.02; w.prop(TREE, 5.2, -X * 1.12, -0.1, B - 4).sway = 0.02;
  // hay
  for (const [x, z, r] of [[-X * 0.98, B + 2, 1.15], [X * 0.98, B + 1.8, 1.25], [X * 0.8, B + 1, 0.9]] as const) { const b = new THREE.Mesh(new THREE.CylinderGeometry(r, r, 1.5, 28), [paint('#e2b23c'), hayEnd(r), hayEnd(r)]); b.rotation.x = Math.PI / 2; b.castShadow = b.receiveShadow = true; w.add(b, x, r, z); }
  w.add(bunting([-X * 1.1, 5.6, B + 0.2], [0, 5.6, B + 0.2], 14)); w.add(bunting([0, 5.6, B + 0.2], [X * 1.1, 5.6, B + 0.2], 14)); for (const x of cliff ? [-X * 1.1, X * 1.1] : [-X * 1.1, 0, X * 1.1]) w.add(slab(0.16, 5.7, 0.16, '#fff3d9', { raw: true }), x, 0, B + 0.2);
  if (night) { const bulbs = new THREE.InstancedMesh(new THREE.SphereGeometry(0.2, 10, 8), new THREE.MeshBasicMaterial({ color: '#ffd97a' }), 22), mx = new THREE.Matrix4(); for (let i = 0; i < 22; i++) { const k = i / 21, x = (k - 0.5) * X * 2.2, a = ((k * 2) % 1) * Math.PI; bulbs.setMatrixAt(i, mx.makeTranslation(x, 5.35 - Math.sin(a) * 0.75, B + 0.6)); } w.set.add(bulbs); }
  // each team pulls on its own painted mat, and the back rows stand on a step so that everybody can be seen
  o.teams.forEach((t, i) => { const d = i ? 1 : -1, m = slab(X + 6, 0.05, 4.4, t.c); m.castShadow = false; w.add(m, d * (W + 0.5 + (X + 6) / 2), 0, 0.2); const n = o.rows[i]!; for (let r = 1; r < n; r++) { const st = slab(X + 4, r * LIFT, n === 2 ? 1.7 : 1.4, t.c); w.add(st, d * (W + 0.75 + (X + 4) / 2), 0, n === 2 ? -1 : 0.1 - (r - 1) * 1.4); } });
  // the puddle
  const pit = new THREE.Group(); w.add(pit, 0, floor, 0.2);
  const lay = (r: number, y: number, hex: string, x = 0, z = 0) => { const m = disc(r, 0.12, hex, 48); m.scale.z = 2.9 / (W + 0.7) * (r > 1 ? 1 : 0.8); m.castShadow = false; m.position.set(x, y, z); pit.add(m); return m; };
  lay(W + 0.95, 0.1, '#a9744a'); lay(W + 0.55, 0.14, MUD); const wob = lay(W * 0.72, 0.17, '#7c4c2b', -0.2, 0.2); lay(0.55, 0.2, '#93613a', W * 0.4, 1.0); lay(0.35, 0.2, '#93613a', -W * 0.55, 1.2);
  w.every((_, t) => { wob.scale.x = 1 + Math.sin(t * 1.7) * 0.05; });
  let nextB = 0.5; w.every((dt) => { nextB -= dt; if (nextB < 0) { nextB = 0.5; w.bits.burst('drop', (Math.random() - 0.5) * W * 1.7, floor + 0.25, 0.2 + (Math.random() - 0.5) * 2.2, 3, { colours: MUDDY, speed: 0.8, up: 2.6, size: 0.22, life: 0.6, floor: floor + 0.02 }); } });
  const pigs = [-1, 1].map((s, i) => { const u = w.extra(PIG, '#f2a0b4'); u.scale = 0.78; u.legLen = 0.3; u.place(s * (W + 0.35 + i * 0.25), floor + 0.02, 2.1 + i * 0.15); u.mood = 'sit'; u.face = i ? 1 : -1; if (night) { let z = i; w.every(dt => { z -= dt; if (z < 0) { z = 3.4; w.bits.burst('zed', u.x + 0.4, u.y + 1.2, u.z, 1, { speed: 0.3, up: 1, gravity: -0.6, size: 0.4, life: 1.6, colours: ['#ffffff'] }); } }); } return u; });
  // captains stand up here
  const crates = o.teams.map((t, i) => { const q = new THREE.Group(), h = o.boxY, b = slab(1.9, h, 1.3, t.c); q.add(b); const s = poster(1.8, Math.min(0.62, h * 0.5), (c, a, b2) => { c.fillStyle = '#fffaf0'; c.fillRect(0, 0, a, b2); letter(c, 'CAPTAIN', a / 2, b2 * 0.55, a * 0.88, b2 * 0.74); }, { depth: 0.06 }); s.position.set(0, h - 0.72, 0.68); q.add(s); w.add(q, o.boxX[i]!, 0, -2.7); return q; });
  // scoreboards
  const pips: THREE.Mesh[][] = [];
  o.teams.forEach((t, i) => {
    const d = i ? 1 : -1, sw = 5, x = d * Math.max(W + 2.3, X * 0.5), y = o.boxY + 2.25 * o.sc + 0.2, z = -5.6;
    for (const s of [-1, 1]) w.add(slab(0.18, y + 0.6, 0.18, '#b98d57', { raw: true }), x + s * 2, 0, z - 0.1);
    w.add(poster(sw, 1.5, (c, a, b) => { c.fillStyle = t.c; c.fillRect(0, 0, a, b); c.strokeStyle = '#fffaf0'; c.lineWidth = 9; c.strokeRect(12, 12, a - 24, b - 24); letter(c, t.name, a / 2, b * 0.54, a * 0.6, b * 0.6, { font: FONT.show, colour: '#ffffff', weight: 400 }); }), x, y, z);
    w.prop(VEG[t.veg], 1.5, x - 2.05, y + 0.02, z + 0.12); w.prop(VEG[t.veg], 1.5, x + 2.05, y + 0.02, z + 0.12);
    pips.push(Array.from({ length: o.need }, (_, k) => { const m = disc(0.42, 0.14, '#b98d57', 28); m.rotation.x = Math.PI / 2; w.add(m, x + (k - (o.need - 1) / 2) * 1.15, y - 0.55, z + 0.12); return m; }));
  });
  let reg: Puppet | null = null, dot: Puppet | null = null;
  if (!o.house) { judges(w, 0, -5.4); reg = w.extra(REGINALD, '#24305e'); dot = w.extra(DOT, '#f56fae'); reg.place(-1.05, 0.35, -5.9); dot.place(1.05, 0.35, -5.9); if (night) { reg.mood = dot.mood = 'sad'; reg.spin = 0.3; dot.spin = -0.25; const l = [reg, dot]; let z = 0; w.every(dt => { z -= dt; if (z < 0) { z = 0.9; const u = l[Math.random() < 0.5 ? 0 : 1]!; w.bits.burst('zed', u.x, 3, -5, 1, { speed: 0.4, up: 1.3, gravity: -0.7, size: 0.6, life: 2, colours: ['#ffffff'] }); } }); } }
  const len = (X + 8) * 2, line = o.ed === 'trousers' ? trousers(w, len, o.hand, g.span(3, 3, 5)) : hemp(w, len, o.hand);
  const straws = [FEATHER, BUTTERFLY, LADYBIRD, ...g.span([], [], [BEE, PEA])].map(d => { const q = w.prop(d, 0.95, 0, -50, 0); q.mesh.visible = false; return q; });
  return { line, floor, straws, pips, crates, reg, dot, pigs, board(side, wins) { pips[side]!.forEach((m, k) => { if (k < wins) m.material = [corrugated(), paint('#ffd34d'), paint('#ffd34d')]; }); } };
}
function hayEnd(r: number) { const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d')!; g.fillStyle = '#edc558'; g.fillRect(0, 0, 128, 128); g.strokeStyle = '#b98422'; g.lineWidth = 3; g.beginPath(); for (let a = 0; a < 44; a += 0.2) g.lineTo(64 + Math.cos(a) * a * 1.4, 64 + Math.sin(a) * a * 1.4); g.stroke(); void r; const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return new THREE.MeshStandardMaterial({ map: t, roughness: 1 }); }
