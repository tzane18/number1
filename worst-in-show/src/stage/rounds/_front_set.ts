import * as THREE from 'three';
import { CLOUD, DOT, REGINALD, TREE } from '../../content/cast';
import { Pen } from '../../content/sketch';
import type { Rng } from '../../shared/rng';
import type { Player } from '../players';
import { corrugated, cutShape, disc, FONT, hill, letter, paint, poster, slab, TINT } from '../world/kit';
import type { Puppet } from '../world/puppet';
import type { World } from '../world/world';
import { bake } from './_climb-set';

/**
 * The film set. Everything here is painted in full colour, and one small sum in every material turns it brown, as in an old photograph.
 * When somebody has won, the colour runs out from their feet over the whole street.
 */
export const tone = {
  /** how far the colour has come, and from where (seen from the camera) */ uR: { value: -9 }, uC: { value: new THREE.Vector3() },
  /** how dark it is outside the lamp, and the lamp: x, z, half width, half depth on the ground */ uDim: { value: 0 }, uLamp: { value: new THREE.Vector4(0, 0, 4, 99) },
  /** from the camera back to x and z in the world */ uWX: { value: new THREE.Vector4() }, uWZ: { value: new THREE.Vector4() },
};
/** the middle of the colour, in the world */
export const bloom = new THREE.Vector3();
export function tint(m: THREE.MeshStandardMaterial, key: string) {
  if (m.userData.toned) return m; m.userData.toned = true; const was = m.onBeforeCompile;
  m.onBeforeCompile = (sh, r) => {
    was.call(m, sh, r); Object.assign(sh.uniforms, tone);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uR, uDim; uniform vec3 uC; uniform vec4 uLamp, uWX, uWZ;')
      .replace('#include <opaque_fragment>', `{ vec4 tp = vec4(-vViewPosition, 1.0); float far = distance(tp.xyz, uC), keep = 1.0 - smoothstep(uR - 2.5, uR, far);
        float grey = dot(outgoingLight, vec3(0.30, 0.56, 0.14)); grey = grey * (0.72 + 0.5 * smoothstep(0.0, 0.75, grey)); outgoingLight = mix(grey * vec3(1.16, 0.98, 0.72), outgoingLight, keep);
        float l = length(vec2((dot(tp, uWX) - uLamp.x) / uLamp.z, (dot(tp, uWZ) - uLamp.y) / uLamp.w)); outgoingLight *= mix(1.0, 0.34 + 0.9 * (1.0 - smoothstep(0.8, 1.12, l)), uDim); }
        #include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => 'front-' + key; m.needsUpdate = true; return m;
}
export const oldPhoto = (u: Puppet) => { tint(u.mesh.material as THREE.MeshStandardMaterial, 'puppet'); return u; };
/** Everything in here turns brown, except what is marked as vivid. Paint is shared with other events, so each colour gets a copy. */
export function develop(root: THREE.Object3D) {
  const copy = new Map<THREE.Material, THREE.Material>();
  const one = (m: THREE.Material): THREE.Material => {
    if (!(m instanceof THREE.MeshStandardMaterial)) return m; let c = copy.get(m); if (c) return c;
    c = m.userData.keep ? m.clone() : m; c.userData = {}; tint(c as THREE.MeshStandardMaterial, 'set'); copy.set(m, c); return c;
  };
  const walk = (o: THREE.Object3D) => { if (o.userData.vivid) return; const m = o as THREE.Mesh; if (m.isMesh) m.material = Array.isArray(m.material) ? m.material.map(one) : one(m.material); for (const k of o.children) walk(k); };
  walk(root);
}
/** once a frame, after the camera */
export function expose(w: World) {
  w.cam.updateMatrixWorld(); const e = w.cam.matrixWorld.elements; tone.uWX.value.set(e[0]!, e[4]!, e[8]!, e[12]!); tone.uWZ.value.set(e[2]!, e[6]!, e[10]!, e[14]!);
  tone.uC.value.copy(bloom).applyMatrix4(w.cam.matrixWorldInverse);
}

// ------------------------------------------------------------------ the houses
export type Style = 'cottage' | 'hotel' | 'opera' | 'shop' | 'bank' | 'town';
export interface Hole { x: number; w: number; h: number; round?: boolean }
export interface Front {
  style: Style; o: THREE.Group; /** the part that tips over, hinged at the foot */ tip: THREE.Group; /** height of the middle of the windows */ y: number; top: number; wide: number; holes: Hole[];
  shutters: THREE.Group[]; clock?: THREE.Group; /** x and y of the top of the clock */ perch: [number, number];
}
const THICK = 0.5;
type Draw = (c: CanvasRenderingContext2D, X: (x: number) => number, Y: (y: number) => number, q: number) => void;
const rnd = (c: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, hex: string, line = 0) => { c.fillStyle = hex; c.fillRect(x, y, w, h); if (line) { c.lineWidth = line; c.strokeStyle = TINT.ink; c.strokeRect(x, y, w, h); } };

/** One house front: painted on one side, raw card and planks on the other, with real holes in it. */
export function front(style: Style, wide: number, y: number, holes: Hole[], r: Rng): Front {
  const hh = holes[0]!.h / 2, top = y + hh + (style === 'town' ? 1.7 : style === 'opera' ? 1.45 : 1.25), L = -wide / 2, R = wide / 2, pts: [number, number][] = [[L, 0], [R, 0]];
  // the line of the roof, from right to left. It never moves far from `top`, because that is where the shoes stick out
  if (style === 'cottage') { const n = 26; for (let i = 0; i <= n; i++) pts.push([R - (i / n) * wide, top - 0.12 + (i % 2) * 0.24]); }
  else if (style === 'hotel') { const n = Math.round(wide / 2.2); for (let i = 0; i < n; i++) { const a = R - (i / n) * wide, b = R - ((i + 1) / n) * wide; pts.push([a, i % 2 ? top : top - 0.45], [b, i % 2 ? top : top - 0.45]); } }
  else if (style === 'opera') { const n = 30; for (let i = 0; i <= n; i++) { const k = i / n; pts.push([R - k * wide, top - 0.35 + Math.sin(k * Math.PI) * 0.35]); } }
  else if (style === 'shop') { const n = Math.round(wide / 3); for (let i = 0; i < n; i++) { const a = R - (i / n) * wide, s = wide / n; pts.push([a, top - 0.5], [a - s / 2, top], [a - s, top - 0.5]); } }
  else if (style === 'bank') pts.push([R, top - 0.3], [R - 1.2, top - 0.3], [R - 1.2, top], [L + 1.2, top], [L + 1.2, top - 0.3], [L, top - 0.3]);
  else { const t = wide * 0.13, up = 8; pts.push([R, top + up], [R - t / 2, top + up + 3], [R - t, top + up], [R - t, top]); const n = Math.round((wide - 2 * t) / 1.3) | 1; for (let i = 0; i < n; i++) { const s = (wide - 2 * t) / n, a = R - t - i * s; pts.push([a, i % 2 ? top - 0.4 : top], [a - s, i % 2 ? top - 0.4 : top]); } pts.push([L + t, top], [L + t, top + up], [L + t / 2, top + up + 3], [L, top + up]); }
  const shape = new THREE.Shape(pts.map(p => new THREE.Vector2(...p)));
  for (const q of holes) { const p = new THREE.Path(); if (q.round) p.absarc(q.x, y, q.w, 0, Math.PI * 2, true); else { p.moveTo(q.x - q.w, y - hh); p.lineTo(q.x - q.w, y + hh); p.lineTo(q.x + q.w, y + hh); p.lineTo(q.x + q.w, y - hh); p.closePath(); } shape.holes.push(p); }
  const o = new THREE.Group(), tip = new THREE.Group(), rest = new THREE.Group(); o.add(tip); tip.add(rest);
  const body = new THREE.Mesh(new THREE.ExtrudeGeometry(shape, { depth: THICK, bevelEnabled: false, curveSegments: 26 }), [paint('#c99b62'), corrugated()]); body.position.z = -THICK / 2; body.castShadow = body.receiveShadow = true; rest.add(body);
  // the painted side
  const high = Math.max(...pts.map(p => p[1])), px = Math.min(44, 1900 / wide), cv = document.createElement('canvas'); cv.width = Math.round(wide * px); cv.height = Math.round(high * px); const c = cv.getContext('2d')!;
  PAINT[style](c, x => (x - L) * px, v => cv.height - v * px, px, { wide, top, y, hh, high, holes, r });
  const map = new THREE.CanvasTexture(cv); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 8; const g = new THREE.ShapeGeometry(shape, 26), uv = g.attributes.uv as THREE.BufferAttribute, ps = g.attributes.position as THREE.BufferAttribute; for (let i = 0; i < uv.count; i++) uv.setXY(i, (ps.getX(i) - L) / wide, ps.getY(i) / high);
  const face = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ map, roughness: 0.95 })); face.position.z = THICK / 2 + 0.012; face.receiveShadow = true; tip.add(face);
  // window frames go right through, so that they can be seen from both sides
  const pale = '#fff3d6', bar = (x: number, v: number, w: number, h: number, d: number, hex: string, z = 0) => { const m = slab(w, h, d, hex, { raw: true }); m.position.set(x, v, z); rest.add(m); };
  for (const q of holes) {
    if (q.round) { const s = new THREE.Shape(); s.absarc(0, 0, q.w + 0.42, 0, Math.PI * 2, false); const p = new THREE.Path(); p.absarc(0, 0, q.w, 0, Math.PI * 2, true); s.holes.push(p); const m = new THREE.Mesh(new THREE.ExtrudeGeometry(s, { depth: 0.95, bevelEnabled: false, curveSegments: 30 }), paint('#ffcf3f')); m.position.set(q.x, y, -0.475); m.castShadow = true; rest.add(m); continue; }
    for (const s of [-1, 1]) { bar(q.x + s * (q.w + 0.13), y - hh - 0.26, 0.26, hh * 2 + 0.52, 0.9, pale); bar(q.x, y + s * (hh + 0.13) - 0.13, q.w * 2, 0.26, 0.9, pale); }
    bar(q.x, y - hh - 0.42, q.w * 2 + 1, 0.2, 1.3, pale, 0.2);
  }
  // planks on the back, between the windows, and what the carpenter has written there
  const free = (x: number) => holes.every(q => Math.abs(q.x - x) > q.w + 0.6), z = -THICK / 2 - 0.14;
  for (let x = L + 1; x < R; x += Math.max(1.5, wide / 17)) if (free(x)) bar(x, 0.2, 0.34, top - 0.7, 0.26, '#a9743f', z);
  for (const v of [y - hh - 1, 1, (y - hh) / 2]) if (v > 0.8) bar(0, v, wide - 0.8, 0.36, 0.2, '#8c5c30', z - 0.12);
  const say = poster(6.4, 1.5, (k, W, H) => { rnd(k, 0, 0, W, H, '#ecd3a0'); k.strokeStyle = '#7b4b2d'; k.lineWidth = 8; k.strokeRect(8, 8, W - 16, H - 16); letter(k, { cottage: 'BACK OF HOUSE', hotel: 'THIS WAY UP', opera: 'PROPERTY OF REGINALD', shop: 'DO NOT LEAN', bank: 'NOT A REAL BANK', town: 'HANDLE WITH CARE' }[style], W / 2, H * 0.54, W * 0.86, H * 0.6, { colour: '#7b2b1d' }); }, { px: 60, depth: 0.1 });
  say.rotation.y = Math.PI; say.position.set(0, Math.max(0.6, (y - hh) * 0.42), z - 0.34); rest.add(say);
  let clock: THREE.Group | undefined, perch: [number, number] = [0, y];
  if (style === 'town') {
    clock = new THREE.Group(); const f = disc(1.5, 0.35, '#fff6de', 40), rim = disc(1.75, 0.3, '#7b2b1d', 40); f.rotation.x = rim.rotation.x = Math.PI / 2; f.position.z = 0.5; rim.position.z = 0.4; clock.add(rim, f);
    for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2, m = slab(0.12, 0.3, 0.06, TINT.ink, { raw: true }); m.position.set(Math.sin(a) * 1.15, Math.cos(a) * 1.15 - 0.15, 0.55); clock.add(m); }
    for (const [l, w, a] of [[0.75, 0.16, 0.4], [1.05, 0.1, -0.15]] as const) { const m = slab(w, l, 0.06, TINT.ink, { raw: true }); m.position.set(0, 0, 0.6); m.rotation.z = a; clock.add(m); }
    clock.position.set(0, y - hh - 2.5, THICK / 2); perch = [0, y - hh - 2.5 + 1.75]; bake(clock); tip.add(clock);
  }
  // the shutters: two leaves in each window that is going to close
  const shutters = holes.map(q => { const s = new THREE.Group(); if (!q.round) for (const d of [-1, 1]) { const leaf = new THREE.Group(), m = slab(q.w, hh * 2, 0.2, '#5a7a4a', { raw: true }); m.position.set(-d * q.w / 2, -hh, 0); leaf.add(m); for (let i = 0; i < 5; i++) { const b = slab(q.w * 0.76, 0.12, 0.3, '#486339', { raw: true }); b.position.set(-d * q.w / 2, -hh + (i + 0.7) * (hh * 2 / 5.4), 0); leaf.add(b); } bake(leaf); leaf.position.x = d * q.w; leaf.userData.d = d; s.add(leaf); } s.position.set(q.x, y, 0); s.visible = false; tip.add(s); return s; });
  bake(rest); return { style, o, tip, y, top, wide, holes, shutters, clock, perch };
}
/** 0 wide open, 1 shut */
export function shutter(f: Front, i: number, k: number) { const s = f.shutters[i]!; s.visible = k > 0; for (const l of s.children) l.rotation.y = (l.userData.d as number) * (1 - k) * 1.9; }

interface Plan { wide: number; top: number; y: number; hh: number; high: number; holes: Hole[]; r: Rng }
type Painter = (c: CanvasRenderingContext2D, X: (x: number) => number, Y: (y: number) => number, q: number, p: Plan) => void;
/** a painted window that never opens */
function dummy(c: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, q: number, frame: string, arch = false) {
  c.fillStyle = frame; c.beginPath(); if (arch) { c.moveTo(x - w * 0.6, y); c.lineTo(x - w * 0.6, y - h * 0.7); c.arc(x, y - h * 0.7, w * 0.6, Math.PI, 0); c.lineTo(x + w * 0.6, y); } else c.rect(x - w * 0.6, y - h * 1.06, w * 1.2, h * 1.12); c.fill(); c.lineWidth = q * 0.07; c.strokeStyle = TINT.ink; c.stroke();
  c.save(); c.beginPath(); if (arch) { c.moveTo(x - w * 0.46, y - h * 0.05); c.lineTo(x - w * 0.46, y - h * 0.7); c.arc(x, y - h * 0.7, w * 0.46, Math.PI, 0); c.lineTo(x + w * 0.46, y - h * 0.05); } else c.rect(x - w * 0.46, y - h * 0.96, w * 0.92, h * 0.92); c.fillStyle = '#3d4f74'; c.fill(); c.clip();
  c.fillStyle = '#f7e6bf'; for (const s of [-1, 1]) { c.beginPath(); c.moveTo(x + s * w * 0.5, y - h * 1.2); c.quadraticCurveTo(x + s * w * 0.05, y - h * 0.7, x + s * w * 0.42, y - h * 0.3); c.lineTo(x + s * w * 0.5, y); c.fill(); } c.restore();
  c.strokeStyle = frame; c.lineWidth = q * 0.1; c.beginPath(); c.moveTo(x, y - h * (arch ? 1.1 : 1)); c.lineTo(x, y); c.moveTo(x - w * 0.46, y - h * 0.5); c.lineTo(x + w * 0.46, y - h * 0.5); c.stroke();
}
const streaks = (c: CanvasRenderingContext2D, W: number, H: number, q: number) => { c.strokeStyle = 'rgba(60,30,10,.07)'; c.lineWidth = q * 0.25; for (let i = 0; i < 60; i++) { const x = ((i * 0.618) % 1) * W; c.beginPath(); c.moveTo(x, 0); c.lineTo(x + q * 0.4, H); c.stroke(); } };
function door(c: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, q: number, hex: string) { c.fillStyle = '#fff3d6'; c.fillRect(x - w * 0.62, y - h * 1.1, w * 1.24, h * 1.1); c.fillStyle = hex; c.beginPath(); c.moveTo(x - w / 2, y); c.lineTo(x - w / 2, y - h * 0.75); c.quadraticCurveTo(x, y - h * 1.15, x + w / 2, y - h * 0.75); c.lineTo(x + w / 2, y); c.closePath(); c.fill(); c.lineWidth = q * 0.09; c.strokeStyle = TINT.ink; c.stroke(); c.beginPath(); c.moveTo(x, y - h * 0.95); c.lineTo(x, y); c.stroke(); c.fillStyle = TINT.gold; for (const s of [-1, 1]) { c.beginPath(); c.arc(x + s * w * 0.12, y - h * 0.42, q * 0.13, 0, 7); c.fill(); } }
const board = (c: CanvasRenderingContext2D, t: string, x: number, y: number, w: number, h: number, bg: string, fg: string, q: number) => { rnd(c, x - w / 2, y - h / 2, w, h, bg, q * 0.1); c.strokeStyle = fg; c.lineWidth = q * 0.05; c.strokeRect(x - w / 2 + q * 0.16, y - h / 2 + q * 0.16, w - q * 0.32, h - q * 0.32); letter(c, t, x, y + h * 0.04, w * 0.88, h * 0.66, { font: FONT.show, weight: 400, colour: fg }); };
/** rows of painted windows in whatever room is left below the real ones */
function rows(c: CanvasRenderingContext2D, X: (x: number) => number, Y: (y: number) => number, q: number, p: Plan, from: number, n: number, w: number, h: number, frame: string, arch = false) {
  const to = p.y - p.hh - 1; if (to - from < h) return; const k = Math.max(1, Math.floor((to - from) / (h * 1.45)));
  for (let j = 0; j < k; j++) for (let i = 0; i < n; i++) dummy(c, X(((i + 0.5) / n - 0.5) * p.wide), Y(from + (j * (to - from)) / k + 0.1), w * q, h * q, q, frame, arch);
}
const PAINT: Record<Style, Painter> = {
  cottage(c, X, Y, q, p) {
    const W = c.canvas.width, H = c.canvas.height; rnd(c, 0, 0, W, H, '#ffd9b8'); streaks(c, W, H, q); c.fillStyle = '#8a5a34'; const n = Math.round(p.wide / 3.4);
    for (let i = 0; i <= n; i++) { const x = X(-p.wide / 2 + (i * p.wide) / n); c.fillRect(x - q * 0.17, 0, q * 0.34, H); c.save(); c.translate(x, Y(0.3)); c.rotate((i % 2 ? 1 : -1) * 0.7); c.fillRect(-q * 0.13, -q * 3.4, q * 0.26, q * 3.4); c.restore(); } c.fillRect(0, Y(p.y - p.hh - 0.7), W, q * 0.32); c.fillRect(0, Y(0.35), W, q * 0.35);
    c.fillStyle = '#e8b13a'; c.fillRect(0, 0, W, Y(p.y + p.hh + 0.4)); c.strokeStyle = '#a8662f'; c.lineWidth = q * 0.07; for (let i = 0; i < p.wide * 4; i++) { const x = i * q * 0.25; c.beginPath(); c.moveTo(x, 0); c.lineTo(x + (i % 3) * q * 0.06, Y(p.y + p.hh + 0.3 - (i % 4) * 0.08)); c.stroke(); }
    door(c, X(0), Y(0), q * 2, q * 2.7, q, '#d8392f'); for (const s of [-1, 1]) for (let i = 1; i < 3; i++) { const x = X(s * i * p.wide * 0.17); c.fillStyle = '#4f9a4a'; c.beginPath(); c.arc(x, Y(0.5), q * 0.95, Math.PI, 0); c.fill(); for (let k = 0; k < 6; k++) { c.fillStyle = ['#e5342b', '#ffffff', '#f56fae'][k % 3]!; c.beginPath(); c.arc(x + (k - 2.5) * q * 0.28, Y(0.8 + (k % 2) * 0.35), q * 0.15, 0, 7); c.fill(); } }
  },
  hotel(c, X, Y, q, p) {
    const W = c.canvas.width, H = c.canvas.height; rnd(c, 0, 0, W, H, '#3fa79c'); streaks(c, W, H, q); c.strokeStyle = 'rgba(255,255,255,.25)'; c.lineWidth = q * 0.05; for (let v = 0; v < p.high; v += 0.55) { c.beginPath(); c.moveTo(0, Y(v)); c.lineTo(W, Y(v)); c.stroke(); }
    rows(c, X, Y, q, p, 3.2, 9, 1.35, 1.7, '#ffe9bd'); for (let i = 0; i < 9; i++) { const x = X(((i + 0.5) / 9 - 0.5) * p.wide); for (let k = 0; k < 6; k++) rnd(c, x + (k - 3) * q * 0.42, Y(2.9), q * 0.42, q * 0.9, k % 2 ? '#fffaf0' : '#d8392f'); }
    door(c, X(0), Y(0), q * 2.4, q * 2.1, q, '#7b2b1d'); board(c, 'GRAND HOTEL', X(0), Y(p.y - p.hh - 1.1), Math.min(W * 0.5, q * 11), q * 1.35, '#24305e', '#ffe08a', q); rnd(c, 0, 0, W, Y(p.y + p.hh + 0.62), '#e7f3e4'); rnd(c, 0, Y(p.y + p.hh + 0.7), W, q * 0.14, '#1d6b63');
  },
  opera(c, X, Y, q, p) {
    const W = c.canvas.width, H = c.canvas.height; rnd(c, 0, 0, W, H, '#a8283c'); streaks(c, W, H, q); const n = 10;
    for (let i = 0; i <= n; i++) { const x = X((i / n - 0.5) * (p.wide - 1.6)); if (p.holes.some(h => Math.abs(X(h.x) - x) < (h.w + 0.5) * q)) continue; const w = q * 0.8; rnd(c, x - w / 2, Y(p.y - p.hh - 1.9), w, H, '#f5e3bd'); c.fillStyle = 'rgba(120,70,20,.25)'; for (const s of [-0.2, 0.05, 0.3]) c.fillRect(x + s * w, Y(p.y - p.hh - 1.9), w * 0.1, H); rnd(c, x - w * 0.75, Y(p.y - p.hh - 1.8), w * 1.5, q * 0.35, '#ffcf3f'); }
    rows(c, X, Y, q, p, 0.4, 9, 1.4, 2.6, '#ffcf3f', true); board(c, 'OPERA', X(0), Y(p.y - p.hh - 1.15), q * 8, q * 1.6, '#3b1420', '#ffcf3f', q); rnd(c, 0, 0, W, Y(p.y + p.hh + 0.6), '#ffcf3f'); c.fillStyle = '#a8283c'; for (let i = 0; i < p.wide; i++) { c.beginPath(); c.arc(X(i - p.wide / 2 + 0.5), Y(p.y + p.hh + 0.62), q * 0.36, Math.PI, 0); c.fill(); }
  },
  shop(c, X, Y, q, p) { const W = c.canvas.width, H = c.canvas.height; rnd(c, 0, 0, W, H, '#f0a03c'); streaks(c, W, H, q); rows(c, X, Y, q, p, 3, 8, 1.7, 1.5, '#fff3d6'); for (let k = 0; k < p.wide / 0.8; k++) rnd(c, k * q * 0.8, Y(2.7), q * 0.8, q, k % 2 ? '#fffaf0' : '#2563d9'); door(c, X(0), Y(0), q * 2.4, q * 1.6, q, '#24305e'); board(c, 'HATS AND HAM', X(0), Y(p.y - p.hh - 1.1), q * 11, q * 1.35, '#7b2b1d', '#fff3d6', q); rnd(c, 0, 0, W, Y(p.y + p.hh + 0.55), '#c9502f'); },
  bank(c, X, Y, q, p) { const W = c.canvas.width, H = c.canvas.height; rnd(c, 0, 0, W, H, '#b9c4cc'); streaks(c, W, H, q); c.strokeStyle = 'rgba(40,40,60,.35)'; c.lineWidth = q * 0.06; for (let v = 0, j = 0; v < p.high; v += 1, j++) { c.beginPath(); c.moveTo(0, Y(v)); c.lineTo(W, Y(v)); c.stroke(); for (let x = (j % 2) * q; x < W; x += q * 2) { c.beginPath(); c.moveTo(x, Y(v)); c.lineTo(x, Y(v + 1)); c.stroke(); } } rows(c, X, Y, q, p, 3.4, 9, 1.2, 1.8, '#5a4be0'); door(c, X(0), Y(0), q * 3, q * 2.8, q, '#23994a'); board(c, 'THE BANK', X(0), Y(p.y - p.hh - 1.15), q * 9, q * 1.5, '#175c38', '#ffe08a', q); rnd(c, 0, 0, W, Y(p.y + p.hh + 0.6), '#5a4be0'); },
  town(c, X, Y, q, p) {
    const W = c.canvas.width, H = c.canvas.height; rnd(c, 0, 0, W, H, '#f3c065'); streaks(c, W, H, q); c.strokeStyle = 'rgba(120,70,20,.3)'; c.lineWidth = q * 0.06; for (let v = 0, j = 0; v < p.high; v += 0.9, j++) { c.beginPath(); c.moveTo(0, Y(v)); c.lineTo(W, Y(v)); c.stroke(); for (let x = (j % 2) * q * 0.9; x < W; x += q * 1.8) { c.beginPath(); c.moveTo(x, Y(v)); c.lineTo(x, Y(v + 0.9)); c.stroke(); } }
    const t = p.wide * 0.13; for (const s of [-1, 1]) { const x = X(s * (p.wide / 2 - t / 2)); rnd(c, x - (t * q) / 2, 0, t * q, H, '#d9803a'); c.fillStyle = '#2f7f8f'; c.fillRect(x - (t * q) / 2, 0, t * q, Y(p.top + 8)); for (let v = 1; v < p.top + 7; v += 3.1) dummy(c, x, Y(v), q * 1.3, q * 2.1, q, '#fff3d6', true); }
    // rows of windows right across, except where the clock and the big round one are
    const n = 8; for (let v = 3.6; v < p.y + p.hh - 1.4; v += 2.9) for (let i = 0; i < n; i++) { const x = ((i + 0.5) / n - 0.5) * (p.wide - 2 * t - 1); if (Math.abs(x) < p.hh + 1.6) continue; dummy(c, X(x), Y(v), q * 1.25, q * 1.9, q, '#fff3d6'); }
    for (let i = 0; i <= 6; i++) { const x = X((i / 6 - 0.5) * p.wide * 0.5), w = q * 0.75; rnd(c, x - w / 2, Y(2.9), w, q * 2.9, '#fff3d6', q * 0.06); } rnd(c, X(-p.wide * 0.29), Y(3.3), q * p.wide * 0.58, q * 0.5, '#fff3d6', q * 0.06); door(c, X(0), Y(0), q * 2.4, q * 2.6, q, '#2563d9');
    board(c, 'TOWN HALL', X(0), Y(p.y - p.hh - 5.4), q * 9.5, q * 1.7, '#8d1f3c', '#ffe08a', q); rnd(c, X(-p.wide / 2 + t), 0, q * (p.wide - 2 * t), Y(p.top - 1.05), '#d8392f'); for (let i = 0; i < 24; i++) { c.fillStyle = i % 2 ? '#fff3d6' : '#ffcf3f'; c.beginPath(); c.arc(X(((i + 0.5) / 24 - 0.5) * (p.wide - 2 * t)), Y(p.top - 1.05), q * 0.3, 0, 7); c.fill(); }
    c.strokeStyle = '#d8392f'; c.lineWidth = q * 0.3; c.beginPath(); c.arc(X(0), Y(p.y), q * (p.hh + 0.75), 0, 7); c.stroke();
  },
};

// ------------------------------------------------------------------ what is left of people
const SHOE = new THREE.Vector3(), O = new THREE.Object3D();
/** Shoes and gloves that stick out from under a wall: large, in everybody's own colour. */
export class Shoes {
  private parts: THREE.InstancedMesh[]; private at: { x: number; z: number; k: number; s: number; ph: number; sad: number }[];
  constructor(w: World, ps: Player[], private size: number) {
    const n = ps.length * 2, up = new THREE.SphereGeometry(1, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2); up.scale(1.4, 1, 0.9); up.translate(0.3, 0, 0); const sole = new THREE.CylinderGeometry(1, 1, 0.36, 18); sole.scale(1.47, 1, 0.97); sole.translate(0.3, -0.13, 0);
    const leg = new THREE.CylinderGeometry(0.3, 0.3, 2.6, 7); leg.rotateZ(0.5); leg.translate(-0.5, 0.9, 0); const ball = new THREE.SphereGeometry(1, 12, 9), white = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.6 }), ink = new THREE.MeshStandardMaterial({ color: TINT.ink, roughness: 0.7 });
    this.parts = [new THREE.InstancedMesh(up, new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.45 }), n), new THREE.InstancedMesh(sole, white, n), new THREE.InstancedMesh(leg, ink, n), new THREE.InstancedMesh(ball, white, n), new THREE.InstancedMesh(ball, new THREE.MeshBasicMaterial({ color: TINT.ink, side: THREE.BackSide }), n)];
    const c = new THREE.Color(); ps.forEach((p, i) => { for (const j of [0, 1]) this.parts[0]!.setColorAt(i * 2 + j, c.set(p.c)); });
    for (const m of this.parts) { m.frustumCulled = false; m.userData.vivid = true; m.castShadow = m !== this.parts[4]; w.set.add(m); } this.at = ps.map((_, i) => ({ x: 0, z: 0, k: 0, s: 1, ph: i * 1.7, sad: 0 })); this.draw(0);
  }
  put(i: number, x: number, z: number, s = 1) { const a = this.at[i]!; a.x = x; a.z = z; a.k = 1; a.s = s; }
  hide(i: number) { this.at[i]!.k = 0; }
  get any() { return this.at.some(a => a.k > 0); }
  draw(t: number) {
    const S = this.size * 0.27, [up, sole, leg, hand, rim] = this.parts as [THREE.InstancedMesh, THREE.InstancedMesh, THREE.InstancedMesh, THREE.InstancedMesh, THREE.InstancedMesh]; if (!this.any && !up.visible) return;
    this.at.forEach((a, i) => { for (const j of [0, 1]) {
      const d = j ? 1 : -1, k = a.k * a.s, q = i * 2 + j, w = Math.sin(t * 5 + a.ph + j * 2) * 0.13;
      O.position.set(a.x + d * 0.32 * this.size, 0.42 * this.size, a.z + 0.34 * this.size); O.rotation.set(0, -Math.PI / 2 + d * 0.42, 0.62 + w, 'YXZ'); O.scale.setScalar(S * k); O.updateMatrix(); up.setMatrixAt(q, O.matrix); sole.setMatrixAt(q, O.matrix); leg.setMatrixAt(q, O.matrix);
      SHOE.set(a.x + d * 0.82 * this.size, (0.3 + (j ? 0.45 + Math.sin(t * 9 + a.ph) * 0.12 : 0)) * this.size, a.z + 0.2 * this.size); O.position.copy(SHOE); O.rotation.set(0, 0, 0); O.scale.setScalar(0.17 * this.size * k); O.updateMatrix(); hand.setMatrixAt(q, O.matrix); O.scale.setScalar(0.205 * this.size * k); O.updateMatrix(); rim.setMatrixAt(q, O.matrix);
    } });
    for (const m of this.parts) { m.visible = this.any; m.instanceMatrix.needsUpdate = true; }
  }
}
/** Somebody as a sheet of paper, or as a folded letter. The drawing is their own. */
export function sheet(u: Puppet, c: string, letterish: boolean, size: number): THREE.Mesh {
  const W = letterish ? 200 : 170, H = letterish ? 130 : 220, cv = document.createElement('canvas'); cv.width = W; cv.height = H; const g = cv.getContext('2d')!, src = u.cut.sheet, fw = src.width / 3;
  g.fillStyle = '#fffdf6'; g.fillRect(0, 0, W, H); g.strokeStyle = '#bfae8c'; g.lineWidth = 2;
  const pic = (x: number, y: number, w: number, h: number) => { const k = Math.min(w / fw, h / src.height), pw = fw * k, ph = src.height * k, x0 = x - pw / 2, y0 = y - ph / 2; g.drawImage(src, 0, 0, fw, src.height, x0, y0, pw, ph); for (const e of u.cut.eyes) { g.fillStyle = '#fff'; g.strokeStyle = TINT.ink; g.lineWidth = 3; g.beginPath(); g.arc(x0 + e.x * pw, y0 + (1 - e.y) * ph, e.r * ph, 0, 7); g.fill(); g.stroke(); g.fillStyle = TINT.ink; g.beginPath(); g.arc(x0 + e.x * pw, y0 + (1 - e.y) * ph, e.r * ph * 0.45, 0, 7); g.fill(); } };
  if (letterish) { pic(W / 2, H * 0.6, W * 0.7, H * 0.72); g.fillStyle = '#f4e8cd'; g.strokeStyle = '#8b6a44'; g.lineWidth = 5; g.beginPath(); g.moveTo(3, 3); g.lineTo(W / 2, H * 0.42); g.lineTo(W - 3, 3); g.closePath(); g.fill(); g.stroke(); g.strokeRect(3, 3, W - 6, H - 6); g.fillStyle = c; g.beginPath(); g.arc(W / 2, H * 0.4, 15, 0, 7); g.fill(); g.lineWidth = 3; g.stroke(); }
  else { for (let i = 1; i < 6; i++) { g.beginPath(); g.moveTo(0, (i * H) / 6); g.lineTo(W, (i * H) / 6 + 3); g.stroke(); } pic(W / 2, H * 0.46, W * 0.86, H * 0.76); g.fillStyle = c; for (const s of [-1, 1]) { g.beginPath(); g.ellipse(W / 2 + s * 24, H - 14, 20, 11, 0, 0, 7); g.fill(); g.strokeStyle = TINT.ink; g.lineWidth = 3; g.stroke(); } }
  const map = new THREE.CanvasTexture(cv); map.colorSpace = THREE.SRGBColorSpace; const k = size * (letterish ? 1.5 : 2.6), geo = new THREE.PlaneGeometry((k * W) / H, k, 1, 6); geo.translate(0, k / 2, 0);
  const m = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ map, roughness: 0.9, side: THREE.DoubleSide })); m.visible = false; m.castShadow = true; return m;
}

// ------------------------------------------------------------------ the place
export const SPARROW = new Pen(8, 91).scrub(9, 90, 330, 470, 640, 640, 5).oval(0, 20, 490, 560, 210, 160).scrub(17, 60, 420, 620, 560, 690, 3).oval(9, 90, 660, 390, 60, 55).oval(0, 20, 660, 385, 110, 100).line(3, 40, 770, 390, 860, 410, 770, 430).line(0, 18, 300, 520, 150, 430).line(0, 18, 300, 560, 160, 520).line(0, 18, 420, 500, 500, 590, 590, 540).eyes([690, 360, 44]).done();
const MOUSE = new Pen(8, 92).scrub(10, 90, 350, 420, 650, 760, 6).oval(0, 20, 500, 600, 190, 220).oval(10, 70, 350, 300, 60, 60).oval(0, 20, 350, 300, 100, 100).oval(10, 70, 650, 300, 60, 60).oval(0, 20, 650, 300, 100, 100).dot(1, 60, 500, 590).line(0, 14, 400, 600, 250, 570).line(0, 14, 600, 600, 750, 570).line(0, 50, 380, 790, 620, 790).eyes([430, 480, 50], [570, 480, 50]).done();
export interface Place { reg: Puppet; dot: Puppet; band: Puppet; crank: THREE.Object3D; sky: [THREE.Color, THREE.Color]; sun: THREE.Group; rope: THREE.Mesh; patches: THREE.Mesh[]; ring: THREE.Mesh; beam: THREE.Mesh; crate: THREE.Group; shade: THREE.Mesh; bricks: THREE.InstancedMesh; pots: THREE.Group[]; chair: THREE.Group; belt: THREE.Mesh | null }
/** The street, the crew and the sky. W is the width of the pavement. */
export function place(w: World, W: number, size: number, n: number, r: Rng, dark: boolean, moving: boolean): Place {
  const road = slab(150, 0.6, 120, '#8f8b86'); road.position.set(0, -0.72, -10); road.castShadow = false; w.set.add(road);
  // the pavement, big enough to be a stage
  const stones = (c: CanvasRenderingContext2D, a: number, b: number) => { c.fillStyle = '#b89c6c'; c.fillRect(0, 0, a, b); const s = b / 3; for (let j = 0; j < 3; j++) for (let i = -1; i < a / s / 1.4 + 1; i++) { const x = (i + (j % 2) * 0.5) * s * 1.4; c.fillStyle = ['#cdb381', '#d6bd8c', '#c5a974'][(i * 7 + j * 3 + 21) % 3]!; c.fillRect(x + 3, j * s + 3, s * 1.4 - 6, s - 6); } c.strokeStyle = 'rgba(90,60,30,.35)'; c.lineWidth = 3; for (let j = 0; j <= 3; j++) { c.beginPath(); c.moveTo(0, j * s); c.lineTo(a, j * s); c.stroke(); } };
  const pave = poster(W * 2.4, 8, stones, { px: 26, depth: 0.12 }); pave.rotation.x = -Math.PI / 2; pave.position.set(0, -0.06, 4.6); w.set.add(pave); const yard = new THREE.Mesh(pave.geometry, pave.material); yard.rotation.x = -Math.PI / 2; yard.position.set(0, -0.06, -3.4); yard.receiveShadow = true; w.set.add(yard); const kerb = slab(W * 2.4, 0.4, 0.5, '#c9b48a', { raw: true }); kerb.position.set(0, -0.4, 4.85); w.set.add(kerb);
  for (const [i, x] of [-0.72, 0.02, 0.7].entries()) { const m = slab(3, 0.02, 0.35, '#d8cfc0', { raw: true }); m.position.set(x * W + i, -0.1, 9); w.set.add(m); }
  // hills, clouds and a sun that has been waiting all evening
  const sun = new THREE.Group(), core = disc(5.2, 0.4, '#ffd23e', 48); core.rotation.x = Math.PI / 2; sun.add(core); for (let i = 0; i < 16; i++) { const a = (i / 16) * Math.PI * 2, m = cutShape([-1.1, 6, 1.1, 6, 3.4, 40, -3.4, 40], 0.1, i % 2 ? '#ffb13d' : '#ff8a4c'); m.rotation.z = a; m.position.z = -0.6; m.castShadow = false; sun.add(m); } w.add(sun, 0, 9, -48);
  w.add(hill(150, 13, '#6fbf73', 3, 4), 0, -1, -42); w.add(hill(130, 9, '#58a552', 8, 5), 10, -1, -38); w.add(hill(120, 5, '#8fd06a', 5, 6), -8, -1, -33);
  for (let i = 0; i < 7; i++) { const c = w.prop(CLOUD, r.range(3, 5), r.range(-34, 34), r.range(15, 24), -36 + i * 0.3, { still: true }), sp = r.range(0.15, 0.4); c.mesh.castShadow = false; w.every(dt => { c.mesh.position.x += sp * dt; if (c.mesh.position.x > 40) c.mesh.position.x = -40; }); }
  for (let i = 0; i < 6; i++) { const t = w.prop(TREE, r.range(5, 7), (i % 2 ? 1 : -1) * r.range(W * 0.72, W * 1.2), -0.1, -r.range(9, 24)); t.sway = 0.02; }
  for (const s of [-1, 1]) { const g = new THREE.Group(), p = slab(0.24, 6.4, 0.24, '#2f4a3a', { raw: true }); g.add(p); const l = slab(0.95, 1.1, 0.95, '#fff0a8', { raw: true }); l.position.y = 6.4; g.add(l); const h = slab(1.25, 0.24, 1.25, '#2f4a3a', { raw: true }); h.position.y = 7.5; g.add(h); w.add(bake(g), s * (W / 2 + 2.6), 0, -1.8); }
  // the crew: a camera on the left with Dot at the handle, the director on his ladder on the right, and a very small pianist
  const side = W / 2 + 1.9, film = new THREE.Group(), box = slab(1.5, 1.2, 1, '#5a3a22', { raw: true }); box.position.y = 2; film.add(box); for (const [x, y] of [[-0.42, 3.75], [0.5, 3.65]] as const) { const d = disc(0.62, 0.3, '#3b2a1c', 24); d.rotation.x = Math.PI / 2; d.position.set(x, y, 0.15); film.add(d); }
  const lens = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.4, 0.8, 16), paint('#c9a24a')); lens.rotation.z = Math.PI / 2; lens.position.set(1, 2.6, 0); film.add(lens); for (const a of [-0.35, 0, 0.35]) { const l = slab(0.13, 2.2, 0.13, '#8a5a34', { raw: true }); l.position.set(-a * 1.9, 0, a); l.rotation.z = -a * 0.75; film.add(l); } bake(film);
  const crank = new THREE.Group(), arm = slab(0.1, 0.6, 0.1, '#1d1a26', { raw: true }); crank.add(arm); crank.position.set(-0.2, 2.6, 0.62); film.add(crank); film.rotation.y = 0.5; film.scale.setScalar(size * 0.85); w.add(film, -side - 0.7, 0, 3);
  const dot = oldPhoto(w.extra(DOT, '#f56fae')); dot.scale = size * 0.85; dot.place(-side - 2.4 * size * 0.8, 0, 3.4);
  const lad = new THREE.Group(); for (const s of [-1, 1]) { const l = slab(0.18, 3.3, 0.18, '#8a5a34', { raw: true }); l.position.set(s * 0.8, 0, 0); l.rotation.z = s * 0.1; lad.add(l); } for (let i = 1; i < 5; i++) { const b = slab(1.7 - i * 0.05, 0.14, 0.16, '#a9743f', { raw: true }); b.position.y = i * 0.66; lad.add(b); } const seat = slab(1.7, 0.18, 1.1, '#d8392f', { raw: true }); seat.position.y = 3.2; lad.add(seat); lad.scale.setScalar(size * 0.85); w.add(bake(lad), side + 0.9, 0, 2.6);
  const reg = oldPhoto(w.extra(REGINALD, '#24305e')); reg.scale = size * 0.85; reg.mood = 'sit'; reg.face = -1; reg.place(side + 0.9, 3.38 * size * 0.85, 2.7);
  const horn = new THREE.Mesh(new THREE.ConeGeometry(0.42, 1.1, 18, 1, true), paint('#ffcf3f')); (horn.material as THREE.Material).side = THREE.FrontSide; horn.rotation.z = -Math.PI / 2 - 0.2; horn.scale.setScalar(size * 0.85); w.add(horn, side + 0.9 - 1.25 * size * 0.85, 4.9 * size * 0.85, 3.2);
  const pia = new THREE.Group(), pb = slab(2.1, 2, 0.9, '#6a3f24', { raw: true }); pia.add(pb); const keys = poster(1.9, 0.42, (c, a, b) => { rnd(c, 0, 0, a, b, '#fffaf0'); for (let i = 0; i < 14; i++) if (i % 7 !== 2 && i % 7 !== 6) rnd(c, ((i + 0.72) / 14) * a, 0, a * 0.036, b * 0.6, TINT.ink); }, { px: 90, depth: 0.5 }); keys.position.set(0, 0.95, 0.6); pia.add(keys); const lid = slab(2.3, 0.14, 1.1, '#4a2a18', { raw: true }); lid.position.y = 2; pia.add(lid); pia.scale.setScalar(size * 0.7); pia.rotation.y = 0.35; w.add(pia, -side - 1, 0, -2.6);
  const band = oldPhoto(w.extra(MOUSE, '#6a3b73')); band.scale = size * 0.6; band.place(-side - 0.6, 0, -1.2);
  // the one rope that holds it all
  const line = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 60, 8), paint('#d8b070')); w.set.add(line);
  // patches of light where the windows will land, and the one that matters
  const pane = document.createElement('canvas'); pane.width = pane.height = 128; { const c = pane.getContext('2d')!; c.fillStyle = '#5a3a1c'; c.fillRect(0, 0, 128, 128); c.fillStyle = '#fffbe0'; c.fillRect(8, 8, 112, 112); c.fillStyle = 'rgba(150,110,60,.55)'; c.fillRect(60, 8, 8, 112); c.fillRect(8, 60, 112, 8); } const light = new THREE.CanvasTexture(pane); light.colorSpace = THREE.SRGBColorSpace;
  const patches: THREE.Mesh[] = []; for (let i = 0; i < 6; i++) { const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: light, transparent: true, opacity: 0.9, depthWrite: false })); m.rotation.x = -Math.PI / 2; m.visible = false; m.renderOrder = 1; w.set.add(m); patches.push(m); }
  const ring = new THREE.Mesh(new THREE.CircleGeometry(1, 40), new THREE.MeshBasicMaterial({ color: '#fff6c8', transparent: true, opacity: 0.7, depthWrite: false })); ring.rotation.x = -Math.PI / 2; ring.visible = false; w.set.add(ring);
  const beam = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 1, 28, 1, true), new THREE.MeshBasicMaterial({ color: '#fff2b0', transparent: true, opacity: 0.16, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending })); beam.visible = false; w.set.add(beam);
  // the crate: the word on it is one of the very few things here that have a colour
  const crate = new THREE.Group(), wood = slab(2.5, 2.1, 1.8, '#c99b62', { raw: true }); crate.add(wood); const word = poster(2.3, 0.75, (c, a, b) => { rnd(c, 0, 0, a, b, '#fff3d6'); letter(c, 'FRAGILE', a / 2, b * 0.54, a * 0.9, b * 0.8, { colour: '#e5232b' }); }, { px: 90, depth: 0.05 }); word.position.set(0, 0.66, 0.95); word.userData.vivid = true; crate.add(word); for (const y of [0, 1.9]) { const b = slab(2.6, 0.22, 1.95, '#a9743f', { raw: true }); b.position.y = y; crate.add(b); } const hang = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 40, 6), paint('#6a4a28')); hang.position.y = 22; crate.add(hang); crate.scale.setScalar(size); crate.visible = false; w.set.add(crate);
  const shade = new THREE.Mesh(new THREE.CircleGeometry(1, 32), new THREE.MeshBasicMaterial({ color: '#2a1a10', transparent: true, opacity: 0.55, depthWrite: false })); shade.rotation.x = -Math.PI / 2; shade.position.y = 0.05; shade.renderOrder = 2; shade.visible = false; w.set.add(shade);
  // real bricks
  const bg = new THREE.BoxGeometry(1, 0.34, 0.5), bricks = new THREE.InstancedMesh(bg, paint('#d4532f'), n * 6); bricks.frustumCulled = false; bricks.castShadow = true; bricks.count = 0; bricks.userData.vivid = true; w.set.add(bricks);
  const pots = Array.from({ length: n }, () => { const g = new THREE.Group(), p = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.24, 0.5, 14), paint('#c4693f')); p.position.y = 0.25; g.add(p); const s = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.6, 6), paint('#4d7a3a')); s.position.y = 0.75; g.add(s); const f = new THREE.Mesh(new THREE.SphereGeometry(0.22, 10, 8), paint('#f56fae')); f.position.y = 1.1; g.add(f); bake(g); g.scale.setScalar(size); g.visible = false; w.set.add(g); return g; });
  // the seat of honour
  const chair = new THREE.Group(); for (const s of [-1, 1]) { for (const z of [-0.45, 0.45]) { const l = slab(0.14, 1.75, 0.14, '#8a5a34', { raw: true }); l.position.set(-s * 0.8, 0, z); l.rotation.z = s * 0.82; l.position.x = s * 0.72; chair.add(l); } const a = slab(0.16, 1.2, 0.16, '#a9743f', { raw: true }); a.position.set(s * 0.85, 1.2, -0.45); chair.add(a); } const cl = slab(1.8, 0.12, 1.1, '#2563d9', { raw: true }); cl.position.y = 1.15; chair.add(cl); const back = poster(1.95, 0.75, (c, a, b) => { rnd(c, 0, 0, a, b, '#2563d9'); letter(c, 'STAR', a / 2, b * 0.55, a * 0.86, b * 0.86, { colour: '#ffd23e', font: FONT.show, weight: 400 }); }, { px: 90, depth: 0.1, both: true }); back.position.set(0, 2.4, -0.45); chair.add(back); chair.scale.setScalar(size); chair.visible = false; w.set.add(chair);
  let belt: THREE.Mesh | null = null; if (moving) { belt = poster(W + 3, 5.2, (c, a, b) => { rnd(c, 0, 0, a, b, '#7b6a58'); c.fillStyle = '#f3e6c8'; const k = Math.round(W / 3), s = a / k; for (let i = 0; i < k; i++) { const x = (i + 0.5) * s; c.beginPath(); c.moveTo(x - s * 0.22, b * 0.72); c.lineTo(x + s * 0.02, b * 0.72); c.lineTo(x + s * 0.24, b * 0.86); c.lineTo(x + s * 0.02, b); c.lineTo(x - s * 0.22, b); c.lineTo(x, b * 0.86); c.fill(); } }, { px: 26, depth: 0.05 }); belt.rotation.x = -Math.PI / 2; belt.position.set(0, 0.01, 2.6 + 0.6); const m = (belt.material as THREE.Material[])[4] as THREE.MeshStandardMaterial; m.map!.wrapS = THREE.RepeatWrapping; belt.userData.map = m.map; w.set.add(belt); }
  return { reg, dot, band, crank, sky: [new THREE.Color(dark ? '#5d4c36' : '#dcc79b'), new THREE.Color('#7ccdf0')], sun, rope: line, patches, ring, beam, crate, shade, bricks, pots, chair, belt };
}
