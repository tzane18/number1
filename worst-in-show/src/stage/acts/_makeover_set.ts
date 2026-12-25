import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { DOT, REGINALD } from '../../content/cast';
import type { Game } from '../game';
import type { Player } from '../players';
import { bunting, cutShape, disc, FONT, letter, paint, poster, slab, TINT } from '../world/kit';
import type { Puppet } from '../world/puppet';
import type { World } from '../world/world';
import { CHICKEN, GLOVE, JUNK, LOST, posh } from './_makeover_art';

/** The two rooms of The Makeover: backstage with its changing booths, and the runway. */
export const GOLD = '#f5b52e';
const box = (w: number, h: number, d: number, x: number, y: number, z: number) => { const g = new THREE.BoxGeometry(w, h, d); g.translate(x, y + h / 2, z); return g; };
const solid = (g: THREE.BufferGeometry, m: THREE.Material, cast = true) => { const o = new THREE.Mesh(g, m); o.castShadow = cast; o.receiveShadow = true; return o; };
/** cloth hanging in folds, origin at the middle of the rail */
function drape(w: number, h: number, folds: number, deep = 0.09): THREE.BufferGeometry { const g = new THREE.PlaneGeometry(w, h, folds * 6, 1); g.translate(0, -h / 2, 0); const p = g.attributes.position as THREE.BufferAttribute; for (let i = 0; i < p.count; i++) p.setZ(i, Math.sin((p.getX(i) / w) * folds * Math.PI * 2) * deep * (p.getY(i) < -0.1 ? 1.25 : 0.8)); g.computeVertexNormals(); return g; }
/** picture on a plain card with one draw call */
export function card(w: number, h: number, draw: (g: CanvasRenderingContext2D, W: number, H: number) => void, px = 130): THREE.Mesh { const c = document.createElement('canvas'); c.width = Math.round(w * px); c.height = Math.round(h * px); draw(c.getContext('2d')!, c.width, c.height); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ map: t, roughness: 0.95 })); }
function bulbs(w: World, pts: [number, number, number][], r = 0.12) { const lamps = [0, 1].map(() => new THREE.MeshBasicMaterial({ color: '#fff3c4' })), geo = new THREE.SphereGeometry(r, 8, 6), o = new THREE.Object3D(); for (const k of [0, 1]) { const l = pts.filter((_, i) => i % 2 === k), m = new THREE.InstancedMesh(geo, lamps[k]!, l.length); l.forEach((p, i) => { o.position.set(...p); o.updateMatrix(); m.setMatrixAt(i, o.matrix); }); m.frustumCulled = false; w.set.add(m); } w.every((_, t) => { const k = Math.floor(t * 3) % 2; lamps[k]!.color.set('#fffbe2'); lamps[1 - k]!.color.set('#e0a032'); }); }
/** whoever is talking, talks */
function natter(g: Game, r: Puppet, d: Puppet) { let n = 0; g.world.every((dt, t) => { const k = Math.floor(t * 9); if (k === n || dt <= 0) return; n = k; const l = g.talk.log[g.talk.log.length - 1], who = g.talk.busy ? l?.who : ''; if (who === 'R') r.punch(0.09); if (who === 'D') d.punch(0.09); }); }

// ================================================================== backstage
export interface Booth { p: Player; x: number; y: number; z: number; room: THREE.Group; curtain: THREE.Mesh; lamp: THREE.Mesh; halo: THREE.Mesh; thumb: THREE.Mesh; u: Puppet; /** how hard it is rattling */ shake: number; next: number; done: boolean; doneAt: number }
export interface Backstage { booths: Booth[]; reginald: Puppet; dot: Puppet; chicken: Puppet; shot: { x: number; y: number; z: number; lx: number; ly: number; lz: number; fov: number }; /** half the width of what can be seen */ wide: number; toss(b: Booth): void; beam: THREE.Mesh }
const CW = 2.5, CH = 3.75;
export const RED = new THREE.Color('#ff5a3c'), BLUE = new THREE.Color('#8fc0ff'), GREEN = new THREE.Color('#5dff8a');

export function buildBackstage(g: Game, ps: Player[]): Backstage {
  const w = g.world, n = ps.length, margin = n > 16 ? 3.8 : 6.6;
  let rows = 1, high = 1e9; for (let r = 1; r <= 4; r++) { const v = Math.max((Math.ceil(n / r) * CW + margin) / 1.74, (r * CH + 0.4) / 0.75); if (v < high - 0.01) { high = v; rows = r; } }
  const cols = Math.ceil(n / rows), H = rows * CH + 0.4, W = cols * CW, d = high / 0.536, wide = high * 0.89;
  w.light('theatre', { sky: '#4a2440', spread: Math.max(9, wide * 0.8) });

  // the room: striped wallpaper, a plank floor, far too many bulbs
  const wall = card(60, 26, (c, a, b) => { for (let i = 0; i < 60; i++) { c.fillStyle = i % 2 ? '#8d3f63' : '#99486d'; c.fillRect((i * a) / 60, 0, a / 60 + 1, b); } c.fillStyle = '#b9668a'; for (let i = 0; i < 60; i++) for (let j = 0; j < 12; j++) { c.beginPath(); c.arc(((i + 0.5) * a) / 60, ((j + (i % 2 ? 0.25 : 0.75)) * b) / 12, a / 480, 0, 7); c.fill(); } }, 24); w.add(wall, 0, 12, -rows * 0.8 - 1.5); wall.receiveShadow = true;
  const planks: THREE.BufferGeometry[] = []; for (let i = 0; i < 40; i++) planks.push(box(1.44, 0.3, 22, (i - 19.5) * 1.5, -0.3, 6)); w.set.add(solid(mergeGeometries(planks), paint('#b98552'), false)); w.add(slab(70, 0.2, 30, '#6d4a30', { raw: true }), 0, -0.6, 6);
  const rug = disc(1, 0.05, '#c2405a', 40); rug.scale.set(W * 0.42 + 2, 1, 2); w.add(rug, 0, 0.04, 3.6);

  // booths, all cut from the same roll of card
  const frame = mergeGeometries([box(0.18, CH - 0.25, 1.3, -CW / 2 + 0.1, 0, 0), box(0.18, CH - 0.25, 1.3, CW / 2 - 0.1, 0, 0), box(CW, 0.16, 1.4, 0, CH - 0.4, 0), box(CW - 0.2, 0.75, 0.14, 0, CH - 1.12, 0.56)]);
  const back = box(CW - 0.1, CH - 0.3, 0.08, 0, 0, -0.62), cloth = drape(CW - 0.42, 2.08, 5), lampG = new THREE.SphereGeometry(0.15, 12, 8), haloG = new THREE.CircleGeometry(0.42, 20);
  const thumb = w.prop(GLOVE, 1.12, 0, -20, 0, { still: true, res: 192 }).mesh, wood = [paint('#e0b67c'), paint('#d5a768')], dark = paint('#5a2c49');
  const last = n - (rows - 1) * cols;
  const booths = ps.map((p, i): Booth => {
    // the short row, if there is one, sits on top
    const r = Math.floor(i / cols), c = i % cols, m = r === rows - 1 ? last : cols, x = (c - (m - 1) / 2) * CW, y = 0.2 + r * CH, z = -r * 0.8, room = new THREE.Group();
    room.add(solid(frame, wood[(c + r) % 2]!), solid(back, dark, false));
    const curtain = solid(cloth, new THREE.MeshStandardMaterial({ color: p.c, roughness: 0.9, side: THREE.DoubleSide })); curtain.position.set(0, CH - 1.08, 0.5); room.add(curtain);
    const name = card(CW - 0.34, 0.66, (q, a, b) => { q.fillStyle = TINT.paper; q.fillRect(0, 0, a, b); q.strokeStyle = p.c; q.lineWidth = 13; q.strokeRect(6, 6, a - 12, b - 12); letter(q, p.name, a / 2, b * 0.54, a * 0.87, b * 0.7); }); name.position.set(0, CH - 0.74, 0.66); room.add(name);
    const lamp = new THREE.Mesh(lampG, new THREE.MeshBasicMaterial({ color: p.extra === 'walk' ? BLUE : RED })); lamp.position.set(0, CH - 0.12, 0.66); const halo = new THREE.Mesh(haloG, new THREE.MeshBasicMaterial({ color: p.extra === 'walk' ? BLUE : RED, transparent: true, opacity: 0.3, blending: THREE.AdditiveBlending, depthWrite: false })); halo.position.set(0, CH - 0.12, 0.7); room.add(lamp, halo);
    const t = thumb.clone(); t.visible = false; t.position.set(CW / 2 - 0.62, 1.1, 0.8); room.add(t);
    w.add(room, x, y, z);
    const u = w.puppet(p, p.look); u.scale = 0.84; u.place(x, y, z - 0.05); u.face = i % 2 ? 1 : -1;
    return { p, x, y, z, room, curtain, lamp, halo, thumb: t, u, shake: 0, next: g.now + g.rng.range(0.2, 2.6), done: false, doneAt: 0 };
  });
  for (let r = 0; r < rows; r++) { const m = r === rows - 1 ? last : cols; w.add(slab(m * CW + 0.5, 0.2, 1.7, '#c8935a'), 0, r * CH, -r * 0.8 + 0.1); if (r) w.add(slab(m * CW + 0.3, r * CH, 0.3, '#a97545', { raw: true }), 0, 0, -r * 0.8 - 0.75); }

  // what a dressing room needs
  const side = W / 2 + margin / 4 + 0.35;
  const reginald = w.extra(REGINALD, '#1d1a26', 320), dot = w.extra(DOT, '#ff8a1f', 256), big = n > 16 ? 1.25 : n > 6 ? 1.12 : 1; reginald.scale = 1.2 * big; dot.scale = big; reginald.place(-side, 0, 1.6); dot.place(side, 0, 1.6); dot.face = -1; natter(g, reginald, dot);
  for (const s of [-1, 1]) {
    const m = new THREE.Group(), R = 1.25; const rim = disc(R, 0.14, GOLD, 40), glass = disc(R * 0.82, 0.05, '#cfeaf2', 40); rim.rotation.x = glass.rotation.x = Math.PI / 2; glass.position.z = 0.1; m.add(rim, glass); w.add(m, s * side, 4.4, -0.9); w.add(slab(0.22, 3.3, 0.2, '#c98f4e', { raw: true }), s * side, 0, -1);
    bulbs(w, Array.from({ length: 12 }, (_, i) => [s * side + Math.cos((i / 12) * Math.PI * 2) * R * 0.92, 4.4 + Math.sin((i / 12) * Math.PI * 2) * R * 0.92, -0.72] as [number, number, number]), 0.1);
    // a rail of things nobody chose
    const X = s * (side + 3.9); w.add(slab(4.2, 0.1, 0.1, TINT.ink, { raw: true }), X, 3.1, -0.6); ['#58b9f0', '#ffc61a', '#f56fae', '#9bd12f', '#8a3fd1', '#ff7f1f'].forEach((c, i) => { const o = cutShape([-0.12, 0, 0.12, 0, 0.42, -0.35, 0.24, -0.5, 0.5 + (i % 3) * 0.12, -1.9 - (i % 2) * 0.4, -0.5 - (i % 3) * 0.12, -1.9 - (i % 2) * 0.4, -0.24, -0.5, -0.42, -0.35], 0.06, c); w.add(o, X + (i - 2.5) * 0.68, 3.1, -0.6 + (i % 2) * 0.12); w.every((_, t) => { o.rotation.z = Math.sin(t * 1.3 + i) * 0.05; }); });
  }
  const top = H + 0.55; if (rows === 1) { const s = poster(6.6, 1.15, (c, a, b) => { c.fillStyle = TINT.red; c.fillRect(0, 0, a, b); c.strokeStyle = GOLD; c.lineWidth = 12; c.strokeRect(12, 12, a - 24, b - 24); letter(c, 'Changing Rooms', a / 2, b * 0.54, a * 0.84, b * 0.62, { font: FONT.show, weight: 400, colour: TINT.paper }); }); w.add(s, 0, top - 0.1, -0.3); }
  w.add(bunting([-wide * 1.1, H + 1.2, -rows * 0.8 - 1], [wide * 1.1, H + 1.2, -rows * 0.8 - 1], Math.round(wide * 2)));

  // everything that flies out over the top, and then lies about
  const kinds = [...JUNK, ...LOST].map(([q, h]) => w.prop(q, h, 0, -30, 0, { still: true, res: 128 }).mesh), pool = Array.from({ length: 45 }, (_, i) => { const m = kinds[i % kinds.length]!.clone(); m.visible = false; w.set.add(m); return { m, vx: 0, vy: 0, vz: 0, spin: 0, live: false, rest: 0, lie: 0 }; }); let at = g.rng.int(0, 44);
  const toss = (b: Booth) => { const q = pool[at = (at + 7) % 45]!; q.m.visible = true; q.live = true; q.lie = 0; q.m.position.set(b.x, b.y + 2.6, b.z + 0.95); q.m.rotation.set(0, 0, 0); const k = 1 + (H / 12) * 0.5; q.vx = g.rng.range(-3.2, 3.2); q.vy = g.rng.range(5, 8.4); q.vz = g.rng.range(1.6, 3.6) * k; q.spin = g.rng.range(-9, 9); q.rest = g.rng.range(0, 0.06); w.bits.burst(g.rng.chance(0.4) ? 'feather' : 'puff', b.x, b.y + 2.7, b.z + 0.9, 4, { speed: 2.4, life: 1.1, ...(g.rng.chance(0.5) ? { colours: ['#fff', '#ffd6e6', b.p.c] } : {}) }); g.play(g.rng.pick(['whoosh', 'pop', 'boing', 'squeak'] as const), { vol: 0.24, rate: g.rng.range(0.8, 1.5), pan: b.x / wide }); };
  w.every(dt => { for (const q of pool) if (q.live) {
    const m = q.m; q.vy -= 15 * dt; m.position.x += q.vx * dt; m.position.y += q.vy * dt; m.position.z = Math.min(6.4, m.position.z + q.vz * dt); m.rotation.z += q.spin * dt;
    for (const u of [reginald, dot]) if (q.vy < 0 && m.position.y > 0.6 && Math.abs(m.position.x - u.x) < 0.9 && m.position.y < u.tall) { q.vx *= -0.7; q.vy = 4; q.vz = 2; u.jolt(0.22); u.punch(-0.2); g.play('squeak', { vol: 0.4, rate: 0.7 }); break; }
    if (m.position.y < 0.05 && q.vy < 0) { if (q.vy < -5) { q.vy *= -0.32; q.vx *= 0.5; q.vz *= 0.4; q.spin *= 0.4; m.position.y = 0.05; g.play('thud', { vol: 0.12, rate: 1.5 }); } else { q.live = false; m.position.y = 0.06 + q.rest; m.rotation.x = -1.15; } } } });
  const chicken = w.extra(CHICKEN, '#ff8a1f', 256); chicken.scale = 0.8; chicken.visible = false; chicken.place(0, -9, 0);
  const beamG = new THREE.ConeGeometry(1.7, 16, 28, 1, true); beamG.translate(0, -8, 0); const beam = new THREE.Mesh(beamG, new THREE.MeshBasicMaterial({ color: '#fff0b8', transparent: true, opacity: 0.11, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide })); beam.visible = false; w.set.add(beam);
  const ly = high * 0.5 - high * 0.135; return { booths, reginald, dot, chicken, wide, toss, beam, shot: { x: 0, y: ly + d * 0.07, z: d + 0.4, lx: 0, ly, lz: 0, fov: 30 } };
}

// ================================================================== the runway
/** Heights and places everybody agrees on. The runway comes straight at the camera. */
export const RUN = { y: 1, door: -5.4, stairs: -3.9, foot: -1.5, front: 7.4, high: 1.9 } as const;
/** how high the floor is at this depth, once you are over the runway */
export const floorAt = (z: number) => (z <= RUN.stairs ? RUN.y + RUN.high : z >= RUN.foot ? RUN.y : RUN.y + RUN.high * (1 - (Math.floor(((z - RUN.stairs) / (RUN.foot - RUN.stairs)) * 5) + 1) / 5) + 0);
/** the house lights are down: whoever is not on the runway sits in the dark */
export function dim(u: Puppet, on = true) { u.flashColour.set('#24153d'); u.flash = on ? 0.5 : 0; }
export interface Shade { body: THREE.Mesh; legs: THREE.Mesh[]; g: THREE.Group; u: Puppet | null; x: number }
export interface Runway { reginald: Puppet; dot: Puppet; chicken: Puppet; crowd: Puppet[]; /** black shapes on the lit cloth */ shades: Shade[]; /** 0 shut, 1 open */ part: number; bags: THREE.Group[]; flash(x?: number): void; shot: { x: number; y: number; z: number; lx: number; ly: number; lz: number; fov: number }; /** half width of the end */ tw: number; spots: THREE.Mesh[]; /** the bright circle on the floor */ pool: THREE.Mesh; hood: THREE.Mesh; throwRose(from: number, x: number, z: number, y: number, colour: string): void }

export function buildRunway(g: Game, size: number, people: number): Runway {
  const w = g.world, tw = [2.9, 3.1, 3.9, 4.9, 6.1][size - 1]!, sw = 2.1, d = [11.2, 11.4, 12, 12.6, 13.6][size - 1]!;
  w.light('night', { sky: '#120b22', spread: 13 });
  w.add(slab(70, 0.3, 44, '#1d1233', { raw: true }), 0, -0.3, 6);
  const wall = slab(46, 17, 0.4, '#23143f', { raw: true }); wall.castShadow = false; w.add(wall, 0, -0.3, -8.6);
  // cardboard sun rays behind the door, in two shades of midnight
  const rays: THREE.BufferGeometry[] = []; for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI + 0.03, b = a + Math.PI / 24, s = new THREE.Shape(); s.moveTo(0, 0); s.lineTo(Math.cos(a) * 19, Math.sin(a) * 19); s.lineTo(Math.cos(b) * 19, Math.sin(b) * 19); rays.push(new THREE.ShapeGeometry(s)); } const sun = new THREE.Mesh(mergeGeometries(rays), paint('#33205c')); w.add(sun, 0, 3.6, -8.35);

  // runway, white and very shiny in everybody's imagination
  const paper = paint('#f9d9e8'), glow = new THREE.MeshBasicMaterial({ color: '#ff8fc4' });
  const top = mergeGeometries([box(sw * 2, 0.16, 6.6, 0, RUN.y - 0.16, 1.6), box(tw * 2, 0.16, 3.6, 0, RUN.y - 0.155, RUN.front - 1.8)]); w.set.add(solid(top, paper));
  w.set.add(solid(mergeGeometries([box(sw * 2 - 0.2, RUN.y - 0.16, 6.4, 0, 0, 1.6), box(tw * 2 - 0.2, RUN.y - 0.16, 3.4, 0, 0, RUN.front - 1.8)]), paint('#c13b7d')));
  const strip = mergeGeometries([box(tw * 2 + 0.06, 0.1, 0.06, 0, RUN.y - 0.13, RUN.front + 0.02), box(0.06, 0.1, 5.4, -sw - 0.02, RUN.y - 0.13, 1.1), box(0.06, 0.1, 5.4, sw + 0.02, RUN.y - 0.13, 1.1)]); w.set.add(new THREE.Mesh(strip, glow)); w.every((_, t) => { glow.color.setHSL(0.92 + Math.sin(t * 0.7) * 0.06, 1, 0.74 + Math.sin(t * 6) * 0.06); });
  const front = card(4.6, 0.62, (c, a, b) => { c.fillStyle = '#c13b7d'; c.fillRect(0, 0, a, b); letter(c, 'Worst in Show', a / 2, b * 0.54, a * 0.9, b * 0.86, { font: FONT.show, weight: 400, colour: '#ffe3f0' }); }); w.add(front, 0, 0.42, RUN.front - 0.09);
  const lights: [number, number, number][] = []; for (let i = 0; i < 9; i++) for (const s of [-1, 1]) lights.push([s * (sw - 0.14), RUN.y + 0.05, -1.2 + i * 0.6]); for (let i = 0; i < 16; i++) lights.push([((i + 0.5) / 16 - 0.5) * 2 * (tw - 0.1), RUN.y + 0.05, RUN.front - 0.14]); bulbs(w, lights, 0.1);

  // stairs wide enough for a family, and a landing
  for (let i = 0; i < 5; i++) { const h = RUN.y + RUN.high * (1 - (i + 1) / 5), dz = (RUN.foot - RUN.stairs) / 5; if (h > 0.01) w.add(slab(13, h, dz + 0.02, i % 2 ? '#8d5aa0' : '#7c4a91', { raw: true }), 0, 0, RUN.stairs + (i + 0.5) * dz); }
  w.add(slab(13, RUN.y, 1.5, '#6d3f84', { raw: true }), 0, -0.01, RUN.foot + 0.75);
  w.add(slab(13, RUN.y + RUN.high, 3.6, '#9a68ab', { raw: true }), 0, 0, RUN.stairs - 1.8);

  // the door: a lit sheet, with two halves that fly apart
  const fy = RUN.y + RUN.high, DH = 4.3, DW = 5.4, lit = new THREE.MeshBasicMaterial({ color: '#ffd9a8' }); const sheetG = drape(DW / 2 + 0.05, DH, 5, 0.07), part = [-1, 1].map(s => { const t = document.createElement('canvas'); t.width = 256; t.height = 128; const c = t.getContext('2d')!; const gr = c.createLinearGradient(0, 0, 0, 128); gr.addColorStop(0, '#ffc98a'); gr.addColorStop(0.55, '#fff3d2'); gr.addColorStop(1, '#ffd9a0'); c.fillStyle = gr; c.fillRect(0, 0, 256, 128); for (let i = 0; i < 5; i++) { const f = c.createLinearGradient(i * 51, 0, (i + 1) * 51, 0); f.addColorStop(0, 'rgba(190,90,40,0)'); f.addColorStop(0.75, 'rgba(190,90,40,.2)'); f.addColorStop(1, 'rgba(190,90,40,0)'); c.fillStyle = f; c.fillRect(i * 51, 0, 52, 128); } const tx = new THREE.CanvasTexture(t); tx.colorSpace = THREE.SRGBColorSpace; const m = new THREE.Mesh(sheetG, new THREE.MeshBasicMaterial({ map: tx, side: THREE.DoubleSide })); const h = new THREE.Group(); m.position.x = -s * (DW / 4); h.add(m); w.add(h, s * DW / 2, fy + DH, RUN.door); return h; }); lit.dispose();
  w.add(new THREE.Mesh(new THREE.PlaneGeometry(DW, DH), new THREE.MeshBasicMaterial({ color: '#ff9d5c' })), 0, fy + DH / 2, RUN.door - 0.9);
  for (const s of [-1, 1]) { w.add(slab(0.5, DH + 0.2, 0.7, GOLD, { raw: true }), s * (DW / 2 + 0.25), fy, RUN.door); for (let i = 0; i < 4; i++) { const c = solid(new THREE.CylinderGeometry(0.5, 0.62, 9, 12), paint(i % 2 ? '#8e2358' : '#a92d6a')); w.add(c, s * (DW / 2 + 1.05 + i * 0.85), fy + 4.1, RUN.door - 1 - i * 0.25); } }
  const sign = poster(8.8, 1.5, (c, a, b) => { c.fillStyle = '#c13b7d'; c.fillRect(0, 0, a, b); c.strokeStyle = GOLD; c.lineWidth = 14; c.strokeRect(14, 14, a - 28, b - 28); letter(c, 'The Makeover', a / 2, b * 0.53, a * 0.82, b * 0.7, { font: FONT.show, weight: 400, colour: '#fff6e6' }); }, { depth: 0.3 }); w.add(sign, 0, fy + DH + 0.15, RUN.door + 0.3);
  const ring: [number, number, number][] = []; for (let i = 0; i < 34; i++) { const t = (i / 34) * 20.6, y = fy + DH + 0.15; ring.push(t < 8.8 ? [t - 4.4, y + 1.5, RUN.door + 0.5] : t < 10.3 ? [4.4, y + 1.5 - (t - 8.8), RUN.door + 0.5] : t < 19.1 ? [4.4 - (t - 10.3), y, RUN.door + 0.5] : [-4.4, y + (t - 19.1), RUN.door + 0.5]); } bulbs(w, ring, 0.11);

  // shadows on the sheet, rather bigger than life
  const legG = new THREE.PlaneGeometry(0.13, 1.1); legG.translate(0, -0.45, 0); const black = new THREE.MeshBasicMaterial({ color: '#2a1026' }), flat = new THREE.PlaneGeometry(1, 1); flat.translate(0, 0.5, 0);
  const shades = Array.from({ length: size }, (): Shade => { const q = new THREE.Group(), body = new THREE.Mesh(flat, new THREE.MeshBasicMaterial({ color: '#2a1026', alphaTest: 0.4, side: THREE.DoubleSide })); q.add(body); const legs = [-1, 1].map(s => { const l = new THREE.Mesh(legG, black); l.position.set(s * 0.26, 0.98, -0.01); q.add(l); return l; }); q.visible = false; w.add(q, 0, fy, RUN.door + 0.16); return { body, legs, g: q, u: null, x: 0 }; });

  // front row: people who are never surprised, in hats
  const crowd: Puppet[] = [], chair: THREE.BufferGeometry[] = [], per = 3;
  for (let i = 0; i < per * 2; i++) { const s = i % 2 ? 1 : -1, j = Math.floor(i / 2), x = s * (sw + 1.5 + (j % 2) * 0.35), z = 2.95 - j * 1.15, u = w.extra(posh(i + g.rng.int(0, 1) * 2), '#1d1a26', 160); u.scale = 0.92; dim(u); u.place(x, 0.72, z); u.mood = 'sit'; u.face = -s; crowd.push(u); chair.push(box(1.2, 0.72, 0.9, x, 0, z)); }
  w.set.add(solid(mergeGeometries(chair), paint(GOLD)));
  const reginald = w.extra(REGINALD, '#1d1a26', 320), dot = w.extra(DOT, '#ff8a1f', 256); reginald.scale = 1.55; dot.scale = 1.35; const rx = 7.2; reginald.place(-rx, 2.3, -0.9); dot.place(rx, 2.3, -0.9); dot.face = -1; natter(g, reginald, dot);
  for (const s of [-1, 1]) { w.add(slab(2.4, 2.3, 1.8, '#5b3a8f'), s * rx, 0, -1.1); const f = disc(0.62, 0.1, GOLD, 32); f.rotation.x = Math.PI / 2; w.add(f, s * rx, 1.35, -0.12); }
  // benches for whoever has already walked
  for (let j = 0; j < Math.ceil(people / 6); j++) for (const s of [-1, 1]) w.add(slab(3.9, 0.35 + j * 0.55, 1.1, j % 2 ? '#7a4aa8' : '#6a3d98', { raw: true }), s * 6.15, 0, 2.6 - j * 1.1);

  // photographers, seen from behind, and their lamps
  const heads: THREE.BufferGeometry[] = []; const cams: [number, number][] = []; for (let i = 0; i < 9; i++) { const x = (i - 4) * (tw * 0.3 + 0.75), y = -0.5 + (i % 3) * 0.14, s = new THREE.SphereGeometry(0.42, 14, 10); s.translate(x, y + 0.5, RUN.front + 2.1); heads.push(s.toNonIndexed(), box(1, 0.9, 0.5, x, y - 0.7, RUN.front + 2.1).toNonIndexed()); if (i % 2 === 0) heads.push(box(0.5, 0.36, 0.3, x + 0.52, y + 0.72, RUN.front + 2.1).toNonIndexed()); cams.push([x + 0.52, y + 1.1]); } w.set.add(new THREE.Mesh(mergeGeometries(heads), new THREE.MeshBasicMaterial({ color: '#130b20' })));
  const popS = new THREE.Shape(); for (let i = 0; i < 16; i++) { const a = (i / 16) * Math.PI * 2, q = i % 2 ? 0.3 : i % 4 ? 0.65 : 1.25; popS.lineTo(Math.cos(a) * q, Math.sin(a) * q); } const popG = new THREE.ShapeGeometry(popS), pops = Array.from({ length: 10 }, () => { const m = new THREE.Mesh(popG, new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false })); m.visible = false; w.set.add(m); return m; }); let pi = 0;
  const seats: [number, number, number][] = [...cams.map(([x, y]) => [x, y, RUN.front + 2] as [number, number, number]), ...crowd.map(u => [u.x, 2.6, u.z + 0.3] as [number, number, number])];
  const flash = (from?: number) => { const m = pops[pi = (pi + 1) % pops.length]!, s = seats[from === undefined ? g.rng.int(0, seats.length - 1) : from % seats.length]!; if (w.calm) return; m.position.set(...s); m.visible = true; m.userData.k = 1; };
  w.every(dt => { for (const m of pops) if (m.visible) { const k = (m.userData.k as number) - dt * 5; m.userData.k = k; if (k <= 0) { m.visible = false; continue; } (m.material as THREE.MeshBasicMaterial).opacity = k * 0.8; m.scale.setScalar(0.25 + (1 - k) * 0.55); } });

  const spots = [-1, 1].map(s => { const c = new THREE.ConeGeometry(2, 17, 28, 1, true); c.translate(0, -8.5, 0); const m = new THREE.Mesh(c, new THREE.MeshBasicMaterial({ color: s < 0 ? '#ffd0ea' : '#fff0c0', transparent: true, opacity: 0.035, blending: THREE.AdditiveBlending, depthWrite: false, depthTest: false, side: THREE.DoubleSide })); w.add(m, s * 8, 14, -1); return m; });

  const pool = new THREE.Mesh(new THREE.CircleGeometry(1, 40), new THREE.MeshBasicMaterial({ color: '#fff3d0', transparent: true, opacity: 0.32, blending: THREE.AdditiveBlending, depthWrite: false })); pool.rotation.x = -Math.PI / 2; w.add(pool, 0, RUN.y + 0.03, -4.6);

  // brown paper bags on strings, full of tomorrow's hoovering
  const bags = [-1, 1].flatMap(s => [0, 1].map(k => { const o = new THREE.Group(); const b = cutShape([-0.75, -1.9, 0.75, -1.9, 0.85, 0, 0.62, -0.16, 0.4, 0, 0.16, -0.16, -0.08, 0, -0.32, -0.16, -0.56, 0, -0.85, -0.12], 0.5, '#c99559'); o.add(b, (() => { const r = slab(0.05, 8, 0.05, TINT.ink, { raw: true }); r.position.z = 0.25; return r; })()); w.add(o, s * (4 + k * 2.6), 13, -2 + k * 0.4); w.every((_, t) => { o.rotation.z = Math.sin(t * 1.4 + k * 2 + s) * 0.06; }); return o; }));

  // the part of the curtain that leaves with somebody
  const hoodG = new THREE.CylinderGeometry(0.62, 1.25, 2.6, 22, 5, true); hoodG.translate(0, 1.3, 0); { const p = hoodG.attributes.position as THREE.BufferAttribute; for (let i = 0; i < p.count; i++) { const a = Math.atan2(p.getZ(i), p.getX(i)), y = p.getY(i) / 2.6, k = (1 + Math.sin(a * 7) * 0.13 * (1 - y)) * 0.9; p.setX(i, p.getX(i) * k); p.setZ(i, p.getZ(i) * k * 0.5); if (y > 0.98) { p.setX(i, p.getX(i) * 0.55); p.setY(i, 2.75); } } hoodG.computeVertexNormals(); }
  const hc = document.createElement('canvas'); hc.width = 256; hc.height = 128; { const c = hc.getContext('2d')!; c.fillStyle = '#ffe2ae'; c.fillRect(0, 0, 256, 128); for (let i = 0; i < 14; i++) { c.fillStyle = i % 2 ? 'rgba(214,126,60,.5)' : 'rgba(255,250,225,.6)'; c.fillRect(i * 18.3, 0, 8, 128); } c.fillStyle = GOLD; c.fillRect(0, 108, 256, 13); }
  const ht = new THREE.CanvasTexture(hc); ht.colorSpace = THREE.SRGBColorSpace;
  const hood = solid(hoodG, new THREE.MeshStandardMaterial({ map: ht, roughness: 0.9, side: THREE.DoubleSide })); hood.visible = false; w.set.add(hood);

  // flowers from the sofa, each in the colour of whoever threw it
  const MAX = 64, headM = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.15, 0), new THREE.MeshStandardMaterial({ roughness: 0.8, color: '#fff' }), MAX), stemM = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.028, 0.028, 0.6, 5).translate(0, -0.36, 0), paint('#35a05a'), MAX), o = new THREE.Object3D(), col = new THREE.Color();
  const fl = Array.from({ length: MAX }, () => ({ t: 9, T: 1, a: [0, 0, 0], b: [0, 0, 0], r: 0 })); let fi = 0; o.scale.setScalar(0); o.updateMatrix(); for (let i = 0; i < MAX; i++) { headM.setMatrixAt(i, o.matrix); stemM.setMatrixAt(i, o.matrix); headM.setColorAt(i, col.set('#fff')); } headM.frustumCulled = stemM.frustumCulled = false; w.set.add(headM, stemM);
  const throwRose = (from: number, x: number, z: number, y: number, colour: string) => { const i = fi = (fi + 1) % MAX, f = fl[i]!; f.t = 0; f.T = g.rng.range(0.6, 0.85); f.a = [from, -0.4, RUN.front + 3]; f.b = [x, y + 0.12, z]; f.r = g.rng.range(-3, 3); headM.setColorAt(i, col.set(colour)); headM.instanceColor!.needsUpdate = true; };
  w.every(dt => { let any = false; for (let i = 0; i < MAX; i++) { const f = fl[i]!; if (f.t >= 1) continue; any = true; f.t = Math.min(1, f.t + dt / f.T); const k = f.t; o.position.set(f.a[0]! + (f.b[0]! - f.a[0]!) * k, f.a[1]! + (f.b[1]! - f.a[1]!) * k + Math.sin(k * Math.PI) * 2.6, f.a[2]! + (f.b[2]! - f.a[2]!) * k); o.scale.setScalar(1); if (k >= 1) o.rotation.set(Math.PI / 2, 0, f.r); else o.rotation.set(k * 9, 0, f.r + k * 5); o.updateMatrix(); headM.setMatrixAt(i, o.matrix); stemM.setMatrixAt(i, o.matrix); } if (any) headM.instanceMatrix.needsUpdate = stemM.instanceMatrix.needsUpdate = true; });

  const chicken = w.extra(CHICKEN, '#ff8a1f', 256); chicken.scale = 0.85; chicken.visible = false; chicken.place(0, -9, 0);
  const R: Runway = { reginald, dot, chicken, crowd, shades, part: 0, bags, flash, tw, spots, pool, hood, throwRose, shot: { x: 0, y: 4.1, z: 5.2 + d, lx: 0, ly: 4.1 - (5.2 + d) * 0.1, lz: 0, fov: 30 } };
  let open = 0; w.every((dt, t) => { open += Math.max(-dt * 5, Math.min(dt * 11, R.part - open)); part.forEach((h, i) => { h.scale.x = 1 - open * 0.84; h.rotation.y = 0; h.position.z = RUN.door + Math.sin(t * 2 + i) * 0.03; });
    for (const s of shades) { const u = s.u; if (!u) { s.g.visible = false; continue; } s.g.visible = open < 0.5; const m = s.body.material as THREE.MeshBasicMaterial; if (m.map !== u.cut.texture) { m.map = u.cut.texture; m.needsUpdate = true; } s.body.scale.set(u.w, u.h, 1); s.body.position.y = 0.55 + Math.abs(Math.sin(t * 8)) * 0.1; s.body.rotation.z = Math.sin(t * 8) * 0.12; s.g.position.x = s.x; s.legs.forEach((l, k) => { l.position.y = 0.78; l.rotation.z = Math.sin(t * 8 + k * Math.PI) * 0.35; }); } });
  return R;
}
