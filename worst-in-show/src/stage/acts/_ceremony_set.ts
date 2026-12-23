import * as THREE from 'three';
import { DOT, REGINALD } from '../../content/cast';
import { Pen, SAMPLES } from '../../content/sketch';
import { Rng } from '../../shared/rng';
import type { Game } from '../game';
import { bunting, cutShape, disc, FONT, letter, paint, poster, rosette, sign, slab, TINT } from '../world/kit';
import type { Puppet } from '../world/puppet';
import { judges, theatre } from '../world/sets';

/** The village hall on its grandest night: sunburst, stands, brass band, judges, podium on wheels. */
export const GOLD = '#f5b52e', PURPLE = '#8a3fd1', NAVY = '#2b3777', SKY = '#231a45';
/** heights of the plinths: first, second, third. The purple one is as high as the gold one, to the millimetre */
export const HIGH = [2.6, 1.95, 1.4] as const;
export const HATCH = { x: -3.6, z: 3.6, r: 1.55 };

export const GOOSE = new Pen(6, 71).scrub(11, 60, 330, 580, 600, 690, 3).oval(0, 22, 470, 650, 240, 140).line(0, 22, 620, 570, 675, 420, 668, 270).line(0, 22, 700, 640, 760, 470, 770, 300).oval(0, 22, 735, 225, 82, 66)
  .line(2, 46, 815, 228, 905, 250, 820, 262).line(0, 18, 340, 610, 430, 700, 560, 690, 600, 610).line(0, 20, 240, 610, 130, 540, 230, 690).eyes([748, 208, 36]).done();
const TUBA = new Pen(6, 81).line(13, 74, 380, 300, 370, 700, 470, 820, 610, 800, 660, 690, 650, 420).line(13, 90, 230, 190, 400, 330, 560, 180, 230, 190).line(13, 40, 480, 420, 480, 680).line(13, 40, 570, 420, 570, 680).line(0, 16, 210, 170, 580, 160).line(0, 16, 210, 175, 330, 330, 320, 720, 440, 870, 640, 850, 710, 700, 700, 400).line(0, 16, 575, 175, 435, 340, 430, 640).done();
const TRUMPET = new Pen(5, 82).line(13, 44, 150, 500, 760, 500).line(13, 90, 760, 440, 880, 380, 880, 620, 760, 540, 760, 440).line(13, 40, 330, 500, 330, 620, 610, 620, 610, 500).line(0, 14, 140, 478, 750, 474, 905, 350, 905, 650, 750, 526, 140, 524).line(0, 24, 390, 470, 390, 400).line(0, 24, 470, 470, 470, 400).line(0, 24, 550, 470, 550, 400).done();
const TROMBONE = new Pen(5, 83).line(13, 34, 100, 440, 900, 440, 930, 500, 900, 560, 250, 560).line(13, 80, 250, 560, 120, 490, 120, 640, 250, 570).line(0, 13, 95, 420, 910, 420, 955, 500, 910, 582, 260, 582).line(0, 13, 100, 460, 880, 462, 905, 500, 880, 538, 250, 538).done();

export interface Hall {
  reginald: Puppet; dot: Puppet; band: Puppet[]; extras: Puppet[];
  /** podium, all on one trolley */ trolley: THREE.Group; purple: THREE.Group;
  /** award board with a face on each side */ board: THREE.Group; face(back: boolean, draw: (g: CanvasRenderingContext2D, W: number, H: number) => void): void;
  flaps: THREE.Object3D[]; /** everything belonging to the trapdoor */ hatch: THREE.Object3D[]; spots: THREE.Mesh[];
  goldRosette: THREE.Group; purpleRosette: THREE.Group; crown: THREE.Group;
  /** seats in the stands, best first */ seats: { x: number; y: number; z: number }[];
  /** the band plays while this is true */ playing: boolean;
  tableau: THREE.Group;
}
export const BOARD_W = 8.2, BOARD_H = 4.7;

export function buildHall(g: Game, people: number): Hall {
  const w = g.world, r = new Rng(5);
  theatre(w, { width: 27, wall: NAVY }); w.light('day', { sky: SKY, spread: 15 });
  // the scenery up high would throw gloomy shadows on the back wall
  w.set.traverse(o => { if (o.position.y > 12) o.castShadow = false; });

  // a sunrise made of card, because somebody had a whole weekend and a pair of scissors
  const sun = new THREE.Group(), n = 13;
  for (let i = 0; i < n; i++) { const a0 = (i / n) * Math.PI, a1 = ((i + 0.5) / n) * Math.PI, R = 17; const ray = cutShape([0, 0, Math.cos(a0) * R, Math.sin(a0) * R, Math.cos(a1) * R, Math.sin(a1) * R], 0.12, i % 2 ? '#4a5bb0' : '#3f4e9e'); ray.castShadow = false; sun.add(ray); }
  w.add(sun, 0, 1.6, -8.75);
  const halo = disc(4.6, 0.2, '#ffcf5c', 48); halo.rotation.x = Math.PI / 2; halo.castShadow = false; w.add(halo, 0, 4.4, -8.4);
  const inner = disc(3.9, 0.2, '#ffe6a6', 48); inner.rotation.x = Math.PI / 2; inner.castShadow = false; w.add(inner, 0, 4.4, -8.25);
  for (let i = 0; i < 24; i++) { const s = r.range(0.14, 0.36), p: number[] = []; for (let k = 0; k < 10; k++) { const q = k % 2 ? s * 0.45 : s, a = (k / 10) * Math.PI * 2 + 0.3; p.push(Math.cos(a) * q, Math.sin(a) * q); } const star = cutShape(p, 0.06, i % 3 ? '#ffdf94' : '#fffaf0'); star.castShadow = false; const side = i % 2 ? 1 : -1; w.add(star, side * r.range(5.5, 14), r.range(5.6, 11.4), -8.5); }

  // name in lights
  const top = poster(11.4, 1.9, (c, W, H) => { c.fillStyle = TINT.red; c.fillRect(0, 0, W, H); c.strokeStyle = GOLD; c.lineWidth = H * 0.06; c.strokeRect(H * 0.07, H * 0.07, W - H * 0.14, H - H * 0.14); letter(c, 'Worst in Show', W / 2, H * 0.52, W * 0.8, H * 0.66, { font: FONT.show, colour: '#fffaf0', weight: 400 }); }, { depth: 0.3 }); top.traverse(o => { o.castShadow = false; }); w.add(top, 0, 9.2, -7.2);
  const lamps = [0, 1].map(() => { const m = new THREE.MeshBasicMaterial({ color: '#fff3c4' }); return m; }), bulb = new THREE.SphereGeometry(0.13, 8, 6);
  for (let i = 0; i < 40; i++) { const t = (i / 40) * 26.6; const [x, y] = t < 11.4 ? [t - 5.7, 11.1] : t < 13.3 ? [5.7, 11.1 - (t - 11.4)] : t < 24.7 ? [5.7 - (t - 13.3), 9.2] : [-5.7, 9.2 + (t - 24.7)]; w.add(new THREE.Mesh(bulb, lamps[i % 2]!), x, y, -7.0); }
  w.every((_, t) => { const k = Math.floor(t * 3) % 2; lamps[k]!.color.set('#fffbe2'); lamps[1 - k]!.color.set('#d99a2b'); });
  w.add(bunting([-13, 9.8, -6.6], [-6, 10.6, -6.9], 10)); w.add(bunting([6, 10.6, -6.9], [13, 9.8, -6.6], 10));
  for (const s of [-1, 1]) { const big = rosette(s < 0 ? PURPLE : GOLD, s < 0 ? 'W' : 'B', 1.5); w.add(big, s * 8.4, 7.5, -8.1); w.every((_, t) => { big.rotation.z = Math.sin(t * 0.9 + s) * 0.05; }); }

  // the stands, left and right
  const seats: Hall['seats'] = [];
  for (let j = 0; j < 3; j++) for (const s of [-1, 1]) { const y = 0.95 + j * 1.0, z = -3.4 - j * 1.35; const step = slab(8.6, y, 1.35, j % 2 ? '#c94a50' : '#b23a44', { raw: true }); w.add(step, s * 10.1, 0, z); for (let i = 0; i < 5; i++) seats.push({ x: s * (6.75 + i * 1.62 + (j % 2) * 0.4), y, z }); }
  seats.sort((a, b) => a.y - b.y || Math.abs(a.x) - Math.abs(b.x));
  const extras: Puppet[] = [], spare = Math.min(30, Math.max(22, people + 4)) - people;
  for (let i = 0; i < spare; i++) { const s = seats[people + i]; if (!s) break; const u = w.extra(SAMPLES[i % SAMPLES.length]!, r.pick(['#e5342b', '#2563d9', '#ffc61a', '#23994a', '#8a3fd1', '#f56fae']), 128); u.scale = r.range(0.84, 0.98); u.place(s.x, s.y, s.z); u.mood = 'sit'; u.face = s.x < 0 ? 1 : -1; extras.push(u); }

  // judges
  judges(w, -8, 1);
  const reginald = w.extra(REGINALD, '#1d1a26', 384), dot = w.extra(DOT, '#ff8a1f', 320); reginald.scale = 1.55; dot.scale = 1.25; reginald.place(-9, 0.25, 0.1); dot.place(-6.8, 0.35, 0.1);

  // the brass band, who know one tune
  const band: Puppet[] = [], kit: THREE.Object3D[] = []; w.add(slab(6, 0.5, 3.2, '#c8923e'), 10.4, 0, 0.2);
  const cast: [number, number, string, number, number][] = [[7, 8.3, 'trumpet', 0.95, 0.9], [0, 10.0, 'tuba', 1.15, 0.2], [2, 11.7, 'trombone', 0.95, 0.9]];
  for (const [d, x, what, sc, z] of cast) {
    const u = w.extra(SAMPLES[d]!, '#d8392f', 192); u.scale = sc; u.place(x, 0.5, z); u.face = -1; band.push(u);
    const p = w.prop(what === 'tuba' ? TUBA : what === 'trumpet' ? TRUMPET : TROMBONE, what === 'tuba' ? 2.4 : what === 'trumpet' ? 0.75 : 0.62, x - (what === 'tuba' ? 0.7 : 0.95), what === 'tuba' ? 0.8 : 1.45, z + 0.5, { still: true }); if (what === 'trumpet') p.mesh.scale.x = -1; kit.push(p.mesh);
  }
  const drummer = w.extra(SAMPLES[3]!, '#ffc61a', 192); drummer.scale = 0.95; drummer.place(9.1, 0.5, 1.3); band.push(drummer);
  const drum = disc(0.72, 0.55, TINT.paper, 32); drum.rotation.x = Math.PI / 2; w.add(drum, 9.1, 1.25, 2.25); const hoop = new THREE.Mesh(new THREE.TorusGeometry(0.72, 0.07, 8, 32), paint(TINT.red)); w.add(hoop, 9.1, 1.25, 2.28); kit.push(drum);

  // podium on a trolley, so that it can budge up later
  const trolley = new THREE.Group(); w.add(trolley);
  const plinth = (h: number, col: string, trim: string, word: string) => { const o = new THREE.Group(); o.add(slab(2.8, h, 2.2, col, { raw: true })); const lip = slab(3, 0.16, 2.4, trim, { raw: true }); lip.position.y = h - 0.16; o.add(lip); const badge = rosette(trim, word, 0.5); badge.position.set(0, h * 0.62, 1.14); o.add(badge); return o; };
  const cols: [number, number, string, string, string][] = [[0, HIGH[0], '#fff0d0', GOLD, '1'], [-3, HIGH[1], '#eef1f4', '#8fa3b3', '2'], [3, HIGH[2], '#f6e2cf', '#c07a45', '3']];
  for (const [x, h, c, t, no] of cols) { const o = plinth(h, c, t, no); o.position.x = x; trolley.add(o); }
  for (const x of [-3.9, -1.3, 1.3, 3.9]) { const wh = disc(0.2, 0.1, TINT.ink, 16); wh.rotation.x = Math.PI / 2; wh.position.set(x, 0.16, 1.24); trolley.add(wh); }
  const purple = plinth(HIGH[0], '#efe2fb', PURPLE, '1'); purple.visible = false; w.add(purple, -3, -3.6, 0);

  // the award board hangs from the ceiling and turns round
  const board = new THREE.Group(), tex: { c: HTMLCanvasElement; t: THREE.CanvasTexture }[] = [];
  board.add(slab(BOARD_W + 0.3, BOARD_H + 0.3, 0.16, GOLD)); board.children[0]!.position.y = -0.15;
  for (const back of [false, true]) { const c = document.createElement('canvas'); c.width = 1500; c.height = Math.round((1500 * BOARD_H) / BOARD_W); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; const m = new THREE.Mesh(new THREE.PlaneGeometry(BOARD_W, BOARD_H), new THREE.MeshBasicMaterial({ map: t })); m.position.set(0, BOARD_H / 2, back ? -0.09 : 0.09); if (back) m.rotation.y = Math.PI; board.add(m); tex.push({ c, t }); }
  w.add(board, 3.4, 14, 2.6);
  const cords = [-1, 1].map(s => { const o = slab(0.07, 12, 0.07, TINT.ink, { raw: true }); w.set.add(o); return { o, s }; }); w.every(() => { for (const { o, s } of cords) { o.position.set(board.position.x + s * 2.4 * Math.abs(Math.cos(board.rotation.y)), board.position.y + BOARD_H, board.position.z - 0.02); o.visible = board.position.y < 13; } });

  // a trapdoor, for speeches that go on too long
  const hole = new THREE.Mesh(new THREE.CircleGeometry(HATCH.r, 40), new THREE.MeshBasicMaterial({ color: '#160d1c' })); hole.rotation.x = -Math.PI / 2; w.add(hole, HATCH.x, 0.015, HATCH.z);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(HATCH.r, 0.09, 8, 48), paint(GOLD)); ring.rotation.x = Math.PI / 2; w.add(ring, HATCH.x, 0.04, HATCH.z); const hatch = [hole, ring];
  const flaps = [-1, 1].map(s => { const hinge = new THREE.Group(), lid = new THREE.Mesh(new THREE.CircleGeometry(HATCH.r - 0.05, 24, s < 0 ? Math.PI / 2 : -Math.PI / 2, Math.PI), paint('#e2b071')); lid.material.side = THREE.DoubleSide; lid.rotation.x = -Math.PI / 2; lid.position.x = -s * HATCH.r; lid.receiveShadow = true; hinge.add(lid); w.add(hinge, HATCH.x + s * HATCH.r, 0.035, HATCH.z); return hinge; });

  // spotlights you can see
  const spots = [-7, 7].map(x => { const geo = new THREE.ConeGeometry(1.9, 15, 28, 1, true); geo.translate(0, -7.5, 0); const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: '#fff2c0', transparent: true, opacity: 0.17, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide })); m.visible = false; w.add(m, x, 13.5, 3); return m; });

  const goldRosette = rosette(GOLD, '1', 2), purpleRosette = rosette(PURPLE, '1', 2); for (const o of [goldRosette, purpleRosette]) { o.visible = false; w.add(o, 0, 16, -0.9); }
  const crown = new THREE.Group(); { const q = 0.62; const c = cutShape([-q, 0, -q * 1.12, q * 1.1, -q * 0.45, q * 0.55, 0, q * 1.35, q * 0.45, q * 0.55, q * 1.12, q * 1.1, q, 0], 0.16, GOLD); crown.add(c); for (const [x, y, col] of [[-0.4, 0.17, TINT.red], [0, 0.17, '#2563d9'], [0.4, 0.17, TINT.red]] as const) { const j = new THREE.Mesh(new THREE.SphereGeometry(0.085, 10, 8), paint(col, 0.5)); j.position.set(x, y, 0.18); crown.add(j); } } crown.visible = false; w.add(crown, 0, 16, 0.3);

  const tableau = new THREE.Group(); w.add(tableau);
  const hall: Hall = { reginald, dot, band, extras, trolley, purple, board, flaps, spots, goldRosette, purpleRosette, crown, hatch: [...hatch, ...flaps], seats, playing: true, tableau,
    face(back, draw) { const { c, t } = tex[back ? 1 : 0]!; const q = c.getContext('2d')!; q.save(); draw(q, c.width, c.height); q.restore(); t.needsUpdate = true; } };

  // music you can see
  let beat = 0; w.every((dt, t) => {
    const b = Math.floor(t * 3.2); band.forEach((u, i) => { u.mood = hall.playing ? 'dance' : 'idle'; const o = kit[i]; if (o && hall.playing && i < 3) o.rotation.z = Math.sin(t * 10 + i * 2) * 0.07; });
    if (b !== beat && dt > 0) { beat = b; if (hall.playing) { const i = b % 3, o = kit[i]!; band[i]!.punch(0.14); w.bits.burst('note', o.position.x - 0.7, o.position.y + (i === 1 ? 2.3 : 0.7), o.position.z + 0.2, 1, { colours: ['#fffaf0', '#ffdf94', GOLD], speed: 1.4, up: 2.6, gravity: 0.6, drag: 0.6, life: 1.5, size: 0.46 }); if (b % 2) { drummer.punch(-0.16); drum.scale.setScalar(1.08); } else drum.scale.setScalar(1); } }
  });
  // whoever is talking, talks
  w.every((_, t) => { const last = g.talk.log[g.talk.log.length - 1], who = g.talk.busy ? last?.who : ''; for (const [u, id] of [[reginald, 'R'], [dot, 'D']] as const) if (who === id && Math.floor(t * 9) !== Math.floor((t - 1 / 60) * 9)) u.punch(0.09); });
  return hall;
}

/** A small rosette to pin on somebody. */
export const medal = (hex: string, word = '') => rosette(hex, word, 0.36);
export { sign };
