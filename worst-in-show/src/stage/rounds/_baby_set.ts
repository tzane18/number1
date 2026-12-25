import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { DOT, REGINALD } from '../../content/cast';
import { Pen } from '../../content/sketch';
import { clamp, lerp } from '../../shared/rng';
import { bunting, corrugated, cutShape, disc, FONT, letter, paint, poster, slab, TINT } from '../world/kit';
import type { Puppet } from '../world/puppet';
import type { World } from '../world/world';

/** The kitchen, seen from the tray of a high chair, and everything on it that can be thrown. */

// ------------------------------------------------------------ who stands where
export interface Seat { x: number; y: number; z: number; row: number }
export interface Plan { sc: number; seats: Seat[]; rows: number; rise: number; slot: number; /** how long a spoon is: short enough to leave the row behind in sight */ tall: number }
const curve = (x: number) => 1.7 * (x / 11) ** 2;
export function plan(n: number): Plan {
  const rows = n <= 6 ? 1 : n <= 14 ? 2 : 3, per = Math.ceil(n / rows), slot = Math.min(5.4, 21.4 / (per + (rows > 1 ? 0.5 : 0))), sc = clamp(slot / (rows > 2 ? 2.2 : 2.35), 0.84, rows > 1 ? 1.62 : 2.1), one = rows === 1 ? 1 : 0, rise = one ? 0.6 : (rows > 2 ? 1.26 : 1.1) * sc, tall = (rows > 1 ? 1.82 : 2) * sc, seats: Seat[] = [];
  let left = n; for (let r = 0; r < rows; r++) { const here = Math.min(left, Math.ceil(left / (rows - r))); left -= here; const off = rows > 1 ? (r % 2 ? 0.25 : -0.25) * slot : 0; for (let i = 0; i < here; i++) { const x = (i - (here - 1) / 2) * slot + off; seats.push({ x: x - 0.34 * sc, y: (r + one) * rise, z: 5.1 - (r + one) * 1.75 - curve(x), row: r }); } }
  return { sc, seats, rows, rise, slot, tall };
}

// ------------------------------------------------------------ the room
interface Look { tile: string; tile2: string; grout: string; chair: string; chair2: string; cloth: string; check: string; curtain: string; curtain2: string; rim: string; steps: [string, string]; pane: string; hill: string }
const LOOKS: Record<string, Look> = {
  '': { tile: '#ffe48f', tile2: '#ffdb74', grout: '#fff6d6', chair: '#2a9d9a', chair2: '#1f827f', cloth: '#fffaf0', check: '229,72,60', curtain: '#e0453c', curtain2: '#fff3e2', rim: '#2a6fc0', steps: ['#8fd0ea', '#f7b04d'], pane: '#aee3f5', hill: '#8fce7c' },
  twins: { tile: '#ffc9d6', tile2: '#ffbccc', grout: '#fff0f3', chair: '#5b57b8', chair2: '#484499', cloth: '#fffaf0', check: '91,87,184', curtain: '#5b57b8', curtain2: '#ffe9ef', rim: '#e5645a', steps: ['#ffe08a', '#9ddcc0'], pane: '#cdeefa', hill: '#8fce7c' },
  croc: { tile: '#bfeade', tile2: '#aee2d4', grout: '#f2fffb', chair: '#e2566b', chair2: '#c2425a', cloth: '#f7ffff', check: '60,160,180', curtain: '#3aa0b4', curtain2: '#eaffff', rim: '#e2566b', steps: ['#ffd98a', '#f59db0'], pane: '#d8f4ff', hill: '#7cc05a' },
  bed: { tile: '#39427f', tile2: '#333b74', grout: '#4b5596', chair: '#c9702f', chair2: '#a85a24', cloth: '#e9e2ff', check: '110,95,190', curtain: '#7b4fae', curtain2: '#f3e3ff', rim: '#ffc861', steps: ['#8c7fd6', '#e8a35e'], pane: '#1a2350', hill: '#28356e' },
};
const TEDDY = new Pen(8, 611).scrub(9, 110, 340, 330, 660, 500, 5).scrub(9, 110, 340, 600, 660, 860, 5).dot(9, 130, 330, 250).dot(9, 130, 670, 250).oval(0, 20, 500, 400, 210, 180).oval(0, 20, 500, 740, 200, 190).oval(0, 18, 320, 240, 70, 70).oval(0, 18, 680, 240, 70, 70).oval(17, 60, 500, 450, 60, 40).dot(0, 60, 500, 430).line(0, 16, 450, 490, 500, 515, 550, 490).eyes([420, 360, 40], [580, 360, 40]).done();

/** flat on the floor: x and z in, a slab with its top at `top` */
const lying = (pts: [number, number][], h: number, top: number, col: string) => { const m = cutShape(pts.flatMap(([x, z]) => [x, -z]), h, col); m.rotation.x = -Math.PI / 2; m.position.y = top - h; return m; };
const trayLine = (gx: number, z0: number, z1: number): [number, number][] => { const p: [number, number][] = [], r = 2.6; const arc = (cx: number, cz: number, a0: number) => { for (let i = 0; i <= 8; i++) { const a = a0 + (i / 8) * (Math.PI / 2); p.push([cx + Math.cos(a) * r, cz + Math.sin(a) * r]); } }; arc(gx - r, z1 - r - 1.4, 0); for (let i = 1; i < 12; i++) { const x = lerp(gx - r, -gx + r, i / 12); p.push([x, z1 - 1.4 * (x / (gx - r)) ** 2]); } arc(-gx + r, z1 - r - 1.4, Math.PI / 2); arc(-gx + r, z0 + r, Math.PI); arc(gx - r, z0 + r, Math.PI * 1.5); return p; };

export interface Kitchen { tray: THREE.Group; judges: Puppet[]; bowl: THREE.Group; curtains: THREE.Mesh[]; dim(k: number): void }
export const CURTAIN = 14.2;

export function kitchen(w: World, p: Plan, edition: string): Kitchen {
  const L = LOOKS[edition] ?? LOOKS['']!, bed = edition === 'bed';
  // tiles, and a frieze of ducks to tell somebody else about
  const wall = poster(66, 36, (g, W, H) => { const s = W / 26; g.fillStyle = L.grout; g.fillRect(0, 0, W, H); for (let j = 0; j * s < H; j++) for (let i = 0; i < 26; i++) { g.fillStyle = (i * 7 + j * 5) % 3 ? L.tile : L.tile2; g.beginPath(); g.roundRect(i * s + 3, j * s + 3, s - 6, s - 6, 7); g.fill(); if ((i * 3 + j * 7) % 11 === 0) { g.strokeStyle = bed ? 'rgba(255,224,138,.65)' : 'rgba(230,120,60,.55)'; g.lineWidth = 4; g.beginPath(); if (bed) { g.arc(i * s + s / 2, j * s + s / 2, s * 0.2, 0.6, 5); } else { g.ellipse(i * s + s / 2, j * s + s * 0.34, s * 0.12, s * 0.17, 0, 0, 7); g.moveTo(i * s + s / 2, j * s + s * 0.5); g.lineTo(i * s + s / 2, j * s + s * 0.82); } g.stroke(); } } }, { px: 26 }); wall.castShadow = false; w.add(wall, 0, -10, -11);
  // a window
  const win = new THREE.Group(); win.add(poster(5.4, 7, (g, W, H) => { g.fillStyle = L.pane; g.fillRect(0, 0, W, H); g.fillStyle = bed ? '#fff3c4' : '#ffd34d'; g.beginPath(); g.arc(W * 0.7, H * 0.24, W * 0.13, 0, 7); g.fill(); if (bed) { g.fillStyle = L.pane; g.beginPath(); g.arc(W * 0.64, H * 0.21, W * 0.12, 0, 7); g.fill(); g.fillStyle = '#ffffff'; for (let i = 0; i < 12; i++) { g.beginPath(); g.arc(((i * 37) % 100) / 100 * W, ((i * 23) % 60) / 100 * H, 4, 0, 7); g.fill(); } } g.fillStyle = L.hill; g.beginPath(); g.moveTo(0, H * 0.72); g.quadraticCurveTo(W * 0.3, H * 0.5, W * 0.6, H * 0.74); g.quadraticCurveTo(W * 0.85, H * 0.6, W, H * 0.7); g.lineTo(W, H); g.lineTo(0, H); g.fill(); }, { px: 60, depth: 0.1 }));
  for (const [x, y, a, b] of [[0, -0.3, 6.2, 0.4], [0, 6.9, 6, 0.4], [-2.8, 0, 0.4, 7], [2.8, 0, 0.4, 7], [0, 0, 0.26, 7]] as const) { const s = slab(a, b, 0.3, '#fffaf0'); s.position.set(x, y, 0.15); win.add(s); } const bar = slab(5.4, 0.24, 0.26, '#fffaf0'); bar.position.set(0, 3.4, 0.15); win.add(bar); w.add(win, 11.2, 6.4, -9.6);
  // a shelf with the judges on it, out of reach. They believe
  const shelf = slab(7, 0.4, 2, '#c98a4c'); w.add(shelf, -11.2, 7.2, -7.4); for (const s of [-1, 1]) { const b = slab(0.3, 1.3, 1.4, '#a86d35', { raw: true }); w.add(b, -11.2 + s * 2.6, 5.9, -7.7); }
  const jar = (x: number, y: number, z: number, r: number, h: number, c: string, word: string) => { const o = new THREE.Group(), m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, h, 24), paint(c, 0.5)); m.position.y = h / 2; m.castShadow = true; const lid = new THREE.Mesh(new THREE.CylinderGeometry(r * 1.08, r * 1.08, 0.24, 24), paint('#fffaf0')); lid.position.y = h + 0.1; const t = poster(r * 1.35, r * 0.7, (g, W, H) => { g.fillStyle = '#fffaf0'; g.fillRect(0, 0, W, H); letter(g, word, W / 2, H * 0.55, W * 0.9, H * 0.72); }, { depth: 0.03 }); t.position.set(0, h * 0.28, r + 0.01); o.add(m, lid, t); w.add(o, x, y, z); };
  jar(-8.6, 7.6, -7.4, 0.62, 1.4, '#e5645a', 'tea'); 
  const judges = [w.extra(REGINALD, '#1d1a26'), w.extra(DOT, '#e5342b')]; judges.forEach((u, i) => { u.scale = 1.5; u.place(-12.9 + i * 2.35, 7.6, -7); u.mood = 'sit'; u.face = 1; });
  w.add(bunting([-15, 15.4, -9], [15, 15.4, -9], 26));
  // the chair behind the baby
  const back = new THREE.Group(), pad: number[] = []; for (let i = 0; i <= 24; i++) { const a = (i / 24) * Math.PI; pad.push(Math.cos(a) * 9.2, 11.5 + Math.sin(a) * 5.4); } pad.push(-9.2, -4, 9.2, -4); const edge = cutShape(pad.map((v, i) => (i % 2 ? v + (v > 0 ? 0.35 : 0) : v * 1.045)), 0.5, L.chair2); edge.position.z = -0.25; back.add(edge, cutShape(pad, 0.5, L.chair));
  const dots = new THREE.InstancedMesh(new THREE.CircleGeometry(0.42, 5), paint('#ffffff'), 40), o = new THREE.Object3D(); let k = 0; for (let y = 0; y < 17; y += 2) for (let x = -8; x <= 8; x += 2.3) { if (k >= 40 || (Math.abs(x) < 6 && y < 15) || (y > 11 && Math.hypot(x / 9.2, (y - 11.5) / 5.4) > 0.86)) continue; o.position.set(x, y, 0.53); o.rotation.z = x + y; o.updateMatrix(); dots.setMatrixAt(k++, o.matrix); } dots.count = k; dots.frustumCulled = false; back.add(dots); w.add(back, 0, 0, -5.4);
  // curtains, for later
  const ch = document.createElement('canvas'); ch.width = ch.height = 64; const cg = ch.getContext('2d')!; cg.fillStyle = L.curtain2; cg.fillRect(0, 0, 64, 64); cg.globalAlpha = 0.62; cg.fillStyle = L.curtain; cg.fillRect(0, 0, 32, 64); cg.fillRect(0, 0, 64, 32); const ct = new THREE.CanvasTexture(ch); ct.wrapS = ct.wrapT = THREE.RepeatWrapping; ct.colorSpace = THREE.SRGBColorSpace; ct.repeat.set(3, 16);
  const cm = new THREE.MeshStandardMaterial({ map: ct, roughness: 0.95 }), curtains: THREE.Mesh[] = []; for (const s of [-1, 1]) for (let i = 0; i < 4; i++) { const c = new THREE.Mesh(new THREE.CylinderGeometry(0.72, 0.98, 24, 14), cm); c.position.set(s * (CURTAIN + 0.7 + i * 1.3), 6, -2.2 - (i % 2) * 0.4); c.castShadow = c.receiveShadow = true; w.set.add(c); curtains.push(c); }
  // the tray, its cloth and the steps
  const tray = new THREE.Group(), line = trayLine(14.2, -3.6, 8), slabby = lying(line, 0.9, -0.06, '#fff3dc'); tray.add(slabby);
  const gc = document.createElement('canvas'); gc.width = gc.height = 64; const gg = gc.getContext('2d')!; gg.fillStyle = L.cloth; gg.fillRect(0, 0, 64, 64); gg.fillStyle = `rgba(${L.check},.4)`; gg.fillRect(0, 0, 32, 64); gg.fillRect(0, 0, 64, 32); const gt = new THREE.CanvasTexture(gc); gt.wrapS = gt.wrapT = THREE.RepeatWrapping; gt.colorSpace = THREE.SRGBColorSpace; gt.repeat.set(0.62, 0.62); gt.anisotropy = 8;
  const sh = new THREE.Shape(); line.forEach(([x, z], i) => (i ? sh.lineTo(x * 0.965, -z * 0.955 + 0.05) : sh.moveTo(x * 0.965, -z * 0.955 + 0.05))); const cloth = new THREE.Mesh(new THREE.ShapeGeometry(sh), new THREE.MeshStandardMaterial({ map: gt, roughness: 0.95 })); cloth.rotation.x = -Math.PI / 2; cloth.position.y = -0.03; cloth.receiveShadow = true; tray.add(cloth);
  const rim = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(line.map(([x, z]) => new THREE.Vector3(x, 0.02, z)), true), 120, 0.24, 8, true), paint(L.rim, 0.5)); rim.castShadow = true; tray.add(rim);
  for (let r = 1; r < Math.max(2, p.rows); r++) { const f: [number, number][] = [], X = 11.6, zf = 5.1 - r * 1.75 + 0.82; for (let i = 0; i <= 20; i++) { const x = lerp(-X, X, i / 20); f.push([x, zf - curve(x)]); } f.push([X, -3], [-X, -3]); const col = L.steps[(r - 1) % 2]!; const s = lying(f, r * p.rise + 0.02, r * p.rise, col); (s.material as THREE.Material[])[1] = corrugated(); tray.add(s); }
  w.add(tray);
  // tableware for giants
  const cup = new THREE.Group(), cb = new THREE.Mesh(new THREE.CylinderGeometry(1.15, 0.95, 2.1, 26), paint('#f2a03d', 0.5)); cb.position.y = 1.05; cb.castShadow = true; const spout = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.5, 0.7, 14), paint('#fffaf0', 0.5)); spout.position.set(0.25, 2.7, 0); const top = new THREE.Mesh(new THREE.CylinderGeometry(1.2, 1.2, 0.34, 26), paint('#fffaf0', 0.5)); top.position.y = 2.2; cup.add(cb, top, spout); w.add(cup, -12.5, 0, 0.2);
  const ted = w.prop(TEDDY, 3.2, 12.6, 0, -0.6, { still: true }); ted.mesh.rotation.z = -0.12;
  // and the bowl, empty by then
  const bowl = new THREE.Group(), pr = [[0, 1.5], [0.7, 1.46], [1.3, 1.15], [1.72, 0.5], [1.85, -0.1], [1.7, -0.14], [1.55, 0.3], [1, 1.1], [0, 1.3]].map(([x, y]) => new THREE.Vector2(x, y)), bo = new THREE.Mesh(new THREE.LatheGeometry(pr, 40), new THREE.MeshStandardMaterial({ color: L.rim, roughness: 0.4, side: THREE.DoubleSide })); bo.castShadow = true; const foot = new THREE.Mesh(new THREE.TorusGeometry(0.7, 0.13, 8, 30), paint('#ffffff', 0.5)); foot.rotation.x = Math.PI / 2; foot.position.y = 1.52; const band = new THREE.Mesh(new THREE.TorusGeometry(1.72, 0.09, 8, 40), paint('#ffc61a', 0.5)); band.rotation.x = Math.PI / 2; band.position.y = 0.35; bowl.add(bo, foot, band); bowl.visible = false; w.add(bowl);
  let hemi: THREE.HemisphereLight | null = null; for (const l of w.scene.children) if (l instanceof THREE.HemisphereLight) hemi = l; const h0 = hemi?.intensity ?? 1, s0 = w.sun.intensity;
  return { tray, judges, bowl, curtains, dim(q) { if (hemi) hemi.intensity = lerp(h0, h0 * 0.3, q); w.sun.intensity = lerp(s0, s0 * 0.42, q); } };
}

// ------------------------------------------------------------ words that hang in the air
const F = '800 200px Shantell, sans-serif';
/** a word on a sprite, one unit high until somebody scales it */
export function word(text: string, colour: string, line = '#fffdf6'): THREE.Sprite { const c = document.createElement('canvas'), g = c.getContext('2d')!; g.font = F; const W = Math.ceil(g.measureText(text).width) + 80; c.width = W; c.height = 270; g.font = F; g.textBaseline = 'middle'; g.lineJoin = 'round'; g.lineWidth = 54; g.strokeStyle = TINT.ink; g.strokeText(text, 40, 140); g.lineWidth = 34; g.strokeStyle = line; g.strokeText(text, 40, 140); g.fillStyle = colour; g.fillText(text, 40, 140); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, depthTest: false, transparent: true })); s.renderOrder = 40; s.userData.a = W / 270; s.visible = false; return s; }
export const size = (s: THREE.Sprite, h: number) => { s.visible = h > 0.02; s.scale.set(h * (s.userData.a as number), h, 1); };

// ------------------------------------------------------------ spoons, food and what becomes of it
export type Dish = 'porridge' | 'spinach' | 'fish' | 'peas';
export const DISHES: Dish[] = ['porridge', 'spinach', 'fish', 'peas'];
export const MESS: Record<Dish, string> = { porridge: '#f3dca6', spinach: '#3f9a3a', fish: '#7fb6dd', peas: '#8ccf3f' };
const tint = (g: THREE.BufferGeometry, hex: string) => { const q = g.index ? g.toNonIndexed() : g, c = new THREE.Color(hex), n = q.attributes.position!.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) c.toArray(a, i * 3); q.setAttribute('color', new THREE.BufferAttribute(a, 3)); return q; };
const ball = (x: number, y: number, z: number, r: number, hex: string, d = 1) => { const g = new THREE.IcosahedronGeometry(r, d); g.translate(x, y, z); return tint(g, hex); };
function foodGeo(k: Dish): THREE.BufferGeometry {
  if (k === 'porridge') return mergeGeometries([ball(0, 0.05, 0, 0.44, '#f3dca6', 2), ball(-0.27, -0.06, 0.05, 0.27, '#ecd193'), ball(0.28, -0.04, 0, 0.27, '#f8e6ba'), ball(0.05, 0.4, 0.05, 0.13, '#d8482f')])!;
  if (k === 'peas') return mergeGeometries([[-0.28, -0.08, 0], [0.28, -0.08, 0.02], [0, -0.1, 0.26], [0, -0.1, -0.2], [-0.15, 0.2, 0.08], [0.17, 0.2, 0.05], [0.02, 0.42, 0.05]].map(([x, y, z], i) => ball(x!, y!, z!, 0.23, i % 2 ? '#8ccf3f' : '#6fb52e')))!;
  if (k === 'spinach') { const l: THREE.BufferGeometry[] = [ball(0, 0, 0, 0.4, '#3a8f36', 0)]; for (let i = 0; i < 7; i++) { const g = new THREE.TetrahedronGeometry(0.34, 0); g.rotateX(i * 1.3); g.rotateY(i * 2.1); g.translate(Math.cos(i * 0.9) * 0.3, Math.sin(i * 2.2) * 0.26, Math.sin(i * 0.9) * 0.26); l.push(tint(g, i % 2 ? '#57b04a' : '#2c7430')); } return mergeGeometries(l)!; }
  // a whole fish, as surprised as everybody else. It hangs head up
  const s = new THREE.Shape(); s.moveTo(0, 0.95); s.bezierCurveTo(0.55, 0.65, 0.5, -0.1, 0.12, -0.45); s.lineTo(0.5, -0.95); s.lineTo(0, -0.78); s.lineTo(-0.5, -0.95); s.lineTo(-0.12, -0.45); s.bezierCurveTo(-0.5, -0.1, -0.55, 0.65, 0, 0.95);
  const cut = (sc: number, d: number, z: number, hex: string) => { const g = new THREE.ExtrudeGeometry(s, { depth: d, bevelEnabled: false, curveSegments: 8 }); g.scale(sc, sc, 1); g.translate(0, 0, z); return tint(g, hex); }, dot = (x: number, y: number, r: number, z: number, hex: string) => { const g = new THREE.CircleGeometry(r, 14); g.translate(x, y, z); return tint(g, hex); };
  const l = [cut(1.13, 0.1, -0.06, TINT.ink), cut(1, 0.14, 0, '#7fb6dd'), dot(0, 0.55, 0.17, 0.16, '#ffffff'), dot(0.03, 0.53, 0.09, 0.17, TINT.ink), dot(0, 0.12, 0.13, 0.15, '#b8dcf2'), dot(0.13, -0.12, 0.1, 0.15, '#b8dcf2'), dot(-0.14, -0.1, 0.1, 0.15, '#b8dcf2')]; return mergeGeometries(l.map(g => { g.deleteAttribute('uv'); g.deleteAttribute('normal'); return g; }))!;
}

export class Cutlery {
  private sticks: THREE.InstancedMesh; private bowls: THREE.InstancedMesh; private bend: THREE.InstancedBufferAttribute; private food = new Map<Dish, THREE.InstancedMesh>(); private rings: THREE.InstancedMesh; private coats: THREE.InstancedMesh;
  private o = new THREE.Object3D(); private c = new THREE.Color(); private ns = 0; private nf = new Map<Dish, number>(); private nr = 0; private nc = 0; private q = new THREE.Quaternion(); private max: number;
  constructor(w: World, n: number) {
    this.max = n * 3 + 6; const bend = this.bend = new THREE.InstancedBufferAttribute(new Float32Array(n), 1); bend.setUsage(THREE.DynamicDrawUsage);
    const wood = (hex: string) => { const m = new THREE.MeshStandardMaterial({ color: hex, roughness: 0.7 }); m.onBeforeCompile = s => { s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float bend;').replace('#include <begin_vertex>', 'vec3 transformed = vec3(position); transformed.x += bend * position.y * position.y; transformed.y -= abs(bend) * position.y * position.y * 0.3;'); }; m.customProgramCacheKey = () => 'baby-spoon'; return m; };
    const stick = new THREE.BoxGeometry(0.1, 0.86, 0.06, 1, 10, 1); stick.translate(0, 0.43, 0); const cup = new THREE.SphereGeometry(1, 16, 12); cup.scale(0.19, 0.2, 0.07); cup.translate(0, 0.94, 0); stick.setAttribute('bend', bend); cup.setAttribute('bend', bend);
    this.sticks = new THREE.InstancedMesh(stick, wood('#ffffff'), n); this.bowls = new THREE.InstancedMesh(cup, wood('#e2a75e'), n);
    for (const k of DISHES) { const m = new THREE.InstancedMesh(foodGeo(k), k === 'fish' ? new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide }) : new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55 }), this.max); this.food.set(k, m); }
    this.rings = new THREE.InstancedMesh(new THREE.TorusGeometry(0.56, 0.085, 7, 22), new THREE.MeshStandardMaterial({ roughness: 0.6 }), this.max);
    // what lands on a bib: a blob with drips, hung up by its top edge
    const s = new THREE.Shape(); s.moveTo(-0.46, -0.02); s.bezierCurveTo(-0.3, 0.12, -0.2, -0.04, -0.06, 0.06); s.bezierCurveTo(0.1, 0.15, 0.2, -0.03, 0.32, 0.06); s.bezierCurveTo(0.5, 0.1, 0.52, -0.1, 0.52, -0.3); s.bezierCurveTo(0.62, -0.5, 0.5, -0.7, 0.5, -0.86); s.bezierCurveTo(0.46, -1.06, 0.36, -1, 0.35, -0.84); s.bezierCurveTo(0.3, -0.7, 0.2, -0.78, 0.18, -0.95); s.bezierCurveTo(0.14, -1.2, 0.02, -1.16, 0.01, -0.95); s.bezierCurveTo(-0.03, -0.72, -0.12, -0.74, -0.16, -0.86); s.bezierCurveTo(-0.2, -1.08, -0.33, -1.1, -0.35, -0.88); s.bezierCurveTo(-0.38, -0.66, -0.5, -0.8, -0.52, -0.6); s.bezierCurveTo(-0.6, -0.4, -0.52, -0.2, -0.46, -0.02);
    this.coats = new THREE.InstancedMesh(new THREE.ExtrudeGeometry(s, { depth: 0.06, bevelEnabled: true, bevelSize: 0.02, bevelThickness: 0.03, bevelSegments: 2, curveSegments: 5 }), new THREE.MeshStandardMaterial({ roughness: 0.42 }), n);
    for (const m of [this.sticks, this.bowls, this.rings, this.coats, ...this.food.values()]) { m.frustumCulled = false; m.castShadow = true; m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); m.count = 0; w.set.add(m); } for (const m of [this.sticks, this.rings, this.coats]) m.setColorAt(0, this.c);
  }
  /** one portion on its own, for the replay: all four dishes, one of them visible */
  solo(): THREE.Group { const g = new THREE.Group(); for (const k of DISHES) { const f = this.food.get(k)!, m = new THREE.Mesh(f.geometry, f.material); m.castShadow = true; m.visible = false; g.add(m); } g.visible = false; return g; }
  begin() { this.ns = this.nr = this.nc = 0; for (const k of DISHES) this.nf.set(k, 0); }
  /** a spoon with its foot at x, y, z. Returns nothing: ask `tip` where the bowl is */
  spoon(x: number, y: number, z: number, lean: number, bend: number, tall: number, colour: string) { const i = this.ns++, o = this.o; o.position.set(x, y, z); o.rotation.set(0, 0, lean); o.scale.setScalar(tall); o.updateMatrix(); this.sticks.setMatrixAt(i, o.matrix); this.bowls.setMatrixAt(i, o.matrix); this.sticks.setColorAt(i, this.c.set(colour)); this.bend.setX(i, bend); }
  bite(k: Dish, x: number, y: number, z: number, s: number, spin: number, colour: string | null, squash = 1) {
    const i = this.nf.get(k)!; if (i >= this.max) return; this.nf.set(k, i + 1); const o = this.o; o.position.set(x, y, z); o.rotation.set(0, k === 'fish' ? 0 : spin * 0.7, spin); o.scale.set(s * (2 - squash), s * squash, s); o.updateMatrix(); this.food.get(k)!.setMatrixAt(i, o.matrix);
    if (colour && this.nr < this.max) { o.rotation.set(1.15, 0, k === 'fish' ? 0 : spin * 0.2); if (k === 'fish') { o.position.y -= 0.32 * s * Math.cos(spin); o.position.x += 0.32 * s * Math.sin(spin); } o.scale.setScalar(s * (k === 'fish' ? 0.72 : 1)); o.updateMatrix(); this.rings.setMatrixAt(this.nr, o.matrix); this.rings.setColorAt(this.nr++, this.c.set(colour)); }
  }
  coat(x: number, y: number, z: number, wide: number, high: number, spin: number, colour: string) { const i = this.nc++, o = this.o; o.position.set(x, y, z); o.rotation.set(0, 0, spin); o.scale.set(wide, high, Math.min(wide, 1.6)); o.updateMatrix(); this.coats.setMatrixAt(i, o.matrix); this.coats.setColorAt(i, this.c.set(colour)); }
  end() {
    const put = (m: THREE.InstancedMesh, n: number) => { m.count = n; m.visible = n > 0; m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true; };
    put(this.sticks, this.ns); put(this.bowls, this.ns); this.bend.needsUpdate = true; put(this.rings, this.nr); put(this.coats, this.nc); for (const k of DISHES) put(this.food.get(k)!, this.nf.get(k)!);
  }
}
/** where the bowl of a spoon is, in the plane of the picture */
export const tip = (lean: number, bend: number, tall: number) => { const x = bend * 0.9 * tall, y = (0.96 - Math.abs(bend) * 0.27) * tall, c = Math.cos(lean), s = Math.sin(lean); return { x: x * c - y * s, y: x * s + y * c }; };

/** A bib with its owner's own colour, and a small spoon for every one that went in. */
export class Bib {
  readonly m: THREE.Mesh; private g: CanvasRenderingContext2D; private t: THREE.CanvasTexture; private stains: string[] = [];
  constructor(private colour: string) { const c = document.createElement('canvas'); c.width = 144; c.height = 128; this.g = c.getContext('2d')!; this.t = new THREE.CanvasTexture(c); this.t.colorSpace = THREE.SRGBColorSpace; this.m = new THREE.Mesh(new THREE.PlaneGeometry(1.12, 1), new THREE.MeshStandardMaterial({ map: this.t, alphaTest: 0.5, roughness: 0.95, side: THREE.DoubleSide })); this.paint(0); }
  stain(c: string) { if (this.stains.length < 7) this.stains.push(c); }
  paint(n: number) {
    const g = this.g, i = TINT.ink; g.clearRect(0, 0, 144, 128); g.beginPath(); g.moveTo(16, 8); g.quadraticCurveTo(72, 40, 128, 8); g.bezierCurveTo(148, 60, 136, 122, 72, 122); g.bezierCurveTo(8, 122, -4, 60, 16, 8); g.closePath(); g.fillStyle = '#fffaf0'; g.fill(); g.lineWidth = 15; g.strokeStyle = this.colour; g.save(); g.clip(); g.stroke();
    this.stains.forEach((c, k) => { g.fillStyle = c; g.globalAlpha = 0.85; g.beginPath(); g.ellipse(26 + ((k * 47) % 94), 40 + ((k * 31) % 72), 9 + (k % 3) * 4, 7 + (k % 2) * 5, k, 0, 7); g.fill(); g.globalAlpha = 1; }); g.restore(); g.lineWidth = 5; g.strokeStyle = i; g.stroke();
    const spoon = (x: number, y: number, s: number) => { g.strokeStyle = i; g.lineCap = 'round'; g.lineWidth = 7 * s; g.beginPath(); g.moveTo(x, y); g.lineTo(x, y + 26 * s); g.stroke(); g.fillStyle = i; g.beginPath(); g.ellipse(x, y - 6 * s, 9 * s, 12 * s, 0, 0, 7); g.fill(); };
    if (n > 0 && n <= 4) for (let k = 0; k < n; k++) spoon(72 + (k - (n - 1) / 2) * 25, 66, 1.15); else if (n > 4) { spoon(38, 66, 1.2); g.fillStyle = i; g.font = '800 62px Shantell, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(String(n), 88, 76); }
    this.t.needsUpdate = true;
  }
}
export { disc };
