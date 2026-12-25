import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { Pen } from '../../content/sketch';
import type { Rng } from '../../shared/rng';
import { bunting, corrugated, cutShape, FONT, letter, paint, poster, rope, sign, slab, TINT } from '../world/kit';
import { D } from './_climb-core';

/**
 * Furniture for The Climb: every ledge is something you should not be standing on.
 * Each maker returns a group whose walking surface is at y = 0 and whose middle is at x = 0.
 */
export type Kind = 'cake' | 'choc' | 'sofa' | 'books' | 'table' | 'jelly' | 'bath' | 'wafer' | 'piano' | 'sausage' | 'cloud' | 'gold';
const DEPTH = 2.7;

// ---------------------------------------------------------------- drawn by the same hand as everybody else
export const GOOSE = new Pen(8, 71).scrub(11, 110, 330, 520, 660, 690, 5).oval(0, 20, 490, 610, 220, 130).line(11, 86, 660, 560, 740, 420, 730, 290).line(0, 18, 610, 500, 690, 420, 680, 270).line(0, 18, 700, 610, 790, 470, 780, 270).oval(11, 60, 735, 260, 40, 34).oval(0, 18, 735, 255, 66, 56).line(2, 44, 800, 250, 900, 268).line(2, 34, 800, 285, 880, 305).line(0, 18, 400, 560, 500, 640, 600, 560).line(0, 20, 280, 570, 200, 500, 230, 620).eyes([735, 238, 44]).done();
export const PIANO = new Pen(6, 72).scrub(0, 110, 230, 330, 770, 720, 7).line(0, 60, 180, 290, 820, 290).line(9, 26, 210, 380, 790, 380).scrub(11, 40, 200, 560, 800, 600, 2).line(0, 22, 260, 545, 260, 615).line(0, 22, 340, 545, 340, 615).line(0, 22, 420, 545, 420, 615).line(0, 22, 500, 545, 500, 615).line(0, 22, 580, 545, 580, 615).line(0, 22, 660, 545, 660, 615).line(0, 22, 740, 545, 740, 615).line(1, 26, 420, 690, 500, 660, 580, 690).eyes([390, 455, 66], [610, 455, 74]).done();
export const DUCK = new Pen(7, 73).scrub(3, 100, 300, 560, 700, 720, 5).oval(0, 20, 500, 640, 240, 130).oval(3, 100, 640, 400, 60, 60).oval(0, 20, 640, 400, 120, 115).line(2, 50, 750, 410, 850, 420).line(0, 18, 380, 600, 470, 680, 560, 610).eyes([665, 370, 46]).done();
export const MOON = new Pen(8, 74).scrub(3, 130, 300, 280, 700, 720, 6).oval(0, 20, 500, 500, 270, 270).oval(2, 16, 360, 610, 40, 34).oval(2, 16, 640, 320, 34, 30).line(0, 18, 420, 620, 500, 660, 590, 610).line(0, 18, 380, 440, 450, 440).line(0, 18, 550, 440, 620, 440).done();
export const FRIDGE = new Pen(7, 76).scrub(11, 120, 330, 230, 670, 800, 8).line(0, 24, 300, 180, 700, 180, 700, 850, 300, 850, 300, 180).line(0, 22, 300, 440, 700, 440).line(10, 34, 640, 270, 640, 380).line(10, 34, 640, 500, 640, 620).line(1, 26, 420, 720, 500, 690, 580, 720).dot(3, 60, 380, 260).eyes([410, 560, 66], [560, 560, 60]).done();
export const SAFE = new Pen(7, 77).scrub(7, 120, 270, 290, 730, 750, 7).line(0, 30, 230, 240, 770, 240, 770, 800, 230, 800, 230, 240).oval(3, 40, 500, 640, 66, 66).line(0, 20, 500, 640, 500, 560).line(0, 20, 500, 640, 570, 680).line(0, 40, 300, 810, 300, 850).line(0, 40, 700, 810, 700, 850).eyes([400, 420, 70], [600, 420, 62]).done();
export const TEAPOT = new Pen(8, 75).scrub(5, 100, 330, 420, 660, 700, 5).oval(0, 20, 500, 560, 210, 180).line(0, 24, 700, 560, 830, 420, 870, 440).line(0, 24, 300, 480, 170, 470, 190, 640, 320, 650).line(0, 40, 400, 370, 600, 370).dot(1, 60, 500, 325).done();

const part = (g: THREE.Object3D, m: THREE.Mesh, x: number, y: number, z: number, cast = false) => { m.position.set(x, y, z); m.castShadow = cast; g.add(m); return m; };
const box = (w: number, h: number, d: number, hex: string) => slab(w, h, d, hex, { raw: true });
/** Glue everything in a group that shares a material into one mesh, so that a whole tower costs little to draw. */
export function bake(o: THREE.Object3D): THREE.Object3D {
  const g = o instanceof THREE.Mesh ? new THREE.Group().add(o) : o, lots = new Map<string, { m: THREE.Material; cast: boolean; get: boolean; geos: THREE.BufferGeometry[] }>();
  for (const c of [...g.children]) {
    if (!(c instanceof THREE.Mesh)) { if (c.children.length) bake(c); continue; }
    if (c instanceof THREE.InstancedMesh || c.children.length) continue;
    const src = c.geometry as THREE.BufferGeometry, geo = src.index ? src.toNonIndexed() : src, mats = Array.isArray(c.material) ? c.material as THREE.Material[] : null, all = geo.attributes.position!.count; c.updateMatrix();
    for (const q of mats ? geo.groups : [{ start: 0, count: all, materialIndex: 0 }]) {
      const m = mats ? mats[q.materialIndex ?? 0] : c.material as THREE.Material, count = Math.min(q.count, all - q.start); if (!m || count <= 0) continue;
      const cut = new THREE.BufferGeometry(); for (const k of ['position', 'normal', 'uv']) { const a = geo.attributes[k] as THREE.BufferAttribute; cut.setAttribute(k, new THREE.BufferAttribute((a.array as Float32Array).slice(q.start * a.itemSize, (q.start + count) * a.itemSize), a.itemSize)); }
      cut.applyMatrix4(c.matrix); const id = m.uuid + c.castShadow + c.receiveShadow; let l = lots.get(id); if (!l) lots.set(id, l = { m, cast: c.castShadow, get: c.receiveShadow, geos: [] }); l.geos.push(cut);
    }
    g.remove(c); src.dispose();
  }
  for (const l of lots.values()) { const m = new THREE.Mesh(mergeGeometries(l.geos), l.m); m.castShadow = l.cast; m.receiveShadow = l.get; g.add(m); }
  return g;
}
/** a row of dripping icing along the front edge */
function drips(g: THREE.Group, w: number, hex: string, r: Rng) {
  const n = Math.max(3, Math.round(w / 0.62)), geo = new THREE.CapsuleGeometry(0.25, 0.5, 4, 10), m = new THREE.InstancedMesh(geo, paint(hex, 0.6), n), o = new THREE.Object3D();
  for (let i = 0; i < n; i++) { const k = r.range(0.4, 1.25); o.position.set((-0.5 + (i + 0.5) / n) * (w - 0.3), -0.12 - k * 0.16, DEPTH / 2 - 0.02); o.scale.set(((w / n) * 0.98) / 0.5, k, 0.55); o.updateMatrix(); m.setMatrixAt(i, o.matrix); }
  m.receiveShadow = true; m.frustumCulled = false; m.position.y = -0.02; g.add(m);
}
function cake(w: number, sponge: string, ice: string, r: Rng, cherries = true) {
  const g = new THREE.Group();
  part(g, box(w, 0.2, DEPTH, ice), 0, -0.2, 0, true); part(g, box(w - 0.16, 0.36, DEPTH - 0.14, sponge), 0, -0.56, 0, true); part(g, box(w - 0.12, 0.12, DEPTH - 0.08, TINT.cream), 0, -0.68, 0); part(g, box(w - 0.16, 0.34, DEPTH - 0.14, sponge), 0, -1.02, 0, true);
  drips(g, w, ice, r);
  if (cherries) for (let i = 0; i < Math.round(w / 2.4); i++) { const b = new THREE.Mesh(new THREE.SphereGeometry(0.2, 12, 9), paint('#c22a35', 0.35)); part(g, b, (-0.5 + (i + 0.5) / Math.round(w / 2.4)) * w, 0.13, -1.12, true); }
  return g;
}
function sofa(w: number, hex: string, dark: string) {
  const g = new THREE.Group(), n = Math.max(2, Math.round(w / 2.4));
  part(g, box(w, 0.5, DEPTH - 0.2, dark), 0, -0.86, 0, true); part(g, box(w, 1.25, 0.5, dark), 0, -0.4, -DEPTH / 2, true);
  for (let i = 0; i < n; i++) { const c = new THREE.Mesh(new THREE.CapsuleGeometry(0.2, w / n - 0.5, 4, 10), paint(hex)); c.rotation.z = Math.PI / 2; part(g, c, (-0.5 + (i + 0.5) / n) * w, -0.2, DEPTH / 2 - 0.24, true); part(g, box(w / n - 0.06, 0.38, DEPTH - 0.5, hex), (-0.5 + (i + 0.5) / n) * w, -0.38, -0.1); const b = new THREE.Mesh(new THREE.SphereGeometry(0.08, 8, 6), paint(TINT.gold)); part(g, b, (-0.5 + (i + 0.5) / n) * w, 0.42, -DEPTH / 2 + 0.27); }
  for (const s of [-1, 1]) { const a = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 0.9, 16), paint(hex)); a.rotation.x = Math.PI / 2; part(g, a, s * (w / 2 - 0.05), 0.12, -0.85, true); const f = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.08, 0.34, 10), paint('#7a5230')); part(g, f, s * (w / 2 - 0.4), -1.02, DEPTH / 2 - 0.5); }
  return g;
}
function books(w: number, r: Rng) {
  const g = new THREE.Group(), cols = r.shuffle(['#4f7fa8', '#b85a4a', '#5d8f63', '#8a6aa0', '#c79a45']); let y = 0;
  const T = ['HOW TO FALL', 'CUSTARD: A LIFE', 'GEESE AND WHY', 'STAIRS FOR BEGINNERS', 'MY YEARS AS A HAT', 'SIT DOWN', 'WHO MOVED MY SOFA', 'A SHORT BOOK, LONG'];
  for (let i = 0; i < 2; i++) { const h = i ? 0.5 : 0.52, q = w - i * 0.35, o = (i ? 1 : 0) * r.range(-0.12, 0.12), title = T[D.books.n++ % T.length]!; part(g, box(q, h - 0.02, DEPTH - 0.1, cols[i]!), o, y - h, 0, true); const s = poster(q - 0.1, h - 0.1, (c, W, H) => { c.fillStyle = cols[i]!; c.fillRect(0, 0, W, H); c.fillStyle = TINT.cream; c.fillRect(H * 0.5, 0, H * 0.14, H); c.fillRect(W - H * 0.64, 0, H * 0.14, H); letter(c, title, W / 2, H * 0.55, W * 0.76, H * 0.72, { colour: TINT.cream }); }, { px: 70, depth: 0.04 }); part(g, s, o, y - h + 0.04, DEPTH / 2 - 0.03); y -= h; }
  return g;
}
function table(w: number) {
  const g = new THREE.Group(), n = Math.round(w / 0.9);
  part(g, box(w, 0.16, DEPTH, TINT.paper), 0, -0.16, 0, true);
  const c = poster(w, 0.95, (q, W, H) => { const s = W / n; q.clearRect(0, 0, W, H); for (let i = 0; i < n; i++) { q.fillStyle = i % 2 ? '#e2574c' : TINT.paper; q.beginPath(); q.rect(i * s, 0, s, H - s / 2); q.arc((i + 0.5) * s, H - s / 2, s / 2, 0, Math.PI); q.fill(); } }, { px: 60, depth: 0.05 });
  const f = (c.material as THREE.Material[])[4] as THREE.MeshStandardMaterial; f.alphaTest = 0.5; c.material = f; (c.geometry as THREE.BufferGeometry).clearGroups(); const pl = new THREE.Mesh(new THREE.PlaneGeometry(w, 0.95), f); c.geometry.dispose(); part(g, pl, 0, -0.475, DEPTH / 2 + 0.02, true);
  for (const s of [-1, 1]) part(g, box(0.34, 1.6, 0.34, '#8a6238'), s * (w / 2 - 0.8), -1.7, -0.4, true);
  return g;
}
function jelly(w: number, hex: string) {
  const g = new THREE.Group(), m = new THREE.MeshStandardMaterial({ color: hex, roughness: 0.12, transparent: true, opacity: 0.86, emissive: hex, emissiveIntensity: 0.18 });
  const p: number[] = [-w / 2 + 0.35, 0, w / 2 - 0.35, 0, w / 2, -0.95, -w / 2, -0.95], s = new THREE.Shape(); s.moveTo(p[0]!, p[1]!); for (let i = 2; i < p.length; i += 2) s.lineTo(p[i]!, p[i + 1]!);
  const b = new THREE.Mesh(new THREE.ExtrudeGeometry(s, { depth: DEPTH - 0.5, bevelEnabled: true, bevelSize: 0.12, bevelThickness: 0.12, bevelSegments: 3 }), m); b.position.set(0, -0.12, -DEPTH / 2 + 0.25); b.castShadow = true;
  const wob = new THREE.Group(); wob.name = 'wob'; wob.position.y = -1; b.position.y += 1; wob.add(b);
  const n = Math.max(3, Math.round(w / 0.8)); for (let i = 0; i < n; i++) { const c = new THREE.Mesh(new THREE.SphereGeometry(0.15, 10, 8), paint('#fffaf0', 0.5)); part(wob, c, (-0.5 + (i + 0.5) / n) * (w - 0.7), 1.0, -DEPTH / 2 + 0.45); }
  g.add(wob); part(g, box(w + 0.7, 0.12, DEPTH, '#eef3f6'), 0, -1.2, 0, true); return g;
}
function bath(w: number) {
  const g = new THREE.Group(), white = '#f4f7f8';
  const p: number[] = [-w / 2, 0, w / 2, 0]; for (let i = 0; i <= 10; i++) { const a = (i / 10) * Math.PI; p.push(Math.cos(a) * (w / 2 - 0.35) , -0.15 - Math.sin(a) ** 0.55 * 0.95); }
  const s = cutShape(p, DEPTH - 0.4, white); s.material = paint(white, 0.35); part(g, s, 0, -0.06, -DEPTH / 2 + 0.2, true);
  const rim = new THREE.Mesh(new THREE.CapsuleGeometry(0.13, w, 4, 10), paint(white, 0.3)); rim.rotation.z = Math.PI / 2; part(g, rim, 0, -0.13, DEPTH / 2 - 0.14, true);
  part(g, box(w - 0.1, 0.06, DEPTH - 0.4, '#bfe6ee'), 0, -0.06, 0);
  for (let i = 0; i < Math.round(w * 1.6); i++) { const b = new THREE.Mesh(new THREE.SphereGeometry(0.2 + ((i * 7) % 5) * 0.045, 10, 8), paint('#ffffff', 0.4)); part(g, b, (-0.5 + (i + 0.5) / Math.round(w * 1.6)) * (w - 0.5), 0.04, -0.95 - ((i * 3) % 3) * 0.14); }
  for (const q of [-1, 1]) { const f = new THREE.Mesh(new THREE.SphereGeometry(0.2, 10, 8), paint(TINT.gold, 0.4)); part(g, f, q * (w / 2 - 0.9), -1.12, 0.6, true); }
  const tap = rope([[w / 2 - 0.3, -0.05, -1], [w / 2 - 0.3, 0.8, -1], [w / 2 - 0.8, 0.85, -1], [w / 2 - 0.85, 0.6, -1]], 0.09, TINT.gold); g.add(tap);
  return g;
}
function wafer(w: number) {
  const g = new THREE.Group();
  part(g, box(w, 0.2, DEPTH - 0.3, '#dca65c'), 0, -0.2, 0, true); part(g, box(w - 0.15, 0.16, DEPTH - 0.4, '#fff3d6'), 0, -0.36, 0); part(g, box(w, 0.2, DEPTH - 0.3, '#dca65c'), 0, -0.56, 0, true);
  const n = Math.round(w / 0.42); for (let i = 0; i <= n; i++) part(g, box(0.05, 0.22, 0.04, '#b57f3a'), (-0.5 + i / n) * (w - 0.1), -0.2, DEPTH / 2 - 0.14);
  return g;
}
function piano(w: number) {
  const g = new THREE.Group(), n = Math.round(w / 0.55);
  part(g, box(w, 0.34, DEPTH, '#fbf8ee'), 0, -0.34, 0, true); part(g, box(w + 0.3, 0.6, DEPTH, '#2c2734'), 0, -0.95, 0, true);
  const line = new THREE.InstancedMesh(new THREE.BoxGeometry(0.045, 0.36, DEPTH + 0.04), paint('#8d8798'), n - 1), black = new THREE.InstancedMesh(new THREE.BoxGeometry(0.3, 0.14, DEPTH * 0.5), paint('#2c2734', 0.4), n), o = new THREE.Object3D(); let b = 0;
  for (let i = 1; i < n; i++) { const x = (-0.5 + i / n) * w; o.position.set(x, -0.16, 0); o.updateMatrix(); line.setMatrixAt(i - 1, o.matrix); if (![0, 3].includes(i % 7)) { o.position.set(x, 0.02, -DEPTH * 0.25); o.updateMatrix(); black.setMatrixAt(b++, o.matrix); } }
  black.count = b; line.receiveShadow = black.receiveShadow = true; line.frustumCulled = black.frustumCulled = false; g.add(line, black);
  for (const s of [-1, 1]) part(g, box(0.35, 0.8, DEPTH + 0.1, '#2c2734'), s * (w / 2 + 0.17), -0.7, 0, true);
  return g;
}
function sausage(w: number, hang: number) {
  const g = new THREE.Group(), c = new THREE.Mesh(new THREE.CapsuleGeometry(0.46, w - 0.9, 8, 18), paint('#c4643a', 0.55)); c.rotation.z = Math.PI / 2; c.scale.z = 2.1; part(g, c, 0, -0.44, 0, true);
  for (let i = 0; i < Math.round(w / 0.9); i++) { const s = box(0.13, 0.05, 1.9, '#7a3319'); s.rotation.y = 0.35; part(g, s, (-0.5 + (i + 0.5) / Math.round(w / 0.9)) * (w - 0.8), -0.02, 0.1); }
  for (const s of [-1, 1]) { const r = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, hang, 5), paint('#e9d9bd')); part(g, r, s * (w / 2 - 0.35), hang / 2 - 0.4, -1.2); }
  return g;
}
function cloud(w: number, r: Rng) {
  const g = new THREE.Group(), n = Math.max(4, Math.round(w / 0.75)), m = new THREE.InstancedMesh(new THREE.SphereGeometry(0.62, 14, 10), paint('#ffffff'), n * 2), o = new THREE.Object3D();
  for (let i = 0; i < n * 2; i++) { const f = i < n, k = r.range(0.75, 1.15) * (f ? 1 : 0.9); o.position.set((-0.5 + ((i % n) + 0.5) / n) * (w - 0.3), f ? -0.5 - (i % 2) * 0.12 : -0.42, f ? 0.75 : -0.7); o.scale.set(k * 1.05, k * 0.72, k); o.updateMatrix(); m.setMatrixAt(i, o.matrix); }
  m.castShadow = m.receiveShadow = true; m.frustumCulled = false; g.add(m); part(g, box(w - 0.5, 0.3, DEPTH - 1, '#f7fbff'), 0, -0.3, 0, true); return g;
}
function gold(w: number) {
  const g = new THREE.Group(); part(g, box(w, 0.3, DEPTH, '#d8392f'), 0, -0.3, 0, true); part(g, box(w + 0.3, 0.24, DEPTH + 0.1, '#f5b52e'), 0, -0.54, 0, true); part(g, box(w - 0.3, 0.4, DEPTH - 0.2, '#e09a1c'), 0, -0.94, 0, true);
  const n = Math.round(w / 0.55); for (let i = 0; i < n; i++) { const b = new THREE.Mesh(new THREE.SphereGeometry(0.13, 10, 8), paint('#ffe08a', 0.4)); part(g, b, (-0.5 + (i + 0.5) / n) * w, -0.42, DEPTH / 2 + 0.08); } return g;
}
/** `hang` is how much string a sausage needs to reach whatever it dangles from */
export function ledge(k: Kind, w: number, r: Rng, hang = 30): THREE.Group {
  switch (k) {
    case 'cake': return cake(w, '#e9b872', r.pick(['#f6b3c4', '#fff3dc', '#b9e2d0']), r);
    case 'choc': return cake(w, '#8f5b3a', '#5b3422', r);
    case 'sofa': { const [a, b] = r.pick([['#5fa39b', '#437f79'], ['#c9857a', '#a5655c'], ['#8d86bd', '#6b659b']] as const); return sofa(w, a, b); }
    case 'books': return books(w, r); case 'table': return table(w); case 'jelly': return jelly(w, r.pick(['#ef3f5a', '#3fb95a', '#ff7f2a'])); case 'bath': return bath(w); case 'wafer': return wafer(w);
    case 'piano': return piano(w); case 'sausage': return sausage(w, hang); case 'cloud': return cloud(w, r); case 'gold': return gold(w);
  }
}

// ---------------------------------------------------------------- the trunk: furniture nobody asked to be stacked
type Paint = (c: CanvasRenderingContext2D, W: number, H: number, r: Rng) => void;
const bar = (c: CanvasRenderingContext2D, col: string, x: number, y: number, w: number, h: number) => { c.fillStyle = col; c.fillRect(x, y, w, h); };
const TRUNK: Paint[] = [
  // wardrobe
  (c, W, H) => { bar(c, '#a77a50', 0, 0, W, H); for (const x of [0.05, 0.52]) { bar(c, '#8f6440', W * x, H * 0.08, W * 0.43, H * 0.84); bar(c, '#b98b5e', W * (x + 0.04), H * 0.16, W * 0.35, H * 0.68); } c.fillStyle = '#f0cf7a'; for (const x of [0.455, 0.545]) { c.beginPath(); c.arc(W * x, H * 0.52, H * 0.035, 0, 7); c.fill(); } },
  // shelves of books
  (c, W, H, r) => { bar(c, '#86603f', 0, 0, W, H); for (let j = 0; j < 2; j++) { const y = H * (0.06 + j * 0.48); bar(c, '#5e432e', W * 0.03, y, W * 0.94, H * 0.4); let x = W * 0.04; while (x < W * 0.92) { const w = r.range(0.018, 0.04) * W, h = H * r.range(0.24, 0.36); bar(c, r.pick(['#a8685a', '#6f8da3', '#7d9a74', '#b99a5c', '#8b7798', '#c9b79a']), x, y + H * 0.4 - h, w * 0.92, h); x += w; } } },
  // chest of drawers
  (c, W, H) => { bar(c, '#7fa3a0', 0, 0, W, H); for (let i = 0; i < 3; i++) { bar(c, '#97b8b3', W * 0.05, H * (0.05 + i * 0.32), W * 0.9, H * 0.26); c.fillStyle = '#e8d9a8'; for (const x of [0.25, 0.75]) { c.beginPath(); c.arc(W * x, H * (0.18 + i * 0.32), H * 0.035, 0, 7); c.fill(); } } },
  // window with a rainy view of nothing
  (c, W, H) => { bar(c, '#c58f86', 0, 0, W, H); for (let i = 0; i < 12; i++) bar(c, i % 2 ? '#cc9a90' : '#c58f86', (i * W) / 12, 0, W / 12 + 1, H); for (const x of [0.12, 0.56]) { bar(c, '#f4ead6', W * x, H * 0.12, W * 0.32, H * 0.72); bar(c, '#8fb9c9', W * (x + 0.02), H * 0.16, W * 0.13, H * 0.64); bar(c, '#8fb9c9', W * (x + 0.17), H * 0.16, W * 0.13, H * 0.64); } },
  // suitcases
  (c, W, H) => { const q = [['#a8744c', 0, 0.55], ['#6f8a6b', 0.55, 0.45]] as const; for (const [col, x, w] of q) for (let j = 0; j < 2; j++) { const cc = j ? col : '#94707f'; bar(c, cc, W * x, H * j * 0.5, W * w - 3, H * 0.5 - 3); bar(c, 'rgba(255,240,210,.5)', W * (x + w * 0.2), H * j * 0.5, W * 0.025, H * 0.5); bar(c, 'rgba(255,240,210,.5)', W * (x + w * 0.76), H * j * 0.5, W * 0.025, H * 0.5); bar(c, '#e8cf8c', W * (x + w * 0.46), H * (j * 0.5 + 0.04), W * 0.05, H * 0.07); } },
  // enormous oven
  (c, W, H) => { bar(c, '#d8d2c4', 0, 0, W, H); bar(c, '#5c5a66', W * 0.14, H * 0.32, W * 0.72, H * 0.56); bar(c, '#e8a94c', W * 0.2, H * 0.4, W * 0.6, H * 0.4); bar(c, '#aaa49a', W * 0.14, H * 0.24, W * 0.72, H * 0.05); c.fillStyle = '#5c5a66'; for (let i = 0; i < 5; i++) { c.beginPath(); c.arc(W * (0.2 + i * 0.15), H * 0.12, H * 0.05, 0, 7); c.fill(); } },
  // clock
  (c, W, H) => { bar(c, '#8a5f58', 0, 0, W, H); bar(c, '#7a5049', W * 0.06, H * 0.08, W * 0.88, H * 0.84); c.fillStyle = '#f6ecd4'; c.beginPath(); c.arc(W / 2, H / 2, H * 0.38, 0, 7); c.fill(); c.strokeStyle = '#3a3040'; c.lineWidth = H * 0.03; c.stroke(); c.beginPath(); c.moveTo(W / 2, H * 0.5); c.lineTo(W / 2, H * 0.2); c.moveTo(W / 2, H * 0.5); c.lineTo(W / 2 + H * 0.18, H * 0.58); c.stroke(); c.fillStyle = '#3a3040'; for (let i = 0; i < 12; i++) { const a = (i / 12) * 6.283; c.beginPath(); c.arc(W / 2 + Math.cos(a) * H * 0.31, H / 2 + Math.sin(a) * H * 0.31, H * 0.018, 0, 7); c.fill(); } },
];
/** One storey of the trunk, origin at the centre of its base. */
export function storey(i: number, w: number, h: number, r: Rng): THREE.Mesh {
  const m = poster(w, h, (c, W, H) => { TRUNK[i % TRUNK.length]!(c, W, H, r); c.fillStyle = 'rgba(120,120,170,.2)'; c.fillRect(0, 0, W, H); const s = c.createLinearGradient(0, 0, 0, H); s.addColorStop(0, 'rgba(40,20,60,.34)'); s.addColorStop(0.3, 'rgba(40,20,60,0)'); c.fillStyle = s; c.fillRect(0, 0, W, H); }, { px: 48, depth: 1.8 });
  m.castShadow = false; m.rotation.z = r.range(-0.018, 0.018); return m;
}

/** The throne. Its seat is at y = 1.05 and the group stands on y = 0. */
export function throne(): THREE.Group {
  const g = new THREE.Group(), red = '#c22f3a', au = '#f5b52e';
  part(g, box(2.3, 0.5, 1.5, au), 0, 0, -0.55, true); part(g, box(1.9, 0.45, 1.3, red), 0, 0.5, -0.5, true);
  const back = cutShape([-1.25, 0, -1.25, 3.1, -1.5, 4.15, -0.75, 3.55, 0, 4.7, 0.75, 3.55, 1.5, 4.15, 1.25, 3.1, 1.25, 0], 0.34, au); back.material = paint(au, 0.5); part(g, back, 0, 0, -1.6, true);
  const plush = cutShape([-0.9, 0.9, -0.9, 2.7, -0.5, 3.15, 0, 3.3, 0.5, 3.15, 0.9, 2.7, 0.9, 0.9], 0.1, red); plush.material = paint(red); part(g, plush, 0, 0, -1.27);
  for (const s of [-1, 1]) { part(g, box(0.36, 1.5, 1.4, au), s * 1.22, 0, -0.55, true); const b = new THREE.Mesh(new THREE.SphereGeometry(0.28, 14, 10), paint('#ffe08a', 0.35)); part(g, b, s * 1.22, 1.62, 0.1, true); }
  for (const [x, y, c] of [[0, 4.75, '#e5342b'], [-1.5, 4.2, '#2563d9'], [1.5, 4.2, '#23994a']] as const) { const b = new THREE.Mesh(new THREE.SphereGeometry(0.2, 12, 9), paint(c, 0.3)); part(g, b, x, y, -1.42, true); }
  return g;
}
/** Golden rays behind the throne. */
export function rays(R: number): THREE.Group { const g = new THREE.Group(), two = ['#ffc94d', '#f2a02e'].map(color => new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.82, depthWrite: false })); for (let i = 0; i < 14; i++) { const a = (i / 14) * Math.PI * 2, b = a + 0.22, m = new THREE.Mesh(new THREE.ShapeGeometry(new THREE.Shape([new THREE.Vector2(0, 0), new THREE.Vector2(Math.cos(a) * R, Math.sin(a) * R), new THREE.Vector2(Math.cos(b) * R, Math.sin(b) * R)])), two[i % 2]!); m.renderOrder = -1; g.add(m); } return g; }

/** The judges' balloon. The floor of the basket is at y = 0. */
export function balloon(): THREE.Group {
  const g = new THREE.Group(), n = 10;
  for (let i = 0; i < n; i++) { const m = new THREE.Mesh(new THREE.SphereGeometry(2.5, 4, 16, (i / n) * Math.PI * 2, (Math.PI * 2) / n), paint(i % 2 ? '#d8392f' : '#fff3dc')); m.scale.set(1, 1.12, 0.8); part(g, m, 0, 6.4, 0, true); }
  part(g, box(2.9, 1.0, 1.4, '#b98d57'), 0, 0, 0.2, true); part(g, box(3.1, 0.2, 1.6, '#8a6238'), 0, 0.92, 0.2, true);
  const face = poster(2.7, 0.72, (c, W, H) => { bar(c, '#caa06a', 0, 0, W, H); c.strokeStyle = '#a97f4a'; c.lineWidth = 4; for (let i = 0; i < 16; i++) { c.beginPath(); c.moveTo((i * W) / 15, 0); c.lineTo(((i + 1) * W) / 15, H); c.moveTo(((i + 1) * W) / 15, 0); c.lineTo((i * W) / 15, H); c.stroke(); } bar(c, TINT.paper, W * 0.18, H * 0.16, W * 0.64, H * 0.68); letter(c, 'JUDGES', W / 2, H * 0.54, W * 0.6, H * 0.6, { font: FONT.show, weight: 400, colour: '#8d1f3c' }); }, { px: 90, depth: 0.05 }); part(g, face, 0, 0.12, 0.93);
  for (const x of [-1.35, 1.35]) g.add(rope([[x, 1, 0.8], [x * 1.12, 3, 0.5], [x * 0.95, 4.6, 0.3]], 0.04)); return g;
}

/** Sheets of custard cut from card, with a wavy top edge. The surface is at y = 0. */
export function wave(w: number, hex: string, amp: number, len: number, seed: number): THREE.Mesh {
  const p: number[] = [-w / 2, -26], n = Math.round(w * 1.6); for (let i = 0; i <= n; i++) { const x = (i / n - 0.5) * w; p.push(x, Math.sin((x / len) * Math.PI * 2 + seed) * amp + Math.sin((x / len) * Math.PI * 4 + seed * 3) * amp * 0.25); } p.push(w / 2, -26);
  const m = cutShape(p, 0.3, hex); m.material = [paint(hex, 0.45), paint(hex, 0.45)]; m.castShadow = false; return m;
}
/** A gold star on a string. */
export function star(r: number, hex: string): THREE.Group { const p: number[] = []; for (let i = 0; i < 10; i++) { const a = (i / 10) * Math.PI * 2 + Math.PI / 2, q = i % 2 ? r * 0.45 : r; p.push(Math.cos(a) * q, Math.sin(a) * q); } const g = new THREE.Group(), m = cutShape(p, 0.1, hex); m.castShadow = false; m.material = paint(hex); g.add(m); const s = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 40, 4), paint(hex)); s.receiveShadow = m.receiveShadow; s.position.y = 20 + r; g.add(s); return g; }
export { bunting, corrugated, sign };

/** Somebody's revenge: a jelly on a plate with a label. It stands on y = 0. */
export function trapJelly(who: string): THREE.Group {
  const g = jelly(2, '#d31b8f'); g.scale.set(0.8, 1, 0.5); g.position.y = 1.2; const o = new THREE.Group(); o.add(bake(g)); const s = sign(`Jelly, by ${who}`, 3.6, 0.74, { bg: TINT.paper }); s.position.set(0, -0.82, 1.5); o.add(s); return o;
}
