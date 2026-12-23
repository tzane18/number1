import * as THREE from 'three';
import { inkBox, paintInk, wob, type Doodle } from '../../shared/doodle';
import type { Player } from '../players';
import { cutShape, disc, FONT, letter, paint, poster, rope, slab, TINT } from '../world/kit';
import type { World } from '../world/world';

/** The museum: its walls, its frames, its paint stains and its one very grand lavatory. */
export const GOLDS = ['#e0a52e', '#c98a24', '#f0c04a', '#b9772b', '#d8b04a'];

const std = (map: THREE.Texture, rough = 0.95) => new THREE.MeshStandardMaterial({ map, roughness: rough });
function canvasTex(w: number, h: number, draw: (g: CanvasRenderingContext2D) => void, rep?: [number, number]): THREE.CanvasTexture {
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d')!);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; if (rep) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(...rep); } return t;
}
const box = (w: World, sx: number, sy: number, sz: number, hex: string, x: number, y: number, z: number, cast = true) => { const m = slab(sx, sy, sz, hex, { raw: true }); m.castShadow = cast; return w.add(m, x, y, z); };

/** One papered wall with panelling, picture rail and skirting. The face of the wall is at z = 0. */
export function wall(w: World, x: number, width: number, hex: string, dark: string, o: { tiles?: boolean; high?: number } = {}) {
  const H = o.high ?? 13, tex = canvasTex(256, 256, g => {
    g.fillStyle = hex; g.fillRect(0, 0, 256, 256);
    if (o.tiles) { g.strokeStyle = dark; g.lineWidth = 5; for (const v of [0, 128, 256]) { g.beginPath(); g.moveTo(v, 0); g.lineTo(v, 256); g.moveTo(0, v); g.lineTo(256, v); g.stroke(); } g.fillStyle = 'rgba(255,255,255,.35)'; for (const a of [14, 142]) for (const b of [14, 142]) g.fillRect(a, b, 40, 9); return; }
    // a swirly leaf that only ever existed in grand houses
    g.strokeStyle = g.fillStyle = dark; g.globalAlpha = 0.42; g.lineWidth = 7; g.lineCap = 'round';
    for (const [ox, oy] of [[64, 64], [192, 192]] as const) { for (const s of [-1, 1]) { g.beginPath(); g.moveTo(ox, oy + 46); g.bezierCurveTo(ox + s * 58, oy + 30, ox + s * 50, oy - 30, ox + s * 12, oy - 14); g.stroke(); } g.beginPath(); g.ellipse(ox, oy - 26, 9, 22, 0, 0, 7); g.fill(); g.beginPath(); g.arc(ox, oy + 54, 8, 0, 7); g.fill(); }
  }, [width / (o.tiles ? 2.2 : 3), H / (o.tiles ? 2.2 : 3)]);
  const m = new THREE.Mesh(new THREE.BoxGeometry(width, H, 0.4), std(tex)); m.receiveShadow = true; w.add(m, x, H / 2, -0.2);
  if (!o.tiles) { box(w, width, 0.22, 0.2, TINT.gold, x, H - 1.5, 0.1); }
  box(w, width, 0.42, 0.16, o.tiles ? '#ffffff' : TINT.cream, x, 0, 0.08);
}
export function column(w: World, x: number, z = 0.6, hex = '#f7eedd') {
  const c = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.72, 11, 20), paint(hex)); c.castShadow = c.receiveShadow = true; w.add(c, x, 5.9, z);
  box(w, 1.9, 0.5, 1.7, hex, x, 0, z); box(w, 1.8, 0.45, 1.6, TINT.gold, x, 11.1, z); box(w, 2.2, 0.5, 1.9, hex, x, 11.5, z);
}
/** Polished chequered floor. */
export function marble(w: World, x: number, width: number, a = '#f4ead6', b = '#a9bfc0') {
  const t = canvasTex(256, 256, g => { g.fillStyle = a; g.fillRect(0, 0, 256, 256); g.fillStyle = b; g.fillRect(0, 0, 128, 128); g.fillRect(128, 128, 128, 128); g.strokeStyle = 'rgba(255,255,255,.5)'; g.lineWidth = 2; for (let i = 0; i < 9; i++) { g.beginPath(); g.moveTo(wob(i, 1) * 128 + 128, 0); g.bezierCurveTo(wob(i, 2) * 128 + 128, 90, wob(i, 3) * 128 + 128, 160, wob(i, 4) * 128 + 128, 256); g.stroke(); } }, [width / 3.6, 26 / 3.6]);
  const m = new THREE.Mesh(new THREE.BoxGeometry(width, 0.4, 26), std(t, 0.6)); m.receiveShadow = true; w.add(m, x, -0.2, 12.6);
}
/** Brass posts and red rope, to stop people licking the art. */
export function barrier(w: World, x0: number, x1: number, z: number, n: number) {
  for (let i = 0; i <= n; i++) { const x = x0 + ((x1 - x0) * i) / n; const p = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.07, 1, 10), paint(TINT.gold, 0.5)); p.castShadow = true; w.add(p, x, 0.5, z); const k = new THREE.Mesh(new THREE.SphereGeometry(0.13, 12, 8), paint(TINT.gold, 0.5)); w.add(k, x, 1.06, z); const b = disc(0.26, 0.08, TINT.gold, 20); w.add(b, x, 0.09, z); if (i < n) { const s = (x1 - x0) / n; w.set.add(rope([[x, 0.92, z], [x + s * 0.5, 0.52, z], [x + s, 0.92, z]], 0.055, '#c2283a')); } }
}

/** The drawing exactly as it was handed in, on slightly expensive paper. */
export function paintWork(c: HTMLCanvasElement, d: Doodle | null, note?: string) {
  const g = c.getContext('2d')!, S = c.width; g.setTransform(1, 0, 0, 1, 0, 0); g.fillStyle = '#fffaf0'; g.fillRect(0, 0, S, S);
  if (d) {
    // zoom gently towards small drawings so that nothing is a dot in a field of paper
    const b = inkBox(d) ?? { x: 200, y: 200, w: 600, h: 600 }; let x0 = b.x, y0 = b.y, x1 = b.x + b.w, y1 = b.y + b.h; for (const [x, y, r] of d.e) if (r > 3) { x0 = Math.min(x0, x - r); x1 = Math.max(x1, x + r); y0 = Math.min(y0, y - r); y1 = Math.max(y1, y + r); }
    const span = Math.max(560, x1 - x0 + 110, y1 - y0 + 110), k = S / span; g.setTransform(k, 0, 0, k, S / 2 - ((x0 + x1) / 2) * k, S / 2 - ((y0 + y1) / 2) * k);
    paintInk(g, d);
    for (const [x, y, r] of d.e) { if (r < 4) continue; g.fillStyle = '#fff'; g.strokeStyle = '#1d1a26'; g.lineWidth = Math.max(5, r * 0.13); g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); g.stroke(); g.fillStyle = '#0d0b12'; g.beginPath(); g.arc(x + r * 0.08, y + r * 0.2, r * 0.5, 0, 7); g.fill(); g.fillStyle = '#fff'; g.beginPath(); g.arc(x - r * 0.1, y + r * 0.02, r * 0.14, 0, 7); g.fill(); }
  }
  g.setTransform(1, 0, 0, 1, 0, 0);
  if (note) { g.save(); g.translate(S / 2, S / 2); g.rotate(-0.09); g.fillStyle = '#ffd34d'; g.fillRect(-S * 0.36, -S * 0.2, S * 0.72, S * 0.4); note.split('|').forEach((t, i, a) => letter(g, t, 0, (i - (a.length - 1) / 2) * S * 0.15, S * 0.64, S * 0.13)); g.restore(); }
}

let velvet: THREE.MeshStandardMaterial | null = null;
function cloth(): THREE.MeshStandardMaterial {
  if (!velvet) { velvet = std(canvasTex(256, 256, g => { for (let x = 0; x < 256; x++) { const v = Math.sin(x * 0.11) * 0.5 + Math.sin(x * 0.29 + 1) * 0.25; g.fillStyle = `rgb(${Math.round(176 + v * 46)},${Math.round(30 + v * 18)},${Math.round(46 + v * 20)})`; g.fillRect(x, 0, 1, 256); } g.fillStyle = '#f5b52e'; for (let i = 0; i < 16; i++) { g.beginPath(); g.arc(i * 16 + 8, 246, 9, 0, 7); g.fill(); } g.fillRect(0, 226, 256, 8); })); velvet.side = THREE.DoubleSide; velvet.userData.keep = true; }
  return velvet;
}

/** A framed picture on a nail. It swings when things hit it, and things will hit it. */
export class Work {
  readonly g = new THREE.Group(); /** turns about its own middle */ readonly body = new THREE.Group(); readonly plate: THREE.Mesh; readonly sheet: THREE.Mesh;
  private pic = document.createElement('canvas'); private tex: THREE.CanvasTexture; private pc = document.createElement('canvas'); private ptex: THREE.CanvasTexture;
  title = ''; rot = 0; vr = 0; rest = 0; private fall = -1; private flipT = -1; private next: (() => void) | null = null; x = 0; y = 0; z = 0;
  /** centre of the picture is at x, y */
  constructor(readonly p: Player | null, readonly d: Doodle | null, readonly size: number, hex: string, seed: number, o: { cloth?: boolean; res?: number } = {}) {
    const S = size, h = S / 2, pts: number[] = [], b = 0.13 + S * 0.045, R = h + b, per = Math.max(5, Math.round(S * 2.2));
    for (let side = 0; side < 4; side++) for (let i = 0; i < per * 4; i++) { const t = i / (per * 4), q = -R + t * 2 * R, out = R + Math.abs(Math.sin(t * Math.PI * per)) * 0.1 - 0.02 + (t < 0.09 || t > 0.91 ? 0.09 : 0); pts.push(...(side === 0 ? [q, -out] : side === 1 ? [out, q] : side === 2 ? [-q, out] : [-out, -q])); }
    const outer = cutShape(pts, 0.24, hex); const ring = cutShape([-h - 0.09, -h - 0.09, h + 0.09, -h - 0.09, h + 0.09, h + 0.09, -h - 0.09, h + 0.09], 0.29, seed % 2 ? '#7a4a1c' : '#5b2a34');
    this.pic.width = this.pic.height = o.res ?? 420; paintWork(this.pic, d); this.tex = new THREE.CanvasTexture(this.pic); this.tex.colorSpace = THREE.SRGBColorSpace; this.tex.anisotropy = 8;
    const face = new THREE.Mesh(new THREE.PlaneGeometry(S, S), std(this.tex)); face.position.z = 0.3; face.receiveShadow = true;
    const body = this.body; body.add(outer, ring, face); body.position.y = -h - 0.4; this.g.add(body);
    this.pc.width = 512; this.pc.height = 128; this.ptex = new THREE.CanvasTexture(this.pc); this.ptex.colorSpace = THREE.SRGBColorSpace; this.ptex.anisotropy = 8;
    const pw = Math.min(S + 0.3, 3.7); this.plate = new THREE.Mesh(new THREE.PlaneGeometry(pw, pw * 0.25), std(this.ptex, 0.7)); this.plate.castShadow = true; this.plate.visible = false;
    this.sheet = new THREE.Mesh(new THREE.PlaneGeometry(S + b * 2 + 0.22, S + b * 2 + 0.34), cloth()); this.sheet.castShadow = true; this.sheet.visible = !!o.cloth;
    this.rest = this.rot = wob(seed, 7.7) * 0.03;
  }
  hang(w: World, x: number, y: number, z = 0.02) { this.x = x; this.y = y; this.z = z; const h = this.size / 2; w.add(this.g, x, y + h + 0.4, z); w.add(this.plate, x, y - h - 0.25 - this.size * 0.045 - (this.plate.geometry as THREE.PlaneGeometry).parameters.height / 2, z + 0.12); w.add(this.sheet, x, y - 0.05, z + 0.42); return this; }
  move(x: number, y: number) { const dx = x - this.x, dy = y - this.y; for (const o of [this.g, this.plate]) { o.position.x += dx; o.position.y += dy; } this.x = x; this.y = y; }
  redraw(d: Doodle | null, note?: string) { paintWork(this.pic, d, note); this.tex.needsUpdate = true; }
  /** brass plate: a title, or the name of whoever is to blame */
  label(text: string, colour?: string) {
    const draw = () => { const g = this.pc.getContext('2d')!; g.fillStyle = colour ?? '#f3d27a'; g.fillRect(0, 0, 512, 128); g.fillStyle = colour ? '#fffdf6' : '#fbe6a6'; g.fillRect(10, 10, 492, 108); const long = !colour && text.length > 13, cut = long ? text.lastIndexOf(' ', Math.ceil(text.length / 2) + 2) : -1; if (cut > 0) { letter(g, text.slice(0, cut), 256, 41, 470, 54); letter(g, text.slice(cut + 1), 256, 92, 470, 54); } else letter(g, text, 256, 68, 470, 84); this.ptex.needsUpdate = true; };
    if (!this.plate.visible) { draw(); this.plate.visible = true; this.flipT = 0.5; } else { this.flipT = 0; this.next = draw; }
  }
  unveil() { this.fall = 0; }
  /** throw the velvet over it */
  cover() { this.sheet.visible = true; this.fall = -1; this.drape = 1; }
  private drape = 0; private plateV = NaN;
  /** something heavy went past and took the plate with it */
  knock() { this.plateV = 3; }
  get open() { return this.fall >= 0 || !this.sheet.visible; }
  update(dt: number) {
    this.vr += (-(this.rot - this.rest) * 46 - this.vr * 2.6) * dt; this.rot += this.vr * dt; this.g.rotation.z = this.rot;
    if (this.drape > 0) { this.drape = Math.max(0, this.drape - dt * 2.4); this.sheet.position.y = this.y - 0.05 + this.drape * this.drape * 9; this.sheet.position.z = this.z + 0.42; this.sheet.scale.setScalar(1); this.sheet.rotation.z = this.drape * 0.3; }
    if (!Number.isNaN(this.plateV) && this.plate.visible) { this.plateV -= 26 * dt; this.plate.position.y += this.plateV * dt; this.plate.position.z += dt * 2; this.plate.rotation.z += dt * 6; if (this.plate.position.y < -2) this.plate.visible = false; }
    if (this.fall >= 0 && this.sheet.visible) { this.fall += dt; const f = this.fall; this.sheet.position.y = this.y + 0.05 + f * 0.6 - f * f * 15; this.sheet.position.z = this.z + 0.42 + f * 1.4; this.sheet.scale.set(1 - f * 0.4, 1 - Math.min(0.6, f * 0.8), 1); this.sheet.rotation.z = Math.sin(f * 7) * 0.12; if (this.sheet.position.y < -2.5) this.sheet.visible = false; }
    if (this.flipT >= 0) { this.flipT += dt / 0.32; if (this.flipT >= 0.5 && this.next) { this.next(); this.next = null; } const k = Math.min(1, this.flipT); this.plate.scale.y = Math.max(0.02, Math.abs(Math.cos(k * Math.PI))) * (k >= 1 ? 1 : 1.1); if (k >= 1) this.flipT = -1; }
  }
}

/** Splashes of paint and tomato on any upright surface. One draw call, reused for ever. */
export class Stains {
  private m: THREE.InstancedMesh; private at = 0; private o = new THREE.Object3D(); private c = new THREE.Color(); private live: { i: number; x: number; y: number; z: number; r: number; s: number; t: number; life: number }[] = [];
  constructor(w: World, readonly max = 320, glow = false) {
    const shapes: THREE.Shape[] = []; const s = new THREE.Shape(); for (let i = 0; i <= 60; i++) { const a = (i / 60) * Math.PI * 2, r = 0.36 + Math.sin(a * 5 + 1) * 0.07 + Math.sin(a * 8 + 2) * 0.05 + Math.max(0, Math.sin(a * 3 + 4)) ** 6 * 0.2; if (i) s.lineTo(Math.cos(a) * r, Math.sin(a) * r); else s.moveTo(r, 0); } shapes.push(s);
    for (const [x, y, r] of [[0.72, 0.2, 0.09], [-0.6, 0.5, 0.07], [-0.3, -0.75, 0.11], [0.4, -0.66, 0.06], [0.2, 0.78, 0.06]] as const) { const q = new THREE.Shape(); q.absarc(x, y, r, 0, Math.PI * 2, false); shapes.push(q); }
    this.m = new THREE.InstancedMesh(new THREE.ShapeGeometry(shapes, 8), glow ? new THREE.MeshBasicMaterial({ color: '#fff' }) : new THREE.MeshStandardMaterial({ color: '#fff', roughness: 0.55 }), max); this.m.frustumCulled = false; this.m.receiveShadow = true; this.o.scale.setScalar(0); this.o.updateMatrix(); for (let i = 0; i < max; i++) { this.m.setMatrixAt(i, this.o.matrix); this.m.setColorAt(i, this.c); } w.set.add(this.m);
    w.every(dt => { for (const l of [...this.live]) { l.t += dt; if (l.t > l.life) this.live.splice(this.live.indexOf(l), 1); this.put(l.i, l.x, l.y - Math.max(0, l.t - 0.25) * 0.5, l.z, l.r, l.s * Math.max(0, Math.min(1, (l.life - l.t) * 2.5))); this.m.instanceMatrix.needsUpdate = true; } });
  }
  private put(i: number, x: number, y: number, z: number, r: number, s: number) { this.o.position.set(x, y, z); this.o.rotation.set(0, 0, r); this.o.scale.setScalar(Math.max(0.0001, s)); this.o.updateMatrix(); this.m.setMatrixAt(i, this.o.matrix); }
  add(x: number, y: number, z: number, size: number, hex: string, r: number, life = 0) { const i = this.at; this.at = (this.at + 1) % this.max; this.live = this.live.filter(l => l.i !== i); const Z = z + (i % 60) * 0.0012; this.put(i, x, y, Z, r, size); this.m.setColorAt(i, this.c.set(hex)); this.m.instanceMatrix.needsUpdate = true; this.m.instanceColor!.needsUpdate = true; if (life) this.live.push({ i, x, y, z: Z, r, s: size, t: 0, life }); }
}

/** One line that never lifts off the wall, and the enormous pencil responsible. `at` takes 0..1 and returns where the point is. */
export function endless(w: World, pts: [number, number][], z: number) {
  const path = new THREE.CatmullRomCurve3(pts.map(([x, y]) => new THREE.Vector3(x, y, z))), SEG = 1100, geo = new THREE.TubeGeometry(path, SEG, 0.13, 6), line = new THREE.Mesh(geo, paint('#e5342b', 0.6)); line.frustumCulled = false; geo.setDrawRange(0, 0); w.set.add(line);
  const pen = new THREE.Group(), rod = (a: number, b: number, h: number, y: number, hex: string) => { const m = new THREE.Mesh(new THREE.CylinderGeometry(a, b, h, 8), paint(hex, 0.7)); m.position.y = y; m.castShadow = true; pen.add(m); }; rod(0.1, 0.01, 0.25, 0.12, '#e5342b'); rod(0.3, 0.1, 0.5, 0.5, '#f0d3a0'); rod(0.3, 0.3, 2.6, 2.05, '#ffc61a'); rod(0.31, 0.31, 0.3, 3.5, '#c9ced6'); rod(0.28, 0.3, 0.45, 3.87, '#f56fae'); pen.visible = false; w.set.add(pen);
  const p = new THREE.Vector3(); let last = 0;
  return { at(k: number) { const i = Math.floor(Math.max(0, Math.min(1, k)) * SEG); geo.setDrawRange(0, i * 36); path.getPointAt(i / SEG, p); pen.visible = k > 0; pen.position.set(p.x, p.y, z + 0.4); const lean = Math.max(-0.7, Math.min(0.7, (p.x - last) * -4)); pen.rotation.z += (lean - 0.5 - pen.rotation.z) * 0.15; pen.rotation.x = 0.5; last = p.x; return p; } };
}
/** A bucket of paint with an appointment. */
export function bucket(w: World, hex: string): THREE.Group {
  const g = new THREE.Group(), tin = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 0.75, 1.3, 20, 1, true), new THREE.MeshStandardMaterial({ color: '#c9ced6', roughness: 0.4, side: THREE.DoubleSide })), top = disc(0.74, 0.05, '#aab1bb', 20), band = new THREE.Mesh(new THREE.CylinderGeometry(0.97, 0.93, 0.3, 20, 1, true), paint(hex, 0.5)), arm = new THREE.Mesh(new THREE.TorusGeometry(0.93, 0.05, 6, 20, Math.PI), paint('#6d7480', 0.5));
  top.position.y = -0.62; band.position.y = 0.45; arm.position.y = 0.6; tin.castShadow = true; g.add(tin, top, band, arm); w.set.add(g); return g;
}

/** The throne room. Seat height is SEAT, the chain hangs at CHAIN. */
export const SEAT = 2.05, CHAIN = 2.75;
export function lavatory(w: World, x: number) {
  const white = '#fdfcf8', g = new THREE.Group(), P = new THREE.MeshStandardMaterial({ color: white, roughness: 0.28 }), china = (a: number, b: number, c: number) => { const m = slab(a, b, c, white, { raw: true }); m.material = P; return m; };
  const lathe = new THREE.Mesh(new THREE.LatheGeometry([[0.001, 0], [0.95, 0], [1.0, 0.16], [0.66, 0.4], [0.58, 0.9], [0.86, 1.35], [1.42, 1.75], [1.5, 1.95], [1.2, 1.98], [1.1, 1.8], [0.001, 1.5]].map(([a, b]) => new THREE.Vector2(a, b)), 32), P); lathe.castShadow = lathe.receiveShadow = true; g.add(lathe);
  const seat = new THREE.Mesh(new THREE.TorusGeometry(1.24, 0.17, 10, 36), paint('#8d4f26', 0.6)); seat.rotation.x = Math.PI / 2; seat.position.y = SEAT - 0.02; seat.castShadow = true; g.add(seat);
  const water = new THREE.Mesh(new THREE.CircleGeometry(1.12, 24), paint('#7fd0ee', 0.3)); water.rotation.x = -Math.PI / 2; water.position.y = 1.82; g.add(water);
  const tank = china(3, 1.9, 0.9); tank.position.set(0, 2.25, -1.55); g.add(tank); const lid = china(3.3, 0.2, 1.15); lid.position.set(0, 4.12, -1.55); g.add(lid);
  g.position.set(x, 0, 2.3); w.set.add(g);
  const chain = new THREE.Group(); for (let i = 0; i < 17; i++) { const l = new THREE.Mesh(new THREE.TorusGeometry(0.1, 0.028, 6, 12), paint(TINT.gold, 0.5)); l.position.y = -i * 0.17; l.rotation.y = i % 2 ? Math.PI / 2 : 0; chain.add(l); } const h = new THREE.Mesh(new THREE.SphereGeometry(0.24, 14, 10), paint('#d8392f', 0.5)); h.position.y = -2.98; h.castShadow = true; chain.add(h); w.add(chain, x + CHAIN, 6.6, 1.6);
  const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 1.9, 10), paint(TINT.gold, 0.5)); pipe.rotation.z = Math.PI / 2; w.add(pipe, x + CHAIN + 0.85, 6.7, 1.6);
  const cistern = china(1.9, 1.1, 1.5); w.add(cistern, x + CHAIN + 2.4, 6.2, 0.9);
  // a roll for emergencies, a mat, and a duck shaped gap where dignity used to be
  const roll = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.5, 0.95, 22), P); roll.rotation.z = Math.PI / 2; roll.castShadow = true; w.add(roll, x - 3.3, 3.1, 0.7); const sheet = china(0.9, 1.5, 0.04); w.add(sheet, x - 3.3, 1.6, 1.18);
  const mat = disc(2.3, 0.06, '#f3a5b5', 40); mat.scale.z = 0.62; w.add(mat, x, 0.07, 4.2);
  // the geyser: streaky water that rushes upwards, wearing a crown of foam
  const rush = canvasTex(128, 128, q => { q.fillStyle = '#7ccdf0'; q.fillRect(0, 0, 128, 128); for (let i = 0; i < 26; i++) { q.fillStyle = i % 3 ? 'rgba(255,255,255,.55)' : 'rgba(52,150,205,.5)'; q.beginPath(); q.ellipse((wob(i, 3) * 0.5 + 0.5) * 128, (wob(i, 6) * 0.5 + 0.5) * 128, 3 + Math.abs(wob(i, 8)) * 4, 14 + Math.abs(wob(i, 9)) * 22, 0, 0, 7); q.fill(); } }, [2, 2]);
  const jet = new THREE.Group(), core = new THREE.Mesh(new THREE.CylinderGeometry(0.72, 1.0, 1, 18, 1, true), new THREE.MeshStandardMaterial({ map: rush, roughness: 0.2, emissive: '#2f7fa8', emissiveIntensity: 0.35 })); core.position.y = 0.5; jet.add(core); jet.visible = false; w.add(jet, x, 1.7, 2.3);
  const foam = new THREE.Group(), froth = new THREE.MeshStandardMaterial({ color: '#f4fcff', roughness: 0.6 }); for (let i = 0; i < 9; i++) { const a = (i / 9) * Math.PI * 2, b = new THREE.Mesh(new THREE.SphereGeometry(0.42 + (i % 3) * 0.1, 12, 9), froth); b.position.set(Math.cos(a) * 0.85, (i % 2) * 0.22, Math.sin(a) * 0.6); b.castShadow = true; foam.add(b); } foam.visible = false; w.add(foam, x, 0, 2.3);
  w.every((dt, t) => { rush.offset.y -= dt * 4.5; foam.rotation.y = t * 5; foam.visible = jet.visible; });
  return { chain, jet, foam, seat };
}

/** The room at the end of the red carpet. */
export function rotunda(w: World, x: number) {
  wall(w, x, 30, '#f0d9a0', '#d9a93f'); marble(w, x, 30, '#fff6e2', '#e9b9a4');
  for (const s of [-1, 1]) { column(w, x + s * 5.3, 0.9); column(w, x + s * 9.6, 0.7); }
  const arch: number[] = []; for (let i = 0; i <= 24; i++) { const a = (i / 24) * Math.PI; arch.push(Math.cos(a) * 4.6, 6.2 + Math.sin(a) * 4.6); } arch.push(-4.6, 0, 4.6, 0); const niche = cutShape(arch, 0.12, '#a3212f'); w.add(niche, x, 0, 0.02);
  const step = (r: number, y: number, hex: string) => { const d = disc(r, 0.5, hex, 60); d.scale.z = 0.6; w.add(d, x, y, 3.6); }; step(4.4, 0.45, '#fff6e2'); step(3.6, 0.9, TINT.gold);
  const carpet = slab(3, 0.05, 14, '#c2283a', { raw: true }); w.add(carpet, x, 0.02, 12);
  barrier(w, x - 9.4, x - 4.9, 1.9, 2); barrier(w, x + 4.9, x + 9.4, 1.9, 2);
  // two beams of light that somebody has clearly overpaid for
  const soft = canvasTex(128, 256, g => { for (let y = 0; y < 256; y++) { const half = 10 + (y / 256) * 50, q = g.createLinearGradient(64 - half, 0, 64 + half, 0), k = Math.min(1, y / 20) * (1 - (y / 256) ** 2) * 0.8; q.addColorStop(0, 'rgba(255,240,190,0)'); q.addColorStop(0.5, `rgba(255,240,190,${k})`); q.addColorStop(1, 'rgba(255,240,190,0)'); g.fillStyle = q; g.fillRect(0, y, 128, 1); } });
  // they hang behind the painting, so they light the room and never wash out the work
  const beam = new THREE.MeshBasicMaterial({ map: soft, transparent: true, opacity: 0.6, depthWrite: false, blending: THREE.AdditiveBlending });
  const cones = [-1, 1].map(i => { const c = new THREE.Mesh(new THREE.PlaneGeometry(7, 14), beam); c.geometry.translate(0, -7, 0); c.position.set(x + i * 5.5, 12.6, 0.17 + i * 0.01); c.rotation.z = -i * 0.4; c.visible = false; w.set.add(c); return c; });
  w.every((_, t) => cones.forEach((c, i) => { c.rotation.z = -(i ? 1 : -1) * 0.4 + Math.sin(t * 1.6 + i * 2) * 0.1; }));
  return { lights: (on: boolean) => { for (const c of cones) c.visible = on; } };
}

/** A shouting yellow star with a price on it. */
export function priceTag(text: string, r: number): THREE.Group {
  const g = new THREE.Group(), p: number[] = []; for (let i = 0; i < 32; i++) { const a = (i / 32) * Math.PI * 2, q = i % 2 ? r : r * 0.86; p.push(Math.cos(a) * q * 1.25, Math.sin(a) * q); } g.add(cutShape(p, 0.07, '#ffd02e'));
  const f = poster(r * 1.9, r * 1.1, (c, W, H) => { c.fillStyle = '#ffd02e'; c.fillRect(0, 0, W, H); const parts = text.split('|'); parts.forEach((t, i) => letter(c, t, W / 2, H * (parts.length > 1 ? 0.3 + i * 0.42 : 0.52), W * 0.96, H * (parts.length > 1 ? 0.42 : 0.6), { font: FONT.hand, colour: '#b3202f' })); }, { px: 200, depth: 0.02 }); f.position.set(0, -r * 0.55, 0.085); f.castShadow = false; g.add(f);
  g.rotation.z = -0.14; return g;
}
