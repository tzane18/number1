import * as THREE from 'three';
import { BUSH, CLOUD, FLOWER, TREE } from '../../content/cast';
import { SAMPLES } from '../../content/sketch';
import type { Doodle } from '../../shared/doodle';
import { Rng } from '../../shared/rng';
import { bunting, corrugated, cutShape, fence, ground, hill, paint, poster, sign, slab, TINT, FONT } from './kit';
import type { Puppet } from './puppet';
import type { World } from './world';

/**
 * Ready made backdrops, so every event looks like part of the same village show.
 * They fill the background only: the playing area around x -9..9, z -4..6 stays empty.
 */

/** A striped tent. */
export function marquee(w = 9, h = 5.4, a = TINT.red, b = TINT.paper): THREE.Group {
  const g = new THREE.Group(), n = 9;
  const body = poster(w, h * 0.55, (c, W, H) => { for (let i = 0; i < n; i++) { c.fillStyle = i % 2 ? b : a; c.fillRect((i * W) / n, 0, W / n + 1, H); } c.fillStyle = 'rgba(40,10,20,.82)'; c.beginPath(); c.moveTo(W * 0.4, H); c.quadraticCurveTo(W * 0.5, H * -0.2, W * 0.6, H); c.fill(); }, { px: 60, depth: 0.3 });
  g.add(body);
  const roof: number[] = [-w * 0.56, h * 0.52, 0, h, w * 0.56, h * 0.52];
  const tex = document.createElement('canvas'); tex.width = 512; tex.height = 256; const c = tex.getContext('2d')!;
  for (let i = 0; i < n; i++) { c.fillStyle = i % 2 ? b : a; c.beginPath(); c.moveTo(256, 0); c.lineTo((i * 512) / n, 256); c.lineTo(((i + 1) * 512) / n, 256); c.fill(); }
  const t = new THREE.CanvasTexture(tex); t.colorSpace = THREE.SRGBColorSpace;
  const r = cutShape(roof, 0.36, a), uv = r.geometry.attributes.uv as THREE.BufferAttribute, ps = r.geometry.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, ps.getX(i) / (w * 1.12) + 0.5, (ps.getY(i) - h * 0.52) / (h * 0.48));
  r.material = [new THREE.MeshStandardMaterial({ map: t, roughness: 0.95 }), corrugated()]; r.position.z = -0.03; g.add(r);
  // scalloped edge
  for (let i = 0; i < n; i++) { const s = new THREE.Mesh(new THREE.CircleGeometry(w * 0.062, 16, Math.PI, Math.PI), paint(i % 2 ? b : a)); s.position.set((i - (n - 1) / 2) * w * 0.1244, h * 0.525, 0.36); s.castShadow = true; g.add(s); }
  const pole = slab(0.08, 1.1, 0.08, TINT.ink, { raw: true }); pole.position.y = h; g.add(pole);
  const flag = cutShape([0, 0, 0.9, 0.26, 0, 0.52], 0.03, TINT.gold); flag.position.set(0.04, h + 0.55, 0); g.add(flag);
  return g;
}

/** The village green: hills, marquee, fence, bunting, clouds. Daylight. `width` is how wide the action is. */
export function green(w: World, o: { width?: number; tents?: boolean; fence?: boolean; flags?: boolean; grass?: string; back?: number } = {}) {
  const W = o.width ?? 24, back = o.back ?? -7, r = new Rng(7);
  const g = ground(W * 4, 70, o.grass ?? TINT.grass); g.position.z = 10; w.set.add(g);
  w.add(hill(W * 5, 11, '#a9d9b0', 3, 3), 0, -1, back - 26); w.add(hill(W * 4, 7.6, '#93cf96', 8, 4), W * 0.3, -1, back - 18); w.add(hill(W * 3.6, 4.6, '#82c67c', 5, 5), -W * 0.2, -1, back - 10);
  for (let i = 0; i < 6; i++) { const c = w.prop(CLOUD, r.range(2.4, 4), r.range(-W * 1.2, W * 1.2), r.range(10, 17), back - 24 + i * 0.4, { still: true }); const sp = r.range(0.1, 0.3), lim = W * 1.7; w.every(dt => { c.mesh.position.x += sp * dt; if (c.mesh.position.x > lim) c.mesh.position.x = -lim; }); c.mesh.castShadow = false; }
  for (let i = 0; i < 9; i++) { const x = (i / 8 - 0.5) * W * 2.6 + r.range(-1.5, 1.5); if (o.tents !== false && Math.abs(x + W * 0.42) < 5.5) continue; const t = w.prop(TREE, r.range(4.2, 6.2), x, -0.1, back - 5 - r.range(0, 3)); t.sway = 0.02; }
  if (o.tents !== false) { w.add(marquee(9.5, 6), -W * 0.42, 0, back - 4); w.add(marquee(6.5, 4.4, '#3f7fc4'), W * 0.56, 0, back - 6); }
  if (o.fence !== false) w.add(fence(-W * 1.3, W * 1.3, 1.15), 0, 0, back);
  if (o.flags !== false) { const y = 7.2, z = back + 0.4; for (const x of [-W * 0.62, 0, W * 0.62]) { const p = slab(0.16, y, 0.16, TINT.paper, { raw: true }); w.add(p, x, 0, z); } w.add(bunting([-W * 0.62, y, z], [0, y, z], 15)); w.add(bunting([0, y, z], [W * 0.62, y, z], 15)); }
  for (let i = 0; i < 7; i++) { const s = i % 2 ? 1 : -1; w.prop(i % 3 ? FLOWER : BUSH, r.range(0.6, 1.2), s * r.range(W * 0.44, W * 0.95), 0, back + r.range(1, 5)); }
}

/** An indoor stage: boards, side curtains, painted back wall, footlights. */
export function theatre(w: World, o: { width?: number; wall?: string; floor?: string; depth?: number } = {}) {
  const W = o.width ?? 20, D = o.depth ?? 12;
  const boards = poster(W * 1.7, 0.5, (c, a, b) => { c.fillStyle = '#c08a52'; c.fillRect(0, 0, a, b); }, { px: 8 }); boards.geometry.dispose();
  const f = new THREE.Group(), n = 22;
  for (let i = 0; i < n; i++) { const p = slab((W * 1.7) / n - 0.05, 0.4, D + 14, o.floor ?? (i % 3 === 0 ? '#c6935c' : i % 3 === 1 ? '#bb8650' : '#cc9b66'), { raw: true }); p.position.set((i - (n - 1) / 2) * ((W * 1.7) / n), -0.4, 3); p.castShadow = false; f.add(p); }
  w.set.add(f);
  const wall = slab(W * 2.4, 16, 0.4, o.wall ?? '#e9c78e'); wall.castShadow = false; w.add(wall, 0, -0.4, -D / 2 - 3);
  for (const s of [-1, 1]) for (let i = 0; i < 5; i++) { const c = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.8, 16, 14), paint(i % 2 ? '#b92935' : '#cf3a42')); c.position.set(s * (W * 0.62 + i * 0.95), 7.4, -D / 2 + 1.5 - i * 0.1); c.castShadow = c.receiveShadow = true; w.set.add(c); }
  for (let i = 0; i < 9; i++) { const v = new THREE.Mesh(new THREE.CylinderGeometry(W * 0.085, W * 0.085, 0.3, 24, 1, false, -Math.PI / 2, Math.PI), paint(i % 2 ? '#b92935' : '#cf3a42')); v.rotation.x = Math.PI / 2; v.position.set((i - 4) * W * 0.158, 12.4, -D / 2 + 2); v.castShadow = true; w.set.add(v); }
}

/** Rows of bored but loyal spectators. Uses tonight's own drawings when there are any. */
export function crowd(w: World, n: number, o: { x0: number; x1: number; z: number; rows?: number; y?: number; scale?: number; art?: Doodle[] }): Puppet[] {
  const rows = o.rows ?? 2, per = Math.ceil(n / rows), out: Puppet[] = [], r = new Rng(11), pool = o.art?.length ? o.art : SAMPLES, sc = o.scale ?? 0.72;
  for (let j = 0; j < rows; j++) { const b = slab(o.x1 - o.x0 + 1.5, 0.5 + j * 0.7, 0.9, j % 2 ? TINT.card : '#caa06a'); w.add(b, (o.x0 + o.x1) / 2, o.y ?? 0, o.z - j * 1.05); }
  for (let i = 0; i < n; i++) { const j = Math.floor(i / per), k = i % per, u = w.extra(pool[i % pool.length]!, r.pick(['#e5342b', '#2563d9', '#ffc61a', '#23994a', '#8a3fd1', '#f56fae']), 128); u.scale = sc * r.range(0.86, 1.1); u.place(o.x0 + ((o.x1 - o.x0) * (k + 0.5 + (j % 2) * 0.35)) / per, (o.y ?? 0) + 0.5 + j * 0.7, o.z - j * 1.05); u.mood = 'sit'; u.face = u.x < 0 ? 1 : -1; out.push(u); }
  return out;
}

/** The judges' table. Put REGINALD and DOT behind it. */
export function judges(w: World, x: number, z: number): THREE.Group { const g = new THREE.Group(); const t = slab(4.4, 0.16, 1.1, TINT.paper); t.position.y = 1.25; g.add(t); const c = poster(4.2, 1.25, (q, W, H) => { q.fillStyle = TINT.red; q.fillRect(0, 0, W, H); q.fillStyle = TINT.paper; q.textAlign = 'center'; q.textBaseline = 'middle'; q.font = `400 ${H * 0.52}px ${FONT.show}`; q.fillText('Judges', W / 2, H * 0.54); q.strokeStyle = TINT.gold; q.lineWidth = 6; q.strokeRect(9, 9, W - 18, H - 18); }); c.position.z = 0.5; g.add(c); w.add(g, x, 0, z); return g; }
export { sign };
