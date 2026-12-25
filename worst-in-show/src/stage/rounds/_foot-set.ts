import * as THREE from 'three';
import type { Rng } from '../../shared/rng';
import { bake } from './_climb-set';
import { corrugated, cutShape, FONT, letter, paint, poster, rope, sign, slab, TINT } from '../world/kit';

/** Everything in the giant's house: feet, sock, hall, bedside table, finger and thumb. */
export const CARPETS = [['Red', '#e2453a', '#a92a2a'], ['Yellow', '#f8c02e', '#d08f12'], ['Blue', '#3c7fdc', '#2457a6'], ['Green', '#43ad63', '#257a43'], ['Pink', '#f07db0', '#c44c86']] as const;
const SKIN = '#f3ab8a', SKIN2 = '#f9c4a6', NAIL = '#e5203a', HAIR = '#4a2a22';

const ball = (rx: number, ry: number, rz: number, hex: string, x: number, y: number, z: number, seg = 22) => { const m = new THREE.Mesh(new THREE.SphereGeometry(1, seg, Math.round(seg * 0.7)), paint(hex, 0.85)); m.scale.set(rx, ry, rz); m.position.set(x, y, z); m.castShadow = true; m.receiveShadow = true; return m; };
const tube = (r0: number, r1: number, h: number, hex: string, x: number, y: number, z: number, seg = 24) => { const m = new THREE.Mesh(new THREE.CylinderGeometry(r1, r0, h, seg), paint(hex)); m.position.set(x, y + h / 2, z); m.castShadow = true; m.receiveShadow = true; return m; };
const hair = (x: number, y: number, z: number, l: number, a: number, r = 0.035) => rope([[x, y, z], [x + Math.sin(a) * l * 0.4, y + l * 0.6, z + l * 0.25], [x + Math.sin(a) * l, y + l * 0.75, z + l * 0.7]], r, HAIR);

/** what a foot looks like from below: the outline as a flat shape, x across and y towards the toes */
function outline(w: number, len: number): THREE.Shape {
  const s = new THREE.Shape(), h = len / 2; s.moveTo(-w * 0.2, -h * 0.98); s.bezierCurveTo(-w * 0.42, -h * 0.9, -w * 0.36, -h * 0.35, -w * 0.4, 0); s.bezierCurveTo(-w * 0.46, h * 0.25, -w * 0.5, h * 0.4, -w * 0.47, h * 0.62); s.bezierCurveTo(-w * 0.3, h * 0.82, w * 0.3, h * 0.72, w * 0.47, h * 0.46); s.bezierCurveTo(w * 0.5, h * 0.2, w * 0.36, 0, w * 0.34, -h * 0.4); s.bezierCurveTo(w * 0.34, -h * 0.9, w * 0.14, -h * 1.02, -w * 0.2, -h * 0.98); return s;
}
/** toes from big to small: where, how fat, how long */
const toes = (w: number, len: number) => { const r = [0.155, 0.112, 0.104, 0.094, 0.082], back = [0, 0.012, 0.035, 0.065, 0.1]; let x = -0.5; return r.map((q, i) => { const at = x + q; x += q * 2 - 0.018; return { x: at * w, r: q * w, z: len / 2 - q * w * 1.25 - back[i]! * len }; }); };

export interface Foot { g: THREE.Group; toes: THREE.Object3D[]; w: number; len: number }
/** One enormous bare foot. The sole is at y = 0, the toes point at the audience. `side` 1 is the one with the plaster, -1 its brother. */
export function bareFoot(w: number, len: number, side = 1, shoe = false): Foot {
  const g = new THREE.Group(), body = new THREE.Group(), list: THREE.Object3D[] = [], skin = shoe ? '#23202c' : SKIN;
  // the sole is a thick piece of card with its edge showing
  const sg = new THREE.ExtrudeGeometry(outline(w, len), { depth: 0.34, bevelEnabled: false, curveSegments: 14 }); sg.rotateX(Math.PI / 2); sg.translate(0, 0.34, 0); const sole = new THREE.Mesh(sg, [paint(shoe ? '#8a5a34' : SKIN2), corrugated()]); sole.castShadow = true; body.add(sole);
  body.add(ball(w * 0.47, w * 0.2, len * 0.22, skin, -w * 0.01, w * 0.2, len * 0.14), ball(w * 0.38, w * 0.3, len * 0.27, skin, -w * 0.02, w * 0.3, -len * 0.06), ball(w * 0.33, w * 0.28, len * 0.17, skin, 0, w * 0.28, -len * 0.33), ball(w * 0.1, w * 0.11, w * 0.1, skin, -w * 0.3, w * 0.62, -len * 0.27), ball(w * 0.1, w * 0.11, w * 0.1, skin, w * 0.3, w * 0.58, -len * 0.27));
  body.add(tube(w * 0.29, w * 0.25, w * 0.9, shoe ? TINT.paper : SKIN, 0, w * 0.35, -len * 0.27));
  // striped pyjamas all the way up into the dark
  for (let i = 0; i < 9; i++) body.add(tube(w * (0.41 - (i ? 0 : -0.03)), w * 0.4, w * 0.52, i % 2 ? '#fff3dc' : '#4d86c9', 0, w * (1.12 + i * 0.52), -len * 0.27));
  if (!shoe) {
    for (let i = 0; i < 9; i++) body.add(hair(w * (-0.2 + (i % 3) * 0.17), w * (0.52 - Math.floor(i / 3) * 0.055), len * (-0.02 + Math.floor(i / 3) * 0.075), w * 0.13, (i % 3) - 1, w * 0.008));
    if (side > 0) { // a plaster over the instep, and two under the sole nobody was meant to see
      for (const [x, y, z, t] of [[w * 0.13, w * 0.415, len * 0.13, 0.5], [w * 0.13, w * 0.42, len * 0.13, -0.9]] as const) { const p = ball(w * 0.17, w * 0.018, w * 0.055, '#ffe3b8', x, y, z, 14); p.rotation.set(0.34, t, -0.28); body.add(p); }
    }
    for (const [x, z, l] of [[-0.1, 0.2, 0.5], [0.05, 0.13, 0.42], [-0.05, -0.05, 0.3]] as const) { const m = rope([[(x - l / 2) * w, -0.02, z * len], [x * w, -0.02, (z - 0.02) * len], [(x + l / 2) * w, -0.02, (z + 0.01) * len]], w * 0.011, '#c97a5c'); m.castShadow = false; body.add(m); }
    const pl = ball(w * 0.2, 0.05, w * 0.07, '#ffe3b8', 0, -0.02, -len * 0.33, 12); pl.rotation.y = 0.6 * side; body.add(pl);
  } else { // tap shoes: patent leather, a bow and a plate that clicks
    body.add(ball(w * 0.45, w * 0.19, len * 0.2, '#23202c', 0, w * 0.19, len * 0.3)); for (const s of [-1, 1]) { const b = ball(w * 0.17, w * 0.1, w * 0.06, NAIL, s * w * 0.15, w * 0.5, len * 0.12); b.rotation.z = s * 0.4; body.add(b); } body.add(ball(w * 0.06, w * 0.07, w * 0.07, '#ffd34d', 0, w * 0.5, len * 0.13)); const pl = ball(w * 0.3, 0.06, w * 0.24, '#cfd6e2', 0, -0.02, len * 0.32, 18); body.add(pl);
  }
  g.add(bake(body));
  if (!shoe) toes(w, len).forEach((t, i) => {
    const o = new THREE.Group(); o.add(ball(t.r, t.r * 1.02, t.r * 1.5, SKIN, 0, t.r * 1.02, 0, 18)); const n = ball(t.r * 0.62, t.r * 0.16, t.r * 0.6, i === 0 && side > 0 ? NAIL : '#ffe9d8', 0, t.r * 1.68, t.r * 0.86, 14); n.rotation.x = 0.72; o.add(n);
    for (let k = 0; k < 4; k++) o.add(hair((k - 1.5) * t.r * 0.32, t.r * 1.9, -t.r * 0.25, t.r * 0.5, k - 1.5, w * 0.007));
    bake(o); o.position.set(t.x * side, 0.02, t.z); g.add(o); list.push(o);
  });
  if (side < 0) body.scale.x = -1;
  return { g, toes: list, w, len };
}
/** The same foot in a woolly sock with a hole in it. Twice as wide. */
export function sockFoot(w: number, len: number): Foot {
  const g = new THREE.Group(), b = new THREE.Group(), A = '#c9412f', B = '#fff0d0', C = '#2f7d6b';
  const sg = new THREE.ExtrudeGeometry(outline(w, len), { depth: 0.4, bevelEnabled: false, curveSegments: 14 }); sg.rotateX(Math.PI / 2); sg.translate(0, 0.4, 0); b.add(new THREE.Mesh(sg, [paint(A), corrugated()]));
  b.add(ball(w * 0.48, w * 0.17, len * 0.24, A, 0, w * 0.17, len * 0.12, 28), ball(w * 0.45, w * 0.165, len * 0.17, B, 0, w * 0.165, len * 0.3, 28), ball(w * 0.36, w * 0.24, len * 0.28, A, 0, w * 0.24, -len * 0.08), ball(w * 0.3, w * 0.22, len * 0.17, B, 0, w * 0.22, -len * 0.33));
  for (let i = 0; i < 14; i++) b.add(tube(w * (0.25 + (i % 2) * 0.012), w * (0.25 + (i % 2) * 0.012), w * 0.15, [A, B, C, B][i % 4]!, 0, w * (0.3 + i * 0.15), -len * 0.27));
  // darned once, badly
  for (const [x, z] of [[0.24, 0.16], [0.24, 0.13], [0.24, 0.1]] as const) b.add(rope([[w * (x - 0.07), w * 0.32, len * z], [w * x, w * 0.35, len * z], [w * (x + 0.08), w * 0.28, len * z]], w * 0.007, C));
  const hole = ball(w * 0.15, w * 0.12, len * 0.02, '#3a1420', -w * 0.2, w * 0.16, len * 0.44); hole.rotation.y = -0.35; b.add(hole);
  g.add(bake(b)); const o = new THREE.Group(), r = w * 0.095; o.add(ball(r, r * 1.05, r * 1.6, SKIN, 0, r, 0, 20)); const n = ball(r * 0.62, r * 0.16, r * 0.6, NAIL, 0, r * 1.68, r * 0.9, 14); n.rotation.x = 0.72; o.add(n); for (let k = 0; k < 4; k++) o.add(hair((k - 1.5) * r * 0.32, r * 1.95, -r * 0.1, r * 0.8, k - 1.5, w * 0.005)); bake(o); o.position.set(-w * 0.21, w * 0.055, len * 0.47); g.add(o);
  return { g, toes: [o], w, len };
}
/** Its shadow: a flat dark foot, so that nobody has to ask what is up there. */
export function footShadow(w: number, len: number, lane: number, sock = false): THREE.Group {
  const g = new THREE.Group(), mk = (geo: THREE.BufferGeometry, o: number, y: number) => { geo.rotateX(Math.PI / 2); const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: '#1a0f2e', transparent: true, opacity: o, depthWrite: false, side: THREE.DoubleSide })); m.position.y = y; m.renderOrder = 2; g.add(m); return m; };
  mk(new THREE.PlaneGeometry(lane, len * 1.5), 0.3, 0.17); const s = outline(w, len); mk(new THREE.ShapeGeometry(s, 16), 0.6, 0.18);
  if (!sock) for (const t of toes(w, len)) { const c = new THREE.CircleGeometry(t.r, 18); c.scale(1, 1.45, 1); c.translate(t.x, t.z, 0); mk(c, 0.6, 0.18); }
  return g;
}

/** A carpet that goes on for ever, with a border and a pattern as long as a bus. */
export function carpet(w: number, len: number, i: number): THREE.Mesh {
  const [, a, b] = CARPETS[i % 5]!, c = document.createElement('canvas'); c.width = 256; c.height = 512; const q = c.getContext('2d')!;
  q.fillStyle = a; q.fillRect(0, 0, 256, 512); q.fillStyle = '#fff3d6'; q.fillRect(12, 0, 7, 512); q.fillRect(237, 0, 7, 512); q.fillStyle = b; q.fillRect(0, 0, 12, 512); q.fillRect(244, 0, 12, 512); q.fillRect(24, 0, 5, 512); q.fillRect(227, 0, 5, 512);
  q.globalAlpha = 0.55; const dia = (y: number, r: number) => { q.beginPath(); q.moveTo(128, y - r * 1.5); q.lineTo(128 + r, y); q.lineTo(128, y + r * 1.5); q.lineTo(128 - r, y); q.closePath(); };
  for (const y of [128, 384]) { q.fillStyle = b; dia(y, 72); q.fill(); q.fillStyle = a; dia(y, 50); q.fill(); q.fillStyle = '#fff3d6'; if (i % 2) { q.beginPath(); q.arc(128, y, 17, 0, 7); q.fill(); } else { dia(y, 20); q.fill(); } } q.fillStyle = b; for (const y of [0, 256, 512]) for (const x of [58, 198]) { q.beginPath(); q.arc(x, y, 15, 0, 7); q.fill(); } q.globalAlpha = 1;
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(1, len / (w * 2)); t.anisotropy = 8; const top = new THREE.MeshStandardMaterial({ map: t, roughness: 1 });
  const geo = new THREE.BoxGeometry(w, 0.14, len), e = paint(b); geo.translate(0, 0.07, 0); const m = new THREE.Mesh(geo, [e, e, top, e, e, e]); m.receiveShadow = true; return m;
}

/** wallpaper with roses as big as houses */
function wallpaper(): THREE.CanvasTexture {
  const c = document.createElement('canvas'); c.width = c.height = 512; const g = c.getContext('2d')!; g.fillStyle = '#f6cf9c'; g.fillRect(0, 0, 512, 512); g.fillStyle = '#f0c086'; for (let i = 0; i < 4; i++) g.fillRect(i * 128, 0, 60, 512);
  const rose = (x: number, y: number, r: number, a: string, b: string, l: string) => {
    g.fillStyle = l; for (const t of [0.6, 2.6, 4.5]) { g.save(); g.translate(x, y); g.rotate(t); g.beginPath(); g.ellipse(r * 1.15, 0, r * 0.52, r * 0.25, 0, 0, 7); g.fill(); g.restore(); }
    g.fillStyle = a; for (let i = 0; i < 6; i++) { const t = (i / 6) * 6.283; g.beginPath(); g.arc(x + Math.cos(t) * r * 0.5, y + Math.sin(t) * r * 0.5, r * 0.55, 0, 7); g.fill(); } g.strokeStyle = b; g.lineWidth = r * 0.09; g.lineCap = 'round'; g.beginPath(); for (let i = 0; i < 60; i++) { const t = i * 0.29, q = r * 0.06 + i * r * 0.0135; g.lineTo(x + Math.cos(t) * q, y + Math.sin(t) * q); } g.stroke();
  };
  rose(130, 140, 88, '#e0605e', '#a83040', '#7f9a55'); rose(386, 390, 88, '#ef8f76', '#c2504a', '#8fa85e'); rose(390, 120, 30, '#f7b08f', '#d6705c', '#8fa85e'); rose(120, 390, 30, '#f7b08f', '#d6705c', '#8fa85e');
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4; return t;
}
export interface Hall { door: THREE.Group; glow: THREE.Mesh; spill: THREE.Mesh; lamp: THREE.Group; beams: THREE.Mesh[]; half: number; hole: { x: number; z: number } }
/** The hall from z = 24 down to the door at `end`. `half` is half the width between the walls. */
export function hall(add: (o: THREE.Object3D, x?: number, y?: number, z?: number) => unknown, half: number, end: number, r: Rng): Hall {
  const len = 34 - end, mid = (34 + end) / 2, HIGH = 46, wp = wallpaper();
  // floorboards
  { const c = document.createElement('canvas'); c.width = c.height = 512; const q = c.getContext('2d')!; for (let i = 0; i < 4; i++) { q.fillStyle = ['#b9743f', '#ad6a37', '#c17d48', '#b37040'][i]!; q.fillRect(i * 128, 0, 128, 512); q.fillStyle = '#7d4522'; q.fillRect(i * 128, 0, 4, 512); q.fillRect(i * 128, (i * 190) % 512, 128, 4); q.strokeStyle = 'rgba(110,58,26,.35)'; q.lineWidth = 3; for (let k = 0; k < 3; k++) { q.beginPath(); q.moveTo(i * 128 + 30 + k * 32, 0); q.bezierCurveTo(i * 128 + 10 + k * 32, 170, i * 128 + 52 + k * 32, 340, i * 128 + 30 + k * 32, 512); q.stroke(); } } const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set((half * 2) / 16, (len + 24) / 16); t.anisotropy = 8; const m = new THREE.Mesh(new THREE.PlaneGeometry(half * 2, len + 24).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ map: t, roughness: 0.85 })); m.receiveShadow = true; add(m, 0, 0, mid - 12); }
  for (const s of [-1, 1]) {
    const t = wp.clone(); t.repeat.set(len / 18, HIGH / 18); t.needsUpdate = true; const m = new THREE.Mesh(new THREE.PlaneGeometry(len, HIGH), new THREE.MeshStandardMaterial({ map: t, roughness: 1 })); m.rotation.y = -s * Math.PI / 2; m.receiveShadow = true; add(m, s * half, HIGH / 2, mid);
    const k = slab(0.7, 3.4, len, '#fff4de', { raw: true }); k.castShadow = false; add(k, s * (half - 0.35), 0, mid); const k2 = slab(1, 0.5, len, '#f0dcb8', { raw: true }); k2.castShadow = false; add(k2, s * (half - 0.4), 3.4, mid);
  }
  // the far wall and the door, with a gap below it that is taller than a contestant
  const DW = half * 1.24, DH = 34, GAP = 3.5, back = new THREE.Group(), door = new THREE.Group();
  for (const s of [-1, 1]) { const w = half - DW / 2, t = wp.clone(); t.repeat.set(w / 18, HIGH / 18); t.needsUpdate = true; const m = new THREE.Mesh(new THREE.PlaneGeometry(w, HIGH), new THREE.MeshStandardMaterial({ map: t, roughness: 1 })); m.position.set(s * (DW / 2 + w / 2), HIGH / 2, 0); back.add(m); const f = slab(2.2, DH + 1, 1.6, '#fff4de'); f.position.set(s * (DW / 2 + 0.6), 0, 0.5); back.add(f); }
  const lin = slab(DW + 4.4, 2.6, 1.9, '#fff4de'); lin.position.set(0, DH, 0.5); back.add(lin); const up = slab(half * 2, 14, 0.3, '#f0c086', { raw: true }); up.position.set(0, DH + 2, -0.4); back.add(up); add(back, 0, 0, end - 0.6);
  const leaf = poster(DW, DH - GAP, (q, W, H) => { q.fillStyle = '#8d4f86'; q.fillRect(0, 0, W, H); q.strokeStyle = '#6a3566'; q.lineWidth = W * 0.012; q.fillStyle = '#9d5d95'; for (const [x, y, w, h] of [[0.09, 0.05, 0.36, 0.4], [0.55, 0.05, 0.36, 0.4], [0.09, 0.52, 0.36, 0.42], [0.55, 0.52, 0.36, 0.42]] as const) { q.fillRect(x * W, y * H, w * W, h * H); q.strokeRect(x * W, y * H, w * W, h * H); q.strokeStyle = '#b87bb0'; q.strokeRect((x + 0.03) * W, (y + 0.02) * H, (w - 0.06) * W, (h - 0.04) * H); q.strokeStyle = '#6a3566'; } }, { px: 20, depth: 0.8 }); leaf.position.y = GAP; door.add(leaf);
  door.add(ball(1.5, 1.5, 1.2, '#e8b53a', DW * 0.41, 17, 1.4)); add(door, 0, 0, end - 0.6);
  const glow = new THREE.Mesh(new THREE.PlaneGeometry(DW, GAP + 1.4), new THREE.MeshBasicMaterial({ color: '#fff2c2' })); add(glow, 0, (GAP + 1.4) / 2, end - 1.6);
  const c = document.createElement('canvas'); c.width = 4; c.height = 128; { const q = c.getContext('2d')!, l = q.createLinearGradient(0, 0, 0, 128); l.addColorStop(0, 'rgba(255,226,140,1)'); l.addColorStop(0.35, 'rgba(255,214,120,.4)'); l.addColorStop(1, 'rgba(255,200,90,0)'); q.fillStyle = l; q.fillRect(0, 0, 4, 128); } const st = new THREE.CanvasTexture(c); st.colorSpace = THREE.SRGBColorSpace; const spill = new THREE.Mesh(new THREE.PlaneGeometry(DW, 15).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: st, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0.75 })); spill.renderOrder = 1; add(spill, 0, 0.2, end + 7);
  // late sun through windows nobody can see, in long slices
  const beams: THREE.Mesh[] = []; for (let z = 8; z > end + 6; z -= 17) { const s = new THREE.Shape([new THREE.Vector2(0, 0), new THREE.Vector2(9, 0), new THREE.Vector2(9 + half * 1.1, half * 1.5), new THREE.Vector2(half * 1.1 + 2, half * 1.5)]); const m = new THREE.Mesh(new THREE.ShapeGeometry(s), new THREE.MeshBasicMaterial({ color: '#ffd38a', transparent: true, opacity: 0.1, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide })); m.position.set(-half * 0.5, 0.2, z - 4); add(m, -half * 0.45, 0.2, z - 4); beams.push(m); const p = new THREE.Mesh(new THREE.PlaneGeometry(half * 0.9, 6).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#ffcf7a', transparent: true, opacity: 0.2, depthWrite: false, blending: THREE.AdditiveBlending })); p.rotation.y = 0.35; p.renderOrder = 1; add(p, -half * 0.3, 0.19, z - 4); beams.push(p); }
  // a chandelier like a planet
  const lamp = new THREE.Group(), ch = new THREE.Group(); ch.add(tube(0.18, 0.18, 24, '#d79a1c', 0, 2, 0, 8), ball(2, 1.6, 2, '#e8b53a', 0, 1.2, 0)); for (const [R, y, n] of [[7.4, 0, 12], [4.6, 2.8, 8]] as const) { const t = new THREE.Mesh(new THREE.TorusGeometry(R, 0.34, 8, 40).rotateX(Math.PI / 2), paint('#e8b53a', 0.5)); t.position.y = y; ch.add(t); for (let i = 0; i < n; i++) { const a = (i / n) * 6.283, x = Math.cos(a) * R, z = Math.sin(a) * R; ch.add(tube(0.3, 0.3, 1.5, '#fff7e6', x, y + 0.3, z, 10), ball(0.3, 0.6, 0.3, '#ffcf4a', x, y + 2.3, z, 8), ball(0.35, 0.7, 0.35, '#bfe6f5', x, y - 1.1, z, 6)); } } for (let i = 0; i < 6; i++) { const a = (i / 6) * 6.283; ch.add(rope([[0, 6, 0], [Math.cos(a) * 5, 3.4, Math.sin(a) * 5], [Math.cos(a) * 7.4, 0.2, Math.sin(a) * 7.4]], 0.12, '#d79a1c')); } bake(ch); lamp.add(ch); add(lamp, 0, 25, end + 34);
  // what has been left lying about. Small for a giant
  const junk = (o: THREE.Object3D, s: number, z: number, y = 0) => { add(bake(o), s * (half - 3.1), y, z); };
  const wool = new THREE.Group(); wool.add(ball(1.7, 1.7, 1.7, '#e07a3c', 0, 1.7, 0)); for (let i = 0; i < 6; i++) { const t = new THREE.Mesh(new THREE.TorusGeometry(1.66, 0.13, 6, 26), paint(i % 2 ? '#f29a58' : '#c4602a')); t.position.y = 1.7; t.rotation.set(i * 0.9, i * 1.3, 0); wool.add(t); } wool.add(rope([[1.2, 0.2, 0.6], [2, 0.12, 2.4], [0.4, 0.12, 4], [1.4, 0.12, 6]], 0.12, '#e07a3c')); junk(wool, -1, -6 - r.range(0, 5));
  const slip = new THREE.Group(); slip.add(ball(1.5, 0.35, 3, '#7a3f2a', 0, 0.35, 0), ball(1.55, 1.25, 1.7, '#3f8f7d', 0, 0.8, 1.2), ball(0.5, 0.5, 0.5, '#fffaf0', 0, 2.05, 1.6)); junk(slip, 1, -14 - r.range(0, 5));
  const dice = slab(2.3, 2.3, 2.3, '#fffaf0', { raw: true }), dg = new THREE.Group(); dg.add(dice); for (const [x, y] of [[-0.6, 0.55], [0.6, 1.75], [0, 1.15], [0.6, 0.55], [-0.6, 1.75]] as const) dg.add(ball(0.24, 0.24, 0.08, NAIL, x, y, 1.16, 10)); dg.rotation.y = 0.5; junk(new THREE.Group().add(dg), -1, -25 - r.range(0, 4)); const jar = new THREE.Group(); jar.add(tube(1.3, 1.5, 3.4, '#4d86c9', 0, 0, 0), tube(1.62, 1.62, 0.3, '#fff3dc', 0, 3.3, 0), tube(0.13, 0.13, 7, '#7a4a2a', 0.5, 1, 0, 8), tube(0.13, 0.13, 6, '#a92a2a', -0.4, 1, 0.2, 8)); junk(jar, 1, end + 7);
  // the way out for the staff
  const hx = half - 0.72, hz = end + 16, arch = new THREE.Mesh(new THREE.ShapeGeometry(new THREE.Shape().moveTo(-1.3, 0).lineTo(1.3, 0).lineTo(1.3, 1.5).absarc(0, 1.5, 1.3, 0, Math.PI, false).lineTo(-1.3, 0) as THREE.Shape), new THREE.MeshBasicMaterial({ color: '#2a1524' })); arch.rotation.y = -Math.PI / 2; add(arch, hx, 0.02, hz); const st2 = sign('Staff only', 3, 0.8, { bg: '#ffe9a8' }); st2.rotation.y = -Math.PI / 2; add(st2, hx - 0.05, 3.1, hz);
  return { door, glow, spill, lamp, beams, half, hole: { x: hx, z: hz } };
}

export interface Bedside { g: THREE.Group; hand: THREE.Group; finger: THREE.Object3D; jaw: THREE.Object3D; teeth: THREE.Group; shade: THREE.Mesh; halo: THREE.Mesh }
/** The bedside table. Everything is at its own origin: the winner stands at 0, 0, 0. */
export function bedside(): Bedside {
  const g = new THREE.Group(), s = new THREE.Group();
  const wall = poster(74, 40, (q, W, H) => { q.fillStyle = '#33406f'; q.fillRect(0, 0, W, H); q.fillStyle = '#3b4a7e'; for (let i = 0; i < 12; i += 2) q.fillRect((i * W) / 12, 0, W / 12, H); q.fillStyle = '#ffd97a'; for (let i = 0; i < 40; i++) { const x = ((i * 0.618) % 1) * W, y = ((i * 0.377) % 1) * H, r = H * (0.008 + (i % 3) * 0.004); q.beginPath(); for (let k = 0; k < 10; k++) { const a = (k / 10) * 6.283 - 1.57, d = k % 2 ? r * 0.45 : r; q.lineTo(x + Math.cos(a) * d, y + Math.sin(a) * d); } q.fill(); } }, { px: 14 }); wall.castShadow = false; wall.position.set(0, -16, -17); g.add(wall);
  const top = new THREE.Mesh(new THREE.CylinderGeometry(10.5, 10.5, 0.9, 60), [corrugated(), paint('#c07a45'), paint('#c07a45')]); top.position.y = -0.45; top.receiveShadow = true; g.add(top); s.add(tube(10.6, 10.6, 0.3, '#8a4f2a', 0, -0.95, 0, 60), tube(1.6, 2.2, 12, '#8a4f2a', 0, -13, 0));
  const doily: number[] = []; for (let i = 0; i < 72; i++) { const a = (i / 72) * 6.283, q = 3.5 + (i % 4 < 2 ? 0.28 : 0); doily.push(Math.cos(a) * q, Math.sin(a) * q); } const d = cutShape(doily, 0.05, '#fffaf0'); d.rotation.x = -Math.PI / 2; s.add(d);
  // the lamp
  s.add(tube(1.7, 1.2, 0.5, '#d79a1c', 6, 0, -2.4), tube(0.3, 0.3, 5, '#e8b53a', 6, 0.4, -2.4, 12), ball(0.8, 0.8, 0.8, '#d8392f', 6, 2.2, -2.4)); const shade = new THREE.Mesh(new THREE.CylinderGeometry(1.7, 3.2, 3.6, 40, 1, true), new THREE.MeshBasicMaterial({ color: '#ffdf8f', side: THREE.DoubleSide })); shade.position.set(6, 7, -2.4); g.add(shade); for (const [y, q] of [[5.2, 3.22], [8.8, 1.72]] as const) { const t = new THREE.Mesh(new THREE.TorusGeometry(q, 0.12, 8, 40).rotateX(Math.PI / 2), paint('#d8392f')); t.position.set(6, y, -2.4); s.add(t); }
  const hc = document.createElement('canvas'); hc.width = hc.height = 128; { const q = hc.getContext('2d')!, l = q.createRadialGradient(64, 64, 4, 64, 64, 64); l.addColorStop(0, 'rgba(255,210,120,1)'); l.addColorStop(0.4, 'rgba(255,200,105,.45)'); l.addColorStop(1, 'rgba(255,190,90,0)'); q.fillStyle = l; q.fillRect(0, 0, 128, 128); } const ht = new THREE.CanvasTexture(hc); ht.colorSpace = THREE.SRGBColorSpace;
  const halo = new THREE.Mesh(new THREE.PlaneGeometry(26, 26), new THREE.MeshBasicMaterial({ map: ht, transparent: true, opacity: 0.6, depthWrite: false, blending: THREE.AdditiveBlending })); halo.position.set(5, 5.4, -6); g.add(halo); const pool = new THREE.Mesh(new THREE.CircleGeometry(7.6, 48).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#ffcf70', transparent: true, opacity: 0.26, depthWrite: false, blending: THREE.AdditiveBlending })); pool.position.set(2.2, 0.06, -0.4); g.add(pool);
  // a book, a pair of spectacles and an alarm clock
  const book = new THREE.Group(); book.add(slab(5.4, 0.9, 4, '#23805a'), (() => { const p = slab(5.1, 0.66, 3.9, '#fff7e6', { raw: true }); p.position.set(0.24, 0.12, 0.12); return p; })()); book.rotation.y = 0.25; book.position.set(-1.6, 0, -6); s.add(book); const cl = new THREE.Group(); cl.add((() => { const m = tube(1.25, 1.25, 0.8, '#d8392f', 0, 0, 0, 32); m.rotation.x = Math.PI / 2; m.position.set(0, 1.5, 0); return m; })(), ball(0.45, 0.4, 0.45, '#e8b53a', -0.7, 2.85, 0), ball(0.45, 0.4, 0.45, '#e8b53a', 0.7, 2.85, 0)); const face = new THREE.Mesh(new THREE.CircleGeometry(1.05, 32), paint('#fffaf0')); face.position.set(0, 1.5, 0.42); cl.add(face, rope([[0, 1.5, 0.46], [0, 2.2, 0.46]], 0.07), rope([[0, 1.5, 0.46], [-0.45, 1.75, 0.46]], 0.07)); cl.position.set(-2.4, 0.9, -6); s.add(cl);
  g.add(bake(s));
  // his teeth, in their glass
  const teeth = new THREE.Group(), jaw = new THREE.Group(), low = new THREE.Group(), arc = (o: THREE.Group, up: number) => { const t = new THREE.Mesh(new THREE.TorusGeometry(1.15, 0.3, 10, 26, Math.PI), paint('#f0708a', 0.6)); t.rotation.x = Math.PI / 2; t.position.y = up * 0.34; o.add(t); for (let i = 0; i < 9; i++) { const a = ((i + 0.5) / 9) * Math.PI, m = slab(0.36, 0.52, 0.2, '#ffffff', { raw: true }); m.position.set(Math.cos(a) * 1.2, up > 0 ? -0.24 : -0.26, Math.sin(a) * 1.2); m.rotation.y = Math.PI / 2 - a; o.add(m); } bake(o); }; arc(jaw, 1); arc(low, -1); jaw.position.set(0, 1.95, -0.2); low.position.set(0, 1.35, -0.2); teeth.add(jaw, low);
  const glass = new THREE.Mesh(new THREE.CylinderGeometry(1.95, 1.7, 4.4, 36, 1, true), new THREE.MeshStandardMaterial({ color: '#bfe9ff', transparent: true, opacity: 0.3, roughness: 0.1, depthWrite: false, side: THREE.DoubleSide })); glass.position.y = 2.2; glass.renderOrder = 3; const water = new THREE.Mesh(new THREE.CircleGeometry(1.88, 36).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#dff6ff', transparent: true, opacity: 0.5, depthWrite: false })); water.position.y = 3.6; const rim = new THREE.Mesh(new THREE.TorusGeometry(1.95, 0.07, 8, 40).rotateX(Math.PI / 2), paint('#ffffff', 0.3)); rim.position.y = 4.4; teeth.add(glass, water, rim); teeth.position.set(-5.4, 0, -0.8); g.add(teeth);
  // the bed behind, for everybody else
  const bed = new THREE.Group(), cols = ['#e2453a', '#f8c02e', '#3c7fdc', '#43ad63', '#f07db0', '#fff3dc']; for (let i = 0; i < 14; i++) for (let j = 0; j < 3; j++) { const m = slab(3.9, 1, 3.4, cols[(i * 2 + j * 3) % 6]!, { raw: true }); m.position.set((i - 6.5) * 3.9, -1.2 + j * 1.3, -10.6 - j * 2.4); m.castShadow = false; bed.add(m); } g.add(bake(bed));
  // finger and thumb. Where they meet is their origin
  const hand = new THREE.Group(), h0 = new THREE.Group(), finger = new THREE.Group(), cap = (x0: number, y0: number, x1: number, y1: number, q: number, z = 0) => { const l = Math.hypot(x1 - x0, y1 - y0), m = new THREE.Mesh(new THREE.CapsuleGeometry(q, l, 8, 18), paint(SKIN, 0.85)); m.position.set((x0 + x1) / 2, (y0 + y1) / 2, z); m.rotation.z = Math.atan2(-(x1 - x0), y1 - y0); m.castShadow = true; return m; };
  h0.add(cap(-0.95, 0.35, -2.5, 3, 0.86), cap(-2.5, 3, -1.4, 6, 1.1)); { const n = ball(0.6, 0.72, 0.16, '#ffe9d8', -1.35, 0.75, 0.8, 14); n.rotation.z = 0.5; h0.add(n); } h0.add(ball(2.9, 2.5, 1.9, SKIN, 0.4, 7.3, -0.4), cap(2.5, 6.6, 3.7, 4.2, 0.92, -0.6), cap(3.1, 7.2, 4.6, 5.2, 0.85, -1)); for (let i = 0; i < 8; i++) h0.add(tube(2.5, 2.5, 1.4, i % 2 ? '#fff3dc' : '#4d86c9', 0.6, 8.8 + i * 1.4, -0.5)); h0.add(tube(2.8, 2.8, 0.7, '#fff3dc', 0.6, 8.4, -0.5)); finger.add(cap(0.95, 0.35, 2.5, 3.1, 0.8), cap(2.5, 3.1, 1.7, 6.2, 0.95)); { const n = ball(0.55, 0.66, 0.16, '#ffe9d8', 1.3, 0.75, 0.74, 14); n.rotation.z = -0.5; finger.add(n); } bake(h0); bake(finger); hand.add(h0, finger); g.add(hand);
  return { g, hand, finger, jaw, teeth, shade, halo };
}
/** The number of heads on a carpet, on a paper disc. Painted again only when it changes. */
export class Count {
  readonly o = new THREE.Group(); private c = document.createElement('canvas'); private t: THREE.CanvasTexture; private now = ''; size = 1; hot = 0;
  constructor(private col: string) { this.c.width = this.c.height = 192; this.t = new THREE.CanvasTexture(this.c); this.t.colorSpace = THREE.SRGBColorSpace; const m = new THREE.Mesh(new THREE.PlaneGeometry(2.3, 2.3), new THREE.MeshBasicMaterial({ map: this.t, transparent: true, depthTest: false, depthWrite: false })); m.renderOrder = 30; this.o.add(m); this.show(0, 0); }
  show(n: number, how: 0 | 1 | 2) { const k = n + ':' + how; if (k === this.now) return; this.now = k; const g = this.c.getContext('2d')!; g.clearRect(0, 0, 192, 192); g.beginPath(); for (let i = 0; i < 40; i++) { const a = (i / 40) * 6.283, r = i % 2 ? 92 : 84; g.lineTo(96 + Math.cos(a) * r, 96 + Math.sin(a) * r); } g.closePath(); g.fillStyle = how === 1 ? '#1d1a26' : how === 2 ? '#ffe27a' : '#fffaf0'; g.fill(); g.lineWidth = 11; g.strokeStyle = how === 2 ? '#fff' : this.col; g.beginPath(); g.arc(96, 96, 72, 0, 7); g.stroke(); letter(g, String(n), 96, 102, 120, 118, { colour: how === 1 ? '#fff' : TINT.ink, font: FONT.hand }); this.t.needsUpdate = true; }
}
