import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { CLOUD, DOT, REGINALD } from '../../content/cast';
import { Pen } from '../../content/sketch';
import { Rng } from '../../shared/rng';
import type { Game } from '../game';
import { bunting, cutShape, disc, FONT, letter, paint, poster, rope, slab, TINT } from '../world/kit';
import type { Puppet } from '../world/puppet';

/** Scenery for Ten Seconds Exactly: a rooftop with cannons and a lying clock, and next door the ruler of truth. */

export const GOOSE = new Pen(7, 71)
  .line(2, 50, 760, 262, 860, 290, 762, 306)
  .oval(0, 22, 400, 640, 250, 165).line(0, 22, 560, 520, 610, 400, 600, 280).line(0, 22, 640, 640, 715, 480, 730, 330).oval(0, 22, 670, 260, 92, 80)
  .line(0, 18, 270, 610, 380, 720, 500, 690, 560, 600).line(0, 18, 160, 600, 80, 520, 200, 540).line(1, 30, 590, 398, 730, 420).line(1, 26, 610, 410, 560, 500)
  .eyes([690, 240, 46]).done();
/** the same bird with its own legs, for a flock too big to be puppets */
const FLOCK = new Pen(7, 74)
  .line(2, 34, 370, 780, 350, 950, 440, 960).line(2, 34, 490, 780, 540, 930, 620, 920)
  .line(2, 50, 760, 262, 860, 290, 762, 306)
  .oval(0, 22, 400, 640, 250, 165).line(0, 22, 560, 520, 610, 400, 600, 280).line(0, 22, 640, 640, 715, 480, 730, 330).oval(0, 22, 670, 260, 92, 80)
  .line(0, 18, 270, 610, 380, 720, 500, 690, 560, 600).line(0, 18, 160, 600, 80, 520, 200, 540).line(1, 30, 590, 398, 730, 420)
  .eyes([690, 240, 46]).done();
/** bad luck, on legs */
export const CAT = new Pen(7, 75)
  .line(0, 60, 190, 620, 90, 500, 110, 330, 190, 260).scrub(0, 110, 260, 560, 640, 720, 4).oval(0, 60, 450, 640, 260, 130)
  .scrub(0, 90, 620, 330, 800, 480, 4).oval(0, 60, 710, 410, 130, 115).line(0, 50, 610, 320, 590, 190, 690, 290).line(0, 50, 740, 290, 830, 180, 830, 320)
  .line(8, 34, 705, 455, 725, 455).line(3, 26, 620, 545, 780, 555)
  .eyes([665, 390, 52], [765, 390, 50]).done();
/** what hangs on the washing line */
const PANTS = new Pen(8, 72).line(0, 24, 230, 280, 770, 270, 830, 660, 590, 690, 500, 470, 410, 700, 170, 670, 230, 280).dot(1, 80, 330, 400).dot(1, 80, 660, 390).dot(1, 80, 280, 580).dot(1, 80, 720, 570).dot(1, 80, 500, 370).done();
const SOCK = new Pen(8, 73).line(0, 24, 380, 200, 600, 200, 600, 600, 800, 740, 740, 860, 500, 820, 380, 640, 380, 200).line(6, 50, 400, 290, 580, 290).line(6, 50, 400, 400, 580, 400).done();

const G = '#e9a92c';
/** where the ruler lives, far enough away that the two sets never see each other */
export const BX = 170;
/** how far above the ruler the clouds are */
export const UP = 26;
/** how many seconds out still rings the bell. The green part of the ruler is exactly that wide */
export const bellFor = (g: Game) => g.tough(0.3, 0.15, 0.1);
/** the numbers on the big clock, the way somebody in a hurry would do it. In order for the little ones, and for the old hands, who ought to know better than to look */
const DIAL = ['12', '1', '2', '3', '4', '5', '6', '7', '8', '9', '10', '11'], MUDDLE = ['12', '1', '2', '4', '3', '5', '9', '7', '8', '6', '10', '11'];

/** A row of crooked houses, cut from card, windows lit. */
function roofs(g: Game, cx: number, W: number, z: number, base: number, high: number, hex: string, seed: number, lit = 0) {
  const r = new Rng(seed), pts: number[] = [-W / 2, base - 14], win: [number, number, number][] = []; let x = -W / 2;
  while (x < W / 2) {
    const w = r.range(2.6, 4.6), h = base + high * r.range(0.55, 1), top = r.range(1.1, 2.1), side = r.range(0.62, 0.8);
    pts.push(x, h, x - 0.15, h, x + w * 0.5, h + top); if (r.chance(0.6)) { const c = x + w * side, y = h + top * (1 - (side - 0.5) * 2); pts.push(c - 0.22, y + 0.2, c - 0.22, y + 1, c + 0.34, y + 1, c + 0.34, y - 0.3); } pts.push(x + w + 0.15, h, x + w, h);
    for (let i = 0; i < 2; i++) for (let j = 0; j < 3; j++) if (r.chance(lit)) win.push([x + w * (0.3 + i * 0.4), h - 1 - j * 1.35, r.range(0.8, 1.15)]);
    x += w;
  }
  pts.push(W / 2, base - 14); const o = cutShape(pts, 0.3, hex); g.world.add(o, cx, 0, z);
  if (win.length) { const m = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.55, 0.75), new THREE.MeshBasicMaterial({ color: '#ffd97a' }), win.length), q = new THREE.Object3D(); win.forEach(([a, b, s], i) => { q.position.set(cx + a, b, z + 0.33); q.scale.setScalar(s); q.updateMatrix(); m.setMatrixAt(i, q.matrix); }); m.frustumCulled = false; g.world.set.add(m); }
}
/** what each edition does to the sky */
export const SKY: Record<string, { mix: 'day' | 'theatre' | 'space'; sky: string; sun: string }> = { '': { mix: 'day', sky: '#ffc59a', sun: '#ffe3a6' }, geese: { mix: 'day', sky: '#a9dfe6', sun: '#fff3c2' }, thirteen: { mix: 'theatre', sky: '#33265e', sun: '#fdf3c8' }, silent: { mix: 'space', sky: '#123f4a', sun: '#cfeee4' } };
function skyline(g: Game, cx: number, W: number, base: number) {
  const sun = new THREE.Mesh(new THREE.CircleGeometry(W * 0.19, 48), new THREE.MeshBasicMaterial({ color: (SKY[g.edition] ?? SKY['']!).sun })); g.world.add(sun, cx + W * 0.24, base + W * 0.2, -40);
  roofs(g, cx, W * 3.2, -32, base + 1, 6.5, '#f0a07f', 4); roofs(g, cx, W * 2.8, -22, base - 0.5, 5.2, '#d9797a', 9, 0.22); roofs(g, cx, W * 2.4, -13, base - 2.5, 4.4, '#a4557a', 14, 0.5);
}

export interface Cannon { o: THREE.Object3D; barrel: THREE.Object3D; x: number; y: number; z: number; kick: number; lean: number }
let metal: THREE.MeshStandardMaterial | null = null;
/** One cannon is two meshes: the barrel, which squashes, and the carriage, which does not. Thirty of them must be cheap. */
export function cannon(hex: string, s: number): { o: THREE.Object3D; barrel: THREE.Object3D } {
  if (!metal) { metal = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7, side: THREE.DoubleSide }); metal.userData.keep = true; }
  const o = new THREE.Group(), tint = (geo: THREE.BufferGeometry, m: string) => { const c = new THREE.Color(m), n = geo.attributes.position!.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) c.toArray(a, i * 3); geo.setAttribute('color', new THREE.BufferAttribute(a, 3)); return geo; };
  const cyl = (a: number, b: number, h: number, y: number, m: string, n = 20, open = false) => tint(new THREE.CylinderGeometry(a, b, h, n, 1, open).translate(0, y, 0), m), mesh = (l: THREE.BufferGeometry[]) => { const q = new THREE.Mesh(mergeGeometries(l), metal!); for (const x of l) x.dispose(); q.castShadow = q.receiveShadow = true; o.add(q); return q; };
  const barrel = mesh([cyl(0.5, 0.64, 1.35, 0.95, hex, 20, true), tint(new THREE.SphereGeometry(0.64, 18, 10).translate(0, 0.32, 0), hex), cyl(0.62, 0.62, 0.2, 1.56, G), cyl(0.67, 0.67, 0.14, 0.62, G), cyl(0.46, 0.46, 0.02, 1.672, '#241a2c')]);
  mesh([-1, 1].flatMap(x => [tint(new THREE.CylinderGeometry(0.42, 0.42, 0.16, 18).rotateX(Math.PI / 2).translate(x * 0.54, 0.42, 0.5), '#6b3f2a'), tint(new THREE.CylinderGeometry(0.13, 0.13, 0.2, 12).rotateX(Math.PI / 2).translate(x * 0.54, 0.42, 0.52), G)]));
  o.scale.setScalar(s); return { o, barrel };
}

/** A card that can be repainted: the number the judges believe it is. */
export class Flip {
  readonly o = new THREE.Group(); private c = document.createElement('canvas'); private t: THREE.CanvasTexture; private card: THREE.Mesh; private k = 1; text = '';
  constructor(w: number, h: number) {
    this.c.width = 420; this.c.height = Math.round((420 * h) / w); this.t = new THREE.CanvasTexture(this.c); this.t.colorSpace = THREE.SRGBColorSpace;
    const f = slab(w + 0.4, h + 0.4, 0.2, '#6b3f2a'); f.position.set(0, -h / 2 - 0.2, -0.16); this.o.add(f);
    this.card = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ map: this.t, roughness: 0.95 })); this.card.receiveShadow = true; this.o.add(this.card); this.set('?');
  }
  set(s: string, hot = false) { this.text = s; this.k = 0; const g = this.c.getContext('2d')!, W = this.c.width, H = this.c.height; g.fillStyle = hot ? '#e5342b' : TINT.paper; g.fillRect(0, 0, W, H); g.strokeStyle = hot ? '#fff' : TINT.ink; g.globalAlpha = 0.16; g.lineWidth = 5; g.beginPath(); g.moveTo(0, H / 2); g.lineTo(W, H / 2); g.stroke(); g.globalAlpha = 1; letter(g, s, W / 2, H * 0.55, W * 0.88, H * 0.9, { font: FONT.show, weight: 400, colour: hot ? '#fff' : TINT.ink }); this.t.needsUpdate = true; }
  update(dt: number) { this.k = Math.min(1, this.k + dt * 7); this.card.scale.y = 0.12 + 0.88 * this.k + Math.sin(this.k * Math.PI) * 0.14; }
}

export interface Roof { cannons: Cannon[]; reg: Puppet; dot: Puppet; board: Flip; hand: THREE.Object3D; face: THREE.Object3D; mega: THREE.Object3D; flock: { m: THREE.Mesh; v: number; z: number }[]; wide: number; k: number; sc: number; clock: { x: number; y: number; z: number }; shot: { x: number; y: number; z: number; lx: number; ly: number; lz: number; fov: number } }

export function roofSet(g: Game): Roof {
  const w = g.world, n = g.players.length, rows = n > 20 ? 3 : n > 7 ? 2 : 1, per = Math.ceil(n / rows), sc = n <= 4 ? 1.28 : n <= 7 ? 1.25 : n <= 14 ? 1.2 : 1.08, gap = n <= 4 ? 3.2 : n <= 7 ? 2.6 : n <= 14 ? 2.5 : 2.08, wide = Math.max(n <= 4 ? 14.5 : 17, per * gap + (rows > 1 ? gap / 2 : 0) + 1.6), k = wide / (n > 20 ? 26 : 22), step = 1.25;
  skyline(g, 0, wide, 2);
  // the flat roof everybody stands on, a step up for every row
  for (let r = 0; r < rows; r++) { const y = r * step, d = r === rows - 1 ? 14 : 2.3, s = slab(wide * 2.2, y + 3, d, r % 2 ? '#7a4a78' : '#6a3b6b', { raw: true }); w.add(s, 0, -3, 1.3 - r * 2.3 - d / 2); const lip = slab(wide * 2.2, 0.16, 0.3, '#c98aa0'); w.add(lip, 0, y - 0.02, 1.24 - r * 2.3); }
  const front = slab(wide * 2.2, 6, 0.6, '#4d2a55', { raw: true }); w.add(front, 0, -6.6, 5.2); const deck = slab(wide * 2.2, 0.4, 4.2, '#8a5684', { raw: true }); w.add(deck, 0, -0.42, 3.3);
  const cannons: Cannon[] = g.players.map((p, i) => { const r = Math.floor(i / per), inRow = Math.min(per, n - r * per), c = i % per, x = (c - (inRow - 1) / 2) * gap + (r % 2 ? gap * 0.5 * (inRow === per ? 1 : 0) : 0) - (r % 2 && inRow === per ? gap * 0.25 : 0), y = r * step, z = -r * 2.3, b = cannon(p.c, sc); w.add(b.o, x, y, z); return { ...b, x, y, z, kick: 0, lean: 0 }; });
  // the belfry: a clock that cannot be trusted, two judges who cannot either
  const y0 = (rows - 1) * step + (n <= 4 ? 2.62 : n > 20 ? 2.4 : 2.6) * sc, z = -(rows - 1) * 2.3 - 5.4, T = new THREE.Group(), tall = 6.6 * k;
  const wall = slab(19 * k, tall + y0 + 0.4, 1.4, '#f1d2a4', { raw: true }); wall.position.y = -y0; T.add(wall);
  const ledge = slab(20.4 * k, 0.3, 2.7, '#c65a4e'); ledge.position.set(0, 1.1 * k, 0.9); T.add(ledge);
  const cap = cutShape([-10.6 * k, 0, 10.6 * k, 0, 8.8 * k, 1.3 * k, 1.8 * k, 1.5 * k, 0, 3.6 * k, -1.8 * k, 1.5 * k, -8.8 * k, 1.3 * k], 1.9, '#c65a4e'); cap.position.set(0, tall + 0.3, -0.8); T.add(cap);
  for (let i = 0; i < 4; i++) { const s = slab(0.5 * k, tall, 0.35, '#fff0d0', { raw: true }); s.position.set([-9.1, -5.15, 5.15, 9.1][i]! * k, 0, 0.72); T.add(s); }
  const R = 2.25 * k, face = new THREE.Group(), rim = disc(R * 1.13, 0.24, G); rim.rotation.x = Math.PI / 2; face.add(rim);
  const dial = poster(R * 2, R * 2, (c, W, H) => { c.fillStyle = TINT.paper; c.fillRect(0, 0, W, H); const nums = g.tough(DIAL, MUDDLE, DIAL); for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2; c.save(); c.translate(W / 2 + Math.sin(a) * W * 0.36, H / 2 - Math.cos(a) * W * 0.36); c.rotate(Math.sin(i * 7) * 0.25); letter(c, nums[i]!, 0, 0, W * 0.2, W * 0.15, { font: FONT.show, weight: 400 }); c.restore(); } }, { px: 130 / k });
  const dm = new THREE.Mesh(new THREE.CircleGeometry(R, 48), (dial.material as THREE.Material[])[4]!); dial.geometry.dispose(); dm.position.z = 0.03; dm.receiveShadow = true; face.add(dm);
  const hand = new THREE.Group(), ar = cutShape([-0.1, -0.5, 0.1, -0.5, 0.08, 1.15, 0.3, 1.05, 0, 1.72, -0.3, 1.05, -0.08, 1.15].map(v => v * k * 1.1), 0.08, '#d8392f'); hand.add(ar); hand.position.z = 0.1; face.add(hand);
  const hub = disc(0.2 * k, 0.2, TINT.ink, 20); hub.rotation.x = Math.PI / 2; hub.position.z = 0.26; face.add(hub);
  face.position.set(-2.55 * k, 3.95 * k, 0.86); T.add(face);
  const board = new Flip(3.5 * k, 3.5 * k); board.o.position.set(2.75 * k, 3.95 * k, 1.05); T.add(board.o);
  w.add(T, 0, y0, z);
  const js = 1.32 * k, reg = w.extra(REGINALD, TINT.ink, 384), dot = w.extra(DOT, '#f56fae', 384); reg.scale = dot.scale = js;
  reg.place(-7.15 * k, y0 + 1.1 * k + 0.3, z + 1.6); dot.place(7.15 * k, y0 + 1.1 * k + 0.3, z + 1.6); dot.face = -1;
  const mega = new THREE.Mesh(new THREE.CylinderGeometry(0.5 * k, 0.12 * k, 0.95 * k, 20, 1, true), new THREE.MeshStandardMaterial({ color: '#e5342b', roughness: 0.8, side: THREE.DoubleSide })); mega.rotation.set(0.5, 0, -1.25); mega.castShadow = true; w.add(mega, -6.05 * k, y0 + 1.1 * k + 0.3 + 1.05 * js, z + 2);
  for (const s of [-1, 1]) w.add(bunting([s * 9.4 * k, y0 + tall, z + 1.4], [s * 0.6 * k, y0 + tall + 0.6 * k, z + 1.4], 9), 0, 0, 0);
  // the whole clock has to fit under the card with the rule on it
  const vis = Math.max(wide * 0.577, (y0 + 6.35 * k + 1) / 0.875), d = vis / 0.527, ly = Math.max(vis * 0.355, y0 + 6.35 * k - vis * 0.375);
  // a flock on parade: two ranks of card birds that never stop walking
  const flock: Roof['flock'] = []; if (g.edition === 'geese') for (let i = 0; i < 14; i++) { const back = i % 2, p = w.prop(FLOCK, (back ? 1.5 : 1.75) * Math.max(0.9, k), ((i - 6.5) / 7) * wide * 0.62, 0, back ? 2.3 : 3.5, { still: i % 3 > 0 }); flock.push({ m: p.mesh, v: (back ? -1 : 1) * (1.7 + (i % 4) * 0.16), z: i }); if (back) p.mesh.scale.x = -1; }
  const shot = { x: 0, y: ly + d * 0.1 + rows * 0.8, z: d, lx: 0, ly, lz: 0, fov: 31 };
  return { cannons, reg, dot, board, hand, face, mega, flock, wide, k, sc, clock: { x: -2.55 * k, y: y0 + 3.95 * k, z: z + 2 }, shot };
}

export interface Truth { W: number; top: number; sc: number; lanes: number; step: number; deep: number; bell: THREE.Group; bellY: number; right: number; left: number; shot: { x: number; y: number; z: number; lx: number; ly: number; lz: number; fov: number } }
/** Seconds of error to distance along the ruler. Close calls get most of the room. */
export const along = (e: number, W: number) => Math.sign(e) * W * Math.min(1, Math.abs(e) / 5) ** 0.55;

export function rulerSet(g: Game): Truth {
  const w = g.world, n = g.players.length, W = n <= 6 ? 7.6 : n <= 12 ? 9.6 : 12, sc = n <= 6 ? 1.3 : n <= 12 ? 1.06 : 0.95, lanes = n > 18 ? 3 : n > 4 ? 2 : 1, step = 1.15 * sc, deep = 1.9, top = 3.1;
  const left = -W - 1.6, right = W * 0.86 + 1.6, span = right - left, mid = (left + right) / 2;
  skyline(g, BX + mid, span + 2, 1.5);
  // lane by lane, a flight of giant rulers
  for (let k = 0; k < lanes; k++) { const y = top + k * step, last = k === lanes - 1, b = slab(span - 0.05 * k, y + 3, last ? deep + 1.5 : deep, k % 2 ? '#dfa33a' : '#f3c258', { raw: true }); w.add(b, BX + mid, -3, 0.95 - k * deep - (last ? deep + 1.5 : deep) / 2); }
  const H = 1.9, near = bellFor(g);
  const r = poster(span, H, (c, PW, PH) => {
    const u = PW / span, X = (e: number) => (along(e, W) - left) * u; c.fillStyle = '#ffd66b'; c.fillRect(0, 0, PW, PH);
    const z = c.createLinearGradient(X(-5), 0, X(3), 0); z.addColorStop(0, 'rgba(47,111,200,.6)'); z.addColorStop(0.5, 'rgba(47,111,200,0)'); z.addColorStop(0.66, 'rgba(216,57,47,0)'); z.addColorStop(1, 'rgba(216,57,47,.6)'); c.fillStyle = z; c.fillRect(0, 0, PW, PH);
    c.fillStyle = '#23994a'; c.fillRect(X(-near), 0, X(near) - X(-near), PH);
    c.fillStyle = TINT.ink; for (let e = -50; e <= 30; e++) { const q = Math.abs(e) % 10 === 0 ? 0.36 : Math.abs(e) % 5 === 0 ? 0.24 : Math.abs(e) < 20 ? 0.13 : 0; if (q && e) c.fillRect(X(e / 10) - 0.03 * u, 0, 0.06 * u, PH * q); }
    for (const e of [-5, -3, -2, -1, 1, 2, 3]) letter(c, String(Math.abs(e)), X(e), PH * 0.59, u * 1.2, u * 0.72, { font: FONT.show, weight: 400 });
    letter(c, '0', X(0), PH * 0.46, u * 1.4, u * 1.15, { font: FONT.show, weight: 400, colour: '#fff' });
    letter(c, 'TOO EARLY', X(-2), PH * 0.87, u * 6, u * 0.46, { colour: '#1c4b96' }); letter(c, 'TOO LATE', X(1.7), PH * 0.87, u * 5, u * 0.46, { colour: '#a5211a' });
  }, { px: Math.min(80, 2040 / span), depth: 0.16 }); w.add(r, BX + mid, top - H, 1.04);
  const under = slab(span * 1.8, 6, 1.2, '#6a3b6b', { raw: true }); w.add(under, BX + mid, top - H - 6, 1.5);
  // scenery for the badly wrong: chimneys on the early side, washing on the late side
  const back = top + (lanes - 1) * step, bz = 0.95 - lanes * deep - 0.7;
  for (let i = 0; i < 3; i++) { const h = 2.6 + ((i + 1) % 2) * 1.2, c = slab(1.25, h + 3, 0.9, i % 2 ? '#b4573f' : '#d97a55', { raw: true }); w.add(c, BX + left + 0.9 + i * 1.5, back - 3, bz); const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.5, 0.8, 16), paint('#8f3f35')); pot.castShadow = true; w.add(pot, BX + left + 0.9 + i * 1.5, back + h + 0.4, bz); }
  const px = BX + right - 5; for (const x of [px, px + 5]) w.add(slab(0.18, 4.6, 0.18, '#6b3f2a', { raw: true }), x, back, bz);
  w.set.add(rope([[px, back + 4.4, bz], [px + 2.5, back + 3.95, bz], [px + 5, back + 4.4, bz]], 0.04)); const a = w.prop(PANTS, 2.1, px + 1.6, back + 2.1, bz + 0.1), b = w.prop(SOCK, 1.7, px + 3.7, back + 2.5, bz + 0.1); a.sway = 0.05; b.sway = -0.07;
  // the bell
  const bs = n <= 6 ? 1.15 : 1, bell = new THREE.Group(), pr = [[0, 2], [0.34, 1.98], [0.62, 1.78], [0.74, 1.2], [0.86, 0.7], [1.12, 0.26], [1.34, 0], [1.2, -0.02]].map(([x, y]) => new THREE.Vector2(x!, y! - 2.3)), m = new THREE.Mesh(new THREE.LatheGeometry(pr, 40), new THREE.MeshStandardMaterial({ color: '#f7bd35', roughness: 0.38, metalness: 0.25, side: THREE.DoubleSide, emissive: '#8a4b00', emissiveIntensity: 0.35 })); m.castShadow = true; bell.add(m);
  const band = new THREE.Mesh(new THREE.TorusGeometry(0.9, 0.07, 8, 40), paint('#d8392f')); band.rotation.x = Math.PI / 2; band.position.y = -1.66; bell.add(band);
  const clap = new THREE.Mesh(new THREE.SphereGeometry(0.26, 16, 10), paint('#6b3f2a')); clap.position.y = -2.42; bell.add(clap); const cord = slab(0.12, 14, 0.12, TINT.ink, { raw: true }); cord.position.y = -0.35; bell.add(cord); bell.scale.setScalar(bs);
  const bellY = top + (lanes - 1) * step * 0.55 + 2.75 * sc + 2.5 * bs + 0.15; w.add(bell, BX, bellY, -0.1);
  const d = (span + 1.2) / 0.985, vis = (span + 1.2) * 0.5625, ly = top + vis * 0.22;
  // the clouds where everybody hangs about, waiting to hear the worst
  for (let i = 0; i < 9; i++) { const c = w.prop(CLOUD, 3 + ((i * 7) % 4) * 0.7, BX + mid + (i / 8 - 0.5) * span * 1.2, ly + UP - (i % 3 === 0 ? (g.players.length > 16 ? 11 : 8.6) : 5) + ((i * 5) % 7) * 0.9, i % 3 === 0 ? 2.2 : -4 - i * 0.2, { still: true }); c.mesh.castShadow = false; }
  return { W, top, sc, lanes, step, deep, bell, bellY, left, right, shot: { x: BX + mid, y: ly + d * 0.12 + lanes * 0.7, z: d, lx: BX + mid, ly, lz: 0, fov: 31 } };
}
