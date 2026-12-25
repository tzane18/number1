import * as THREE from 'three';
import { wob } from '../../shared/doodle';
import { lerp } from '../../shared/rng';
import type { Game } from '../game';
import { h, pic } from '../ui/hud';
import type { Player } from '../players';
import { FONT, letter, paint, poster, slab } from '../world/kit';

/** The still picture: white first, then brown and gold behind a deckled paper edge. And the album they all end up in. */

/** what the lens does to the world, as a filter over the whole picture */
export const BROWN = 'sepia(.92) saturate(1.15) contrast(1.16) brightness(.94)';
/** the opening in the paper, in shares of the screen */
export const HOLE = { x0: 0.04, y0: 0.05, x1: 0.96, y1: 0.845 };
const deckle = (): string => {
  const { x0, y0, x1, y1 } = HOLE, W = 1920, H = 1080, p: string[] = [], n = 30; let k = 0;
  const side = (ax: number, ay: number, bx: number, by: number, nx: number, ny: number, m: number) => { for (let i = 0; i < m; i++) { const t = i / m, j = wob(k++, 5.1) * 7 + (i % 2 ? 4 : -3); p.push(`${(ax + (bx - ax) * t + nx * j).toFixed(1)},${(ay + (by - ay) * t + ny * j).toFixed(1)}`); } };
  side(x0 * W, y0 * H, x1 * W, y0 * H, 0, 1, n * 2); side(x1 * W, y0 * H, x1 * W, y1 * H, 1, 0, n); side(x1 * W, y1 * H, x0 * W, y1 * H, 0, 1, n * 2); side(x0 * W, y1 * H, x0 * W, y0 * H, 1, 0, n);
  return p.join(' L');
};
type At = { x: number; y: number; z: number };
/** a label on the picture, with a crayon ring round whoever it is about and a line to it */
export interface Label { name: string; role: string; /** the middle of the body, and how large it is */ at: At; r: number; c: string }
interface Pin { el: HTMLElement; l: Label; mark: SVGGElement; x: number; y: number }
const line = (tag: string, a: Record<string, string>) => { const e = document.createElementNS('http://www.w3.org/2000/svg', tag); for (const k in a) e.setAttribute(k, a[k]!); return e; };

export class Darkroom {
  private white: HTMLElement; private grow: HTMLElement; private frame: HTMLElement; private words: HTMLElement; private vig: HTMLElement; private pins: Pin[] = []; private oval: HTMLElement; private chalk: SVGElement; private heads: { at: At; r: number; k: number }[] = []; private size = '';
  constructor(private g: Game) {
    const all = 'position:absolute;inset:0;', edge = deckle();
    this.vig = h('div', { style: all + 'opacity:0;background:radial-gradient(ellipse at 50% 42%, rgba(255,214,120,.14) 0%, rgba(120,70,20,0) 45%, rgba(48,22,6,.5) 100%)' });
    this.chalk = line('svg', { style: 'position:absolute;inset:0;width:100%;height:100%;overflow:visible' }) as SVGElement;
    this.oval = h('div', { style: 'position:absolute;display:none;border-radius:50%;transform:translate(-50%,-50%);border:calc(16*var(--u)) solid #e9b23c;box-shadow:0 0 0 calc(5*var(--u)) #7a4a16, inset 0 0 0 calc(5*var(--u)) #7a4a16, 0 calc(10*var(--u)) calc(26*var(--u)) rgba(40,20,0,.6)' });
    this.frame = h('div', { style: all + 'opacity:0', html: `<svg viewBox="0 0 1920 1080" preserveAspectRatio="none" style="position:absolute;inset:0;width:100%;height:100%"><path d="M0,0 L1920,0 L1920,1080 L0,1080 Z M${edge} Z" fill="#f6e8c8" fill-rule="evenodd"/><path d="M${edge} Z" fill="none" stroke="#8a5a28" stroke-width="5"/><path d="M22,20 L1898,20 L1898,1060 L22,1060 Z" fill="none" stroke="#d9bd86" stroke-width="5"/></svg>` });
    this.words = h('div', { style: `position:absolute;left:3%;right:3%;bottom:2.6%;height:12%;display:grid;place-items:center;text-align:center;font-family:${FONT.show};font-weight:400;color:#5a3413;font-size:calc(84*var(--u));line-height:1;opacity:0` });
    this.frame.append(this.words);
    this.grow = h('div', { style: all + 'opacity:0;background:radial-gradient(ellipse at 50% 50%, #fff4dc 0%, #fff4dc 40%, rgba(255,244,220,0) 70%);transform:scale(3)' });
    this.white = h('div', { style: all + `opacity:0;background:${g.world.calm ? '#ead9b4' : '#fff4dc'}` });
    g.hud.layer.append(this.vig, this.oval, this.chalk, this.frame, this.grow, this.white);
  }
  /** 0 nothing, 1 all white */
  light(k: number) { this.white.style.opacity = String(k); }
  /** the picture comes up from its edges: 1 is all white, 0 is done */
  develop(k: number) { this.grow.style.opacity = k > 0.01 ? '1' : '0'; this.grow.style.transform = `scale(${(0.02 + k * 2.3).toFixed(3)})`; }
  still(on: boolean) { this.g.world.canvas.style.filter = on ? BROWN : ''; this.frame.style.opacity = this.vig.style.opacity = on ? '1' : '0'; if (!on) { for (const p of this.pins) { p.el.remove(); p.mark.remove(); } this.pins = []; this.words.style.opacity = '0'; this.oval.style.display = 'none'; } }
  title(t: string) { this.words.textContent = t; this.words.style.opacity = '1'; this.words.style.fontSize = `calc(${t.length > 34 ? 66 : t.length > 26 ? 78 : 92}*var(--u))`; this.words.animate([{ transform: 'translateY(30%) scale(.9)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 260, easing: 'ease-out' }); }
  /** who else is in the picture, so that no label sits on a face. `k` is how much that face matters */
  crowd(heads: { at: At; r: number; k: number }[]) { this.heads = heads; }
  pin(l: Label) {
    const el = h('div.card', { style: `position:absolute;left:0;top:0;padding:calc(6*var(--u)) calc(22*var(--u)) calc(11*var(--u));text-align:center;line-height:1;white-space:nowrap;background:#fff6dc;border-bottom:calc(9*var(--u)) solid ${l.c}` }, h('b', { style: 'display:block;font-size:calc(54*var(--u))' }, l.name), h('span', { style: 'font-size:calc(42*var(--u));font-weight:700;color:#7a4a16' }, l.role)), mark = line('g', { fill: 'none', 'stroke-linecap': 'round' }) as SVGGElement;
    this.chalk.append(mark); this.g.hud.layer.append(el); this.pins.push({ el, l, mark, x: -1, y: 0 }); for (const e of [el, mark]) e.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 200 }); el.animate([{ scale: '.3' }, { scale: '1.12' }, { scale: '1' }], { duration: 280 });
  }
  /** Look for the emptiest place near somebody: not on a face, not on another label, not far away. Only for the eyes */
  private seek(p: Pin, W: number, H: number) {
    const w = this.g.world, ew = p.el.offsetWidth, eh = p.el.offsetHeight, px = (at: At, r: number) => { const a = w.screen(at.x, at.y, at.z), x = a.x, y = a.y; return { x, y, r: Math.abs(w.screen(at.x, at.y + r, at.z).y - y) }; };
    const me = px(p.l.at, p.l.r), heads = this.heads.map(q => ({ ...px(q.at, q.r), k: q.k })), lap = (x: number, y: number, bx: number, by: number, bw: number, bh: number) => Math.max(0, Math.min(x + ew / 2, bx + bw) - Math.max(x - ew / 2, bx - bw)) * Math.max(0, Math.min(y + eh / 2, by + bh) - Math.max(y - eh / 2, by - bh)) / (ew * eh);
    let best = 1e9; const x0 = W * HOLE.x0 + ew * 0.54, x1 = W * HOLE.x1 - ew * 0.54, y0 = H * HOLE.y0 + eh * 0.6, y1 = H * HOLE.y1 - eh * 0.62;
    for (let i = 0; i <= 28; i++) for (let j = 0; j <= 16; j++) {
      const x = x0 + ((x1 - x0) * i) / 28, y = y0 + ((y1 - y0) * j) / 16, dx = Math.max(0, Math.abs(x - me.x) - ew / 2), dy = Math.max(0, Math.abs(y - me.y) - eh / 2);
      let bad = (Math.hypot(dx, dy) / H) * 1.7 + lap(x, y, me.x, me.y, me.r, me.r) * 30;
      for (const q of heads) { bad += lap(x, y, q.x, q.y, q.r * 0.9, q.r * 0.9) * 3 * q.k; if (q.k >= 1 && Math.hypot(q.x - me.x, q.y - me.y) > 4) for (const f of [0.3, 0.6, 0.9]) if (Math.hypot(lerp(me.x, x, f) - q.x, lerp(me.y, y, f) - q.y) < q.r && dx + dy > me.r) bad += 0.07 * q.k; }
      for (const q of this.pins) if (q !== p && q.x >= 0) bad += lap(x, y, q.x, q.y, q.el.offsetWidth * 0.53, q.el.offsetHeight * 0.55) * 40;
      if (bad < best) { best = bad; p.x = x; p.y = y; }
    }
    // the ring, by a hand that is not quite steady, and the line to it
    const u = H / 1080, R = me.r * 1.12, pts: string[] = []; for (let k = 0; k <= 26; k++) { const a = -1.4 + (k / 26) * 6.8, r = R * (1 + k * 0.003 + wob(k, 3.3) * 0.03); pts.push(`${(me.x + Math.cos(a) * r).toFixed(1)},${(me.y + Math.sin(a) * r).toFixed(1)}`); }
    const cx = Math.max(p.x - ew * 0.42, Math.min(p.x + ew * 0.42, me.x)), cy = Math.max(p.y - eh * 0.42, Math.min(p.y + eh * 0.42, me.y)), d = Math.hypot(me.x - cx, me.y - cy) || 1, far = d > R, way = `M${pts.join(' L')}${far ? ` M${cx.toFixed(1)},${cy.toFixed(1)} L${(me.x + ((cx - me.x) / d) * R).toFixed(1)},${(me.y + ((cy - me.y) / d) * R).toFixed(1)}` : ''}`;
    p.mark.replaceChildren(line('path', { d: way, stroke: '#fff6dc', 'stroke-width': String(15 * u) }), line('path', { d: way, stroke: p.l.c, 'stroke-width': String(8 * u) }));
  }
  /** every picture that is really shown */
  place(ring: { x: number; y: number; z: number; r: number } | null) {
    const w = this.g.world, W = innerWidth, H = innerHeight, size = W + 'x' + H; if (size !== this.size) { this.size = size; for (const p of this.pins) p.x = -1; }
    for (const p of this.pins) { if (p.x < 0) this.seek(p, W, H); p.el.style.transform = `translate(${(p.x - p.el.offsetWidth / 2).toFixed(1)}px,${(p.y - p.el.offsetHeight / 2).toFixed(1)}px) rotate(-1.4deg)`; }
    if (ring) { const s = w.screen(ring.x, ring.y, ring.z), e = w.screen(ring.x, ring.y + ring.r, ring.z), r = Math.abs(e.y - s.y); Object.assign(this.oval.style, { display: 'block', left: s.x + 'px', top: s.y + 'px', width: r * 1.75 + 'px', height: r * 2.15 + 'px' }); }
  }
  clear() { this.still(false); this.light(0); this.develop(0); }
}

/** One picture for the album: a real photograph, taken by the real camera. If a phone has missed it, it is painted from memory. */
export interface Print { mesh: THREE.Mesh; c: HTMLCanvasElement; title: string; taken: boolean; /** where everybody was in it, in shares of the picture, for the red pencil */ who: Map<Player, { x: number; y: number; spin: number; f: number }>; tex: THREE.Texture }
const PW = 960, PH = 600, /** finer paper for a large screen */ FINE = () => (innerWidth > 1000 ? 1.5 : 1), IN = { x: 30, y: 28, w: 900, h: 474 };

export class Album {
  readonly X: number; readonly prints: Print[] = []; private want: Print | null = null; readonly page = new THREE.Group();
  constructor(private g: Game, readonly many: number, far: number) {
    this.X = far; const w = g.world, page = this.page; page.position.set(far, 0, 0); w.set.add(page);
    const table = slab(60, 0.6, 40, '#6b3a26', { raw: true }); table.position.set(0, -9.6, 0); page.add(table);
    const back = poster(46, 26, (q, a, b) => { q.fillStyle = '#7c2a3a'; q.fillRect(0, 0, a, b); q.fillStyle = 'rgba(240,180,69,.2)'; for (let i = 0; i < 24; i++) for (let j = 0; j < 14; j++) { q.beginPath(); q.arc((i + (j % 2) / 2) * a / 23, j * b / 13, a * 0.006, 0, 7); q.fill(); } }, { px: 20, depth: 0.3 }); back.position.set(0, -13, -1.6); page.add(back);
    const cover = slab(20.8, 11.9, 0.5, '#4a2418', { raw: true }); cover.position.set(0, -5.95, -0.95); page.add(cover);
    const leaf = poster(20, 11.2, (q, a, b) => { q.fillStyle = '#c9a26a'; q.fillRect(0, 0, a, b); q.fillStyle = 'rgba(90,50,20,.09)'; for (let i = 0; i < 700; i++) q.fillRect(((i * 0.618034) % 1) * a, ((i * 0.3771) % 1) * b, a * 0.012, 2); q.strokeStyle = '#8a5a28'; q.lineWidth = 5; q.strokeRect(a * 0.012, b * 0.02, a * 0.976, b * 0.96); q.fillStyle = 'rgba(60,30,10,.25)'; q.fillRect(a * 0.497, 0, a * 0.006, b); }, { px: 48, depth: 0.2 }); leaf.position.set(0, -5.6, -0.6); page.add(leaf);
    for (let i = 0; i < many; i++) { const c = document.createElement('canvas'); const fine = FINE(); c.width = PW * fine; c.height = PH * fine; c.getContext('2d')!.scale(fine, fine); const m = poster(1, PH / PW, () => {}, { px: 8, depth: 0.03 }), f = (m.material as THREE.Material[])[4] as THREE.MeshStandardMaterial, tex = new THREE.CanvasTexture(c); f.map?.dispose(); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8; f.map = tex; f.emissiveMap = tex; f.emissive = new THREE.Color('#ffffff'); f.emissiveIntensity = 0.86; f.color.set('#3a3632'); m.visible = false; page.add(m); this.prints.push({ mesh: m, c, title: '', taken: false, who: new Map(), tex }); }
    // only for the eyes: this runs when a picture is really shown, and nothing in the show asks whether it did
    w.paint(() => { const p = this.want; if (!p) return; this.want = null; w.renderer.render(w.scene, w.cam); const q = p.c.getContext('2d')!, s = w.canvas, sw = s.width, sh = s.height, mx = (HOLE.x0 + HOLE.x1) / 2, my = (HOLE.y0 + HOLE.y1) / 2, k = Math.max(IN.w / (sw * (HOLE.x1 - HOLE.x0)), IN.h / (sh * (HOLE.y1 - HOLE.y0))); this.paper(p, () => { const W = s.width * k, H = s.height * k; q.drawImage(s, IN.x + IN.w / 2 - W * mx, IN.y + IN.h / 2 - H * my, W, H); }); p.taken = true; for (const [pl, at] of p.who) { const u = w.puppetOf(pl); if (!u) continue; const v = w.screen(at.x, at.y, u.z), W = s.width * k, H = s.height * k; at.x = (IN.x + IN.w / 2 + (v.x / innerWidth - mx) * W) / PW; at.y = (IN.y + IN.h / 2 + (v.y / innerHeight - my) * H) / PH; } });
  }
  /** photographic paper, whatever is on it turned brown, and room for the title */
  private paper(p: Print, draw: () => void) {
    const q = p.c.getContext('2d')!; q.save(); q.fillStyle = '#f8ecd0'; q.fillRect(0, 0, PW, PH); q.beginPath(); q.rect(IN.x, IN.y, IN.w, IN.h); q.clip(); draw();
    // brown, then the picture laid over itself: the painted sky goes dark, and thirty small faces with their light paper edges stand out from it
    q.globalCompositeOperation = 'color'; q.fillStyle = '#94785a'; q.fillRect(IN.x, IN.y, IN.w, IN.h); q.globalCompositeOperation = 'multiply'; q.globalAlpha = 0.9; q.drawImage(p.c, 0, 0, PW, PH); q.globalAlpha = 1; q.globalCompositeOperation = 'soft-light'; q.fillStyle = '#fff3d8'; q.fillRect(IN.x, IN.y, IN.w, IN.h); q.globalCompositeOperation = 'source-over';
    const v = q.createRadialGradient(PW / 2, IN.y + IN.h / 2, IN.h * 0.4, PW / 2, IN.y + IN.h / 2, IN.w * 0.62); v.addColorStop(0, 'rgba(60,28,8,0)'); v.addColorStop(1, 'rgba(60,28,8,.38)'); q.fillStyle = v; q.fillRect(IN.x, IN.y, IN.w, IN.h); q.restore(); q.strokeStyle = '#8a5a28'; q.lineWidth = 4; q.strokeRect(IN.x, IN.y, IN.w, IN.h); this.caption(p); p.tex.needsUpdate = true;
  }
  private caption(p: Print) { const q = p.c.getContext('2d')!; q.fillStyle = '#f8ecd0'; q.fillRect(20, IN.y + IN.h + 6, PW - 40, PH - IN.y - IN.h - 14); letter(q, p.title, PW / 2, (IN.y + IN.h + PH) / 2 + 2, PW * 0.92, 62, { font: FONT.show, colour: '#5a3413', weight: 400 }); p.tex.needsUpdate = true; }
  /** remember this instant, and have the lens look at it when it gets the chance */
  take(i: number, title: string, who: Print['who']) { const p = this.prints[i]!; p.title = title; p.who = who; this.want = p; }
  name(i: number, title: string) { const p = this.prints[i]!; p.title = title; this.caption(p); }
  /** too late: a phone that looked away during the whole picture must not photograph whatever comes after it */
  shut() { this.want = null; }
  /** a phone that was catching up never saw the picture. It gets one from memory: the same people in the same places */
  recall(W: number, low: number, high: number) { this.shut(); for (const p of this.prints) if (!p.taken && p.who.size) { const q = p.c.getContext('2d')!; for (const at of p.who.values()) { at.x = (IN.x + (at.x / W + 0.5) * IN.w) / PW; at.y = (IN.y + (1 - (at.y - low) / (high - low)) * IN.h) / PH; } this.paper(p, () => { const s = IN.h / (high - low); q.fillStyle = '#e8c890'; q.fillRect(0, 0, PW, PH); for (const [pl, at] of p.who) { const im = pic(pl.look ?? pl.d, 160), z = (1.7 * s) / Math.max(im.height, 1); q.save(); q.translate(at.x * PW, at.y * PH); q.fillStyle = '#4a2a18'; if (!at.spin) { q.fillRect(-0.3 * s, 0, 0.1 * s, PH); q.fillRect(0.2 * s, 0, 0.1 * s, PH); } q.rotate(-at.spin); q.drawImage(im, (-im.width * z) / 2, (-im.height * z) / 2, im.width * z, im.height * z); q.restore(); } q.fillStyle = '#b98a55'; q.fillRect(0, IN.y + IN.h * 0.86, PW, PH); }); p.taken = true; } }
  /** where picture i hangs, and how large */
  spot(i: number): { x: number; y: number; s: number; r: number } { const n = this.many, cols = n <= 3 ? n : n === 4 ? 2 : 3, rows = Math.ceil(n / cols), s = n <= 3 ? 6.5 : n === 4 ? 8.8 : 6.5, row = Math.floor(i / cols), here = row === rows - 1 ? n - cols * row : cols; return { x: ((i % cols) - (here - 1) / 2) * (s + (n === 4 ? 0.7 : 0.15)), y: ((rows - 1) / 2 - row) * (s * 0.625 + 0.12) - s * 0.3125, s, r: Math.sin(i * 2.4 + 1) * 0.035 }; }
  /** a ring of red pencil round a head */
  ring(i: number, at: { x: number; y: number }, c = '#d8392f'): THREE.Mesh { const p = this.prints[i]!, pts: THREE.Vector3[] = []; for (let k = 0; k <= 30; k++) { const a = -1.2 + (k / 30) * 6.9, r = 0.088 + k * 0.0005 + wob(k, i + 2) * 0.004; pts.push(new THREE.Vector3(at.x - 0.5 + Math.cos(a) * r * 0.82, (PH / PW) * (1 - at.y) + Math.sin(a) * r, 0.03)); } const m = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 60, 0.0065, 5), paint(c)); p.mesh.add(m); return m; }
}
