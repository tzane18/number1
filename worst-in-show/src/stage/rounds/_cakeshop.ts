import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { Pen } from '../../content/sketch';
import type { Doodle } from '../../shared/doodle';
import type { World } from '../world/world';
import { bunting, cutShape, disc, FONT, letter, paint, poster, slab, TINT } from '../world/kit';
import { CAKES, decorate, outline, sideOf, slice, type Order } from './_cake';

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

/** A goose who has found the cutlery. */
export const GOOSE = new Pen(7, 83).scrub(11, 90, 330, 600, 690, 800, 5).line(11, 90, 560, 620, 540, 430, 555, 260).dot(11, 170, 560, 220)
  .line(0, 20, 300, 610, 250, 540, 330, 590, 480, 590, 490, 420, 480, 250, 510, 160, 600, 140, 650, 210, 630, 300, 620, 450, 660, 590, 740, 690, 690, 820, 480, 850, 340, 780, 300, 610)
  .line(2, 46, 640, 215, 760, 230).line(2, 46, 640, 255, 750, 290).line(0, 14, 640, 235, 750, 258).line(0, 16, 400, 690, 500, 740, 600, 680).line(0, 18, 525, 150, 610, 185).eyes([570, 210, 46]).done();

const textures = new Map<string, THREE.MeshStandardMaterial>();
/** The painted top of a cake, mapped in stage units so pieces keep their part of the picture. */
function icing(id: string, o: Pick<Order, 'jelly' | 'tops'>): THREE.MeshStandardMaterial {
  const c = document.createElement('canvas'); c.width = c.height = 1024; const g = c.getContext('2d')!; g.scale(1.024, 1.024); decorate(g, id, o);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; t.repeat.set(1 / S, 1 / S); t.offset.set(0.5, 0.5);
  return o.jelly ? new THREE.MeshStandardMaterial({ map: t, roughness: 0.18, transparent: true, opacity: 0.93 }) : new THREE.MeshStandardMaterial({ map: t, roughness: 0.6 });
}
const dollop = new THREE.SphereGeometry(0.17, 10, 8);
dollop.userData.keep = true;
const flame = new THREE.SphereGeometry(0.1, 8, 7); flame.userData.keep = true;
const gels = new Map<string, THREE.MeshStandardMaterial>();
/** clear and shiny, for the sides of a jelly */
const gel = (c: string) => { let m = gels.get(c); if (!m) { m = new THREE.MeshStandardMaterial({ color: c, roughness: 0.12, transparent: true, opacity: 0.72, emissive: c, emissiveIntensity: 0.18 }); m.userData.keep = true; gels.set(c, m); } return m; };
/** One bit of cake: sponge, jam, sponge, icing, and piped cream round the outside. `bits` are outlines in cake units. */
export function cakePiece(order: Pick<Order, 'id' | 'jelly' | 'tops'>, bits: number[][], keep: (x: number, y: number) => boolean = () => true): THREE.Group {
  const o = new THREE.Group(), id = order.id, r = CAKES[id]!; let top = textures.get(id); if (!top) { top = icing(id, order); textures.set(id, top); top.userData.keep = true; }
  for (const b of bits) {
    const s = new THREE.Shape(); for (let i = 0; i < b.length; i += 2) if (i) s.lineTo(wx(b[i]!), wy(b[i + 1]!)); else s.moveTo(wx(b[i]!), wy(b[i + 1]!)); s.closePath();
    const layer = (z: number, d: number, face: THREE.Material, side: THREE.Material, bevel = 0) => { const m = new THREE.Mesh(new THREE.ExtrudeGeometry(s, { depth: d, bevelEnabled: bevel > 0, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 2, curveSegments: 1 }), [face, side]); m.position.z = z; m.castShadow = m.receiveShadow = true; o.add(m); };
    if (order.jelly) { layer(0.1, 0.9, top, gel(r.icing), 0.09); continue; }
    const sponge = paint('#f6d58c'), jam = paint('#cf2f3a');
    layer(0, 0.36, sponge, sponge); layer(0.36, 0.13, jam, jam, 0.03); layer(0.49, 0.36, sponge, sponge); layer(0.88, 0.16, top, paint(r.icing), 0.06);
  }
  const lit = order.tops.filter(t => t.k === 'candle' && keep(t.x, t.y));
  if (lit.length) { const m = new THREE.InstancedMesh(flame, glow(), lit.length), q = new THREE.Object3D(); lit.forEach((t, i) => { q.position.set(wx(t.x + Math.sin(t.r) * 142), wy(t.y - Math.cos(t.r) * 142), DEEP + 0.16); q.rotation.z = -t.r; q.scale.set(1.35, 2.5, 0.8); q.updateMatrix(); m.setMatrixAt(i, q.matrix); }); m.frustumCulled = false; o.add(m); }
  if (order.jelly) return o;
  const p = outline(id), at: [number, number][] = []; let gap = 0;
  for (let i = 0, n = p.length; i < n; i += 2) { const j = (i + 2) % n, dx = p[j]! - p[i]!, dy = p[j + 1]! - p[i + 1]!, L = Math.hypot(dx, dy); let q = gap; for (; q < L; q += 62) { const x = p[i]! + (dx * q) / L, y = p[i + 1]! + (dy * q) / L; if (keep(x, y)) at.push([x, y]); } gap = q - L; }
  if (at.length) { const m = new THREE.InstancedMesh(dollop, paint('#fffaf0', 0.6), at.length), q = new THREE.Object3D(); at.forEach(([x, y], i) => { q.position.set(wx(x), wy(y), DEEP - 0.02); q.scale.set(1, 1, 0.8 + (i % 3) * 0.14); q.updateMatrix(); m.setMatrixAt(i, q.matrix); }); m.castShadow = true; m.frustumCulled = false; o.add(m); }
  return o;
}
let glowing: THREE.MeshBasicMaterial | null = null; const glow = () => { if (!glowing) { glowing = new THREE.MeshBasicMaterial({ color: '#ffd45e' }); glowing.userData.keep = true; } return glowing; };
export function scrap(o: THREE.Object3D) { o.traverse(m => { const k = m as THREE.Mesh; if (k.isMesh && !k.geometry.userData.keep) k.geometry.dispose(); }); o.removeFromParent(); }
export { outline, sideOf, slice };

/** A big flat knife pointing along +x, tip at the origin. */
export function knife(size = 1, handle = '#d8392f'): THREE.Group {
  const g = new THREE.Group(), b = cutShape([0, 0, -0.5, 0.36, -2.5, 0.4, -2.5, -0.26, -0.3, -0.24], 0.08, '#dfe6ec'), h = cutShape([-2.45, 0.3, -3.9, 0.34, -4.05, 0.08, -3.9, -0.2, -2.45, -0.16], 0.2, handle);
  h.position.z = -0.06; g.add(b, h); if (size < 1) for (const m of [b, h]) { m.material = (m.material as THREE.Material[])[0]!; m.castShadow = false; } else for (const x of [-2.8, -3.2, -3.6]) { const d = new THREE.Mesh(new THREE.CircleGeometry(0.07, 12), paint(TINT.gold)); d.position.set(x, 0.07, 0.15); g.add(d); }
  g.scale.setScalar(size); return g;
}

/** Big painted numbers that float in the world, always facing the front. */
export function label(text: string, h: number, colour: string = TINT.ink, card = false): THREE.Sprite {
  const c = document.createElement('canvas'), g = c.getContext('2d')!, F = '800 190px Shantell, sans-serif'; g.font = F; const w = Math.ceil(g.measureText(text).width) + 70; c.width = w; c.height = 250; g.font = F; g.textBaseline = 'middle'; g.lineJoin = 'round'; g.lineWidth = 44; g.strokeStyle = '#fffdf6'; if (card) { g.fillStyle = '#fffdf6'; g.strokeStyle = colour; g.lineWidth = 14; g.beginPath(); g.roundRect(8, 8, w - 16, 234, 70); g.fill(); g.stroke(); } else g.strokeText(text, 35, 132); g.fillStyle = colour; g.fillText(text, 35, 132);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, depthTest: false, transparent: true })); s.scale.set((h * w) / 250, h, 1); s.renderOrder = 45; s.userData.w = (h * w) / 250; s.userData.h = h; return s;
}

/** A number that can change its mind while the room watches. */
export function ticker(h: number): { o: THREE.Sprite; set(text: string, c?: string): void; bin(): void } {
  const c = document.createElement('canvas'), g = c.getContext('2d')!; c.width = 420; c.height = 250; const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; const m = new THREE.SpriteMaterial({ map: t, depthTest: false, transparent: true }), o = new THREE.Sprite(m), w = (h * 420) / 250; o.scale.set(w, h, 1); o.renderOrder = 45; o.userData.w = w; o.userData.h = h; let was = '';
  return { o, set(text, col = TINT.ink) { if (was === text + col) return; was = text + col; g.clearRect(0, 0, 420, 250); let s = 190; const F = () => `800 ${s}px Shantell, sans-serif`; g.font = F(); while (g.measureText(text).width > 350) { s -= 8; g.font = F(); } g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round'; g.lineWidth = 44; g.strokeStyle = '#fffdf6'; g.strokeText(text, 210, 132); g.fillStyle = col; g.fillText(text, 210, 132); t.needsUpdate = true; }, bin() { t.dispose(); m.dispose(); o.removeFromParent(); } };
}

/** What the dogs wear when there is something to celebrate. Origin where it meets the head, one unit is one dog. */
export function finery(kind: 'cone' | 'topper' | 'veil', c: string): THREE.Group {
  const g = new THREE.Group();
  if (kind === 'cone') { const m = cutShape([-0.2, 0, 0, 0.56, 0.2, 0], 0.04, c); g.add(m); for (const [x, y] of [[-0.05, 0.12], [0.07, 0.2], [-0.02, 0.32]] as const) { const d = new THREE.Mesh(new THREE.CircleGeometry(0.035, 12), paint('#fffaf0')); d.position.set(x, y, 0.06); g.add(d); } const p = new THREE.Mesh(new THREE.SphereGeometry(0.07, 10, 8), paint('#fffaf0')); p.position.set(0, 0.57, 0.03); g.add(p); }
  else if (kind === 'topper') { g.add(cutShape([-0.34, 0, 0.34, 0, 0.34, 0.07, 0.21, 0.07, 0.23, 0.46, -0.23, 0.46, -0.21, 0.07, -0.34, 0.07], 0.05, '#2b2a44')); const b = cutShape([-0.22, 0.07, 0.22, 0.07, 0.22, 0.15, -0.22, 0.15], 0.02, c); b.position.z = 0.06; g.add(b); }
  else { const v = cutShape([-0.5, -0.85, -0.38, -0.1, -0.18, 0.12, 0.18, 0.12, 0.38, -0.1, 0.5, -0.85], 0.02, '#ffffff'); v.position.z = -0.2; g.add(v); for (let i = 0; i < 7; i++) { const a = (i / 6 - 0.5) * 1.5, d = new THREE.Mesh(new THREE.SphereGeometry(0.065, 8, 6), paint(i % 2 ? '#ffffff' : c)); d.position.set(Math.sin(a) * 0.32, Math.cos(a) * 0.14 - 0.08, 0.08); g.add(d); } }
  return g;
}

/** A heap of whipped cream with a cherry, to wear. */
const tinted = (g: THREE.BufferGeometry, c: string) => { const k = new THREE.Color(c), n = g.attributes.position!.count, l = new Float32Array(n * 3); for (let i = 0; i < n; i++) k.toArray(l, i * 3); return g.setAttribute('color', new THREE.BufferAttribute(l, 3)); };
// one piece, one colour per corner: thirty of these are worn at once
const heap = mergeGeometries([...([[-0.3, 0.02, 0.3], [0.28, 0, 0.32], [0, 0.1, 0.38], [-0.08, 0.38, 0.27], [0.05, 0.6, 0.15]] as const).map(([x, y, r]) => tinted(new THREE.SphereGeometry(r, 12, 9).translate(x, y, 0.12), '#fffaf0')), tinted(new THREE.SphereGeometry(0.13, 10, 8).translate(0.06, 0.8, 0.14), '#d8202c')]), cream = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55 }); heap.userData.keep = cream.userData.keep = true;
export function creamHat(): THREE.Group { const g = new THREE.Group(); g.add(new THREE.Mesh(heap, cream)); return g; }

/** The tea room: striped wallpaper, a table the size of a tennis court, and a doily to hang the cake on. */
export interface Look { a: string; b: string; dot: string; rail: string; dado: string; cloth: string; check: string; hole: string; wood: string; flags?: string[] }
export const LOOKS: Record<string, Look> = {
  '': { a: '#2f8f8a', b: '#39a099', dot: 'rgba(255,244,214,.5)', rail: TINT.cream, dado: '#f3e3c2', cloth: '#fff6ec', check: '226,84,110', hole: '#2f8f8a', wood: TINT.cardDark },
  birthday: { a: '#5b3fa0', b: '#6a4bb5', dot: 'rgba(255,214,90,.85)', rail: '#ffd34d', dado: '#4a3288', cloth: '#fff3c9', check: '255,150,40', hole: '#5b3fa0', wood: '#7a4a32' },
  wedding: { a: '#f3c1cc', b: '#f8d3da', dot: 'rgba(255,255,255,.95)', rail: '#ffffff', dado: '#fbe9e4', cloth: '#ffffff', check: '214,190,140', hole: '#e8a0b2', wood: '#d9b45a', flags: ['#ffffff', '#f7b9c6', '#ffffff', '#e8c96a'] },
  jelly: { a: '#20356f', b: '#28427f', dot: 'rgba(150,255,190,.55)', rail: '#9ef0b0', dado: '#1b2b5c', cloth: '#d9ffe3', check: '60,190,120', hole: '#20356f', wood: '#3c4f8f', flags: ['#ff6f91', '#9ef0b0', '#ffe05a', '#7cc4ff'] },
};
export function room(w: World, look: Look = LOOKS['']!, kind = '') {
  for (const m of textures.values()) { m.map?.dispose(); m.dispose(); } textures.clear();
  const wall = poster(52, 22, (g, W, H) => { const n = 34; for (let i = 0; i < n; i++) { g.fillStyle = i % 2 ? look.a : look.b; g.fillRect((i * W) / n, 0, W / n + 1, H); } g.fillStyle = look.dot; for (let i = 0; i < n; i += 2) for (let j = 0; j < 13; j++) { const x = ((i + 0.5) * W) / n, y = ((j + (i % 4 ? 0.5 : 0)) * H) / 12; for (let k = 0; k < 5; k++) { const a = (k / 5) * 6.283; g.beginPath(); g.arc(x + Math.cos(a) * 7, y + Math.sin(a) * 7, 5, 0, 7); g.fill(); } } }, { px: 34 }); wall.castShadow = false; w.add(wall, 0, -5, -8);
  const rail = slab(52, 0.35, 0.3, look.rail); w.add(rail, 0, 0.4, -7.8); const dado = slab(52, 6, 0.2, look.dado); w.add(dado, 0, -5.4, -7.85);
  // portraits of earlier winners
  const frame = (x: number, y: number, wd: number, h: number, tilt: number, big: boolean, name: string) => { const o = new THREE.Group(); const f = slab(wd + 0.6, h + 0.6, 0.2, TINT.gold, { raw: true }); o.add(f); const c = poster(wd, h, (g, W, H) => { g.fillStyle = big ? '#7f3340' : '#30416f'; g.fillRect(0, 0, W, H); g.fillStyle = TINT.cream; g.fillRect(W * 0.12, H * 0.84, W * 0.76, H * 0.12); letter(g, name, W / 2, H * 0.905, W * 0.7, H * 0.09, { font: FONT.show, weight: 400 }); }, { px: 90 }); c.position.set(0, 0.3, 0.1); o.add(c); o.rotation.z = tilt; w.add(o, x, y, -7.6); const d = w.prop(dog(big, false), h * 0.72, x, y + 0.3 + h * 0.15, -7.4, { still: true }); d.mesh.rotation.z = tilt; };
  frame(-11.4, 5.7, 2.5, 3.1, 0.06, false, 'Lord Biscuit'); frame(11.2, 5.5, 2.5, 3.1, -0.08, true, 'Aunt Gravy');
  w.add(bunting([-15, 9.6, -6.6], [0, 9.2, -6.6], 17, look.flags)); w.add(bunting([0, 9.2, -6.6], [15, 9.6, -6.6], 17, look.flags));
  // the table and its cloth
  const ging = document.createElement('canvas'); ging.width = ging.height = 128; const gg = ging.getContext('2d')!; gg.fillStyle = look.cloth; gg.fillRect(0, 0, 128, 128); gg.fillStyle = `rgba(${look.check},.42)`; gg.fillRect(0, 0, 64, 128); gg.fillRect(0, 0, 128, 64);
  const gt = new THREE.CanvasTexture(ging); gt.wrapS = gt.wrapT = THREE.RepeatWrapping; gt.colorSpace = THREE.SRGBColorSpace; gt.repeat.set(16, 5); gt.anisotropy = 8;
  const top = new THREE.Mesh(new THREE.PlaneGeometry(34, 9.4), new THREE.MeshStandardMaterial({ map: gt, roughness: 0.95 })); top.rotation.x = -Math.PI / 2; top.receiveShadow = true; w.add(top, 0, 0, 1.9);
  const ft = gt.clone(); ft.repeat.set(16, 1.5); const drop = new THREE.Mesh(new THREE.PlaneGeometry(34, 3), new THREE.MeshStandardMaterial({ map: ft, roughness: 0.95 })); w.add(drop, 0, -1.5, 6.6);
  const many = (geo: THREE.BufferGeometry, n: number, at: (o: THREE.Object3D, i: number) => string) => { const m = new THREE.InstancedMesh(geo, new THREE.MeshStandardMaterial({ roughness: 0.95 }), n), o = new THREE.Object3D(), c = new THREE.Color(); for (let i = 0; i < n; i++) { const hex = at(o, i); o.updateMatrix(); m.setMatrixAt(i, o.matrix); m.setColorAt(i, c.set(hex)); } m.frustumCulled = false; w.set.add(m); return m; };
  const trim = `#${look.check.split(',').map(v => Number(v).toString(16).padStart(2, '0')).join('')}`; many(new THREE.CircleGeometry(0.72, 18, Math.PI, Math.PI), 24, (o, i) => { o.position.set((i - 11.5) * 1.42, -0.12, 6.66); return i % 2 ? look.cloth : trim; }).castShadow = true;
  // doily and stand
  const pts: number[] = []; for (let i = 0; i < 160; i++) { const a = (i / 160) * Math.PI * 2, r = 3.32 + Math.abs(Math.sin(a * 12)) * 0.3; pts.push(Math.cos(a) * r, Math.sin(a) * r); }
  const lace = cutShape(pts, 0.1, '#fffaf0'); w.add(lace, 0, CY, -0.5);
  many(new THREE.CircleGeometry(0.13, 14), 24, (o, i) => { const a = ((i + 0.5) / 24) * Math.PI * 2; o.position.set(Math.cos(a) * 3.22, CY + Math.sin(a) * 3.22, -0.385); return look.hole; });
  const gold = new THREE.Mesh(new THREE.RingGeometry(2.86, 2.96, 72), paint(TINT.gold)); gold.position.set(0, CY, -0.38); gold.receiveShadow = true; w.set.add(gold);
  for (const s of [-1, 1]) { const leg = slab(0.24, 4.2, 0.16, look.wood, { raw: true }); leg.rotation.z = s * 0.2; w.add(leg, s * 1.9, 0, -0.75); } const foot = slab(4.6, 0.28, 0.9, look.wood); w.add(foot, 0, 0, -0.6);
  // the plate where the cutter is served
  const plate = disc(1.55, 0.12, '#fffdf6', 48); w.add(plate, 0, 0.13, 4.1); const rim = new THREE.Mesh(new THREE.TorusGeometry(1.45, 0.09, 8, 48), paint('#3f7fc4')); rim.rotation.x = Math.PI / 2; w.add(rim, 0, 0.14, 4.1);
  // more pudding at the ends of the table
  const bun = (x: number, z: number, col: string, n: number) => { for (let i = 0; i < n; i++) { const c = disc(0.62 - i * 0.12, 0.42, i % 2 ? '#fffaf0' : col, 28); w.add(c, x, 0.42 * (i + 1), z); } const b = new THREE.Mesh(new THREE.SphereGeometry(0.17, 12, 9), paint('#d8202c', 0.4)); b.castShadow = true; w.add(b, x, 0.42 * n + 0.13, z); };
  bun(-12.3, 1, '#f79ab8', 4); bun(12.4, 1.2, '#ffcf45', 4); bun(-13.6, 2.6, '#b89af0', 3); bun(13.8, 2.9, '#8fce7c', 3);
  if (kind === 'birthday') for (const [x, y, c, r] of [[-5.1, 8.3, '#ef5a6a', 0.75], [-3.9, 9, '#ffc61a', 0.62], [5, 8.5, '#3fb6d8', 0.75], [3.9, 9.1, '#ff8a1f', 0.6], [-8.9, 9.1, '#23994a', 0.66], [8.8, 9.2, '#f56fae', 0.66]] as const) { const b = new THREE.Mesh(new THREE.SphereGeometry(r, 18, 14), paint(c, 0.35)); b.scale.y = 1.2; b.castShadow = true; w.add(b, x, y, -5.6); const at = y; w.every((_, t) => { b.position.y = at + Math.sin(t * 0.9 + x) * 0.16; }); const s = slab(0.05, 5, 0.03, '#fffaf0', { raw: true }); s.position.y = -5 - r; s.castShadow = false; b.add(s); }
  if (kind === 'wedding') {
    // a flowered arch round the cake, and two bells
    const arch = new THREE.Mesh(new THREE.TorusGeometry(4.25, 0.16, 8, 48, Math.PI), paint('#ffffff')); w.add(arch, 0, CY + 0.2, -1.2); const f = new THREE.InstancedMesh(new THREE.SphereGeometry(0.27, 9, 7), paint('#ffffff', 0.7), 44), q = new THREE.Object3D(), cols = ['#f56fae', '#ffffff', '#f7b9c6', '#8fce7c']; for (let i = 0; i < 44; i++) { const a = (i / 43) * Math.PI, r = 4.25 + ((i * 7) % 5) * 0.09 - 0.18; q.position.set(Math.cos(a) * r, Math.sin(a) * r, ((i * 3) % 4) * 0.08); q.scale.setScalar(0.75 + ((i * 5) % 4) * 0.16); q.updateMatrix(); f.setMatrixAt(i, q.matrix); f.setColorAt(i, new THREE.Color(cols[i % 4]!)); } f.castShadow = true; w.add(f, 0, CY + 0.2, -1);
    for (const s of [-1, 1]) { const b = cutShape([-0.75, 0, -0.55, 0.3, -0.45, 1, 0, 1.35, 0.45, 1, 0.55, 0.3, 0.75, 0], 0.2, '#f0c33c'), c = new THREE.Mesh(new THREE.SphereGeometry(0.2, 10, 8), paint('#c9971e')); c.position.set(0, -0.05, 0.1); b.add(c); const g = new THREE.Group(); b.position.y = -1.4; g.add(b); w.add(g, s * 5.7, 9.7, -5.5); w.every((_, t) => { g.rotation.z = Math.sin(t * 2.2 + s) * 0.22; }); }
  }
  if (kind === 'jelly') for (const [x, z, c, h] of [[-12.6, 3.6, '#ff6f91', 1.7], [12.8, 3.9, '#9ef0b0', 1.8]] as const) { const j = new THREE.Mesh(new THREE.SphereGeometry(1, 18, 12, 0, 6.3, 0, 1.6), gel(c)); w.add(j, x, 0, z); w.every((_, t) => { const k = Math.sin(t * 7 + x); j.scale.set(1.1 - k * 0.05, h + k * 0.1, 1); j.rotation.z = Math.sin(t * 5 + x) * 0.06; }); }
}
