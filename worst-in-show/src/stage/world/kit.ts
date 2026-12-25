import * as THREE from 'three';
import { inkBox, type Doodle } from '../../shared/doodle';
import { wob } from '../../shared/doodle';
import { dice } from '../../shared/steady';
import { makeCutout, FRAMES, type Cutout } from './cutout';

/**
 * The cardboard cupboard. Everything on stage is built from these: poster paint on thick card with the
 * corrugated edge showing, plus scenery drawn with the same wobbly marker as the contestants.
 */

/** The house palette. Use these for scenery and keep pure bright colours for the players. */
export const TINT = {
  card: '#d9b27c', cardDark: '#b98d57', paper: '#fffaf0', cream: '#fff0d0', ink: '#1d1a26',
  grass: '#7cc26a', grassDark: '#58a552', grassPale: '#a5d98c', sky: '#bfe8f2', sea: '#5cb8d6', sand: '#f0d9a4', mud: '#a9744a',
  red: '#d8392f', gold: '#f5b52e', navy: '#24305e', rose: '#f3a5b5', plum: '#6a3b73', mint: '#a9dfc4', stone: '#cfc6b8',
};

let grainTex: THREE.Texture | null = null;
/** faint fibres and brush streaks, multiplied over every painted surface */
function grain(): THREE.Texture {
  if (grainTex) return grainTex;
  const c = document.createElement('canvas'); c.width = c.height = 512; const g = c.getContext('2d')!;
  g.fillStyle = '#fbfaf8'; g.fillRect(0, 0, 512, 512);
  // painted once for the whole evening, so whoever comes later must not throw the dice for it at another moment
  dice.aside(() => { for (let i = 0; i < 2600; i++) { const v = Math.random(); g.strokeStyle = v < 0.5 ? `rgba(120,95,60,${0.03 + Math.random() * 0.05})` : `rgba(255,255,255,${0.12 + Math.random() * 0.2})`; g.lineWidth = 0.6 + Math.random() * 1.6; const x = Math.random() * 512, y = Math.random() * 512, a = Math.random() * 0.5 - 0.25, l = 10 + Math.random() * 60; for (const ox of [0, -512, 512]) { g.beginPath(); g.moveTo(x + ox, y); g.lineTo(x + ox + Math.cos(a) * l, y + Math.sin(a) * l); g.stroke(); } } });
  grainTex = new THREE.CanvasTexture(c); grainTex.wrapS = grainTex.wrapT = THREE.RepeatWrapping; grainTex.colorSpace = THREE.SRGBColorSpace; grainTex.repeat.set(0.16, 0.16); grainTex.anisotropy = 4;
  return grainTex;
}
const mats = new Map<string, THREE.MeshStandardMaterial>();
/** Poster paint in any colour. Shared, never disposed. */
export function paint(hex: string, rough = 0.95): THREE.MeshStandardMaterial {
  const k = hex + rough; let m = mats.get(k);
  if (!m) { m = new THREE.MeshStandardMaterial({ color: hex, roughness: rough, metalness: 0, map: grain() }); m.userData.keep = true; mats.set(k, m); }
  return m;
}
let edge: THREE.MeshStandardMaterial | null = null;
/** the wavy inside of cardboard, for cut edges */
export function corrugated(): THREE.MeshStandardMaterial {
  if (edge) return edge;
  const c = document.createElement('canvas'); c.width = 128; c.height = 32; const g = c.getContext('2d')!;
  g.fillStyle = '#c89a62'; g.fillRect(0, 0, 128, 32); g.fillStyle = '#e4bd88'; g.fillRect(0, 0, 128, 5); g.fillRect(0, 27, 128, 5);
  g.strokeStyle = '#8f6233'; g.lineWidth = 4; g.beginPath(); for (let x = 0; x <= 128; x += 2) g.lineTo(x, 16 + Math.sin((x / 128) * Math.PI * 8) * 9); g.stroke();
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace;
  edge = new THREE.MeshStandardMaterial({ map: t, roughness: 1 }); edge.userData.keep = true; return edge;
}

const shadow = <T extends THREE.Mesh>(m: T, cast = true): T => { m.castShadow = cast; m.receiveShadow = true; return m; };

/** A block of thick card: painted faces, corrugated sides. Origin at the centre of its base. */
export function slab(w: number, h: number, d: number, hex: string, o: { raw?: boolean } = {}): THREE.Mesh {
  const g = new THREE.BoxGeometry(w, h, d); g.translate(0, h / 2, 0);
  const uv = g.attributes.uv as THREE.BufferAttribute;
  const face = (f: number, a: number, b: number) => { for (let i = f * 4; i < f * 4 + 4; i++) uv.setXY(i, uv.getX(i) * a, uv.getY(i) * b); };
  const e = Math.max(0.12, Math.min(w, h, d));
  const edgeFace = (f: number, a: number, b: number) => (a > b ? face(f, a / (e * 1.6), 1) : face(f, 1, b / (e * 1.6)));
  face(2, w, d); face(3, w, d); face(4, w, h); face(5, w, h); face(0, d, h); face(1, d, h);
  const p = paint(hex), c = corrugated();
  // the thinnest pair of faces is the cut edge
  const flat = h <= Math.min(w, d);
  if (!o.raw && flat) { edgeFace(0, d, 0.1); edgeFace(1, d, 0.1); edgeFace(4, w, 0.1); edgeFace(5, w, 0.1); }
  else if (!o.raw) { edgeFace(0, 0.1, h); edgeFace(1, 0.1, h); }
  return shadow(new THREE.Mesh(g, o.raw ? p : flat ? [c, c, p, p, c, c] : [c, c, p, p, p, p]));
}

/** Any flat shape cut from card and standing up. Points are x,y pairs. */
export function cutShape(pts: number[], depth: number, hex: string): THREE.Mesh {
  const s = new THREE.Shape(); s.moveTo(pts[0]!, pts[1]!); for (let i = 2; i < pts.length; i += 2) s.lineTo(pts[i]!, pts[i + 1]!); s.closePath();
  const g = new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: false, curveSegments: 6 });
  return shadow(new THREE.Mesh(g, [paint(hex), corrugated()]));
}
/** A disc of card lying flat, top at y = 0. */
export function disc(r: number, depth: number, hex: string, sides = 64): THREE.Mesh { const g = new THREE.CylinderGeometry(r, r, depth, sides); g.translate(0, -depth / 2, 0); const uv = g.attributes.uv as THREE.BufferAttribute; for (let i = 0; i < (sides + 1) * 2; i++) uv.setX(i, uv.getX(i) * r * 5); return shadow(new THREE.Mesh(g, [corrugated(), paintFlat(hex, r), paintFlat(hex, r)])); }
function paintFlat(hex: string, r: number) { const m = paint(hex).clone(); m.map = grain().clone(); m.map.repeat.set(r * 0.33, r * 0.33); return m; }

/** A rolling paper hill, cut wavy along the top. Stack several, paler with distance. */
export function hill(width: number, height: number, hex: string, seed = 1, bumps = 3): THREE.Mesh {
  const pts: number[] = [-width / 2, -4]; const n = 64;
  for (let i = 0; i <= n; i++) { const t = i / n; pts.push((t - 0.5) * width, height * (0.55 + 0.3 * Math.sin(t * Math.PI * bumps + seed * 2.1) + 0.15 * Math.sin(t * Math.PI * bumps * 2.3 + seed * 5.7)) + wob(i, seed) * 0.03); }
  pts.push(width / 2, -4); return cutShape(pts, 0.25, hex);
}
/** The floor. Everything stands on this. */
export function ground(w: number, d: number, hex: string): THREE.Mesh { const m = slab(w, 0.6, d, hex); m.position.y = -0.6; const g = new THREE.Group(); g.add(m); m.castShadow = false; return m; }

/** Text or anything else painted on a canvas, on a flat card. */
export function poster(w: number, h: number, draw: (g: CanvasRenderingContext2D, W: number, H: number) => void, o: { px?: number; depth?: number; both?: boolean } = {}): THREE.Mesh {
  const px = o.px ?? 110, c = document.createElement('canvas'); c.width = Math.round(w * px); c.height = Math.round(h * px);
  draw(c.getContext('2d')!, c.width, c.height);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  const f = new THREE.MeshStandardMaterial({ map: t, roughness: 0.95 }), g = new THREE.BoxGeometry(w, h, o.depth ?? 0.12); g.translate(0, h / 2, 0);
  const e = corrugated(); return shadow(new THREE.Mesh(g, [e, e, e, e, f, o.both ? f : paint(TINT.card)]));
}
export const FONT = { show: 'Abril, Georgia, serif', hand: 'Shantell, "Comic Sans MS", sans-serif' };
/** Fit text on a canvas and centre it. */
export function letter(g: CanvasRenderingContext2D, text: string, x: number, y: number, maxW: number, size: number, o: { font?: string; colour?: string; weight?: number } = {}) { let s = size; const set = () => { g.font = `${o.weight ?? 800} ${s}px ${o.font ?? FONT.hand}`; }; set(); while (g.measureText(text).width > maxW && s > 8) { s *= 0.94; set(); } g.fillStyle = o.colour ?? TINT.ink; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, x, y); return s; }
/** A painted wooden-ish sign. */
export function sign(text: string, w: number, h: number, o: { bg?: string; colour?: string; font?: string; sub?: string } = {}): THREE.Mesh { return poster(w, h, (g, W, H) => { g.fillStyle = o.bg ?? TINT.paper; g.fillRect(0, 0, W, H); g.strokeStyle = o.colour ?? TINT.ink; g.lineWidth = H * 0.035; g.strokeRect(H * 0.05, H * 0.05, W - H * 0.1, H - H * 0.1); letter(g, text, W / 2, H * (o.sub ? 0.42 : 0.53), W * 0.88, H * (o.sub ? 0.5 : 0.62), { font: o.font, colour: o.colour }); if (o.sub) letter(g, o.sub, W / 2, H * 0.78, W * 0.84, H * 0.2, { colour: o.colour }); }); }

/** A row of white pickets from x0 to x1. */
export function fence(x0: number, x1: number, h = 0.9, hex = TINT.paper): THREE.Group {
  const g = new THREE.Group(), n = Math.max(2, Math.round((x1 - x0) / 0.62)), w = 0.3;
  const s = new THREE.Shape(); s.moveTo(-w / 2, 0); s.lineTo(w / 2, 0); s.lineTo(w / 2, h * 0.8); s.lineTo(0, h); s.lineTo(-w / 2, h * 0.8); s.closePath();
  const geo = new THREE.ExtrudeGeometry(s, { depth: 0.08, bevelEnabled: false }), m = new THREE.InstancedMesh(geo, paint(hex), n), o = new THREE.Object3D();
  for (let i = 0; i < n; i++) { o.position.set(x0 + ((x1 - x0) * (i + 0.5)) / n, 0, 0); o.rotation.z = wob(i, 2.2) * 0.035; o.updateMatrix(); m.setMatrixAt(i, o.matrix); }
  m.castShadow = m.receiveShadow = true; m.frustumCulled = false; g.add(m);
  for (const y of [0.24, 0.56]) { const r = slab(x1 - x0, 0.09, 0.05, hex, { raw: true }); r.position.set((x0 + x1) / 2, h * y, -0.05); g.add(r); }
  return g;
}
/** Party flags on a sagging string between two points. */
export function bunting(a: [number, number, number], b: [number, number, number], n = 12, cols: string[] = ['#e5342b', '#ffc61a', '#2563d9', '#fffaf0', '#23994a']): THREE.Group {
  const g = new THREE.Group(), sag = Math.hypot(b[0] - a[0], b[2] - a[2]) * 0.09, P = (t: number) => new THREE.Vector3(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t - Math.sin(t * Math.PI) * sag, a[2] + (b[2] - a[2]) * t);
  const cv = new THREE.CatmullRomCurve3(Array.from({ length: 9 }, (_, i) => P(i / 8))); const rope = new THREE.Mesh(new THREE.TubeGeometry(cv, 24, 0.022, 5), paint(TINT.ink)); g.add(rope);
  const s = new THREE.Shape(); s.moveTo(-0.24, 0); s.lineTo(0.24, 0); s.lineTo(0, -0.56); s.closePath(); const geo = new THREE.ShapeGeometry(s);
  const m = new THREE.InstancedMesh(geo, flagMat(), n), o = new THREE.Object3D(), c = new THREE.Color();
  for (let i = 0; i < n; i++) { const t = (i + 0.5) / n, p = P(t), q = P(Math.min(1, t + 0.02)); o.position.copy(p); o.rotation.set(0, -Math.atan2(q.z - p.z, q.x - p.x), Math.atan2(q.y - p.y, Math.hypot(q.x - p.x, q.z - p.z))); o.updateMatrix(); m.setMatrixAt(i, o.matrix); m.setColorAt(i, c.set(cols[i % cols.length]!)); }
  m.castShadow = true; g.add(m); return g;
}
let flags: THREE.MeshStandardMaterial | null = null;
function flagMat() { if (!flags) { flags = new THREE.MeshStandardMaterial({ color: '#fff', roughness: 0.95, side: THREE.DoubleSide }); flags.userData.keep = true; } return flags; }

/** A winner's rosette: two frilled rings, a face with a number or word, and two tails. Faces +z. */
export function rosette(hex: string, text: string, r = 1): THREE.Group {
  const g = new THREE.Group();
  const frill = (R: number, n: number, col: string, z: number) => { const p: number[] = []; for (let i = 0; i < n * 2; i++) { const a = (i / (n * 2)) * Math.PI * 2, q = i % 2 ? R : R * 0.88; p.push(Math.cos(a) * q, Math.sin(a) * q); } const m = cutShape(p, 0.06 * r, col); m.position.z = z; g.add(m); };
  for (const s of [-1, 1]) { const t = cutShape([-0.22 * r, 0, 0.22 * r, 0, 0.3 * r, -1.9 * r, 0, -1.6 * r, -0.3 * r, -1.9 * r], 0.05 * r, hex); t.rotation.z = s * 0.24; t.position.set(s * 0.2 * r, -0.3 * r, -0.08 * r); g.add(t); }
  frill(r, 22, hex, 0); frill(r * 0.78, 20, TINT.paper, 0.07 * r); 
  const f = poster(r * 1.16, r * 1.16, (c, W, H) => { c.fillStyle = hex; c.fillRect(0, 0, W, H); letter(c, text, W / 2, H * 0.54, W * 0.8, H * 0.66, { colour: '#fff', font: FONT.show, weight: 400 }); }, { depth: 0.05 });
  const face = new THREE.Mesh(new THREE.CircleGeometry(r * 0.56, 36), (f.material as THREE.Material[])[4]!); f.geometry.dispose(); face.position.z = 0.15 * r; face.receiveShadow = true; g.add(face);
  return g;
}
/** A soft tube between points: ropes, strings, noodles. */
export function rope(pts: [number, number, number][], r = 0.04, hex = TINT.ink): THREE.Mesh { return shadow(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map(p => new THREE.Vector3(...p))), pts.length * 8, r, 6), paint(hex))); }

/** A drawing standing in the scenery: three shimmering tracings on a card, with proper shadows. */
export class Prop {
  readonly mesh: THREE.Mesh; private cut: Cutout; private t = Math.random() * 3; private depth: THREE.MeshDepthMaterial; readonly w: number;
  /** sways like a paper tree, in radians */ sway = 0;
  constructor(d: Doodle, readonly h: number, res = 256, private still = false) {
    // scenery has no face unless one was asked for
    const src = d.e.length || !inkBox(d) ? d : { s: d.s, e: [[-999, -999, 0]] as [number, number, number][] };
    this.cut = makeCutout(src.e[0]?.[0] === -999 ? { s: d.s, e: [centreDot(d)] } : d, res);
    this.w = h * this.cut.aspect;
    const g = new THREE.PlaneGeometry(this.w, h); g.translate(0, h / 2, 0);
    this.depth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map: this.cut.texture, alphaTest: 0.42 });
    this.mesh = shadow(new THREE.Mesh(g, new THREE.MeshStandardMaterial({ map: this.cut.texture, alphaTest: 0.42, roughness: 0.95, side: THREE.DoubleSide }))); this.mesh.customDepthMaterial = this.depth;
  }
  update(dt: number) { this.t += dt; if (!this.still) this.cut.texture.offset.x = (Math.floor(this.t * 6) % FRAMES) / FRAMES; if (this.sway) this.mesh.rotation.z = Math.sin(this.t * 1.4) * this.sway; }
  dispose() { this.cut.texture.dispose(); this.depth.dispose(); (this.mesh.material as THREE.Material).dispose(); this.mesh.geometry.dispose(); }
}
/** cut-outs always reserve room for eyes, so hide a tiny one in the middle of the ink */
function centreDot(d: Doodle): [number, number, number] { const b = inkBox(d)!; return [b.x + b.w / 2, b.y + b.h / 2, 1]; }
