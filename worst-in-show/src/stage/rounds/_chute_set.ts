import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { Pen } from '../../content/sketch';
import { cutShape, letter, paint, poster, slab, TINT } from '../world/kit';

/** The cardboard for Geronimo!: the aeroplane, the parachutes, and everything there is to land on, or in. */

export const COW = new Pen(8, 61).scrub(11, 90, 260, 400, 700, 660, 5).oval(0, 20, 480, 530, 250, 160).scrub(0, 50, 330, 430, 430, 510, 3).scrub(0, 50, 540, 560, 650, 630, 3)
  .oval(0, 20, 770, 400, 105, 95).scrub(8, 46, 730, 440, 830, 470, 2).line(0, 18, 700, 330, 660, 260).line(0, 18, 830, 320, 870, 250).line(0, 16, 235, 480, 170, 560, 180, 650).eyes([735, 375, 38], [815, 375, 38]).done();
export const GOOSE = new Pen(7, 62).scrub(11, 70, 340, 500, 640, 600, 4).oval(0, 18, 490, 550, 190, 90).line(0, 18, 640, 520, 730, 400, 800, 400).line(2, 30, 800, 402, 870, 412).line(0, 20, 470, 520, 380, 340, 560, 500).done();

/** fields seen from a great height: a patchwork blanket somebody dropped */
export function quilt(cols: string[], line: string, water: string, seed: number): THREE.Mesh {
  const c = document.createElement('canvas'); c.width = c.height = 1024; const g = c.getContext('2d')!; let s = seed * 97;
  const r = () => { s = (s * 16807) % 2147483647; return s / 2147483647; }; for (let i = 0; i < 9; i++) r();
  g.fillStyle = cols[0]!; g.fillRect(0, 0, 1024, 1024);
  const nx = 11, ny = 15, P: [number, number][][] = Array.from({ length: ny + 1 }, (_, j) => Array.from({ length: nx + 1 }, (_, i) => [(i / nx) * 1024 + (r() - 0.5) * 46, (j / ny) * 1024 + (r() - 0.5) * 34] as [number, number]));
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    const q = [P[j]![i]!, P[j]![i + 1]!, P[j + 1]![i + 1]!, P[j + 1]![i]!]; g.save(); g.beginPath(); q.forEach(([x, y]) => g.lineTo(x, y)); g.closePath(); g.fillStyle = cols[Math.floor(r() * cols.length)]!; g.fill(); g.clip();
    if (r() < 0.55) { g.strokeStyle = r() < 0.5 ? 'rgba(255,255,255,.28)' : 'rgba(60,40,10,.13)'; g.lineWidth = 4; const a = r() * 3; for (let k = -12; k < 12; k++) { const x = q[0]![0] + 46, y = q[0]![1] + 34, dx = Math.cos(a), dy = Math.sin(a); g.beginPath(); g.moveTo(x - dy * k * 11 - dx * 200, y + dx * k * 11 - dy * 200); g.lineTo(x - dy * k * 11 + dx * 200, y + dx * k * 11 + dy * 200); g.stroke(); } }
    g.restore(); g.strokeStyle = line; g.lineWidth = 5; g.beginPath(); q.forEach(([x, y]) => g.lineTo(x, y)); g.closePath(); g.stroke();
  }
  g.strokeStyle = water; g.lineWidth = 26; g.lineCap = g.lineJoin = 'round'; g.beginPath(); for (let i = 0; i <= 24; i++) g.lineTo((i / 24) * 1024, 640 + Math.sin(i * 0.5 + seed) * 70 - i * 6); g.stroke();
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  const m = new THREE.Mesh(new THREE.PlaneGeometry(520, 420), new THREE.MeshStandardMaterial({ map: t, roughness: 1 })); m.rotation.x = -Math.PI / 2; m.receiveShadow = true; return m;
}
/** a sea of cloud, painted scallop by scallop */
export function billows(): THREE.CanvasTexture {
  const c = document.createElement('canvas'); c.width = c.height = 1024; const g = c.getContext('2d')!; g.fillStyle = '#fff3ea'; g.fillRect(0, 0, 1024, 1024);
  for (let j = 0; j < 52; j++) for (let i = -1; i < 26; i++) { const x = i * 42 + (j % 2) * 21 + Math.sin(i * 7 + j * 3) * 9, y = j * 21 + Math.cos(i * 5 + j) * 6; g.beginPath(); g.arc(x, y, 24 + Math.sin(i * 3 + j * 5) * 6, 0, 7); g.fillStyle = ['#fff7f0', '#ffe9db', '#fffaf5', '#ffdfce'][(i * 3 + j * 5 + 40) % 4]!; g.fill(); g.strokeStyle = 'rgba(196,140,124,.5)'; g.lineWidth = 2.5; g.stroke(); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}
export function house(w: number, h: number, wall: string, roof: string): THREE.Group {
  const g = new THREE.Group(); g.add(slab(w, h, w * 0.8, wall, { raw: true }));
  const r = cutShape([-w * 0.62, 0, w * 0.62, 0, 0, w * 0.55], w * 0.95, roof); r.position.set(0, h, -w * 0.475); g.add(r);
  const d = slab(w * 0.2, h * 0.55, 0.1, TINT.ink, { raw: true }); d.position.z = w * 0.4; g.add(d);
  for (const s of [-1, 1]) { const q = slab(w * 0.18, w * 0.18, 0.1, '#ffe08a', { raw: true }); q.position.set(s * w * 0.3, h * 0.5, w * 0.4); g.add(q); } return g;
}
export function buildPlane(L: number): { all: THREE.Group; prop: THREE.Group } {
  const g = new THREE.Group(), red = '#d8392f', D = 5.4;
  /* a little lower than the deck, or the two tops flicker */ const body = slab(L, 2.9, D, red, { raw: true }); body.position.y = -3; g.add(body);
  const roof = slab(L + 0.3, 0.25, D + 0.3, TINT.cream); roof.position.y = -0.25; g.add(roof);
  const side = poster(Math.min(L * 0.8, 17), 1.7, (c, W, Q) => { c.fillStyle = TINT.cream; c.fillRect(0, 0, W, Q); letter(c, 'WHEEZY JET', W / 2, Q * 0.55, W * 0.9, Q * 0.8, { font: 'Abril, Georgia, serif', weight: 400, colour: '#24305e' }); }, { px: 50 }); side.position.set(0, -2.35, D / 2 + 0.05); g.add(side);
  const nose = slab(4.6, 2.2, D * 0.9, '#c43027', { raw: true }); nose.position.set(L / 2 + 2.2, -3, 0); g.add(nose);
  const cone = new THREE.Mesh(new THREE.CylinderGeometry(0.6, 1.5, 1.6, 20), paint(TINT.gold)); cone.rotation.z = -Math.PI / 2; cone.position.set(L / 2 + 5.2, -1.9, 0); cone.castShadow = true; g.add(cone);
  const prop = new THREE.Group(); for (let i = 0; i < 3; i++) { const b = slab(0.2, 3.1, 0.7, TINT.card); b.rotation.x = (i / 3) * Math.PI * 2; prop.add(b); } prop.position.set(L / 2 + 6.1, -1.9, 0); g.add(prop);
  const glass = slab(0.2, 1.3, D * 0.7, '#bfe8f2', { raw: true }); glass.position.set(L / 2 + 3.6, -0.8, 0); g.add(glass);
  const fin = cutShape([0, 0, 3.6, 0, 0.6, 4.2, -1.4, 4.2], 0.35, TINT.gold); fin.position.set(-L / 2 - 0.4, -0.2, -D / 2 + 0.3); g.add(fin);
  const tail = slab(4.6, 1.9, D * 0.8, '#c43027', { raw: true }); tail.position.set(-L / 2 - 2, -2.3, 0); g.add(tail);
  const wing = slab(5.4, 0.35, 19, TINT.gold); wing.position.set(L * 0.08, -3.4, 0); g.add(wing);
  // repairs
  for (const [x, y, a] of [[-L * 0.44, -1.1, 0.3], [L * 0.45, -2.3, -0.4]] as const) for (const q of [0, Math.PI / 2]) { const t = slab(1.5, 0.42, 0.06, '#e9c39a', { raw: true }); t.position.set(x, y, D / 2 + 0.1); t.rotation.z = a + q; g.add(t); }
  for (const s of [-1, 1]) { const wh = new THREE.Mesh(new THREE.CylinderGeometry(0.8, 0.8, 0.5, 20), paint(TINT.ink)); wh.rotation.x = Math.PI / 2; wh.position.set(s * L * 0.3, -4.2, D / 2 - 0.4); g.add(wh); }
  return { all: g, prop };
}
export function buildCart(w: number): THREE.Group {
  const g = new THREE.Group(), b = slab(w, 1.1, 3.4, '#a9744a'); b.position.y = 0.8; g.add(b);
  const hay = new THREE.Mesh(new THREE.SphereGeometry(1, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2), paint('#f0c64a')); hay.scale.set(w * 0.52, 1.1, 1.9); hay.position.y = 1.75; hay.castShadow = hay.receiveShadow = true; g.add(hay);
  for (let i = 0; i < 34; i++) { const s = slab(0.07, 0.9, 0.07, i % 2 ? '#ffe08a' : '#d9a62e', { raw: true }), a = i * 2.4, q = Math.sqrt(i / 34); s.position.set(Math.cos(a) * q * w * 0.5, 2.55 - q * q * 0.8, Math.sin(a) * q * 1.7); s.rotation.set(Math.sin(i * 7) * 0.8, 0, Math.cos(i * 5) * 0.9); g.add(s); }
  for (const x of [-1, 1]) { const h = new THREE.Group(); h.name = 'wheel'; const c = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 0.95, 0.25, 22), paint('#7a4f2c')); c.rotation.x = Math.PI / 2; h.add(c); const k = slab(1.5, 0.18, 0.06, TINT.gold, { raw: true }); k.position.set(0, -0.09, 0.14); h.add(k); h.position.set(x * w * 0.32, 0.95, 1.85); g.add(h); }
  return g;
}
export function buildChute(col: string): { all: THREE.Group; dome: THREE.Object3D; pants: THREE.Object3D } {
  const all = new THREE.Group(), dome = new THREE.Group(), pants = new THREE.Group(), n = 10, strings: THREE.BufferGeometry[] = [], braces: THREE.BufferGeometry[] = [], up = new THREE.Vector3(0, 1, 0);
  const line = (x0: number, y0: number, z0: number, x1: number, y1: number, to: THREE.BufferGeometry[]) => { const d = new THREE.Vector3(x1 - x0, y1 - y0, -z0), c = new THREE.CylinderGeometry(0.024, 0.024, d.length(), 4); c.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(up, d.normalize())); c.translate((x0 + x1) / 2, (y0 + y1) / 2, z0 / 2); to.push(c); };
  const gores = Array.from({ length: n }, (_, i) => { const q = new THREE.SphereGeometry(1.75, 3, 7, (i / n) * Math.PI * 2, (Math.PI * 2) / n + 0.01, 0, Math.PI * 0.46), c = new THREE.Color(i % 2 ? '#fffaf0' : col), a = new Float32Array(q.attributes.position!.count * 3); for (let k = 0; k < a.length; k += 3) a.set([c.r, c.g, c.b], k); q.setAttribute('color', new THREE.BufferAttribute(a, 3)); if (i % 2) line(Math.sin((i / n) * 6.283) * 1.72, 0.22, Math.cos((i / n) * 6.283) * 1.72, i < n / 2 ? 0.45 : -0.45, -1.7, strings); return q; });
  const top = new THREE.Mesh(mergeGeometries(gores), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, side: THREE.DoubleSide })); top.scale.y = 0.8; top.castShadow = true; dome.add(top, new THREE.Mesh(mergeGeometries(strings), paint(TINT.ink)));
  pants.add(cutShape([-1.35, 1.5, 1.35, 1.5, 1.95, -0.35, 0.5, -0.75, 0, 0.35, -0.5, -0.75, -1.95, -0.35], 0.12, col));
  const band = slab(2.8, 0.3, 0.2, '#fffaf0', { raw: true }); band.position.set(0, 1.3, 0.06); pants.add(band);
  pants.add(new THREE.Mesh(mergeGeometries(([[-0.9, 0.7], [0.1, 0.8], [0.95, 0.5], [-1.2, -0.1], [1.25, -0.15], [-0.4, 0.2]] as const).map(([x, y]) => new THREE.CircleGeometry(0.2, 14).translate(x, y, 0.14))), paint('#fffaf0')));
  for (const s of [-1, 1]) { line(s * 1.8, -0.4, 0, s * 0.45, -1.7, braces); line(s * 0.6, -0.7, 0, s * 0.45, -1.7, braces); }
  pants.add(new THREE.Mesh(mergeGeometries(braces), paint(TINT.ink))); all.add(dome, pants); all.visible = false; return { all, dome, pants };
}
/** the replay looks for a clear view with rays: people go into the ground here, so the ground must not count as in the way */
export const noRay = (o: THREE.Object3D) => { o.traverse(q => { q.raycast = () => {}; }); return o; };
const sheets = new Map<string, THREE.MeshStandardMaterial>();
export function sheet(hex: string) { let m = sheets.get(hex); if (!m) { m = new THREE.MeshStandardMaterial({ color: hex, roughness: 0.9, side: THREE.DoubleSide }); m.userData.keep = true; sheets.set(hex, m); } return m; }

/** A parachute that was never meant to be one. The canopy is a group of its own because it is about to turn inside out. */
export function buildBrolly(col: string): { all: THREE.Group; dome: THREE.Object3D; pants: THREE.Object3D } {
  const make = (r: number, a: string, b: string) => {
    const g = new THREE.Group(), n = 8, gores = Array.from({ length: n }, (_, i) => { const q = new THREE.SphereGeometry(r, 2, 6, (i / n) * Math.PI * 2, (Math.PI * 2) / n + 0.01, 0, Math.PI * 0.42), c = new THREE.Color(i % 2 ? b : a), l = new Float32Array(q.attributes.position!.count * 3); for (let k = 0; k < l.length; k += 3) l.set([c.r, c.g, c.b], k); q.setAttribute('color', new THREE.BufferAttribute(l, 3)); q.translate(0, -r * 0.62, 0); return q; });
    const top = new THREE.Mesh(mergeGeometries(gores), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, side: THREE.DoubleSide })); top.castShadow = true; top.name = 'canopy'; top.position.y = r * 0.25; g.add(top);
    const pole = new THREE.CylinderGeometry(0.05, 0.05, 2.7, 6).translate(0, -0.75, 0), hook = new THREE.TorusGeometry(0.2, 0.05, 5, 10, Math.PI).rotateZ(Math.PI).translate(0.2, -2.1, 0), tip = new THREE.ConeGeometry(0.09, 0.5, 6).translate(0, r * 0.62 + 0.2, 0);
    g.add(new THREE.Mesh(mergeGeometries([pole.toNonIndexed(), hook.toNonIndexed(), tip.toNonIndexed()]), paint(TINT.ink))); return g;
  };
  const all = new THREE.Group(), dome = make(2.3, col, '#fffaf0'), pants = make(0.95, '#f56fae', '#ffe08a'); all.add(dome, pants); all.visible = false; return { all, dome, pants };
}
/** the hay cart of the seas */
export function buildWhale(w: number): THREE.Group {
  const g = new THREE.Group(), b = new THREE.Mesh(new THREE.SphereGeometry(1, 26, 14, 0, Math.PI * 2, 0, Math.PI / 2), paint('#3a5f9e')); b.scale.set(w * 0.62, 2.75, 2.5); b.castShadow = b.receiveShadow = true; g.add(b);
  const belly = new THREE.Mesh(new THREE.SphereGeometry(1, 22, 6, 0, Math.PI * 2, Math.PI * 0.36, Math.PI * 0.16), paint('#dbe9f4')); belly.scale.set(w * 0.625, 2.8, 2.53); g.add(belly);
  const tail = cutShape([-0.5, 0, 0.5, 0, 0.6, 1.6, 2.2, 3, 0.6, 2.7, 0, 2.2, -0.6, 2.7, -2.2, 3, -0.6, 1.6], 0.3, '#3a5f9e'); tail.position.set(-w * 0.72, -0.3, 0); tail.rotation.z = 0.25; tail.name = 'tail'; g.add(tail);
  const ball = new THREE.Mesh(new THREE.SphereGeometry(0.34, 14, 10), paint('#fffaf0')); ball.position.set(w * 0.34, 1.75, 1.65); g.add(ball); const dot = new THREE.Mesh(new THREE.SphereGeometry(0.17, 10, 8), paint(TINT.ink)); dot.position.set(w * 0.36, 1.78, 1.92); g.add(dot);
  return g;
}
/** the very small island: sand, one palm, no signal */
export function island(r: number): THREE.Group {
  const g = new THREE.Group(), s = new THREE.Mesh(new THREE.SphereGeometry(1, 22, 6, 0, Math.PI * 2, 0, Math.PI / 2), paint('#f0d9a4')); s.scale.set(r, 0.5, r * 0.75); s.receiveShadow = true; g.add(s);
  for (let i = 0; i < 6; i++) { const t = slab(0.42 - i * 0.02, 1, 0.42, i % 2 ? '#a9744a' : '#8f5f38', { raw: true }); t.position.set(-r * 0.4 + i * i * 0.05, 0.3 + i * 0.95, -0.5); t.rotation.z = -0.04 * i; g.add(t); }
  for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2 + 0.3, l = cutShape([0, 0, 1.1, 0.5, 2.7, -0.5, 1.2, -0.05], 0.08, i % 2 ? '#58a552' : '#7cc26a'); l.position.set(-r * 0.4 + 1.5, 6, -0.5); l.rotation.y = a; g.add(l); }
  return g;
}
/** a row of paper waves, the way every toy theatre does the sea */
export function waves(w: number, hex: string, seed: number): THREE.Mesh {
  const p: number[] = [-w / 2, -1.5], n = Math.round(w / 0.55); for (let i = 0; i <= n; i++) p.push((i / n - 0.5) * w, 0.32 + Math.abs(Math.sin(i * 0.42 + seed)) * 0.62); p.push(w / 2, -1.5); return cutShape(p, 0.14, hex);
}
export function boat(hull: string, sail: string): THREE.Group { const g = new THREE.Group(); g.add(cutShape([-2.6, 1.2, 2.6, 1.2, 1.8, -0.4, -1.8, -0.4], 1, hull)); const s = cutShape([0, 1.6, 2.2, 1.6, 0, 6.4], 0.12, sail); s.position.z = 0.4; g.add(s); const q = cutShape([-0.3, 1.6, -1.7, 1.6, -0.3, 5.2], 0.12, '#fffaf0'); q.position.z = 0.4; g.add(q); return g; }
/** a grand piano, falling. Somebody was still using it */
export function piano(): THREE.Group {
  const g = new THREE.Group(), k = '#2a2733', b = slab(4.4, 0.9, 2.6, k, { raw: true }); b.position.y = 1.3; g.add(b);
  const lid = cutShape([-2.2, 0, 2.2, 0, 1.7, 2.3, -0.5, 2, -2.2, 0.9], 0.16, '#3d3a4a'); lid.position.set(0, 2.2, -1.1); lid.rotation.x = -0.2; g.add(lid);
  const w = slab(3.9, 0.18, 0.75, '#fffaf0', { raw: true }); w.position.set(0, 1.85, 1.5); g.add(w); for (let i = 0; i < 9; i++) { const q = slab(0.17, 0.16, 0.45, k, { raw: true }); q.position.set(-1.7 + i * 0.43, 2, 1.38); g.add(q); }
  for (const [x, z] of [[-1.9, 1], [1.9, 1], [0, -1]] as const) { const l = slab(0.3, 1.3, 0.3, k, { raw: true }); l.position.set(x, 0, z); g.add(l); } return g;
}
/** a bath with somebody still in it */
export function bath(): THREE.Group {
  const g = new THREE.Group(), b = cutShape([-1.9, 1.7, 1.9, 1.7, 1.5, 0.35, -1.5, 0.35], 1.9, '#fffaf0'); b.position.z = -0.4; g.add(b); const rim = slab(4.2, 0.24, 2.3, '#e8dcc8', { raw: true }); rim.position.set(0, 1.62, 0.55); g.add(rim);
  for (const s of [-1, 1]) { const l = slab(0.4, 0.4, 0.4, TINT.gold, { raw: true }); l.position.set(s * 1.2, 0, 1); g.add(l); } const tap = slab(0.18, 0.9, 0.18, TINT.gold, { raw: true }); tap.position.set(1.6, 1.7, 1.2); g.add(tap);
  const foam = new THREE.Mesh(mergeGeometries([[-1.2, 0.5], [-0.5, 0.62], [0.3, 0.55], [1, 0.6], [-0.9, 0.45], [0.7, 0.42]].map(([x, r]) => new THREE.SphereGeometry(r!, 10, 7).translate(x!, 1.95, 1.25))), paint('#ffffff')); g.add(foam); return g;
}
export function armchair(): THREE.Group { const g = new THREE.Group(), c = '#8d1f3c'; g.add(slab(3, 0.9, 2.2, c, { raw: true })); const b = slab(3, 3.4, 0.6, c, { raw: true }); b.position.z = -1.1; g.add(b); for (const e of [-1, 1]) { const a = slab(0.6, 1.7, 2.2, '#a52a4b', { raw: true }); a.position.x = e * 1.5; g.add(a); } return g; }
/** three balloons and a string, enough to make a cow nervous */
export function balloons(): THREE.Group {
  const g = new THREE.Group(); [['#e5342b', -0.8, 5], ['#ffc61a', 0.7, 5.3], ['#2563d9', 0, 6.3]].forEach(([c, x, y]) => { const m = new THREE.Mesh(new THREE.SphereGeometry(0.85, 14, 10), paint(c as string)); m.scale.y = 1.15; m.position.set(x as number, y as number, 0); m.castShadow = true; g.add(m); const s = new THREE.CylinderGeometry(0.03, 0.03, (y as number) - 2.4, 4), l = new THREE.Mesh(s, paint(TINT.ink)); l.position.set((x as number) / 2, ((y as number) + 2.4) / 2, 0); l.rotation.z = -Math.atan2(x as number, (y as number) - 2.4); g.add(l); }); return g;
}
/** hundreds of little lights in one draw call */
export function lamps(at: [number, number, number][], r: number, hex: string): THREE.InstancedMesh {
  const m = new THREE.InstancedMesh(new THREE.SphereGeometry(r, 6, 5), new THREE.MeshBasicMaterial({ color: hex }), at.length), o = new THREE.Object3D(); at.forEach(([x, y, z], i) => { o.position.set(x, y, z); o.scale.setScalar(1 + Math.max(0, -z - 30) * 0.012); o.updateMatrix(); m.setMatrixAt(i, o.matrix); }); m.frustumCulled = false; return m;
}
