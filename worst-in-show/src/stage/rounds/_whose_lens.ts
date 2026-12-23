import * as THREE from 'three';
import { autoEyes, inkBox, paintInk, type Doodle } from '../../shared/doodle';
import { papercut } from '../../shared/papercut';
import { clamp, lerp, smooth, type Rng } from '../../shared/rng';
import { FONT } from '../world/kit';

/**
 * The painting in the gilded frame. One canvas that shows a drawing from far too close,
 * through something unhelpful: a keyhole, a string of sausages, a blender. `k` runs 0..1 from "no idea" to "obviously Grandma".
 */
export const W = 1024, H = 640;
type C = CanvasRenderingContext2D;
export type Gadget = 'keyhole' | 'monocle' | 'sausages' | 'cheese' | 'tiles' | 'custard' | 'blender' | 'knit' | 'portrait';
export const THROUGH: Record<Gadget, string> = {
  keyhole: 'Through a keyhole', monocle: 'Through a monocle, far too close', sausages: 'Behind some sausages', cheese: 'Through a cheese',
  tiles: 'Dropped down the stairs', custard: 'Under some custard', blender: 'In a blender', knit: 'Knitted by an aunt', portrait: '',
};
/** one drawing, measured up for its frame */
interface Art { d: Doodle; still: HTMLCanvasElement; x0: number; y0: number; bw: number; bh: number; fit: number; eyes: [number, number, number][]; spots: [number, number][] }
interface Splat { x: number; y: number; r: number; age: number; seed: number }

function layer(): [HTMLCanvasElement, C] { const c = document.createElement('canvas'); c.width = W; c.height = H; return [c, c.getContext('2d')!]; }

export class Lens {
  readonly texture: THREE.CanvasTexture;
  private el: HTMLCanvasElement; private c: C; private A: HTMLCanvasElement; private a: C; private B: HTMLCanvasElement; private b: C;
  gadget: Gadget = 'keyhole'; k = 0; /** 1 the velvet is shut, 0 open */ shut = 1; torn = false; splats: Splat[] = []; back = '#f3a5b5';
  /** goes up by one each time something in the picture changes, so the round can make a noise */ step = 0;
  /** the lamp is broken: shadows and eyes only */ shadow = false;
  /** how hard somebody is banging on the back of the picture: whole numbers are cracks */ crack = 0; bulge = 0;
  private arts: Art[] = []; private wool: HTMLCanvasElement = document.createElement('canvas'); private t = 0; private perm: number[] = []; private swaps: [number, number][] = []; private seed = 1; private cheeseAt: [number, number, number][] = [];

  constructor() {
    [this.el, this.c] = layer(); [this.A, this.a] = layer(); [this.B, this.b] = layer();
    this.texture = new THREE.CanvasTexture(this.el); this.texture.colorSpace = THREE.SRGBColorSpace; this.texture.generateMipmaps = false; this.texture.minFilter = THREE.LinearFilter; this.draw(0);
  }

  /** Two drawings share a frame half and half, with a rip down the middle. */
  hang(d: Doodle, gadget: Gadget, back: string, r: Rng, d2?: Doodle) {
    this.arts = (d2 ? [d, d2] : [d]).map(q => this.measure(q, r)); this.gadget = gadget; this.back = back; this.k = 0; this.torn = false; this.splats = []; this.step = 0; this.crack = this.bulge = 0; this.seed = r.range(1, 90);
    // tiles: every tile starts somewhere else and goes home two at a time
    const n = 15; this.perm = r.shuffle(Array.from({ length: n }, (_, i) => i)); this.swaps = []; const p = [...this.perm]; for (const i of r.shuffle(Array.from({ length: n }, (_, q) => q))) { if (p[i] !== i) { const j = p.indexOf(i); this.swaps.push([i, j]); [p[i], p[j]] = [p[j]!, p[i]!]; } }
    this.cheeseAt = [[0, 0, 74], [205, -120, 60], [-230, 90, 66], [60, 215, 52], [-120, -205, 58], [330, 120, 48], [-390, -110, 54], [210, 300, 40], [-300, 300, 46], [420, -170, 44]];
  }
  private measure(d: Doodle, r: Rng): Art {
    let still = papercut(d, 720).still; const eyes = d.e.length ? d.e : autoEyes(d);
    if (this.shadow) { const c = document.createElement('canvas'), q = c.getContext('2d')!; c.width = still.width; c.height = still.height; q.drawImage(still, 0, 0); q.globalCompositeOperation = 'source-in'; q.fillStyle = '#241522'; q.fillRect(0, 0, c.width, c.height); still = c; }
    // the same frame the scissors use
    const ink = inkBox(d) ?? { x: 300, y: 300, w: 400, h: 400 }; let x0 = ink.x, y0 = ink.y, x1 = ink.x + ink.w, y1 = ink.y + ink.h;
    for (const [x, y, q] of eyes) { x0 = Math.min(x0, x - q); x1 = Math.max(x1, x + q); y0 = Math.min(y0, y - q); y1 = Math.max(y1, y + q); }
    const rim = Math.max(x1 - x0, y1 - y0, 120) * 0.055 + 14, bw = x1 - x0 + rim * 2, bh = y1 - y0 + rim * 2;
    // start nose first in some ink, wander, end in the middle
    const pts: [number, number][] = []; for (const s of d.s) if (s.c !== 11) for (let i = 0; i + 1 < s.p.length; i += 2) pts.push([s.p[i]!, s.p[i + 1]!]);
    const far = pts.filter(([x, y]) => eyes.every(([a, b, q]) => Math.hypot(a - x, b - y) > q * 2.4)), pool = far.length > 3 ? far : pts.length ? pts : [[500, 500] as [number, number]];
    return { d, still, eyes, x0: x0 - rim, y0: y0 - rim, bw, bh, fit: Math.min((W * 0.84) / bw, (H * 0.9) / bh), spots: [r.pick(pool), r.pick(pool), r.pick(pool)] };
  }
  splat(x: number, y: number, r: number) { this.splats.push({ x, y, r, age: 0, seed: this.t * 37 + x }); }

  /** The drawing itself, `zoom` times bigger than would be polite. */
  private sitter(c: C, zoom: number, rot = 0, wander = 1) {
    if (this.shadow) { zoom = 1 + (zoom - 1) * 0.32; wander *= 0.6; } // a shadow from too close is only the dark
    c.fillStyle = this.back; c.fillRect(0, 0, W, H);
    if (this.shadow) { const g = c.createRadialGradient(W / 2 + Math.sin(this.t * 1.3) * 60, H * 0.45, 60, W / 2, H / 2, 640); g.addColorStop(0, '#fff6cf'); g.addColorStop(0.55, '#ffd982'); g.addColorStop(1, '#c97a3a'); c.fillStyle = g; c.fillRect(0, 0, W, H); }
    else { c.fillStyle = 'rgba(255,255,255,.2)'; for (let y = 0; y < 6; y++) for (let x = 0; x < 9; x++) { c.beginPath(); c.arc(x * 128 + (y % 2) * 64, y * 128, 17, 0, 7); c.fill(); } }
    if (this.arts.length < 2) { if (this.arts[0]) this.one(c, this.arts[0], zoom, rot, wander); return; }
    const rip = (o: number) => { for (let i = 0; i <= 12; i++) c.lineTo(W / 2 + (i % 2 ? 17 : -17) + o, (i / 12) * H); };
    this.arts.forEach((a, i) => { c.save(); c.beginPath(); rip(0); c.lineTo(i ? W : 0, H); c.lineTo(i ? W : 0, 0); c.closePath(); c.clip(); if (i) { c.fillStyle = 'rgba(40,20,60,.16)'; c.fillRect(0, 0, W, H); } this.one(c, a, zoom, rot, wander); c.restore(); });
    c.save(); c.lineJoin = 'miter'; c.beginPath(); rip(0); c.strokeStyle = '#fffaf0'; c.lineWidth = 17; c.stroke(); c.beginPath(); rip(9); c.strokeStyle = 'rgba(60,30,40,.3)'; c.lineWidth = 5; c.stroke(); c.restore();
  }
  private one(c: C, A: Art, zoom: number, rot: number, wander: number) {
    const q = smooth(this.k * 1.05), hop = this.k * 2.4, i = Math.min(1, Math.floor(hop)), e = smooth(clamp((hop - i) * 1.6)), s0 = A.spots[i]!, s1 = A.spots[i + 1]!, cx = A.x0 + A.bw / 2, cy = A.y0 + A.bh / 2, w = wander * (1 - q);
    const fx = lerp(cx, lerp(s0[0], s1[0], e), w), fy = lerp(cy, lerp(s0[1], s1[1], e), w), z = A.fit * zoom;
    c.save(); c.translate(W / 2, H / 2); c.rotate(rot + (this.shadow ? Math.sin(this.t * 1.3) * 0.035 : 0)); c.scale(z, z); c.translate(-fx, -fy);
    if (this.shadow) c.drawImage(A.still, A.x0, A.y0, A.bw, A.bh);
    else { c.save(); c.shadowColor = 'rgba(40,20,20,.4)'; c.shadowBlur = 16; c.shadowOffsetY = 8; c.drawImage(A.still, A.x0, A.y0, A.bw, A.bh); c.restore(); if (zoom > 1.25) paintInk(c, A.d, 3, Math.floor(this.t * 7) % 3); }
    // nervous eyes: they know they are being looked at
    const lx = Math.sin(this.t * 1.7) > 0.2 ? 0.45 : Math.sin(this.t * 1.7) < -0.4 ? -0.45 : 0.05, ly = Math.sin(this.t * 2.6) * 0.25, blink = (this.t * 0.43) % 1 > 0.94;
    for (const [x, y, r] of A.eyes) {
      c.lineWidth = Math.max(4, r * 0.13); c.strokeStyle = '#1d1a26'; c.fillStyle = blink ? (this.shadow ? '#1d1a26' : '#f3c79c') : '#fff'; c.beginPath(); c.arc(x, y, r, 0, 7); c.fill(); c.stroke();
      if (blink) { c.beginPath(); c.moveTo(x - r, y); c.lineTo(x + r, y); c.stroke(); continue; }
      c.fillStyle = '#0d0b12'; c.beginPath(); c.arc(x + lx * r, y + ly * r, r * 0.5, 0, 7); c.fill(); c.fillStyle = '#fff'; c.beginPath(); c.arc(x + lx * r - r * 0.16, y + ly * r - r * 0.18, r * 0.14, 0, 7); c.fill();
    }
    c.restore();
  }
  /** lay the cut out sheet A over the picture, with a shadow so that it looks thick */
  private lay(c: C) { c.save(); c.shadowColor = 'rgba(20,8,14,.6)'; c.shadowBlur = 18; c.shadowOffsetY = 9; c.drawImage(this.A, 0, 0); c.restore(); }

  draw(dt: number) {
    this.t += dt; const c = this.c, k = clamp(this.k), t = this.t; c.setTransform(1, 0, 0, 1, 0, 0); c.lineCap = c.lineJoin = 'round';
    if (this.torn) { this.hole(c); this.texture.needsUpdate = true; return; }
    if (this.shut < 1) { this.a.clearRect(0, 0, W, H); this[this.gadget](c, k, t); this.custardOn(c, dt); this.knock(c, dt); }
    if (this.shut > 0) this.velvet(c);
    this.texture.needsUpdate = true;
  }

  // ------------------------------------------------------------ gadgets
  private keyhole(c: C, k: number, t: number) {
    this.sitter(c, lerp(2.7, 1.05, smooth(k)), 0, 1); const a = this.a, w = 1 - smooth(k), x = W / 2 + Math.sin(t * 1.1 + this.seed) * 250 * w, y = H / 2 - 40 + Math.sin(t * 1.7) * 90 * w, r = lerp(78, 285, k * k * 0.8 + k * 0.2);
    for (let i = 0; i < 6; i++) { a.fillStyle = ['#8d4a34', '#96513a', '#854430'][i % 3]!; a.fillRect(i * 171, 0, 171, H); a.fillStyle = 'rgba(40,14,10,.5)'; a.fillRect(i * 171 - 4, 0, 8, H); a.strokeStyle = 'rgba(50,20,12,.28)'; a.lineWidth = 5; for (let j = 0; j < 3; j++) { a.beginPath(); a.moveTo(i * 171 + 34 + j * 48, 0); a.bezierCurveTo(i * 171 + 10 + j * 60, 200, i * 171 + 70 + j * 36, 420, i * 171 + 34 + j * 48, H); a.stroke(); } }
    const shape = (g: number) => { a.beginPath(); a.arc(x, y, r + g, Math.PI * 0.68, Math.PI * 0.32); a.lineTo(x + r * 0.78 + g, y + r * 1.9 + g); a.lineTo(x - r * 0.78 - g, y + r * 1.9 + g); a.closePath(); };
    shape(46); a.fillStyle = '#d79a1c'; a.fill(); shape(34); a.fillStyle = '#f7cb52'; a.fill(); shape(10); a.fillStyle = '#7a4d08'; a.fill();
    a.globalCompositeOperation = 'destination-out'; shape(0); a.fill(); a.globalCompositeOperation = 'source-over'; this.lay(c); this.step = Math.floor(k * 5);
  }
  private monocle(c: C, k: number, t: number) {
    this.sitter(c, 1.05 * Math.pow(7.5, 1 - smooth(k * 0.98)), Math.sin(t * 0.6) * 0.12 * (1 - k), 1); const a = this.a, r = 292, x = W / 2 + Math.sin(t * 0.9) * 26, y = H / 2 + Math.sin(t * 1.3) * 10;
    a.fillStyle = '#2b2140'; a.fillRect(0, 0, W, H); a.fillStyle = 'rgba(255,255,255,.05)'; for (let i = 0; i < 14; i++) a.fillRect(i * 80, 0, 40, H);
    a.strokeStyle = '#d79a1c'; a.lineWidth = 12; a.setLineDash([2, 22]); a.beginPath(); a.moveTo(x + r, y + 40); a.quadraticCurveTo(W - 90, H * 0.95, W + 30, H * 0.5); a.stroke(); a.setLineDash([]);
    a.globalCompositeOperation = 'destination-out'; a.fillStyle = '#000'; a.beginPath(); a.arc(x, y, r, 0, 7); a.fill(); a.globalCompositeOperation = 'source-over'; a.lineWidth = 34; a.strokeStyle = '#b37a10'; a.beginPath(); a.arc(x, y, r, 0, 7); a.stroke(); a.lineWidth = 20; a.strokeStyle = '#f7cb52'; a.stroke(); this.lay(c);
    c.strokeStyle = 'rgba(255,255,255,.55)'; c.lineWidth = 22; c.beginPath(); c.arc(x, y, r - 52, Math.PI * 1.1, Math.PI * 1.35); c.stroke(); c.beginPath(); c.arc(x, y, r - 52, Math.PI * 1.41, Math.PI * 1.45); c.stroke(); this.step = Math.floor(k * 4);
  }
  private sausages(c: C, k: number, t: number) {
    this.sitter(c, 1.25, 0, 0.25); const a = this.a, rows = 5, rh = H / rows; let gone = 0; const go = [0.42, 0.12, 0.78, 0.28, 0.6];
    for (let r = 0; r < rows; r++) {
      const dir = r % 2 ? 1 : -1, tail = k < go[r]! ? (k - go[r]!) * 2600 : ((k - go[r]!) / 0.13) * (W + 260); if (k > go[r]!) gone++;
      a.save(); if (dir < 0) { a.translate(W, 0); a.scale(-1, 1); } const y = rh * (r + 0.5) + Math.sin(t * 5 + r) * 4;
      for (let x = tail; x < W + 260; x += 236) { if (x < -240) continue; const w = 218, h = rh * 1.02, cx = x + 118, tilt = Math.sin(x * 0.02 + t * 6) * 0.04; a.save(); a.translate(cx, y); a.rotate(tilt); a.fillStyle = '#7d2f1d'; a.beginPath(); a.arc(-118, 0, 16, 0, 7); a.fill(); a.fillStyle = ['#c4573a', '#b94c33', '#cf6443'][Math.abs(Math.round((x - tail) / 236) + r) % 3]!; a.beginPath(); a.roundRect(-w / 2, -h / 2, w, h, h / 2); a.fill(); a.lineWidth = 6; a.strokeStyle = '#7d2f1d'; a.stroke(); a.strokeStyle = 'rgba(255,225,200,.6)'; a.lineWidth = 11; a.beginPath(); a.moveTo(-w * 0.28, -h * 0.26); a.quadraticCurveTo(0, -h * 0.36, w * 0.24, -h * 0.27); a.stroke(); a.strokeStyle = 'rgba(90,25,10,.45)'; a.lineWidth = 6; for (const q of [-40, 0, 40]) { a.beginPath(); a.moveTo(q - 9, 10); a.lineTo(q + 9, 34); a.stroke(); } a.restore(); }
      a.restore();
    }
    this.lay(c); this.step = gone;
  }
  private cheese(c: C, k: number, t: number) {
    this.sitter(c, 1.35, 0, 0.3); const a = this.a; a.fillStyle = '#f6c83f'; a.fillRect(0, 0, W, H); a.fillStyle = '#ffdc6e'; for (let i = 0; i < 9; i++) { a.beginPath(); a.ellipse((i * 397) % W, (i * 211) % H, 70, 40, i, 0, 7); a.fill(); }
    const rot = t * 0.42 + this.seed, g = 0.62 + k * 0.75; a.save(); a.translate(W / 2, H / 2); a.rotate(rot);
    for (const [x, y, r] of this.cheeseAt) { a.fillStyle = '#d99a1e'; a.beginPath(); a.arc(x, y, r * g + 11, 0, 7); a.fill(); }
    a.globalCompositeOperation = 'destination-out'; for (const [x, y, r] of this.cheeseAt) { a.beginPath(); a.arc(x, y, r * g, 0, 7); a.fill(); } a.restore();
    // something is eating it from the edges
    a.globalCompositeOperation = 'destination-out'; const bites = Math.floor(k * 11); for (let i = 0; i < bites; i++) { const s = i % 4, u = ((i * 0.37 + 0.2) % 1), bx = s === 0 ? 0 : s === 1 ? W : u * W, by = s === 2 ? 0 : s === 3 ? H : u * H; for (let j = 0; j < 5; j++) { const q = (j / 5) * Math.PI * 2; a.beginPath(); a.arc(bx + Math.cos(q) * 92, by + Math.sin(q) * 92, 74, 0, 7); a.fill(); } a.beginPath(); a.arc(bx, by, 110, 0, 7); a.fill(); }
    a.globalCompositeOperation = 'source-over'; this.lay(c); this.step = bites;
  }
  private tiles(c: C, k: number, t: number) {
    this.sitter(this.b, 1.0, 0, 0); const cols = 5, rows = 3, tw = W / cols, th = H / rows, p = [...this.perm], n = this.swaps.length, at = clamp(k * 1.02) * n, done = Math.min(n, Math.floor(at)); c.fillStyle = '#4a2f3a'; c.fillRect(0, 0, W, H);
    for (let i = 0; i < done; i++) { const [x, y] = this.swaps[i]!; [p[x], p[y]] = [p[y]!, p[x]!]; }
    const f = smooth(clamp((at - done) * 2.4 - 1.4)), sw = this.swaps[done]; const put = (slot: number, img: number, ox: number, oy: number, lift: number) => { const x = (slot % cols) * tw + ox, y = Math.floor(slot / cols) * th + oy; c.save(); c.translate(x + tw / 2, y + th / 2); c.rotate((img === slot ? 0 : Math.sin(img * 9 + this.seed) * 0.07) + Math.sin(t * 9 + img) * 0.012); c.scale(1 + lift * 0.16, 1 + lift * 0.16); if (lift) { c.shadowColor = 'rgba(0,0,0,.5)'; c.shadowBlur = 20; } c.fillStyle = '#fffaf0'; c.fillRect(-tw / 2 + 3, -th / 2 + 3, tw - 6, th - 6); c.shadowBlur = 0; c.drawImage(this.B, (img % cols) * tw, Math.floor(img / cols) * th, tw, th, -tw / 2 + 8, -th / 2 + 8, tw - 16, th - 16); c.restore(); };
    for (let i = 0; i < cols * rows; i++) if (!sw || (i !== sw[0] && i !== sw[1])) put(i, p[i]!, 0, 0, 0);
    if (sw) { const dx = ((sw[1] % cols) - (sw[0] % cols)) * tw * f, dy = (Math.floor(sw[1] / cols) - Math.floor(sw[0] / cols)) * th * f, l = Math.sin(f * Math.PI); put(sw[0], p[sw[0]]!, dx, dy, l); put(sw[1], p[sw[1]]!, -dx, -dy, l); }
    this.step = done;
  }
  private custard(c: C, k: number, t: number) {
    this.sitter(c, 1.3, 0, 0.3); const a = this.a, edge = (x: number) => H * (k * 1.12 - 0.02) + Math.sin(x * 0.011 + this.seed) * 58 + Math.sin(x * 0.027 + t * 0.5) * 26 - 40 * (1 - k);
    const path = (o: number) => { a.beginPath(); a.moveTo(-20, H + 20); for (let x = -20; x <= W + 20; x += 16) a.lineTo(x, edge(x) + o); a.lineTo(W + 20, H + 20); a.closePath(); };
    path(0); a.fillStyle = '#e8ad25'; a.fill(); path(16); a.fillStyle = '#ffd84f'; a.fill(); a.strokeStyle = '#fff2b0'; a.lineWidth = 13; a.beginPath(); for (let x = -20; x <= W; x += 16) a.lineTo(x, edge(x) + 46); a.stroke();
    a.fillStyle = '#f7c93e'; for (let i = 0; i < 12; i++) { const x = (i * 173 + 60) % W, y = edge(x) + 110 + ((i * 97) % 380); a.beginPath(); a.ellipse(x, y, 40 + (i % 3) * 16, 20 + (i % 2) * 10, 0, 0, 7); a.fill(); }
    // slow drips left behind on the paint
    a.fillStyle = '#ffd84f'; for (let i = 0; i < 9; i++) { const x = (i * 211 + 40) % W, y1 = edge(x) + 20, len = (70 + ((i * 61) % 150)) * (1 - k * 0.6), w = 20 + (i % 3) * 9; a.beginPath(); a.roundRect(x - w / 2, y1 - len, w, len + 30, w / 2); a.fill(); }
    this.lay(c); this.step = Math.floor(k * 6);
  }
  private blender(c: C, k: number, t: number) {
    this.sitter(this.b, 1.12, 0, 0); c.drawImage(this.B, 0, 0); const u = 1 - smooth(clamp(k * 1.04)), R = 640, n = 20, spin = u * u * t * 5; for (let i = 0; i < n; i++) { const r = R * (1 - i / n), an = u * (5.2 * (1 - r / R) + 0.7 * Math.sin(r * 0.02)) + spin; c.save(); c.beginPath(); c.arc(W / 2, H / 2, r, 0, 7); c.clip(); c.translate(W / 2, H / 2); c.rotate(an); const s = 1 + u * 0.25; c.scale(s, s); c.drawImage(this.B, -W / 2, -H / 2); c.restore(); }
    c.fillStyle = 'rgba(190,235,245,.16)'; c.fillRect(0, 0, W, H); c.fillStyle = 'rgba(255,255,255,.35)'; c.beginPath(); c.roundRect(46, 40, 44, H - 80, 22); c.fill(); c.beginPath(); c.roundRect(104, 40, 16, H - 200, 8); c.fill();
    c.font = `800 48px ${FONT.hand}`; c.textAlign = 'right'; c.textBaseline = 'middle'; c.lineCap = 'round'; ['Soup', 'Lumpy', 'Whole'].forEach((s, i) => { const y = 130 + i * 190, on = Math.min(2, Math.floor(k * 3)) === i; c.lineWidth = 13; c.strokeStyle = '#1d1a26'; c.strokeText(s, W - 84, y); c.beginPath(); c.moveTo(W - 64, y); c.lineTo(W - 22, y); c.stroke(); c.fillStyle = c.strokeStyle = on ? '#ffc61a' : '#fff'; c.fillText(s, W - 84, y); c.lineWidth = 6; c.stroke(); });
    this.step = Math.floor(k * 6);
  }

  /** a portrait in wool: huge stitches that slowly become small ones */
  private knit(c: C, k: number, t: number) {
    this.sitter(this.b, 1.02, 0, 0); const n = [7, 9, 12, 16, 21, 28, 38, 52][Math.min(7, Math.floor(k * 8.2))]!, m = Math.round((n * H) / W), s = W / n, v = H / m, q = this.wool.getContext('2d', { willReadFrequently: true })!;
    this.wool.width = n; this.wool.height = m; q.imageSmoothingQuality = 'high'; q.drawImage(this.B, 0, 0, n, m); const px = q.getImageData(0, 0, n, m).data; c.fillStyle = '#5b3a4a'; c.fillRect(0, 0, W, H); c.lineWidth = s * 0.44;
    for (let y = 0; y < m; y++) for (let x = 0; x < n; x++) { const i = (y * n + x) * 4, X = (x + 0.5) * s + Math.sin(t * 2.4 + y * 0.7) * s * 0.05, Y = (y + 0.5) * v; c.strokeStyle = `rgb(${px[i]},${px[i + 1]},${px[i + 2]})`; c.beginPath(); c.moveTo(X - s * 0.27, Y - v * 0.42); c.lineTo(X - s * 0.02, Y + v * 0.4); c.moveTo(X + s * 0.27, Y - v * 0.42); c.lineTo(X + s * 0.02, Y + v * 0.4); c.stroke(); }
    this.step = Math.min(7, Math.floor(k * 8.2));
  }
  /** the winner, hung at last, with a rosette */
  private portrait(c: C, _k: number, t: number) {
    this.sitter(this.b, 0.84, Math.sin(t * 2) * 0.03, 0); c.drawImage(this.B, 0, 0); const x = W - 128, y = H - 128; c.save(); c.translate(x, y); c.rotate(Math.sin(t * 2.4) * 0.08);
    c.fillStyle = '#b3202f'; for (const q of [-1, 1]) { c.beginPath(); c.moveTo(q * 8, 20); c.lineTo(q * 66, 122); c.lineTo(q * 34, 108); c.lineTo(q * 16, 134); c.closePath(); c.fill(); } c.beginPath(); for (let i = 0; i <= 32; i++) { const a = (i / 32) * Math.PI * 2, r = i % 2 ? 72 : 88; c.lineTo(Math.cos(a) * r, Math.sin(a) * r); } c.fillStyle = '#e5342b'; c.fill(); c.fillStyle = '#fff6d8'; c.beginPath(); c.arc(0, 0, 54, 0, 7); c.fill();
    c.fillStyle = '#d79a1c'; c.beginPath(); for (let i = 0; i < 10; i++) { const a = (i / 10) * Math.PI * 2 - Math.PI / 2, r = i % 2 ? 18 : 40; c.lineTo(Math.cos(a) * r, Math.sin(a) * r); } c.fill(); c.restore();
  }

  // ------------------------------------------------------------ things that happen to the picture
  /** somebody behind the canvas wants to get out */
  private knock(c: C, dt: number) {
    this.bulge = Math.max(0, this.bulge - dt * 4.5); if (this.bulge > 0.01) { this.a.setTransform(1, 0, 0, 1, 0, 0); this.a.globalCompositeOperation = 'source-over'; this.a.drawImage(this.el, 0, 0); c.save(); const s = 1 + this.bulge * 0.13; c.translate(W / 2, H / 2); c.scale(s, s); c.drawImage(this.A, -W / 2, -H / 2); c.restore(); }
    if (this.crack < 1) return; c.save(); c.translate(W / 2, H / 2); c.lineJoin = 'miter';
    for (let i = 0; i < 9; i++) { const a = (i / 9) * Math.PI * 2 + this.seed, far = this.crack * 105 * (0.8 + 0.35 * Math.sin(i * 5 + this.seed)); const line = () => { c.beginPath(); c.moveTo(0, 0); for (let j = 1; j <= 5; j++) { const r = (far * j) / 5, b = a + (j % 2 ? 0.13 : -0.13); c.lineTo(Math.cos(b) * r * 1.3, Math.sin(b) * r); } c.stroke(); }; c.strokeStyle = '#fffaf0'; c.lineWidth = 9 + this.crack * 5; line(); c.strokeStyle = '#2a1722'; c.lineWidth = 2 + this.crack * 2.4; line(); }
    c.restore();
  }
  private custardOn(c: C, dt: number) {
    for (const s of [...this.splats]) {
      s.age += dt; const slide = Math.max(0, s.age - 0.5) ** 2 * 60, f = s.age < 0.12 ? 0.5 + s.age * 5 : 1 - clamp((s.age - 2.1) / 0.5); if (f <= 0) { this.splats.splice(this.splats.indexOf(s), 1); continue; }
      const r = s.r * f, y = s.y + slide; for (const [col, g] of [['#d99a1e', 7], ['#ffd84f', 0]] as const) { c.fillStyle = col; c.beginPath(); for (let i = 0; i <= 22; i++) { const q = (i / 22) * Math.PI * 2, rr = (i % 2 ? r * 0.8 : r * (1 + 0.2 * Math.sin(s.seed + i * 5))) + g; c.lineTo(s.x + Math.cos(q) * rr, y + Math.sin(q) * rr); } c.fill(); for (let i = -1; i < 2; i++) { const w = r * 0.24 + g; c.beginPath(); c.roundRect(s.x + i * r * 0.5 - w / 2, y, w, r * (0.9 + 0.3 * Math.sin(s.seed + i)) + slide * 0.6 + g, w / 2); c.fill(); } }
      c.fillStyle = '#fff2b0'; c.beginPath(); c.ellipse(s.x - r * 0.3, y - r * 0.34, r * 0.24, r * 0.13, -0.5, 0, 7); c.fill();
    }
  }
  private velvet(c: C) {
    const half = (W / 2 + 10) * smooth(this.shut), n = 7; for (const side of [0, 1]) for (let i = 0; i < n; i++) { const w = half / n, x = side ? W - (i + 1) * w : i * w, sway = Math.sin(this.t * 2 + i) * 3; const g = c.createLinearGradient(x, 0, x + w, 0); g.addColorStop(0, '#7d1424'); g.addColorStop(0.45, '#d8394a'); g.addColorStop(1, '#8d1a2b'); c.fillStyle = g; c.fillRect(x + sway * 0.2, 0, w + 2, H); }
    for (const side of [0, 1]) { c.fillStyle = '#f5b52e'; c.fillRect(side ? W - half : 0, H - 44, half, 12); for (let x = 8; x < half; x += 20) { c.beginPath(); c.roundRect((side ? W - x : x) - 6, H - 34, 12, 34, 6); c.fill(); } }
    if (this.shut > 0.98) { c.font = `400 210px ${FONT.show}`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.lineWidth = 22; c.strokeStyle = '#7d1424'; c.strokeText('?', W / 2, H / 2 - 10); c.fillStyle = '#f7cb52'; c.fillText('?', W / 2, H / 2 - 10); }
  }
  private hole(c: C) {
    const ring = (r: number) => { c.beginPath(); for (let i = 0; i <= 34; i++) { const q = (i / 34) * Math.PI * 2, rr = r * (i % 2 ? 0.8 : 1.04 + 0.1 * Math.sin(i * 7 + this.seed)); c.lineTo(W / 2 + Math.cos(q) * rr * 1.45, H / 2 + Math.sin(q) * rr); } c.closePath(); };
    c.fillStyle = this.back; c.fillRect(0, 0, W, H); c.fillStyle = 'rgba(255,255,255,.2)'; for (let y = 0; y < 6; y++) for (let x = 0; x < 9; x++) { c.beginPath(); c.arc(x * 128 + (y % 2) * 64, y * 128, 17, 0, 7); c.fill(); }
    ring(302); c.fillStyle = '#fffaf0'; c.fill(); ring(262); c.fillStyle = '#2a1722'; c.fill();
  }
}
