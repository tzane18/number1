import { h } from '../ui/hud';
import { clamp } from '../../shared/rng';
import { inkOn } from '../../shared/proto';
import type { Puppet } from '../world/puppet';
import type { World } from '../world/world';

/**
 * What lies on top of the film: names that never cover each other, and the black circle that closes around the star, as in the old days.
 * All of it is for the eyes only. Nothing in the show may ask in here where something is.
 */
interface Flag { u: Puppet; el: HTMLElement; line: HTMLElement; w: number; x: number; y: number; set: boolean }

/** Names on little cards, each with a thread to its owner. `over` hangs them above the heads, `sides` puts them in two columns to the left and right of a crowd. */
export class Flags {
  readonly el = h('div', { style: 'position:absolute;inset:0;pointer-events:none' });
  private all: Flag[] = []; private how: 'over' | 'sides' = 'over'; private left = 0; private size = 40; private age = 0;
  constructor(private w: World) {}
  show(l: { u: Puppet; text: string; c: string }[], how: 'over' | 'sides', size: number, secs: number) {
    this.hide(); this.how = how; this.size = size; this.left = secs; this.age = 0;
    for (const q of l) {
      const line = h('div', { style: `position:absolute;left:0;top:0;height:calc(6*var(--u));transform-origin:0 50%;background:${q.c}` }, h('div', { style: `position:absolute;right:calc(-9*var(--u));top:calc(-7*var(--u));width:calc(14*var(--u));height:calc(14*var(--u));border-radius:50%;background:${q.c};border:calc(3*var(--u)) solid #fffdf6` }));
      const el = h('div', { style: `position:absolute;left:0;top:0;white-space:nowrap;font:800 calc(${size}*var(--u))/1.12 Shantell,sans-serif;padding:0 calc(${size * 0.34}*var(--u));border-radius:calc(${size * 0.4}*var(--u));background:${q.c};color:${inkOn(q.c)};border:calc(4*var(--u)) solid #fffdf6` }, q.text);
      this.all.push({ u: q.u, el, line, w: 0, x: 0, y: 0, set: false });
    }
    this.el.append(...this.all.map(f => f.line), ...this.all.map(f => f.el));
  }
  hide() { this.all = []; this.el.replaceChildren(); }
  tick(dt: number) {
    if (!this.all.length) return; this.left -= dt; this.age += dt; if (this.left <= 0 || this.w.replaying) return this.hide();
    this.el.style.opacity = String(clamp(this.left * 4) * clamp(this.age * 6));
    const W = innerWidth, H = innerHeight, u = Math.min(W / 1920, H / 1080), high = this.size * 1.12 * u + 8 * u + 4 * u, head = this.all.map(f => { if (!f.w) f.w = f.el.offsetWidth || this.size * 4 * u; const s = this.w.screen(f.u.x, f.u.y + f.u.tall * 0.94, f.u.z); return { f, x: s.x, y: s.y, tx: 0, ty: 0, down: 0, on: s.on }; });
    if (this.how === 'sides') {
      const xs = head.map(q => q.x).sort((a, b) => a - b), cx = xs[xs.length >> 1]!, off = Math.min(420 * u, xs.map(x => Math.abs(x - cx)).sort((a, b) => a - b)[Math.floor(xs.length * 0.8)]!) + 120 * u, rows = [...head].sort((a, b) => a.y - b.y), cy = rows.reduce((s, q) => s + q.y, 0) / rows.length;
      for (const s of [-1, 1]) {
        const mine = rows.filter((_, i) => (i % 2 ? 1 : -1) === s), cols = Math.ceil(mine.length / 9), per = Math.ceil(mine.length / cols), wide = Math.max(...mine.map(q => q.f.w), 0) + 14 * u;
        mine.forEach((q, i) => { const col = i % cols, row = Math.floor(i / cols), near = cx + s * (off + col * wide); q.tx = clamp(s < 0 ? near - q.f.w : near, 12 * u, W - 12 * u - q.f.w); q.ty = Math.min(H * 0.86 - per * high, Math.max(H * 0.3, cy - (per * high) / 2)) + row * high; });
      }
    } else {
      const put: { x: number; y: number; w: number }[] = [];
      for (const q of [...head].sort((a, b) => b.y - a.y)) { // whoever sits on the roof has no room above: those names hang down over the edge
        if (q.y < H * 0.17) { q.y = this.w.screen(q.f.u.x, q.f.u.y, q.f.u.z).y; q.down = 1; }
        const x = clamp(q.x - q.f.w / 2, 12 * u, W - 12 * u - q.f.w); let y = q.down ? q.y + 6 * u : Math.min(q.y - high - 14 * u, H * 0.8); for (let k = 0; k < 40; k++) { const o = put.find(p => x < p.x + p.w + 4 * u && x + q.f.w + 4 * u > p.x && Math.abs(p.y - y) < high); if (!o) break; y = q.down ? o.y + high : o.y - high; } put.push({ x, y, w: q.f.w }); q.tx = x; q.ty = Math.max(10 * u, y); }
    }
    const k = 1 - Math.exp(-20 * dt); const lines = this.all.length <= 12;
    for (const q of head) {
      const f = q.f; if (!f.set) { f.x = q.tx; f.y = q.ty; f.set = true; } f.x += (q.tx - f.x) * k; f.y += (q.ty - f.y) * k; f.el.style.transform = `translate(${f.x.toFixed(1)}px,${f.y.toFixed(1)}px)`; f.el.style.visibility = f.line.style.visibility = f.u.visible && q.on ? 'visible' : 'hidden'; if (!q.on) f.set = false;
      const ax = this.how === 'over' ? f.x + f.w / 2 : f.x + (f.x + f.w / 2 < q.x ? f.w : 0), ay = f.y + (q.down ? high * 0.2 : this.how === 'over' ? high * 0.8 : high / 2), dx = q.x - ax, dy = q.y + 10 * u - ay; f.line.style.width = `${Math.hypot(dx, dy).toFixed(1)}px`; f.line.style.display = lines ? 'block' : 'none'; f.line.style.transform = `translate(${ax.toFixed(1)}px,${ay.toFixed(1)}px) rotate(${Math.atan2(dy, dx).toFixed(3)}rad)`;
    }
  }
}

/** The black circle of the silent film. It closes around the star with the name above it in very large letters, and later it opens on a world in colour. */
export class Iris {
  private dark = h('div', { style: 'position:absolute;inset:0;opacity:0' }); private name = h('div', { style: 'position:absolute;left:0;right:0;top:calc(34*var(--u));text-align:center;font-family:Abril,Georgia,serif;line-height:1.1;color:#fff3cf;white-space:nowrap;opacity:0;text-shadow:0 calc(6*var(--u)) 0 #1c130c,0 0 calc(26*var(--u)) rgba(28,19,12,.75)' });
  readonly el = h('div', { style: 'position:absolute;inset:0;pointer-events:none' }, this.dark, this.name);
  /** how far it is closed, and what it wants */ private k = 0; private to = 0; private t = 0;
  close(name: string) { this.to = 1; this.t = 0; this.name.textContent = name; this.name.style.fontSize = `calc(${Math.min(230, Math.round(2500 / Math.max(4, name.length)))}*var(--u))`; }
  open() { this.to = 0; }
  tick(dt: number, away = false) {
    this.el.style.visibility = away ? 'hidden' : 'visible'; if (!this.to && this.k <= 0 && !this.t) return; this.t += dt; this.k = clamp(this.k + (this.to ? dt / 0.55 : -dt / 0.8)); const e = this.k * this.k * (3 - 2 * this.k), r = 130 - e * 102.5; // in hundredths of the height of the picture
    this.dark.style.opacity = this.k > 0 ? '1' : '0'; this.dark.style.background = `radial-gradient(circle at 50% 57%, transparent ${r.toFixed(1)}vh, #1c130c ${(r + 0.6).toFixed(1)}vh)`;
    const p = clamp((this.t - 0.5) / 0.22); this.name.style.opacity = String(p); this.name.style.transform = `scale(${(1 + (1 - p) * 0.35 + Math.sin(p * Math.PI) * 0.06).toFixed(3)})`;
  }
}
