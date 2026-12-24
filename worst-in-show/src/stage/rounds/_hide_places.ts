import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { Pen } from '../../content/sketch';
import type { Doodle } from '../../shared/doodle';
import { cutShape, paint, slab } from '../world/kit';

/**
 * The hiding places of Hide and Seek: furniture for the doll's house, tents and tree trunks for the camping trip.
 * Each one is a body that can swell and wobble, a door that opens by any amount, and a drawing of itself for the phones.
 */
export type Kind = 'wardrobe' | 'bath' | 'clock' | 'pot' | 'piano' | 'laundry' | 'red' | 'blue' | 'yellow' | 'bush' | 'log' | 'barrel';
export const HOUSE: Kind[] = ['wardrobe', 'bath', 'clock', 'pot', 'piano', 'laundry'], CAMP: Kind[] = ['red', 'blue', 'yellow', 'bush', 'log', 'barrel'];

/** colour, name on the phone, and how it sounds in a sentence */
export const SAYS: Record<Kind, [colour: string, name: string, inside: string]> = {
  wardrobe: ['#dd3b30', 'Wardrobe', 'in the wardrobe'], bath: ['#2fb4dc', 'Bath', 'in the bath'], clock: ['#f7bd2c', 'Clock', 'in the clock'], pot: ['#ff7f1f', 'Soup pot', 'in the soup pot'], piano: ['#8a3fd1', 'Piano', 'in the piano'], laundry: ['#2fa84f', 'Laundry', 'in the laundry'],
  red: ['#dd3b30', 'Red tent', 'in the red tent'], blue: ['#2f7fe0', 'Blue tent', 'in the blue tent'], yellow: ['#f7bd2c', 'Yellow tent', 'in the yellow tent'], bush: ['#2fa84f', 'Bush', 'in the bush'], log: ['#a9683a', 'Log', 'in the log'], barrel: ['#8a3fd1', 'Barrel', 'in the barrel'],
};

export interface Made { still: THREE.Object3D[]; moving: THREE.Object3D[]; /** 0 shut, 0.12 a finger wide, 1 open */ open(k: number): void; w: number; h: number; /** people come out of the top and not of the front */ up: boolean; /** middle of the opening */ my: number; mz: number; /** the crack where an eye can look out */ ex: number; ey: number; ez: number; tick?(t: number, wob: number): void }

const black = new THREE.MeshBasicMaterial({ color: '#170f22' }); black.userData.keep = true;
export const box = (w: number, h: number, d: number, hex: string, x = 0, y = 0, z = 0) => { const m = slab(w, h, d, hex, { raw: true }); m.position.set(x, y, z); return m; };
const hole = (w: number, h: number, x: number, y: number, z: number) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), black); m.position.set(x, y + h / 2, z); return m; };
const ball = (r: number, hex: string, x: number, y: number, z: number) => { const m = new THREE.Mesh(new THREE.SphereGeometry(r, 12, 9), paint(hex, 0.6)); m.position.set(x, y, z); return m; };
const tube = (r0: number, r1: number, h: number, hex: string, y: number, x = 0, z = 0) => { const m = new THREE.Mesh(new THREE.CylinderGeometry(r0, r1, h, 28), paint(hex)); m.position.set(x, y + h / 2, z); return m; };
const at = <T extends THREE.Object3D>(o: T, x: number, y: number, z: number): T => { o.position.set(x, y, z); return o; };

/** One object for every colour, out of as many bits as you like. */
export function fuse(list: THREE.Object3D[], shade = true): THREE.Group {
  const by = new Map<THREE.Material, THREE.BufferGeometry[]>(), out = new THREE.Group();
  for (const r of list) {
    r.updateMatrixWorld(true);
    r.traverse(o => {
      const m = o as THREE.Mesh; if (!m.isMesh) return;
      const g = m.geometry.index ? m.geometry.toNonIndexed() : m.geometry.clone(); g.applyMatrix4(m.matrixWorld);
      const parts = Array.isArray(m.material) ? g.groups.map(q => ({ a: q.start, n: q.count, k: (m.material as THREE.Material[])[q.materialIndex ?? 0]! })) : [{ a: 0, n: g.attributes.position!.count, k: m.material }];
      for (const p of parts) { const b = new THREE.BufferGeometry(); for (const [name, size] of [['position', 3], ['normal', 3], ['uv', 2]] as const) b.setAttribute(name, new THREE.BufferAttribute((g.attributes[name]!.array as Float32Array).slice(p.a * size, (p.a + p.n) * size), size)); by.set(p.k, [...(by.get(p.k) ?? []), b]); }
      m.geometry.dispose(); g.dispose();
    });
  }
  for (const [k, gs] of by) { const m = new THREE.Mesh(mergeGeometries(gs), k); m.castShadow = shade && k !== black; m.receiveShadow = true; out.add(m); for (const q of gs) q.dispose(); }
  return out;
}
/** Something painted, seen from the front only. */
export function panel(w: number, h: number, draw: (g: CanvasRenderingContext2D, W: number, H: number) => void, px = 64, glow = 0): THREE.Mesh<THREE.PlaneGeometry, THREE.MeshStandardMaterial> {
  const c = document.createElement('canvas'); c.width = Math.round(w * px); c.height = Math.round(h * px); draw(c.getContext('2d')!, c.width, c.height);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  const m = new THREE.MeshStandardMaterial({ map: t, roughness: 0.95 }); if (glow) { m.emissive.set('#ffffff'); m.emissiveMap = t; m.emissiveIntensity = glow; }
  const o = new THREE.Mesh(new THREE.PlaneGeometry(w, h), m); o.geometry.translate(0, h / 2, 0); o.receiveShadow = true; return o;
}

function wardrobe(c: string): Made {
  const W = 3.5, H = 4.1, D = 1.5, dark = '#a3241c', pale = '#f06a55', gold = '#f7c64a', doors: THREE.Group[] = [];
  for (const s of [-1, 1]) {
    const w = W / 2 - 0.12, d = fuse([box(w, H - 0.5, 0.14, c, -s * w / 2, 0, 0), box(w * 0.66, 1.35, 0.06, pale, -s * w / 2, 2.0, 0.09), box(w * 0.66, 1.35, 0.06, pale, -s * w / 2, 0.3, 0.09), ball(0.13, gold, -s * (w - 0.2), 1.8, 0.16)]);
    doors.push(at(d, s * (W / 2 - 0.1), 0.34, D / 2));
  }
  return { w: W, h: H + 0.6, up: false, my: 1.9, mz: D / 2, ex: 0, ey: 2.3, ez: D / 2 + 0.12, moving: doors,
    still: [box(0.2, H, D, dark, -W / 2 + 0.1), box(0.2, H, D, dark, W / 2 - 0.1), box(W, 0.2, D, dark, 0, H - 0.2), box(W, 0.32, D, dark), hole(W - 0.3, H - 0.4, 0, 0.3, -D / 2 + 0.06), box(W - 0.4, 0.07, 0.07, gold, 0, H - 0.75, 0), at(cutShape([-W / 2 - 0.2, 0, W / 2 + 0.2, 0, W / 2 - 0.1, 0.34, 0.8, 0.42, 0, 0.82, -0.8, 0.42, -W / 2 + 0.1, 0.34], 0.3, c), 0, H, D / 2 - 0.3), ball(0.17, gold, 0, H + 0.42, D / 2 + 0.05)],
    open(k) { doors.forEach((d, i) => { d.rotation.y = (i ? 1 : -1) * k * 1.95; }); } };
}
function bath(c: string): Made {
  const cloth = panel(4.2, 2.75, (g, W, H) => { g.fillStyle = c; g.fillRect(0, 0, W, H); for (let i = 0; i < 9; i++) { g.fillStyle = i % 2 ? 'rgba(255,255,255,.13)' : 'rgba(0,30,60,.12)'; g.fillRect((i * W) / 9, 0, W / 9, H); } g.fillStyle = '#ffffff'; for (let j = 0; j < 4; j++) for (let i = 0; i < 7; i++) { g.beginPath(); g.arc(((i + (j % 2) * 0.5 + 0.3) * W) / 7, ((j + 0.55) * H) / 4, H * 0.055, 0, 7); g.fill(); } }, 60);
  cloth.material.side = THREE.DoubleSide; cloth.geometry.translate(2.1, 0, 0); cloth.castShadow = true; at(cloth, -2.1, 1.55, 0.62);
  return { w: 4.4, h: 4.5, up: false, my: 2.5, mz: 0.8, ex: 1.75, ey: 2.6, ez: 0.75, moving: [cloth],
    still: [at(cutShape([-2.05, 1.45, -1.8, 0.62, -1.3, 0.34, 1.3, 0.34, 1.8, 0.62, 2.05, 1.45], 1.35, '#fffdf6'), 0, 0, -0.5), box(4.5, 0.22, 1.7, '#ffffff', 0, 1.42, 0.16), ...[-1.35, 1.35].map(x => ball(0.24, '#f7c64a', x, 0.22, 0.75)), box(0.1, 3, 0.1, '#f7c64a', -2.15, 1.5, 0.55), box(0.1, 3, 0.1, '#f7c64a', 2.15, 1.5, 0.55), box(4.4, 0.1, 0.1, '#f7c64a', 0, 4.4, 0.55), hole(4.1, 2.8, 0, 1.6, -0.3), box(0.16, 0.5, 0.16, '#f7c64a', -1.75, 1.64, 0.85), box(0.42, 0.14, 0.14, '#f7c64a', -1.62, 2.0, 0.85)],
    open(k) { cloth.scale.x = 1 - 0.84 * Math.min(1.05, k); } };
}
function clock(c: string): Made {
  const dark = '#c98a12', H = 3.0, face = panel(1.7, 1.7, (g, W) => { g.fillStyle = '#c98a12'; g.beginPath(); g.arc(W / 2, W / 2, W * 0.5, 0, 7); g.fill(); g.fillStyle = '#fff6de'; g.beginPath(); g.arc(W / 2, W / 2, W * 0.44, 0, 7); g.fill(); g.fillStyle = '#1d1a26'; for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2, r = i % 3 ? 0.018 : 0.036; g.beginPath(); g.arc(W / 2 + Math.cos(a) * W * 0.36, W / 2 + Math.sin(a) * W * 0.36, W * r, 0, 7); g.fill(); } }, 90); face.material.alphaTest = 0.5; at(face, 0, H + 0.1, 0.78);
  const big = box(0.1, 0.62, 0.05, '#1d1a26', 0, H + 0.95, 0.83), small = box(0.13, 0.42, 0.05, '#dd3b30', 0, H + 0.95, 0.86);
  const door = fuse([box(2.0, H - 0.62, 0.14, c, 1.0, 0, 0), box(1.3, 1.75, 0.05, '#7a4a12', 1.0, 0.3, 0.08), box(0.07, 1.1, 0.05, '#fff0c0', 1.0, 0.85, 0.12), ball(0.27, '#fff0c0', 1.0, 0.78, 0.14), ball(0.1, '#7a4a12', 1.8, 1.2, 0.14)]); at(door, -1.0, 0.56, 0.62);
  return { w: 2.6, h: 5.0, up: false, my: 1.8, mz: 0.7, ex: 0.92, ey: 1.9, ez: 0.8, moving: [door, face, big, small],
    still: [box(2.7, 0.52, 1.5, dark), box(0.2, H - 0.5, 1.2, dark, -1.05, 0.5), box(0.2, H - 0.5, 1.2, dark, 1.05, 0.5), hole(2.0, H - 0.5, 0, 0.5, -0.5), box(2.6, 0.2, 1.5, dark, 0, H - 0.1), at(cutShape([-1.25, 0, 1.25, 0, 1.25, 1.5, 0.9, 1.78, 0.35, 1.84, 0, 2.05, -0.35, 1.84, -0.9, 1.78, -1.25, 1.5], 1.3, c), 0, H + 0.08, -0.55), ball(0.16, '#fff0c0', 0, H + 2.2, 0.1)],
    open(k) { door.rotation.y = -k * 1.95; }, tick(t, wob) { big.rotation.z = -t * (0.9 + wob * 9); small.rotation.z = -t * (0.2 + wob * 3); } };
}
function pot(c: string, barrel = false): Made {
  const y = barrel ? 0 : 0.95, H = barrel ? 3.3 : 2.35, lid = fuse(barrel ? [tube(1.45, 1.45, 0.25, '#6a2ba8', 0), box(0.9, 0.2, 0.25, '#f7c64a', 0, 0.25)] : [tube(0.9, 1.72, 0.42, c, 0), tube(1.76, 1.76, 0.12, '#c95508', -0.06), ball(0.27, '#1d1a26', 0, 0.62, 0)]); at(lid, 0, y + H, 0);
  const inner = new THREE.Mesh(new THREE.CircleGeometry(barrel ? 1.36 : 1.52, 26), black); inner.rotation.x = -Math.PI / 2; at(inner, 0, y + H - 0.02, 0);
  const still: THREE.Object3D[] = barrel ? [tube(1.42, 1.62, H / 2, c, 0), tube(1.62, 1.42, H / 2, c, 0), ...[0.4, 1.4, 2.5].map(q => tube(q === 1.4 ? 1.66 : 1.6, q === 1.4 ? 1.66 : 1.6, 0.17, '#f7c64a', q))] : [box(3.9, 0.95, 1.9, '#37456b'), box(3.9, 0.12, 2.0, '#223069', 0, 0.86), ...[-1.4, -0.7, 0.7, 1.4].map(x => ball(0.15, '#fff6de', x, 0.45, 0.98)), box(1.0, 0.4, 0.06, '#ffb52e', 0, 0.22, 0.96), tube(1.62, 1.45, H, c, y), tube(1.66, 1.66, 0.16, '#c95508', y + H - 0.2), tube(1.58, 1.56, 0.4, '#ffd08a', y + 0.95)];
  if (barrel) { still[1]!.position.y = (H * 3) / 4; still[0]!.position.y = H / 4; const a = still[0] as THREE.Mesh; a.rotation.x = Math.PI; }
  else for (const s of [-1, 1]) { const t = new THREE.Mesh(new THREE.TorusGeometry(0.36, 0.12, 8, 16), paint('#c95508')); still.push(at(t, s * 1.75, y + 1.55, 0)); }
  return { w: 3.6, h: y + H + 0.7, up: true, my: y + H + 0.3, mz: 0.3, ex: 0, ey: y + H + 0.2, ez: 1.3, moving: [lid, inner], still, open(k) { lid.position.set(k * 1.5, y + H + k * 1.9, 0); lid.rotation.z = -k * 0.9; } };
}
function piano(c: string): Made {
  const dark = '#5d2596', gold = '#f7c64a', front = fuse([box(3.9, 1.62, 0.12, c, 0, -1.62, 0), box(1.3, 0.95, 0.05, '#fff6de', 0, -1.35, 0.08), ...[0, 1, 2].map(i => box(1.0, 0.05, 0.02, '#1d1a26', 0, -1.12 + i * 0.22, 0.12)), ...[-1.5, 1.5].map(x => ball(0.13, gold, x, -0.8, 0.1))]), top = fuse([box(4.5, 0.2, 1.5, dark, 0, 0, 0.75)]); at(front, 0, 3.72, 0.42); at(top, 0, 3.75, -0.7);
  const keys: THREE.Object3D[] = [box(3.9, 0.16, 0.75, '#fffdf6', 0, 1.92, 0.85)]; for (let i = 0; i < 13; i++) { if (i % 7 !== 2 && i % 7 !== 6) keys.push(box(0.14, 0.12, 0.42, '#1d1a26', -1.68 + i * 0.28, 2.06, 0.72)); if (i) keys.push(box(0.02, 0.02, 0.74, '#8a8494', -1.82 + i * 0.28, 2.075, 0.86)); }
  return { w: 4.4, h: 4.0, up: false, my: 2.9, mz: 0.5, ex: 0.2, ey: 2.25, ez: 0.7, moving: [front, top],
    still: [box(4.3, 1.75, 1.1, c, 0, 0, -0.1), box(1.9, 0.9, 0.05, dark, 0, 0.45, 0.46), box(4.4, 0.22, 2.0, dark, 0, 1.72, 0.3), ...keys, box(0.2, 1.8, 1.2, dark, -2.05, 1.95, -0.1), box(0.2, 1.8, 1.2, dark, 2.05, 1.95, -0.1), hole(3.9, 1.75, 0, 1.95, -0.6), ...[-1.9, 1.9].map(x => box(0.26, 1.75, 0.26, dark, x, 0, 1.1)), ...[-0.3, 0.3].map(x => box(0.24, 0.1, 0.4, gold, x, 0.12, 0.6))],
    open(k) { front.rotation.x = -k * 2.1; top.rotation.x = -k * 0.9; } };
}
function laundry(c: string): Made {
  const weave = document.createElement('canvas'); weave.width = weave.height = 128; { const g = weave.getContext('2d')!; g.fillStyle = c; g.fillRect(0, 0, 128, 128); for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++) { g.fillStyle = (i + j) % 2 ? '#57c974' : '#1f7d3a'; g.fillRect(i * 32 + 3, j * 32 + 5, 26, 22); } } const t = new THREE.CanvasTexture(weave); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(5, 2);
  const b = new THREE.Mesh(new THREE.CylinderGeometry(1.7, 1.38, 2.8, 28), new THREE.MeshStandardMaterial({ map: t, roughness: 1 })); b.position.y = 1.4; const inner = new THREE.Mesh(new THREE.CircleGeometry(1.6, 26), black); inner.rotation.x = -Math.PI / 2; at(inner, 0, 2.83, 0);
  const lid = fuse([tube(1.78, 1.82, 0.26, c, 0, 0, 1.7), box(0.8, 0.24, 0.3, '#ffe08a', 0, 0.26, 1.7)]); at(lid, 0, 2.86, -1.7);
  const sock = cutShape([0, 0, 0.42, 0, 0.42, -0.9, 0.85, -1.05, 0.85, -1.38, 0.15, -1.38, 0, -1.2], 0.08, '#fff6de'), stripe = cutShape([0, 0, 0.42, 0, 0.42, -0.22, 0, -0.22], 0.1, '#dd3b30'), leg = cutShape([0, 0, 0.9, 0, 0.98, -1.25, 0.56, -1.25, 0.45, -0.4, 0.34, -1.25, -0.08, -1.25], 0.08, '#ff9fc4');
  return { w: 3.8, h: 3.4, up: true, my: 3.2, mz: 0.3, ex: 0, ey: 2.98, ez: 1.62, moving: [lid, inner],
    still: [b, tube(1.8, 1.8, 0.2, '#ffe08a', 2.62), tube(1.46, 1.46, 0.2, '#ffe08a', 0), at(sock, -0.95, 2.75, 1.68), at(stripe, -0.95, 2.45, 1.68), at(leg, 0.25, 2.75, 1.7)],
    open(k) { lid.rotation.x = -k * 1.85; } };
}
function tent(c: string): Made {
  const flaps = [-1, 1].map(s => { const f = fuse([cutShape(s < 0 ? [0, 0, 2.1, 0, 2.1, 3.6] : [0, 0, -2.1, 3.6, -2.1, 0], 0.08, c), cutShape(s < 0 ? [1.55, 0, 1.8, 0, 1.8, 3.08, 1.55, 2.66] : [-1.55, 0, -1.55, 2.66, -1.8, 3.08, -1.8, 0], 0.1, '#fff6de')]); return at(f, s * 2.1, 0.05, 0.75); }), tri = new THREE.Mesh(new THREE.ShapeGeometry(new THREE.Shape([new THREE.Vector2(-2.1, 0), new THREE.Vector2(2.1, 0), new THREE.Vector2(0, 3.6)])), black); at(tri, 0, 0.05, -0.3);
  const rib = (s: number) => { const b = box(0.28, 4.4, 1.6, '#fff6de', 0, 0, 0); b.rotation.z = s * 0.528; return at(b, s * 2.22, -0.05, 0); };
  return { w: 4.4, h: 4.0, up: false, my: 1.5, mz: 0.9, ex: 0, ey: 1.5, ez: 0.95, moving: flaps, still: [tri, rib(1), rib(-1), at(cutShape([0, 0, 0.95, 0.27, 0, 0.55], 0.05, c), 0.05, 4.1, 0), box(0.09, 1.0, 0.09, '#8b5a34', 0, 3.7), box(0.3, 0.3, 0.2, '#8b5a34', -2.5, 0, 0.8), box(0.3, 0.3, 0.2, '#8b5a34', 2.5, 0, 0.8)],
    open(k) { flaps.forEach(f => { f.scale.x = 1 - 0.82 * Math.min(1.05, k); }); } };
}
function bush(c: string): Made {
  const blob = (x: number, y: number, r: number, hex: string, z: number) => { const p: number[] = []; for (let i = 0; i < 20; i++) { const a = (i / 20) * Math.PI * 2, q = i % 2 ? r : r * 0.9; p.push(Math.cos(a) * q, Math.sin(a) * q); } return at(cutShape(p, 0.12, hex), x, y, z); };
  const halves = [-1, 1].map(s => fuse([blob(s * 1.15, 1.1, 1.15, '#23853f', 0.5), blob(s * 0.7, 2.2, 1.05, c, 0.62), blob(s * 1.75, 0.8, 0.8, '#57c974', 0.78), blob(s * 0.62, 0.8, 0.85, c, 0.9), ...[[0.9, 2.5], [1.5, 1.2], [0.5, 1.3], [1.9, 0.6]].map(([x, y]) => ball(0.13, '#dd3b30', s * x!, y!, 1.05))]));
  return { w: 4.6, h: 3.5, up: false, my: 1.7, mz: 1.1, ex: 0, ey: 1.7, ez: 1.2, moving: halves, still: [at(blob(0, 0, 1.5, '#17102a', 0), 0, 1.5, -0.2), box(0.4, 1, 0.3, '#8b5a34', 0, 0, -0.1)], open(k) { halves.forEach((h, i) => { h.position.x = (i ? 1 : -1) * k * 1.25; h.rotation.z = (i ? -1 : 1) * k * 0.3; }); } };
}
function log(c: string): Made {
  const end = panel(3.3, 3.3, (g, W) => { const r = W / 2; for (const [q, h] of [[1, '#6e3f20'], [0.88, '#f0cf96'], [0.7, '#c98f58'], [0.64, '#f0cf96'], [0.46, '#c98f58'], [0.4, '#f0cf96'], [0.2, '#c98f58'], [0.13, '#f0cf96']] as const) { g.fillStyle = h; g.beginPath(); g.arc(r, r, r * q, 0, 7); g.fill(); } }, 60); end.material.alphaTest = 0.5; end.material.side = THREE.DoubleSide; end.geometry.translate(1.65, 0, 0); at(end, -1.65, 0.1, 1.2);
  const body = new THREE.Mesh(new THREE.CylinderGeometry(1.72, 1.72, 2.4, 24, 1, true), paint(c)); body.rotation.x = Math.PI / 2; at(body, 0, 1.75, 0); const back = new THREE.Mesh(new THREE.CircleGeometry(1.7, 24), black); at(back, 0, 1.75, -0.4);
  return { w: 3.8, h: 3.7, up: false, my: 1.7, mz: 1.2, ex: 1.4, ey: 1.9, ez: 1.35, moving: [end], still: [body, back, box(0.5, 0.35, 2, '#6e3f20', -1.5), box(0.5, 0.35, 2, '#6e3f20', 1.5), tube(0.34, 0.4, 0.8, c, 3.2, 0.9, 0.2), ball(0.42, '#dd3b30', -0.8, 3.55, 0.6), box(0.2, 0.3, 0.2, '#fff6de', -0.8, 3.25, 0.6)], open(k) { end.rotation.y = -k * 1.9; } };
}
export function make(k: Kind): Made { const c = SAYS[k][0]; return k === 'wardrobe' ? wardrobe(c) : k === 'bath' ? bath(c) : k === 'clock' ? clock(c) : k === 'pot' ? pot(c) : k === 'piano' ? piano(c) : k === 'laundry' ? laundry(c) : k === 'bush' ? bush(c) : k === 'log' ? log(c) : k === 'barrel' ? pot(c, true) : tent(c); }

// ---------------------------------------------------------------- the same things, drawn for the phones. Somebody is always looking out
class P extends Pen { fill(f: number, w: number, ...p: number[]) { this.s.push({ c: 0, w, p, f }); return this; } }
const cache = new Map<Kind, Doodle>();
export function picture(k: Kind): Doodle {
  let d = cache.get(k); if (d) return d; const p = new P(6, 400 + HOUSE.concat(CAMP).indexOf(k)), tentOf = (f: number) => p.fill(f, 22, 500, 180, 860, 820, 140, 820, 500, 180).fill(0, 16, 500, 400, 610, 820, 390, 820, 500, 400).line(0, 20, 500, 180, 500, 90).fill(f, 12, 500, 90, 620, 125, 500, 165).eyes([470, 660, 40], [535, 660, 40]);
  if (k === 'wardrobe') p.fill(1, 22, 230, 200, 770, 200, 770, 860, 230, 860, 230, 200).fill(2, 18, 190, 200, 350, 130, 500, 70, 650, 130, 810, 200, 190, 200).fill(0, 14, 455, 225, 565, 225, 565, 840, 455, 840, 455, 225).line(0, 14, 290, 280, 400, 280, 400, 500, 290, 500, 290, 280).line(0, 14, 620, 280, 715, 280, 715, 500, 620, 500, 620, 280).dot(3, 46, 425, 560).dot(3, 46, 600, 560).eyes([485, 420, 36], [540, 420, 36]);
  else if (k === 'bath') p.fill(5, 18, 200, 130, 640, 130, 640, 560, 200, 560, 200, 130).fill(0, 14, 640, 150, 810, 150, 810, 560, 640, 560, 640, 150).fill(11, 24, 130, 550, 870, 550, 800, 780, 680, 850, 320, 850, 200, 780, 130, 550).line(3, 34, 300, 870, 280, 930).line(3, 34, 700, 870, 720, 930).dot(11, 52, 300, 240).dot(11, 52, 460, 300).dot(11, 52, 330, 400).dot(11, 52, 540, 440).line(3, 26, 130, 115, 870, 115).eyes([695, 400, 40], [765, 400, 40]);
  else if (k === 'clock') p.fill(3, 22, 350, 400, 650, 400, 650, 900, 350, 900, 350, 400).fill(3, 22, 300, 400, 300, 200, 400, 110, 500, 70, 600, 110, 700, 200, 700, 400, 300, 400).fill(11, 18, 500, 150, 590, 190, 620, 260, 590, 330, 500, 370, 410, 330, 380, 260, 410, 190, 500, 150).line(0, 22, 500, 260, 500, 190).line(1, 22, 500, 260, 560, 290).fill(0, 14, 410, 460, 590, 460, 590, 840, 410, 840, 410, 460).eyes([465, 590, 38], [535, 590, 38]);
  else if (k === 'pot') p.fill(2, 24, 210, 430, 790, 430, 740, 850, 260, 850, 210, 430).fill(0, 14, 230, 360, 770, 340, 780, 430, 220, 430, 230, 360).fill(2, 22, 170, 330, 300, 210, 500, 160, 700, 190, 830, 290, 170, 330).dot(0, 90, 495, 130).line(0, 30, 200, 520, 110, 520, 120, 620, 215, 620).line(0, 30, 790, 520, 885, 520, 875, 620, 780, 620).eyes([450, 385, 38], [540, 385, 38]);
  else if (k === 'piano') p.fill(7, 22, 140, 220, 860, 220, 860, 860, 140, 860, 140, 220).fill(0, 14, 190, 330, 810, 330, 810, 490, 190, 490, 190, 330).fill(11, 18, 110, 520, 890, 520, 890, 640, 110, 640, 110, 520).line(0, 30, 220, 530, 220, 590).line(0, 30, 330, 530, 330, 590).line(0, 30, 440, 530, 440, 590).line(0, 30, 560, 530, 560, 590).line(0, 30, 670, 530, 670, 590).line(0, 30, 780, 530, 780, 590).fill(7, 20, 100, 220, 180, 130, 820, 130, 900, 220, 100, 220).eyes([455, 410, 44], [545, 410, 44]);
  else if (k === 'laundry') p.fill(4, 24, 200, 380, 800, 380, 730, 880, 270, 880, 200, 380).line(3, 24, 235, 540, 765, 540).line(3, 24, 255, 710, 745, 710).line(3, 20, 380, 400, 410, 870).line(3, 20, 620, 400, 590, 870).fill(0, 14, 215, 290, 790, 250, 795, 370, 205, 370, 215, 290).fill(4, 22, 170, 270, 820, 210, 810, 130, 160, 190, 170, 270).fill(11, 14, 280, 360, 390, 360, 390, 560, 470, 600, 460, 660, 290, 640, 280, 360).eyes([530, 315, 40], [620, 308, 40]);
  else if (k === 'bush') p.fill(4, 24, 140, 860, 90, 700, 190, 560, 210, 400, 370, 330, 470, 210, 620, 260, 700, 390, 830, 440, 830, 590, 920, 720, 850, 860, 140, 860).dot(1, 56, 300, 520).dot(1, 56, 700, 540).dot(1, 56, 250, 740).dot(1, 56, 740, 740).dot(1, 56, 520, 330).eyes([450, 610, 52], [565, 610, 52]);
  else if (k === 'log') p.fill(9, 24, 500, 160, 760, 260, 860, 520, 760, 780, 500, 880, 240, 780, 140, 520, 240, 260, 500, 160).fill(0, 14, 500, 270, 680, 340, 750, 520, 680, 700, 500, 770, 320, 700, 250, 520, 320, 340, 500, 270).line(4, 40, 300, 200, 360, 120, 420, 170).eyes([440, 500, 56], [565, 500, 56]);
  else if (k === 'barrel') p.fill(7, 24, 270, 300, 730, 300, 790, 580, 730, 880, 270, 880, 210, 580, 270, 300).line(3, 30, 240, 430, 760, 430).line(3, 30, 240, 740, 760, 740).fill(0, 14, 270, 230, 720, 200, 730, 300, 270, 300, 270, 230).fill(7, 20, 230, 200, 760, 140, 750, 70, 220, 130, 230, 200).eyes([450, 258, 36], [535, 252, 36]);
  else tentOf(k === 'red' ? 1 : k === 'blue' ? 6 : 3);
  d = p.done(); cache.set(k, d); return d;
}

/** What is left behind when nobody was in there. */
export const GAGS: Record<Kind, Doodle> = (() => {
  const hanger = new Pen(6, 461).line(9, 40, 500, 330, 160, 640, 840, 640, 500, 330).line(0, 26, 500, 330, 500, 230, 580, 200, 590, 130, 510, 90, 440, 130).done();
  const duck = new Pen(6, 462).scrub(3, 110, 300, 580, 700, 800, 4).oval(3, 90, 610, 380, 90, 80).oval(0, 20, 620, 380, 145, 135).line(0, 20, 500, 470, 300, 500, 170, 480, 230, 720, 380, 850, 650, 850, 780, 700, 740, 500).line(2, 60, 770, 390, 880, 400).eyes([650, 340, 46]).done();
  const bird = new Pen(6, 463).scrub(5, 100, 330, 360, 660, 640, 5).oval(0, 22, 500, 500, 230, 200).line(2, 60, 730, 480, 880, 520, 730, 560).line(0, 24, 500, 700, 440, 780, 560, 840, 440, 900, 560, 950).eyes([590, 430, 60]).done();
  const carrot = new Pen(6, 464).line(2, 130, 480, 330, 500, 640).line(2, 70, 500, 640, 510, 880).line(0, 18, 390, 330, 510, 930, 600, 320, 390, 330).line(4, 44, 490, 300, 420, 100).line(4, 44, 500, 300, 520, 70).line(4, 44, 510, 300, 620, 120).eyes([450, 450, 40], [545, 450, 40]).done();
  const mouse = new Pen(6, 465).scrub(10, 100, 300, 520, 680, 760, 4).oval(0, 20, 490, 640, 260, 170).oval(8, 60, 650, 420, 60, 60).oval(0, 20, 650, 420, 100, 95).line(0, 20, 230, 660, 100, 560, 160, 440, 80, 350).dot(1, 60, 760, 640).eyes([640, 590, 46]).done();
  const sock = new Pen(6, 466).line(11, 150, 460, 200, 460, 620, 680, 700).line(1, 60, 370, 200, 550, 200).line(1, 50, 370, 360, 550, 360).line(0, 20, 360, 130, 370, 680, 480, 800, 720, 800, 780, 700, 720, 620, 560, 590, 560, 130, 360, 130).done();
  return { wardrobe: hanger, bath: duck, clock: bird, pot: carrot, piano: mouse, laundry: sock, red: sock, blue: carrot, yellow: duck, bush: bird, log: mouse, barrel: sock };
})();
/** He was there first. */
export const BEAR = new Pen(8, 470).scrub(9, 120, 300, 330, 700, 860, 7).oval(9, 90, 290, 260, 50, 50).oval(9, 90, 710, 260, 50, 50).oval(0, 24, 285, 250, 95, 90).oval(0, 24, 715, 250, 95, 90).oval(0, 26, 500, 570, 290, 330).scrub(12, 90, 410, 590, 590, 690, 3).oval(0, 18, 500, 640, 140, 100).line(0, 60, 460, 590, 540, 590).line(0, 20, 500, 620, 500, 690, 430, 710).line(0, 20, 500, 690, 570, 710).line(5, 80, 260, 330, 380, 230, 500, 200, 620, 230, 740, 330).line(11, 30, 250, 370, 750, 370).eyes([400, 470, 66], [600, 470, 66]).done();
