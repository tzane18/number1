import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { FONT, letter, paint, TINT } from '../world/kit';

/** The parcels themselves, the names over people's heads and the socks. Everything shares its shapes, because on a full stage there are thirty of each. */
export type Look = 'plain' | 'wings' | 'mouth';
export const GOLD = '#ffc61a', KRAFT = '#cf9c62', RED = new THREE.Color('#e5342b');

const keep = <T extends { userData: Record<string, unknown> }>(o: T): T => { o.userData.keep = true; return o; };
let shapes: { body: THREE.BufferGeometry; ribbon: THREE.BufferGeometry; label: THREE.BufferGeometry; wing: THREE.BufferGeometry; whites: THREE.BufferGeometry; pupils: THREE.BufferGeometry; gum: THREE.BufferGeometry; sock: THREE.BufferGeometry; rays: THREE.BufferGeometry } | null = null;
function forms() {
  if (shapes) return shapes;
  const at = (g: THREE.BufferGeometry, x: number, y: number, z: number, rz = 0, sx = 1, sy = 1) => { g.scale(sx, sy, 1); g.rotateZ(rz); g.translate(x, y, z); return g; };
  const bow = [-1, 1].map(s => at(new THREE.TorusGeometry(0.17, 0.065, 8, 16), s * 0.21, 0.58, 0, s * 0.4, 1.35, 0.9)), ball = (s: number, r: number, z: number, x = 0) => at(new THREE.SphereGeometry(r, 12, 10), s * 0.25 + x, 0.66, z);
  const w = new THREE.Shape(); w.moveTo(0, -0.12); w.bezierCurveTo(0.25, 0.5, 0.75, 0.8, 1.15, 0.72); w.bezierCurveTo(1.05, 0.55, 1.1, 0.5, 0.98, 0.42); w.bezierCurveTo(0.95, 0.28, 0.9, 0.25, 0.78, 0.18); w.bezierCurveTo(0.7, 0.02, 0.6, 0, 0.45, -0.05); w.bezierCurveTo(0.3, -0.18, 0.1, -0.2, 0, -0.12);
  const ray = new THREE.Shape(); for (let i = 0; i < 28; i++) { const a = (i / 28) * Math.PI * 2, r = i % 2 ? 0.7 : 1; ray.lineTo(Math.cos(a) * r, Math.sin(a) * r); }
  shapes = {
    body: keep(new THREE.BoxGeometry(1.24, 0.92, 0.9)), ribbon: keep(mergeGeometries([new THREE.BoxGeometry(0.2, 0.96, 0.94), new THREE.BoxGeometry(1.28, 0.96, 0.2), ...bow])),
    label: keep(new THREE.PlaneGeometry(0.96, 0.6)), wing: keep(new THREE.ShapeGeometry(w)), whites: keep(mergeGeometries([ball(-1, 0.2, 0.3), ball(1, 0.24, 0.3)])), pupils: keep(mergeGeometries([ball(-1, 0.1, 0.46, 0.04), ball(1, 0.11, 0.49, -0.04)])),
    gum: keep(new THREE.BoxGeometry(1.12, 0.5, 0.8)), sock: keep(new THREE.PlaneGeometry(1.1, 1.1)), rays: keep(new THREE.ShapeGeometry(ray)),
  }; return shapes;
}
const flat = new Map<string, THREE.MeshBasicMaterial>();
const plain = (c: string) => { let m = flat.get(c); if (!m) flat.set(c, m = keep(new THREE.MeshBasicMaterial({ color: c, side: THREE.DoubleSide }))); return m; };

/** Writing on the front of a parcel. */
export class Label {
  readonly mesh: THREE.Mesh; private c = document.createElement('canvas'); private t: THREE.CanvasTexture; private was = '';
  constructor() {
    this.c.width = 320; this.c.height = 200; this.t = new THREE.CanvasTexture(this.c); this.t.colorSpace = THREE.SRGBColorSpace; this.t.anisotropy = 4;
    this.mesh = new THREE.Mesh(forms().label, new THREE.MeshBasicMaterial({ map: this.t }));
  }
  write(a: string, b = '') {
    if (a + '|' + b === this.was) return; this.was = a + '|' + b; const g = this.c.getContext('2d')!;
    g.fillStyle = '#fffdf6'; g.fillRect(0, 0, 320, 200); g.strokeStyle = TINT.ink; g.lineWidth = 10; g.strokeRect(5, 5, 310, 190);
    letter(g, a, 160, b ? 76 : 106, 284, b ? 92 : 124); if (b) letter(g, b, 160, 154, 280, 52, { colour: '#8d1f3c' }); this.t.needsUpdate = true;
  }
}
/** One parcel. `move` works whatever it has got: wings that flap, or a lid that opens and sings. */
export class Wrapped {
  readonly o = new THREE.Group(); readonly skin: THREE.MeshStandardMaterial; readonly label = new Label();
  private lid: THREE.Group | null = null; private wings: THREE.Group[] = []; private spread = 1;
  constructor(gold: boolean, colour: number, look: Look) {
    const f = forms(); this.skin = new THREE.MeshStandardMaterial({ color: gold ? GOLD : KRAFT, roughness: gold ? 0.45 : 0.95 });
    const body = new THREE.Mesh(f.body, this.skin), ribbon = new THREE.Mesh(f.ribbon, paint(gold ? '#d31b8f' : ['#e5342b', '#2563d9', '#23994a'][colour % 3]!)); body.castShadow = true; this.o.add(body, ribbon, this.label.mesh);
    this.label.mesh.position.set(0, -0.02, 0.48);
    if (look === 'wings') for (const s of [-1, 1]) { const m = new THREE.Group(), ink = new THREE.Mesh(f.wing, plain(TINT.ink)); ink.scale.set(1.09, 1.14, 1); ink.position.set(-0.03, -0.035, -0.02); m.add(new THREE.Mesh(f.wing, plain('#fffdf6')), ink); m.position.set(s * 0.58, 0.1, 0.1); m.userData.s = s; this.wings.push(m); this.o.add(m); }
    if (look === 'mouth') { // a lid that opens like a mouth, with eyes on it
      const l = this.lid = new THREE.Group(), top = new THREE.Mesh(f.body, this.skin), gum = new THREE.Mesh(f.gum, plain('#7a1230')); body.scale.y = 0.8; body.position.y = -0.09; ribbon.visible = false; gum.position.y = 0.12;
      top.scale.set(1.08, 0.24, 1.08); top.position.set(0, 0.11, 0.45); const eyes = new THREE.Mesh(f.whites, plain('#ffffff')), pup = new THREE.Mesh(f.pupils, plain(TINT.ink)); eyes.position.set(0, -0.3, 0.3); pup.position.copy(eyes.position); l.add(top, eyes, pup); l.position.set(0, 0.28, -0.45); this.o.add(l, gum);
    }
  }
  /** `open` is the mouth. Wings are only spread in the air, or they hide the relatives */
  move(t: number, open: number, air = false) { this.spread += ((air ? 0.95 : 0.5) - this.spread) * 0.2; if (this.lid) this.lid.rotation.x = -open * 0.62; for (const [i, m] of this.wings.entries()) { m.scale.set((m.userData.s as number) * this.spread, this.spread, 1); m.rotation.set(0, 0, (i ? 1 : -1) * (air ? 0.15 + Math.sin(t * 26) * 0.5 : Math.sin(t * 7) * 0.12)); } }
}

/** A name that floats over somebody all the time, with their coins when there is room for it. The richest is on gold, and whoever has a parcel in a crowd is on red. */
export class Name {
  readonly s: THREE.Sprite; private c = document.createElement('canvas'); private t: THREE.CanvasTexture; private was = '?'; private pop = 0; private grow = 1;
  /** `room` is how wide a label may be, in units of the world */
  constructor(private name: string, private colour: string, private big: number, private rich: boolean, private room: number) {
    this.c.width = 420; this.c.height = 150; this.t = new THREE.CanvasTexture(this.c); this.t.colorSpace = THREE.SRGBColorSpace; this.t.generateMipmaps = false; this.t.minFilter = THREE.LinearFilter;
    this.s = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.t, transparent: true, depthTest: false })); this.s.renderOrder = 40; this.s.center.set(0.5, 0.12);
  }
  write(coins: number, first: boolean, hot = false) {
    const k = (this.rich ? coins : '') + (first ? '!' : '') + (hot ? '*' : ''); if (k === this.was) return; if (this.was !== '?') this.pop = 1; this.was = k; const g = this.c.getContext('2d')!, two = this.rich;
    g.clearRect(0, 0, 420, 150); g.font = `800 62px ${FONT.hand}`; const money = coins.toLocaleString('en'), a = g.measureText(this.name).width, b = two ? g.measureText(money).width + 62 : 0, w = Math.min(410, a + b + 40, (this.room / this.big) * 150), sq = Math.min(1, (w - 34) / (a + b)), x = 210 - w / 2;
    g.fillStyle = hot ? '#e5342b' : first ? '#ffd23e' : '#fffdf6'; g.strokeStyle = hot ? '#fffdf6' : this.colour; g.lineWidth = 10; g.beginPath(); g.roundRect(x + 5, 44, w - 10, 88, 26); g.fill(); g.stroke();
    if (first) { g.fillStyle = '#f5b52e'; g.strokeStyle = TINT.ink; g.lineWidth = 5; g.beginPath(); for (const [i, j] of [[-40, 44], [-46, 6], [-20, 24], [0, 0], [20, 24], [46, 6], [40, 44]] as const) g.lineTo(210 + i, j + 3); g.closePath(); g.fill(); g.stroke(); }
    g.save(); g.translate(210 - ((a + b) * sq) / 2, 91); g.scale(sq, 1); g.fillStyle = hot ? '#ffffff' : TINT.ink; g.textBaseline = 'middle'; g.textAlign = 'left'; g.fillText(this.name, 0, 0);
    if (two) { g.fillStyle = '#e09a10'; g.beginPath(); g.arc(a + 36, -2, 20, 0, 7); g.fill(); g.fillStyle = '#ffe28a'; g.beginPath(); g.arc(a + 36, -2, 12, 0, 7); g.fill(); g.fillStyle = hot ? '#ffffff' : TINT.ink; g.fillText(money, a + 62, 0); }
    g.restore(); this.t.needsUpdate = true; this.s.renderOrder = hot ? 44 : 40;
  }
  place(x: number, y: number, z: number, dt: number, grow = 1) { this.pop = Math.max(0, this.pop - dt * 4); this.grow += (grow - this.grow) * Math.min(1, dt * 10); const h = this.big * this.grow * (1 + Math.sin(this.pop * Math.PI) * 0.18); this.s.position.set(x, y, z); this.s.scale.set(h * 2.8, h, 1); }
}

let knit: THREE.MeshBasicMaterial | null = null;
/** One striped sock, for wearing on the head. */
export function sock(): THREE.Mesh {
  if (!knit) {
    const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d')!; g.lineJoin = 'round';
    const path = () => { g.beginPath(); g.moveTo(92, 24); g.lineTo(176, 30); g.bezierCurveTo(170, 90, 172, 130, 182, 160); g.bezierCurveTo(196, 200, 160, 232, 120, 226); g.lineTo(44, 214); g.bezierCurveTo(14, 200, 20, 156, 54, 156); g.bezierCurveTo(90, 156, 96, 130, 92, 24); g.closePath(); };
    path(); g.strokeStyle = '#fff6e4'; g.lineWidth = 34; g.stroke(); g.fillStyle = '#2fa36b'; g.fill(); g.save(); path(); g.clip(); g.fillStyle = '#ffd34d'; for (const y of [52, 96, 140]) g.fillRect(0, y, 256, 20); g.fillStyle = '#e5342b'; g.beginPath(); g.arc(36, 190, 40, 0, 7); g.arc(182, 208, 34, 0, 7); g.fill(); g.restore(); path(); g.strokeStyle = TINT.ink; g.lineWidth = 9; g.stroke();
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; knit = keep(new THREE.MeshBasicMaterial({ map: t, alphaTest: 0.4, side: THREE.DoubleSide }));
  }
  const m = new THREE.Mesh(forms().sock, knit); m.visible = false; return m;
}
/** Sunrays in somebody's colour, standing behind them while they are holding something that ticks. */
export function rays(colour: string): THREE.Mesh { const m = new THREE.Mesh(forms().rays, plain(colour)); m.visible = false; return m; }

/** Many boards of one colour as one object: a floor made of planks should cost three pictures, not twenty six. */
export function planks(list: THREE.Mesh[]): THREE.Mesh[] {
  const by = new Map<THREE.Material, THREE.BufferGeometry[]>(); for (const m of list) { m.updateMatrix(); const g = m.geometry.clone().applyMatrix4(m.matrix); m.geometry.dispose(); const k = m.material as THREE.Material; by.set(k, [...(by.get(k) ?? []), g]); }
  return [...by].map(([k, gs]) => { const m = new THREE.Mesh(mergeGeometries(gs), k); m.receiveShadow = true; for (const g of gs) g.dispose(); return m; });
}
