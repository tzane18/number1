import * as THREE from 'three';
import { Pen } from '../../content/sketch';
import { REGINALD } from '../../content/cast';
import type { Game } from '../game';
import { bunting, corrugated, cutShape, FONT, ground, letter, paint, poster, rope, slab } from '../world/kit';
import type { Prop } from '../world/kit';
import type { Puppet } from '../world/puppet';

/** The studio of a photographer a hundred years ago, with a goat in it who says he is one. */

/** Where everybody stands. One row, or a school class on benches, each row behind a wall of its own and shifted by half a person. */
export interface Plan { n: number; /** how large everybody is */ sc: number; rows: number; per: number; gap: number; /** how far the longest legs lift a body */ S: number; /** top of the first wall */ wall: number; /** the next wall is this much higher */ step: number; deep: number; W: number; H: number; low: number; D: number; top: number }
export function plan(n: number): Plan {
  const rows = n <= 6 ? 1 : n <= 16 ? 2 : n <= 33 ? 3 : 4, per = Math.ceil(n / rows), sc = rows === 1 ? (n <= 3 ? 1.65 : n <= 4 ? 1.55 : 1.42) : rows === 2 ? (per <= 4 ? 1.42 : per <= 5 ? 1.35 : per <= 6 ? 1.26 : 1.16) : rows === 3 ? 1.12 : 1, gap = (n <= 4 ? 1.95 : 1.8) * sc, step = 1.3 * sc + 0.2, deep = 1.5, wall = 2.1, low = 1.9, over = 1 + 0.45 * sc;
  const W = Math.max(13, (per + (rows > 1 ? 0.5 : 0)) * gap + 2.6), room = W * 0.5625 - low - wall - step * (rows - 1) - over;
  const S = Math.min(rows === 1 ? 4.4 : rows === 2 ? 3.6 : step * 2 - 0.1, Math.max(rows === 1 ? 3.4 : 2.9, room)), top = wall + step * (rows - 1) + S + over, H = Math.max(W * 0.5625, top + low);
  return { n, sc, rows, per, gap, S, wall, step, deep, W, H, low, D: H * 1.866, top };
}
export const wallTop = (P: Plan, r: number) => P.wall + P.step * r;

// ---------------------------------------------------------------- creatures and things, by the same shaky hand
const GOAT = new Pen(7, 611).scrub(16, 100, 330, 470, 660, 760, 6).scrub(11, 90, 400, 260, 590, 470, 4).oval(0, 20, 495, 630, 205, 190).oval(0, 20, 495, 370, 130, 150)
  .line(9, 40, 430, 250, 380, 130, 290, 90).line(9, 40, 560, 250, 610, 130, 700, 90).line(0, 14, 405, 260, 355, 145, 275, 105).line(0, 14, 585, 260, 635, 145, 715, 105)
  .line(0, 22, 375, 340, 265, 380, 290, 425, 380, 400).line(0, 22, 615, 340, 725, 380, 700, 425, 610, 400).line(16, 60, 495, 520, 480, 640).line(0, 14, 450, 520, 485, 690, 540, 520).line(0, 14, 455, 465, 495, 485, 540, 462)
  .line(1, 46, 420, 735, 495, 760, 575, 735).eyes([445, 350, 46], [550, 350, 52]).done();
/** the only part of him that you see while he works */
const REAR = new Pen(8, 612).scrub(16, 120, 300, 330, 700, 640, 6).oval(0, 22, 500, 480, 245, 225).line(0, 20, 500, 300, 470, 190, 540, 150, 580, 230, 520, 310).scrub(11, 40, 490, 180, 550, 280, 3)
  .line(16, 60, 380, 690, 370, 900).line(16, 60, 620, 690, 630, 900).line(0, 18, 335, 680, 335, 900).line(0, 18, 415, 700, 410, 900).line(0, 18, 585, 700, 590, 900).line(0, 18, 665, 680, 668, 900).line(0, 56, 350, 925, 400, 925).line(0, 56, 605, 925, 655, 925).line(0, 14, 440, 520, 500, 545, 560, 520).done();
export const GOOSE = new Pen(7, 613).scrub(11, 100, 340, 700, 660, 880, 5).oval(0, 20, 500, 790, 215, 140).line(11, 92, 500, 700, 520, 480, 505, 230).line(0, 18, 445, 690, 470, 470, 440, 250).line(0, 18, 560, 690, 575, 470, 560, 250).oval(0, 20, 500, 180, 84, 84).dot(11, 120, 500, 180).line(2, 46, 570, 185, 690, 205).line(2, 34, 570, 220, 670, 232).line(0, 16, 390, 760, 480, 850, 610, 790).eyes([485, 165, 40], [540, 158, 36]).done();
const BRIDE = new Pen(7, 614).scrub(11, 100, 330, 700, 670, 880, 5).oval(0, 20, 500, 790, 220, 140).line(11, 92, 500, 700, 520, 480, 505, 230).line(0, 18, 445, 690, 470, 470, 440, 250).line(0, 18, 560, 690, 575, 470, 560, 250).oval(0, 20, 500, 180, 84, 84).line(2, 46, 570, 185, 690, 205).line(22, 70, 440, 110, 330, 300, 300, 560).line(8, 60, 420, 95, 480, 70, 560, 90).dot(8, 90, 430, 640).dot(1, 70, 500, 655).dot(8, 80, 570, 640).eyes([485, 165, 40], [540, 158, 36]).done();
const GROOM = new Pen(7, 615).scrub(0, 100, 340, 720, 660, 880, 5).oval(0, 20, 500, 790, 215, 140).line(11, 92, 500, 680, 480, 480, 495, 250).line(0, 18, 440, 690, 425, 470, 440, 260).line(0, 18, 560, 690, 530, 470, 560, 260).oval(0, 20, 500, 210, 84, 84).scrub(0, 60, 440, 20, 560, 110, 3).line(0, 30, 390, 130, 610, 130).line(2, 46, 430, 220, 310, 240).line(1, 50, 440, 640, 500, 665, 560, 640).eyes([460, 195, 38], [515, 195, 40]).done();
export const COW = new Pen(8, 616).scrub(11, 120, 180, 400, 690, 650, 5).oval(0, 20, 430, 530, 300, 165).scrub(0, 70, 240, 440, 340, 540, 3).scrub(0, 70, 450, 520, 590, 620, 3).dot(0, 90, 480, 420)
  .scrub(11, 70, 720, 300, 880, 430, 3).oval(0, 20, 800, 370, 130, 110).oval(8, 60, 830, 450, 74, 34).oval(0, 14, 830, 450, 96, 54).line(9, 36, 710, 290, 660, 200).line(9, 36, 880, 280, 930, 195).line(0, 20, 690, 350, 610, 330, 620, 380, 690, 390).line(0, 18, 140, 490, 70, 580, 90, 700).line(0, 40, 90, 700, 80, 740).oval(8, 46, 420, 705, 60, 26).eyes([760, 345, 46], [845, 340, 42]).done();
const PALM = new Pen(9, 617).line(19, 60, 500, 960, 490, 620, 505, 420).line(4, 60, 500, 430, 330, 300, 170, 330, 90, 450).line(4, 60, 500, 430, 670, 290, 830, 320, 910, 440).line(4, 60, 500, 430, 400, 220, 260, 130).line(4, 60, 500, 430, 600, 210, 740, 120).line(4, 60, 500, 430, 505, 90).line(4, 56, 500, 430, 300, 440, 200, 580).line(4, 56, 500, 430, 700, 440, 800, 570).line(0, 12, 500, 430, 330, 300, 170, 330, 90, 450).line(0, 12, 500, 430, 670, 290, 830, 320, 910, 440).line(0, 12, 500, 430, 400, 220, 260, 130).line(0, 12, 500, 430, 600, 210, 740, 120).done();

/** something that gets in the way */
export interface Thing { id: 'line' | 'goose' | 'hat' | 'cow'; come(): void; go(): void; /** what the show says about somebody who is hidden by it, or '' */ over(x: number, row: number, f: number): string }
export interface Studio {
  P: Plan; things: Record<Thing['id'], Thing>;
  goat: { u: Puppet; /** under the cloth, or out here with us */ out(on: boolean): void; bump(k: number): void; heap(k: number): void; /** where his words come from */ mouth: THREE.Vector3; tray: THREE.Vector3; show(on: boolean): void; lens: THREE.Vector3 };
  geese: Puppet[]; /** pushes the family's height out of whoever is only visiting */ visitors(t: number): void;
  /** what tips when the sea does */ deck: THREE.Object3D;
}

interface Look { wall: [string, string]; sky: [string, string]; far: string; castle: string; drape: [string, string]; floor: string; rug: [string, string]; stone: [string, string]; bg: string }
const PLAIN: Look = { wall: ['#7b4a35', '#8a573f'], sky: ['#b9713c', '#f7d58c'], far: '#a87440', castle: '#6f3f2c', drape: ['#a3243f', '#86193a'], floor: '#a8703f', rug: ['#8e2238', '#f0b445'], stone: ['#d8b27f', '#b98a55'], bg: '#4a2a22' };
const LOOKS: Record<string, Look> = {
  '': PLAIN,
  wedding: { wall: ['#c77f8c', '#d4929c'], sky: ['#d98b8f', '#ffe9d2'], far: '#e3a79b', castle: '#b9707a', drape: ['#f6ead6', '#ead6bd'], floor: '#c99466', rug: ['#fff4e2', '#e3879a'], stone: ['#fbeedd', '#e2c2ad'], bg: '#8a4a58' },
  ship: { wall: ['#1f4a63', '#26587a'], sky: ['#3f8f98', '#f6e2ae'], far: '#4f97a6', castle: '#a55a35', drape: ['#f1e4c6', '#d9c49b'], floor: '#b98352', rug: ['#c98f5a', '#b57c49'], stone: ['#a86a3c', '#8a5230'], bg: '#17364a' },
  burst: { wall: ['#33405e', '#3c4b6d'], sky: ['#b4485a', '#f8cf7c'], far: '#a8604a', castle: '#6b3a45', drape: ['#a3243f', '#86193a'], floor: '#8c6248', rug: ['#2b3350', '#f0b445'], stone: ['#d8b27f', '#b98a55'], bg: '#232b42' },
};

export function studio(g: Game, P: Plan): Studio {
  const w = g.world, L = LOOKS[g.edition] ?? PLAIN, ship = g.edition === 'ship', wed = g.edition === 'wedding', { W, D, S, rows } = P, back = -P.deep * rows - 1.6, deck = new THREE.Group(); w.set.add(deck);
  const put = <T extends THREE.Object3D>(o: T, x: number, y: number, z: number): T => { o.position.set(x, y, z); deck.add(o); return o; };
  const prop = (d: Parameters<typeof w.prop>[0], h: number, x: number, y: number, z: number, still = false): Prop => { const p = w.prop(d, h, x, y, z, { still }); deck.add(p.mesh); return p; };
  w.scene.background = new THREE.Color(L.bg);
  // ---- the room: striped paper, a rail, and relatives in gold frames
  const f = ground(W * 3, 60, L.floor); f.position.z = 8; deck.add(f);
  const RW = W * 2.1, RH = P.top + 9, room = poster(RW, RH, (q, a, b) => { const k = 30; for (let i = 0; i < k; i++) { q.fillStyle = L.wall[i % 2]!; q.fillRect((i * a) / k, 0, a / k + 1, b); } q.fillStyle = 'rgba(255,230,170,.13)'; for (let i = 0; i < k; i++) for (let j = 0; j < 14; j++) { q.beginPath(); q.ellipse(((i + 0.5) * a) / k, ((j + (i % 2) / 2) * b) / 13, a * 0.005, a * 0.009, 0, 0, 7); q.fill(); } q.fillStyle = 'rgba(30,10,8,.35)'; q.fillRect(0, b * 0.84, a, b * 0.16); q.fillStyle = '#e3a740'; q.fillRect(0, b * 0.835, a, b * 0.008); }, { px: 22, depth: 0.3 }); room.castShadow = false; put(room, 0, -0.3, back - 4.2);
  // ---- the painted sky on its roller. The castle leans, because the painter did
  const BW = W * 0.98, BH = P.top + 1.6, cloth = poster(BW, BH, (q, a, b) => {
    const gr = q.createLinearGradient(0, 0, 0, b); gr.addColorStop(0, L.sky[0]); gr.addColorStop(1, L.sky[1]); q.fillStyle = gr; q.fillRect(0, 0, a, b);
    // light behind everything
    q.save(); q.translate(a * 0.36, b * 0.62); for (let i = 0; i < 22; i++) { q.fillStyle = i % 2 ? 'rgba(255,240,190,.13)' : 'rgba(255,250,220,0)'; q.beginPath(); q.moveTo(0, 0); q.arc(0, 0, a, (i / 22) * 6.284, ((i + 1) / 22) * 6.284); q.fill(); } q.fillStyle = 'rgba(255,246,214,.85)'; q.beginPath(); q.arc(0, 0, b * 0.12, 0, 7); q.fill(); q.restore();
    const cloud = (x: number, y: number, s: number) => { q.fillStyle = 'rgba(255,240,208,.6)'; for (const [dx, dy, r] of [[-1.1, 0.1, 0.5], [-0.4, -0.2, 0.75], [0.45, -0.1, 0.65], [1.1, 0.15, 0.42]] as const) { q.beginPath(); q.arc(x + dx * s, y + dy * s, r * s, 0, 7); q.fill(); } q.fillRect(x - s * 1.4, y + s * 0.1, s * 2.8, s * 0.42); };
    cloud(a * 0.17, b * 0.17, b * 0.075); cloud(a * 0.55, b * 0.12, b * 0.06); cloud(a * 0.9, b * 0.24, b * 0.07);
    if (ship) { // a green sea and somebody else's ship, going down
      q.fillStyle = L.far; q.fillRect(0, b * 0.56, a, b); q.strokeStyle = 'rgba(255,255,240,.7)'; q.lineWidth = b * 0.008; for (let j = 0; j < 7; j++) { q.beginPath(); for (let x = 0; x <= a; x += a / 90) q.lineTo(x, b * (0.6 + j * 0.055) + Math.sin(x / a * 44 + j * 2) * b * 0.011); q.stroke(); }
      q.save(); q.translate(a * 0.74, b * 0.57); q.rotate(-0.42); q.fillStyle = L.castle; q.beginPath(); q.moveTo(-b * 0.2, 0); q.lineTo(b * 0.2, 0); q.lineTo(b * 0.14, b * 0.11); q.lineTo(-b * 0.14, b * 0.11); q.fill(); q.fillRect(-b * 0.008, -b * 0.3, b * 0.016, b * 0.3); q.fillStyle = '#fff6dd'; q.beginPath(); q.moveTo(b * 0.02, -b * 0.28); q.quadraticCurveTo(b * 0.19, -b * 0.16, b * 0.02, -b * 0.04); q.fill(); q.restore();
    } else {
      const hill = (y: number, amp: number, c: string, s: number) => { q.fillStyle = c; q.beginPath(); q.moveTo(0, b); for (let i = 0; i <= 40; i++) q.lineTo((i / 40) * a, b * (y + amp * Math.sin(i * 0.31 * s + s * 3))); q.lineTo(a, b); q.fill(); };
      hill(0.6, 0.05, L.far, 1); q.save(); q.translate(a * 0.72, b * 0.6); q.transform(1, 0, -0.16, 1, 0, 0); const u = b * 0.085; q.fillStyle = L.castle; q.fillRect(-u * 1.7, -u * 1.5, u * 3.4, u * 2.4);
      if (wed) { q.beginPath(); q.moveTo(-u * 2, -u * 1.5); q.lineTo(0, -u * 3.2); q.lineTo(u * 2, -u * 1.5); q.fill(); q.fillRect(-u * 0.6, -u * 4.4, u * 1.2, u * 3); q.beginPath(); q.moveTo(-u * 0.8, -u * 4.4); q.lineTo(0, -u * 6.4); q.lineTo(u * 0.8, -u * 4.4); q.fill(); }
      else for (const [x, h0, s] of [[-2, 3.4, 1], [0.1, 4.9, 1.25], [2, 2.8, 0.95]] as const) { q.fillStyle = L.castle; q.fillRect((x - s / 2) * u, -h0 * u, s * u, (h0 + 1) * u); for (let k = 0; k < 3; k++) q.fillRect((x - s * 0.62 + k * s * 0.48) * u, -(h0 + 0.4) * u, s * 0.28 * u, u * 0.45); if (x === 0.1) { q.beginPath(); q.moveTo((x - s * 0.8) * u, -h0 * u); q.lineTo(x * u, -(h0 + 2.3) * u); q.lineTo((x + s * 0.8) * u, -h0 * u); q.fill(); q.fillStyle = '#c2352f'; q.beginPath(); q.moveTo(x * u, -(h0 + 3.1) * u); q.lineTo((x + 1.2) * u, -(h0 + 2.75) * u); q.lineTo(x * u, -(h0 + 2.4) * u); q.fill(); } }
      q.fillStyle = '#ffe9a6'; for (const [x, y] of [[-2, -2.4], [0.1, -3.7], [2, -1.8], [-0.7, -0.4], [0.8, -0.4]] as const) { q.beginPath(); q.arc(x * u, y * u, u * 0.2, Math.PI, 0); q.fillRect((x - 0.2) * u, y * u, u * 0.4, u * 0.4); q.fill(); } q.restore();
      hill(0.7, 0.045, wed ? '#cf9187' : '#9c7440', 1.7); hill(0.8, 0.04, wed ? '#c07f7c' : '#7f5c34', 2.6);
    }
    // brush marks, and a seam that somebody has ironed badly
    q.strokeStyle = 'rgba(90,45,20,.12)'; q.lineWidth = b * 0.004; for (const x of [0.33, 0.66]) { q.beginPath(); q.moveTo(a * x, 0); q.lineTo(a * x, b); q.stroke(); }
    q.strokeStyle = 'rgba(120,70,30,.5)'; q.lineWidth = b * 0.02; q.strokeRect(0, 0, a, b);
  }, { px: 44, depth: 0.14 }); cloth.castShadow = false; put(cloth, 0, 0.2, back);
  const roller = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.26, BW + 1, 14), paint('#8a5230')); roller.rotation.z = Math.PI / 2; roller.castShadow = true; put(roller, 0, BH + 0.3, back + 0.1); for (const s of [-1, 1]) { const k = new THREE.Mesh(new THREE.SphereGeometry(0.42, 14, 10), paint('#e3a740')); put(k, s * (BW / 2 + 0.6), BH + 0.3, back + 0.1); }
  // ---- velvet, tied back with gold rope
  for (const s of [-1, 1]) { for (let i = 0; i < 5; i++) { const m = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.95 - i * 0.04, P.top + 7, 12), paint(L.drape[i % 2]!)); m.castShadow = m.receiveShadow = true; put(m, s * (W * 0.5 + 0.5 + i * 0.92), (P.top + 7) / 2 - 0.3, back + 2.2 - (i % 2) * 0.35); m.rotation.z = s * 0.035; } const tie = new THREE.Mesh(new THREE.TorusGeometry(0.7, 0.16, 8, 20), paint('#f0b445')); tie.scale.set(3.1, 0.6, 1); put(tie, s * (W * 0.5 + 2.3), P.wall + 2.2, back + 2.75); }
  if (wed) for (const s of [-1, 1]) deck.add(bunting([s * 0.2, BH - 0.4, back + 0.6], [s * BW * 0.52, BH + 0.1, back + 0.6], 14, ['#ffffff', '#f7b7c3', '#fff0d0']));
  if (ship) for (const s of [-1, 1]) { const ring = new THREE.Mesh(new THREE.TorusGeometry(0.72, 0.24, 10, 26), paint('#fffaf0')); put(ring, s * (W * 0.5 + 0.7), P.top - 0.4, back + 3.3); for (let i = 0; i < 4; i++) { const b = slab(0.5, 0.62, 0.62, '#d8392f', { raw: true }); const a = (i * Math.PI) / 2; b.position.set(ring.position.x + Math.cos(a) * 0.72, ring.position.y + Math.sin(a) * 0.72 - 0.31, ring.position.z); b.scale.set(0.7, 0.9, 0.9); deck.add(b); } }
  // ---- the walls. Nobody stands behind the same one: stone, hedge, stone balusters
  const WW = W + 1.2, bricks = (q: CanvasRenderingContext2D, a: number, b: number, unit: number, c0: string, c1: string) => { q.fillStyle = c1; q.fillRect(0, 0, a, b); const h = unit * 0.44, bw = unit * 0.98; let k = 0; for (let y = 0, j = 0; y < b; y += h, j++) for (let x = j % 2 ? -bw / 2 : 0; x < a; x += bw) { k++; const v = Math.sin(k * 12.98) * 0.5 + 0.5; q.fillStyle = c0; q.globalAlpha = 0.72 + v * 0.28; q.beginPath(); q.roundRect(x + unit * 0.035, y + unit * 0.035, bw - unit * 0.07, h - unit * 0.07, unit * 0.09); q.fill(); } q.globalAlpha = 1; };
  for (let r = 0; r < rows; r++) {
    const top = wallTop(P, r), z = -P.deep * r + 0.55, h = r ? P.step + 0.5 : top, green = r % 2 === 1 && !ship;
    const m = poster(WW, h, (q, a, b) => { const u = a / WW;
      if (green) { q.fillStyle = wed ? '#7da06a' : '#5f7d3c'; q.fillRect(0, 0, a, b); for (let i = 0; i < 520; i++) { const x = ((i * 0.618034) % 1) * a, y = ((i * 0.377) % 1) * b; q.fillStyle = i % 3 ? 'rgba(150,176,84,.6)' : 'rgba(44,66,30,.45)'; q.beginPath(); q.ellipse(x, y, u * 0.16, u * 0.08, i, 0, 7); q.fill(); } for (let i = 0; i < 26; i++) { q.fillStyle = i % 2 ? '#f3d9d0' : '#d9566f'; q.beginPath(); q.arc(((i * 0.618 + 0.1) % 1) * a, ((i * 0.29 + 0.2) % 0.9) * b, u * 0.11, 0, 7); q.fill(); } }
      else if (ship) { const k = Math.max(2, Math.round(h / 0.55)); for (let j = 0; j < k; j++) { q.fillStyle = j % 2 ? L.stone[0] : L.stone[1]; q.fillRect(0, (j * b) / k, a, b / k - 2); for (let i = 0; i < 9; i++) { q.fillStyle = '#4a2a1a'; q.beginPath(); q.arc(((i + (j % 2) / 2 + 0.2) * a) / 9, ((j + 0.5) * b) / k, u * 0.045, 0, 7); q.fill(); } } }
      else { bricks(q, a, b, u, L.stone[0], L.stone[1]); q.lineCap = 'round'; for (const s of [0.03, 0.31, 0.985]) { let x = a * s, y = b; q.strokeStyle = '#4e6b33'; q.lineWidth = u * 0.07; q.beginPath(); q.moveTo(x, y); for (let i = 0; i < 9; i++) { x += Math.sin(i * 2.1 + s * 30) * u * 0.28; y -= b / 9.5; q.lineTo(x, y); } q.stroke(); x = a * s; y = b; for (let i = 0; i < 9; i++) { x += Math.sin(i * 2.1 + s * 30) * u * 0.28; y -= b / 9.5; for (const d of [-1, 1]) { q.fillStyle = i % 2 ? '#7c9a48' : '#5f7d3c'; q.beginPath(); q.ellipse(x + d * u * 0.2, y, u * 0.2, u * 0.13, d * 0.6, 0, 7); q.fill(); } } } }
    }, { px: 52, depth: 0.42 }); put(m, 0, top - h, z);
    const cap = slab(WW + 0.3, 0.2, 0.66, green ? (wed ? '#93b47e' : '#76964a') : ship ? '#f1e4c6' : '#ecd0a0'); put(cap, 0, top - 0.12, z);
  }
  // ---- palms, and a rug with too much pattern
  for (const s of [-1, 1]) { const h0 = Math.min(6.4, P.top * 0.62); const p = prop(PALM, h0, s * (W * 0.5 - 0.1), 0.9, 1.7); p.sway = 0.02; const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.72, 0.5, 1.15, 18), paint(wed ? '#f3d9d0' : '#c96a3a')); pot.castShadow = pot.receiveShadow = true; put(pot, s * (W * 0.5 - 0.1), 0.56, 1.7); const rim = new THREE.Mesh(new THREE.CylinderGeometry(0.82, 0.82, 0.24, 18), paint('#e3a740')); put(rim, s * (W * 0.5 - 0.1), 1.12, 1.7); }
  { const RUG = poster(W * 0.82, D * 0.36, (q, a, b) => { q.fillStyle = L.rug[0]; q.fillRect(0, 0, a, b); q.strokeStyle = L.rug[1]; for (const [i, lw] of [[0.03, 9], [0.065, 4], [0.1, 9]] as const) { q.lineWidth = lw; q.strokeRect(a * i, a * i * 0.8, a * (1 - 2 * i), b - a * i * 1.6); } q.fillStyle = L.rug[1]; for (let i = 0; i < 9; i++) for (let j = 0; j < 3; j++) { q.save(); q.translate(a * (0.16 + i * 0.085), b * (0.32 + j * 0.19)); q.rotate(Math.PI / 4); q.globalAlpha = (i + j) % 2 ? 0.85 : 0.4; q.fillRect(-a * 0.012, -a * 0.012, a * 0.024, a * 0.024); q.restore(); } }, { px: 34, depth: 0.05 }); RUG.rotation.x = -Math.PI / 2; RUG.castShadow = false; put(RUG, 0, 0.03, 2 + D * 0.36); }
  // gold frames on the wallpaper, left and right of everything
  [[-1, 0.72, '#e3a740'], [1, 0.72, '#e3a740']].forEach(([s, , c], i) => { const x = (s as number) * W * 0.79, y = P.top * 0.62; const fr = slab(3, 3.7, 0.3, c as string, { raw: true }); put(fr, x, y, back - 3.8); const mat = slab(2.4, 3.1, 0.3, '#f7e6c4', { raw: true }); put(mat, x, y + 0.3, back - 3.7); prop(i ? COW : REGINALD, i ? 1.7 : 2.6, x, y + (i ? 0.95 : 0.5), back - 3.4, true); });

  // ---- the photographer. His back is towards us and most of him is under a cloth
  const k = D / 21.5, gx = 0, gz = D * 0.25, cam = new THREE.Group(); put(cam, gx, 0, gz); cam.scale.setScalar(k * 0.92);
  const wood = '#8a5230', brass = '#e9b949';
  for (const [x, z, a] of [[-0.62, 0.1, 0.2], [0.62, 0.1, -0.2], [0, -0.5, 0]] as const) { const l = slab(0.14, 2, 0.14, wood, { raw: true }); l.position.set(x * 1.35, 0, z); l.rotation.z = a * -1; cam.add(l); }
  const box = slab(1.7, 1.25, 1, wood, { raw: true }); box.position.set(0, 1.85, -0.35); cam.add(box); for (const s of [-1, 1]) { const b = slab(0.1, 1.3, 1.04, brass, { raw: true }); b.position.set(s * 0.78, 1.83, -0.35); cam.add(b); } const lid = slab(1.9, 0.14, 1.15, brass, { raw: true }); lid.position.set(0, 3.08, -0.35); cam.add(lid);
  const rear = w.prop(REAR, 2.25, 0, 0, 0.5); cam.add(rear.mesh);
  const cape = new THREE.Group(); const drape = cutShape([-1.02, 0.1, -0.78, 1.5, -0.5, 1.86, 0.5, 1.86, 0.78, 1.5, 1.02, 0.1, 0.7, 0.26, 0.42, 0.04, 0.1, 0.24, -0.24, 0.02, -0.55, 0.24, -0.8, 0.02], 0.14, '#2b2733'); cape.add(drape); for (const x of [-0.42, 0.02, 0.46]) { const l = slab(0.05, 1.2, 0.03, '#45404f', { raw: true }); l.position.set(x, 0.32, 0.15); l.rotation.z = -x * 0.22; cape.add(l); } cape.position.set(0, 1.42, 0.62); cam.add(cape);
  // his horns have made their own arrangements
  for (const s of [-1, 1]) { const q = cutShape([0, 0, 0.17, 0.02, 0.3, 0.34, 0.24, 0.62, 0.1, 0.36], 0.1, '#e8d2ab'); q.scale.x = s; q.position.set(s * 0.22, 1.74, 0.02); cape.add(q); }
  // a tray of flash powder on a stick
  const arm = new THREE.Group(); arm.position.set(-1.75, 0, 0.1); cam.add(arm); const stick = slab(0.12, 2.75, 0.12, brass, { raw: true }); arm.add(stick); const foot = slab(0.9, 0.12, 0.6, wood); arm.add(foot); const tray = slab(1.5, 0.13, 0.6, '#5f5a66', { raw: true }); tray.position.y = 2.75; arm.add(tray); const heap = new THREE.Mesh(new THREE.SphereGeometry(0.42, 16, 8, 0, 7, 0, Math.PI / 2), paint('#fff3d2')); heap.scale.set(1.15, 0.55, 0.6); heap.position.y = 2.88; heap.castShadow = true; arm.add(heap);
  const goat = w.extra(GOAT, '#d8392f', 384); goat.scale = 1.25 * k; goat.visible = false; goat.place(gx + 1.9 * k, 0, gz + 0.5); goat.mood = 'idle';
  let hop = 0, under = true; w.every((dt, t) => { hop = Math.max(0, hop - dt * 4.5); const e = Math.sin(hop * Math.PI) * 0.16; rear.mesh.scale.set(1 - e * 0.5, 1 + e, 1); rear.mesh.rotation.z = Math.sin(t * 5.2) * 0.035; cape.position.y = 1.42 + e * 1.6; cape.rotation.z = Math.sin(t * 5.2) * 0.02; });
  const mouth = new THREE.Vector3(gx + 1.25 * k, 2.5 * k, gz), trayAt = new THREE.Vector3(gx - 1.61 * k, 2.7 * k, gz + 0.1);
  const G: Studio['goat'] = { u: goat, mouth, tray: trayAt, lens: new THREE.Vector3(gx, 2.3 * k, gz - 1),
    out(on) { if (under !== on) return; under = !on; goat.visible = on; rear.mesh.visible = cape.visible = !on; if (on) { goat.place(gx + 1.9 * k, 0, gz + 0.5); goat.punch(0.5); goat.face = -1; } hop = 1; mouth.x = gx + (on ? 2.9 : 1.25) * k; },
    bump() { if (under) hop = 1; else goat.punch(0.3); }, heap(q) { heap.scale.set(1.15 * Math.min(1.45, 0.75 + q * 0.3), 0.55 * q, 0.6 * Math.min(1.3, 0.8 + q * 0.2)); },
    show(on) { cam.visible = on; goat.visible = on && !under; } };

  // ---- what gets in the way
  const face = wallTop(P, 0) + 0.4 * P.sc + S * 0.42;
  const slide = (secs: number, fn: (k: number) => void) => g.during((_, t) => { const q = Math.min(1, t / secs); fn(q); return q >= 1; });
  // a line full of washing
  const line = new THREE.Group(); { const half = W * 0.5 - 0.9, up = face + 0.75, sag = (x: number) => up - 0.55 * (1 - (x / half) ** 2); line.add(rope([-half, -half / 2, 0, half / 2, half].map(x => [x, sag(x), 0] as [number, number, number]), 0.045, '#fff6e0')); for (const s of [-1, 1]) { const pole = slab(0.17, up + 0.5, 0.17, '#c98f5a', { raw: true }); pole.position.x = s * half; line.add(pole); }
    const hang = [[-0.75, 0, 0.75, 0, 0.88, -1.35, 0.14, -1.35, 0, -0.62, -0.14, -1.35, -0.88, -1.35], [-0.9, 0, 0.9, 0, 1, -0.5, 0.62, -0.62, 0.62, -1.4, -0.62, -1.4, -0.62, -0.62, -1, -0.5], [-0.28, 0, 0.18, 0, 0.18, -0.85, 0.62, -1.02, 0.62, -1.28, -0.28, -1.28], [-0.85, 0, 0.85, 0, 0.98, -0.75, 0.5, -0.92, 0.28, -0.5, 0, -0.42, -0.28, -0.5, -0.5, -0.92, -0.98, -0.75]], cols = ['#fff6e4', '#d8566a', '#6f9fb8', '#fffaf0', '#e3a740', '#f3c1c8'];
    const m = Math.max(4, Math.round(half * 0.98)); for (let i = 0; i < m; i++) { const x = ((i + 0.5) / m - 0.5) * half * 1.86, c = cutShape(hang[(i * 3 + 1) % 4]!, 0.05, cols[i % 6]!), o = new THREE.Group(); o.add(c); if (i % 4 === 1) for (const d of [-0.32, 0.1, 0.36]) { const dot = new THREE.Mesh(new THREE.CircleGeometry(0.1, 10), paint('#fffaf0')); dot.position.set(d, -0.9 + d * 0.4, 0.06); c.add(dot); } o.position.set(x, sag(x), 0.02); line.add(o); w.every((_, t) => { o.rotation.z = Math.sin(t * 1.9 + i * 0.8) * 0.07; o.rotation.x = Math.sin(t * 1.3 + i) * 0.12; }); } }
  put(line, 0, 30, 1.25); line.visible = false;
  // an aunt's hat. The aunt is somewhere under it
  const hat = new THREE.Group(); { const R = Math.min(4.2, W * 0.2), y = face - 0.35, oval = (a: number, b: number, c: string, z: number, yy: number, d = 0.14) => { const p: number[] = []; for (let i = 0; i < 36; i++) p.push(Math.cos((i / 36) * 6.2832) * a, Math.sin((i / 36) * 6.2832) * b); const m = cutShape(p, d, c); m.position.set(0, yy, z); hat.add(m); return m; };
    const coat = cutShape([-R * 0.72, 0, -R * 0.6, y - 0.9, -R * 0.3, y - 0.2, R * 0.3, y - 0.2, R * 0.6, y - 0.9, R * 0.72, 0], 0.2, wed ? '#8fb7a0' : '#5d7f86'); hat.add(coat); oval(R, R * 0.23, '#e6bd6c', 0.2, y); oval(R * 0.93, R * 0.17, '#f3d391', 0.33, y + 0.05); oval(R * 0.46, R * 0.3, '#e6bd6c', 0.4, y + R * 0.14); const band = slab(R * 0.86, R * 0.11, 0.1, '#a3243f', { raw: true }); band.position.set(0, y + R * 0.06, 0.55); hat.add(band);
    for (let i = 0; i < 7; i++) { const a = (i - 3) * 0.115 * R, fl = new THREE.Mesh(new THREE.CircleGeometry(R * 0.085, 7), paint(['#f3a5b5', '#fffaf0', '#d8566a'][i % 3]!)); fl.position.set(a, y + R * (0.13 + (i % 2) * 0.06), 0.7); hat.add(fl); const mid = new THREE.Mesh(new THREE.CircleGeometry(R * 0.035, 8), paint('#e3a740')); mid.position.set(a, fl.position.y, 0.72); hat.add(mid); }
    const fe = cutShape([0, 0, 0.35, 0.5, 0.5, 1.3, 0.35, 2.1, -0.05, 2.5, -0.1, 1.6, -0.2, 0.7], 0.06, '#a3243f'); fe.scale.setScalar(R * 0.26); fe.position.set(R * 0.36, y + R * 0.16, 0.6); fe.rotation.z = -0.35; hat.add(fe); } hat.position.set(0, 0, 2.2); hat.visible = false; deck.add(hat); let hatX = 0;
  // the cow
  const cow = w.extra(COW, '#6a3f24', 512); cow.legLen = 0.24; const cs = (face + 0.1) / (cow.h + 0.21); cow.scale = cs; cow.visible = false; cow.place(-W, 0, 2.3); let cowAt = 0;
  // geese
  const goose = w.extra(GOOSE, '#ff8a1f', 384); goose.visible = false; const geese = [goose]; let gooseUp = 0, gooseX = 0;
  const pair = wed ? [w.extra(GROOM, '#1d1a26', 384), w.extra(BRIDE, '#ffffff', 384)] : []; geese.push(...pair);
  /** a goose looks over everybody, whatever the number of rows */ const gs = P.sc * 1.12, HIGH = 0.9 + (P.step * (P.rows - 1) * 0.85) / S; const stand = (u: Puppet, x: number, f: number, z = -0.62) => { u.scale = gs; u.legLen = 0.62 + (S * f) / 0.86 / gs; u.x = x; u.z = z; u.y = wallTop(P, 0) + 0.5 - (u.h + 0.533) * gs; u.mood = 'idle'; };
  /** in between two people, never in front of one */
  const slot = (i: number) => (P.per % 2 ? 0.5 + i : i) * P.gap - (rows > 1 ? P.gap / 4 : 0);
  if (pair.length) { pair[0]!.face = 1; pair[1]!.face = 1; }
  const things: Studio['things'] = {
    line: { id: 'line', come() { line.visible = true; g.play('squeak', { rate: 0.6 }); slide(0.8, q => { line.position.y = 14 * (1 - q) * (1 - q) + Math.sin(q * 9) * 0.25 * (1 - q); }); }, go() { slide(0.6, q => { line.position.y = 15 * q * q; if (q >= 1) line.visible = false; }); }, over: (_x, r, f) => (r === 0 && Math.abs(f - 0.42) < 0.17 ? 'in the washing' : '') },
    hat: { id: 'hat', come() { hat.visible = true; hatX = g.rng.range(-0.22, 0.22) * W; const s = hatX < 0 ? -1 : 1; g.play('step'); g.play('step', { delay: 0.3 }); slide(1.1, q => { hat.position.x = hatX + s * W * (1 - q) * (1 - q); hat.position.y = -Math.abs(Math.sin(q * 12)) * 0.2 * (1 - q); }); }, go() { const s = hatX < 0 ? -1 : 1; slide(0.8, q => { hat.position.x = hatX + s * W * q * q; if (q >= 1) hat.visible = false; }); }, over: (x, r, f) => (r === 0 && Math.abs(x - hatX) < Math.min(4.2, W * 0.2) && f < 0.5 ? 'behind the hat' : '') },
    goose: { id: 'goose', come() { goose.visible = true; gooseX = slot(g.rng.int(-1, 1) * (P.per > 4 ? 1 : 0)); goose.place(gooseX, 0, -0.62); g.play('horn', { rate: 1.5, vol: 0.5 }); slide(1, q => { gooseUp = q * HIGH; }); }, go() { slide(0.6, q => { gooseUp = HIGH * (1 - q); if (q >= 1) goose.visible = false; }); }, over: () => '' },
    cow: { id: 'cow', come() { cow.visible = true; cowAt = g.rng.range(-0.1, 0.1) * W; cow.place(-W * 0.9, 0, 2.3); cow.face = 1; cow.mood = 'run'; g.play('gallop', { rate: 0.6, vol: 0.6 }); g.play('horn', { rate: 0.55, vol: 0.7, delay: 0.5 }); slide(1.9, q => { const e = 1 - (1 - q) * (1 - q), x = -W * 0.9 + (cowAt + W * 0.9) * e; cow.vx = q < 0.96 ? 3 : 0; cow.x = x; if (q >= 1) { cow.vx = 0; cow.mood = 'idle'; cow.punch(-0.15); } }); }, go() { cow.mood = 'run'; slide(1.6, q => { cow.vx = 4; cow.x = cowAt + W * 1.1 * q * q; if (q >= 1) cow.visible = false; }); }, over: (x, r, f) => (r === 0 && Math.abs(x - cowAt) < cow.w * cs * 0.46 && f < 0.5 ? 'behind the cow' : '') },
  };
  const visitors = (t: number) => { if (goose.visible) stand(goose, gooseX, gooseUp + Math.sin(t * 2.1) * 0.03); pair.forEach((u, i) => { u.visible = true; stand(u, slot(0) + (i ? 0.5 : -0.5) * P.sc, HIGH * (i ? 0.92 : 1) + Math.sin(t * 1.7 + i * 2) * 0.025, -0.66 - i * 0.1); }); };
  visitors(0); void corrugated; void letter; void FONT;
  return { P, things, goat: G, geese, visitors, deck };
}
