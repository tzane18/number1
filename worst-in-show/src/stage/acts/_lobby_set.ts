import * as THREE from 'three';
import { inkBox, type Doodle } from '../../shared/doodle';
import { clamp, damp, lerp, smooth } from '../../shared/rng';
import { NEAR as PHONE } from '../../shared/near';
import type { Game } from '../game';
import { FRAMES, makeCutout } from '../world/cutout';
import { bunting, FONT, hill, letter, paint, slab, TINT } from '../world/kit';
import { green, marquee } from '../world/sets';
import { COW } from './_lobby_art';

// ------------------------------------------------------------------ where things are
/** the camera at rest. The panel with the code covers the left third of what it sees. On one phone there is no panel, so the tent stands in the middle of a squarer picture */
const CAM = PHONE ? { x: 2.3, y: 5.8, z: 23, lx: 1.6, ly: 3.3 } : { x: -2, y: 6.4, z: 25, lx: -2.7, ly: 3.7 }, HALF = Math.tan((31 * Math.PI) / 360) * (PHONE ? 4 / 3 : 16 / 9);
/** What can be seen at this depth, right of the panel: [left, right]. */
export function span(z: number): [number, number] { const d = CAM.z - z, c = CAM.x + ((CAM.lx - CAM.x) * d) / CAM.z; return [c - d * HALF * (PHONE ? 1 : 0.33), c + d * HALF]; }
/** Something at depth `z` as it would look standing at depth `to`: where it is, and nothing about how big. */
export const onto = (x: number, y: number, z: number, to: number) => { const k = (CAM.z - to) / (CAM.z - z); return { x: CAM.x + (x - CAM.x) * k, y: CAM.y + (y - CAM.y) * k, k }; };
export const RISE = 1.3;
export const laneY = (l: number) => l * RISE;
export const laneZ = (l: number) => 3.7 - l * 1.9;
/** the big tent */
export const TENT = { x: 1.6, y: 1.5, z: -7, w: 11.5, h: 7.4 };
export const roofY = (x: number) => TENT.y + TENT.h - (Math.abs(x - TENT.x) / (TENT.w * 0.56)) * TENT.h * 0.48;
const WIRE = { a: [TENT.x, TENT.y + TENT.h + 1.05, TENT.z + 0.2] as [number, number, number], b: [13.2, 6.6, -3.4] as [number, number, number] };
/** A place on the string of flags, 0 at the top of the tent. */
export function wire(t: number) { const { a, b } = WIRE; return { x: lerp(a[0], b[0], t), y: lerp(a[1], b[1], t) - Math.sin(t * Math.PI) * Math.hypot(b[0] - a[0], b[2] - a[2]) * 0.09, z: lerp(a[2], b[2], t) }; }

// ------------------------------------------------------------------ paper things that come and go
/** One paper cut-out. Give it back with `free` and the next one who needs the same drawing gets it. */
export class Cut {
  /** 1 faces the way it was drawn, -1 the other way */ dir = 1;
  constructor(readonly m: THREE.Mesh, readonly w: number, readonly h: number, private home: THREE.Mesh[]) {}
  at(x: number, y: number, z: number, rot = 0, sx = 1, sy = 1) { this.m.position.set(x, y, z); this.m.rotation.z = rot; this.m.scale.set(this.w * sx * this.dir, this.h * sy, 1); return this; }
  free() { if (!this.m.visible) return; this.m.visible = false; this.home.push(this.m); }
}
interface Kind { tex: THREE.Texture; mat: THREE.MeshStandardMaterial; depth: THREE.MeshDepthMaterial; aspect: number; idle: THREE.Mesh[] }
export class Cuts {
  private kinds = new Map<Doodle, Kind>(); private geo = new THREE.PlaneGeometry(1, 1); private t = 0;
  constructor(private g: Game) { this.geo.translate(0, 0.5, 0); }
  private kind(d: Doodle, res: number): Kind {
    let k = this.kinds.get(d);
    if (!k) { const b = inkBox(d)!, c = makeCutout({ s: d.s, e: [[b.x + b.w / 2, b.y + b.h / 2, 1]] }, res); k = { tex: c.texture, aspect: c.aspect, idle: [], mat: new THREE.MeshStandardMaterial({ map: c.texture, alphaTest: 0.42, roughness: 0.95, side: THREE.DoubleSide }), depth: new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map: c.texture, alphaTest: 0.42 }) }; this.kinds.set(d, k); }
    return k;
  }
  /** Cut one out before it is needed, so nothing stutters when it is. */
  warm(d: Doodle, res = 256) { this.kind(d, res); }
  get(d: Doodle, h: number, dir = 1, res = 256): Cut {
    const k = this.kind(d, res); let m = k.idle.pop();
    if (!m) { m = new THREE.Mesh(this.geo, k.mat); m.customDepthMaterial = k.depth; m.castShadow = m.receiveShadow = true; m.frustumCulled = false; this.g.world.set.add(m); }
    m.visible = true; const c = new Cut(m, h * k.aspect, h, k.idle); c.dir = dir; return c.at(0, -50, 0);
  }
  tick(dt: number) { this.t += dt; const o = (Math.floor(this.t * 6) % FRAMES) / FRAMES; for (const k of this.kinds.values()) k.tex.offset.x = o; }
}

/** A word on a round corner card that always faces us, repainted only when it changes. */
export class Badge {
  readonly s: THREE.Sprite; private c = document.createElement('canvas'); private t: THREE.CanvasTexture; private said = '';
  constructor(g: Game, private W = 320, private H = 110, private o: { bg?: string; ink?: string; round?: boolean } = {}) {
    this.c.width = W; this.c.height = H; this.t = new THREE.CanvasTexture(this.c); this.t.colorSpace = THREE.SRGBColorSpace; this.t.generateMipmaps = false; this.t.minFilter = THREE.LinearFilter;
    this.s = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.t, depthTest: false, transparent: true })); this.s.renderOrder = 60; this.s.visible = false; g.world.set.add(this.s);
  }
  say(text: string) { if (text === this.said) return; this.said = text; const q = this.c.getContext('2d')!, { W, H, o } = this; q.clearRect(0, 0, W, H); q.fillStyle = o.bg ?? '#ffc61a'; q.strokeStyle = TINT.ink; q.lineWidth = H * 0.06; q.beginPath(); if (o.round) q.arc(W / 2, H / 2, H * 0.46, 0, 7); else q.roundRect(5, 5, W - 10, H - 10, H * 0.35); q.fill(); q.stroke(); letter(q, text, W / 2, H * 0.54, W * (o.round ? 0.7 : 0.86), H * 0.62, { colour: o.ink ?? TINT.ink }); this.t.needsUpdate = true; }
  at(x: number, y: number, z: number, h: number) { this.s.visible = true; this.s.position.set(x, y, z); this.s.scale.set((h * this.W) / this.H, h, 1); }
}

// ------------------------------------------------------------------ the evening goes by
/** sky, sun colour, sun strength, strength of everything else */
const HOURS: [number, string, string, number, number][] = [[0, '#bfe8f2', '#fff4dc', 2.5, 1.75], [70, '#c9ecec', '#fff0cc', 2.6, 1.75], [140, '#ffe3b4', '#ffe2ae', 2.6, 1.65], [215, '#ffc79a', '#ffd19a', 2.45, 1.55], [290, '#f3a9a8', '#ffc29c', 2.2, 1.5], [370, '#a99ad6', '#e9c8ff', 1.95, 1.45], [450, '#6f78c0', '#cfd8ff', 1.95, 1.4]];

export interface Green {
  cuts: Cuts; /** 0 to 1 while a shower passes over */ gloom: number;
  /** the big tent gets hit by something. Positive is a bounce, negative a squash */ bump(v: number): void;
  /** how many rows of bales are needed */ rows(n: number): void;
  /** the records of the evening */ score(ball: string, tower: string, who: string): void;
  /** the cow turns over */ stir(): void;
  /** the sun, the cow, the tent and the bales */ tick(dt: number, t: number): void;
  cow: { c: Cut; /** somebody else is moving it */ away: boolean };
}

export function buildGreen(g: Game): Green {
  const w = g.world, cuts = new Cuts(g);
  w.light('day'); green(w, { width: 24, tents: false, flags: false, back: -10 });
  const mound = new THREE.Mesh(new THREE.SphereGeometry(1, 40, 14, 0, Math.PI * 2, 0, Math.PI / 2), paint(TINT.grassDark)); mound.scale.set(12, 1.75, 4.4); mound.receiveShadow = true; w.add(mound, TENT.x, -0.12, TENT.z - 0.8);
  const tent = marquee(TENT.w, TENT.h); w.add(tent, TENT.x, TENT.y, TENT.z);
  for (const [x, z] of [[WIRE.b[0], WIRE.b[2]], [-11, -8.6]] as const) w.add(slab(0.2, 7, 0.2, TINT.paper, { raw: true }), x, 0, z);
  w.add(bunting(WIRE.a, WIRE.b, 20)); w.add(bunting([WIRE.a[0], WIRE.a[1], TENT.z - 0.25], [-11, 6.8, -8.6], 20));
  const near = hill(60, 1.4, '#6cb85f', 4, 6); w.add(near, 0, -1.1, -9.4);

  // straw: one texture, one mesh per row
  const c = document.createElement('canvas'); c.width = 384; c.height = 192; const q = c.getContext('2d')!; q.fillStyle = '#e6c266'; q.fillRect(0, 0, 384, 192);
  for (let i = 0; i < 1500; i++) { const x = Math.random() * 384, y = Math.random() * 192, a = (Math.random() - 0.5) * 0.7, l = 12 + Math.random() * 34; q.strokeStyle = ['#c99a3c', '#f7e09a', '#d9ae4d', '#b5852f', '#fff0b8'][i % 5]!; q.lineWidth = 1 + Math.random() * 2.2; q.beginPath(); q.moveTo(x, y); q.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); q.stroke(); }
  for (const x of [104, 280]) { q.strokeStyle = '#8f4f2a'; q.lineWidth = 7; q.beginPath(); q.moveTo(x, 0); q.lineTo(x + 3, 192); q.stroke(); } q.strokeStyle = 'rgba(110,70,20,.55)'; q.lineWidth = 8; q.strokeRect(0, 0, 384, 192);
  const straw = new THREE.CanvasTexture(c); straw.colorSpace = THREE.SRGBColorSpace; straw.anisotropy = 4;
  const strawMat = new THREE.MeshStandardMaterial({ map: straw, roughness: 1 }), o = new THREE.Object3D(), col = new THREE.Color();
  const stands = [1, 2, 3].map(r => {
    const m = new THREE.InstancedMesh(new THREE.BoxGeometry(2.72, RISE - 0.04, 1.86), strawMat, 6 * r), [a, b] = span(laneZ(r)), mid = (a + b) / 2 - 0.1; let i = 0;
    for (let y = 0; y < r; y++) for (let x = 0; x < 6; x++) { o.position.set(mid + (x - 2.5) * 2.76 + ((r + y) % 2 ? 0.18 : -0.18), RISE * (y + 0.5), 0); o.rotation.y = (((x * 7 + y * 3 + r) % 5) - 2) * 0.012; o.updateMatrix(); m.setMatrixAt(i, o.matrix); m.setColorAt(i, col.setHSL(0.115, 0.35, 0.86 + ((x * 5 + y * 3 + r) % 4) * 0.045)); i++; }
    m.castShadow = m.receiveShadow = true; m.frustumCulled = false; w.add(m, 0, -5, laneZ(r)); return { m, y: -5, on: false, drop: r * RISE + 0.4 };
  });

  // the records, painted on a board
  const bc = document.createElement('canvas'); bc.width = 760; bc.height = 640; const bt = new THREE.CanvasTexture(bc); bt.colorSpace = THREE.SRGBColorSpace; bt.anisotropy = 4;
  const board = new THREE.Group(), face = new THREE.Mesh(new THREE.BoxGeometry(3.9, 3.28, 0.16), new THREE.MeshStandardMaterial({ map: bt, roughness: 0.95 })); face.position.y = 7.6; board.add(face);
  for (const s of [-1.5, 1.5]) { const p = slab(0.2, 8.2, 0.2, TINT.cardDark, { raw: true }); p.position.set(s, 0.6, -0.2); board.add(p); } w.add(board, 8.75, 0, -2.9); let tilt = 0, tiltV = 0;
  const score = (ball: string, tower: string, who: string) => {
    const x = bc.getContext('2d')!; x.fillStyle = '#2f5d46'; x.fillRect(0, 0, 760, 640); x.strokeStyle = '#d9b27c'; x.lineWidth = 26; x.strokeRect(13, 13, 734, 614);
    letter(x, 'Records', 380, 84, 640, 96, { font: FONT.show, colour: '#ffe9a8', weight: 400 }); x.fillStyle = '#ffe9a8'; x.fillRect(150, 142, 460, 6);
    letter(x, 'Ball in the air', 380, 196, 640, 66, { colour: '#cfe6d6' }); letter(x, ball, 380, 286, 660, 108, { colour: '#fff' }); letter(x, 'Tallest tower', 380, 384, 640, 66, { colour: '#cfe6d6' }); letter(x, tower, 380, who ? 468 : 490, 660, 108, { colour: '#fff' }); if (who) letter(x, who, 380, 560, 660, 62, { colour: '#ffc61a' });
    bt.needsUpdate = true; tiltV += 2.4;
  };
  score('not yet', 'not yet', '');

  // the cow, who lives on the roof
  const slope = Math.atan((TENT.h * 0.48) / (TENT.w * 0.56)), cx = TENT.x - 3.1, cow = { c: cuts.get(COW, 2.5, 1, 320), away: false }; let turn = -1, flip = 1, zed = 2;
  // the sun
  const hemi = w.scene.children.find(s => (s as THREE.HemisphereLight).isHemisphereLight) as THREE.HemisphereLight | undefined, A = new THREE.Color(), B = new THREE.Color(), GREY = new THREE.Color('#a9b8c4');
  let pop = 0, popV = 0;
  const self: Green = {
    cuts, gloom: 0, score, cow, bump(v) { popV += v * 9; }, rows(n) { stands.forEach((s, i) => (s.on = i + 1 < n)); },
    stir() { if (turn < 0 && !cow.away) { turn = 0; g.play('growl', { vol: 0.25, rate: 0.7 }); } },
    tick(dt, t) {
      cuts.tick(dt);
      popV += (-pop * 190 - popV * 8) * dt; pop = clamp(pop + popV * dt, -0.3, 0.3); tent.scale.set(1 - pop * 0.45, 1 + pop, 1);
      tiltV += (-tilt * 60 - tiltV * 3) * dt; tilt += tiltV * dt; board.rotation.z = tilt * 0.12;
      for (const s of stands) { s.y = damp(s.y, s.on ? 0 : -s.drop, 5, dt); s.m.position.y = s.y; s.m.visible = s.y > -s.drop + 0.05; }
      if (!cow.away) {
        let hop = 0, rot = slope, sx = flip; const br = Math.sin(t * 1.5) * 0.035;
        if (turn >= 0) { turn += dt; const k = clamp(turn / 0.9); hop = Math.sin(k * Math.PI) * 1.5; rot += Math.sin(k * Math.PI * 2) * 0.35; sx = lerp(flip, -flip, smooth(k)); if (k >= 1) { turn = -1; flip = -flip; self.bump(-0.3); g.play('thud', { vol: 0.35, rate: 0.7 }); w.bits.burst('puff', cx, roofY(cx) + 0.2, TENT.z + 0.9, 10); w.shake(0.1); } }
        cow.c.at(cx - Math.sin(slope) * hop * 0.4, roofY(cx) * (1 + 0) + pop * 5 - 0.32 + hop, TENT.z + 0.55, rot, sx * (1 - br * 0.5), 1 + br);
        zed -= dt; if (zed < 0) { zed = 2.4; w.bits.burst('zed', cx + 0.9 * flip, roofY(cx) + 1.9, TENT.z + 0.8, 1, { colours: ['#24305e'], speed: 0.3, up: 1.1, gravity: -0.2, drag: 0.4, life: 2.2, size: 0.55 }); }
      }
      let i = 0; while (i < HOURS.length - 2 && HOURS[i + 1]![0] < t) i++; const a = HOURS[i]!, b = HOURS[i + 1]!, k = smooth((t - a[0]) / (b[0] - a[0])), dim = 1 - self.gloom * 0.32;
      if (w.scene.background instanceof THREE.Color) w.scene.background.copy(A.set(a[1]).lerp(B.set(b[1]), k)).lerp(GREY, self.gloom * 0.8);
      w.sun.color.copy(A.set(a[2]).lerp(B.set(b[2]), k)); w.sun.intensity = lerp(a[3], b[3], k) * dim; if (hemi) hemi.intensity = lerp(a[4], b[4], k) * (1 - self.gloom * 0.12);
    },
  };
  return self;
}

/** The camera at rest, or further back when something tall is going on. The right two thirds stay where they are. */
export function shot(k: number) {
  if (PHONE) return { x: 1.6 + 0.7 * 0.75, y: 3.3 + 2.5 * 0.75 + (k - 1) * 7, z: 23 * 0.75 * k, lx: 1.6, ly: 3.3 + (k - 1) * 6, lz: 0, fov: 31 }; // World.frame takes one step back again for a squarer picture
  const mid = 1.6, wide = 25 * HALF * 0.345; return { x: mid - wide * k + 0.7, y: 6.4 + (k - 1) * 7, z: 25 * k, lx: mid - wide * k, ly: 3.7 + (k - 1) * 6, lz: 0, fov: 31 }; }
