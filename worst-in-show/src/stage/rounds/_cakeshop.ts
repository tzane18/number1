import * as THREE from 'three';
import { Pen } from '../../content/sketch';
import type { Doodle } from '../../shared/doodle';
import type { World } from '../world/world';
import { bunting, cutShape, disc, FONT, letter, paint, poster, slab, TINT } from '../world/kit';
import { CAKES, decorate, outline, sideOf, slice } from './_cake';

/** Everything made of cardboard and icing in Cut the Cake. */

export const S = 5.3; // how wide the 1000 unit cake square is on stage
export const CY = 4.15; // height of its middle
export const DEEP = 1.15;
export const wx = (x: number) => ((x - 500) / 1000) * S;
export const wy = (y: number) => ((500 - y) / 1000) * S;

/** A dog in a napkin. Same strokes for both faces, so the mouth can snap open and shut. */
export function dog(big: boolean, open: boolean): Doodle {
  const c = big ? 9 : 2, p = new Pen(8, big ? 71 : 77);
  if (big) p.scrub(c, 100, 320, 190, 680, 540, 7).oval(0, 22, 500, 370, 240, 230).line(c, 100, 270, 230, 195, 380, 215, 540).line(0, 18, 300, 170, 190, 200, 135, 400, 160, 590, 240, 610, 275, 440).line(c, 100, 735, 230, 805, 380, 790, 540).line(0, 18, 700, 170, 810, 200, 865, 400, 845, 590, 760, 610, 725, 440);
  else p.scrub(c, 100, 320, 240, 680, 540, 6).oval(0, 22, 500, 390, 240, 215).line(c, 70, 300, 250, 235, 130, 390, 200).line(0, 20, 280, 310, 205, 85, 430, 190).line(c, 70, 700, 250, 765, 130, 610, 200).line(0, 20, 720, 310, 795, 85, 570, 190);
  p.scrub(c, 110, 330, 650, 670, 900, 5).line(0, 20, 290, 600, 240, 920, 760, 920, 710, 600);
  // napkin
  p.scrub(11, 90, 360, 690, 640, 830, 4).line(0, 16, 320, 640, 330, 860, 500, 895, 670, 860, 680, 640);
  for (const [x, y] of [[400, 730], [500, 770], [600, 730], [430, 830], [570, 830]] as const) p.dot(big ? 1 : 6, 44, x, y);
  p.line(big ? 1 : 6, 34, 300, 640, 500, 675, 700, 640);
  if (open) p.scrub(0, 90, 400, 470, 600, 610, 5).oval(0, 40, 500, 530, 165, 115).line(8, 70, 430, 610, 500, 590, 570, 610).line(11, 40, 385, 470, 400, 510).line(11, 40, 470, 450, 475, 490).line(11, 40, 530, 450, 528, 490).line(11, 40, 615, 470, 600, 510).dot(0, 86, 500, 400);
  else p.scrub(big ? 12 : 11, 80, 410, 440, 590, 540, 4).dot(0, 86, 500, 410).line(0, 17, 500, 440, 500, 520, 420, 560, 375, 525).line(0, 17, 500, 520, 580, 560, 625, 525).line(8, 46, 545, 565, 550, 610);
  return p.eyes([405, 300, big ? 66 : 80], [595, 300, big ? 72 : 74]).done();
}

const textures = new Map<string, THREE.MeshStandardMaterial>();
/** The painted top of a cake, mapped in stage units so pieces keep their part of the picture. */
function icing(id: string): THREE.MeshStandardMaterial {
  const c = document.createElement('canvas'); c.width = c.height = 1024; const g = c.getContext('2d')!; g.scale(1.024, 1.024); decorate(g, id);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; t.repeat.set(1 / S, 1 / S); t.offset.set(0.5, 0.5);
  return new THREE.MeshStandardMaterial({ map: t, roughness: 0.6 });
}
const dollop = new THREE.SphereGeometry(0.17, 10, 8);
dollop.userData.keep = true;
/** One bit of cake: sponge, jam, sponge, icing, and piped cream round the outside. `bits` are outlines in cake units. */
export function cakePiece(id: string, bits: number[][], keep: (x: number, y: number) => boolean = () => true): THREE.Group {
  const o = new THREE.Group(), r = CAKES[id]!; let top = textures.get(id); if (!top) { top = icing(id); textures.set(id, top); top.userData.keep = true; }
  for (const b of bits) {
    const s = new THREE.Shape(); for (let i = 0; i < b.length; i += 2) if (i) s.lineTo(wx(b[i]!), wy(b[i + 1]!)); else s.moveTo(wx(b[i]!), wy(b[i + 1]!)); s.closePath();
    const layer = (z: number, d: number, face: THREE.Material, side: THREE.Material, bevel = 0) => { const m = new THREE.Mesh(new THREE.ExtrudeGeometry(s, { depth: d, bevelEnabled: bevel > 0, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 2, curveSegments: 1 }), [face, side]); m.position.z = z; m.castShadow = m.receiveShadow = true; o.add(m); };
    const sponge = paint('#f6d58c'), jam = paint('#cf2f3a');
    layer(0, 0.36, sponge, sponge); layer(0.36, 0.13, jam, jam, 0.03); layer(0.49, 0.36, sponge, sponge); layer(0.88, 0.16, top, paint(r.icing), 0.06);
  }
  const p = outline(id), at: [number, number][] = []; let gap = 0;
  for (let i = 0, n = p.length; i < n; i += 2) { const j = (i + 2) % n, dx = p[j]! - p[i]!, dy = p[j + 1]! - p[i + 1]!, L = Math.hypot(dx, dy); let q = gap; for (; q < L; q += 62) { const x = p[i]! + (dx * q) / L, y = p[i + 1]! + (dy * q) / L; if (keep(x, y)) at.push([x, y]); } gap = q - L; }
  if (at.length) { const m = new THREE.InstancedMesh(dollop, paint('#fffaf0', 0.6), at.length), q = new THREE.Object3D(); at.forEach(([x, y], i) => { q.position.set(wx(x), wy(y), DEEP - 0.02); q.scale.set(1, 1, 0.8 + (i % 3) * 0.14); q.updateMatrix(); m.setMatrixAt(i, q.matrix); }); m.castShadow = true; m.frustumCulled = false; o.add(m); }
  return o;
}
export function scrap(o: THREE.Object3D) { o.traverse(m => { const k = m as THREE.Mesh; if (k.isMesh && !k.geometry.userData.keep) k.geometry.dispose(); }); o.removeFromParent(); }
export { outline, sideOf, slice };

/** A big flat knife pointing along +x, tip at the origin. */
export function knife(size = 1): THREE.Group {
  const g = new THREE.Group(), b = cutShape([0, 0, -0.5, 0.36, -2.5, 0.4, -2.5, -0.26, -0.3, -0.24], 0.08, '#dfe6ec'), h = cutShape([-2.45, 0.3, -3.9, 0.34, -4.05, 0.08, -3.9, -0.2, -2.45, -0.16], 0.2, '#d8392f');
  h.position.z = -0.06; g.add(b, h); for (const x of [-2.8, -3.2, -3.6]) { const d = new THREE.Mesh(new THREE.CircleGeometry(0.07, 12), paint(TINT.gold)); d.position.set(x, 0.07, 0.15); g.add(d); }
  g.scale.setScalar(size); return g;
}

/** Big painted numbers that float in the world, always facing the front. */
export function label(text: string, h: number, colour: string = TINT.ink, card = false): THREE.Sprite {
  const c = document.createElement('canvas'), g = c.getContext('2d')!, F = '800 190px Shantell, sans-serif'; g.font = F; const w = Math.ceil(g.measureText(text).width) + 70; c.width = w; c.height = 250; g.font = F; g.textBaseline = 'middle'; g.lineJoin = 'round'; g.lineWidth = 44; g.strokeStyle = '#fffdf6'; if (card) { g.fillStyle = '#fffdf6'; g.strokeStyle = colour; g.lineWidth = 14; g.beginPath(); g.roundRect(8, 8, w - 16, 234, 70); g.fill(); g.stroke(); } else g.strokeText(text, 35, 132); g.fillStyle = colour; g.fillText(text, 35, 132);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, depthTest: false, transparent: true })); s.scale.set((h * w) / 250, h, 1); s.renderOrder = 45; s.userData.w = (h * w) / 250; s.userData.h = h; return s;
}

/** A heap of whipped cream with a cherry, to wear. */
export function creamHat(): THREE.Group { const g = new THREE.Group(), m = paint('#fffaf0', 0.6); for (const [x, y, r] of [[-0.3, 0.02, 0.3], [0.28, 0, 0.32], [0, 0.1, 0.38], [-0.08, 0.38, 0.27], [0.05, 0.6, 0.15]] as const) { const b = new THREE.Mesh(new THREE.SphereGeometry(r, 12, 9), m); b.position.set(x, y, 0.12); b.castShadow = true; g.add(b); } const c = new THREE.Mesh(new THREE.SphereGeometry(0.13, 10, 8), paint('#d8202c', 0.4)); c.position.set(0.06, 0.8, 0.14); g.add(c); return g; }

/** The tea room: striped wallpaper, a table the size of a tennis court, and a doily to hang the cake on. */
export function room(w: World) {
  for (const m of textures.values()) { m.map?.dispose(); m.dispose(); } textures.clear();
  const wall = poster(52, 22, (g, W, H) => { const n = 34; for (let i = 0; i < n; i++) { g.fillStyle = i % 2 ? '#2f8f8a' : '#39a099'; g.fillRect((i * W) / n, 0, W / n + 1, H); } g.fillStyle = 'rgba(255,244,214,.5)'; for (let i = 0; i < n; i += 2) for (let j = 0; j < 13; j++) { const x = ((i + 0.5) * W) / n, y = ((j + (i % 4 ? 0.5 : 0)) * H) / 12; for (let k = 0; k < 5; k++) { const a = (k / 5) * 6.283; g.beginPath(); g.arc(x + Math.cos(a) * 7, y + Math.sin(a) * 7, 5, 0, 7); g.fill(); } } }, { px: 34 }); wall.castShadow = false; w.add(wall, 0, -5, -8);
  const rail = slab(52, 0.35, 0.3, TINT.cream); w.add(rail, 0, 0.4, -7.8); const dado = slab(52, 6, 0.2, '#f3e3c2'); w.add(dado, 0, -5.4, -7.85);
  // portraits of earlier winners
  const frame = (x: number, y: number, wd: number, h: number, tilt: number, big: boolean, name: string) => { const o = new THREE.Group(); const f = slab(wd + 0.6, h + 0.6, 0.2, TINT.gold, { raw: true }); o.add(f); const c = poster(wd, h, (g, W, H) => { g.fillStyle = big ? '#7f3340' : '#30416f'; g.fillRect(0, 0, W, H); g.fillStyle = TINT.cream; g.fillRect(W * 0.12, H * 0.84, W * 0.76, H * 0.12); letter(g, name, W / 2, H * 0.905, W * 0.7, H * 0.09, { font: FONT.show, weight: 400 }); }, { px: 90 }); c.position.set(0, 0.3, 0.1); o.add(c); o.rotation.z = tilt; w.add(o, x, y, -7.6); const d = w.prop(dog(big, false), h * 0.72, x, y + 0.3 + h * 0.15, -7.4, { still: true }); d.mesh.rotation.z = tilt; };
  frame(-11.4, 5.7, 2.5, 3.1, 0.06, false, 'Lord Biscuit'); frame(11.2, 5.5, 2.5, 3.1, -0.08, true, 'Aunt Gravy');
  w.add(bunting([-15, 9.6, -6.6], [0, 9.2, -6.6], 17)); w.add(bunting([0, 9.2, -6.6], [15, 9.6, -6.6], 17));
  // the table and its cloth
  const ging = document.createElement('canvas'); ging.width = ging.height = 128; const gg = ging.getContext('2d')!; gg.fillStyle = '#fff6ec'; gg.fillRect(0, 0, 128, 128); gg.fillStyle = 'rgba(226,84,110,.42)'; gg.fillRect(0, 0, 64, 128); gg.fillRect(0, 0, 128, 64);
  const gt = new THREE.CanvasTexture(ging); gt.wrapS = gt.wrapT = THREE.RepeatWrapping; gt.colorSpace = THREE.SRGBColorSpace; gt.repeat.set(16, 5); gt.anisotropy = 8;
  const top = new THREE.Mesh(new THREE.PlaneGeometry(34, 9.4), new THREE.MeshStandardMaterial({ map: gt, roughness: 0.95 })); top.rotation.x = -Math.PI / 2; top.receiveShadow = true; w.add(top, 0, 0, 1.9);
  const ft = gt.clone(); ft.repeat.set(16, 1.5); const drop = new THREE.Mesh(new THREE.PlaneGeometry(34, 3), new THREE.MeshStandardMaterial({ map: ft, roughness: 0.95 })); w.add(drop, 0, -1.5, 6.6);
  for (let i = 0; i < 24; i++) { const s = new THREE.Mesh(new THREE.CircleGeometry(0.72, 18, Math.PI, Math.PI), paint(i % 2 ? '#fff6ec' : '#e2546e')); s.position.set((i - 11.5) * 1.42, -0.12, 6.66); s.castShadow = true; w.set.add(s); }
  // doily and stand
  const pts: number[] = []; for (let i = 0; i < 160; i++) { const a = (i / 160) * Math.PI * 2, r = 3.32 + Math.abs(Math.sin(a * 12)) * 0.3; pts.push(Math.cos(a) * r, Math.sin(a) * r); }
  const lace = cutShape(pts, 0.1, '#fffaf0'); w.add(lace, 0, CY, -0.5);
  for (let i = 0; i < 24; i++) { const a = ((i + 0.5) / 24) * Math.PI * 2, h = new THREE.Mesh(new THREE.CircleGeometry(0.13, 14), paint('#2f8f8a')); h.position.set(Math.cos(a) * 3.22, CY + Math.sin(a) * 3.22, -0.385); w.set.add(h); }
  const gold = new THREE.Mesh(new THREE.RingGeometry(2.86, 2.96, 72), paint(TINT.gold)); gold.position.set(0, CY, -0.38); gold.receiveShadow = true; w.set.add(gold);
  for (const s of [-1, 1]) { const leg = slab(0.24, 4.2, 0.16, TINT.cardDark, { raw: true }); leg.rotation.z = s * 0.2; w.add(leg, s * 1.9, 0, -0.75); } const foot = slab(4.6, 0.28, 0.9, TINT.cardDark); w.add(foot, 0, 0, -0.6);
  // the plate where the cutter is served
  const plate = disc(1.55, 0.12, '#fffdf6', 48); w.add(plate, 0, 0.13, 4.1); const rim = new THREE.Mesh(new THREE.TorusGeometry(1.45, 0.09, 8, 48), paint('#3f7fc4')); rim.rotation.x = Math.PI / 2; w.add(rim, 0, 0.14, 4.1);
  // more pudding at the ends of the table
  const bun = (x: number, z: number, col: string, n: number) => { for (let i = 0; i < n; i++) { const c = disc(0.62 - i * 0.12, 0.42, i % 2 ? '#fffaf0' : col, 28); w.add(c, x, 0.42 * (i + 1), z); } const b = new THREE.Mesh(new THREE.SphereGeometry(0.17, 12, 9), paint('#d8202c', 0.4)); b.castShadow = true; w.add(b, x, 0.42 * n + 0.13, z); };
  bun(-12.3, 1, '#f79ab8', 4); bun(12.4, 1.2, '#ffcf45', 4); bun(-13.6, 2.6, '#b89af0', 3); bun(13.8, 2.9, '#8fce7c', 3);
}
