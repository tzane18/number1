import * as THREE from 'three';
import { DOT, REGINALD } from '../../content/cast';
import type { Game } from '../game';
import { corrugated, disc, FONT, ground, letter, paint, poster, slab } from '../world/kit';
import type { Puppet } from '../world/puppet';
import { LEG, STILT } from './_prance_pose';

/** The Grand Ballroom of the village hall, which on other days is the badminton court. */
export interface Plan { sc: number; rows: number; per: number; gap: number; step: number; deep: number; wide: number; d: number; /** how much higher everybody is on stilts */ lift: number }
/** lit: a grand evening. dim: only the spotlights matter. glow: somebody found the switch, and only shoes, gloves and eyes can be seen */
export type Lamps = 'lit' | 'dim' | 'glow';
export function plan(n: number, edition = ''): Plan {
  const rows = n <= 5 ? 1 : n <= 16 ? 2 : n <= 21 ? 3 : 4, per = Math.ceil(n / rows), sc = n <= 3 ? 1.55 : n <= 5 ? 1.4 : n <= 8 ? 1.32 : n <= 10 ? 1.24 : n <= 12 ? 1.15 : n <= 16 ? 1 : n <= 21 ? 1.08 : n <= 32 ? 1 : 0.84;
  const gap = (n > 12 ? 1.86 : 1.98) * sc, wide = Math.max(9.5, per * gap + (rows > 1 ? gap * 0.5 : 0) + 1.2), step = (rows > 2 ? 0.95 : 1.12) * sc, deep = 1.45 * sc;
  const lift = edition === 'stilts' ? (STILT - LEG) * 0.86 : 0;
  return { sc, rows, per, gap, step, deep, wide, lift, d: Math.max(wide / 0.99, (step * (rows - 1) + (2.5 + lift) * sc + 1.1) / 0.385) };
}

const GOLD = '#f5c04a', WINE = '#7c1f45';
/** One look at the hall must tell you which evening this is. */
interface Look { sky: string; wall: [string, string]; tiles: [string, string][]; steps: [string, string]; edge: string; drape: [string, string]; skirt: string; dot: string }
const PLAIN: Look = { sky: '#123f4f', wall: ['#15506e', '#2f98a0'], tiles: [['#f3dfc0', '#c9506a'], ['#ffe9a8', '#e0708c'], ['#f3dfc0', '#2f8a96'], ['#fff0c8', '#53b4bd']], steps: [WINE, '#5d2a6a'], edge: GOLD, drape: ['#c03262', '#a3244f'], skirt: WINE, dot: '#fff6d8' };
const LOOKS: Record<string, Look> = {
  '': PLAIN, dark: PLAIN,
  ice: { sky: '#8fc3e4', wall: ['#2f7fd6', '#9ad6ff'], tiles: [['#f4fbff', '#a9d6ef'], ['#ffffff', '#bfe3f5'], ['#eef9ff', '#86c3e6'], ['#ffffff', '#9fd2ee']], steps: ['#5b9bd0', '#7fb6e0'], edge: '#ffffff', drape: ['#3f7fc0', '#326aa8'], skirt: '#3f7fc0', dot: '#ffffff' },
  stilts: { sky: '#a8431f', wall: ['#c9502a', '#f6b04a'], tiles: [['#fff0cf', '#3f9a8c'], ['#fff6dc', '#59b8a6'], ['#fff0cf', '#d9562f'], ['#fff6dc', '#ef7a45']], steps: ['#2f7f8c', '#23606e'], edge: '#ffe08a', drape: ['#2f8a96', '#23707c'], skirt: '#23606e', dot: '#fff0b0' },
};

export interface Hall {
  reg: Puppet; dot: Puppet; podX: number; podZ: number; podY: number; top: number;
  /** the big sign: the name of the move and which taps to make */ sign(text: string, taps: number[], span: number, colour: string): void;
  /** 0..1 along the bar, or null */ head(k: number | null): void;
  /** light one star: 0 off, 1 lit, 2 everybody hit it */ star(i: number, v: 0 | 1 | 2): void;
  /** the signs belong to the wide picture. away: nobody sees half a word in a close up. crown: the big one hangs over the winner, just inside this picture */ boards(m: 'up' | 'away' | 'crown', shot?: { y: number; z: number; ly: number; lz: number }): void;
  beat(strong: boolean): void; ball: THREE.Group; rope: THREE.Mesh; R: number; hang(x: number, y: number, z: number): void; anchor: THREE.Vector3; lamps(m: Lamps): void; spot(i: number, x: number, y: number, z: number, on: boolean): void;
}

export function ballroom(g: Game, P: Plan): Hall {
  const w = g.world, L = LOOKS[g.edition] ?? PLAIN, ice = g.edition === 'ice', { sc, rows, step, deep, wide, lift } = P, backZ = -deep * (rows - 1) - 2.6 * sc, top = step * (rows - 1) + (2.5 + lift) * sc, W = wide + 16;
  // floor: big painted tiles that light up with the band
  const f = ground(W * 2.4, 60, ice ? '#7db4d8' : '#3b1c36'); f.position.z = 8; w.set.add(f);
  const cols = 14, ts = (wide + 7) / cols, front = 2.4 * sc + 6.4, deepN = Math.ceil((front - (rows > 1 ? -deep / 2 : backZ)) / ts) + 1, tiles = new THREE.InstancedMesh(new THREE.BoxGeometry(ts * 0.94, 0.12, ts * 0.94), new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.5 }), cols * deepN), o = new THREE.Object3D(), c = new THREE.Color();
  for (let i = 0; i < cols * deepN; i++) { o.position.set(((i % cols) - (cols - 1) / 2) * ts, -0.05, front - Math.floor(i / cols) * ts); o.updateMatrix(); tiles.setMatrixAt(i, o.matrix); }
  tiles.receiveShadow = true; w.set.add(tiles); tiles.position.y = 0;
  const TILE = L.tiles;
  let phase = 0; const lay = (q: number) => { for (let i = 0; i < cols * deepN; i++) tiles.setColorAt(i, c.set(TILE[q]![(i % cols + Math.floor(i / cols)) % 2]!)); tiles.instanceColor!.needsUpdate = true; }; lay(0);
  // steps for the back rows
  for (let r = 1; r < rows; r++) { const s = slab(P.per * P.gap + P.gap * 1.6, step * r + 0.02, deep, L.steps[(r + 1) % 2]!, { raw: true }); w.add(s, 0, 0, -deep * r); const e = slab(P.per * P.gap + P.gap * 1.6, 0.13, 0.1, L.edge, { raw: true }); w.add(e, 0, step * r - 0.1, -deep * r + deep / 2 + 0.03); }
  // chasing bulbs on every edge
  const per = 26, bulbs = new THREE.InstancedMesh(new THREE.SphereGeometry(0.09 * sc + 0.03, 8, 6), new THREE.MeshBasicMaterial({ color: '#ffffff' }), per * Math.max(1, rows - 1)); let run = 0;
  for (let r = 1; r < Math.max(2, rows); r++) for (let i = 0; i < per; i++) { const long = P.per * P.gap + P.gap * 1.5; if (rows === 1) o.position.set((i / (per - 1) - 0.5) * (wide + 6), 0.16, backZ + 1.2); else o.position.set((i / (per - 1) - 0.5) * long, step * r - 0.32 * sc, -deep * r + deep / 2 + 0.06); o.scale.setScalar(1); o.updateMatrix(); bulbs.setMatrixAt((r - 1) * per + i, o.matrix); }
  const chase = () => { run++; for (let i = 0; i < bulbs.count; i++) bulbs.setColorAt(i, c.set((i + run) % 3 ? '#a8752a' : '#fff3b8')); bulbs.instanceColor!.needsUpdate = true; }; chase(); w.set.add(bulbs);
  // the painted wall: a gold sunburst, tall windows, a night full of stars
  const wallH = 17, wall = poster(W * 2.1, wallH, (q, a, b) => {
    const gr = q.createLinearGradient(0, 0, 0, b); gr.addColorStop(0, L.wall[0]); gr.addColorStop(1, L.wall[1]); q.fillStyle = gr; q.fillRect(0, 0, a, b);
    q.save(); q.translate(a / 2, b * 0.86); for (let i = 0; i < 25; i++) { const t = -Math.PI + (i / 25) * Math.PI; q.fillStyle = i % 2 ? 'rgba(255,255,255,.1)' : 'rgba(10,40,80,.12)'; q.beginPath(); q.moveTo(0, 0); q.arc(0, 0, b * 1.1, t, t + Math.PI / 25); q.fill(); }
    q.strokeStyle = 'rgba(245,192,74,.6)'; for (const r of [0.34, 0.37, 0.62, 0.82]) { q.lineWidth = r === 0.37 ? 10 : 5; q.beginPath(); q.arc(0, 0, b * r, Math.PI, 0); q.stroke(); } q.restore();
    for (const s of [-1, 1]) for (let i = 0; i < 3; i++) { const x = a / 2 + s * a * (0.195 + i * 0.075), ww = a * 0.042, y = b * 0.34, hh = b * 0.5; q.fillStyle = '#1b2350'; q.beginPath(); q.moveTo(x - ww / 2, y + hh); q.lineTo(x - ww / 2, y); q.arc(x, y, ww / 2, Math.PI, 0); q.lineTo(x + ww / 2, y + hh); q.fill(); q.fillStyle = '#fff6c9'; for (let k = 0; k < 9; k++) { const u = Math.sin(k * 12.9 + i * 3 + s) * 0.5, v = Math.sin(k * 7.3 + i) * 0.5 + 0.5; q.beginPath(); q.arc(x + u * ww * 0.8, y + v * hh * 0.85, 2 + (k % 3), 0, 7); q.fill(); } q.strokeStyle = GOLD; q.lineWidth = 9; q.beginPath(); q.moveTo(x - ww / 2, y + hh); q.lineTo(x - ww / 2, y); q.arc(x, y, ww / 2, Math.PI, 0); q.lineTo(x + ww / 2, y + hh); q.closePath(); q.stroke(); q.lineWidth = 4; q.beginPath(); q.moveTo(x, y - ww / 2); q.lineTo(x, y + hh); q.moveTo(x - ww / 2, y + hh * 0.4); q.lineTo(x + ww / 2, y + hh * 0.4); q.stroke(); }
    q.fillStyle = L.skirt; q.fillRect(0, b * 0.9, a, b * 0.1); q.fillStyle = GOLD; q.fillRect(0, b * 0.895, a, 7);
  }, { px: 38, depth: 0.3 }); wall.castShadow = false; w.add(wall, 0, -0.4, backZ - 2.2);
  // curtains and gold columns, each side
  for (const s of [-1, 1]) { for (let i = 0; i < 4; i++) { const m = new THREE.Mesh(new THREE.CylinderGeometry(0.7, 0.95, 17, 12), paint(L.drape[i % 2]!)); m.position.set(s * (wide / 2 + 3.6 + i * 1.15), 8, backZ - 0.4 - (i % 2) * 0.3); m.castShadow = m.receiveShadow = true; w.set.add(m); } }
  const lamps = new THREE.InstancedMesh(new THREE.CircleGeometry(0.2, 12), new THREE.MeshBasicMaterial({ color: L.dot, transparent: true, opacity: 0.55, depthWrite: false }), 70), seed = Array.from({ length: 70 }, (_, i) => ({ x: ((i * 0.618) % 1) * (W * 1.1), y: 0.6 + ((i * 0.377) % 1) * 11, s: 0.6 + ((i * 0.23) % 1) }));
  w.set.add(lamps); let drift = 0; w.every(dt => { drift += dt * (H.ball.visible ? 1.3 : 0); for (let i = 0; i < 70; i++) { const q = seed[i]!; o.position.set(((q.x + drift * q.s) % (W * 1.1)) - W * 0.55, q.y, backZ - 1.98); o.scale.setScalar(q.s); o.rotation.set(0, 0, 0); o.updateMatrix(); lamps.setMatrixAt(i, o.matrix); } lamps.instanceMatrix.needsUpdate = true; });

  if (ice) {
    // icicles under every step, and snow, indoors, which nobody has mentioned
    const per2 = 34, n = per2 * Math.max(1, rows - 1), cone = new THREE.ConeGeometry(0.13, 1, 7); cone.translate(0, -0.5, 0); const spikes = new THREE.InstancedMesh(cone, new THREE.MeshStandardMaterial({ color: '#f2fbff', roughness: 0.2, emissive: '#9fd4f2', emissiveIntensity: 0.25 }), n), long = P.per * P.gap + P.gap * 1.55;
    for (let i = 0; i < n; i++) { const r = Math.floor(i / per2) + 1, q = (i * 0.618) % 1; o.position.set(((i % per2) / (per2 - 1) - 0.5) * long, rows === 1 ? 14 : step * r - 0.1, rows === 1 ? backZ : -deep * r + deep / 2 + 0.05); o.rotation.set(0, 0, 0); o.scale.set(sc, sc * (0.22 + q * 0.42), sc); o.updateMatrix(); spikes.setMatrixAt(i, o.matrix); } o.scale.setScalar(1); w.set.add(spikes);
    // it never falls in front of the signs, where a white dot means something
    const N = 170, flakes = new THREE.InstancedMesh(new THREE.CircleGeometry(0.075 * sc, 7), new THREE.MeshBasicMaterial({ color: '#ffffff' }), N); flakes.frustumCulled = false; w.set.add(flakes); let fell = 0;
    w.every(dt => { fell += dt; for (let i = 0; i < N; i++) { const q = (i * 0.618) % 1, k = (i * 0.377) % 1, H2 = 15; o.position.set((q - 0.5) * (wide + 12) + Math.sin(fell * 0.9 + i) * 0.5, H2 - ((fell * (1.2 + k) + k * H2 * 3) % H2), backZ + ((i * 0.23) % 1) * (4.5 * sc - backZ)); o.rotation.set(0, 0, 0); const near = (P.d - backZ) / (P.d - o.position.z); o.scale.setScalar(o.position.x < -(wide / 2 + 1.1) || Math.abs(o.position.x * near) < SW * 0.55 && o.position.y * near > top * 0.8 ? 0.001 : 0.6 + k * 0.8); o.updateMatrix(); flakes.setMatrixAt(i, o.matrix); } o.scale.setScalar(1); flakes.instanceMatrix.needsUpdate = true; });
  }

  // the sign
  const k = (P.d / 17) * 0.88, SW = 8.6 * k, SH = 1.5 * k, board = new THREE.Group(), cv = document.createElement('canvas'); cv.width = 1024; cv.height = Math.round((1024 * SH) / SW); const cx = cv.getContext('2d')!, tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace;
  const face = new THREE.Mesh(new THREE.BoxGeometry(SW, SH, 0.2), [corrugated(), corrugated(), corrugated(), corrugated(), new THREE.MeshBasicMaterial({ map: tex }), corrugated()]); face.position.y = SH / 2 + 0.95 * k; board.add(face);
  const strip = slab(SW, 0.86 * k, 0.2, '#2a1530', { raw: true }); board.add(strip); w.add(board, 0, top + 0.55 * k, backZ + 0.9); const cords = [-1, 1].map(s => { const m = slab(0.06, 14, 0.06, GOLD, { raw: true }); w.add(m, s * SW * 0.42, top + 0.7 * k, backZ + 0.75); return m; });
  const sh = new THREE.Shape(); for (let i = 0; i < 10; i++) { const r = (i % 2 ? 0.17 : 0.37) * k, a = (i / 10) * Math.PI * 2 + Math.PI / 2; if (i) sh.lineTo(Math.cos(a) * r, Math.sin(a) * r); else sh.moveTo(Math.cos(a) * r, Math.sin(a) * r); }
  const stars = new THREE.InstancedMesh(new THREE.ShapeGeometry(sh), new THREE.MeshBasicMaterial({ color: '#fff' }), 8), pin = new THREE.Mesh(new THREE.CircleGeometry(0.2 * k, 20), new THREE.MeshBasicMaterial({ color: '#ffffff' })); board.add(stars, pin); pin.position.set(0, 0.43 * k, 0.2); pin.visible = false;
  const val: number[] = [], pop: number[] = []; let taps: number[] = [], span = 4; const at = (b: number) => (b / span - 0.5) * SW * 0.94 + SW * 0.075;
  const paintStars = () => { stars.count = stars2.count = taps.length; taps.forEach((b, i) => { o.position.set(at(b), 0.43 * k, 0.13); o.rotation.set(0, 0, 0); o.scale.setScalar(1 + (pop[i] ?? 0) * 0.7); o.updateMatrix(); stars.setMatrixAt(i, o.matrix); stars.setColorAt(i, c.set(val[i] === 2 ? '#ffd034' : val[i] === 1 ? '#ff8fb0' : '#7d5a86')); }); stars.instanceMatrix.needsUpdate = true; if (stars.instanceColor) stars.instanceColor.needsUpdate = true; };
  w.every(dt => { let any = false; for (let i = 0; i < pop.length; i++) if (pop[i]! > 0) { pop[i] = Math.max(0, pop[i]! - dt * 4); any = true; } if (any) paintStars(); });
  stars.setColorAt(0, c.set('#fff'));
  // the same sign again over the little stage, so that nobody has to look for it
  const twin = new THREE.Group(), stars2 = new THREE.InstancedMesh(stars.geometry, stars.material, 8), pin2 = pin.clone(); stars2.instanceMatrix = stars.instanceMatrix; stars2.instanceColor = stars.instanceColor; stars2.frustumCulled = stars.frustumCulled = false;
  twin.add(new THREE.Mesh(face.geometry, face.material), new THREE.Mesh(strip.geometry, strip.material), stars2, pin2); twin.children[0]!.position.copy(face.position); twin.scale.setScalar(5.9 / SW); w.add(twin, -(wide / 2 + 5.4), 4.02 + lift * 1.12, -0.95);
  board.traverse(m => { m.castShadow = false; });
  // the house lamps
  const fill = new THREE.HemisphereLight('#fff6ea', '#c98a9a', 0.95); w.set.add(fill);

  // the mirror ball
  const R = (1.05 + Math.min(2, rows - 1) * 0.28) * sc + 0.25, ball = new THREE.Group(), mt = document.createElement('canvas'); mt.width = 512; mt.height = 256; const q = mt.getContext('2d')!; q.fillStyle = '#4a5a78'; q.fillRect(0, 0, 512, 256); const TC = ['#ffffff', '#dfe9f7', '#a9c0dc', '#7f9cc4', '#f7d9e8', '#fff2c2', '#bfe6ee']; for (let y = 0; y < 14; y++) for (let x = 0; x < 28; x++) { q.fillStyle = TC[(x * 7 + y * 11 + ((x * y) % 5)) % TC.length]!; q.fillRect(x * 18.3 + 1, y * 18.3 + 1, 15.8, 15.8); }
  const bt = new THREE.CanvasTexture(mt); bt.colorSpace = THREE.SRGBColorSpace; const shine = new THREE.MeshStandardMaterial({ map: bt, roughness: 0.25, emissive: '#ffffff', emissiveMap: bt, emissiveIntensity: 0.25 }), globe = new THREE.Mesh(new THREE.SphereGeometry(R, 28, 18), shine); globe.castShadow = false; ball.add(globe); const cap = new THREE.Mesh(new THREE.CylinderGeometry(R * 0.2, R * 0.26, R * 0.22, 14), paint(GOLD)); cap.position.y = R * 1.03; ball.add(cap); w.set.add(ball);
  const rope = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 1, 6), paint(GOLD)); w.set.add(rope); const anchor = new THREE.Vector3(0, P.d * 0.62 + 5, 0.3), v = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);

  // the dancing teachers have a little stage of their own
  const podX = -(wide / 2 + 5.4), podZ = 1.2, podY = 0.7, pod = disc(2.7, 0.7, WINE, 40); w.add(pod, podX, podY, podZ); const rim = disc(2.5, 0.05, GOLD, 40); w.add(rim, podX, podY + 0.04, podZ);
  const back = poster(7.2, 6.2 + lift, (e, a, b) => { e.fillStyle = '#c03262'; e.fillRect(0, 0, a, b); e.save(); e.translate(a / 2, b * 0.95); for (let i = 0; i < 17; i += 2) { const t = -Math.PI + (i / 17) * Math.PI; e.fillStyle = 'rgba(255,220,140,.35)'; e.beginPath(); e.moveTo(0, 0); e.arc(0, 0, b * 1.3, t, t + Math.PI / 17); e.fill(); } e.restore(); e.strokeStyle = GOLD; e.lineWidth = 14; e.strokeRect(12, 12, a - 24, b - 24); }, { px: 90 }); w.add(back, podX, 0.3, podZ - 2.4);
  const reg = w.extra(REGINALD, '#24305e', 384), dot = w.extra(DOT, '#f56fae', 384); if (lift) reg.legLen = dot.legLen = STILT; reg.scale = dot.scale = 1.12; reg.place(podX - 1.3, podY + 0.08, podZ); dot.place(podX + 1.3, podY + 0.08, podZ + 0.1);

  const cones = [0, 1, 2].map(() => { const m = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 1.7, 14, 28, 1, true), new THREE.MeshBasicMaterial({ color: '#fff2c0', transparent: true, opacity: 0.05, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending })); m.visible = false; w.set.add(m); const p = new THREE.Mesh(new THREE.CircleGeometry(1.7, 32), new THREE.MeshBasicMaterial({ color: '#fff0b8', transparent: true, opacity: 0.45, depthWrite: false })); p.rotation.x = -Math.PI / 2; p.visible = false; w.set.add(p); return [m, p] as const; });
  // three real lamps, steep enough to miss the people standing behind
  const spots = [0, 1, 2].map(() => { const m = new THREE.SpotLight('#fff3d2', 0, 0, 0.17, 0.35, 0); w.set.add(m, m.target); return m; });
  // in the dark: shoes, gloves and eyes are painted with something that the village hall is not allowed to own
  type Part = { mesh: THREE.InstancedMesh }; const crew = w.crew as unknown as Record<'shoes' | 'soles' | 'hands' | 'eyes', Part>, KEYS = ['shoes', 'soles', 'hands', 'eyes'] as const; let own: THREE.Material[] | null = null;
  const glow = (on: boolean) => {
    if (on && !own) { own = KEYS.map(k => crew[k].mesh.material as THREE.Material); for (const k of KEYS) crew[k].mesh.material = new THREE.MeshBasicMaterial({ color: k === 'soles' ? '#cfe6ff' : '#ffffff' }); }
    else if (!on && own) { KEYS.forEach((k, i) => { (crew[k].mesh.material as THREE.Material).dispose(); crew[k].mesh.material = own![i]!; }); own = null; }
  };
  const H: Hall = {
    reg, dot, podX, podZ, podY: podY + 0.08, top, ball, rope, R, anchor,
    sign(text, t, sp, colour) { cx.fillStyle = colour; cx.fillRect(0, 0, cv.width, cv.height); cx.strokeStyle = GOLD; cx.lineWidth = 14; cx.strokeRect(9, 9, cv.width - 18, cv.height - 18); letter(cx, text, cv.width / 2, cv.height * 0.54, cv.width * 0.86, cv.height * 0.72, { font: FONT.show, colour: '#fffaf0', weight: 400 }); tex.needsUpdate = true; taps = t; span = sp; val.length = pop.length = 0; for (const _ of t) { val.push(0); pop.push(0); } paintStars(); },
    head(p) { pin.visible = pin2.visible = p !== null; if (p !== null) { pin.position.x = at(p * span); pin.position.y = 0.43 * k + Math.abs(Math.sin(p * span * Math.PI)) * 0.22 * k; pin2.position.copy(pin.position); } },
    star(i, s) { if (i >= val.length) return; val[i] = s; if (s) pop[i] = s === 2 ? 1 : 0.5; paintStars(); },
    boards(m, shot) {
      board.visible = m !== 'away'; twin.visible = m === 'up'; strip.visible = m !== 'crown'; for (const q of cords) q.visible = board.visible;
      const f = m === 'crown' && shot ? (6 * sc) / SW : 1, z = m !== 'crown' ? backZ + 0.9 : 1.2 * sc; let y = top + 0.55 * k;
      if (m === 'crown' && shot) y = shot.y + (shot.z - z) * Math.tan(Math.atan((shot.ly - shot.y) / (shot.z - shot.lz)) + Math.PI / 12) - 0.3 * sc - (SH + 0.95 * k) * f;
      board.scale.setScalar(f); board.position.set(0, y, z); cords.forEach((q, i) => q.position.set((i ? 1 : -1) * SW * 0.42 * f, m === 'crown' ? y + (SH * 0.9 + 0.95 * k) * f : top + 0.7 * k, z - 0.15));
    },
    beat(strong) { phase = (phase + 1) % 2; lay(phase + (strong ? 2 : 0)); chase(); },
    hang(x, y, z) { ball.position.set(x, y, z); rope.visible = true; v.set(anchor.x - x, anchor.y - y, anchor.z - z); const L = v.length(); rope.scale.y = L; rope.position.set((x + anchor.x) / 2, (y + anchor.y) / 2, (z + anchor.z) / 2); rope.quaternion.setFromUnitVectors(up, v.normalize()); },
    lamps(m) {
      w.light(m === 'lit' ? 'theatre' : 'night', { sky: m === 'lit' ? L.sky : m === 'dim' ? '#0b1226' : '#04050c', spread: wide * 0.62 + 5 }); fill.intensity = m === 'lit' ? 0.95 : m === 'dim' ? 0.1 : 0; glow(m === 'glow');
      const hemi = (w as unknown as { hemi: THREE.HemisphereLight }).hemi; if (m === 'dim') { hemi.intensity = 0.5; w.sun.intensity = 0.4; } else if (m === 'glow') { hemi.intensity = 0.16; w.sun.intensity = 0.05; } shine.emissiveIntensity = m === 'glow' ? 0.8 : 0.25;
    },
    spot(i, x, y, z, on) { const [m, p] = cones[i]!, s = spots[i]!; m.visible = p.visible = on; m.position.set(x, y + 7, z); p.position.set(x, y + 0.05, z); s.intensity = on ? 3.4 : 0; s.position.set(x, y + 12 * sc, z + 8 * sc); s.target.position.set(x, y + (1.2 + lift) * sc, z); },
  };
  return H;
}
