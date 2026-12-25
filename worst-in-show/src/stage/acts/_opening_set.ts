import * as THREE from 'three';
import { BUSH, CLOUD, DOT, FLOWER, REGINALD, TREE } from '../../content/cast';
import { Pen } from '../../content/sketch';
import { Rng } from '../../shared/rng';
import type { Game } from '../game';
import { bunting, cutShape, disc, fence, FONT, ground, hill, letter, paint, poster, sign, slab, TINT } from '../world/kit';
import type { Puppet } from '../world/puppet';
import { marquee } from '../world/sets';

/** The outside of tonight's venue: a road that comes in from the left, and a front door at x = 0. */
export interface Street { /** the board with the name of the show, origin in the middle of its lower edge */ board: THREE.Group; /** the ropes it hangs on */ cords: THREE.Object3D[]; reginald: Puppet; dot: Puppet; dust: string[] }
export const DOOR_Z = -7, BOARD_W = 13, BOARD_H = 2.9;

const CACTUS = new Pen(9, 91).scrub(4, 80, 440, 260, 560, 940, 8).line(0, 20, 430, 950, 440, 260, 500, 200, 560, 260, 570, 950).line(4, 70, 440, 640, 290, 610, 290, 440).line(4, 70, 560, 540, 710, 520, 700, 360).done();
const ROCK = new Pen(12, 92).scrub(10, 110, 260, 560, 740, 800, 4).line(0, 20, 190, 850, 230, 600, 390, 470, 560, 520, 700, 480, 820, 650, 850, 850, 190, 850).done();
const EARTH = new Pen(7, 93).scrub(5, 120, 280, 300, 720, 720, 6).scrub(4, 90, 330, 330, 520, 480, 3).scrub(4, 90, 540, 560, 690, 660, 2).oval(0, 20, 500, 510, 300, 300).eyes([420, 470, 46], [580, 470, 46]).done();

const lights = (g: CanvasRenderingContext2D, W: number, H: number, cols: number, rows: number, on: string, off: string, r: Rng) => { const cw = W / (cols + 0.5), ch = H / (rows + 0.5); for (let i = 0; i < cols; i++) for (let j = 0; j < rows; j++) { g.fillStyle = r.next() < 0.62 ? on : off; g.fillRect(cw * (i + 0.45), ch * (j + 0.45), cw * 0.58, ch * 0.58); } };
const arch = (g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, c: string) => { g.fillStyle = c; g.beginPath(); g.moveTo(x - w / 2, y); g.lineTo(x - w / 2, y - h + w / 2); g.arc(x, y - h + w / 2, w / 2, Math.PI, 0); g.lineTo(x + w / 2, y); g.fill(); };
const pane = (g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, c = '#8fd3e8') => { g.fillStyle = '#fffaf0'; g.fillRect(x - w / 2 - 9, y - h / 2 - 9, w + 18, h + 18); g.fillStyle = c; g.fillRect(x - w / 2, y - h / 2, w, h); g.fillStyle = '#fffaf0'; g.fillRect(x - 4, y - h / 2, 8, h); g.fillRect(x - w / 2, y - 4, w, 8); };

export function buildStreet(g: Game, v: { i: number; name: string }): Street {
  const w = g.world, r = new Rng(31 + v.i), z = DOOR_Z, X0 = -52, X1 = 24, mid = (X0 + X1) / 2;
  const at = (o: THREE.Object3D, x: number, y: number, zz: number) => { w.add(o, x, y, zz); return o; };
  const flat = (o: THREE.Object3D) => { o.traverse(q => { q.castShadow = false; }); return o; };
  const floor = (hex: string, road: string, line?: string) => { const f = ground(130, 70, hex); at(f, mid, -0.6, 6); const rd = slab(130, 0.04, 7.4, road, { raw: true }); rd.castShadow = false; at(rd, mid, 0, 0.6); if (line) for (let i = 0; i < 26; i++) { const d = slab(1.5, 0.02, 0.22, line, { raw: true }); d.castShadow = false; at(d, X0 + i * 3.1, 0.045, 0.6); } };
  const along = (n: number, fn: (x: number, k: number) => void, x0 = X0, x1 = -13) => { for (let i = 0; i < n; i++) fn(x0 + ((i + r.range(0.2, 0.8)) / n) * (x1 - x0), i); };
  const clouds = (n: number, y0: number, y1: number) => { for (let i = 0; i < n; i++) { const c = w.prop(CLOUD, r.range(2.6, 4.6), X0 + ((i + r.next()) / n) * (X1 - X0 + 16), r.range(y0, y1), z - 19 + i * 0.3, { still: true }); c.mesh.castShadow = false; } };
  const facade = (W: number, H: number, draw: (c: CanvasRenderingContext2D, W: number, H: number) => void, depth = 1.2) => at(poster(W, H, draw, { px: 56, depth }), 0, 0, z);
  const post = (text: string, bg: string, x = -15.5) => { at(slab(0.24, 5, 0.24, TINT.cardDark, { raw: true }), x, 0, -4.6); const s = sign(text, 6.4, 1.5, { bg }); s.rotation.z = 0.05; at(s, x, 4.1, -4.45); };
  let dust = ['#f3e6cd', '#fff8ea'];

  if (v.i === 0) {
    w.light('day'); floor(TINT.grass, '#d9b27c');
    flat(at(hill(150, 11, '#a9d9b0', 3, 6), mid, -1, z - 22)); flat(at(hill(140, 7.4, '#93cf96', 8, 8), mid, -1, z - 13)); flat(at(hill(130, 4.2, '#82c67c', 5, 9), mid, -1, z - 6));
    clouds(9, 10, 16); along(9, x => { w.prop(TREE, r.range(4.4, 6.6), x, -0.1, z - r.range(-1, 3)).sway = 0.02; }); for (const x of [-10.5, 11, 15.5]) w.prop(TREE, r.range(5, 6.6), x, -0.1, z - 0.6).sway = 0.02;
    at(fence(X0, -8.4, 1.1), 0, 0, -4.2); at(fence(8.4, X1, 1.1), 0, 0, -4.2); along(12, (x, k) => { w.prop(k % 3 ? FLOWER : BUSH, r.range(0.7, 1.2), x, 0, -3.4); });
    facade(14, 6.4, (c, W, H) => { c.fillStyle = '#fff0d0'; c.fillRect(0, 0, W, H); c.fillStyle = '#cf6a4a'; c.fillRect(0, H * 0.88, W, H * 0.12); for (const x of [0.14, 0.3, 0.7, 0.86]) pane(c, W * x, H * 0.5, W * 0.095, H * 0.32); arch(c, W / 2, H, W * 0.19, H * 0.66, '#fffaf0'); arch(c, W / 2, H, W * 0.165, H * 0.62, '#b3262e'); c.fillStyle = GOLD; for (const s of [-1, 1]) { c.beginPath(); c.arc(W / 2 + s * 12, H * 0.72, 7, 0, 7); c.fill(); } });
    at(cutShape([-8.2, 0, 8.2, 0, 5.4, 4.1, -5.8, 3.8], 1.7, '#c8553d'), 0, 6.2, z - 0.7); at(slab(2.3, 2.6, 1.3, '#fff0d0', { raw: true }), 0, 9.6, z - 0.3); at(cutShape([-1.7, 0, 1.7, 0, 0.12, 2.3], 1.4, '#8d3a2b'), 0, 12.1, z - 0.8);
    const clock = poster(1.7, 1.7, (c, W, H) => { c.fillStyle = '#fff0d0'; c.fillRect(0, 0, W, H); c.fillStyle = '#fffdf6'; c.strokeStyle = TINT.ink; c.lineWidth = 12; c.beginPath(); c.arc(W / 2, H / 2, W * 0.42, 0, 7); c.fill(); c.stroke(); c.beginPath(); c.moveTo(W * 0.66, H * 0.36); c.lineTo(W / 2, H / 2); c.lineTo(W * 0.36, H * 0.42); c.stroke(); }, { depth: 0.1 }); at(clock, 0, 10, z + 0.42);
    at(bunting([-7.4, 6.2, z + 1], [-15, 5.2, z + 1.6], 9), 0, 0, 0); at(bunting([7.4, 6.2, z + 1], [15, 5.2, z + 1.6], 9), 0, 0, 0); post('Last chance to turn back', TINT.paper);
  } else if (v.i === 1) {
    w.light('dusk', { sky: '#ffc27d' }); floor('#e3bd62', '#b77d4a'); dust = ['#f0cf86', '#ffe9b8'];
    const sun = disc(6, 0.2, '#ffe9a8', 48); sun.rotation.x = Math.PI / 2; flat(at(sun, 9, 5.5, z - 26));
    flat(at(hill(150, 9, '#e59a5c', 4, 6), mid, -1, z - 22)); flat(at(hill(140, 5.4, '#d9ab4e', 9, 9), mid, -1, z - 12));
    along(11, x => { at(new THREE.Mesh(new THREE.CylinderGeometry(1.05, 1.05, 1.7, 20), paint('#eec25a')), x, 1.05, -4.6 - r.range(0, 2)).rotation.x = Math.PI / 2; }); along(7, (x, k) => { at(marquee(r.range(5, 7), r.range(4, 5.4), k % 2 ? '#2f7f8f' : '#d8392f'), x, 0, z - 2 - (k % 2)); });
    // a big wheel, which is not switched on for safety reasons and turns anyway
    const wheel = new THREE.Group(), R = 5.4; wheel.add(new THREE.Mesh(new THREE.TorusGeometry(R, 0.16, 6, 48), paint(TINT.red)), new THREE.Mesh(new THREE.TorusGeometry(R * 0.4, 0.1, 6, 32), paint(TINT.red)));
    for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2, sp = slab(0.12, R, 0.1, '#fff0d0', { raw: true }); sp.rotation.z = a; wheel.add(sp); const cab = slab(1.3, 0.9, 0.7, ['#2f7f8f', GOLD, '#d8392f', '#fffaf0'][i % 4]!, { raw: true }); cab.position.set(-Math.sin(a) * R, Math.cos(a) * R - 0.5, 0.1); wheel.add(cab); }
    at(wheel, 14.5, 7, z - 5); w.every(dt => { wheel.rotation.z += dt * 0.35; });
    facade(17, 6.2, (c, W, H) => { c.fillStyle = '#b3392f'; c.fillRect(0, 0, W, H); c.strokeStyle = 'rgba(70,10,10,.35)'; c.lineWidth = 5; for (let i = 1; i < 26; i++) { c.beginPath(); c.moveTo((W * i) / 26, 0); c.lineTo((W * i) / 26, H); c.stroke(); } c.fillStyle = '#4a1c1c'; c.fillRect(W * 0.36, H * 0.16, W * 0.28, H); c.strokeStyle = '#fff0d0'; c.lineWidth = 20; c.strokeRect(W * 0.36, H * 0.16, W * 0.28, H); for (const x of [0.17, 0.83]) { c.strokeRect(W * x - W * 0.09, H * 0.38, W * 0.18, H * 0.62); c.beginPath(); c.moveTo(W * x - W * 0.09, H * 0.38); c.lineTo(W * x + W * 0.09, H); c.moveTo(W * x + W * 0.09, H * 0.38); c.lineTo(W * x - W * 0.09, H); c.stroke(); } });
    at(cutShape([-9.3, 0, 9.3, 0, 7.2, 3.1, 0, 5.4, -7.2, 3.1], 1.6, '#7d2a26'), 0, 6, z - 0.7); at(marquee(8, 5.6, '#2f7f8f'), -14, 0, z - 0.6); post('Field full. Try the other field', '#ffe9b8');
    along(14, (x, k) => { if (k % 2) w.prop(BUSH, r.range(0.8, 1.3), x, 0, -3.5); else w.prop(FLOWER, 1.2, x, 0, -3.3); });
  } else if (v.i === 2) {
    w.light('theatre', { sky: '#2a2a62' }); floor('#5b5a78', '#3b3a52', '#ffd34d'); dust = ['#8f8cb0', '#c9c4e0'];
    for (let j = 0; j < 2; j++) for (let i = 0; i < 17; i++) { const W = r.range(4, 6), H = r.range(j ? 9 : 5, j ? 19 : 11), x = X0 + (i + r.next() * 0.6) * 5.1; if (!j && Math.abs(x) < 11.5) continue; const b = poster(W, H, (c, a, h) => { c.fillStyle = j ? '#3a3a7c' : ['#54408f', '#3f5a9c', '#7a3f7d'][i % 3]!; c.fillRect(0, 0, a, h); lights(c, a, h, 4, Math.round(H * 0.8), j ? '#a68fd0' : '#ffd97a', j ? '#34346f' : '#2c2756', r); }, { px: 22, depth: 0.8 }); flat(at(b, x, -0.1, z - (j ? 9 : 2.5))); }
    const moon = disc(1.9, 0.1, '#fff6d6', 40); moon.rotation.x = Math.PI / 2; flat(at(moon, 13, 15, z - 14));
    along(8, x => { at(slab(0.18, 5, 0.18, TINT.ink, { raw: true }), x, 0, -4); at(new THREE.Mesh(new THREE.SphereGeometry(0.42, 14, 10), new THREE.MeshBasicMaterial({ color: '#fff0b8' })), x, 5.2, -4); }, X0, -9);
    facade(19, 7.4, (c, W, H) => { c.fillStyle = '#b8323c'; c.fillRect(0, 0, W, H); c.fillStyle = '#8e1f2e'; c.fillRect(0, H * 0.94, W, H); for (const x of [0.06, 0.2, 0.34, 0.66, 0.8, 0.94]) { c.fillStyle = '#fff0d0'; c.fillRect(W * x - 22, H * 0.06, 44, H * 0.9); c.fillStyle = GOLD; c.fillRect(W * x - 32, H * 0.06, 64, 18); } for (const x of [0.13, 0.27, 0.73, 0.87]) arch(c, W * x, H * 0.78, W * 0.075, H * 0.5, '#ffdf8c'); c.fillStyle = '#ffe9a8'; c.fillRect(W * 0.37, H * 0.3, W * 0.26, H * 0.7); c.fillStyle = '#7a1826'; for (const x of [0.405, 0.47, 0.535, 0.6]) c.fillRect(W * x - 16, H * 0.36, 40, H * 0.64); });
    at(cutShape([-10.2, 0, 10.2, 0, 9.6, 1.3, 5, 1.3, 0, 4.3, -5, 1.3, -9.6, 1.3], 1.6, '#e8c27a'), 0, 7.2, z - 0.7);
    const bulbs = [0, 1].map(() => new THREE.MeshBasicMaterial({ color: '#fff3c4' })), ball = new THREE.SphereGeometry(0.17, 8, 6); for (let i = 0; i < 26; i++) at(new THREE.Mesh(ball, bulbs[i % 2]!), -9.6 + i * 0.77, 7.45, z + 1.05); w.every((_, t) => { const k = Math.floor(t * 4) % 2; bulbs[k]!.color.set('#fffbe2'); bulbs[1 - k]!.color.set('#c98a2b'); });
    for (const s of [-1, 1]) { const geo = new THREE.ConeGeometry(2, 26, 20, 1, true); geo.rotateX(Math.PI); geo.translate(0, 13, 0); const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: '#cfd4ff', transparent: true, opacity: 0.13, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide })); at(m, s * 12.5, 0, z - 6); w.every((_, t) => { m.rotation.z = Math.sin(t * 0.8 + s * 1.3) * 0.35 - s * 0.1; }); }
    post('No stopping. No geese', '#ffd34d');
  } else if (v.i === 3) {
    w.light('day', { sky: '#6fc7ee' }); floor('#79bf8c', '#6d7486', '#fffaf0'); dust = ['#dfe6ee', '#ffffff'];
    flat(at(hill(150, 10, '#8fb8d8', 2, 7), mid, -1, z - 24)); flat(at(hill(140, 5, '#8ccaa0', 6, 9), mid, -1, z - 14)); clouds(12, 8, 17);
    // the biggest arena in the world, with a flag for everybody who was invited and one for somebody who was not
    facade(24, 6.6, (c, W, H) => { c.fillStyle = '#f2ead8'; c.fillRect(0, 0, W, H); for (let i = 0; i < 15; i++) if (i < 6 || i > 8) arch(c, W * ((i + 0.5) / 15), H * 0.98, W * 0.046, H * 0.58, '#2b6a8f'); c.fillStyle = '#d8392f'; c.fillRect(0, 0, W, H * 0.14); c.fillStyle = GOLD; c.fillRect(0, H * 0.14, W, H * 0.04); arch(c, W / 2, H, W * 0.15, H * 0.74, GOLD); arch(c, W / 2, H, W * 0.125, H * 0.68, '#17324e'); });
    at(cutShape([-13, 0, 13, 0, 11, 1.7, 5, 3.1, 0, 3.6, -5, 3.1, -11, 1.7], 1.6, '#2b6a8f'), 0, 6.5, z - 0.7);
    for (let i = 0; i < 9; i++) { const x = (i - 4) * 2.7, y = 8.2 + (4 - Math.abs(i - 4)) * 0.62; at(slab(0.1, 3, 0.1, TINT.ink, { raw: true }), x, y, z - 0.1); const cols = ['#e5342b', '#2563d9', '#23994a', '#ffc61a', '#8a3fd1', '#f56fae'], f = poster(1.7, 1.05, (c, W, H) => { for (let k = 0; k < 3; k++) { c.fillStyle = cols[(i + k * 2) % 6]!; if (i % 2) c.fillRect(0, (H * k) / 3, W, H / 3 + 1); else c.fillRect((W * k) / 3, 0, W / 3 + 1, H); } c.fillStyle = '#fff'; c.beginPath(); c.arc(W / 2, H / 2, H * 0.2, 0, 7); c.fill(); }, { px: 40, depth: 0.05, both: true }); at(f, x + 0.88, y + 1.9, z - 0.05); w.every((_, t) => { f.rotation.y = Math.sin(t * 3 + i) * 0.35; }); }
    at(slab(1.6, 9, 1.4, '#e9e2d4', { raw: true }), -17, 0, z - 3); at(cutShape([-2.4, 0, 2.4, 0, 3, 2, -3, 2], 2, '#2b6a8f'), -17, 9, z - 3.6); at(slab(6.4, 0.4, 2.6, '#d8392f', { raw: true }), -17, 11, z - 2.6);
    along(12, x => { at(new THREE.Mesh(new THREE.SphereGeometry(0.2, 10, 8), new THREE.MeshBasicMaterial({ color: '#fff3a0' })), x, 0.25, -3.5); }); post('Arrivals, allegedly', '#ffffff');
  } else {
    w.light('day', { sky: '#231c4d' }); floor('#b9b4cc', '#a49fbb'); dust = ['#d9d5e8', '#ffffff'];
    const st = new THREE.InstancedMesh(new THREE.CircleGeometry(0.1, 6), new THREE.MeshBasicMaterial({ color: '#fff' }), 170), o = new THREE.Object3D(); for (let i = 0; i < 170; i++) { o.position.set(r.range(-90, 60), r.range(2, 44), z - 34); o.scale.setScalar(r.range(0.6, 2.2)); o.updateMatrix(); st.setMatrixAt(i, o.matrix); } st.frustumCulled = false; at(st, 0, 0, 0);
    const earth = w.prop(EARTH, 6.4, 13, 9.4, z - 24); earth.sway = 0.08; earth.mesh.castShadow = false;
    flat(at(hill(150, 6.6, '#8f8aad', 3, 7), mid, -1, z - 18)); flat(at(hill(140, 3.6, '#a39ebe', 7, 11), mid, -1, z - 8));
    along(9, x => { w.prop(ROCK, r.range(1.4, 3), x, -0.1, -4 - r.range(0, 4)); }); for (let i = 0; i < 9; i++) { const q = r.range(0.8, 2.1), ring = new THREE.Mesh(new THREE.TorusGeometry(q, 0.17, 6, 28), paint('#cfcadf')); ring.rotation.x = -Math.PI / 2; ring.scale.z = 0.6; const x = i < 5 ? -48 + i * 7.5 : -9 + (i - 5) * 6.2; at(ring, x, 0, i % 2 ? 6 : 8); const hole = disc(q, 0.02, '#8a85a6', 28); at(hole, x, 0.03, i % 2 ? 6 : 8); }
    for (const x of [-10.5, 10.5]) w.prop(CACTUS, 3.1, x, 0, z + 2.4);
    // the village hall again, because they liked it, with a lid on
    facade(13, 4.6, (c, W, H) => { c.fillStyle = '#eceaf5'; c.fillRect(0, 0, W, H); c.strokeStyle = '#a9a4c4'; c.lineWidth = 7; for (let i = 1; i < 6; i++) { c.beginPath(); c.moveTo((W * i) / 6, 0); c.lineTo((W * i) / 6, H); c.stroke(); } for (const x of [0.12, 0.27, 0.73, 0.88]) { c.fillStyle = TINT.ink; c.beginPath(); c.arc(W * x, H * 0.45, 56, 0, 7); c.fill(); c.fillStyle = '#ffdf8c'; c.beginPath(); c.arc(W * x, H * 0.45, 43, 0, 7); c.fill(); } arch(c, W / 2, H, W * 0.2, H * 0.86, '#d8392f'); arch(c, W / 2, H, W * 0.16, H * 0.78, '#4d2b6e'); });
    const p: number[] = []; for (let i = 0; i <= 24; i++) { const a = (i / 24) * Math.PI; p.push(Math.cos(a) * 6.8, Math.sin(a) * 5.4); } at(cutShape(p, 1.3, '#c8553d'), 0, 4.5, z - 0.6); at(slab(0.14, 4, 0.14, '#fffaf0', { raw: true }), 0, 9.8, z); const f = poster(2.4, 1.4, (c, W, H) => { c.fillStyle = '#8a3fd1'; c.fillRect(0, 0, W, H); letter(c, 'W', W / 2, H * 0.55, W, H * 0.9, { font: FONT.show, colour: '#fff', weight: 400 }); }, { depth: 0.05, both: true }); at(f, 1.27, 12.2, z);
    post('Mind the edge', '#ffd34d');
  }

  // the board with the name on it waits in the clouds
  const board = new THREE.Group(), night = v.i === 2 || v.i === 4, face = poster(BOARD_W, BOARD_H, (c, W, H) => { c.fillStyle = TINT.red; c.fillRect(0, 0, W, H); c.strokeStyle = GOLD; c.lineWidth = H * 0.07; c.strokeRect(H * 0.07, H * 0.07, W - H * 0.14, H - H * 0.14); letter(c, v.name, W / 2, H * 0.53, W * 0.88, H * 0.66, { font: FONT.show, colour: '#fffaf0', weight: 400 }); }, { depth: 0.3, px: 90 });
  if (night) { const m = (face.material as THREE.Material[])[4] as THREE.MeshStandardMaterial; m.emissive.set('#ffffff'); m.emissiveMap = m.map; m.emissiveIntensity = 0.55; }
  board.add(face); at(board, 0, 26, 2.6);
  const cords = [-1, 1].map(s => { const c = slab(0.09, 30, 0.09, TINT.ink, { raw: true }); c.castShadow = false; c.position.set(s * (BOARD_W / 2 - 0.7), BOARD_H, -0.02); board.add(c); return c; });
  const reginald = w.extra(REGINALD, '#1d1a26', 320), dot = w.extra(DOT, '#ff8a1f', 320); reginald.scale = 1.6; dot.scale = 1.35; reginald.place(-3.1, 0, z + 2.1); dot.place(3.1, 0, z + 2.1); dot.face = -1;
  w.every((_, t) => { const last = g.talk.log[g.talk.log.length - 1], who = g.talk.busy ? last?.who : ''; for (const [u, id] of [[reginald, 'R'], [dot, 'D']] as const) if (who === id && Math.floor(t * 9) !== Math.floor((t - 1 / 60) * 9)) u.punch(0.09); });
  return { board, cords, reginald, dot, dust };
}
const GOLD = '#f5b52e';
