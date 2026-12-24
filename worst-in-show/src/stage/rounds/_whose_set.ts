import * as THREE from 'three';
import { Pen } from '../../content/sketch';
import type { Player } from '../players';
import type { Game } from '../game';
import { cutShape, FONT, letter, paint, poster, rope, sign, slab, TINT } from '../world/kit';
import { FRAMES, makeCutout, type Cutout } from '../world/cutout';
import type { Lens } from './_whose_lens';

/** The gallery: bottle green damask, one absurdly gilded frame, and two boxes for the judges. */
export const PIC = { w: 10, h: 6.25, y: 6.15, z: -3.62 };
export const BOX = { x: 9.15, y: 3.3, z: -3.1 };

/** the little stage under the frame, where the sitter lands. Higher when the front row would hide a face: a big crowd, or a sitter on their head */
export const stage = (n: number, up = false) => (n > 10 || up ? 2.05 : 1.25);

/** Returns the picture itself, because on some evenings somebody hangs it the wrong way up. */
export function gallery(g: Game, lens: Lens): THREE.Mesh {
  const w = g.world, STAGE = stage(g.players.length, g.edition === 'upside');
  const wall = poster(34, 17, (c, W, H) => {
    c.fillStyle = '#1f6a62'; c.fillRect(0, 0, W, H); const s = H / 9;
    for (let y = 0; y < 11; y++) for (let x = 0; x < 20; x++) { const px = x * s + (y % 2) * s * 0.5, py = y * s; c.save(); c.translate(px, py); c.fillStyle = '#2f8a7e'; for (let i = 0; i < 4; i++) { c.rotate(Math.PI / 2); c.beginPath(); c.ellipse(0, -s * 0.24, s * 0.1, s * 0.2, 0, 0, 7); c.fill(); } c.fillStyle = '#d7a83c'; c.beginPath(); c.arc(0, 0, s * 0.06, 0, 7); c.fill(); c.restore(); }
  }, { px: 44 }); wall.castShadow = false; w.add(wall, 0, -0.5, -4.1);
  w.add(slab(34, 1.7, 0.4, '#7a3f2c', { raw: true }), 0, -0.2, -3.9); w.add(slab(34, 0.2, 0.6, '#9c5638', { raw: true }), 0, 1.5, -3.85);
  const floor = poster(40, 26, (c, W, H) => { const s = W / 26; for (let y = 0; y * s < H; y++) for (let x = 0; x < 26; x++) { c.fillStyle = (x + y) % 2 ? '#e9cf9f' : '#c98f58'; c.fillRect(x * s, y * s, s + 1, s + 1); } }, { px: 26 }); floor.rotation.x = -Math.PI / 2; floor.castShadow = false; w.add(floor, 0, -0.07, 22);
  w.add(slab(24, 0.06, 10.6, '#c32f3c', { raw: true }), 0, 0, 4.2); w.add(slab(24, 0.075, 0.24, TINT.gold, { raw: true }), 0, 0, 9.2);
  w.add(slab(12.4, STAGE, 3.2, '#a92333', { raw: true }), 0, 0, -1.9); w.add(slab(12.6, 0.16, 3.4, TINT.gold, { raw: true }), 0, STAGE - 0.14, -1.86);

  // the frame: three steps of gold and far too many bobbles
  const bar = (iw: number, ih: number, t: number, d: number, hex: string, z: number) => { for (const s of [-1, 1]) { w.add(slab(iw + t * 2, t, d, hex, { raw: true }), 0, PIC.y + (s > 0 ? ih / 2 : -ih / 2 - t), z); w.add(slab(t, ih, d, hex, { raw: true }), s * (iw / 2 + t / 2), PIC.y - ih / 2, z); } };
  bar(PIC.w - 0.1, PIC.h - 0.1, 0.22, 0.5, '#fbe08a', -3.45); bar(PIC.w + 0.3, PIC.h + 0.3, 0.34, 0.75, '#e2a526', -3.45); bar(PIC.w + 0.95, PIC.h + 0.95, 0.2, 0.5, '#b97b12', -3.5);
  const n = 64, bob = new THREE.InstancedMesh(new THREE.SphereGeometry(0.13, 10, 8), paint('#ffe08a', 0.5), n), o = new THREE.Object3D(), P = 2 * (PIC.w + PIC.h + 1.3);
  for (let i = 0; i < n; i++) { let q = (i / n) * P; const a = PIC.w + 0.65, b = PIC.h + 0.65; let x = -a / 2, y = b / 2; if (q < a) x += q; else if ((q -= a) < b) { x = a / 2; y -= q; } else if ((q -= b) < a) { x = a / 2 - q; y = -b / 2; } else { y = -b / 2 + q - a; } o.position.set(x, PIC.y + y, -3.05); o.updateMatrix(); bob.setMatrixAt(i, o.matrix); }
  bob.castShadow = true; bob.frustumCulled = false; w.set.add(bob);
  for (const sx of [-1, 1]) for (const sy of [-1, 1]) { const p: number[] = []; for (let i = 0; i < 20; i++) { const a = (i / 20) * Math.PI * 2, r = i % 2 ? 0.86 : 0.66; p.push(Math.cos(a) * r, Math.sin(a) * r); } const f = cutShape(p, 0.2, '#f5b52e'); w.add(f, sx * (PIC.w / 2 + 0.35), PIC.y + sy * (PIC.h / 2 + 0.35), -3.02); const m = new THREE.Mesh(new THREE.SphereGeometry(0.34, 14, 10), paint('#ffe08a', 0.5)); m.castShadow = true; w.add(m, sx * (PIC.w / 2 + 0.35), PIC.y + sy * (PIC.h / 2 + 0.35), -2.8); }

  const pic = new THREE.Mesh(new THREE.PlaneGeometry(PIC.w, PIC.h), new THREE.MeshBasicMaterial({ map: lens.texture })); w.add(pic, 0, PIC.y, PIC.z);

  // judges' boxes, like the opera
  for (const s of [-1, 1]) {
    const x = s * BOX.x, b = new THREE.Group(); const front = poster(4.1, 1.5, (c, W, H) => { for (let i = 0; i < 9; i++) { c.fillStyle = i % 2 ? '#c32f3c' : '#a92333'; c.fillRect((i * W) / 9, 0, W / 9 + 1, H); } c.strokeStyle = TINT.gold; c.lineWidth = 12; c.strokeRect(9, 9, W - 18, H - 18); letter(c, s < 0 ? 'Sir Reginald' : 'Dot', W / 2, H * 0.54, W * 0.8, H * 0.5, { font: FONT.show, weight: 400, colour: '#ffe9b8' }); }, { depth: 0.3 }); front.position.z = 1; b.add(front);
    const rail = slab(4.5, 0.2, 0.6, TINT.gold, { raw: true }); rail.position.set(0, 1.45, 1); b.add(rail); const base = cutShape([-2.1, 0, 2.1, 0, 0.9, -1.1, -0.9, -1.1], 0.3, '#e2a526'); base.position.z = 0.8; b.add(base);
    const dark = slab(3.9, 4.3, 0.1, '#3b1a2b', { raw: true }); dark.position.z = -0.75; b.add(dark);
    for (const q of [-1, 1]) { const cur = cutShape([q * 2.25, 0, q * 2.25, 4.6, q * 0.5, 4.6, q * 1.45, 2.9, q * 1.6, 1.4, q * 1.35, 0], 0.18, '#c32f3c'); cur.position.z = 0.2; b.add(cur); }
    for (let i = 0; i < 6; i++) { const v = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.2, 16, 1, false, -Math.PI / 2, Math.PI), paint(i % 2 ? '#c32f3c' : '#f5b52e')); v.rotation.x = Math.PI / 2; v.position.set((i - 2.5) * 0.8, 4.6, 0.55); v.castShadow = true; b.add(v); }
    w.add(b, x, BOX.y, BOX.z);
  }
  // velvet rope either side of the stage, because this is a respectable place
  for (const q of [-1, 1]) for (let i = 0; i < 3; i++) { const x = q * (6.8 + i * 2.6), z = 0.4; w.add(slab(0.14, 1.3, 0.14, TINT.gold, { raw: true }), x, 0, z); const m = new THREE.Mesh(new THREE.SphereGeometry(0.2, 12, 8), paint('#ffe08a', 0.5)); w.add(m, x, 1.4, z); if (i < 2) w.set.add(rope([[x, 1.2, z], [x + q * 0.65, 0.85, z], [x + q * 1.3, 0.72, z], [x + q * 1.95, 0.85, z], [x + q * 2.6, 1.2, z]], 0.08, '#8d1f3c')); }
  return pic;
}

/** The price of being right, on a brass plate under the picture. */
export class Plate {
  private c = document.createElement('canvas'); private t: THREE.CanvasTexture; private was = ''; readonly mesh: THREE.Mesh;
  constructor(g: Game) { this.c.width = 560; this.c.height = 130; this.t = new THREE.CanvasTexture(this.c); this.t.colorSpace = THREE.SRGBColorSpace; this.mesh = new THREE.Mesh(new THREE.BoxGeometry(4.3, 1, 0.2), [0, 1, 2, 3, 4, 5].map(i => (i === 4 ? new THREE.MeshBasicMaterial({ map: this.t }) : paint('#b97b12')))); this.mesh.castShadow = true; g.world.add(this.mesh, 0, PIC.y - PIC.h / 2 - 0.36, -2.85); this.set('Whose bit is this?'); }
  set(s: string, hot = false) { const k = s + hot; if (k === this.was) return; this.was = k; const c = this.c.getContext('2d')!; c.fillStyle = hot ? '#d8392f' : '#f7cb52'; c.fillRect(0, 0, 560, 130); c.strokeStyle = hot ? '#ffe9b8' : '#8d5c0a'; c.lineWidth = 9; c.strokeRect(9, 9, 542, 112); letter(c, s, 280, 69, 490, 84, { colour: hot ? '#fff' : '#3a2405' }); this.t.needsUpdate = true; }
}
export const away = () => sign('Back in 5 minutes', 3.3, 1.05, { sub: 'Do not ask where' });

// ------------------------------------------------------------ paper bags, so that nobody can peek
export const BAG = new Pen(7, 71).scrub(12, 120, 300, 260, 700, 860, 8).line(12, 60, 280, 240, 280, 890, 720, 890, 720, 240, 280, 240)
  .line(0, 18, 262, 220, 252, 905, 748, 905, 738, 220).line(0, 18, 262, 220, 320, 172, 380, 222, 440, 170, 500, 222, 560, 170, 620, 222, 680, 172, 738, 220).line(9, 10, 330, 250, 322, 330).line(9, 10, 668, 250, 676, 330)
  .eyes([400, 690, 74], [596, 698, 68]).done();
let base: Cutout | null = null;
/** A paper bag with somebody's name on. Everybody gets an identical one: only the shoes give you away. */
export class Bag {
  readonly cut: Cutout; private c: CanvasRenderingContext2D; private fw: number; private n = 0;
  constructor(p: Player) {
    base ??= makeCutout(BAG, 340); const sheet = document.createElement('canvas'); sheet.width = base.sheet.width; sheet.height = base.sheet.height; this.c = sheet.getContext('2d')!; this.c.drawImage(base.sheet, 0, 0); this.fw = sheet.width / FRAMES;
    const H = sheet.height, w = this.fw * 0.97, h = H * 0.33; this.each((c, x) => { c.save(); c.translate(x, H * 0.33); c.rotate(-0.02); c.fillStyle = '#fffdf6'; c.strokeStyle = p.c; c.lineWidth = 9; c.beginPath(); c.roundRect(-w / 2, -h / 2, w, h, 16); c.fill(); c.stroke(); const cut = p.name.length > 6 ? p.name.indexOf(' ') : -1; if (cut > 0) { letter(c, p.name.slice(0, cut), 0, -h * 0.2, w * 0.92, h * 0.5, { colour: '#1d1a26' }); letter(c, p.name.slice(cut + 1), 0, h * 0.25, w * 0.92, h * 0.5, { colour: '#1d1a26' }); } else letter(c, p.name, 0, 3, w * 0.92, h * 0.66, { colour: '#1d1a26' }); c.restore(); });
    const texture = new THREE.CanvasTexture(sheet); texture.colorSpace = THREE.SRGBColorSpace; texture.anisotropy = 4; texture.repeat.set(1 / FRAMES, 1); this.cut = { ...base, sheet, texture };
  }
  private each(f: (c: CanvasRenderingContext2D, x: number) => void) { for (let i = 0; i < FRAMES; i++) f(this.c, (i + 0.5) * this.fw); }
  /** a gold star for knowing your relatives. There has to be room for as many as there are pictures */
  star(all: number) { const i = this.n++, m = Math.max(6, all), H = this.c.canvas.height, r = (this.fw * 0.45) / m; this.each((c, x) => { const X = x + ((i - (m - 1) / 2) * this.fw * 0.81) / m, Y = H * 0.89; c.fillStyle = '#ffc61a'; c.strokeStyle = '#1d1a26'; c.lineWidth = 4; c.lineJoin = 'round'; c.beginPath(); for (let k = 0; k < 10; k++) { const a = (k / 10) * Math.PI * 2 - Math.PI / 2, q = k % 2 ? r * 0.48 : r; c.lineTo(X + Math.cos(a) * q, Y + Math.sin(a) * q); } c.closePath(); c.stroke(); c.fill(); }); this.cut.texture.needsUpdate = true; }
}
