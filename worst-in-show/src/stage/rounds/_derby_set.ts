import * as THREE from 'three';
import { CLOUD, DOT, FLOWER, REGINALD, TREE } from '../../content/cast';
import { Pen } from '../../content/sketch';
import { Rng } from '../../shared/rng';
import type { Game } from '../game';
import type { Player } from '../players';
import { bunting, cutShape, disc, FONT, hill, letter, paint, poster, sign, slab, TINT } from '../world/kit';
import type { Puppet } from '../world/puppet';
import { crowd } from '../world/sets';

type Span = [number, number];
/** Things that may stand in the road. Two of the three turn up on any one visit, one in a short street and all of them in a very long one. */
export type Gag = 'bed' | 'wash' | 'cheese';
/** Where everything is along the high street, in world units from the start line. A new street every time. */
export interface Course { mud: Span[]; shop: Span; pond: Span[]; cake: number; crate: number; end: number; /** where each gag waits. The ones that stayed at home are missing */ gags: Partial<Record<Gag, number>> }
export const within = (l: Span[], x: number, a = 0, b = a) => l.some(q => x > q[0] - a && x < q[1] + b);
/** `size` is -1 for a street that is over in a moment, 0 for the usual one and 1 for one that goes on and on. */
export function makeCourse(r: Rng, first?: 'pond', size = 0): Course {
  const wide = size < 0 ? { mud: 12, shop: 16, pond: 12 } : { mud: 18, shop: 22, pond: 18 }, all = r.shuffle(['mud', 'shop', 'pond'] as const), usual = first ? [first, ...all.filter(k => k !== first)] : [...all], end = size < 0 ? 68 : size ? 254 : 134;
  // a short street has the bakery and either mud or water. A long one has a second helping of both, never two of a kind in a row
  const wet = usual.find(z => z !== 'shop')!, tail = usual[2] === 'mud' ? ['pond', 'mud'] as const : ['mud', 'pond'] as const, order = size < 0 ? usual.filter(z => z === 'shop' || z === wet) : size ? [...usual, ...tail] : usual;
  const s = size < 0 ? r.range(10.5, 12.5) : r.range(16, 21), last = size < 0 ? r.range(17, 19) : r.range(25, 28), room = end - order.reduce((q, z) => q + wide[z], 0) - s - last;
  let gaps: number[]; if (size) { const k = order.slice(1).map(() => r.range(0.8, 1.2)), sum = k.reduce((a, b) => a + b, 0); gaps = [s, ...k.map(q => (room * q) / sum)]; } else { const k = r.range(0.42, 0.58); gaps = [s, room * k, room * (1 - k)]; }
  const c = { end, gags: {}, mud: [], pond: [] } as unknown as Course, free: number[] = size < 0 ? [] : [11.5];
  let x = 0; order.forEach((z, i) => { x += gaps[i]!; const q: Span = [x, x + wide[z]]; if (z === 'shop') c.shop = q; else c[z].push(q); x += wide[z]; const g = gaps[i + 1]; if (g) free.push(x + g / 2); }); free.push(x + 7.5);
  c.cake = c.shop[1] - r.range(-1.5, size < 0 ? 5 : 9);
  // somewhere around the middle, and not where something else is going on
  const [from, long] = size < 0 ? [25, 20] : size ? [108, 42] : [59, 34], clear = (far: number) => Array.from({ length: long }, (_, i) => from + i).filter(q => Math.abs(q - c.cake) > far && !within(c.pond, q, 2.4) && Math.abs(q - c.shop[0]) > 3 && Math.abs(q - c.shop[1]) > 3), wish = clear(size < 0 ? 9 : 13), spots = wish.length || !size ? wish : clear(3.5);
  c.crate = spots.length ? r.pick(spots) : c.cake > 74 ? 58 : 92;
  const slots = r.shuffle(free.filter(q => Math.abs(q - c.crate) > 3.5 && Math.abs(q - c.cake) > 6)), gags = r.shuffle(['bed', 'wash', 'cheese'] as const);
  gags.slice(0, 2 + size).forEach((q, i) => { if (slots[i] !== undefined) c.gags[q] = slots[i]; });
  return c;
}
export const LANE = 4.2;

// ------------------------------------------------------------ creatures nobody owns
export const GOOSE = new Pen(7, 51)
  .scrub(11, 80, 250, 600, 640, 760, 5).line(11, 90, 640, 620, 690, 460, 680, 250).oval(11, 90, 690, 200, 50, 40)
  .line(0, 22, 200, 560, 330, 540, 480, 570, 610, 560, 640, 420, 630, 250, 640, 150, 710, 120, 780, 160, 790, 230, 750, 290, 745, 430, 740, 600, 680, 740, 540, 820, 380, 820, 260, 740, 200, 560)
  .line(2, 56, 800, 205, 900, 235).line(2, 44, 795, 240, 880, 255).line(0, 12, 800, 222, 910, 245)
  .line(0, 18, 320, 640, 430, 700, 550, 650).line(0, 20, 670, 120, 770, 165).eyes([720, 185, 46]).done();
export const SNAIL = new Pen(7, 52)
  .line(4, 96, 190, 800, 420, 805, 720, 790).line(4, 74, 720, 780, 790, 620, 800, 500).line(0, 18, 790, 480, 770, 380).line(0, 18, 820, 480, 860, 390)
  .scrub(2, 90, 290, 440, 610, 700, 6).oval(0, 24, 450, 570, 215, 205).oval(0, 20, 455, 575, 130, 122, 0.4, 1).oval(0, 18, 460, 580, 55, 52, 0.4, 1)
  .line(0, 16, 800, 660, 850, 665, 865, 640).eyes([765, 350, 56], [875, 365, 52]).done();
const PIG = new Pen(8, 53).scrub(8, 90, 330, 420, 680, 760, 7).oval(0, 22, 500, 590, 260, 230).line(0, 20, 310, 440, 280, 300, 400, 380).line(0, 20, 690, 440, 730, 300, 610, 375).oval(1, 24, 510, 640, 80, 55).dot(0, 30, 480, 640).dot(0, 30, 540, 640).eyes([420, 510, 54], [600, 510, 54]).done();
const BAKER = new Pen(8, 54).scrub(12, 80, 360, 440, 640, 640, 4).scrub(11, 90, 360, 640, 660, 860, 4).line(0, 22, 340, 420, 330, 860, 670, 860, 660, 420).line(11, 110, 380, 300, 500, 230, 620, 300).line(0, 22, 340, 420, 320, 260, 400, 170, 510, 150, 620, 175, 690, 270, 660, 420, 340, 420).line(9, 34, 420, 600, 500, 575, 590, 600).eyes([440, 510, 50], [565, 510, 50]).done();
const DUCK = new Pen(8, 55).scrub(3, 90, 300, 520, 640, 700, 5).oval(0, 22, 460, 610, 230, 140).oval(3, 80, 690, 400, 60, 60).oval(0, 22, 690, 400, 110, 105).line(2, 44, 800, 410, 880, 430).dot(0, 34, 720, 380).line(0, 18, 350, 590, 450, 640, 540, 590).done();
const BIRD = new Pen(8, 56).scrub(3, 90, 380, 440, 620, 580, 4).oval(0, 26, 500, 510, 170, 120).line(2, 50, 680, 490, 760, 515).dot(11, 60, 580, 470).dot(0, 28, 590, 470).line(0, 26, 430, 470, 350, 330, 520, 420).done();
const REED = new Pen(8, 57).line(4, 34, 420, 960, 400, 420).line(4, 34, 520, 960, 540, 300).line(4, 30, 610, 960, 660, 480).line(9, 60, 400, 420, 396, 270).line(9, 60, 540, 300, 545, 150).done();
const LOAF = new Pen(8, 58).scrub(9, 90, 280, 480, 720, 640, 4).oval(0, 22, 500, 560, 270, 140).line(3, 26, 390, 480, 420, 580).line(3, 26, 500, 460, 530, 570).line(3, 26, 610, 470, 640, 580).done();

/** the biggest pants in the village, freshly washed */
export const PANTS = new Pen(6, 59).scrub(11, 90, 190, 330, 810, 480, 5).scrub(11, 90, 200, 470, 440, 760, 5).scrub(11, 90, 560, 470, 800, 760, 5).dot(2, 74, 330, 440).dot(2, 74, 500, 400).dot(2, 74, 680, 450).dot(2, 74, 300, 640).dot(2, 74, 700, 640)
  .line(0, 24, 180, 270, 820, 270, 850, 790, 560, 800, 500, 590, 440, 800, 150, 790, 180, 270).line(0, 20, 185, 350, 815, 350).done();
const VEST = new Pen(6, 60).scrub(8, 90, 330, 360, 670, 780, 6).line(0, 24, 320, 220, 330, 400, 280, 450, 300, 820, 700, 820, 720, 450, 670, 400, 680, 220, 600, 220, 580, 350, 420, 350, 400, 220, 320, 220).done();
const SOCK = new Pen(6, 61).scrub(1, 90, 420, 240, 560, 640, 4).scrub(1, 90, 480, 640, 720, 740, 3).line(0, 24, 380, 200, 600, 200, 610, 560, 780, 680, 760, 800, 480, 800, 390, 680, 380, 200).line(0, 20, 385, 300, 600, 300).done();

const HOUSE = ['#f2b8a0', '#f6d58a', '#9fd3c7', '#c3b1e1', '#f4a8b8', '#a9c9ea', '#f1e2c4', '#e8956d'];
const SHOPS = ['Fish and Slips', 'Knit Wits', 'Second Hand Hats', 'Soup', 'More Soup', 'Lost Property', 'Big Teapots', 'Left Shoes Only', 'Cheese, Probably', 'Quiet Trumpets', 'Used Candles', 'The Damp Otter', 'Ointments', 'Almost Bread', 'Hats for Cats', 'Loose Buttons', 'String'];
/** for the far end of a very long street, so that no shop is ever passed twice */
const MORE = ['Yet More Soup', 'Third Hand Hats', 'Odd Socks', 'Umbrella Repairs', 'Boats for Ducks', 'The Cold Kettle', 'Doorknobs', 'Wigs', 'Bigger Wigs', 'Half a Bicycle', 'Old Newspapers', 'Curtains, Mostly', 'Spare Lids', 'Rather Old Eggs', 'Gravel'];

/** One paper house with a painted front and a card roof. */
function house(i: number, r: Rng, SHOPS: string[]): { o: THREE.Group; w: number } {
  const w = r.range(5, 7), hh = r.range(4.6, 7.2), col = HOUSE[(i * 3 + 1) % HOUSE.length]!, shop = i % 2 === 0 ? SHOPS[(i / 2) % SHOPS.length]! : null, g = new THREE.Group();
  g.add(poster(w, hh, (c, W, H) => {
    c.fillStyle = col; c.fillRect(0, 0, W, H);
    const u = W / w, ink = TINT.ink; c.lineWidth = u * 0.07; c.lineJoin = 'round'; c.strokeStyle = ink;
    const box = (x: number, y: number, bw: number, bh: number, f: string) => { c.fillStyle = f; c.beginPath(); c.rect(x, y, bw, bh); c.fill(); c.stroke(); };
    const win = (x: number, y: number, s: number) => { const lit = r.chance(0.6); box(x, y, s, s * 1.15, lit ? '#ffe9a0' : '#5d7fa3'); if (lit && r.chance(0.55)) { c.fillStyle = '#6a4a5e'; c.beginPath(); c.arc(x + s * 0.5, y + s * 0.8, s * 0.24, 0, 7); c.fill(); c.fillRect(x + s * 0.2, y + s * 0.95, s * 0.6, s * 0.2); } c.beginPath(); c.moveTo(x + s / 2, y); c.lineTo(x + s / 2, y + s * 1.15); c.stroke(); box(x - s * 0.1, y + s * 1.15, s * 1.2, s * 0.14, '#fffaf0'); };
    const top = shop ? H - 3.1 * u : H - 2.6 * u; for (let y = 0.5 * u; y < top - 1.2 * u; y += 1.75 * u) for (let k = 0; k < 3; k++) win(W * (0.13 + k * 0.29), y, 0.95 * u);
    if (shop) { box(0.35 * u, H - 2.9 * u, W - 0.7 * u, 0.85 * u, '#fffaf0'); letter(c, shop, W / 2, H - 2.46 * u, W - 1.1 * u, 0.62 * u, { font: FONT.show, weight: 400 }); box(0.5 * u, H - 1.9 * u, W * 0.52, 1.35 * u, '#fff1bd'); for (let k = 0; k < 4; k++) { c.fillStyle = HOUSE[(i + k * 2) % 8]!; c.beginPath(); c.arc(0.95 * u + k * W * 0.12, H - 0.85 * u, 0.26 * u, 0, 7); c.fill(); c.stroke(); } }
    box(W * 0.7, H - 1.95 * u, 1.05 * u, 2 * u, ['#d8392f', '#24305e', '#2f8a5b'][i % 3]!); c.fillStyle = '#f5b52e'; c.beginPath(); c.arc(W * 0.7 + 0.85 * u, H - 0.95 * u, 0.09 * u, 0, 7); c.fill();
  }, { px: 46, depth: 0.5 }));
  const p = r.range(1.4, 2.4), roof = cutShape(i % 3 === 1 ? [-w * 0.54, 0, -w * 0.4, p, w * 0.4, p, w * 0.54, 0] : [-w * 0.55, 0, 0, p, w * 0.55, 0], 0.6, ['#b5533f', '#6f5a7e', '#8a5a44', '#4f7080'][i % 4]!); roof.position.set(0, hh - 0.05, -0.2); g.add(roof);
  const ch = slab(0.6, 1.3, 0.4, '#a5604a', { raw: true }); ch.position.set(w * 0.24, hh + p * 0.35, -0.3); g.add(ch);
  return { o: g, w };
}

export interface Set {
  goose: Puppet; snail: Puppet; bakers: Puppet[]; reg: Puppet; dot: Puppet; cake: THREE.Group; crate: THREE.Group;
  /** the finish line and everything that belongs to it, so that it can be carried */ line: THREE.Group;
  /** gags that came along today */ pants: THREE.Mesh | null; cheese: THREE.Group | null;
  /** ribbons for the three legged */ ties: THREE.Mesh[];
  /** little birds, three per dizzy head */ birds: THREE.Mesh[][];
  /** redraw the betting board. `bets` stamps how many people backed each */ board(bets?: number[]): void;
}

/** The high street in the morning, from the start line to the winning post. */
export function buildStreet(g: Game, favs: Player[], C: Course): Set {
  const w = g.world, r = new Rng(g.rng.int(1, 1e6)), x0 = -34, x1 = C.end + 38, mid = (x0 + x1) / 2, len = x1 - x0, /** as many of everything as the street is long */ much = (k: number) => Math.round(k * (C.end / 134)), names = r.shuffle(much(2) > 2 ? [...SHOPS, ...MORE] : SHOPS);
  // hills and sky, warm and far away
  const hills = Math.max(3, much(4)); for (let i = 0; i < hills; i++) { const x = x0 + (i + 0.5) * (len / hills); w.add(hill(80, 15, '#c9cdee', i + 2, 2), x, -1, -46 - i * 0.3); w.add(hill(70, 10, '#a9b8e2', i + 6, 3), x + 12, -1, -34 - i * 0.3); }
  for (let i = 0; i < much(9); i++) { const c = w.prop(CLOUD, r.range(3, 5), r.range(x0, x1), r.range(10.5, 13), -30 - i * 0.2, { still: true }); c.mesh.castShadow = false; }
  // ground: a pale road between two pavements, with a hole left for every pond
  const strip = (a: number, b: number, z0: number, z1: number, hex: string, y = 0) => { const m = slab(b - a, 0.6, z1 - z0, hex, { raw: true }); m.castShadow = false; return w.add(m, (a + b) / 2, y - 0.6, (z0 + z1) / 2); };
  strip(x0, x1, -60, -6, '#c5bbd8', 0.14); strip(x0, x1, 6.4, 30, '#b9aed0', 0.1);
  { let a = x0; for (const [p0, p1] of C.pond) { strip(a, p0, -6, 6.4, '#f7e2b4'); strip(p0 - 0.2, p1 + 0.2, -6, 6.4, '#4b8fae', -1.4); a = p1; } strip(a, x1, -6, 6.4, '#f7e2b4'); }
  // cobbles, painted on
  { const geo = new THREE.CircleGeometry(0.34, 7), m = new THREE.InstancedMesh(geo, paint('#ecd09a'), much(420)), o = new THREE.Object3D(); for (let i = 0; i < much(420); i++) { let x = r.range(-20, x1); const wet = within(C.pond, x, 1) || (x > C.shop[0] && x < C.shop[1]); if (wet) x = -8; o.position.set(x, 0.012, r.range(-5.6, 6)); o.rotation.set(-Math.PI / 2, 0, r.range(0, 6)); o.scale.set(r.range(0.6, 1.3), r.range(0.5, 0.9), 1); o.updateMatrix(); m.setMatrixAt(i, o.matrix); } m.receiveShadow = true; m.frustumCulled = false; w.set.add(m); }
  // terraces, leaving gaps for the board, the bakery, the pond and the grandstand
  let x = x0; for (let i = 0; x < x1; i++) { const h = house(i, r, names), a = x, b = x + h.w; const gap = (a < 5 && b > -14) || (b > C.shop[0] - 1 && a < C.shop[1] + 1) || C.pond.some(q => b > q[0] - 2 && a < q[1] + 2); if (!gap) w.add(h.o, x + h.w / 2, 0.14, -9.2 - (i % 3) * 0.35 - (b > C.end - 10 && a < C.end + 13 ? 3 : 0)); x += h.w + 0.1; }
  for (let i = 0; i < Math.round((C.end + 46) / 15); i++) { const px = -20 + i * 15; const post = slab(0.18, 7.6, 0.18, '#3c4a63', { raw: true }); w.add(post, px, 0.14, -7); if (i) w.add(bunting([px - 15, 7.6, -7], [px, 7.6, -7], 18)); }
  for (let i = 0; i < much(16); i++) { const px = r.range(-12, C.end + 14); if (within(C.pond, px, 2) || Math.abs(px - C.end) < 9) continue; w.prop(FLOWER, r.range(0.7, 1), px, 0.1, 7.4 + r.range(0, 1)); }

  // the start: a chalk board with the form guide
  const cols = favs.length > 6 ? 4 : favs.length > 4 ? 3 : Math.max(2, Math.ceil(favs.length / 2)), rows = Math.ceil(favs.length / cols), BW = 17.5, BH = 5.9;
  const paintBoard = (c: CanvasRenderingContext2D, W: number, H: number, bets?: number[]) => {
    c.fillStyle = '#26443b'; c.fillRect(0, 0, W, H); c.strokeStyle = '#b98d57'; c.lineWidth = 26; c.strokeRect(0, 0, W, H);
    favs.forEach((p, i) => {
      const cw = (W - 60) / cols, chh = (H - 56) / rows, X = 30 + (i % cols) * cw + 8, Y = 28 + Math.floor(i / cols) * chh + 8, bw = cw - 16, bh = chh - 16;
      c.fillStyle = '#fffaf0'; c.beginPath(); c.roundRect(X, Y, bw, bh, 18); c.fill(); c.fillStyle = p.c; c.beginPath(); c.roundRect(X, Y, 26, bh, [18, 0, 0, 18]); c.fill();
      const cx = X + 13 + bw / 2, tw = bw - 56; letter(c, p.name, cx, Y + bh * 0.24, tw, Math.min(84, bh * 0.36));
      const words = p.body.title.split(' '); let l1 = '', l2 = ''; const half = p.body.title.length / 2; for (const q of words) if (!l2 && (l1 + q).length <= half + 3) l1 += (l1 ? ' ' : '') + q; else l2 += (l2 ? ' ' : '') + q;
      const s = Math.min(58, bh * 0.23); letter(c, l1, cx, Y + bh * (l2 ? 0.56 : 0.66), tw, s, { colour: '#6b5b55', weight: 700 }); if (l2) letter(c, l2, cx, Y + bh * 0.8, tw, s, { colour: '#6b5b55', weight: 700 });
      const b = bets?.[i]; if (b !== undefined) { c.save(); c.translate(X + bw * 0.5 + 10, Y + bh * 0.68); c.rotate(-0.08); c.fillStyle = b ? '#f5b52e' : '#cfc6b8'; c.strokeStyle = TINT.ink; c.lineWidth = 7; c.beginPath(); c.roundRect(-tw * 0.47, -bh * 0.22, tw * 0.94, bh * 0.44, 20); c.fill(); c.stroke(); letter(c, b ? `${b} ${b === 1 ? 'bet' : 'bets'}` : 'No bets', 0, 4, tw * 0.84, bh * 0.36); c.restore(); }
    });
  };
  const face = poster(BW, BH, (c, W, H) => paintBoard(c, W, H), { px: 88 }); w.add(face, -4.2, 3.0, -6.6); for (const s of [-1, 1]) { const leg = slab(0.35, 4, 0.3, '#8a6238', { raw: true }); w.add(leg, -4.2 + s * 7.6, 0, -6.8); }
  const tex = ((face.material as THREE.Material[])[4] as THREE.MeshStandardMaterial).map as THREE.CanvasTexture;
  const board = (bets?: number[]) => { const cv = tex.image as HTMLCanvasElement; paintBoard(cv.getContext('2d')!, cv.width, cv.height, bets); tex.needsUpdate = true; };
  const chk = (a: number) => { const m = poster(1.2, 12.2, (c, W, H) => { for (let i = 0; i < 2; i++) for (let j = 0; j < 20; j++) { c.fillStyle = (i + j) % 2 ? '#1d1a26' : '#fffaf0'; c.fillRect((i * W) / 2, (j * H) / 20, W / 2 + 1, H / 20 + 1); } }, { px: 30, depth: 0.04 }); m.rotation.x = -Math.PI / 2; m.position.set(a, 0.02, 6.3); m.castShadow = false; return m; };
  w.set.add(chk(0.9));

  // the mud, and those who like it
  const blob = (cx: number, cz: number, rx: number, rz: number, hex: string, y: number, seed: number) => { const s = new THREE.Shape(); for (let i = 0; i <= 40; i++) { const a = (i / 40) * Math.PI * 2, k = 1 + 0.09 * Math.sin(a * 5 + seed) + 0.06 * Math.sin(a * 9 + seed * 2); const X = Math.cos(a) * rx * k, Y = Math.sin(a) * rz * k; if (i) s.lineTo(X, Y); else s.moveTo(X, Y); } const m = new THREE.Mesh(new THREE.ShapeGeometry(s), paint(hex, 0.5)); m.rotation.x = -Math.PI / 2; m.receiveShadow = true; return w.add(m, cx, y, cz); };
  C.mud.forEach(([m0, m1], k) => {
    const mm = (m0 + m1) / 2, mw = (m1 - m0) / 2; blob(mm, 0.2, mw + 1, 6, '#7d4f30', 0.02, 1 + k); blob(mm - 3, 1.5, 3, 1.4, '#93613c', 0.03, 3); blob(mm + 4, -1.5, 3.6, 1.3, '#93613c', 0.03, 5); blob(mm + 1, 4, 2.4, 0.9, '#6a4127', 0.03, 7);
    w.add(sign(k ? 'MORE MUD' : 'MUD', 2.6, 1.3, { bg: '#7d4f30', colour: '#fffaf0' }), m0 - 1.6, 0.9, -6.2); w.add(slab(0.2, 1, 0.12, '#8a6238', { raw: true }), m0 - 1.6, 0, -6.3);
    for (const i of [0, 1]) { const u = w.extra(PIG, '#7d4f30', 192); u.scale = 1; u.place(mm - 4 + i * 8, -0.2, -5.4); u.mood = 'sit'; u.face = i ? -1 : 1; }
  });

  // the bakery, cut open like a doll's house
  const [s0, s1] = C.shop, sw = s1 - s0, sx = (s0 + s1) / 2;
  w.add(poster(sw, 7.4, (c, W, H) => { const u = W / sw; c.fillStyle = '#f7a9b8'; c.fillRect(0, 0, W, H); for (let i = 0; i < sw; i += 1.1) { c.fillStyle = 'rgba(255,250,240,.4)'; c.fillRect(i * u, 0, u * 0.5, H); } for (const y of [0.42, 0.66]) { c.fillStyle = '#8a5a3a'; c.fillRect(0.6 * u, H * y, W - 1.2 * u, 0.2 * u); } c.fillStyle = '#5b3a49'; c.fillRect(0, H * 0.86, W, H * 0.14); c.fillStyle = '#3c2a35'; c.beginPath(); c.roundRect(W * 0.41, H * 0.52, W * 0.18, H * 0.4, [60, 60, 0, 0]); c.fill(); c.fillStyle = '#ff9a3c'; c.beginPath(); c.roundRect(W * 0.435, H * 0.64, W * 0.13, H * 0.2, [40, 40, 0, 0]); c.fill(); c.fillStyle = '#ffd34d'; c.beginPath(); c.arc(W * 0.5, H * 0.8, 0.5 * u, 0, 7); c.fill(); }, { px: 48, depth: 0.4 }), sx, 0, -7.4);
  w.add(sign('The Upper Crust', sw * 0.62, 1.7, { bg: '#fffaf0', font: FONT.show, sub: undefined }), sx, 7.5, -7.1);
  for (let i = 0; i < 12; i++) { const bx = s0 + 1.8 + (i % 6) * 1.55 + (i % 6 > 2 ? sw - 13 : 0) + 0.2; w.prop(LOAF, 0.95, bx, i < 6 ? 4.28 : 2.5, -7.05, { still: true, res: 96 }); }
  { const m = poster(sw, 12.2, (c, W, H) => { const q = W / 22; for (let i = 0; i < 22; i++) for (let j = 0; j < 13; j++) { c.fillStyle = (i + j) % 2 ? '#fff3e0' : '#e58b9b'; c.fillRect(i * q, j * q, q + 1, q + 1); } }, { px: 26, depth: 0.04 }); m.rotation.x = -Math.PI / 2; m.position.set(sx, 0.015, 6.3); m.castShadow = false; w.set.add(m); }
  for (const e of [s0, s1]) { const p = slab(0.5, 7.4, 1.6, '#e58b9b', { raw: true }); w.add(p, e, 0, -6.6); }
  const bakers = [0, 1].map(i => { const u = w.extra(BAKER, '#fffaf0', 192); u.scale = 1.25; u.place(C.cake + (i ? 1.7 : -1.7), 0, -4); u.face = i ? -1 : 1; u.mood = 'brace'; return u; });
  const cake = new THREE.Group(); [[1.15, 1, '#fff3f5'], [0.82, 0.9, '#f7a9b8'], [0.5, 0.8, '#fff3f5']].reduce((y, [q, h, col]) => { const t = disc(q as number, h as number, col as string, 28); t.material = paint(col as string); t.position.y = y + (h as number); cake.add(t); for (let i = 0; i < 10; i++) { const b = new THREE.Mesh(new THREE.SphereGeometry(0.13, 8, 6), paint(i % 2 ? '#e5342b' : '#ffffff')); b.position.set(Math.cos(i * 0.628) * (q as number), y + (h as number), Math.sin(i * 0.628) * (q as number)); cake.add(b); } return y + (h as number); }, 0.9);
  { const t = slab(2.7, 0.14, 1.5, '#b98d57'); t.position.y = 0.76; cake.add(t); for (const s of [-0.16, 0.16]) { const d = slab(0.2, 0.55, 0.2, s < 0 ? '#1d1a26' : '#ffffff', { raw: true }); d.position.set(s, 3.6, 0); cake.add(d); } } w.add(cake, C.cake, 0, -4);

  // things in the road
  if (C.gags.bed !== undefined) { const b = new THREE.Group(), bit = (bw: number, bh: number, bd: number, hex: string, x: number, y: number, z: number) => { const m = slab(bw, bh, bd, hex, { raw: true }); m.position.set(x, y, z); b.add(m); }; bit(4.4, 0.3, 10.6, '#8a5a3a', 0, 0, 0.4); bit(4.2, 0.4, 10.2, '#fffaf0', 0, 0.28, 0.4); for (let i = 0; i < 5; i++) bit(4.26, 0.42, 0.7, i % 2 ? '#e5342b' : '#2563d9', 0, 0.28, -1.6 + i * 1.6); bit(4.6, 2.2, 0.3, '#8a5a3a', 0, 0, -5.1); bit(1.6, 0.34, 1.1, '#f7a9b8', -1, 0.62, -4.2); bit(1.6, 0.34, 1.1, '#f7a9b8', 1, 0.62, -4.2); w.add(b, C.gags.bed, 0, 0); }
  let pants: THREE.Mesh | null = null; if (C.gags.wash !== undefined) { const q = C.gags.wash; for (const s of [-1, 1]) w.add(slab(0.22, 4.7, 0.22, '#8a6238', { raw: true }), q + s * 5, 0, -2.6); w.add(slab(10, 0.06, 0.06, '#fffaf0', { raw: true }), q, 4.5, -2.6); const vest = w.prop(VEST, 1.9, q - 3.1, 2.66, -2.55, { res: 160 }), sock = w.prop(SOCK, 1.5, q + 3.2, 3.06, -2.55, { res: 128 }); vest.sway = sock.sway = 0.06; pants = w.prop(PANTS, 2.1, q, 2.5, -2.5, { res: 256 }).mesh; }
  let cheese: THREE.Group | null = null; if (C.gags.cheese !== undefined) { cheese = new THREE.Group(); const wh = new THREE.Group(); wh.rotation.x = Math.PI / 2; wh.add(disc(1.7, 1, '#d8392f', 40)); const top = disc(1.5, 0.1, '#ffc83d', 40); top.position.y = 0.06; wh.add(top); for (const [a, d, q] of [[0.3, 0.9, 0.3], [1.7, 0.7, 0.2], [2.9, 1, 0.34], [4.2, 0.5, 0.24], [5.2, 1.05, 0.2]] as const) { const o = disc(q, 0.04, '#d9901c', 18); o.position.set(Math.cos(a) * d, 0.09, Math.sin(a) * d); wh.add(o); } wh.position.set(0, 0, 0.5); cheese.add(wh); w.add(cheese, C.end + 40, 1.7, 0); cheese.visible = false; }
  const ties = g.edition === 'legs' ? Array.from({ length: Math.floor(g.players.length / 2) + 1 }, () => { const m = slab(1, 0.2, 0.2, '#e5342b', { raw: true }); m.visible = false; return w.add(m, 0, 0, 0); }) : [];

  // a crate that says what it says
  const label = r.pick([['DO NOT', 'OPEN'], ['VERY CROSS', 'BIRD'], ['THIS SIDE', 'ANGRY'], ['NOT A', 'GOOSE'], ['KEEP', 'SHUT']]);
  const crate = new THREE.Group(); { const b = slab(3.2, 3, 2.4, '#c4935a', { raw: true }); crate.add(b); const l = poster(3, 1.9, (c, W, H) => { c.fillStyle = '#c4935a'; c.fillRect(0, 0, W, H); letter(c, label[0]!, W / 2, H * 0.28, W * 0.86, H * 0.46, { colour: '#a3201c' }); letter(c, label[1]!, W / 2, H * 0.74, W * 0.86, H * 0.52, { colour: '#a3201c' }); }, { depth: 0.05 }); l.position.set(0, 0.5, 1.23); crate.add(l); } w.add(crate, C.crate, 0, -5.4); const cy = r.range(-0.14, 0.14); crate.rotation.y = cy;

  // the duck pond
  for (const [p0, p1] of C.pond) {
    const water = slab(p1 - p0 + 0.3, 0.2, 12.4, '#5cc0dc', { raw: true }); water.castShadow = false; w.add(water, (p0 + p1) / 2, -0.3, 0.2);
    const rip: THREE.Mesh[] = []; for (let i = 0; i < 12; i++) { const m = new THREE.Mesh(new THREE.TorusGeometry(r.range(0.5, 1.1), 0.035, 5, 28), paint('#d9f4fb')); m.rotation.x = -Math.PI / 2; m.scale.y = 0.5; rip.push(w.add(m, r.range(p0 + 1.4, p1 - 1.4), -0.09, r.range(-5, 5.4))); }
    w.every((_, t) => { rip.forEach((m, i) => { const k = (t * 0.35 + i * 0.37) % 1; m.scale.set(0.3 + k, (0.3 + k) * 0.5, 1); }); });
    for (let i = 0; i < 7; i++) { const l = disc(r.range(0.4, 0.7), 0.05, '#5fae5a', 14); l.castShadow = false; w.add(l, r.range(p0 + 1, p1 - 1), -0.06, i % 2 ? r.range(4.4, 6) : r.range(-5.6, -4.6)); }
    for (let i = 0; i < 5; i++) { const d = w.prop(DUCK, r.range(0.9, 1.3), p0 + 2 + i * (p1 - p0) * 0.189, -0.25, i % 2 ? 5.4 : -5, { res: 128 }), dx = d.mesh.position.x; w.every((_, t) => { d.mesh.position.y = -0.3 + Math.sin(t * 2.2 + i * 2) * 0.09; d.mesh.position.x = dx + Math.sin(t * 0.5 + i) * 0.8; d.mesh.rotation.z = Math.sin(t * 2.2 + i) * 0.08; }); }
    for (let i = 0; i < 6; i++) w.prop(REED, r.range(1.8, 2.8), i < 3 ? p0 - 0.5 - i * 0.5 : p1 + 0.5 + (i - 3) * 0.5, 0, -6.3 - (i % 3) * 0.4).sway = 0.05;
    for (let i = 0; i < 4; i++) w.prop(TREE, r.range(4.6, 6.4), p0 + 1 + i * (p1 - p0) * 0.3, 0.1, -9 - (i % 2) * 1.4).sway = 0.02;
  }

  // the winning post, the judges and a grandstand
  const line = new THREE.Group(); line.add(chk(0)); { const post = slab(0.3, 5.4, 0.3, '#fffaf0', { raw: true }); post.position.set(0, 0, -6.1); line.add(post); for (let i = 0; i < 4; i++) { const b = slab(0.33, 0.6, 0.33, '#d8392f', { raw: true }); b.position.set(0, 0.5 + i * 1.25, -6.1); line.add(b); } const ring = disc(1.15, 0.2, '#d8392f', 32); ring.rotation.x = Math.PI / 2; ring.position.set(0, 6.2, -5.95); line.add(ring); const inn = disc(0.72, 0.1, '#fffaf0', 32); inn.rotation.x = Math.PI / 2; inn.position.set(0, 6.2, -5.88); line.add(inn); } w.add(line, C.end, 0, 0);
  crowd(w, 14, { x0: C.end - 8, x1: C.end + 10, z: -8.2, rows: 2, scale: 0.8 });
  w.add(sign(g.edition === 'back' ? 'Start' : 'Finish', 5.4, 1.8, { bg: TINT.red, colour: TINT.paper, font: FONT.show }), C.end + 5, 4.6, -9.8);
  const reg = w.extra(REGINALD, '#24305e'), dot = w.extra(DOT, '#f56fae'); reg.scale = 1.3; dot.scale = 1.2; reg.place(C.end + 5, 0, -5.2); dot.place(C.end + 7.6, 0, -5.2); reg.face = dot.face = -1; reg.mood = 'idle';

  // the snail and the goose
  const snail = w.extra(SNAIL, '#37a93c'); snail.legLen = 0.1; snail.scale = 0.95; snail.place(7, 0, 5.2);
  const goose = w.extra(GOOSE, '#ff8a1f'); goose.scale = 2; goose.place(-40, 0, 0); goose.visible = false; goose.mood = 'run';
  w.film(line, cake, crate, ...(pants ? [pants] : []), ...(cheese ? [cheese] : []), ...ties.slice(0, 12));
  // birds for the dizzy
  const proto = w.prop(BIRD, 0.42, 0, -20, 0, { res: 96 }), birds = Array.from({ length: 7 }, () => [0, 1, 2].map(() => { const m = new THREE.Mesh(proto.mesh.geometry, proto.mesh.material); m.visible = false; w.set.add(m); return m; }));
  return { pants, cheese, ties, goose, snail, bakers, reg, dot, cake, crate, line, birds, board };
}
