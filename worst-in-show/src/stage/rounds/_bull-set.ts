import * as THREE from 'three';
import { Pen } from '../../content/sketch';
import { BUSH, CLOUD } from '../../content/cast';
import { Rng } from '../../shared/rng';
import type { Game } from '../game';
import type { Bit } from '../world/bits';
import { bunting, cutShape, FONT, hill, letter, paint, poster, sign, slab, TINT } from '../world/kit';
import type { World } from '../world/world';

/** Everything made of card in The Bull Run: the bull, the street, the things in the way, the china shop. */

/** Half a tonne of temper on two very small legs. */
export const BULL = new Pen(6, 71)
  .line(0, 22, 140, 420, 60, 380, 40, 290, 80, 220).line(0, 60, 60, 190, 100, 230)
  .scrub(9, 130, 170, 360, 600, 660, 7).oval(0, 26, 385, 520, 290, 215)
  .line(0, 104, 650, 330, 540, 285, 500, 190, 540, 90).line(13, 66, 650, 330, 542, 283, 504, 190, 540, 94)
  .line(0, 104, 860, 330, 965, 285, 1000, 190, 965, 90).line(13, 66, 860, 330, 963, 283, 996, 190, 965, 94)
  .scrub(9, 120, 640, 340, 870, 600, 6).oval(0, 24, 755, 460, 172, 185)
  .dot(1, 140, 684, 470).dot(1, 140, 828, 470)
  .scrub(8, 90, 650, 610, 870, 700, 3).oval(0, 24, 762, 655, 190, 120)
  .oval(0, 50, 694, 625, 24, 26).oval(0, 50, 830, 625, 24, 26)
  .line(11, 58, 660, 738, 866, 738).line(0, 12, 640, 708, 880, 708).line(0, 12, 645, 768, 875, 768).line(0, 11, 690, 710, 690, 766).line(0, 11, 730, 710, 730, 766).line(0, 11, 770, 710, 770, 766).line(0, 11, 810, 710, 810, 766).line(0, 11, 845, 710, 845, 766)
  .line(0, 62, 590, 335, 742, 428).line(0, 62, 922, 335, 772, 428)
  .eyes([690, 480, 50], [822, 480, 50]).done();

/** The other one. Half the size, twice the speed, no idea what is going on. */
export const CALF = new Pen(6, 77)
  .line(0, 22, 150, 420, 70, 340, 90, 250).dot(0, 60, 90, 240)
  .scrub(3, 150, 180, 400, 560, 640, 6).dot(0, 110, 290, 420).dot(0, 90, 440, 590).oval(0, 26, 375, 520, 250, 185)
  .line(0, 80, 600, 300, 570, 220).line(13, 48, 600, 300, 572, 226).line(0, 80, 830, 300, 860, 220).line(13, 48, 830, 300, 858, 226)
  .line(0, 90, 560, 370, 470, 330).line(3, 58, 555, 368, 480, 335)
  .scrub(3, 130, 610, 340, 830, 610, 6).oval(0, 26, 720, 460, 165, 185)
  .scrub(8, 80, 640, 600, 810, 660, 2).oval(0, 24, 725, 620, 135, 85).oval(0, 34, 680, 605, 14, 14).oval(0, 34, 770, 605, 14, 14)
  .line(0, 90, 740, 700, 760, 790).line(8, 58, 740, 690, 760, 786)
  .eyes([655, 440, 66], [790, 440, 66]).done();
const GNOME = new Pen(6, 78).scrub(1, 100, 430, 130, 590, 380, 5).line(0, 24, 330, 420, 520, 70, 690, 410, 330, 420).scrub(4, 110, 370, 700, 650, 860, 4).line(0, 24, 350, 640, 310, 900, 710, 900, 670, 640).scrub(12, 70, 430, 440, 600, 530, 3).line(12, 120, 400, 600, 510, 760, 620, 600).line(0, 20, 340, 560, 420, 720, 510, 810, 610, 710, 680, 560).dot(1, 90, 512, 555).dot(0, 40, 445, 480).dot(0, 40, 580, 480).done();

export const CHICKEN = new Pen(7, 72).scrub(11, 110, 330, 420, 640, 660, 5).oval(0, 22, 480, 560, 220, 175).line(1, 44, 640, 270, 670, 200, 705, 260, 750, 205, 770, 280).scrub(11, 80, 650, 330, 760, 430, 3).oval(0, 20, 700, 380, 100, 105).line(2, 40, 800, 380, 890, 405, 800, 425).line(0, 20, 400, 540, 480, 640, 570, 540).line(0, 22, 270, 500, 150, 400, 260, 420, 180, 310, 330, 420).line(2, 24, 430, 730, 430, 880, 360, 900).line(2, 24, 540, 730, 540, 880, 610, 900).dot(0, 40, 690, 360).dot(0, 40, 745, 360).done();
const PANTS = new Pen(6, 73).scrub(11, 110, 250, 260, 750, 420, 4).scrub(11, 100, 230, 420, 440, 760, 5).scrub(11, 100, 560, 420, 770, 760, 5).line(0, 24, 210, 200, 790, 200, 830, 800, 560, 810, 500, 500, 440, 810, 170, 800, 210, 200).dot(1, 80, 330, 330).dot(1, 80, 500, 370).dot(1, 80, 670, 330).dot(1, 80, 300, 540).dot(1, 80, 700, 540).dot(1, 80, 330, 700).dot(1, 80, 670, 700).done();
const VEST = new Pen(6, 74).scrub(5, 110, 330, 380, 670, 780, 6).line(0, 24, 300, 180, 370, 180, 420, 330, 580, 330, 630, 180, 700, 180, 740, 400, 720, 840, 280, 840, 260, 400, 300, 180).done();
const SOCK = new Pen(6, 75).scrub(1, 90, 380, 220, 540, 620, 6).scrub(3, 90, 420, 660, 760, 760, 3).line(0, 24, 330, 160, 600, 160, 600, 560, 800, 640, 800, 820, 420, 830, 330, 660, 330, 160).done();

// ------------------------------------------------------------------ the street
const SHOPS: [string, string, string, string, number][] = [
  ['Hats & Cheese', '#f2b8a0', '#c9503c', 'under one roof', 7.2], ['Bull Insurance', '#a9d3dc', '#37708c', 'closed. sorry.', 6.2], ['Bakery', '#ffe2a8', '#b5682c', 'mind the buns', 6.6], ['Town Hall', '#efe6d4', '#7d4a63', 'it is not our bull', 7.8],
  ['Sofas', '#c8dba4', '#5b7f3b', 'now with free delivery', 6.4], ['Barber', '#f7c6cf', '#b6405b', 'very quick today', 5.8], ['The Red Rag', '#f4cf8f', '#a5322b', 'pub. in hindsight, a mistake', 7], ['Plasters', '#cfc4e6', '#5c4a92', 'sold out', 6],
];
function house(i: number): THREE.Group {
  const [name, wall, dark, sub, w] = SHOPS[i]!, h = 5.6 + ((i * 5) % 4) * 0.5, g = new THREE.Group();
  const f = poster(w - 0.12, h, (c, W, H) => {
    const u = W / (w - 0.12); c.fillStyle = wall; c.fillRect(0, 0, W, H); c.fillStyle = 'rgba(255,255,255,.18)'; for (let k = 0; k < 26; k++) c.fillRect(((k * 97) % 100) / 100 * W, ((k * 53) % 100) / 100 * H, u * 0.5, u * 0.14);
    c.lineJoin = 'round'; c.strokeStyle = TINT.ink; c.lineWidth = u * 0.07;
    // upstairs: windows with shutters and window boxes
    for (const x of [0.25, 0.75]) { const cx = W * x, y = H * 0.12, ww = u * 1.15, hh = u * 1.35; c.fillStyle = '#34445c'; c.fillRect(cx - ww / 2, y, ww, hh); c.fillStyle = '#ffeeb0'; c.fillRect(cx - ww / 2, y + hh * 0.45, ww, hh * 0.55); c.strokeRect(cx - ww / 2, y, ww, hh); c.beginPath(); c.moveTo(cx, y); c.lineTo(cx, y + hh); c.stroke(); c.fillStyle = dark; for (const s of [-1, 1]) { c.fillRect(cx + s * ww * 0.78 - ww * 0.24, y - u * 0.05, ww * 0.48, hh + u * 0.1); c.strokeRect(cx + s * ww * 0.78 - ww * 0.24, y - u * 0.05, ww * 0.48, hh + u * 0.1); } c.fillStyle = '#8b5a34'; c.fillRect(cx - ww * 0.6, y + hh, ww * 1.2, u * 0.26); c.strokeRect(cx - ww * 0.6, y + hh, ww * 1.2, u * 0.26); for (let k = 0; k < 6; k++) { c.fillStyle = ['#e8372c', '#ffc91f', '#f062a6'][(k + i) % 3]!; c.beginPath(); c.arc(cx - ww * 0.5 + k * ww * 0.2, y + hh - u * 0.05, u * 0.15, 0, 7); c.fill(); } }
    // downstairs: a door and a shop window
    c.fillStyle = dark; c.fillRect(W * 0.1, H - u * 2.2, u * 1.25, u * 2.2); c.strokeRect(W * 0.1, H - u * 2.2, u * 1.25, u * 2.2); c.fillStyle = TINT.gold; c.beginPath(); c.arc(W * 0.1 + u, H - u * 1.05, u * 0.1, 0, 7); c.fill();
    c.fillStyle = '#e9f7f8'; c.fillRect(W * 0.1 + u * 1.65, H - u * 1.95, W * 0.8 - u * 1.65, u * 1.45); c.strokeRect(W * 0.1 + u * 1.65, H - u * 1.95, W * 0.8 - u * 1.65, u * 1.45);
  }, { px: 56, depth: 1.6 }); g.add(f);
  const s = sign(name, w * 0.86, 1.02, { bg: dark, colour: '#fffaf0', font: FONT.show, sub }); s.position.set(0, h * 0.415, 0.95); g.add(s);
  // striped awning
  const n = 7, step = (w * 0.86) / n; for (const odd of [0, 1]) { const a = slab(step, 0.06, 0.95, odd ? TINT.paper : dark, { raw: true }), row = new THREE.InstancedMesh(a.geometry, a.material, odd ? 3 : 4), o = new THREE.Object3D(); for (let k = odd, i = 0; k < n; k += 2) { o.position.set((k - (n - 1) / 2) * step, h * 0.4, 1.2); o.rotation.x = 0.42; o.updateMatrix(); row.setMatrixAt(i++, o.matrix); } row.receiveShadow = true; row.frustumCulled = false; g.add(row); }
  const o = i % 3, roof = o === 0 ? [-w * 0.55, 0, 0, 2.1, w * 0.55, 0] : o === 1 ? [-w * 0.52, 0, -w * 0.52, 0.6, -w * 0.3, 0.6, -w * 0.3, 1.2, -w * 0.12, 1.2, -w * 0.12, 1.8, w * 0.12, 1.8, w * 0.12, 1.2, w * 0.3, 1.2, w * 0.3, 0.6, w * 0.52, 0.6, w * 0.52, 0] : [-w * 0.55, 0, -w * 0.42, 1.4, w * 0.42, 1.4, w * 0.55, 0];
  const r = cutShape(roof, 1.7, o === 1 ? wall : ['#b4563a', '#8f4b57', '#96603c'][i % 3]!); r.position.set(0, h, -0.75); g.add(r);
  const ch = slab(0.7, 1.5, 0.6, '#a8614a', { raw: true }); ch.position.set(w * 0.24, h + 0.8, -0.5); g.add(ch);
  flat(g); return g;
}
/** Things at the back throw no shadow that anybody could see, and leaving it out halves what they cost. */
const flat = (o: THREE.Object3D) => o.traverse(q => { q.castShadow = false; });
const PERIOD = SHOPS.reduce((s, q) => s + q[4], 0);

/** Put `o`, whose home is `home`, at the copy of itself nearest to `x` in a street that repeats for ever. */
const near = (home: number, x: number, period: number) => home + Math.round((x - home) / period) * period;

/** An endless village street. Where everything stands depends only on where the camera is, so replays line up. */
export function street(w: World, depth: number, night = false, /** how much lower the clouds hang, for a tilted picture */ low = 0) {
  const back = -depth / 2, r = new Rng(5), movers: { o: THREE.Object3D; home: number; period: number }[] = [];
  const c = document.createElement('canvas'); c.width = c.height = 512; const q = c.getContext('2d')!; q.fillStyle = '#d9b483'; q.fillRect(0, 0, 512, 512);
  for (let j = 0; j < 8; j++) for (let i = 0; i < 8; i++) { const x = ((i + (j % 2) * 0.5) * 64) % 512, y = j * 64; q.fillStyle = ['#ecd0a0', '#e6c693', '#f0d8ad', '#e2bf8b'][(i * 3 + j * 5 + ((i * j) % 3)) % 4]!; for (const ox of [0, -512]) { q.beginPath(); q.roundRect(x + ox + 5, y + 5, 54, 54, 17); q.fill(); } }
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; const TILE = 6, L = 96, D = depth + 3.4; t.repeat.set(L / TILE, D / TILE);
  const road = new THREE.Mesh(new THREE.PlaneGeometry(L, D), new THREE.MeshStandardMaterial({ map: t, roughness: 1 })); road.rotation.x = -Math.PI / 2; road.receiveShadow = true; w.add(road, 0, 0, 0.2); movers.push({ o: road, home: 0, period: TILE });
  const kerb = (z: number, d: number, hex: string, y: number) => { const s = slab(L, y, d, hex, { raw: true }); w.add(s, 0, 0, z); s.castShadow = false; movers.push({ o: s, home: 0, period: 6 }); };
  kerb(back - 2.6, 2.4, '#efe2c8', 0.22); kerb(depth / 2 + 3.4, 3, '#efe2c8', 0.22); kerb(depth / 2 + 9.6, 9.6, '#8cc277', 0.16); kerb(back - 28, 48, '#9ccb85', 0.1);
  let x = 0; SHOPS.forEach((s, i) => { const h = house(i); w.add(h, 0, 0.2, back - 4.6); movers.push({ o: h, home: x + s[4] / 2, period: PERIOD }); x += s[4]; });
  for (let i = 0; i < 4; i++) { const b = bunting([-6.5, 5.6, 0], [6.5, 5.6, 0], 15); flat(b); w.add(b, 0, 0, back - 2.6); movers.push({ o: b, home: i * 13.25, period: PERIOD }); for (const s of [0]) { const p = slab(0.14, 5.7, 0.14, TINT.paper, { raw: true }); w.add(p, 0, 0.1, back - 2.6); movers.push({ o: p, home: i * 13.25 + 6.6 + s, period: PERIOD }); } }
  // flower tubs along the near kerb rush past and make it feel fast
  for (let i = 0; i < 6; i++) { const g = new THREE.Group(), tub = slab(1.3, 0.5, 0.6, i % 2 ? '#c9503c' : '#37708c', { raw: true }); g.add(tub); const fl = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.2, 0), new THREE.MeshStandardMaterial({ roughness: 1 }), 6), at = new THREE.Matrix4(); for (let k = 0; k < 6; k++) { fl.setMatrixAt(k, at.makeTranslation(-0.5 + k * 0.2, 0.55 + (k % 2) * 0.14, (k % 3) * 0.12)); fl.setColorAt(k, new THREE.Color(k % 3 === 0 ? '#5fa04e' : ['#f062a6', '#ffc91f', '#fffaf0', '#e8372c'][(k + i) % 4]!)); } fl.frustumCulled = false; g.add(fl); flat(g); w.add(g, 0, 0.2, depth / 2 + 3.6); movers.push({ o: g, home: i * 9 + r.range(-1.5, 1.5), period: 54 }); }
  // far away things barely move
  const far = new THREE.Group(); w.set.add(far); const put = (o: THREE.Object3D, X: number, Y: number, Z: number) => { o.position.set(X, Y, Z); flat(o); far.add(o); };
  put(hill(230, 13, '#a9d9b0', 3, 7), 20, 0, -46); put(hill(230, 10, '#8fcb93', 8, 9), 0, 0, -36);
  const tower = new THREE.Group(); const tb = slab(3.4, 9.5, 2, '#e8d9bd'); tower.add(tb); const cap = cutShape([-2.2, 0, 0, 3.4, 2.2, 0], 1.8, '#8f4b57'); cap.position.set(0, 9.5, -0.9); tower.add(cap); put(tower, 12, 0, -26);
  for (let i = 0; i < 6; i++) { const cl = w.prop(CLOUD, r.range(3, 5), 0, 0, 0, { still: true }); put(cl.mesh, -70 + i * 27 + r.range(-4, 4), r.range(13, 17) - low, -44 + i * 0.3); }
  if (night) {
    const moon = new THREE.Mesh(new THREE.SphereGeometry(3.4, 24, 16), new THREE.MeshBasicMaterial({ color: '#fff3c9' })); put(moon, 15, 17.5, -45);
    const st = new THREE.InstancedMesh(new THREE.SphereGeometry(0.16, 6, 5), new THREE.MeshBasicMaterial({ color: '#dfe6ff' }), 60), m = new THREE.Matrix4(); for (let i = 0; i < 60; i++) st.setMatrixAt(i, m.makeTranslation(r.range(-45, 45), r.range(13, 26), -48)); st.frustumCulled = false; put(st, 0, 0, 0);
  }
  for (let i = 0; i < 5; i++) { const b = w.prop(BUSH, 1.5, 0, 0.1, back - 3.1, { still: true, res: 128 }); movers.push({ o: b.mesh, home: i * 10.6 + 3, period: 53 }); }
  w.every(() => { const X = w.shot.x; far.position.x = X * 0.93; for (const m of movers) m.o.position.x = near(m.home, X, m.period); });
}

// ------------------------------------------------------------------ things in the way
export type Kind = 'hedge' | 'washing' | 'stall' | 'bath' | 'gnome' | 'cheese' | 'piano' | 'roller' | 'sofa' | 'glass' | 'tub' | 'calf' | 'barrel' | 'chicken' | 'cake';
export interface Thing { o: THREE.Group; kind: Kind; h: number; w: number; bit: Bit; cols: string[]; /** "tripped over ..." */ word: string; /** the round ones, for turning */ roll: THREE.Object3D[] }
const WORD: Record<Kind, string> = { hedge: 'a hedge', washing: 'the washing', stall: 'a fruit stall', bath: 'a bath', gnome: 'a garden gnome', cheese: 'a cheese', piano: 'a piano', roller: 'a barrel', sofa: 'the judges', glass: 'a window', tub: 'the judges', calf: 'a calf', barrel: 'a barrel', chicken: 'a chicken', cake: 'a wedding cake' };
/** Every obstacle is a long row across the whole street with a clear outline seen from the side. */
export function thing(w: World, kind: Kind, depth: number, r: Rng): Thing {
  const g = new THREE.Group(), D = depth + 1.3, z0 = -D / 2; let h = 1.1, wide = 0.5, bit: Bit = 'paper', cols: string[] = []; const roll: THREE.Object3D[] = [];
  const ext = (pts: number[], hex: string, d = D, z = z0) => { const m = cutShape(pts, d, hex); m.material = [paint(hex), paint(hex)]; m.position.z = z; g.add(m); return m; };
  const many = (geo: THREE.BufferGeometry, hex: string, ps: [number, number, number, number][]) => { const m = new THREE.InstancedMesh(geo, paint(hex), ps.length), o = new THREE.Object3D(); ps.forEach(([x, y, z, s], i) => { o.position.set(x, y, z); o.rotation.set(i * 1.3, i * 2.1, i * 0.7); o.scale.setScalar(s); o.updateMatrix(); m.setMatrixAt(i, o.matrix); }); m.castShadow = m.receiveShadow = true; m.frustumCulled = false; g.add(m); };
  if (kind === 'hedge') {
    h = 1.15; bit = 'leaf'; cols = ['#4f9a4a', '#6fb85c', '#2f7a3c'];
    ext([-0.46, 0, -0.52, 0.5, -0.4, 0.95, 0, 1.05, 0.4, 0.95, 0.52, 0.5, 0.46, 0], '#3f8a42');
    const A: [number, number, number, number][] = [], B: [number, number, number, number][] = [], F: [number, number, number, number][] = [];
    for (let i = 0, n = Math.round(D * 5); i < n; i++) { const a = r.range(0, Math.PI), z = z0 + (D * (i + 0.5)) / n; (i % 2 ? A : B).push([Math.cos(a) * 0.46, 0.55 + Math.sin(a) * 0.5, z, r.range(0.2, 0.32)]); if (i % 4 === 0) F.push([Math.cos(a) * 0.62, 0.62 + Math.sin(a) * 0.62, z, 0.1]); }
    for (let i = 0; i < 7; i++) A.push([-0.42 + (i % 4) * 0.28, 0.2 + Math.floor(i / 4) * 0.5, z0 + D, 0.26]);
    many(new THREE.IcosahedronGeometry(1, 0), '#5fae52', A); many(new THREE.IcosahedronGeometry(1, 0), '#7cc665', B); many(new THREE.IcosahedronGeometry(1, 0), '#fff3a8', F);
  } else if (kind === 'stall') {
    h = 1.25; wide = 0.62; bit = 'dot'; cols = ['#ff8a1f', '#e8372c', '#ffc91f', '#5fae52'];
    ext([-0.62, 0.78, -0.62, 0.9, 0.62, 0.9, 0.62, 0.78], '#b5763f'); for (const z of [z0 + 0.1, z0 + D - 0.2]) for (const x of [-0.52, 0.4]) { const l = slab(0.12, 0.8, 0.12, '#8b5a34', { raw: true }); l.position.set(x, 0, z); g.add(l); }
    const cloth = sign('FRUIT', 1.24, 0.72, { bg: '#d8392f', colour: '#fffaf0' }); cloth.position.set(0, 0.14, z0 + D); g.add(cloth);
    const O: [number, number, number, number][] = [], M: [number, number, number, number][] = [], Y: [number, number, number, number][] = [];
    for (let i = 0, n = Math.round(D * 1.9); i < n; i++) { const z = z0 + 0.25 + ((D - 0.4) * i) / n, to = i % 3 === 0 ? O : i % 3 === 1 ? M : Y; for (const x of [-0.36, 0, 0.36]) to.push([x, 1.04, z, 0.2]); to.push([-0.18, 1.32, z, 0.19], [0.18, 1.32, z, 0.19]); }
    const s = new THREE.SphereGeometry(1, 10, 8); many(s, '#ff8a1f', O); many(s.clone(), '#5fae52', M); many(s.clone(), '#e8372c', Y);
  } else if (kind === 'gnome') {
    h = 1.15; wide = 0.4; cols = ['#e8372c', '#1fa7c9', '#fffaf0'];
    const n = Math.max(2, Math.round(D / 1.1)); for (let i = 0; i < n; i++) { const c = twin(gnomes!); c.position.set((i % 2) * 0.3 - 0.15, 0, z0 + (D * (i + 0.5)) / n); c.scale.x = i % 2 ? -1 : 1; g.add(c); }
  } else if (kind === 'cheese') {
    h = 1.2; wide = 0.6; bit = 'dot'; cols = ['#ffc91f', '#ffe08a', '#e8372c'];
    // whole cheeses on their edge, each with one slice missing so that you can see them turn
    const n = Math.max(2, Math.round(D / 1.5)), pie = new THREE.CylinderGeometry(0.66, 0.66, 0.8, 22, 1, false, 0, 5.5), rind = new THREE.CylinderGeometry(0.69, 0.69, 0.6, 22, 1, true, 0, 5.5), side = [0, 5.5];
    for (let i = 0; i < n; i++) { const c = new THREE.Group(), y = new THREE.Mesh(pie, paint('#ffd447')), q = new THREE.Mesh(rind, paint('#d8392f')); y.castShadow = true; y.rotation.x = q.rotation.x = Math.PI / 2; c.add(y, q); for (const a of side) { const s = slab(0.66, 0.04, 0.8, '#ffe9a0', { raw: true }); const h2 = new THREE.Group(); s.position.set(0.33, -0.02, 0); h2.add(s); h2.rotation.z = a - Math.PI / 2; c.add(h2); } for (const [x, yy, R] of [[-0.3, 0.1, 0.12], [0.1, -0.32, 0.09], [-0.08, 0.36, 0.08]] as const) { const o = new THREE.Mesh(HOLE, paint('#e5a92a')); o.scale.setScalar(R); o.position.set(x, yy, 0.405); c.add(o); } c.position.set((i % 2) * 0.16 - 0.08, 0.68, z0 + (D * (i + 0.5)) / n); c.rotation.z = i * 1.9; roll.push(c); g.add(c); }
  } else if (kind === 'piano') {
    // one very long piano, because the whole street wanted to play
    h = 1.3; wide = 0.66; cols = ['#23202e', '#ffffff', '#c98f55'];
    ext([-0.1, 0.16, -0.1, 1.42, 0.55, 1.42, 0.55, 0.16], '#8d2f3c'); ext([-0.18, 1.4, -0.18, 1.52, 0.62, 1.52, 0.62, 1.4], '#5e1d2b', D + 0.16, z0 - 0.08); ext([-0.72, 0.66, -0.72, 0.8, -0.1, 0.8, -0.1, 0.66], '#5e1d2b');
    const n = Math.round(D / 0.26), W: THREE.Matrix4[] = [], B: THREE.Matrix4[] = []; for (let i = 0; i < n; i++) { const z = z0 + (D * (i + 0.5)) / n; W.push(new THREE.Matrix4().makeTranslation(-0.44, 0.83, z)); if (i % 7 !== 2 && i % 7 !== 6) B.push(new THREE.Matrix4().makeTranslation(-0.32, 0.9, z + D / n / 2)); }
    for (const [ms, geo, hex] of [[W, new THREE.BoxGeometry(0.5, 0.07, (D / n) * 0.86), '#fffdf6'], [B, new THREE.BoxGeometry(0.28, 0.08, (D / n) * 0.5), '#23202e']] as const) { const m = new THREE.InstancedMesh(geo, paint(hex), ms.length); ms.forEach((q, i) => m.setMatrixAt(i, q)); m.frustumCulled = false; g.add(m); }
    for (const z of [z0 + 0.2, z0 + D - 0.3]) for (const x of [-0.62, 0.4]) { const l = slab(0.13, x < 0 ? 0.68 : 0.18, 0.13, TINT.gold, { raw: true }); l.position.set(x, 0, z); g.add(l); }
    const front = poster(0.62, 0.7, (c, W2, H2) => { c.fillStyle = '#fffdf6'; c.fillRect(0, 0, W2, H2); c.strokeStyle = TINT.ink; c.lineWidth = 3; for (let i = 0; i < 5; i++) { c.beginPath(); c.moveTo(4, H2 * (0.3 + i * 0.1)); c.lineTo(W2 - 4, H2 * (0.3 + i * 0.1)); c.stroke(); } c.fillStyle = TINT.ink; for (let i = 0; i < 4; i++) { c.beginPath(); c.arc(W2 * (0.2 + i * 0.2), H2 * (0.45 + (i % 3) * 0.1), 5, 0, 7); c.fill(); } }, { px: 70, depth: 0.03 }); front.position.set(0.22, 0.45, z0 + D + 0.03); g.add(front);
  } else if (kind === 'roller') {
    h = 1.15; wide = 0.56; cols = ['#a5682f', '#c58a4b', '#6d4320'];
    const n = Math.max(2, Math.round(D / 1.45)); for (let i = 0; i < n; i++) { const c = new THREE.Group(), b = barrel(); b.rotation.x = Math.PI / 2; b.position.z = -0.58; c.add(b); const lid = slab(0.62, 0.12, 0.03, '#6d4320', { raw: true }); lid.position.set(0, -0.06, 0.59); c.add(lid); c.position.set((i % 2) * 0.2 - 0.1, 0.56, z0 + (D * (i + 0.5)) / n); c.rotation.z = i * 0.9; roll.push(c); g.add(c); }
  } else if (kind === 'glass') {
    h = 1.25; wide = 0.24; cols = ['#ffffff', '#cfeefa', '#a9e2f2'];
    const pane = new THREE.Mesh(new THREE.BoxGeometry(0.08, 1.25, D), new THREE.MeshStandardMaterial({ color: '#bfeaf7', transparent: true, opacity: 0.5, roughness: 0.15 })); pane.position.set(0, 0.82, 0); pane.rotation.z = -0.22; g.add(pane);
    for (const y of [0.18, 1.42]) { const f = slab(0.14, 0.1, D, '#fffaf0', { raw: true }); f.position.set((y - 0.8) * 0.22, y, 0); g.add(f); } for (const z of [z0, 0, z0 + D]) { const f = slab(0.14, 1.28, 0.1, '#fffaf0', { raw: true }); f.position.set(-0.14, 0.18, z); f.rotation.z = -0.22; g.add(f); }
  } else if (kind === 'washing') {
    h = 1.2; wide = 0.4; bit = 'petal'; cols = ['#ffffff', '#1fa7c9', '#e8372c'];
    for (const z of [z0, z0 + D]) { const p = slab(0.13, 1.7, 0.13, '#8b5a34', { raw: true }); p.position.z = z; g.add(p); const c = slab(0.9, 0.1, 0.1, '#8b5a34', { raw: true }); c.position.set(0, 1.55, z); g.add(c); }
    const l = slab(0.05, 0.05, D, TINT.ink, { raw: true }); l.position.set(0, 1.42, 0); g.add(l);
    const n = Math.max(2, Math.round(D / 1.5)); for (let i = 0; i < n; i++) { const p = washing(w, i % 3); p.position.set(0.02, 0.14, z0 + D - 0.35 - (i * (D - 0.6)) / n); p.rotation.y = 0.3; g.add(p); }
  } else if (kind === 'calf') {
    // whoever drives this has the village bunting round their neck
    h = 1.05; wide = 0.5; bit = 'petal'; cols = ['#ffc91f', '#e8372c', '#1fa7c9'];
    const l = slab(0.07, 0.07, D, TINT.ink, { raw: true }); l.position.set(0, 1.0, 0); g.add(l); const n = Math.round(D / 0.42), flag = new THREE.ConeGeometry(0.24, 0.62, 3), sets: THREE.Matrix4[][] = [[], [], []]; for (let i = 0; i < n; i++) sets[i % 3]!.push(new THREE.Matrix4().compose(new THREE.Vector3(0, 0.7, z0 + (D * (i + 0.5)) / n), new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.PI, 0.5, 0)), new THREE.Vector3(1, 1, 1))); sets.forEach((ms, k) => { const m = new THREE.InstancedMesh(flag, paint(['#ffc91f', '#e8372c', '#1fa7c9'][k]!), ms.length); ms.forEach((q, i) => m.setMatrixAt(i, q)); m.frustumCulled = false; m.castShadow = true; g.add(m); });
  } else if (kind === 'bath' || kind === 'tub') {
    h = 1.2; wide = 0.66; bit = 'dot'; cols = ['#ffffff', '#dff4fb', '#a9e2f2'];
    ext([-0.5, 0.2, -0.66, 0.7, -0.76, 0.98, -0.6, 1, 0.6, 1, 0.76, 0.98, 0.66, 0.7, 0.5, 0.2], '#fbfbf8'); for (const z of [z0 + 0.2, z0 + D - 0.35]) for (const x of [-0.34, 0.2]) { const l = slab(0.16, 0.22, 0.16, TINT.gold, { raw: true }); l.position.set(x, 0, z); g.add(l); }
    const B: [number, number, number, number][] = []; for (let i = 0, n = Math.round(D * 4); i < n; i++) B.push([r.range(-0.48, 0.48), 1.02 + r.range(0, 0.22), z0 + 0.15 + ((D - 0.3) * i) / n, r.range(0.16, 0.3)]); many(new THREE.SphereGeometry(1, 9, 7), '#e8f7fd', B);
    const dk = new THREE.Group(), b1 = new THREE.Mesh(new THREE.SphereGeometry(0.24, 10, 8), paint('#ffc91f')), b2 = new THREE.Mesh(new THREE.SphereGeometry(0.16, 10, 8), paint('#ffc91f')), bk = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.18, 8), paint('#ff8a1f')); b2.position.set(0.14, 0.27, 0); bk.position.set(0.34, 0.26, 0); bk.rotation.z = -Math.PI / 2; dk.add(b1, b2, bk); dk.position.set(0, 1.34, z0 + D - 0.4); g.add(dk);
  } else if (kind === 'sofa') {
    h = 1.3; wide = 0.8; bit = 'feather'; cols = ['#ffffff', '#fff0d0', '#d6478a'];
    ext([-0.95, 0.12, -0.95, 1.65, -0.8, 1.8, -0.6, 1.72, -0.5, 0.85, 0.85, 0.75, 0.95, 0.6, 0.9, 0.12], '#c93f7f'); for (const z of [z0 - 0.02, z0 + D - 0.5]) ext([-0.9, 0.1, -0.9, 1.1, -0.6, 1.28, 0.7, 1.22, 0.98, 1.05, 0.98, 0.1], '#e0609b', 0.52, z);
  } else if (kind === 'barrel') {
    h = 1.2; wide = 0.52; bit = 'paper'; cols = ['#a5682f', '#c58a4b', '#6d4320'];
    const n = Math.max(2, Math.round(D / 1.35)); for (let i = 0; i < n; i++) { const b = barrel(); b.position.set((i % 2) * 0.12 - 0.06, 0, z0 + (D * (i + 0.5)) / n); b.rotation.y = i; g.add(b); }
  } else if (kind === 'chicken') {
    h = 1.05; wide = 0.45; bit = 'feather'; cols = ['#ffffff', '#fff3d6', '#e8372c'];
    const n = Math.max(2, Math.round(D / 1.05)); for (let i = 0; i < n; i++) { const c = hen(w); c.position.set((i % 2) * 0.35 - 0.17, 0, z0 + (D * (i + 0.5)) / n); c.scale.x = i % 3 === 1 ? -1 : 1; g.add(c); }
  } else {
    h = 1.3; wide = 0.55; bit = 'splat'; cols = ['#fff0f5', '#f7a8c4', '#fff8e8'];
    const n = Math.max(2, Math.round(D / 1.6)); for (let i = 0; i < n; i++) { const c = cake(); c.position.set(0, 0, z0 + (D * (i + 0.5)) / n); g.add(c); }
  }
  // only what is as tall as a knee throws a shadow
  if (kind === 'cheese' || kind === 'roller' || kind === 'barrel' || kind === 'cake') g.traverse(q => { const m = q as THREE.Mesh; if (m.isMesh && (m.geometry.type === 'TorusGeometry' || m.geometry.type === 'SphereGeometry' || m.geometry.type === 'BoxGeometry')) m.castShadow = false; });
  return { o: g, kind, h, w: wide, bit, cols, word: WORD[kind], roll };
}
const HOLE = new THREE.SphereGeometry(1, 8, 6); HOLE.userData.keep = true;
export function barrel() { const g = new THREE.Group(), pts = [[0.4, 0], [0.5, 0.3], [0.54, 0.58], [0.5, 0.86], [0.4, 1.16], [0, 1.16]].map(p => new THREE.Vector2(p[0]!, p[1]!)); const b = new THREE.Mesh(new THREE.LatheGeometry(pts, 14), paint('#b0713a')); b.castShadow = b.receiveShadow = true; g.add(b); for (const [y, R] of [[0.26, 0.5], [0.88, 0.505]] as const) { const h = new THREE.Mesh(new THREE.TorusGeometry(R, 0.045, 6, 18), paint('#3c3a48')); h.rotation.x = Math.PI / 2; h.position.y = y; g.add(h); } return g; }
export function cake() { const g = new THREE.Group(); [[0.55, 0.45, '#fff4f7'], [0.4, 0.4, '#f7a8c4'], [0.24, 0.34, '#fff4f7']].reduce((y, q, i) => { const [R, h, c] = q as [number, number, string], m = new THREE.Mesh(new THREE.CylinderGeometry(R, R, h, 20), paint(c)); m.position.y = y + h / 2; m.castShadow = m.receiveShadow = true; g.add(m); const t = new THREE.Mesh(new THREE.TorusGeometry(R, 0.055, 6, 20), paint(i % 2 ? '#fffaf0' : '#e85a8f')); t.rotation.x = Math.PI / 2; t.position.y = y + h; g.add(t); return y + h; }, 0); const ch = new THREE.Mesh(new THREE.SphereGeometry(0.13, 10, 8), paint('#d8202f')); ch.position.y = 1.3; g.add(ch); return g; }

// one drawing each, many copies
let hens: THREE.Mesh | null = null, gnomes: THREE.Mesh | null = null, wash: THREE.Mesh[] = [];
export function stock(g: Game) { hens = g.world.prop(CHICKEN, 1.35, 0, -50, 0).mesh; gnomes = g.world.prop(GNOME, 1.5, 0, -50, 0, { still: true }).mesh; wash = [PANTS, VEST, SOCK].map(d => g.world.prop(d, 1.32, 0, -50, 0, { still: true }).mesh); }
const twin = (m: THREE.Mesh) => { const c = new THREE.Mesh(m.geometry, m.material); c.customDepthMaterial = m.customDepthMaterial; c.castShadow = c.receiveShadow = true; return c; };
export const hen = (_: World) => twin(hens!);
export const washing = (_: World, i: number) => twin(wash[i]!);

// ------------------------------------------------------------------ the china shop
interface Piece { x: number; y: number; z: number; vx: number; vy: number; vz: number; rx: number; rz: number; wx: number; wz: number; base: number; go: number; home?: Partial<Piece> }
/** What there is to lose this time. */
export interface Ware { id: 'china' | 'eggs' | 'jelly'; name: string; sub: string; wall: string; floor: [string, string]; ink: string; roof: string; one: string; /** "Broke ..." */ broke: string; cols: string[] }
export const WARES: Ware[] = [
  { id: 'china', name: 'China Shop', sub: 'you break it, you buy it', wall: '#7fb3c9', floor: ['#fbeff0', '#e7a9b6'], ink: '#223069', roof: '#b23a5a', one: '#ff8fb4', broke: 'four hundred plates', cols: ['#ffffff', '#2f56d8', '#ffe08a', '#e8f0ff'] },
  { id: 'eggs', name: 'The Egg Museum', sub: 'ninety years without a crack', wall: '#d98f6a', floor: ['#fdf4dd', '#f0c987'], ink: '#7a3b1e', roof: '#4f7f5a', one: '#ffc61a', broke: 'ninety years of eggs', cols: ['#ffffff', '#ffc61a', '#ffdf5a', '#fff6dc'] },
  { id: 'jelly', name: 'Jelly World', sub: 'please do not wobble', wall: '#8f79bd', floor: ['#eef7ee', '#a7d8c0'], ink: '#7a1f4d', roof: '#2d8f83', one: '#ffffff', broke: 'every jelly in the village', cols: ['#e8372c', '#5fd06a', '#ff8a1f', '#f062a6'] },
];
/** A shop with no front wall, so that everybody can see exactly how much there is to lose. */
export class China {
  readonly g = new THREE.Group(); readonly W = 17; private sets: { m: THREE.InstancedMesh; p: Piece[]; towers: boolean }[] = []; private o = new THREE.Object3D();
  /** roof and sign, which come off when somebody near the ceiling needs a close up */ readonly hat: THREE.Object3D[] = [];
  wobble = 0; broken = false; private t = 0; cup: THREE.Group; lamp: THREE.Group;
  constructor(depth: number, readonly ware: Ware = WARES[0]!) {
    const { g, W } = this, H = 10.4, back = -depth / 2 - 2.2, front = depth / 2 + 0.7;
    const wall = slab(W, H, 0.3, ware.wall, { raw: true }); wall.position.z = back - 0.2; g.add(wall);
    const floor = slab(W, 0.08, front - back, ware.floor[0], { raw: true }); floor.position.set(0, 0.01, (front + back) / 2); g.add(floor);
    for (let i = 0; i < 9; i++) { const s = slab(W / 18, 0.02, front - back, ware.floor[1], { raw: true }); s.position.set(-W / 2 + (i + 0.5) * (W / 9), 0.09, (front + back) / 2); g.add(s); }
    const top = slab(W + 1, 0.5, front - back + 0.6, ware.roof); top.position.set(0, H, (front + back) / 2); g.add(top); this.hat.push(top);
    const s = sign(ware.name, 9.6, 1.9, { bg: '#fffaf0', colour: ware.ink, font: FONT.show, sub: ware.sub }); s.position.set(0, H + 0.1, front + 0.35); g.add(s); this.hat.push(s);
    for (const x of [-W / 2, W / 2]) { const p = slab(0.4, H, 0.4, '#fffaf0'); p.position.set(x, 0, back + 0.2); g.add(p); }
    for (const y of [2.6, 5, 7.4]) { const b = slab(W - 1.4, 0.16, 0.9, '#c98f55'); b.position.set(0, y - 0.16, back + 0.5); g.add(b); }
    const china = ware.id === 'china', eggs = ware.id === 'eggs', willow = document.createElement('canvas'); willow.width = willow.height = 256; const c = willow.getContext('2d')!; c.fillStyle = '#fffdf8'; c.fillRect(0, 0, 256, 256); c.strokeStyle = '#2f56d8'; c.lineWidth = 16; c.beginPath(); c.arc(128, 128, 108, 0, 7); c.stroke(); c.lineWidth = 6; c.beginPath(); c.arc(128, 128, 84, 0, 7); c.stroke(); c.fillStyle = '#2f56d8'; for (let i = 0; i < 6; i++) { const a = i * 1.047; c.beginPath(); c.ellipse(128 + Math.cos(a) * 36, 128 + Math.sin(a) * 36, 26, 12, a, 0, 7); c.fill(); }
    const tex = new THREE.CanvasTexture(willow); tex.colorSpace = THREE.SRGBColorSpace;
    const plates: Piece[] = [], cups: Piece[] = [], stack: Piece[] = []; const mk = (x: number, y: number, z: number, rx = 0): Piece => ({ x, y, z, vx: 0, vy: 0, vz: 0, rx, rz: 0, wx: 0, wz: 0, base: y, go: 0 });
    for (const y of [2.6, 5, 7.4]) for (let i = 0; i < 11; i++) { const x = -W / 2 + 1.5 + i * ((W - 3) / 10); if (i % 3 === 2) cups.push(mk(x, y + 0.36, back + 0.6)); else plates.push(mk(x, y + 0.72, back + 0.45, -0.1)); }
    for (let i = 0; i < 6; i++) { const x = -W / 2 + 1.6 + i * ((W - 3.2) / 5), t = slab(1.1, 0.9, 0.7, '#a5682f', { raw: true }); t.position.set(x, 0, front - 0.6); g.add(t); for (let k = 0; k < 7 + ((i * 5) % 6); k++) stack.push(mk(x, 1 + k * 0.17, front - 0.6)); }
    const add = (geo: THREE.BufferGeometry, mat: THREE.Material, p: Piece[], towers = false) => { const m = new THREE.InstancedMesh(geo, mat, p.length); m.castShadow = true; m.frustumCulled = false; g.add(m); this.sets.push({ m, p, towers }); };
    if (china) {
      add(new THREE.CircleGeometry(0.7, 26), new THREE.MeshStandardMaterial({ map: tex, side: THREE.DoubleSide, roughness: 0.4 }), plates); add(new THREE.CylinderGeometry(0.42, 0.26, 0.66, 14), paint('#ffe08a', 0.5), cups); add(new THREE.CylinderGeometry(0.5, 0.36, 0.13, 18), paint('#fffdf8', 0.5), stack, true);
    } else if (eggs) {
      // eggs on the shelves, and eggs standing on eggs, which took somebody ninety years
      const egg = (R: number) => { const e = new THREE.SphereGeometry(R, 16, 12); e.scale(0.8, 1.05, 0.8); return e; }; for (const p of [...plates, ...cups]) { p.y = p.base = p.y - 0.12; p.rx = 0; } let k = 0; const tall: Piece[][] = [[], []]; for (const p of stack) { const i = Math.round((p.y - 1) / 0.17); if (i % 3 === 0) { p.y = p.base = 1.2 + (i / 3) * 0.56; tall[k++ % 2]!.push(p); } }
      add(egg(0.56), paint('#8fd3e8', 0.5), plates.filter((_, i) => i % 2 === 0)); add(egg(0.56), paint('#f7a8c4', 0.5), plates.filter((_, i) => i % 2)); add(egg(0.44), paint('#fffaf0', 0.5), cups); add(egg(0.32), paint('#fff6dc', 0.5), tall[0]!, true); add(egg(0.32), paint('#ffe3b8', 0.5), tall[1]!, true);
    } else {
      const jel = (R: number, h: number) => new THREE.CylinderGeometry(R * 0.66, R, h, 10), gel = (hex: string) => new THREE.MeshStandardMaterial({ color: hex, roughness: 0.15, transparent: true, opacity: 0.86 }); for (const p of [...plates, ...cups]) { p.y = p.base = p.y - 0.3; p.rx = 0; } const tall: Piece[][] = [[], []]; for (const p of stack) { const i = Math.round((p.y - 1) / 0.17); if (i % 3 === 0) { p.y = p.base = 1.15 + (i / 3) * 0.48; tall[(i / 3) % 2]!.push(p); } }
      add(jel(0.6, 0.8), gel('#e8372c'), plates.filter((_, i) => i % 3 === 0)); add(jel(0.6, 0.8), gel('#4cc25a'), plates.filter((_, i) => i % 3 === 1)); add(jel(0.6, 0.8), gel('#ff8a1f'), plates.filter((_, i) => i % 3 === 2)); add(jel(0.42, 0.6), gel('#f062a6'), cups); add(jel(0.56, 0.48), gel('#e8372c'), tall[0]!, true); add(jel(0.56, 0.48), gel('#ffc61a'), tall[1]!, true);
    }
    // the one everybody will be watching
    this.cup = new THREE.Group(); const hue = paint(ware.one, 0.4); if (china) { const cb = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.26, 0.62, 16), hue), ch = new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.06, 8, 14), hue); cb.position.y = 0.31; ch.position.set(0.44, 0.34, 0); cb.castShadow = true; this.cup.add(cb, ch); } else if (eggs) { const e = new THREE.Mesh(new THREE.SphereGeometry(0.42, 18, 14), hue); e.scale.set(0.8, 1.05, 0.8); e.position.y = 0.44; e.castShadow = true; this.cup.add(e); } else { const e = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.46, 0.55, 12), paint('#f062a6', 0.2)), c2 = new THREE.Mesh(new THREE.SphereGeometry(0.15, 10, 8), paint('#d8202f')); e.position.y = 0.28; c2.position.y = 0.66; e.castShadow = true; this.cup.add(e, c2); } this.cup.position.set(W / 2 - 1.1, 2.75, front - 0.6); g.add(this.cup);
    const ped = slab(0.8, 2.75, 0.7, '#fffaf0', { raw: true }); ped.position.set(W / 2 - 1.1, 0, front - 0.6); g.add(ped);
    this.lamp = new THREE.Group(); const ring = new THREE.Mesh(new THREE.TorusGeometry(1.2, 0.1, 8, 24), paint(TINT.gold, 0.5)); ring.rotation.x = Math.PI / 2; ring.castShadow = true; this.lamp.add(ring); for (let i = 0; i < 9; i++) { const a = i * 0.698, b = new THREE.Mesh(new THREE.SphereGeometry(0.19, 10, 8), paint('#fff6c9', 0.4)); b.position.set(Math.cos(a) * 1.2, -0.2, Math.sin(a) * 1.2); this.lamp.add(b); } const rod = slab(0.07, 2, 0.07, TINT.gold, { raw: true }); this.lamp.add(rod); this.lamp.position.set(1.6, H - 2, 0); g.add(this.lamp);
    // the shelves are against the wall: they need no shadow
    for (const q of g.children) if (q.position.z < back + 0.6 && !(q instanceof THREE.InstancedMesh)) q.castShadow = false;
    this.draw();
  }
  smash(rng: Rng, x: number) { this.broken = true; for (const s of this.sets) for (const p of s.p) { p.home ??= { x: p.x, y: p.y, z: p.z, rx: p.rx, rz: p.rz, vx: 0, vy: 0, vz: 0, wx: 0, wz: 0, go: 0 }; p.go = Math.abs(p.x - x) * 0.05 + rng.range(0, 0.25); p.vx = rng.range(-5, 5) + Math.sign(p.x - x) * 2; p.vy = rng.range(2, 9); p.vz = rng.range(1, 7); p.wx = rng.range(-12, 12); p.wz = rng.range(-12, 12); } }
  /** Put it all back, for the replay. */
  restore() { this.broken = false; this.cup.visible = false; for (const s of this.sets) for (const p of s.p) Object.assign(p, p.home); this.draw(); }
  step(dt: number) {
    this.t += dt; if (this.broken) for (const s of this.sets) for (const p of s.p) { p.go -= dt; if (p.go > 0) continue; p.vy -= 24 * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; p.rx += p.wx * dt; p.rz += p.wz * dt; if (p.y < 0.2) { p.y = 0.2; p.vy = Math.abs(p.vy) > 3 ? -p.vy * 0.35 : 0; p.vx *= 0.6; p.vz *= 0.6; p.wx *= 0.5; p.wz *= 0.5; if (!p.vy) { p.wx = p.wz = 0; p.rx = s.towers ? 0.2 : -1.45; } } }
    this.draw();
  }
  private draw() { const o = this.o; for (const s of this.sets) { s.p.forEach((p, i) => { const sway = this.broken ? 0 : Math.max(this.wobble, this.ware.id === 'jelly' ? 0.28 : 0) * Math.sin(this.t * 9 + p.x) * (s.towers ? (p.base - 0.9) * 0.16 : 0.05); o.position.set(p.x + sway, p.y, p.z); o.rotation.set(p.rx, 0, p.rz + (s.towers ? -sway * 0.4 : sway)); o.updateMatrix(); s.m.setMatrixAt(i, o.matrix); }); s.m.instanceMatrix.needsUpdate = true; } }
}
