import { papercut, FRAMES, type Papercut } from '../shared/papercut';
import type { Doodle } from '../shared/doodle';

/** room above the square, so that a hop never bumps its head (style.css pulls the canvas up by the same share) */
const SKY = 0.6;

/** Your creature, alive in a small 2D canvas: wobbling card, rolling eyes, shoes in your colour. */
export class Mini {
  readonly el = document.createElement('canvas');
  private c: CanvasRenderingContext2D;
  private cut: Papercut | null = null;
  private raf = 0; private last = 0; private t = Math.random() * 9;
  private sq = 0; private sqv = 0; private y = 0; private vy = 0; private rot = 0;
  private pu: { x: number; y: number; vx: number; vy: number }[] = [];
  /** how far the top of its head is above the square, in shares of the width. Negative while it stands */
  over = -1;
  constructor(d: Doodle | null, private shoe: string, private size = 300) {
    this.el.width = size; this.el.height = Math.round(size * (1 + SKY));
    this.c = this.el.getContext('2d')!;
    this.set(d);
    const loop = (now: number) => {
      if (!this.el.isConnected && this.last) return;
      this.raf = requestAnimationFrame(loop);
      const dt = Math.min(0.05, (now - (this.last || now)) / 1000); this.last = now;
      this.step(dt);
    };
    this.raf = requestAnimationFrame(loop);
  }
  set(d: Doodle | null, shoe?: string) { this.cut = d ? papercut(d, 200) : null; if (shoe) this.shoe = shoe; this.pu = (this.cut?.eyes ?? []).map(() => ({ x: 0, y: 0.5, vx: 0, vy: 0 })); }
  hop() { this.vy = -900; this.sqv = 7; this.rot = (Math.random() - 0.5) * 0.5; }
  stop() { cancelAnimationFrame(this.raf); }
  private step(dt: number) {
    const { c, size: S } = this; this.t += dt;
    this.vy += 3300 * dt; this.y += this.vy * dt;
    if (this.y > 0) { if (this.vy > 200) this.sqv -= 6; this.y = 0; this.vy = 0; }
    if (this.y < -130) { this.y = -130; this.vy = Math.max(0, this.vy); } // busy thumbs must not send it out of the picture
    this.sqv += (-this.sq * 260 - this.sqv * 15) * dt; this.sq += this.sqv * dt; this.rot *= 1 - 6 * dt;
    c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, S, S * (1 + SKY)); c.setTransform(1, 0, 0, 1, 0, S * SKY);
    if (!this.cut) { c.fillStyle = '#fffdf6'; c.strokeStyle = '#1d1a26'; c.lineWidth = 6; c.beginPath(); c.arc(S / 2, S * 0.5, S * 0.26, 0, 7); c.fill(); c.stroke(); c.fillStyle = '#1d1a26'; c.font = `800 ${S * 0.3}px Shantell`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('?', S / 2, S * 0.52); return; }
    const k = this.cut, box = S * 0.7, h = k.aspect > 1 ? box / k.aspect : box, w = h * k.aspect;
    const st = 1 + Math.sin(this.t * 3) * 0.02 + Math.max(-0.4, Math.min(0.4, this.sq)), base = S * 0.83 + this.y * (S / 300); this.over = (h * st - base) / S;
    c.save();
    c.fillStyle = 'rgba(0,0,0,.18)'; c.beginPath(); c.ellipse(S / 2, S * 0.955, w * 0.36 * (1 + this.y / 900), S * 0.022, 0, 0, 7); c.fill();
    c.translate(S / 2, base); c.rotate(this.rot + Math.sin(this.t * 1.7) * 0.02);
    // legs
    c.lineCap = 'round';
    for (const [i, l] of k.legs.entries()) {
      const x = (l.x - 0.5) * w, y0 = -l.y * h * st;
      c.strokeStyle = '#1d1a26'; c.lineWidth = S * 0.022; c.beginPath(); c.moveTo(x, y0); c.quadraticCurveTo(x + 6, y0 * 0.4 + S * 0.05, x, S * 0.105 - this.y * 0); c.stroke();
      c.fillStyle = this.shoe; c.strokeStyle = '#1d1a26'; c.lineWidth = S * 0.012; c.beginPath(); c.ellipse(x + S * 0.014 * (i ? 1 : -1), S * 0.112, S * 0.046, S * 0.026, 0, 0, 7); c.fill(); c.stroke();
    }
    c.scale(1 / Math.sqrt(st), st);
    const f = Math.floor(this.t * 7) % FRAMES, sh = k.sheet, fw = sh.width / FRAMES;
    c.drawImage(sh, f * fw + 2, 2, fw - 4, sh.height - 4, -w / 2, -h, w, h);
    for (const [i, e] of k.eyes.entries()) {
      const q = this.pu[i]!, r = e.r * h, x = (e.x - 0.5) * w, y = -e.y * h;
      q.vy += (26 + (this.y < 0 ? this.vy * 0.03 : 0)) * dt; q.vx += (Math.sin(this.t * 1.3 + i) * 6 - q.x * 3) * dt; q.vx *= 1 - 2.2 * dt; q.vy *= 1 - 2.2 * dt; q.x += q.vx * dt; q.y += q.vy * dt;
      const m = Math.hypot(q.x, q.y); if (m > 1) { q.x /= m; q.y /= m; const vn = q.vx * q.x + q.vy * q.y; if (vn > 0) { q.vx -= 1.5 * vn * q.x; q.vy -= 1.5 * vn * q.y; } }
      eye(c, x, y, r, q.x, q.y);
    }
    c.restore();
  }
}

export function eye(c: CanvasRenderingContext2D, x: number, y: number, r: number, px: number, py: number) {
  c.fillStyle = '#fff'; c.strokeStyle = '#1d1a26'; c.lineWidth = Math.max(2, r * 0.13);
  c.beginPath(); c.arc(x, y, r, 0, 7); c.fill(); c.stroke();
  c.fillStyle = '#0d0b12'; c.beginPath(); c.arc(x + px * r * 0.42, y + py * r * 0.42, r * 0.5, 0, 7); c.fill();
  c.fillStyle = '#fff'; c.beginPath(); c.arc(x + px * r * 0.42 - r * 0.16, y + py * r * 0.42 - r * 0.18, r * 0.13, 0, 7); c.fill();
}

/** A still picture of a drawing, for buttons and lists. `blind`: of a thing without eyes. */
export function still(d: Doodle | null | undefined, res = 160, blind = false): HTMLCanvasElement {
  if (!d) { const c = document.createElement('canvas'); c.width = c.height = 8; return c; }
  const k = papercut(d, res, 1, blind), c = k.still, g = c.getContext('2d')!;
  for (const e of k.eyes) eye(g, e.x * c.width, (1 - e.y) * c.height, e.r * c.height, 0.1, 0.4);
  return c;
}
