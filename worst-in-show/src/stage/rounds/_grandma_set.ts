import * as THREE from 'three';
import { DOT, REGINALD } from '../../content/cast';
import { Pen } from '../../content/sketch';
import type { Doodle } from '../../shared/doodle';
import type { Game } from '../game';
import type { Puppet } from '../world/puppet';
import { corrugated, cutShape, disc, FONT, letter, paint, poster, rope, sign, slab, TINT } from '../world/kit';
import { pic } from '../ui/hud';

/** Everything in Grandma's sitting room, including Grandma. The carpet runs from the door on the left to the tin on the right. */
export const DOOR = -10.4, TIN = 4.1, TIN_Z = 1.2, GX = 8.7, GZ = -1.6;

// ------------------------------------------------------------ drawings
const HEAD = new Pen(8, 71)
  // a magnificent cloud of lilac hair
  .oval(10, 210, 500, 400, 300, 250, 0, 1.1).oval(10, 190, 500, 330, 230, 190, 0, 1.1)
  .oval(0, 15, 215, 330, 100, 92).oval(0, 15, 330, 205, 105, 90).oval(0, 15, 500, 150, 115, 90).oval(0, 15, 670, 205, 105, 90).oval(0, 15, 785, 330, 100, 92).oval(0, 15, 165, 480, 80, 90).oval(0, 15, 835, 480, 80, 90)
  // the face
  .oval(12, 330, 500, 580, 130, 120, 0, 1.1).oval(12, 150, 500, 590, 215, 215, 0, 1.1).oval(0, 20, 500, 590, 292, 296)
  // rosy cheeks, two chins
  .dot(8, 100, 290, 690).dot(8, 100, 710, 690).line(0, 14, 400, 845, 500, 872, 600, 842)
  // curlers
  .line(8, 74, 280, 185, 400, 120).line(8, 74, 445, 82, 560, 82).line(8, 74, 610, 120, 725, 185).line(0, 9, 300, 145, 330, 205).line(0, 9, 352, 118, 380, 172).line(0, 9, 475, 48, 475, 118).line(0, 9, 530, 48, 530, 118).line(0, 9, 640, 172, 662, 112).line(0, 9, 690, 205, 712, 145).eyes([500, 560, 1]).done();
const FROCK = (() => {
  const p = new Pen(9, 72);
  p.line(7, 130, 420, 190, 300, 330, 200, 600, 175, 850).line(7, 130, 580, 190, 700, 330, 800, 600, 825, 850).line(7, 330, 500, 300, 480, 560).line(7, 300, 330, 560, 700, 560).line(7, 280, 270, 760, 730, 760).line(0, 20, 395, 140, 240, 330, 130, 620, 110, 905, 890, 905, 870, 620, 760, 330, 605, 140);
  for (const [x, y] of [[300, 420], [470, 520], [660, 440], [230, 610], [395, 660], [590, 650], [770, 620]] as const) p.dot(3, 62, x, y).dot(1, 26, x, y);
  // a shawl, with a brooch
  p.line(5, 100, 330, 215, 420, 330, 500, 400, 580, 330, 670, 215).line(0, 14, 290, 250, 395, 380, 500, 462, 605, 380, 710, 250).dot(3, 74, 500, 395).dot(1, 34, 500, 395);
  // tartan blanket
  p.line(1, 210, 180, 860, 820, 860).line(3, 22, 90, 820, 910, 820).line(3, 22, 90, 905, 910, 905).line(6, 22, 250, 765, 250, 965).line(6, 22, 500, 765, 500, 965).line(6, 22, 750, 765, 750, 965).line(0, 18, 75, 760, 925, 760, 940, 970, 60, 970, 75, 760);
  return p.eyes([500, 500, 1]).done();
})();
export const CAT_ASLEEP = new Pen(8, 73).oval(2, 170, 510, 660, 230, 90).oval(0, 20, 510, 660, 330, 175).oval(2, 120, 250, 610, 60, 55).oval(0, 20, 250, 610, 130, 120).line(0, 20, 150, 540, 140, 430, 230, 495).line(0, 20, 275, 492, 360, 430, 360, 545).line(0, 16, 175, 610, 205, 628, 232, 608).line(0, 16, 268, 608, 296, 628, 324, 608).line(1, 20, 240, 655, 258, 655).line(2, 60, 790, 790, 560, 850, 360, 815).line(0, 16, 830, 765, 600, 895, 330, 850).line(9, 26, 470, 505, 450, 590).line(9, 26, 570, 490, 560, 585).line(9, 26, 665, 510, 665, 600).eyes([500, 650, 1]).done();
export const CAT_AWAKE = new Pen(9, 74).oval(2, 170, 500, 640, 130, 120).oval(0, 20, 500, 640, 220, 210).line(0, 20, 330, 520, 290, 300, 430, 440).line(0, 20, 570, 440, 710, 300, 670, 520).line(0, 14, 330, 680, 160, 640).line(0, 14, 330, 710, 170, 740).line(0, 14, 670, 680, 840, 640).line(0, 14, 670, 710, 830, 740).oval(1, 50, 500, 735, 32, 30).line(9, 26, 440, 450, 450, 510).line(9, 26, 500, 440, 500, 505).line(9, 26, 560, 450, 550, 510).line(2, 46, 700, 760, 850, 600, 800, 420).eyes([425, 595, 72], [580, 595, 78]).done();

/** Lives in the clock and hates it there. */
export const CUCKOO = new Pen(9, 75).oval(5, 180, 500, 560, 130, 150).oval(0, 20, 500, 560, 220, 240).line(3, 70, 690, 470, 860, 520, 700, 580).line(0, 18, 690, 440, 890, 520, 690, 600).line(0, 14, 720, 520, 860, 520).line(1, 40, 440, 330, 400, 210).line(1, 40, 490, 320, 500, 180).line(1, 40, 540, 330, 600, 220).line(6, 60, 330, 640, 470, 700).eyes([440, 480, 78], [600, 470, 70]).done();
/** The same drawing in other colours: she has a sister. */
const again = (d: Doodle, swap: Record<number, number>): Doodle => ({ s: d.s.map(k => ({ ...k, c: k.w === 100 && k.c === 8 ? 8 : swap[k.c] ?? k.c })), e: d.e });

// ------------------------------------------------------------ fewer, bigger pieces
let glaze: THREE.MeshStandardMaterial | null = null;
/**
 * Glue everything below `root` that never moves into a few big meshes: one for all the paint (colours live in the corners),
 * one for bare cardboard and one for each printed poster. Anything marked `userData.live` is left alone.
 * With `solo` even the cardboard edges are painted, so a small thing costs a single draw call.
 */
export function bake<T extends THREE.Object3D>(root: T, solo = false): T {
  if (!glaze) { glaze = paint('#ffffff').clone(); glaze.vertexColors = true; glaze.userData.keep = true; }
  const card = corrugated(), found: THREE.Mesh[] = [], walk = (o: THREE.Object3D) => { for (const c of o.children) { if (c.userData.live) continue; if ((c as THREE.Mesh).isMesh) found.push(c as THREE.Mesh); walk(c); } };
  root.updateMatrixWorld(true); walk(root); const inv = root.matrixWorld.clone().invert(), M = new THREE.Matrix4(), tan = new THREE.Color('#c89a62');
  const piles = new Map<string, { mat: THREE.Material; cast: boolean; take: boolean; p: number[]; n: number[]; u: number[]; c: number[] }>();
  for (const m of found) {
    const src = m.geometry.index ? m.geometry.toNonIndexed() : m.geometry.clone(); src.applyMatrix4(M.multiplyMatrices(inv, m.matrixWorld));
    const P = src.attributes.position!.array, N = src.attributes.normal!.array, U = src.attributes.uv!.array, C = src.attributes.color?.array, mats = Array.isArray(m.material) ? m.material : [m.material], total = P.length / 3, groups = Array.isArray(m.material) && src.groups.length ? src.groups : [{ start: 0, count: total, materialIndex: 0 }];
    for (const g of groups) {
      const mat = mats[g.materialIndex ?? 0] as THREE.MeshStandardMaterial, edge = mat === card, plain = (mat.userData.keep && !edge) || (edge && solo), key = (plain ? 'paint' : mat.uuid) + m.castShadow + m.receiveShadow, col = edge ? tan : mat.color;
      let q = piles.get(key); if (!q) piles.set(key, (q = { mat: plain ? glaze : mat, cast: m.castShadow, take: m.receiveShadow, p: [], n: [], u: [], c: [] }));
      for (let i = g.start; i < Math.min(total, g.start + g.count); i++) { q.p.push(P[i * 3]!, P[i * 3 + 1]!, P[i * 3 + 2]!); q.n.push(N[i * 3]!, N[i * 3 + 1]!, N[i * 3 + 2]!); q.u.push(U[i * 2]!, U[i * 2 + 1]!); if (plain) { if (C && mat === glaze) q.c.push(C[i * 3]!, C[i * 3 + 1]!, C[i * 3 + 2]!); else q.c.push(col.r, col.g, col.b); } }
    }
    src.dispose(); m.geometry.dispose();
  }
  for (const m of found) m.removeFromParent();
  for (const q of piles.values()) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(q.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(q.n, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(q.u, 2)); if (q.c.length) g.setAttribute('color', new THREE.Float32BufferAttribute(q.c, 3)); const m = new THREE.Mesh(g, q.mat); m.castShadow = q.cast; m.receiveShadow = q.take; root.add(m); }
  return root;
}
const live = <T extends THREE.Object3D>(o: T): T => { o.userData.live = true; return o; };

// ------------------------------------------------------------ small things
export function slipper(k = 1, a = '#e2447e', b = '#ffd9e6'): THREE.Group {
  const g = new THREE.Group();
  const sole = cutShape([-0.8, -0.3, 0.85, -0.3, 0.92, -0.16, -0.84, -0.16], 0.5, '#8a5236'), top = cutShape([-0.1, -0.16, 0.9, -0.16, 0.92, 0.08, 0.7, 0.32, 0.38, 0.42, 0.08, 0.34], 0.5, a), back = cutShape([-0.84, -0.16, -0.62, -0.16, -0.66, 0.06, -0.86, 0.08], 0.5, a);
  for (const m of [sole, top, back]) { m.position.z = -0.25; g.add(m); }
  for (const [x, y, r] of [[0.42, 0.46, 0.2], [0.28, 0.4, 0.15], [0.56, 0.4, 0.15]] as const) { const p = new THREE.Mesh(new THREE.IcosahedronGeometry(r, 1), paint(b)); p.position.set(x, y, 0); p.castShadow = true; g.add(p); }
  bake(g, true); g.scale.setScalar(k); return g;
}
export function duck(): THREE.Group {
  const g = new THREE.Group(), y = paint('#ffd21f', 0.5), ball = (r: number, px: number, py: number, m = y, sx = 1) => { const o = new THREE.Mesh(new THREE.SphereGeometry(r, 14, 10), m); o.position.set(px, py, 0); o.scale.x = sx; o.castShadow = true; g.add(o); return o; };
  ball(0.34, 0, 0.3, y, 1.25); ball(0.24, 0.24, 0.74); const beak = new THREE.Mesh(new THREE.ConeGeometry(0.1, 0.26, 10), paint('#ff7f1f', 0.5)); beak.rotation.z = -Math.PI / 2; beak.position.set(0.54, 0.7, 0); g.add(beak);
  const e = ball(0.05, 0.34, 0.82, paint(TINT.ink)); e.position.z = 0.19; return bake(g, true);
}
export function wool(hex: string): THREE.Group { const g = new THREE.Group(), b = new THREE.Mesh(new THREE.SphereGeometry(0.34, 14, 10), paint(hex)); b.castShadow = true; g.add(b); for (let i = 0; i < 4; i++) { const t = new THREE.Mesh(new THREE.TorusGeometry(0.335, 0.028, 5, 20), paint(TINT.paper)); t.rotation.set(i * 0.8, i * 1.1, 0); g.add(t); } return bake(g, true); }

/** What you quickly put on your head when an enormous lady is looking for you. Origin at the bottom. */
export function disguise(kind: number): THREE.Group {
  const g = new THREE.Group(), add = (geo: THREE.BufferGeometry, hex: string, y: number, x = 0, z = 0) => { const m = new THREE.Mesh(geo, paint(hex)); m.position.set(x, y, z); m.castShadow = true; g.add(m); return m; };
  if (kind === 0) { add(new THREE.CylinderGeometry(0.42, 0.86, 0.95, 20), '#ffe9a8', 0.42); add(new THREE.CylinderGeometry(0.87, 0.89, 0.13, 20), '#d8392f', 0); add(new THREE.CylinderGeometry(0.43, 0.44, 0.1, 20), '#d8392f', 0.86); }
  else if (kind === 1) { add(new THREE.CylinderGeometry(0.62, 0.45, 0.6, 18), '#c8603a', 0.3); add(new THREE.CylinderGeometry(0.7, 0.7, 0.16, 18), '#d97748', 0.62); for (let i = 0; i < 5; i++) { const l = add(new THREE.SphereGeometry(0.3, 8, 6), i % 2 ? '#3f9b4c' : '#5cbb5f', 1.05 + (i % 2) * 0.22, (i - 2) * 0.24); l.scale.set(0.55, 1.5, 0.4); l.rotation.z = -(i - 2) * 0.32; } }
  else if (kind === 2) { const c = add(new THREE.SphereGeometry(0.82, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2), '#2f9b9b', 0); c.scale.y = 1.1; for (let i = 1; i < 3; i++) { const r = add(new THREE.TorusGeometry(0.82 * Math.cos(i * 0.42), 0.06, 6, 26), '#fff0d0', 0.9 * Math.sin(i * 0.42)); r.rotation.x = Math.PI / 2; } add(new THREE.IcosahedronGeometry(0.2, 1), '#ffc61a', 1); }
  else if (kind === 3) { add(new THREE.CylinderGeometry(0.5, 0.72, 0.9, 18), '#8fa3b5', 0.42); add(new THREE.TorusGeometry(0.72, 0.05, 6, 24), '#6d7f90', 0).rotation.x = Math.PI / 2; add(new THREE.TorusGeometry(0.46, 0.035, 6, 20, Math.PI), '#4a4a57', 0.86); }
  else { const cols = ['#d8392f', '#2563d9', '#f5b52e']; cols.forEach((c, i) => { const b = add(new THREE.BoxGeometry(1.45 - i * 0.14, 0.26, 0.85), c, 0.14 + i * 0.28, (i % 2) * 0.1 - 0.05); b.rotation.y = (i - 1) * 0.16; const q = add(new THREE.BoxGeometry(1.36 - i * 0.14, 0.17, 0.87), '#fffaf0', 0.14 + i * 0.28, (i % 2) * 0.1 - 0.05); q.rotation.y = (i - 1) * 0.16; }); }
  return bake(g, true);
}

// ------------------------------------------------------------ the lady herself
/**
 * Her pose is kept as numbers on two invisible puppets, because the replay tape remembers every puppet:
 * that way the slow motion replay shows her, her arm and her slippers too.
 */
export interface Gran {
  /** x left eye open, y right eye open, z crossness, spin arm angle, scale mouth: 1 snore, 2 tight, 3 aaah, 4 teeth, 5 smile */ a: Puppet;
  /** x where she looks on the carpet, y beam 0..1, z head push, spin head tilt */ b: Puppet;
  mouth(out: THREE.Vector3): THREE.Vector3; top(out: THREE.Vector3): THREE.Vector3;
  /** where her throwing hand is when her arm stands like that. Worked out, not measured, because it decides how long a slipper is in the air */ hand(out: THREE.Vector3, spin: number): THREE.Vector3;
  /** about how high her hair is */ crown: number;
  /** a poke in the head */ bonk(): void; pop(): void; holding: boolean; breath: number;
  /** her nose bubble, blown up to this size instead of the usual one */ bub: number;
}
export interface Room { /** the owner of the tin first, then perhaps her sister */ grans: Gran[]; lid: THREE.Object3D; tin: THREE.Object3D; medal: THREE.Object3D; cuckoo: Puppet; /** make the clock tremble */ rattle(secs: number): void }
interface Look { x: number; z: number; k: number; chair: string; dark: string; head: Doodle; frock: Doodle; sleeve: string; rim: string; /** knees that cannot keep still */ jumpy?: boolean }
export const REST = 3.95, COCK = 2.15, THROWN = 3.3;

export function room(g: Game): Room {
  const w = g.world, r = g.rng, n = 26, two = g.edition === 'two', coffee = g.edition === 'coffee', disco = g.edition === 'disco';
  // floorboards
  for (let i = 0; i < n; i++) { const p = slab(1.86, 0.4, 30, ['#6f4433', '#7a4c38', '#66402f'][i % 3]!, { raw: true }); p.castShadow = false; w.add(p, (i - n / 2) * 1.9, -0.42, 4); }
  // the carpet: everything happens on this
  const rug = poster(17.6, 10.6, (c, W, H) => {
    c.fillStyle = '#9c2c46'; c.fillRect(0, 0, W, H); const L = (q: number, col: string, lw: number) => { c.strokeStyle = col; c.lineWidth = lw; c.strokeRect(q, q, W - q * 2, H - q * 2); };
    L(16, '#f0c35a', 14); L(44, '#24305e', 26); L(66, '#f0c35a', 6);
    c.save(); c.beginPath(); c.rect(80, 80, W - 160, H - 160); c.clip(); for (let y = 0; y < 6; y++) for (let x = 0; x < 11; x++) { const X = 130 + x * 108 + (y % 2) * 54, Y = 110 + y * 92; c.fillStyle = (x + y) % 2 ? '#b84058' : '#86243c'; c.beginPath(); c.moveTo(X, Y - 42); c.lineTo(X + 50, Y); c.lineTo(X, Y + 42); c.lineTo(X - 50, Y); c.fill(); c.fillStyle = '#e9a95a'; c.beginPath(); c.arc(X, Y, 7, 0, 7); c.fill(); } c.restore();
  }, { px: 70, depth: 0.08 }); rug.rotation.x = -Math.PI / 2; rug.castShadow = false; w.add(rug, -2.9, 0.0, 5.6);
  for (const x of [-11.9, 6.1]) { const f = new THREE.Group(); for (let i = 0; i < 26; i++) { const t = slab(0.36, 0.05, 0.16, '#f3dda6', { raw: true }); t.position.z = -4.7 + i * 0.4; t.rotation.y = Math.sin(i * 7) * 0.2; f.add(t); } w.add(f, x, 0, 0); }
  // wallpaper that nobody has dared to mention
  const wall = poster(46, 19, (c, W, H) => { for (let i = 0; i < 46; i++) { c.fillStyle = i % 2 ? (coffee ? '#e0a84e' : two ? '#5a3557' : '#323d68') : coffee ? '#e9b861' : two ? '#663d62' : '#394674'; c.fillRect((i * W) / 46, 0, W / 46 + 1, H); } for (let y = 0; y < 9; y++) for (let x = 0; x < 23; x++) { const X = ((x + 0.5) * W) / 23, Y = ((y + (x % 2) * 0.5) * H) / 9; c.fillStyle = coffee ? '#fff0c9' : two ? '#8f5a86' : '#5a69a0'; for (let k = 0; k < 5; k++) { c.beginPath(); c.arc(X + Math.cos(k * 1.257) * 7, Y + Math.sin(k * 1.257) * 7, 5, 0, 7); c.fill(); } c.fillStyle = coffee ? '#d8542f' : '#c294a6'; c.beginPath(); c.arc(X, Y, 4.5, 0, 7); c.fill(); } }, { px: 26 }); wall.castShadow = false; w.add(wall, 0, -0.2, -7.4);
  w.add(slab(46, 1.1, 0.3, '#e8dcc6', { raw: true }), 0, 0, -7.1);

  // the door, open a crack, with the light of the hall behind it
  const door = new THREE.Group(); door.add(poster(4.6, 8.2, (c, W, H) => { const q = c.createLinearGradient(0, 0, W, 0); q.addColorStop(0, '#ffd98a'); q.addColorStop(1, '#fff3c4'); c.fillStyle = q; c.fillRect(0, 0, W, H); }, { px: 30 }));
  for (const x of [-2.5, 2.5]) { const s = slab(0.5, 8.6, 0.5, '#efe5d2', { raw: true }); s.position.set(x, 0, 0.1); door.add(s); } const top = slab(5.9, 0.6, 0.6, '#efe5d2', { raw: true }); top.position.set(0, 8.2, 0.1); door.add(top);
  const leaf = new THREE.Group(), lf = slab(4.3, 8, 0.25, '#7b9a6b'); lf.position.x = -2.15; leaf.add(lf); for (const y of [1, 4.4]) { const q = slab(2.9, 2.6, 0.1, '#6a895b', { raw: true }); q.position.set(-2.15, y, 0.16); leaf.add(q); } const knob = new THREE.Mesh(new THREE.SphereGeometry(0.22, 14, 10), paint(TINT.gold, 0.4)); knob.position.set(-3.8, 3.9, 0.35); leaf.add(knob); leaf.position.set(2.25, 0, 0.35); leaf.rotation.y = 1.2; door.add(leaf); w.add(door, -13.2, 0, -7);

  // a clock that has seen things
  const clock = new THREE.Group(), cs = slab(2.2, 8.2, 0.9, '#8a4f2c'); clock.add(cs); const hood = cutShape([-1.35, 0, 1.35, 0, 1.35, 0.5, 0, 1.5, -1.35, 0.5], 1, '#74401f'); hood.position.set(0, 8.2, -0.5); clock.add(hood);
  const face = poster(1.7, 1.7, (c, W, H) => { c.fillStyle = '#8a4f2c'; c.fillRect(0, 0, W, H); c.fillStyle = '#fff6df'; c.beginPath(); c.arc(W / 2, H / 2, W * 0.47, 0, 7); c.fill(); c.fillStyle = TINT.ink; for (let i = 0; i < 12; i++) { c.beginPath(); c.arc(W / 2 + Math.sin(i * 0.5236) * W * 0.38, H / 2 - Math.cos(i * 0.5236) * W * 0.38, i % 3 ? 4 : 8, 0, 7); c.fill(); } }, { px: 120, depth: 0.05 }); face.position.set(0, 6, 0.48); clock.add(face);
  const hands = [0.62, 0.42].map((l, i) => { const m = new THREE.Group(), b = slab(0.09 + i * 0.03, l, 0.03, TINT.ink, { raw: true }); m.add(b); m.position.set(0, 6.85, 0.56 + i * 0.03); clock.add(live(m)); return m; }); hands[0]!.rotation.z = 0.1; hands[1]!.rotation.z = 0.02;
  const pane = slab(1.4, 4.3, 0.05, '#2b1a18', { raw: true }); pane.position.set(0, 1, 0.45); clock.add(pane);
  const pend = new THREE.Group(), stick = slab(0.08, 2.9, 0.04, TINT.gold, { raw: true }); stick.position.y = -2.9; pend.add(stick); const bob = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.38, 0.08, 24), paint(TINT.gold, 0.4)); bob.rotation.x = Math.PI / 2; bob.position.y = -2.9; pend.add(bob); bake(pend, true); pend.position.set(0, 5, 0.52); clock.add(live(pend)); bake(clock); w.add(live(clock), -8.4, 0, -6.4); let rattling = 0; w.every((dt, t) => { pend.rotation.z = Math.sin(t * 3.1) * 0.13; hands[0]!.rotation.z = -t * (coffee ? 2.4 : 0.06); rattling = Math.max(0, rattling - dt); clock.rotation.z = rattling ? Math.sin(t * 47) * 0.028 : 0; clock.position.y = rattling ? Math.abs(Math.sin(t * 31)) * 0.14 : 0; });
  const cuckoo = w.extra(CUCKOO, '#e5342b'); cuckoo.visible = false; cuckoo.scale = 1.55; cuckoo.place(-8.4, 7.4, -6.2);

  // the fire, nearly out
  const fp = new THREE.Group(); for (const x of [-2.6, 2.6]) { const s = slab(1.1, 4.3, 1.2, '#cdbfae'); s.position.x = x; fp.add(s); } const hole = slab(4.2, 4.2, 0.2, '#241318', { raw: true }); hole.position.z = -0.3; fp.add(hole); const lint = slab(6.3, 0.9, 1.25, '#d9ccba'); lint.position.y = 3.7; fp.add(lint); const shelf = slab(7.4, 0.34, 1.8, '#8a4f2c'); shelf.position.y = 4.6; fp.add(shelf);
  const flames = [0, 1, 2, 3].map(i => { const f = cutShape([-0.5, 0, 0.5, 0, 0.58, 0.6, 0.15, 1.7, -0.1, 1, -0.45, 1.3, -0.6, 0.5], 0.06, ['#ff7f1f', '#ffc61a', '#e5342b', '#ff9d2e'][i]!); (f.material as THREE.Material[])[0] = new THREE.MeshBasicMaterial({ color: ['#ff7f1f', '#ffc61a', '#e5342b', '#ff9d2e'][i]! }); f.position.set(-1.1 + i * 0.72, 0.5, 0.1 + (i % 2) * 0.2); f.castShadow = false; fp.add(live(f)); return f; });
  for (let i = 0; i < 3; i++) { const l = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 2.8, 10), paint('#5b3524')); l.rotation.z = Math.PI / 2 + (i - 1) * 0.1; l.position.set(0, 0.25 + (i % 2) * 0.3, 0.4 - i * 0.2); fp.add(l); } if (!two) w.add(fp, -2.2, 0, -6.5);
  const glow = new THREE.PointLight('#ff8a3c', 60, 17, 1.6); w.add(glow, -2.2, two ? 7 : 1.7, two ? 3 : -4.2);
  w.every((_, t) => { flames.forEach((f, i) => { f.scale.set(1 + Math.sin(t * 9 + i * 2) * 0.12, 0.85 + Math.sin(t * 7 + i * 1.9) * 0.25, 1); }); glow.intensity = (disco ? 0.35 : 1) * 58 + Math.sin(t * 11) * 9 + Math.sin(t * 17.3) * 7; });
  // the judges, disguised as ornaments
  const reg = w.extra(REGINALD, '#24305e'), dot = w.extra(DOT, '#f56fae'); reg.scale = dot.scale = 0.86; if (two) { reg.place(-5.25, 3.16, -4.6); dot.place(0.05, 3.16, -4.6); } else { reg.place(-4.7, 4.94, -6.1); dot.place(0.4, 4.94, -6.1); } reg.mood = dot.mood = 'sit'; dot.face = 1;
  // family photographs: tonight's own relatives
  const kin = r.shuffle(g.people).slice(0, two ? 3 : 5), spots: [number, number, number][] = two ? [[-6.1, 8.7, 2.1], [2.3, 8.4, 2.4], [2.4, 5.5, 1.9]] : [[-5.6, 8.4, 2.3], [-2.2, 7.7, 2.7], [1.3, 8.6, 2.2], [3.4, 5.6, 1.9], [-5.9, 5.9, 1.7]];
  const frames = kin.map((p, i) => { const [x, y, s] = spots[i]!; const f = poster(s, s, (c, W, H) => { c.fillStyle = '#d79a1c'; c.fillRect(0, 0, W, H); c.fillStyle = '#8b5f10'; c.fillRect(W * 0.07, H * 0.07, W * 0.86, H * 0.86); c.fillStyle = ['#cfe6dc', '#f3d8c2', '#d9d4ee', '#f7e7b0', '#cfe3f2'][i]!; c.fillRect(W * 0.1, H * 0.1, W * 0.8, H * 0.8); const im = pic(p.look ?? p.d, 200), k = Math.min((W * 0.66) / im.width, (H * 0.66) / im.height); c.drawImage(im, W / 2 - (im.width * k) / 2, H * 0.52 - (im.height * k) / 2, im.width * k, im.height * k); }, { px: 90 }); f.rotation.z = Math.sin(i * 5) * 0.05; w.add(f, x, y, -7.2); return f; }); void frames;

  // ---- the lady of the house, and on some nights her sister
  const grans = [lady(g, { x: GX, z: GZ, k: 1, chair: coffee ? '#c8503a' : '#3f8f7f', dark: coffee ? '#a63f2d' : '#2f7567', head: HEAD, frock: FROCK, sleeve: '#8a3fd1', rim: '#c0232f', jumpy: coffee })];
  if (two) grans.push(lady(g, { x: -2.6, z: -5, k: 0.74, chair: '#d09a35', dark: '#a87620', head: again(HEAD, { 10: 3, 8: 5 }), frock: again(FROCK, { 7: 4, 3: 8, 5: 6 }), sleeve: '#37a93c', rim: '#2f56d8' }));
  const warm = new THREE.PointLight('#ffcf8a', 120, 26, 1.5); w.add(warm, 11.4, 11, 9);
  const lp = new THREE.Group(), pole = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 9, 10), paint('#5b3524')); pole.position.y = 4.5; lp.add(pole); const sh = new THREE.Mesh(new THREE.CylinderGeometry(0.8, 1.7, 1.8, 24, 1, true), new THREE.MeshStandardMaterial({ color: '#ffdf9e', emissive: '#ffb347', emissiveIntensity: 0.65, side: THREE.DoubleSide })); sh.position.y = 9.4; lp.add(sh); w.add(lp, 13.6, 0, -3.4);

  const fill = new THREE.HemisphereLight('#ffe9cf', '#8a5a5a', 1.15); w.set.add(fill);
  // ---- the prize, on its stool
  const stool = new THREE.Group(); const cu = disc(1.35, 0.5, '#d8a13a', 36); cu.position.y = 0.95; stool.add(cu); for (let i = 0; i < 3; i++) { const l = slab(0.24, 0.5, 0.24, '#5b3524', { raw: true }); l.position.set(Math.cos(i * 2.1 + 0.5) * 0.9, 0, Math.sin(i * 2.1 + 0.5) * 0.9); stool.add(l); } w.add(stool, TIN, 0, TIN_Z);
  const tin = new THREE.Group(), tb = new THREE.Mesh(new THREE.CylinderGeometry(1.05, 1.05, 0.95, 40), paint('#2563d9', 0.35)); tb.position.y = 0.48; tb.castShadow = tb.receiveShadow = true; tin.add(tb); const lab = poster(1.7, 0.62, (c, W, H) => { c.fillStyle = '#fff6df'; c.fillRect(0, 0, W, H); letter(c, 'Biscuits', W / 2, H * 0.52, W * 0.9, H * 0.8, { font: FONT.show, weight: 400, colour: '#1c3f94' }); }, { px: 160, depth: 0.04 }); lab.position.set(0, 0.14, 1.06); tin.add(lab);
  const lid = new THREE.Group(), l0 = new THREE.Mesh(new THREE.CylinderGeometry(1.13, 1.13, 0.26, 40), paint('#3f7cf0', 0.35)); l0.castShadow = true; lid.add(l0); const l1 = new THREE.Mesh(new THREE.CylinderGeometry(0.72, 0.72, 0.05, 30), paint('#f5b52e', 0.4)); l1.position.y = 0.15; lid.add(l1); bake(lid, true); lid.position.y = 1.05; tin.add(live(lid)); bake(tin); live(tin); w.add(tin, TIN, 0.96, TIN_Z);
  // ammunition
  const heap = new THREE.Group(); for (let i = 0; i < 8; i++) { const s = slipper(0.85, ['#e2447e', '#3f7fc4', '#8a3fd1', '#f28a2e'][i % 4]!); s.position.set((i % 4) * 0.75 - 1.1, 0.3 + Math.floor(i / 4) * 0.55, (i % 2) * 0.6); s.rotation.set(0, i * 1.9, i % 3 ? 0.2 : -0.3); heap.add(s); } const sg = sign('Spares', 2, 0.8, { bg: '#fff6df' }); sg.position.set(0, 0, 1.2); sg.rotation.x = -0.15; heap.add(sg); w.add(heap, 12.6, 0, 2.2);

  const medal = goldButton(); medal.visible = false; live(medal); w.set.add(medal);
  if (coffee) cups(w, r.range(0, 9)); if (disco) ball(w);
  bake(w.set);
  // the room holds its light back while one of them is looking
  w.every(() => { const on = Math.max(...grans.map(q => q.b.y)); warm.intensity = (120 - on * 60) * (disco ? 0.25 : coffee ? 1.25 : 1); fill.intensity = (1.15 - on * 0.5) * (disco ? 0.16 : coffee ? 1.35 : 1); });
  return { grans, lid, tin, medal, cuckoo, rattle: q => { rattling = q; } };
}

/** The best button in the tin, about as big as whoever wins it. Faces the camera, origin in the middle. */
function goldButton(): THREE.Group {
  const o = new THREE.Group(), put = (r0: number, d: number, hex: string, x = 0, y = 0, z = 0) => { const m = new THREE.Mesh(new THREE.CylinderGeometry(r0, r0, d, r0 > 1 ? 48 : 18), paint(hex, 0.35)); m.rotation.x = Math.PI / 2; m.position.set(x, y, z); m.castShadow = true; o.add(m); };
  put(2, 0.3, '#f5b52e'); const rim = new THREE.Mesh(new THREE.TorusGeometry(1.86, 0.2, 10, 48), paint('#ffd34d', 0.35)); rim.position.z = 0.14; o.add(rim); put(1.25, 0.06, '#e09a17', 0, 0, 0.16);
  for (const [x, y] of [[-0.45, 0.45], [0.45, 0.45], [-0.45, -0.45], [0.45, -0.45]] as const) put(0.24, 0.05, '#5b3524', x, y, 0.18);
  return bake(o, true);
}
/** Coffee edition: the evidence, stacked beside her chair, and one cup big enough to bathe in. */
function cups(w: Game['world'], turn: number) {
  const mug = (hex: string, k: number) => { const o = new THREE.Group(), b = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.52, 1, 22), paint(hex, 0.5)); b.position.y = 0.5; o.add(b); const c = new THREE.Mesh(new THREE.CylinderGeometry(0.54, 0.54, 0.04, 20), paint('#4a2413', 0.4)); c.position.y = 1; o.add(c); const e = new THREE.Mesh(new THREE.TorusGeometry(0.3, 0.09, 8, 18), paint(hex, 0.5)); e.position.set(-0.68, 0.5, 0); o.add(e); b.castShadow = true; o.scale.setScalar(k); return o; };
  const cols = ['#fffaf0', '#e5342b', '#2563d9', '#ffc61a', '#23994a']; let y = 0;
  for (let i = 0; i < 6; i++) { const m = mug(cols[i % 5]!, 1.15); m.rotation.y = turn + i * 1.3; w.add(m, 12.6 + Math.sin(i * 2.3) * 0.22, y, 1.4); y += 1.08; }
  const big = mug('#fffaf0', 1.9); w.add(big, GX + 3.6, 4.3, GZ + 0.6);
  let next = 0; w.every((_, t) => { if (t < next) return; next = t + 0.22; w.bits.burst('puff', GX + 3.6, 6.4, GZ + 0.7, 1, { speed: 0.3, up: 1.7, size: 0.4, life: 1.5, gravity: -0.3, drag: 0.4, colours: ['#fffaf0'] }); });
}
/** Disco edition: a mirror ball on a string, and its freckles wandering over the walls. */
function ball(w: Game['world']) {
  const o = new THREE.Group(), geo = new THREE.IcosahedronGeometry(1.15, 3), c = new THREE.Color(), n = geo.attributes.position!.count, col = new Float32Array(n * 3); for (let i = 0; i < n; i += 3) { c.set(['#ffffff', '#8fa3b5', '#cfd8ff', '#f3a5d5', '#7fe0ff'][(i * 7) % 5]!); for (let k = 0; k < 3; k++) col.set([c.r, c.g, c.b], (i + k) * 3); } geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  o.add(new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ vertexColors: true }))); const s = slab(0.06, 6, 0.06, '#cfd8ff', { raw: true }); s.position.y = 1; o.add(s); w.add(live(o), -1.6, 9.5, 0.5);
  const N = 54, dots = new THREE.InstancedMesh(new THREE.CircleGeometry(0.3, 14), new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false }), N), d = new THREE.Object3D(); dots.frustumCulled = false; for (let i = 0; i < N; i++) dots.setColorAt(i, c.set(['#ff5fb0', '#5fd0ff', '#ffe45c', '#8dff9a', '#c99bff'][i % 5]!)); w.set.add(live(dots));
  w.every((_, t) => { o.rotation.y = t * 0.9; for (let i = 0; i < N; i++) { const a = (i * 2.399 + t * 0.22) % 6.283, x = -1.6 + (a / 6.283 - 0.5) * 34, y = 1 + ((i * 3.71) % 11); d.position.set(x, y, -6.85); d.rotation.set(0, 0, 0); d.scale.set(1.25, 0.8 + (i % 3) * 0.25, 1); d.updateMatrix(); dots.setMatrixAt(i, d.matrix); } dots.instanceMatrix.needsUpdate = true; });
}
/** Disco edition: everybody's shoes light up the carpet in their own colour while they walk. `lit(i)` is 0 to 1. */
export function shoeLights(w: Game['world'], who: { c: string; at(o: { x: number; y: number; z: number }): number }[]) {
  const cv = document.createElement('canvas'); cv.width = cv.height = 128; const c = cv.getContext('2d')!, q = c.createRadialGradient(64, 64, 0, 64, 64, 64); q.addColorStop(0, '#fff'); q.addColorStop(0.35, '#999'); q.addColorStop(1, '#000'); c.fillStyle = q; c.fillRect(0, 0, 128, 128);
  const map = new THREE.CanvasTexture(cv), make = (o: number) => { const m = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map, transparent: true, opacity: o, blending: THREE.AdditiveBlending, depthWrite: false }), who.length); m.frustumCulled = false; w.set.add(live(m)); return m; }, floor = make(0.85), halo = make(0.3), d = new THREE.Object3D(), at = { x: 0, y: 0, z: 0 }, col = new THREE.Color();
  who.forEach((p, i) => { col.set(p.c); const l = col.r * 0.3 + col.g * 0.6 + col.b * 0.1; col.lerp(new THREE.Color('#ffffff'), l < 0.15 ? 0.35 : 0.08); floor.setColorAt(i, col); halo.setColorAt(i, col); });
  w.every((_, t) => { who.forEach((p, i) => { const k = p.at(at) * (1 + Math.sin(t * 16 + i) * 0.12); d.position.set(at.x, 0.13 + (i % 7) * 0.004, at.z); d.rotation.set(-Math.PI / 2, 0, 0); d.scale.set(3.9 * k, 3 * k, 1); d.updateMatrix(); floor.setMatrixAt(i, d.matrix); d.position.set(at.x, at.y + 0.6, at.z - 0.4); d.rotation.set(0, 0, 0); d.scale.set(3.6 * k, 3.2 * k, 1); d.updateMatrix(); halo.setMatrixAt(i, d.matrix); }); floor.instanceMatrix.needsUpdate = halo.instanceMatrix.needsUpdate = true; });
}

/** An armchair with an athlete in it. Her pose lives in `a` and `b`. */
function lady(g: Game, L: Look): Gran {
  const w = g.world;
  // ---- the armchair
  const G = new THREE.Group(); w.add(G, L.x, 0, L.z); G.scale.setScalar(L.k);
  const red = L.chair, dark = L.dark, bk: number[] = []; for (let i = 0; i <= 20; i++) { const a = Math.PI - (i / 20) * Math.PI; bk.push(Math.cos(a) * 4.1, 6.6 + Math.sin(a) * 2.6); } bk.push(3.7, 0.5, -3.7, 0.5); const back = cutShape(bk, 1.1, red); back.position.z = -2.2; G.add(back);
  for (let y = 0; y < 3; y++) for (let x = -2; x <= 2; x++) { const b = new THREE.Mesh(new THREE.SphereGeometry(0.17, 10, 8), paint(TINT.gold)); b.position.set(x * 1.4 + (y % 2) * 0.7 - 0.35, 5.7 + y * 1.1, -1.05); G.add(b); }
  const seat = slab(6.4, 2.2, 4, dark); seat.position.set(0, 0.35, -0.2); G.add(seat);
  for (const s of [-1, 1]) { const a = new THREE.Mesh(new THREE.CylinderGeometry(0.85, 0.85, 4.2, 22), paint(red)); a.rotation.x = Math.PI / 2; a.position.set(s * 3.6, 3.5, 0.2); a.castShadow = a.receiveShadow = true; G.add(a); const f = slab(1.4, 3.3, 4, red); f.position.set(s * 3.6, 0.3, 0.2); G.add(f); const c = new THREE.Mesh(new THREE.CircleGeometry(0.6, 22), paint(dark)); c.position.set(s * 3.6, 3.5, 2.32); G.add(c); }
  // ---- her
  const frock = w.prop(L.frock, 5.5, 0, 0, 0, { res: 420 }); G.add(live(frock.mesh)); frock.mesh.position.set(0, 1.5, 1.4);
  const legs = new THREE.Group(); G.add(legs); if (L.jumpy) live(legs);
  for (const s of [-1, 1]) { const leg = rope([[s * 1.2, 2.2, 1.6], [s * 1.35, 1.5, 2.9], [s * 1.3, 0.5, 3.0]], 0.36, '#f3c79c'); legs.add(leg); for (let i = 0; i < 2; i++) { const st = new THREE.Mesh(new THREE.TorusGeometry(0.35, 0.09, 8, 18), paint(i ? '#e5342b' : '#fffaf0')); st.rotation.x = Math.PI / 2; st.position.set(s * 1.31, 0.72 + i * 0.24, 3.0); legs.add(st); } const sl = slipper(1.15); sl.rotation.y = -Math.PI / 2 + s * -0.35 + Math.PI; sl.position.set(s * 1.4, 0.4, 3.2); legs.add(sl); } if (L.jumpy) bake(legs, true);
  const armR = new THREE.Group(); armR.add(rope([[2.1, 5.2, 1.5], [3.5, 4.8, 1.9], [3.7, 4.5, 2.2]], 0.5, L.sleeve)); const hr = new THREE.Mesh(new THREE.SphereGeometry(0.62, 16, 12), paint('#f3c79c')); hr.position.set(3.7, 4.45, 2.45); hr.castShadow = true; armR.add(hr); G.add(armR);
  const arm = new THREE.Group(); arm.position.set(-2.35, 5.2, 1.9); const sleeve = cutShape([0, -0.55, 2.1, -0.75, 2.2, 0.75, 0, 0.6], 0.35, L.sleeve); arm.add(sleeve); const cuff = cutShape([2, -0.85, 2.35, -0.85, 2.35, 0.85, 2, 0.85], 0.45, '#fffaf0'); cuff.position.z = -0.05; arm.add(cuff); const fore = new THREE.Mesh(new THREE.SphereGeometry(0.64, 16, 12), paint('#f3c79c')); fore.position.set(2.75, 0, 0.2); fore.castShadow = true; arm.add(fore); const ammo = slipper(1.35); ammo.position.set(3.1, 0.35, 0.65); arm.add(live(ammo)); bake(arm); G.add(live(arm));
  const neck = new THREE.Group(); neck.position.set(0, 6.05, 1.55); G.add(live(neck)); const head = w.prop(L.head, 5, 0, 0, 0, { res: 420 }); neck.add(head.mesh); head.mesh.position.set(0, -0.9, 0);
  const cv = document.createElement('canvas'); cv.width = 440; cv.height = 400; const ctx = cv.getContext('2d')!, tx = new THREE.CanvasTexture(cv); tx.colorSpace = THREE.SRGBColorSpace;
  const mask = new THREE.Mesh(new THREE.PlaneGeometry(3.3, 3), new THREE.MeshBasicMaterial({ map: tx, transparent: true, depthWrite: false })); mask.position.set(0, 1.32, 0.12); neck.add(mask);
  const snot = new THREE.Mesh(new THREE.SphereGeometry(1, 18, 14), new THREE.MeshStandardMaterial({ color: '#c9f0ff', transparent: true, opacity: 0.72, roughness: 0.15, emissive: '#7fc8ff', emissiveIntensity: 0.25 })); snot.position.set(0.45, 1.1, 0.4); neck.add(snot);

  // ---- the stare
  const cone = new THREE.ConeGeometry(1, 1, 28, 1, true); cone.translate(0, -0.5, 0); cone.rotateX(-Math.PI / 2);
  const beam = new THREE.Mesh(cone, new THREE.MeshBasicMaterial({ color: '#ffe45c', transparent: true, opacity: 0.2, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide })); w.set.add(live(beam)); beam.renderOrder = 5;
  const pool = new THREE.Mesh(new THREE.CircleGeometry(1, 40), new THREE.MeshBasicMaterial({ color: '#ffd23e', transparent: true, opacity: 0.34, blending: THREE.AdditiveBlending, depthWrite: false })); pool.rotation.x = -Math.PI / 2; w.set.add(live(pool));
  const lamp = new THREE.SpotLight('#fff0a8', 0, 0, 0.26, 0.4, 0); w.set.add(lamp, lamp.target);
  // ---- bringing her to life
  const a = w.extra(REGINALD, '#000', 64), b = w.extra(REGINALD, '#000', 64); a.visible = b.visible = false; a.place(0, 0, 0); a.spin = REST; a.scale = 1; b.place(0, 0, 0);
  const V = new THREE.Vector3(), T = new THREE.Vector3(); let hop = 0, shake = 0, drew = 9, blown = 0, px = 0;
  const gran: Gran = { a, b, holding: false, breath: 0, bub: 0, mouth: o => mask.localToWorld(o.set(0, -0.75, 0.2)), hand: (o, q) => o.set(L.x + L.k * (-2.35 + 3 * Math.cos(q) - 0.3 * Math.sin(q)), L.k * (5.2 + 3 * Math.sin(q) + 0.3 * Math.cos(q)), L.z + L.k * 2.5), crown: 9.85 * L.k, top: o => neck.localToWorld(o.set(0, 3.8, 0)), bonk() { shake = 1; }, pop() { blown = 0; } };
  w.every((dt, t) => {
    const [oL, oR, mad] = [a.x, a.y, a.z], m = Math.round(a.scale), asleep = m === 1; gran.breath = asleep ? (Math.sin(t * 2.6) + 1) / 2 : gran.breath * Math.max(0, 1 - dt * 6); shake = Math.max(0, shake - dt * 3);
    const br = gran.breath; frock.mesh.scale.set(1 + br * 0.03, 1 + br * 0.05, 1); neck.position.y = 6.05 + br * 0.22 + Math.min(0, b.z) * 0.5; neck.position.x = -b.z * 0.9; neck.position.z = 1.55 + b.z * 0.9; neck.rotation.z = b.spin + (asleep ? Math.sin(t * 1.3) * 0.035 : Math.sin(t * 31) * mad * 0.012) + Math.sin(t * 40) * shake * 0.09; neck.scale.setScalar(1 + b.z * 0.12);
    arm.rotation.z = a.spin; ammo.visible = gran.holding;
    // coffee: a knee with its own ideas, and a chair that has begun to agree with it
    if (L.jumpy) { hop = Math.abs(Math.sin(t * (asleep ? 15 : 24))); legs.position.y = hop * 0.28; frock.mesh.position.y = 1.5 + hop * 0.09; neck.position.y += Math.abs(Math.sin(t * 15 + 0.5)) * 0.12; neck.rotation.z += Math.sin(t * 27) * 0.02; }
    blown = asleep ? Math.min(1, blown + dt * 0.45) : Math.max(0, blown - dt * 30); const S = gran.bub || Math.max(0.01, blown * (0.22 + (1 - br) * 0.62)); snot.visible = gran.bub > 0 || blown > 0.03; snot.scale.set(S * (1 + (gran.bub ? Math.sin(t * 13) * 0.035 : 0)), S * (1 - (gran.bub ? Math.sin(t * 13) * 0.035 : 0)), S); snot.position.set(0.45 - gran.bub * 0.75, 1.1 - gran.bub * 0.1, 0.4 + gran.bub * 0.9);
    // the light of her eye
    const on = b.y; pool.visible = on > 0.02; beam.visible = pool.visible && !w.replaying; lamp.intensity = on * (w.replaying ? 2 : 4.8);
    if (on > 0.02) { mask.localToWorld(V.set(-0.3, 0.45, 0.15)); T.set(b.x, 0.06, 1.3); beam.position.copy(V); beam.lookAt(T); const d = V.distanceTo(T); beam.scale.set(2.5 * on, 2.5 * on, d); (beam.material as THREE.MeshBasicMaterial).opacity = 0.2 * on; pool.position.set(b.x, 0.07, 1.3); pool.scale.set(2.8 * on, 4.1 * on, 1); lamp.position.copy(V); lamp.target.position.copy(T); }
    drew += dt; if (drew > 1 / 14) { drew = 0; px += ((on > 0.1 ? THREE.MathUtils.clamp((b.x - L.x + 2.7) / (L.k < 1 ? 8 : 14), -1, L.k < 1 ? 1 : 0) : 0) - px) * 0.7; paintFace(ctx, oL, oR, mad, m, br, px, on > 0.1 ? 0.55 : 0.2, t, L.rim); tx.needsUpdate = true; }
  });
  return gran;
}

/** Glasses, eyes, eyebrows and mouth, drawn again a dozen times a second so they boil like the paper does. */
function paintFace(c: CanvasRenderingContext2D, oL: number, oR: number, mad: number, mouth: number, br: number, px: number, py: number, t: number, rim: string) {
  const j = (k: number) => Math.sin(Math.floor(t * 9) * 12.9 + k * 7.7) * 2; c.clearRect(0, 0, 440, 400); c.lineCap = c.lineJoin = 'round';
  const eye = (x: number, o: number, s: number) => {
    const y = 128, R = 68 + mad * 10 * Math.min(1, o); c.save(); c.beginPath(); c.arc(x + j(s), y + j(s + 2), R, 0, 7); c.fillStyle = '#fff'; c.fill(); c.clip();
    if (o > 0.04) { if (mad > 0.4) { c.strokeStyle = '#e5342b'; c.lineWidth = 3; for (let i = 0; i < 6; i++) { const a = i * 1.05 + 0.4; c.beginPath(); c.moveTo(x + Math.cos(a) * R, y + Math.sin(a) * R); c.lineTo(x + Math.cos(a + 0.12) * R * 0.66, y + Math.sin(a + 0.12) * R * 0.66); c.stroke(); } } const r = 30 - mad * 9; c.fillStyle = '#0d0b12'; c.beginPath(); c.arc(x + px * 32, y + py * 26, r, 0, 7); c.fill(); c.fillStyle = '#fff'; c.beginPath(); c.arc(x + px * 32 - 8, y + py * 26 - 9, 7, 0, 7); c.fill(); }
    const ly = y - R + (1 - o) * R * 1.72; c.fillStyle = '#e9b184'; c.fillRect(x - R - 4, y - R - 6, R * 2 + 8, Math.max(0, ly - (y - R) + 6)); c.strokeStyle = '#1d1a26'; c.lineWidth = 9; c.beginPath(); c.moveTo(x - R, ly - 8); c.quadraticCurveTo(x, ly + 14 * (1 - o), x + R, ly - 8); c.stroke(); c.restore();
    if (o < 0.3) { c.strokeStyle = '#1d1a26'; c.lineWidth = 6; for (const q of [-1, 0, 1]) { c.beginPath(); c.moveTo(x + q * 26, ly + 6); c.lineTo(x + q * 36, ly + 22); c.stroke(); } }
    c.strokeStyle = rim; c.lineWidth = 13; c.beginPath(); c.arc(x + j(s), y + j(s + 2), R + 3, 0, 7); c.stroke();
    c.strokeStyle = '#7d7f92'; c.lineWidth = 20; const by = 38 - (1 - mad) * 8 - o * 8 * (1 - mad); c.beginPath(); c.moveTo(x - s * 58, by - mad * 16 + j(s + 5)); c.quadraticCurveTo(x, by - 14 * (1 - mad), x + s * 52, by + mad * 38 + j(s + 6)); c.stroke();
  };
  eye(132, oL, 1); eye(308, oR, -1); c.strokeStyle = rim; c.lineWidth = 12; c.beginPath(); c.moveTo(203, 122); c.quadraticCurveTo(220, 106, 237, 122); c.stroke();
  c.fillStyle = '#eda27c'; c.strokeStyle = '#1d1a26'; c.lineWidth = 9; c.beginPath(); c.ellipse(222, 208, 38, 32, 0, 0, 7); c.fill(); c.stroke();
  c.lineWidth = 11; const lips = (w: number, h: number, y: number) => { c.beginPath(); c.ellipse(220, y, w, h, 0, 0, 7); c.fillStyle = '#5c1226'; c.fill(); c.strokeStyle = '#c0232f'; c.lineWidth = 17; c.stroke(); c.strokeStyle = '#1d1a26'; c.lineWidth = 5; c.beginPath(); c.ellipse(220, y, w + 9, h + 9, 0, 0, 7); c.stroke(); };
  if (mouth === 1) lips(24 + br * 16, 12 + br * 32, 312);
  else if (mouth === 3) { lips(66, 58, 318); c.fillStyle = '#f062a6'; c.beginPath(); c.ellipse(220, 352, 34, 18, 0, 0, 7); c.fill(); }
  else if (mouth === 4) { lips(92, 40, 312); c.save(); c.beginPath(); c.ellipse(220, 312, 86, 34, 0, 0, 7); c.clip(); c.fillStyle = '#fffdf0'; c.fillRect(120, 282, 200, 25); c.fillRect(120, 318, 200, 30); c.strokeStyle = '#1d1a26'; c.lineWidth = 4; for (let i = 0; i < 7; i++) { c.beginPath(); c.moveTo(142 + i * 26, 276); c.lineTo(142 + i * 26, 307); c.moveTo(142 + i * 26, 318); c.lineTo(142 + i * 26, 350); c.stroke(); } c.restore(); }
  else if (mouth === 5) { c.strokeStyle = '#c0232f'; c.lineWidth = 18; c.beginPath(); c.moveTo(130, 292); c.quadraticCurveTo(220, 372, 310, 292); c.stroke(); }
  else { c.strokeStyle = '#c0232f'; c.lineWidth = 20; c.beginPath(); c.moveTo(158, 312 + j(1)); c.quadraticCurveTo(220, 296, 282, 314 + j(3)); c.stroke(); c.strokeStyle = '#1d1a26'; c.lineWidth = 5; c.beginPath(); c.moveTo(164, 313); c.quadraticCurveTo(220, 298, 276, 314); c.stroke(); }
}
