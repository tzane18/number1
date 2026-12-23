import * as THREE from 'three';
import { DOT, REGINALD } from '../../content/cast';
import { Pen } from '../../content/sketch';
import type { Game } from '../game';
import { cutShape, disc, FONT, ground, letter, paint, poster, rope, slab, TINT } from '../world/kit';
import type { Puppet } from '../world/puppet';

/** Everything made of cardboard for Musical Chairs: a gramophone the size of a village hall, and the furniture on it. */

export const GOOSE = new Pen(7, 71)
  .scrub(11, 90, 330, 600, 690, 800, 5).line(11, 90, 560, 620, 540, 430, 555, 260).dot(11, 170, 560, 220)
  .line(0, 20, 300, 610, 250, 540, 330, 590, 480, 590, 490, 420, 480, 250, 510, 160, 600, 140, 650, 210, 630, 300, 620, 450, 660, 590, 740, 690, 690, 820, 480, 850, 340, 780, 300, 610)
  .line(5, 46, 640, 215, 760, 230).line(5, 46, 640, 255, 750, 290).line(0, 14, 640, 235, 750, 258).line(0, 16, 400, 690, 500, 740, 600, 680)
  .eyes([570, 205, 46]).done();

export type Kind = 'wood' | 'arm' | 'loo' | 'hop' | 'cake' | 'throne';
export interface Chair { o: THREE.Group; kind: Kind; no: number; c: string; seat: number; x: number; z: number; tx: number; tz: number; hop: number; away: boolean; by: number[]; cushion: THREE.Mesh; puff: number; shake: number }

/** chair paint: soft colours, so that shoes stay the brightest thing on stage */
export const SEATS = ['#f0b94a', '#7fb7d8', '#e98a7b', '#8fc77e', '#c39add', '#f2a7c0', '#6fc4b4', '#d7a06a', '#f4d774', '#9aa7e0', '#e0776a', '#b5cf6b', '#e7b7d9', '#86c9e6', '#d3b48c', '#f3946a', '#a4d6b0', '#bfa6e8', '#e6c25c', '#8fb0c9'];

function plate(w: number, h: number, no: number, hex: string) {
  return poster(w, h, (g, W, H) => { g.fillStyle = hex; g.fillRect(0, 0, W, H); g.fillStyle = TINT.paper; g.beginPath(); g.arc(W / 2, H * 0.44, Math.min(W, H) * 0.38, 0, 7); g.fill(); letter(g, String(no), W / 2, H * 0.47, W * 0.66, H * 0.62); }, { px: 90, depth: 0.12, both: true });
}
/** `smart` paints the porcelain, for an evening when everybody gets one */
export function chair(kind: Kind, no: number, hex: string, smart = false): Chair {
  const o = new THREE.Group(); let seat = 0.78; const put = (m: THREE.Object3D, x: number, y: number, z: number) => { m.position.set(x, y, z); o.add(m); return m; };
  if (kind === 'wood') {
    for (const x of [-0.44, 0.44]) for (const z of [-0.36, 0.36]) put(slab(0.13, 0.66, 0.13, '#9a6a3c', { raw: true }), x, 0, z);
    put(slab(1.12, 0.14, 0.95, hex), 0, 0.64, 0); put(plate(1.06, 1.05, no, hex), 0, 0.96, -0.42); for (const x of [-0.42, 0.42]) put(slab(0.12, 1.2, 0.1, '#9a6a3c', { raw: true }), x, 0.7, -0.5);
  } else if (kind === 'arm') {
    put(slab(1.2, 0.62, 1.0, hex, { raw: true }), 0, 0.1, 0); put(plate(1.24, 1.3, no, hex), 0, 0.6, -0.46);
    for (const x of [-0.66, 0.66]) { put(slab(0.24, 0.98, 1.05, hex, { raw: true }), x, 0.08, 0); const r = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.17, 1.07, 14), paint(hex)); r.rotation.x = Math.PI / 2; r.castShadow = true; put(r, x, 1.06, 0); }
  } else if (kind === 'loo') {
    const w = smart ? hex : '#f7f8fa', b = new THREE.Mesh(new THREE.CylinderGeometry(0.56, 0.34, 0.72, 22), paint(w)); b.castShadow = b.receiveShadow = true; put(b, 0, 0.36, 0.06);
    const s = new THREE.Mesh(new THREE.TorusGeometry(0.46, 0.13, 10, 26), paint(smart ? '#fffdf6' : '#c98a4b')); s.rotation.x = Math.PI / 2; s.castShadow = true; put(s, 0, 0.76, 0.06);
    const wtr = new THREE.Mesh(new THREE.CircleGeometry(0.4, 20), paint('#6cc3e6')); wtr.rotation.x = -Math.PI / 2; put(wtr, 0, 0.735, 0.06);
    put(plate(1.16, 0.95, no, w), 0, 0.86, -0.5); put(slab(1.28, 0.13, 0.4, w, { raw: true }), 0, 1.8, -0.5); const f = new THREE.Mesh(new THREE.SphereGeometry(0.1, 10, 8), paint(TINT.gold)); put(f, 0.44, 1.98, -0.5); seat = 0.84;
  } else if (kind === 'hop') {
    // a bouncing ball with ears. Nobody has ever looked dignified on one
    const b = new THREE.Mesh(new THREE.SphereGeometry(0.62, 22, 16), paint(hex, 0.5)); b.castShadow = true; put(b, 0, 0.56, 0.05); for (const x of [-0.42, 0.42]) { const e = new THREE.Mesh(new THREE.CapsuleGeometry(0.1, 0.34, 4, 10), paint(hex, 0.5)); e.rotation.z = -x * 0.8; e.castShadow = true; put(e, x, 1.2, 0.2); }
    put(slab(0.12, 1.2, 0.1, '#9a6a3c', { raw: true }), 0, 0, -0.62); put(plate(1.06, 1.0, no, hex), 0, 1.02, -0.6); seat = 0.98;
  } else if (kind === 'cake') {
    const c = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.62, 0.5, 24), paint('#e9b877')), i = new THREE.Mesh(new THREE.CylinderGeometry(0.66, 0.64, 0.22, 24), paint(hex, 0.6)), d = new THREE.Mesh(new THREE.CylinderGeometry(0.86, 0.7, 0.1, 26), paint('#fffdf6', 0.6)); for (const [m, y] of [[d, 0.05], [c, 0.35], [i, 0.7]] as const) { m.castShadow = m.receiveShadow = true; put(m, 0, y, 0.05); }
    for (let k = 0; k < 7; k++) { const m = new THREE.Mesh(new THREE.SphereGeometry(0.11, 8, 6), paint(k % 2 ? '#fffdf6' : TINT.red)); put(m, Math.cos(k * 0.9) * 0.52, 0.86, 0.05 + Math.sin(k * 0.9) * 0.52); }
    put(slab(0.12, 1.2, 0.1, '#9a6a3c', { raw: true }), 0, 0, -0.62); put(plate(1.06, 1.0, no, hex), 0, 1.0, -0.6); seat = 0.8;
  } else {
    const g = '#f5b52e'; put(slab(1.7, 0.2, 1.4, '#a5282f', { raw: true }), 0, 0, 0); if (smart) { const b = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.36, 0.66, 24), paint('#fffdf6', 0.4)); b.castShadow = true; put(b, 0, 0.5, 0.16); const s = new THREE.Mesh(new THREE.TorusGeometry(0.5, 0.14, 10, 28), paint(TINT.red)); s.rotation.x = Math.PI / 2; put(s, 0, 0.86, 0.16); const q = new THREE.Mesh(new THREE.CircleGeometry(0.44, 22), paint('#6cc3e6')); q.rotation.x = -Math.PI / 2; put(q, 0, 0.84, 0.16); } else { put(slab(1.36, 0.56, 1.05, g, { raw: true }), 0, 0.2, 0); put(slab(1.2, 0.18, 0.95, TINT.red, { raw: true }), 0, 0.76, 0.02); }
    const back = cutShape([-0.8, 0, 0.8, 0, 0.86, 2.1, 1.0, 2.9, 0.48, 2.45, 0, 3.15, -0.48, 2.45, -1.0, 2.9, -0.86, 2.1], 0.16, g); put(back, 0, 0.7, -0.6); const pad = cutShape([-0.56, 0, 0.56, 0, 0.6, 1.8, 0, 2.15, -0.6, 1.8], 0.06, TINT.red); put(pad, 0, 0.9, -0.43);
    for (const [x, y] of [[-1, 3.65], [0, 3.92], [1, 3.65]] as const) { const j = new THREE.Mesh(new THREE.SphereGeometry(0.15, 12, 8), paint('#e5342b')); j.castShadow = true; put(j, x, y, -0.52); }
    for (const x of [-0.78, 0.78]) put(slab(0.24, 1.25, 1.1, g, { raw: true }), x, 0.2, 0); seat = 0.95;
  }
  const cu = new THREE.Mesh(new THREE.SphereGeometry(0.62, 20, 12), paint('#ff5f9e', 0.5)); cu.castShadow = true; cu.visible = false; put(cu, 0, seat, 0.05);
  const nz = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.17, 0.4, 10), paint('#ff5f9e', 0.5)); nz.rotation.z = -Math.PI / 2; nz.position.x = 0.72; cu.add(nz);
  return { o, kind, no, c: kind === 'loo' && !smart ? '#f7f8fa' : hex, seat, x: 0, z: 0, tx: 0, tz: 0, hop: 0, away: false, by: [], cushion: cu, puff: 0, shake: 0 };
}

export interface Stage {
  R: number; rec: THREE.Group; plat: THREE.Mesh; horn: THREE.Group; crank: THREE.Group; arm: THREE.Group; goose: Puppet; judges: Puppet[];
  signs: Map<string, THREE.Mesh>; mouth: { x: number; y: number; z: number }; bench: (i: number) => { x: number; y: number; z: number };
}
export const REAL = 'SIT!', LURES = ['SIP!', 'SOUP!', 'KNIT!', 'SPIT!', 'SAT!', 'SIX!', 'SOCK!', 'SKIP!', 'NIT!', 'SHH!'];

function recordTop(R: number): THREE.Mesh {
  const S = 1024, c = document.createElement('canvas'); c.width = c.height = S; const g = c.getContext('2d')!, m = S / 2;
  g.fillStyle = '#ef7f86'; g.fillRect(0, 0, S, S);
  // a painted sunburst so that everybody can see it turn, and stop
  for (let i = 0; i < 16; i += 2) { g.fillStyle = i % 4 ? '#f7a08f' : '#f9b79b'; g.beginPath(); g.moveTo(m, m); g.arc(m, m, m, (i / 16) * Math.PI * 2, ((i + 1) / 16) * Math.PI * 2); g.fill(); }
  for (let r = m * 0.36; r < m * 0.97; r += 9) { g.strokeStyle = 'rgba(120,20,50,.16)'; g.lineWidth = 2.4; g.beginPath(); g.arc(m, m, r, 0, 7); g.stroke(); }
  g.strokeStyle = '#b93a55'; g.lineWidth = 16; g.beginPath(); g.arc(m, m, m - 9, 0, 7); g.stroke();
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  const o = new THREE.Mesh(new THREE.CircleGeometry(R, 72), new THREE.MeshStandardMaterial({ map: t, roughness: 0.8 })); o.rotation.x = -Math.PI / 2; o.receiveShadow = true; return o;
}

function hornShape(): THREE.Group {
  const g = new THREE.Group(), L = 5, pts: THREE.Vector2[] = []; for (let i = 0; i <= 22; i++) { const k = i / 22; pts.push(new THREE.Vector2(0.34 + 0.75 * k + 2.15 * k ** 3.4, k * L)); }
  const geo = new THREE.LatheGeometry(pts, 80), ps = geo.attributes.position as THREE.BufferAttribute, col = new Float32Array(ps.count * 3), a = new THREE.Color('#ffc93c'), b = new THREE.Color('#ff8f4a'), dark = new THREE.Color('#5a2c1c'), q = new THREE.Color();
  for (let i = 0; i < ps.count; i++) { const x = ps.getX(i), y = ps.getY(i), z = ps.getZ(i), k = y / L, an = Math.atan2(z, x), pet = Math.abs(Math.sin(an * 5)), s = 1 + (pet - 0.6) * 0.16 * k ** 4; ps.setX(i, x * s); ps.setZ(i, z * s); q.copy(Math.sin(an * 5) > 0 ? a : b).lerp(dark, Math.max(0, 1 - k * 1.25)); col.set([q.r, q.g, q.b], i * 3); }
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3)); geo.computeVertexNormals();
  const m = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.6 })); m.castShadow = true; m.rotation.x = Math.PI / 2; m.position.z = -L; g.add(m);
  const hole = new THREE.Mesh(new THREE.CircleGeometry(1.0, 32), new THREE.MeshBasicMaterial({ color: '#2a1118' })); hole.position.z = -2.2; g.add(hole);
  return g;
}
function cup(hex: string): THREE.Group {
  const g = new THREE.Group(), pts = [[0.5, 0], [0.62, 0.05], [1.0, 0.6], [1.16, 1.25], [1.2, 1.3], [1.1, 1.3], [0.9, 0.7]].map(p => new THREE.Vector2(p[0], p[1]));
  const m = new THREE.Mesh(new THREE.LatheGeometry(pts, 36), new THREE.MeshStandardMaterial({ color: hex, side: THREE.DoubleSide, roughness: 0.5 })); m.castShadow = m.receiveShadow = true; g.add(m);
  const band = new THREE.Mesh(new THREE.TorusGeometry(1.13, 0.05, 8, 40), paint(TINT.gold)); band.rotation.x = Math.PI / 2; band.position.y = 1.12; g.add(band);
  const tea = new THREE.Mesh(new THREE.CircleGeometry(1.08, 30), paint('#a8622d')); tea.rotation.x = -Math.PI / 2; tea.position.y = 1.08; g.add(tea);
  const h = new THREE.Mesh(new THREE.TorusGeometry(0.36, 0.09, 8, 20), paint(hex)); h.position.set(1.24, 0.72, 0); h.castShadow = true; g.add(h);
  const s = new THREE.Mesh(new THREE.CylinderGeometry(1.75, 1.2, 0.18, 40), paint(TINT.paper)); s.position.y = 0; s.castShadow = s.receiveShadow = true; g.add(s); return g;
}

export function build(g: Game, R: number, seats: number, benchScale: number): Stage {
  const w = g.world, W = R * 2 + 5, back = -R - 1.7;
  // the parlour: wallpaper, a sideboard with a lace runner
  const fl = ground(120, 60, '#8a5233'); fl.position.y = -3.2; w.set.add(fl);
  const wall = poster(74, 30, (c, a, b) => { c.fillStyle = '#1f6b70'; c.fillRect(0, 0, a, b); const s = b / 11; for (let j = 0; j < 12; j++) for (let i = 0; i < 28; i++) { const x = (i + (j % 2) * 0.5) * s, y = j * s; c.fillStyle = '#2b8284'; c.beginPath(); c.ellipse(x, y, s * 0.24, s * 0.4, 0, 0, 7); c.fill(); c.fillStyle = '#e8b85a'; c.beginPath(); c.arc(x, y, s * 0.075, 0, 7); c.fill(); c.fillStyle = '#4aa39b'; for (const q of [-1, 1]) { c.beginPath(); c.ellipse(x + q * s * 0.2, y + s * 0.25, s * 0.05, s * 0.13, q * 0.7, 0, 7); c.fill(); } } }, { px: 22, depth: 0.3 }); wall.castShadow = false; w.add(wall, 0, -6, back - 11);
  const run = slab(W + 9, 0.12, W + 6, '#fff3dd'); w.add(run, 0, -2.6, -0.6);
  for (let i = 0; i < 26; i++) { const s = new THREE.Mesh(new THREE.CircleGeometry(0.42, 14), paint('#fff3dd')); s.rotation.x = -Math.PI / 2; s.position.set((i - 12.5) * ((W + 9) / 26), -2.48, W / 2 + 2.4); w.set.add(s); }
  // the box
  const box = new THREE.Group(); box.add(slab(W, 1.7, W, '#a4623a', { raw: true })); const lip = slab(W + 0.5, 0.26, W + 0.5, '#c17c48', { raw: true }); lip.position.y = 1.7; box.add(lip); const foot = slab(W + 0.7, 0.3, W + 0.7, '#7b4527', { raw: true }); box.add(foot); w.add(box, 0, -2.5, 0);
  const brass = poster(4.4, 0.95, (c, a, b) => { c.fillStyle = '#f5c14e'; c.fillRect(0, 0, a, b); letter(c, 'Worst in Show', a / 2, b * 0.55, a * 0.88, b * 0.62, { font: FONT.show, weight: 400, colour: '#5d2b1c' }); }, { px: 80 }); w.add(brass, 0, -2.0, W / 2 + 0.06);
  // the record
  const rec = new THREE.Group(), d = disc(R, 0.3, '#d65f73', 80); d.position.y = -0.02; rec.add(d, recordTop(R)); w.add(rec, 0, 0, 0);
  const plat = disc(1, 0.22, '#fff0d0', 60); plat.position.y = 0.2; plat.receiveShadow = true; w.set.add(plat);
  // the horn behind it all
  const horn = hornShape(), mouth = { x: 0, y: 3.8 + R * 0.04, z: back - 1.9 }; w.add(horn, mouth.x, mouth.y, mouth.z); horn.rotation.x = 0.14;
  w.set.add(rope([[0, mouth.y - 0.5, mouth.z - 4.8], [0, 3.4, mouth.z - 5.6], [0, -1, mouth.z - 4.4]], 0.36, '#d9962b'));
  // crank handle
  const crank = new THREE.Group(); const ax = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 1.1, 12), paint('#d9962b')); ax.rotation.z = Math.PI / 2; crank.add(ax); const lev = slab(0.2, 1.5, 0.24, '#d9962b', { raw: true }); lev.position.x = 0.5; crank.add(lev); const kn = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.9, 12), paint('#5d2b1c')); kn.rotation.z = Math.PI / 2; kn.position.set(0.95, 1.4, 0); crank.add(kn); w.add(crank, W / 2 + 0.5, -1.5, 1);
  // the arm with the needle comes in from the right
  const arm = new THREE.Group(); const tube = rope([[0, 0.9, 0], [-0.8, 1.1, 0.3], [-1.7, 0.7, 0.8]], 0.13, '#e8b23a'); arm.add(tube); const head = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.26, 20), paint('#e8b23a')); head.rotation.z = 1.2; head.position.set(-1.8, 0.62, 0.86); head.castShadow = true; arm.add(head); const post = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.32, 1.2, 14), paint('#c98a2b')); post.position.y = 0.3; post.castShadow = true; arm.add(post); w.add(arm, R + 0.9, -0.3, -R * 0.62);
  // fat books behind the record: the losers' bench
  const rows = seats > 7 ? 2 : 1, per = Math.max(3, Math.ceil(seats / rows)), bw = Math.min(W + 5, per * 1.75 * benchScale + 1), tone = ['#b8433f', '#3f6fa8'], y0 = 0.5, step = 0.95;
  for (let j = 0; j < rows; j++) { const y = -0.55, h = y0 + 0.55 + j * step, b = slab(bw + (rows - j) * 0.4, h, 1.25, tone[j]!, { raw: true }); w.add(b, 0, y, back - j * 1.25); const p = slab(bw + (rows - j) * 0.4 - 0.3, h * 0.62, 0.06, '#fff3dd', { raw: true }); w.add(p, 0, y + h * 0.18, back - j * 1.25 + 0.62); }
  const bench = (i: number) => { const j = Math.floor(i / per) % rows, k = i % per, n = per, s = (k % 2 ? 1 : -1) * Math.ceil(k / 2); return { x: ((s - (n % 2 ? 0 : 0.5)) * (bw - 0.6)) / n, y: y0 + j * step, z: back - j * 1.25 + 0.1 }; };
  // the judges take tea
  const judges = [REGINALD, DOT].map((q, i) => { const s = i ? 1 : -1, x = s * Math.max(bw / 2 + 1.9, R * 0.95), z = back + 0.7, c = cup(i ? '#f3a5b5' : '#8fc3dd'); c.scale.setScalar(1.2); w.add(c, x, -0.42, z); if (!i) c.rotation.y = Math.PI; const u = w.extra(q, i ? '#d31b8f' : '#1d1a26'); u.scale = 1.35; u.place(x, 0.2, z - 0.05); u.face = -s; return u; });
  // things left lying about on a sideboard: a doughnut, and something else to listen to
  const px = R + 2.6, dish = new THREE.Group(), pl = new THREE.Mesh(new THREE.CylinderGeometry(1.7, 1.2, 0.16, 40), paint('#8fc3dd')); pl.position.y = 0.08; pl.castShadow = pl.receiveShadow = true; dish.add(pl);
  const dough = new THREE.Mesh(new THREE.TorusGeometry(0.78, 0.42, 14, 32), paint('#d99a52')), ice = new THREE.Mesh(new THREE.TorusGeometry(0.78, 0.4, 14, 32), paint('#ff8fb8', 0.6)); for (const m of [dough, ice]) { m.rotation.x = Math.PI / 2; m.castShadow = m.receiveShadow = true; dish.add(m); } dough.position.y = 0.52; ice.position.y = 0.62;
  for (let i = 0; i < 22; i++) { const a = i * 2.4, q = 0.78 + Math.sin(i * 5.1) * 0.24, b = slab(0.06, 0.06, 0.2, ['#ffc61a', '#2563d9', '#fff3dd', '#23994a'][i % 4]!, { raw: true }); b.position.set(Math.cos(a) * q, 0.97, Math.sin(a) * q); b.rotation.y = i * 1.3; dish.add(b); }
  w.add(dish, -px, -0.54, 2.2);
  const sleeve = poster(3.5, 3.5, (c, a, b) => { c.fillStyle = '#f5c14e'; c.fillRect(0, 0, a, b); c.fillStyle = '#d8392f'; c.beginPath(); c.arc(a / 2, b * 0.66, a * 0.25, 0, 7); c.fill(); c.fillStyle = '#fff3dd'; c.beginPath(); c.arc(a / 2, b * 0.66, a * 0.07, 0, 7); c.fill(); letter(c, 'Songs for', a / 2, b * 0.13, a * 0.86, b * 0.17, { font: FONT.show, weight: 400, colour: '#5d2b1c' }); letter(c, 'Sitting Down', a / 2, b * 0.29, a * 0.9, b * 0.17, { font: FONT.show, weight: 400, colour: '#5d2b1c' }); }, { px: 90 }); sleeve.rotation.x = -Math.PI / 2; sleeve.rotation.z = -0.16; w.add(sleeve, px + 0.3, -0.42, 4.3);
  // his portrait, naturally
  const fr = slab(5, 5.6, 0.3, '#e0a63a', { raw: true }); w.add(fr, -W * 0.72, 4.2, back - 10.5); const mat = slab(4.2, 4.8, 0.3, '#fff0d0', { raw: true }); w.add(mat, -W * 0.72, 4.6, back - 10.4); w.prop(REGINALD, 4.1, -W * 0.72, 4.85, back - 10.1, { still: true });
  const fr2 = slab(5, 5.6, 0.3, '#e0a63a', { raw: true }); w.add(fr2, W * 0.72, 4.2, back - 10.5); const mat2 = slab(4.2, 4.8, 0.3, '#f7c9d2', { raw: true }); w.add(mat2, W * 0.72, 4.6, back - 10.4); w.prop(GOOSE, 4.2, W * 0.72, 4.85, back - 10.1, { still: true });
  const goose = w.extra(GOOSE, '#ff7f1f'); goose.scale = 1.5; goose.visible = false; goose.place(mouth.x, mouth.y - 1.4, mouth.z + 0.2);
  const signs = new Map<string, THREE.Mesh>(); for (const s of [REAL, ...LURES]) { const m = poster(4.9, 2.3, (c, a, b) => { c.fillStyle = '#ffd34d'; c.fillRect(0, 0, a, b); c.strokeStyle = TINT.ink; c.lineWidth = b * 0.05; c.strokeRect(b * 0.06, b * 0.06, a - b * 0.12, b - b * 0.12); letter(c, s, a / 2, b * 0.55, a * 0.86, b * 0.82, { weight: 800 }); }, { px: 90 }); m.visible = false; w.add(m, mouth.x, mouth.y - 1.15, mouth.z + 0.5); signs.set(s, m); }

  return { R, rec, plat, horn, crank, arm, goose, judges, signs, mouth, bench };
}

/** Two standard lamps for the evening when they go out with the music. Returns everything that shines. */
export function lamps(g: Game, S: Stage): THREE.Object3D[] {
  const w = g.world, out: THREE.Object3D[] = [], warm = new THREE.MeshBasicMaterial({ color: '#ffe29a' }), beam = new THREE.MeshBasicMaterial({ color: '#ffcf6b', transparent: true, opacity: 0.16, depthWrite: false, side: THREE.DoubleSide }), pool = new THREE.MeshBasicMaterial({ color: '#ffd98a', transparent: true, opacity: 0.2, depthWrite: false });
  for (const s of [-1, 1]) {
    const x = s * (S.R + 1.4), z = -S.R - 2.9, cord = slab(0.09, 9, 0.09, '#1d1a26', { raw: true }); w.add(cord, x, 5.6, z);
    const shade = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 1.25, 1.1, 24, 1, true), new THREE.MeshStandardMaterial({ color: '#c8443c', side: THREE.DoubleSide, roughness: 0.8 })); w.add(shade, x, 5.1, z);
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.42, 14, 10), warm); w.add(bulb, x, 4.65, z);
    const cone = new THREE.Mesh(new THREE.CylinderGeometry(1.2, 2.9, 4.9, 28, 1, true), beam); w.add(cone, x, 2.2, z); const spot = new THREE.Mesh(new THREE.CircleGeometry(2.9, 32), pool); spot.rotation.x = -Math.PI / 2; w.add(spot, x, -0.38, z); out.push(bulb, cone, spot);
  }
  const mid = new THREE.Mesh(new THREE.CircleGeometry(S.R * 0.98, 48), pool); mid.rotation.x = -Math.PI / 2; w.add(mid, 0, 0.32, 0); out.push(mid);
  return out;
}
